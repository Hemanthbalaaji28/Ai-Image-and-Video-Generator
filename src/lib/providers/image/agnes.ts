import 'server-only';
import { env } from '@/lib/env';
import { ProviderError } from '@/lib/ai/client';
import type {
  ImageProvider,
  ImageGenerationInput,
  ImageGenerationResult,
  ModelCapability,
} from '../interfaces';

const ASPECTS = ['1:1', '16:9', '9:16', '4:3', '3:2', '2:3', '21:9'];

const CAPS: readonly ModelCapability[] = [
  {
    id: 'agnes-image-2.1-flash',
    label: 'Agnes Image 2.1 Flash',
    promptFormat: 'prose',
    negativePrompt: false,
    aspectRatios: ASPECTS,
    maxPixels: 4_194_304,
  },
  {
    id: 'agnes-image-2.5-flash',
    label: 'Agnes Image 2.5 Flash',
    promptFormat: 'prose',
    negativePrompt: false,
    aspectRatios: ASPECTS,
    maxPixels: 4_194_304,
  },
  {
    id: 'agnes-image-2.0-flash',
    label: 'Agnes Image 2.0 Flash',
    promptFormat: 'prose',
    negativePrompt: false,
    aspectRatios: ASPECTS,
    maxPixels: 4_194_304,
  },
];

function shorter(message: string): string {
  return message.length > 400 ? `${message.slice(0, 400)}…` : message;
}

/** Agnes image API returns base64 when response_format=b64_json (preferred, CDN is hotlink-protected). */
export const agnesImage: ImageProvider = {
  id: 'agnes',
  capabilities: CAPS,

  async generate(input: ImageGenerationInput): Promise<ImageGenerationResult> {
    const key = env.AGNES_API_KEY;
    if (!key) {
      throw new ProviderError('AGNES_API_KEY is not configured in server environment.', 500, false);
    }

    const res = await fetch(`${env.AGNES_BASE_URL.replace(/\/$/, '')}/images/generations`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: input.model,
        prompt: input.prompt,
        n: 1,
        size: `${input.width}x${input.height}`,
        response_format: 'b64_json',
      }),
      signal: input.signal,
    });

    if (!res.ok) {
      const detail = shorter((await res.text().catch(() => '')).replace(/\s+/g, ' '));
      if (res.status === 402) {
        throw new ProviderError('Agnes account balance is empty.', 402, false);
      }
      throw new ProviderError(
        `Agnes image HTTP ${res.status}: ${detail}`,
        res.status,
        res.status === 429 || res.status >= 500
      );
    }

    const json = (await res.json()) as {
      data?: Array<{ url?: string; b64_json?: string }>;
    };
    const first = json.data?.[0];

    if (first?.b64_json) {
      const raw = first.b64_json.replace(/^data:image\/[a-z0-9.+-]+;base64,/i, '');
      const data = new Uint8Array(Buffer.from(raw, 'base64'));
      if (data.byteLength === 0) {
        throw new ProviderError('Agnes returned an empty image.', 502, true);
      }
      return { kind: 'bytes', data, contentType: 'image/png' };
    }

    if (first?.url) {
      return {
        kind: 'url',
        url: first.url,
        headers: { authorization: `Bearer ${key}` },
      };
    }

    throw new ProviderError('Agnes did not return image data.', 502, true);
  },
};

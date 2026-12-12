import 'server-only';
import { env } from '@/lib/env';
import { ProviderError } from '@/lib/ai/client';
import type {
  ImageProvider,
  ImageGenerationInput,
  ImageGenerationResult,
  ModelCapability,
} from '../interfaces';

const CAPS: readonly ModelCapability[] = [
  {
    id: 'black-forest-labs/flux.1-schnell',
    label: 'FLUX.1 Schnell',
    promptFormat: 'prose',
    negativePrompt: false,
    aspectRatios: ['1:1', '16:9', '9:16', '4:3', '3:2'],
    maxPixels: 2_097_152,
  },
  {
    id: 'tongyi-mai/z-image-turbo',
    label: 'Z-Image Turbo',
    promptFormat: 'prose',
    negativePrompt: false,
    aspectRatios: ['1:1', '16:9', '9:16', '4:3', '3:2'],
    maxPixels: 2_097_152,
  },
];

export const pollinationsImage: ImageProvider = {
  id: 'pollinations',
  capabilities: CAPS,

  async generate(input: ImageGenerationInput): Promise<ImageGenerationResult> {
    const key = env.POLLINATIONS_API_KEY;
    if (!key) {
      throw new ProviderError('POLLINATIONS_API_KEY is not configured in server environment.', 500, false);
    }
    if (!key.startsWith('sk_')) {
      throw new ProviderError(
        'POLLINATIONS_API_KEY must be a secret sk_ key; pk_ keys are rejected.',
        500,
        false
      );
    }

    const url = new URL(`${env.POLLINATIONS_BASE_URL}/image/${encodeURIComponent(input.prompt)}`);
    url.searchParams.set('model', input.model);
    url.searchParams.set('width', String(input.width));
    url.searchParams.set('height', String(input.height));
    url.searchParams.set('seed', String(input.seed));
    url.searchParams.set('nologo', 'true');
    url.searchParams.set('safe', 'true');

    const res = await fetch(url, {
      headers: { authorization: `Bearer ${key}` },
      signal: input.signal,
    });

    if (!res.ok) {
      const detail = (await res.text().catch(() => '')).slice(0, 300);
      if (res.status === 402) {
        throw new ProviderError('Pollinations balance is empty.', 402, false);
      }
      throw new ProviderError(
        `Pollinations HTTP ${res.status}: ${detail}`,
        res.status,
        res.status === 429 || res.status >= 500
      );
    }

    const contentType = res.headers.get('content-type') ?? '';
    if (!contentType.startsWith('image/')) {
      throw new ProviderError(
        `Pollinations returned ${contentType || 'unknown content'}, not an image.`,
        502,
        true
      );
    }

    return { kind: 'bytes', data: new Uint8Array(await res.arrayBuffer()), contentType };
  },
};

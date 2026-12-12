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
    id: 'sd3.5-large',
    label: 'Stable Diffusion 3.5 Large',
    promptFormat: 'tags',
    negativePrompt: true,
    aspectRatios: ['1:1', '16:9', '9:16', '4:3', '3:2', '2:3', '21:9'],
    maxPixels: 2_097_152,
  },
  {
    id: 'sd3.5-large-turbo',
    label: 'SD 3.5 Large Turbo',
    promptFormat: 'tags',
    negativePrompt: true,
    aspectRatios: ['1:1', '16:9', '9:16', '4:3', '3:2', '2:3', '21:9'],
    maxPixels: 2_097_152,
  },
];

const ASPECTS = ['1:1', '16:9', '9:16', '4:3', '3:2', '2:3', '21:9'];

function nearestAspect(w: number, h: number): string {
  const r = w / h;
  let best = '1:1';
  let diff = Infinity;
  for (const a of ASPECTS) {
    const [x, y] = a.split(':').map(Number);
    const d = Math.abs(x / y - r);
    if (d < diff) {
      diff = d;
      best = a;
    }
  }
  return best;
}

export const stabilityImage: ImageProvider = {
  id: 'stability',
  capabilities: CAPS,

  async generate(input: ImageGenerationInput): Promise<ImageGenerationResult> {
    const key = env.STABILITY_API_KEY;
    if (!key) {
      throw new ProviderError('STABILITY_API_KEY is not configured in server environment.', 500, false);
    }

    const form = new FormData();
    form.set('prompt', input.prompt);
    form.set('output_format', 'jpeg');
    form.set('aspect_ratio', nearestAspect(input.width, input.height));
    form.set('seed', String(input.seed));
    if (input.negativePrompt) form.set('negative_prompt', input.negativePrompt);

    const res = await fetch(`${env.STABILITY_BASE_URL}/v2beta/stable-image/generate/sd3`, {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, accept: 'image/*' },
      body: form,
      signal: input.signal,
    });

    if (!res.ok) {
      const detail = (await res.text().catch(() => '')).slice(0, 300);
      throw new ProviderError(
        `Stability HTTP ${res.status}: ${detail}`,
        res.status,
        res.status === 429 || res.status >= 500
      );
    }

    return {
      kind: 'bytes',
      data: new Uint8Array(await res.arrayBuffer()),
      contentType: res.headers.get('content-type') ?? 'image/jpeg',
    };
  },
};

import 'server-only';
import { env, flags } from '@/lib/env';
import { agnesImage } from './image/agnes';
import { pollinationsImage } from './image/pollinations';
import { stabilityImage } from './image/stability';
import { agnesVideo } from './video/agnes';
import { huggingFaceVideo } from './video/huggingface';
import { pollinationsVideo } from './video/pollinations';
import { replicateVideo } from './video/replicate';
import type { ImageProvider, ModelCapability, VideoProvider } from './interfaces';

const IMAGE: Record<string, ImageProvider> = {
  agnes: agnesImage,
  pollinations: pollinationsImage,
  stability: stabilityImage,
};

const VIDEO: Record<string, VideoProvider> = {
  huggingface: huggingFaceVideo,
  agnes: agnesVideo,
  pollinations: pollinationsVideo,
  replicate: replicateVideo,
};

function isConfigured(providerId: string): boolean {
  switch (providerId) {
    case 'huggingface':
      return true;
    case 'agnes':
      return Boolean(env.AGNES_API_KEY);
    case 'pollinations':
      return Boolean(env.POLLINATIONS_API_KEY);
    case 'stability':
      return Boolean(env.STABILITY_API_KEY);
    case 'replicate':
      return Boolean(env.REPLICATE_API_TOKEN);
    default:
      return false;
  }
}

export function getImageProvider(id: string): ImageProvider {
  const p = IMAGE[id];
  if (!p) throw new Error(`Unknown image provider: ${id}`);
  return p;
}

export function getVideoProvider(id: string): VideoProvider {
  if (!flags.video) throw new Error('Video generation is disabled.');
  const p = VIDEO[id];
  if (!p) throw new Error(`Unknown video provider: ${id}`);
  return p;
}

export function getCapability(
  type: 'image' | 'video',
  provider: string,
  model: string
): ModelCapability {
  const caps =
    type === 'image'
      ? getImageProvider(provider).capabilities
      : getVideoProvider(provider).capabilities;
  const c = caps.find((x) => x.id === model);
  if (!c) throw new Error(`Model ${model} not available for ${provider}`);
  return c;
}

/** Safe for the browser: no keys, no endpoints. */
export function publicCatalog() {
  return {
    refinement: {
      provider: process.env.LLM_PROVIDER ?? 'groq',
      model: process.env.LLM_MODEL ?? 'openai/gpt-oss-120b',
      configured: Boolean(process.env.LLM_API_KEY?.trim()),
    },
    image: Object.values(IMAGE).map((p) => ({
      id: p.id,
      configured: isConfigured(p.id),
      models: p.capabilities.map((c) => ({
        id: c.id,
        label: c.label,
        promptFormat: c.promptFormat,
        negativePrompt: c.negativePrompt,
        aspectRatios: c.aspectRatios,
      })),
    })),
    video: flags.video
      ? Object.values(VIDEO).map((p) => ({
          id: p.id,
          configured: isConfigured(p.id),
          models: p.capabilities.map((c) => ({
            id: c.id,
            label: c.label,
            promptFormat: c.promptFormat,
            negativePrompt: c.negativePrompt,
            aspectRatios: c.aspectRatios,
            maxDurationSeconds: c.maxDurationSeconds,
          })),
        }))
      : [],
    flags: { video: flags.video },
  };
}

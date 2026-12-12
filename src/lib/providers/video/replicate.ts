import 'server-only';
import { env } from '@/lib/env';
import { ProviderError } from '@/lib/ai/client';
import type {
  ModelCapability,
  VideoGenerationInput,
  VideoJobResult,
  VideoJobState,
  VideoJobStatus,
  VideoProvider,
} from '../interfaces';

const CAPS: readonly ModelCapability[] = [
  {
    id: 'minimax/video-01',
    label: 'MiniMax Video-01',
    promptFormat: 'temporal-beats',
    negativePrompt: false,
    aspectRatios: ['16:9'],
    maxPixels: 2_097_152,
  },
  {
    id: 'luma/ray',
    label: 'Luma Ray',
    promptFormat: 'temporal-beats',
    negativePrompt: false,
    aspectRatios: ['16:9', '9:16', '1:1'],
    maxPixels: 2_097_152,
  },
];

export const replicateVideo: VideoProvider = {
  id: 'replicate',
  capabilities: CAPS,
  statusMode: 'hybrid',

  async generate(input: VideoGenerationInput): Promise<VideoJobResult> {
    const token = env.REPLICATE_API_TOKEN;
    if (!token) {
      throw new ProviderError('REPLICATE_API_TOKEN is not configured in server environment.', 500, false);
    }

    const payload: Record<string, unknown> = {
      input: {
        prompt: input.prompt,
        ...(input.referenceImageUrl ? { first_frame_image: input.referenceImageUrl } : {}),
      },
    };
    if (input.webhookUrl) {
      payload.webhook = input.webhookUrl;
      payload.webhook_events_filter = ['start', 'completed'];
    }

    const res = await fetch(
      `${env.REPLICATE_BASE_URL}/models/${input.model}/predictions`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      }
    );

    if (!res.ok) {
      const detail = (await res.text().catch(() => '')).slice(0, 300);
      throw new ProviderError(
        `Replicate HTTP ${res.status}: ${detail}`,
        res.status,
        res.status === 429 || res.status >= 500
      );
    }

    const json = (await res.json()) as { id?: string; status?: string };
    if (!json.id) {
      throw new ProviderError('Replicate did not return a prediction ID.', 502, true);
    }

    return { providerJobId: json.id, state: mapState(json.status) };
  },

  async getStatus(jobId: string): Promise<VideoJobStatus> {
    const token = env.REPLICATE_API_TOKEN;
    if (!token) {
      throw new ProviderError('REPLICATE_API_TOKEN is not configured in server environment.', 500, false);
    }

    const res = await fetch(`${env.REPLICATE_BASE_URL}/predictions/${encodeURIComponent(jobId)}`, {
      headers: { authorization: `Bearer ${token}` },
    });

    if (!res.ok) {
      const detail = (await res.text().catch(() => '')).slice(0, 300);
      throw new ProviderError(
        `Replicate status HTTP ${res.status}: ${detail}`,
        res.status,
        res.status === 429 || res.status >= 500
      );
    }

    const json = (await res.json()) as {
      status?: string;
      output?: string | string[] | null;
      error?: string | null;
    };

    const outputUrls = Array.isArray(json.output)
      ? json.output.filter((u): u is string => typeof u === 'string')
      : typeof json.output === 'string'
        ? [json.output]
        : undefined;

    return {
      state: mapState(json.status),
      outputUrls,
      errorMessage: json.error ?? undefined,
    };
  },
};

function mapState(s?: string): VideoJobState {
  switch ((s ?? '').toLowerCase()) {
    case 'succeeded':
      return 'completed';
    case 'failed':
    case 'canceled':
      return 'failed';
    case 'processing':
      return 'processing';
    default:
      return 'pending';
  }
}

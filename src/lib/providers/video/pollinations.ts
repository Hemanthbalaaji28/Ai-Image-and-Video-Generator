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
    id: 'wan',
    label: 'Wan Video',
    promptFormat: 'temporal-beats',
    negativePrompt: false,
    aspectRatios: ['16:9', '9:16', '1:1'],
    maxPixels: 2_097_152,
  },
  {
    id: 'seedance',
    label: 'Seedance',
    promptFormat: 'temporal-beats',
    negativePrompt: false,
    aspectRatios: ['16:9', '9:16', '1:1'],
    maxPixels: 2_097_152,
  },
];

export const pollinationsVideo: VideoProvider = {
  id: 'pollinations',
  capabilities: CAPS,
  statusMode: 'poll',

  async generate(input: VideoGenerationInput): Promise<VideoJobResult> {
    const key = env.POLLINATIONS_API_KEY;
    if (!key) {
      throw new ProviderError('POLLINATIONS_API_KEY is not configured in server environment.', 500, false);
    }

    const url = new URL(`${env.POLLINATIONS_BASE_URL}/video/${encodeURIComponent(input.prompt)}`);
    url.searchParams.set('model', input.model);
    url.searchParams.set('duration', String(input.durationSeconds));

    const res = await fetch(url, {
      headers: {
        authorization: `Bearer ${key}`,
        prefer: 'respond-async',
      },
    });

    if (!res.ok) {
      const detail = (await res.text().catch(() => '')).slice(0, 300);
      throw new ProviderError(
        `Pollinations video HTTP ${res.status}: ${detail}`,
        res.status,
        res.status === 429 || res.status >= 500
      );
    }

    const json = (await res.json()) as { id?: string; jobId?: string; status?: string };
    const jobId = json.id ?? json.jobId;
    if (!jobId) {
      throw new ProviderError('Pollinations async video response did not include a job ID.', 502, true);
    }

    return { providerJobId: jobId, state: mapState(json.status) };
  },

  async getStatus(jobId: string): Promise<VideoJobStatus> {
    const key = env.POLLINATIONS_API_KEY;
    if (!key) {
      throw new ProviderError('POLLINATIONS_API_KEY is not configured in server environment.', 500, false);
    }

    const res = await fetch(`${env.POLLINATIONS_BASE_URL}/jobs/${encodeURIComponent(jobId)}`, {
      headers: { authorization: `Bearer ${key}` },
    });

    if (!res.ok) {
      const detail = (await res.text().catch(() => '')).slice(0, 300);
      throw new ProviderError(
        `Pollinations job status HTTP ${res.status}: ${detail}`,
        res.status,
        res.status === 429 || res.status >= 500
      );
    }

    const json = (await res.json()) as {
      status?: string;
      output_url?: string;
      url?: string;
      outputs?: string[];
      error?: string;
    };

    const state = mapState(json.status);
    const out = json.outputs ?? (json.output_url ? [json.output_url] : json.url ? [json.url] : undefined);
    return {
      state,
      outputUrls: out,
      errorMessage: json.error,
    };
  },
};

function mapState(s?: string): VideoJobState {
  switch ((s ?? '').toLowerCase()) {
    case 'succeeded':
    case 'completed':
    case 'done':
      return 'completed';
    case 'failed':
    case 'error':
    case 'canceled':
    case 'cancelled':
      return 'failed';
    case 'processing':
    case 'running':
      return 'processing';
    default:
      return 'pending';
  }
}

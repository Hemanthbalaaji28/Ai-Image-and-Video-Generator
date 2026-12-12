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
    id: 'agnes-video-2.5-flash',
    label: 'Agnes Video 2.5 Flash',
    promptFormat: 'temporal-beats',
    negativePrompt: false,
    aspectRatios: ['16:9'],
    maxPixels: 921_600,
  },
];

function shorter(message: string): string {
  return message.length > 400 ? `${message.slice(0, 400)}…` : message;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function pickId(json: Record<string, unknown>): string | undefined {
  const nested = asRecord(json.data);
  const candidates = [
    json.id,
    json.task_id,
    json.video_id,
    json.prediction_id,
    nested?.id,
    nested?.task_id,
    nested?.video_id,
  ];
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim()) return candidate;
  }
  return undefined;
}

function pickStatus(json: Record<string, unknown>): string {
  const nested = asRecord(json.data);
  const candidates = [json.status, json.state, json.phase, nested?.status, nested?.state];
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim()) return candidate;
  }
  return '';
}

function pickUrl(json: Record<string, unknown>): string | undefined {
  const output = json.output;
  const nested = asRecord(json.data);
  const result = asRecord(json.result);
  const firstOutput = Array.isArray(output) ? output[0] : undefined;

  const candidates = [
    json.url,
    json.video_url,
    json.output_url,
    json.file_url,
    typeof output === 'string' ? output : undefined,
    typeof firstOutput === 'string' ? firstOutput : Array.isArray(json.outputs) ? json.outputs[0] : undefined,
    asRecord(output)?.url,
    nested?.url,
    nested?.video_url,
    nested?.output_url,
    result?.url,
    typeof json.result === 'string' ? json.result : undefined,
    typeof json.video === 'string' ? json.video : undefined,
    asRecord(json.video)?.url,
  ];

  for (const candidate of candidates) {
    if (typeof candidate === 'string' && /^https?:\/\//.test(candidate)) return candidate;
  }
  return undefined;
}

function pickError(json: Record<string, unknown>): string | undefined {
  const error = json.error;
  const nested = asRecord(json.data);
  const candidates = [
    typeof error === 'string' ? error : asRecord(error)?.message,
    json.message,
    json.error_message,
    nested?.message,
    nested?.error_message,
  ];
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim()) return candidate;
  }
  return undefined;
}

function mapState(status?: string): VideoJobState {
  switch ((status ?? '').toLowerCase()) {
    case 'completed':
    case 'succeeded':
    case 'success':
    case 'done':
      return 'completed';
    case 'failed':
    case 'error':
    case 'canceled':
    case 'cancelled':
      return 'failed';
    case 'processing':
    case 'running':
    case 'in_progress':
    case 'generating':
      return 'processing';
    default:
      return 'pending';
  }
}

export const agnesVideo: VideoProvider = {
  id: 'agnes',
  capabilities: CAPS,
  statusMode: 'poll',

  async generate(input: VideoGenerationInput): Promise<VideoJobResult> {
    const key = env.AGNES_API_KEY;
    if (!key) {
      throw new ProviderError('AGNES_API_KEY is not configured in server environment.', 500, false);
    }

    const endpoint = `${env.AGNES_BASE_URL.replace(/\/$/, '')}/videos`;
    const body = JSON.stringify({
      model: input.model,
      prompt: input.prompt,
      mode: 'text',
      size: '720P',
      seconds: input.durationSeconds,
    });

    let lastError: ProviderError | null = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt > 0) await sleep(attempt * 3000);

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${key}`,
        },
        body,
      });

      if (res.ok) {
        const json = (await res.json()) as Record<string, unknown>;
        const id = pickId(json);
        if (!id) {
          throw new ProviderError('Agnes did not return a video task ID.', 502, true);
        }
        return { providerJobId: id, state: mapState(pickStatus(json) || 'queued') };
      }

      const detail = shorter((await res.text().catch(() => '')).replace(/\s+/g, ' '));
      const queueFull = /video_queue_full|queue is full/i.test(detail);

      if (queueFull) {
        lastError = new ProviderError(
          'Agnes video queue is full. If this keeps happening, your Agnes plan may not include video credits — add credits or switch to another video provider.',
          503,
          true
        );
        continue;
      }

      throw new ProviderError(
        `Agnes video HTTP ${res.status}: ${detail}`,
        res.status,
        res.status === 429 || res.status >= 500
      );
    }

    throw lastError ?? new ProviderError('Agnes video submission failed.', 503, true);
  },

  async getStatus(jobId: string): Promise<VideoJobStatus> {
    const key = env.AGNES_API_KEY;
    if (!key) {
      throw new ProviderError('AGNES_API_KEY is not configured in server environment.', 500, false);
    }

    const base = env.AGNES_BASE_URL.replace(/\/$/, '');
    const res = await fetch(`${base}/videos/${encodeURIComponent(jobId)}`, {
      headers: { authorization: `Bearer ${key}` },
    });

    if (!res.ok) {
      const detail = shorter((await res.text().catch(() => '')).replace(/\s+/g, ' '));
      if (/task_not_exist|not found/i.test(detail)) {
        return { state: 'pending' };
      }
      throw new ProviderError(
        `Agnes status HTTP ${res.status}: ${detail}`,
        res.status,
        res.status === 429 || res.status >= 500
      );
    }

    const json = (await res.json()) as Record<string, unknown>;
    const state = mapState(pickStatus(json));
    const publicUrl = pickUrl(json);
    const contentUrl = `${base}/videos/${encodeURIComponent(jobId)}/content`;

    return {
      state,
      outputUrls: state === 'completed' ? [publicUrl, contentUrl].filter(Boolean) as string[] : undefined,
      errorMessage: pickError(json),
      downloadHeaders: { authorization: `Bearer ${key}` },
    };
  },
};

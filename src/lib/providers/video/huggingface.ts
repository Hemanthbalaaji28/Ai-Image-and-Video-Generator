import 'server-only';
import dns from 'node:dns';
import { env } from '@/lib/env';
import { ProviderError } from '@/lib/ai/client';
import type {
  ModelCapability,
  VideoGenerationInput,
  VideoJobResult,
  VideoJobStatus,
  VideoProvider,
} from '../interfaces';

/**
 * Free ZeroGPU demo Space (Lightricks LTX-Video 13B distilled).
 * Public Gradio API, no key required; anonymous quota is rate-limited.
 * The event stream is one-shot, so the render is awaited inside generate()
 * and finalised synchronously by the API route.
 */
const CAPS: readonly ModelCapability[] = [
  {
    id: 'ltx-video-distilled',
    label: 'LTX-Video 13B (HF ZeroGPU)',
    promptFormat: 'prose',
    negativePrompt: true,
    aspectRatios: ['16:9'],
    maxPixels: 833_280,
    maxDurationSeconds: 8,
  },
];

const NEGATIVE =
  'worst quality, inconsistent motion, blurry, jittery, distorted, watermark, text';
const RENDER_TIMEOUT_MS = 45_000;

// hf.space has flaky IPv6 resolution from some networks.
dns.setDefaultResultOrder('ipv4first');

function host(): string {
  // Lightricks/ltx-video-distilled -> lightricks-ltx-video-distilled.hf.space
  return `${env.HF_VIDEO_SPACE.toLowerCase().replace(/[._/]/g, '-')}.hf.space`;
}

function auth(): Record<string, string> {
  return env.HF_TOKEN ? { authorization: `Bearer ${env.HF_TOKEN}` } : {};
}

function shorter(value: string): string {
  return value.length > 300 ? `${value.slice(0, 300)}…` : value;
}

async function submit(data: unknown[]): Promise<string> {
  const url = `https://${host()}/gradio_api/call/${env.HF_VIDEO_API}`;
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...auth() },
      body: JSON.stringify({ data }),
      signal: AbortSignal.timeout(45_000),
    });
  } catch (error) {
    throw new ProviderError(
      `Could not reach the HF Space: ${error instanceof Error ? error.message : 'network error'}`,
      502,
      true
    );
  }

  if (!res.ok) {
    const detail = shorter((await res.text().catch(() => '')).replace(/\s+/g, ' '));
    throw new ProviderError(
      `HF Space HTTP ${res.status}: ${detail || 'submit failed'}`,
      res.status,
      res.status === 429 || res.status >= 500
    );
  }

  const json = (await res.json()) as { event_id?: string };
  if (!json.event_id) {
    throw new ProviderError('HF Space did not return an event id.', 502, true);
  }
  return json.event_id;
}

async function resultUrl(eventId: string, timeoutMs: number): Promise<string> {
  let res: Response;
  try {
    res = await fetch(
      `https://${host()}/gradio_api/call/${env.HF_VIDEO_API}/${encodeURIComponent(eventId)}`,
      {
        headers: { accept: 'text/event-stream', ...auth() },
        signal: AbortSignal.timeout(timeoutMs),
      }
    );
  } catch (error) {
    throw new ProviderError(
      error instanceof Error && error.name === 'TimeoutError'
        ? 'LTX render did not finish in time. Try a shorter duration.'
        : `Could not stream the HF result: ${error instanceof Error ? error.message : 'network error'}`,
      error instanceof Error && error.name === 'TimeoutError' ? 504 : 502,
      false
    );
  }

  if (!res.ok) {
    const detail = shorter((await res.text().catch(() => '')).replace(/\s+/g, ' '));
    throw new ProviderError(`HF Space status HTTP ${res.status}: ${detail}`, res.status, res.status >= 500);
  }

  const text = await res.text();
  let completeData: string | null = null;
  let errorData: string | null = null;

  for (const block of text.split('\n\n')) {
    const event = /^event:\s*(.+)$/m.exec(block)?.[1]?.trim();
    if (!event) continue;
    const data = /^data:\s*([\s\S]*)$/m.exec(block)?.[1]?.trim() ?? '';
    if (event === 'complete') completeData = data;
    if (event === 'error') errorData = data;
  }

  if (!completeData) {
    if (errorData !== null) {
      throw new ProviderError(
        'HF ZeroGPU rejected the render. The free quota may be exhausted, or the Space is unavailable. Try again later or set HF_TOKEN.',
        503,
        false
      );
    }
    throw new ProviderError('LTX render did not finish in time. Try a shorter duration.', 504, false);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(completeData);
  } catch {
    throw new ProviderError('HF Space returned malformed video data.', 502, true);
  }

  const first = Array.isArray(parsed) ? parsed[0] : parsed;
  const video = (first as { video?: unknown })?.video ?? first;
  const candidate =
    typeof video === 'string'
      ? video
      : (video as { url?: string; path?: string } | null)?.url ??
        (video as { path?: string } | null)?.path;

  if (!candidate) {
    throw new ProviderError('HF Space completed without a video file.', 502, true);
  }

  return candidate.startsWith('http')
    ? candidate
    : `https://${host()}/gradio_api/file=${candidate}`;
}

export const huggingFaceVideo: VideoProvider = {
  id: 'huggingface',
  capabilities: CAPS,
  statusMode: 'poll',

  async generate(input: VideoGenerationInput): Promise<VideoJobResult> {
    const duration = Math.min(8, Math.max(3, Math.round(input.durationSeconds)));
    const width = 832;
    const height = 480;

    // Input order matches Lightricks/ltx-video-distilled text_to_video.
    const data = [
      input.prompt,
      NEGATIVE,
      null,
      null,
      height,
      width,
      'text-to-video',
      duration,
      9,
      42,
      true,
      3,
      false,
    ];

    let lastError: unknown = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const eventId = await submit(data);
        const url = await resultUrl(eventId, RENDER_TIMEOUT_MS);

        return {
          providerJobId: eventId,
          state: 'completed',
          outputUrls: [url],
          downloadHeaders: env.HF_TOKEN
            ? { authorization: `Bearer ${env.HF_TOKEN}` }
            : undefined,
        };
      } catch (error) {
        lastError = error;
        const transient =
          error instanceof ProviderError &&
          error.status === 503 &&
          error.message.includes('rejected');
        if (attempt === 0 && transient) {
          await new Promise((resolve) => setTimeout(resolve, 3000));
          continue;
        }
        throw error;
      }
    }

    throw lastError ?? new ProviderError('HF render failed.', 502, true);
  },

  async getStatus(eventId: string): Promise<VideoJobStatus> {
    try {
      const url = await resultUrl(eventId, 15_000);
      return {
        state: 'completed',
        outputUrls: [url],
        downloadHeaders: env.HF_TOKEN ? { authorization: `Bearer ${env.HF_TOKEN}` } : undefined,
      };
    } catch (error) {
      if (error instanceof ProviderError && error.status === 504) {
        return { state: 'processing' };
      }
      return {
        state: 'failed',
        errorMessage: error instanceof Error ? error.message : 'HF render failed.',
      };
    }
  },
};

import 'server-only';

export type PromptFormat = 'prose' | 'tags' | 'compact' | 'temporal-beats';

export interface ModelCapability {
  id: string;
  label: string;
  promptFormat: PromptFormat;
  negativePrompt: boolean;
  aspectRatios: readonly string[];
  maxPixels: number;
  maxDurationSeconds?: number;
}

export interface ImageGenerationInput {
  prompt: string;
  negativePrompt?: string | null;
  width: number;
  height: number;
  seed: number;
  model: string;
  signal?: AbortSignal;
}

export type ImageGenerationResult =
  | { kind: 'bytes'; data: Uint8Array; contentType: string }
  | { kind: 'url'; url: string; headers?: Record<string, string> };

export interface ImageProvider {
  readonly id: string;
  readonly capabilities: readonly ModelCapability[];
  generate(input: ImageGenerationInput): Promise<ImageGenerationResult>;
}

export type VideoJobState = 'pending' | 'processing' | 'completed' | 'failed';

export interface VideoGenerationInput {
  prompt: string;
  durationSeconds: number;
  cameraMovement?: string;
  motionIntensity?: number;
  model: string;
  referenceImageUrl?: string;
  webhookUrl?: string;
}

export interface VideoJobResult {
  providerJobId: string;
  state: VideoJobState;
  /** Present when the provider finished synchronously (e.g. HF ZeroGPU). */
  outputUrls?: string[];
  downloadHeaders?: Record<string, string>;
}

export interface VideoJobStatus {
  state: VideoJobState;
  outputUrls?: string[];
  errorMessage?: string;
  /** Headers required to download provider output URLs (e.g. bearer auth). */
  downloadHeaders?: Record<string, string>;
}

export interface VideoProvider {
  readonly id: string;
  readonly capabilities: readonly ModelCapability[];
  readonly statusMode: 'webhook' | 'poll' | 'hybrid';
  generate(input: VideoGenerationInput): Promise<VideoJobResult>;
  getStatus(jobId: string): Promise<VideoJobStatus>;
}

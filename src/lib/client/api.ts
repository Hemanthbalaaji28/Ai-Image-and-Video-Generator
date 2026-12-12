export type GenerationType = "image" | "video";
export type GenerationStatus = "pending" | "processing" | "persisting" | "completed" | "failed";
export type RefinementMode = "quick" | "standard" | "professional";

export interface Generation {
  id: string;
  user_id: string;
  type: GenerationType;
  status: GenerationStatus;
  original_prompt: string;
  refined_prompt: string;
  negative_prompt: string | null;
  refinement_mode: string;
  provider: string;
  model: string;
  params: Record<string, unknown> | null;
  mime_type: string | null;
  bytes: number | null;
  width: number | null;
  height: number | null;
  provider_job_id: string | null;
  error_code: string | null;
  error_message: string | null;
  created_at: string;
  completed_at: string | null;
  expires_at: string | null;
  url: string | null;
}

export interface ProviderModel {
  id: string;
  label: string;
  promptFormat: string;
  negativePrompt: boolean;
  aspectRatios: string[];
  maxDurationSeconds?: number;
}

export interface ProviderEntry {
  id: string;
  configured: boolean;
  models: ProviderModel[];
}

export interface ProvidersResponse {
  refinement: {
    provider: string;
    model: string;
    configured: boolean;
  };
  image: ProviderEntry[];
  video: ProviderEntry[];
  flags: { video: boolean };
}

export interface UsageEvent {
  op: "refine" | "image" | "video";
  provider: string;
  status: "ok" | "failed" | "blocked";
  created_at: string;
}

export interface UsageResponse {
  today: { refine: number; image: number; video: number };
  limits: { refine: number; image: number; video: number };
  remaining: { refine: number; image: number; video: number };
  storage: { used_bytes: number; cap_bytes: number };
  events_7d: UsageEvent[];
}

export interface Profile {
  id: string;
  email: string;
  display_name: string;
  daily_limits: Record<string, number>;
  storage_bytes: number;
  created_at: string;
}

export interface ProfileResponse {
  profile: Profile;
}

export interface Refinement {
  refined_prompt: string;
  negative_prompt?: string;
  style?: string;
  composition?: string;
  lighting?: string;
  palette?: string;
  subject?: string;
  camera_movement?: string;
  subject_movement?: string;
  scene_progression?: string;
  motion_intensity?: "low" | "medium" | "high";
  intent_preserved: boolean;
}

export interface RefineResponse {
  refinement: Refinement;
  engine: string;
  used_today: number;
}

export interface GenerateImageInput {
  client_request_id: string;
  original_prompt: string;
  refined_prompt: string;
  negative_prompt?: string | null;
  refinement_mode: RefinementMode | "raw";
  provider: string;
  model: string;
  aspect_ratio: string;
  seed: number;
}

export interface GenerateVideoInput {
  client_request_id: string;
  original_prompt: string;
  refined_prompt: string;
  refinement_mode: RefinementMode | "raw";
  provider: string;
  model: string;
  duration_seconds: number;
  camera_movement?: string;
  motion_intensity?: number;
}

export interface GenerationResponse {
  generation: Generation;
  used_today?: number;
}

export interface VideoJobResponse extends GenerationResponse {
  job_id: string;
}

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 0, code = "request_failed") {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      credentials: "same-origin",
      cache: "no-store",
      headers: init?.body
        ? { "content-type": "application/json", ...(init?.headers ?? {}) }
        : init?.headers,
    });
  } catch {
    throw new ApiError("Network request failed. Check your connection and try again.");
  }

  const text = await res.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }

  if (!res.ok) {
    const error = (payload as { error?: { code?: string; message?: string } } | null)?.error;
    throw new ApiError(
      error?.message ?? `Request failed (${res.status}).`,
      res.status,
      error?.code ?? "request_failed",
    );
  }

  return payload as T;
}

export const api = {
  providers: () => request<ProvidersResponse>("/api/providers"),

  usage: () => request<UsageResponse>("/api/usage"),

  profile: () => request<ProfileResponse>("/api/profile"),

  updateProfile: (body: {
    display_name?: string;
    daily_limits?: { refine?: number; image?: number; video?: number };
  }) =>
    request<ProfileResponse>("/api/profile", {
      method: "PATCH",
      body: JSON.stringify(body),
    }),

  refine: (body: {
    original_prompt: string;
    generation_type: GenerationType;
    provider: string;
    model: string;
    refinement_mode: RefinementMode;
    aspect_ratio: string;
    duration_seconds?: number;
  }) =>
    request<RefineResponse>("/api/refine", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  generateImage: (body: GenerateImageInput) =>
    request<GenerationResponse>("/api/generate/image", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  generateVideo: (body: GenerateVideoInput) =>
    request<VideoJobResponse>("/api/generate/video", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  job: (id: string) => request<GenerationResponse>(`/api/jobs/${id}`),

  generations: (params?: { type?: "image" | "video"; limit?: number }) => {
    const search = new URLSearchParams();
    if (params?.type) search.set("type", params.type);
    if (params?.limit) search.set("limit", String(params.limit));
    const query = search.toString();
    return request<{ generations: Generation[] }>(
      `/api/generations${query ? `?${query}` : ""}`,
    );
  },

  generation: (id: string) => request<{ generation: Generation }>(`/api/generations/${id}`),

  deleteGeneration: (id: string) =>
    request<{ deleted: string }>(`/api/generations/${id}`, { method: "DELETE" }),
};

export function newId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function randomSeed(): number {
  return Math.floor(Math.random() * 99999) + 1;
}

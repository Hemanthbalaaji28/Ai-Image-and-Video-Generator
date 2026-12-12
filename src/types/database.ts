export type GenerationType = 'image' | 'video';
export type GenerationStatus = 'pending' | 'processing' | 'persisting' | 'completed' | 'failed';
export type UsageOp = 'refine' | 'image' | 'video';

export interface GenerationRow {
  id: string;
  user_id: string;
  client_request_id: string;
  type: GenerationType;
  status: GenerationStatus;
  original_prompt: string;
  refined_prompt: string;
  negative_prompt: string | null;
  refinement_mode: string;
  provider: string;
  model: string;
  params: Record<string, unknown>;
  storage_bucket: string | null;
  storage_path: string | null;
  mime_type: string | null;
  bytes: number | null;
  width: number | null;
  height: number | null;
  provider_job_id: string | null;
  usage_event_id: string | null;
  error_code: string | null;
  error_message: string | null;
  created_at: string;
  completed_at: string | null;
  expires_at: string | null;
}

export interface QuotaResult {
  allowed: boolean;
  used_today: number;
  event_id: string;
}

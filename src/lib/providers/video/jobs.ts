import 'server-only';
import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { env } from '@/lib/env';
import { persistVideoFromUrl } from '@/lib/storage/persist';
import type { GenerationRow } from '@/types/database';

export async function presentGeneration(row: GenerationRow) {
  let url: string | null = null;
  if (row.status === 'completed' && row.storage_path && row.storage_bucket) {
    const { data } = await supabaseAdmin.storage
      .from(row.storage_bucket)
      .createSignedUrl(row.storage_path, env.SIGNED_URL_TTL_SECONDS);
    url = data?.signedUrl ?? null;
  }
  const { storage_path, storage_bucket, usage_event_id, client_request_id, ...safe } = row;
  void storage_path;
  void storage_bucket;
  void usage_event_id;
  void client_request_id;
  return { ...safe, url };
}

export async function finalizeVideoJobSuccess(
  generationId: string,
  provider: string,
  providerJobId: string,
  outputUrl: string | string[],
  downloadHeaders?: Record<string, string>
): Promise<GenerationRow> {
  const { data: gen } = await supabaseAdmin
    .from('generations')
    .select('*')
    .eq('id', generationId)
    .single();
  if (!gen) throw new Error('Generation record missing');

  const row = gen as GenerationRow;
  if (row.status === 'completed') return row;

  await supabaseAdmin
    .from('generations')
    .update({ status: 'persisting' })
    .eq('id', generationId);

  const media = await persistVideoFromUrl(
    row.user_id,
    generationId,
    outputUrl,
    undefined,
    downloadHeaders
  );
  const expiresAt = new Date(Date.now() + env.RETENTION_DAYS * 86400_000).toISOString();

  const { data: done, error } = await supabaseAdmin
    .from('generations')
    .update({
      status: 'completed',
      storage_bucket: media.bucket,
      storage_path: media.path,
      mime_type: media.mime,
      bytes: media.bytes,
      completed_at: new Date().toISOString(),
      expires_at: expiresAt,
      error_code: null,
      error_message: null,
    })
    .eq('id', generationId)
    .select('*')
    .single();
  if (error || !done) throw new Error('Failed to update completed generation.');

  await supabaseAdmin
    .from('generation_jobs')
    .update({ status: 'completed', updated_at: new Date().toISOString() })
    .eq('provider', provider)
    .eq('provider_job_id', providerJobId);

  return done as GenerationRow;
}

export async function finalizeVideoJobFailure(
  generationId: string,
  provider: string,
  providerJobId: string,
  code: string,
  message: string
): Promise<void> {
  const { data: gen } = await supabaseAdmin
    .from('generations')
    .select('status,usage_event_id')
    .eq('id', generationId)
    .single();

  if (gen && gen.status !== 'completed' && gen.status !== 'failed') {
    await supabaseAdmin
      .from('generations')
      .update({ status: 'failed', error_code: code, error_message: message })
      .eq('id', generationId);
    if (gen.usage_event_id) {
      await supabaseAdmin.rpc('refund_quota', { p_event_id: gen.usage_event_id });
    }
  }

  await supabaseAdmin
    .from('generation_jobs')
    .update({ status: 'failed', error_message: message, updated_at: new Date().toISOString() })
    .eq('provider', provider)
    .eq('provider_job_id', providerJobId);
}

export function videoDisabledResponse() {
  return NextResponse.json(
    { error: { code: 'feature_disabled', message: 'Video generation is currently disabled.' } },
    { status: 403 }
  );
}

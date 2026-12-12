import { createHmac, timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { env, flags } from '@/lib/env';
import {
  finalizeVideoJobFailure,
  finalizeVideoJobSuccess,
  videoDisabledResponse,
} from '@/lib/providers/video/jobs';

export const runtime = 'nodejs';
export const maxDuration = 60;

function verifyReplicateSignature(rawBody: string, headers: Headers): boolean {
  const secret = env.REPLICATE_WEBHOOK_SIGNING_SECRET;
  if (!secret) return false;

  const id = headers.get('webhook-id');
  const timestamp = headers.get('webhook-timestamp');
  const signatures = headers.get('webhook-signature');
  if (!id || !timestamp || !signatures) return false;

  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(Math.floor(Date.now() / 1000) - ts) > 300) {
    return false;
  }

  const keyBytes = Buffer.from(secret.replace(/^whsec_/, ''), 'base64');
  const expected = createHmac('sha256', keyBytes)
    .update(`${id}.${timestamp}.${rawBody}`)
    .digest('base64');

  for (const part of signatures.split(' ')) {
    const [version, sig] = part.split(',');
    if (version !== 'v1' || !sig) continue;
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length === b.length && timingSafeEqual(a, b)) return true;
  }
  return false;
}

export async function POST(req: Request) {
  if (!flags.video) return videoDisabledResponse();

  const rawBody = await req.text();
  if (!verifyReplicateSignature(rawBody, req.headers)) {
    return NextResponse.json({ error: 'invalid_signature' }, { status: 401 });
  }

  const payload = JSON.parse(rawBody) as {
    id?: string;
    status?: string;
    output?: string | string[] | null;
    error?: string | null;
  };
  if (!payload.id) {
    return NextResponse.json({ error: 'missing_prediction_id' }, { status: 400 });
  }

  const { data: job } = await supabaseAdmin
    .from('generation_jobs')
    .select('generation_id,status')
    .eq('provider', 'replicate')
    .eq('provider_job_id', payload.id)
    .maybeSingle();

  if (!job) {
    return NextResponse.json({ ignored: true });
  }

  // Idempotent on duplicate webhook deliveries.
  if (job.status === 'completed' || job.status === 'failed') {
    return NextResponse.json({ ok: true, duplicate: true });
  }

  const status = (payload.status ?? '').toLowerCase();
  if (status === 'processing' || status === 'starting') {
    await supabaseAdmin
      .from('generations')
      .update({ status: 'processing' })
      .eq('id', job.generation_id);
    await supabaseAdmin
      .from('generation_jobs')
      .update({ status: 'processing', updated_at: new Date().toISOString() })
      .eq('provider', 'replicate')
      .eq('provider_job_id', payload.id);
    return NextResponse.json({ ok: true });
  }

  if (status === 'succeeded') {
    const outputUrl = Array.isArray(payload.output) ? payload.output[0] : payload.output;
    if (!outputUrl) {
      await finalizeVideoJobFailure(
        job.generation_id,
        'replicate',
        payload.id,
        'empty_output',
        'Replicate succeeded without returning an output URL.'
      );
      return NextResponse.json({ ok: false });
    }
    try {
      await finalizeVideoJobSuccess(job.generation_id, 'replicate', payload.id, outputUrl);
      return NextResponse.json({ ok: true });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Persistence failed.';
      await finalizeVideoJobFailure(job.generation_id, 'replicate', payload.id, 'persist_failed', msg);
      return NextResponse.json({ error: msg }, { status: 500 });
    }
  }

  if (status === 'failed' || status === 'canceled') {
    await finalizeVideoJobFailure(
      job.generation_id,
      'replicate',
      payload.id,
      'provider_failed',
      payload.error ?? `Prediction ${status}.`
    );
  }

  return NextResponse.json({ ok: true });
}

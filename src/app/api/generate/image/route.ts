import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireUser } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { env } from '@/lib/env';
import { HttpError, errorResponse } from '@/lib/http';
import { getImageProvider, getCapability } from '@/lib/providers/registry';
import { persistImage } from '@/lib/storage/persist';
import { presentGeneration } from '@/lib/providers/video/jobs';
import type { GenerationRow, QuotaResult } from '@/types/database';
import type { ImageGenerationResult } from '@/lib/providers/interfaces';

export const runtime = 'nodejs';
export const maxDuration = 60;

const Body = z.object({
  client_request_id: z.string().uuid(),
  original_prompt: z.string().trim().min(3).max(600),
  refined_prompt: z.string().trim().min(10).max(2000),
  negative_prompt: z.string().max(600).nullable().optional(),
  refinement_mode: z.enum(['quick', 'standard', 'professional', 'raw']),
  provider: z.enum(['agnes', 'pollinations', 'stability']),
  model: z.string().min(1),
  aspect_ratio: z.string().regex(/^\d{1,2}:\d{1,2}$/),
  seed: z.number().int().min(1).max(99999),
});

const DIMS: Record<string, [number, number]> = {
  '1:1': [1024, 1024],
  '16:9': [1344, 768],
  '9:16': [768, 1344],
  '4:3': [1152, 896],
  '3:2': [1216, 832],
  '2:3': [832, 1216],
  '21:9': [1536, 640],
};

export async function POST(req: Request) {
  let eventId: string | null = null;
  let generationId: string | null = null;

  try {
    const { user } = await requireUser();
    const body = Body.parse(await req.json());

    const cap = getCapability('image', body.provider, body.model);
    if (!cap.aspectRatios.includes(body.aspect_ratio)) {
      throw new HttpError(
        400,
        'unsupported_aspect',
        `${cap.label} does not support ${body.aspect_ratio}.`
      );
    }
    const [width, height] = DIMS[body.aspect_ratio] ?? DIMS['1:1'];

    const { data: existing } = await supabaseAdmin
      .from('generations')
      .select('*')
      .eq('user_id', user.id)
      .eq('client_request_id', body.client_request_id)
      .maybeSingle();
    if (existing) {
      return NextResponse.json({ generation: await presentGeneration(existing as GenerationRow) });
    }

    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('daily_limits')
      .eq('id', user.id)
      .single();
    const limits = (profile?.daily_limits ?? {}) as Record<string, number>;
    const limit = limits.image ?? env.DAILY_LIMIT_IMAGE;

    const { data, error } = await supabaseAdmin
      .rpc('consume_quota', {
        p_user_id: user.id,
        p_op: 'image',
        p_provider: body.provider,
        p_limit: limit,
      })
      .single();
    if (error) throw new HttpError(500, 'quota_error', 'Could not check your usage limit.');

    const quota = data as unknown as QuotaResult;
    eventId = quota.event_id;
    if (!quota.allowed) {
      throw new HttpError(
        429,
        'quota_exceeded',
        `Daily image limit reached (${limit}). Resets at midnight.`
      );
    }

    const { data: gen, error: insErr } = await supabaseAdmin
      .from('generations')
      .insert({
        user_id: user.id,
        client_request_id: body.client_request_id,
        type: 'image',
        status: 'processing',
        original_prompt: body.original_prompt,
        refined_prompt: body.refined_prompt,
        negative_prompt: cap.negativePrompt ? body.negative_prompt ?? null : null,
        refinement_mode: body.refinement_mode,
        provider: body.provider,
        model: body.model,
        params: { aspect_ratio: body.aspect_ratio, seed: body.seed },
        usage_event_id: eventId,
        width,
        height,
      })
      .select('*')
      .single();
    if (insErr || !gen) throw new HttpError(500, 'db_error', 'Could not create the generation record.');
    generationId = gen.id as string;

    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 45_000);
    let result: ImageGenerationResult;
    try {
      result = await getImageProvider(body.provider).generate({
        prompt: body.refined_prompt,
        negativePrompt: cap.negativePrompt ? body.negative_prompt ?? null : null,
        width,
        height,
        seed: body.seed,
        model: body.model,
        signal: ac.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    await supabaseAdmin.from('generations').update({ status: 'persisting' }).eq('id', generationId);
    const media = await persistImage(user.id, generationId, result, ac.signal);

    const expiresAt = new Date(Date.now() + env.RETENTION_DAYS * 86400_000).toISOString();
    const { data: done, error: upErr } = await supabaseAdmin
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
    if (upErr || !done) {
      throw new HttpError(500, 'db_error', 'Media stored but the record update failed.');
    }

    return NextResponse.json({
      generation: await presentGeneration(done as GenerationRow),
      used_today: quota.used_today,
    });
  } catch (e) {
    const code = (e as { code?: string })?.code ?? 'generation_failed';
    const message = e instanceof Error ? e.message : 'Generation failed.';

    if (generationId) {
      await supabaseAdmin
        .from('generations')
        .update({ status: 'failed', error_code: code, error_message: message })
        .eq('id', generationId);
    }

    if (eventId) await supabaseAdmin.rpc('refund_quota', { p_event_id: eventId });
    return errorResponse(e);
  }
}

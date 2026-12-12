import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireUser } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { env, flags } from '@/lib/env';
import { HttpError, errorResponse } from '@/lib/http';
import { getCapability, getVideoProvider } from '@/lib/providers/registry';
import {
  finalizeVideoJobSuccess,
  presentGeneration,
  videoDisabledResponse,
} from '@/lib/providers/video/jobs';
import type { GenerationRow, QuotaResult } from '@/types/database';

export const runtime = 'nodejs';
export const maxDuration = 60;

const Body = z.object({
  client_request_id: z.string().uuid(),
  original_prompt: z.string().trim().min(3).max(600),
  refined_prompt: z.string().trim().min(10).max(2000),
  refinement_mode: z.enum(['quick', 'standard', 'professional', 'raw']),
  provider: z.enum(['huggingface', 'agnes', 'pollinations', 'replicate']),
  model: z.string().min(1),
  duration_seconds: z.number().int().min(3).max(12).default(5),
  camera_movement: z.string().max(120).optional(),
  motion_intensity: z.number().min(0).max(1).optional(),
  reference_image_url: z.string().url().optional(),
});

export async function POST(req: Request) {
  if (!flags.video) return videoDisabledResponse();

  let eventId: string | null = null;
  let generationId: string | null = null;

  try {
    const { user } = await requireUser();
    const body = Body.parse(await req.json());

    getCapability('video', body.provider, body.model);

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
    const limit = limits.video ?? env.DAILY_LIMIT_VIDEO;

    const { data, error } = await supabaseAdmin
      .rpc('consume_quota', {
        p_user_id: user.id,
        p_op: 'video',
        p_provider: body.provider,
        p_limit: limit,
      })
      .single();
    if (error) throw new HttpError(500, 'quota_error', 'Could not check your usage limit.');

    const quota = data as unknown as QuotaResult;
    eventId = quota.event_id;
    if (!quota.allowed) {
      throw new HttpError(429, 'quota_exceeded', `Daily video limit reached (${limit}).`);
    }

    const { data: gen, error: insErr } = await supabaseAdmin
      .from('generations')
      .insert({
        user_id: user.id,
        client_request_id: body.client_request_id,
        type: 'video',
        status: 'pending',
        original_prompt: body.original_prompt,
        refined_prompt: body.refined_prompt,
        refinement_mode: body.refinement_mode,
        provider: body.provider,
        model: body.model,
        params: {
          duration_seconds: body.duration_seconds,
          camera_movement: body.camera_movement,
          motion_intensity: body.motion_intensity,
        },
        usage_event_id: eventId,
      })
      .select('*')
      .single();
    if (insErr || !gen) throw new HttpError(500, 'db_error', 'Could not create generation record.');
    generationId = gen.id as string;

    const provider = getVideoProvider(body.provider);
    const webhookUrl =
      body.provider === 'replicate' && env.APP_URL
        ? `${env.APP_URL.replace(/\/$/, '')}/api/webhooks/replicate`
        : undefined;

    const job = await provider.generate({
      prompt: body.refined_prompt,
      durationSeconds: body.duration_seconds,
      cameraMovement: body.camera_movement,
      motionIntensity: body.motion_intensity,
      model: body.model,
      referenceImageUrl: body.reference_image_url,
      webhookUrl,
    });

    await supabaseAdmin.from('generation_jobs').insert({
      generation_id: generationId,
      provider: body.provider,
      provider_job_id: job.providerJobId,
      status: job.state,
    });

    const pendingStatus = job.state === 'completed' ? 'processing' : job.state;
    const { data: updated } = await supabaseAdmin
      .from('generations')
      .update({ status: pendingStatus, provider_job_id: job.providerJobId })
      .eq('id', generationId)
      .select('*')
      .single();

    // Some providers (HF ZeroGPU) finish inside generate(). Persist before returning
    // because their event stream is one-shot and cannot be replayed later.
    if (job.state === 'completed' && job.outputUrls?.length) {
      const finalized = await finalizeVideoJobSuccess(
        generationId,
        body.provider,
        job.providerJobId,
        job.outputUrls,
        job.downloadHeaders
      );

      return NextResponse.json(
        {
          generation: await presentGeneration(finalized),
          job_id: job.providerJobId,
          used_today: quota.used_today,
        },
        { status: 202 }
      );
    }

    return NextResponse.json(
      {
        generation: await presentGeneration((updated ?? gen) as GenerationRow),
        job_id: job.providerJobId,
        used_today: quota.used_today,
      },
      { status: 202 }
    );
  } catch (e) {
    const code = (e as { code?: string })?.code ?? 'video_job_failed';
    const message = e instanceof Error ? e.message : 'Video job creation failed.';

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

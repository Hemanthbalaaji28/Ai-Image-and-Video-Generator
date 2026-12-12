import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireUser } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { env, flags } from '@/lib/env';
import { HttpError, errorResponse } from '@/lib/http';
import { refinePrompt } from '@/lib/ai/refine';
import { getCapability } from '@/lib/providers/registry';
import type { QuotaResult } from '@/types/database';

export const runtime = 'nodejs';
export const maxDuration = 60;

const Body = z.object({
  original_prompt: z.string().trim().min(3).max(600),
  generation_type: z.enum(['image', 'video']).default('image'),
  provider: z.string().min(1),
  model: z.string().min(1),
  refinement_mode: z.enum(['quick', 'standard', 'professional']),
  aspect_ratio: z.string().regex(/^\d{1,2}:\d{1,2}$/).default('16:9'),
  duration_seconds: z.number().int().min(3).max(12).optional(),
});

export async function POST(req: Request) {
  let eventId: string | null = null;

  try {
    const { user } = await requireUser();
    const body = Body.parse(await req.json());
    if (body.generation_type === 'video' && !flags.video) {
      throw new HttpError(403, 'feature_disabled', 'Video prompt refinement is currently disabled.');
    }
    getCapability(body.generation_type, body.provider, body.model);

    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('daily_limits')
      .eq('id', user.id)
      .single();
    const limits = (profile?.daily_limits ?? {}) as Record<string, number>;
    const limit = limits.refine ?? env.DAILY_LIMIT_REFINE;

    const { data, error } = await supabaseAdmin
      .rpc('consume_quota', {
        p_user_id: user.id,
        p_op: 'refine',
        p_provider: body.provider,
        p_limit: limit,
        p_burst_limit: env.REFINE_BURST_PER_MIN,
      })
      .single();
    if (error) throw new HttpError(500, 'quota_error', 'Could not check your usage limit.');

    const quota = data as unknown as QuotaResult;
    eventId = quota.event_id;
    if (!quota.allowed) {
      throw new HttpError(429, 'quota_exceeded', 'Refinement limit reached. Resets at midnight.');
    }

    const { data: refinement, engine } = await refinePrompt({
      originalPrompt: body.original_prompt,
      generationType: body.generation_type,
      provider: body.provider,
      model: body.model,
      mode: body.refinement_mode,
      aspectRatio: body.aspect_ratio,
      durationSeconds: body.duration_seconds,
    });

    await supabaseAdmin.from('prompt_refinements').insert({
      user_id: user.id,
      generation_type: body.generation_type,
      refinement_mode: body.refinement_mode,
      original_prompt: body.original_prompt,
      refined_prompt: refinement.refined_prompt,
      schema_json: refinement,
      target_provider: body.provider,
      target_model: body.model,
      engine,
    });

    return NextResponse.json({ refinement, engine, used_today: quota.used_today });
  } catch (e) {
    if (eventId) await supabaseAdmin.rpc('refund_quota', { p_event_id: eventId });
    return errorResponse(e);
  }
}

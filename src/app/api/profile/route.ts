import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireUser } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { env } from '@/lib/env';
import { errorResponse } from '@/lib/http';

export const runtime = 'nodejs';

function buildPatchSchema() {
  return z.object({
    display_name: z.string().trim().min(1).max(60).optional(),
    daily_limits: z
      .object({
        refine: z.number().int().min(1).max(env.DAILY_LIMIT_REFINE).optional(),
        image: z.number().int().min(1).max(env.DAILY_LIMIT_IMAGE).optional(),
        video: z.number().int().min(1).max(env.DAILY_LIMIT_VIDEO).optional(),
      })
      .optional(),
  });
}

export async function GET() {
  try {
    const { user } = await requireUser();
    const { data, error } = await supabaseAdmin
      .from('profiles')
      .select('id,email,display_name,daily_limits,storage_bytes,created_at')
      .eq('id', user.id)
      .single();
    if (error) throw new Error(error.message);

    return NextResponse.json({ profile: data });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function PATCH(req: Request) {
  try {
    const { user } = await requireUser();
    const body = buildPatchSchema().parse(await req.json());

    const updates: Record<string, unknown> = {};
    if (body.display_name !== undefined) updates.display_name = body.display_name;

    if (body.daily_limits !== undefined) {
      const { data: current } = await supabaseAdmin
        .from('profiles')
        .select('daily_limits')
        .eq('id', user.id)
        .single();
      updates.daily_limits = {
        ...((current?.daily_limits ?? {}) as Record<string, number>),
        ...body.daily_limits,
      };
    }

    const { data, error } = await supabaseAdmin
      .from('profiles')
      .update(updates)
      .eq('id', user.id)
      .select('id,email,display_name,daily_limits,storage_bytes,created_at')
      .single();
    if (error) throw new Error(error.message);

    return NextResponse.json({ profile: data });
  } catch (e) {
    return errorResponse(e);
  }
}

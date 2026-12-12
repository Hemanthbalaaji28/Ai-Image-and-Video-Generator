import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { env, flags } from '@/lib/env';
import { errorResponse } from '@/lib/http';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const { user } = await requireUser();

    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('daily_limits,storage_bytes')
      .eq('id', user.id)
      .single();

    const limits = (profile?.daily_limits ?? {}) as Record<string, number>;
    const quotas = {
      refine: limits.refine ?? env.DAILY_LIMIT_REFINE,
      image: limits.image ?? env.DAILY_LIMIT_IMAGE,
      video: limits.video ?? env.DAILY_LIMIT_VIDEO,
    };

    const startOfDay = new Date();
    startOfDay.setUTCHours(0, 0, 0, 0);

    const sevenDaysAgo = new Date(Date.now() - 6 * 86400_000);
    sevenDaysAgo.setUTCHours(0, 0, 0, 0);

    const { data: events, error } = await supabaseAdmin
      .from('usage_events')
      .select('op,provider,status,created_at')
      .eq('user_id', user.id)
      .gte('created_at', sevenDaysAgo.toISOString())
      .order('created_at', { ascending: true });
    if (error) throw new Error(error.message);

    const todayIso = startOfDay.toISOString();
    const usedToday = { refine: 0, image: 0, video: 0 };
    for (const ev of (events ?? []) as Array<{ op: string; status: string; created_at: string }>) {
      if (ev.created_at >= todayIso && ev.status !== 'failed' && ev.status !== 'blocked') {
        if (ev.op === 'refine' || ev.op === 'image' || ev.op === 'video') {
          usedToday[ev.op]++;
        }
      }
    }

    return NextResponse.json({
      today: usedToday,
      limits: quotas,
      remaining: {
        refine: Math.max(0, quotas.refine - usedToday.refine),
        image: Math.max(0, quotas.image - usedToday.image),
        video: flags.video ? Math.max(0, quotas.video - usedToday.video) : 0,
      },
      storage: {
        used_bytes: Number(profile?.storage_bytes ?? 0),
        cap_bytes: env.STORAGE_CAP_BYTES,
      },
      events_7d: events ?? [],
    });
  } catch (e) {
    return errorResponse(e);
  }
}

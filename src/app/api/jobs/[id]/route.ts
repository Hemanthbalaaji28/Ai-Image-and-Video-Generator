import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { flags } from '@/lib/env';
import { HttpError, errorResponse } from '@/lib/http';
import { getVideoProvider } from '@/lib/providers/registry';
import {
  finalizeVideoJobFailure,
  finalizeVideoJobSuccess,
  presentGeneration,
} from '@/lib/providers/video/jobs';
import type { GenerationRow } from '@/types/database';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { user } = await requireUser();
    const { id } = await params;

    const { data } = await supabaseAdmin
      .from('generations')
      .select('*')
      .eq('id', id)
      .eq('user_id', user.id)
      .maybeSingle();
    if (!data) throw new HttpError(404, 'not_found', 'Generation not found.');

    let row = data as GenerationRow;

    if (
      flags.video &&
      row.type === 'video' &&
      row.provider_job_id &&
      (row.status === 'pending' || row.status === 'processing')
    ) {
      const provider = getVideoProvider(row.provider);
      if (provider.statusMode === 'poll' || provider.statusMode === 'hybrid') {
        const status = await provider.getStatus(row.provider_job_id);
        await supabaseAdmin
          .from('generation_jobs')
          .update({ last_polled_at: new Date().toISOString(), status: status.state })
          .eq('provider', row.provider)
          .eq('provider_job_id', row.provider_job_id);

        if (status.state === 'completed' && status.outputUrls?.[0]) {
          row = await finalizeVideoJobSuccess(
            row.id,
            row.provider,
            row.provider_job_id,
            status.outputUrls,
            status.downloadHeaders
          );
        } else if (status.state === 'failed') {
          await finalizeVideoJobFailure(
            row.id,
            row.provider,
            row.provider_job_id,
            'provider_failed',
            status.errorMessage ?? 'Video generation failed at provider.'
          );
          const { data: refreshed } = await supabaseAdmin
            .from('generations')
            .select('*')
            .eq('id', row.id)
            .single();
          if (refreshed) row = refreshed as GenerationRow;
        } else if (status.state !== row.status) {
          const { data: refreshed } = await supabaseAdmin
            .from('generations')
            .update({ status: status.state })
            .eq('id', row.id)
            .select('*')
            .single();
          if (refreshed) row = refreshed as GenerationRow;
        }
      }
    }

    return NextResponse.json({ generation: await presentGeneration(row) });
  } catch (e) {
    return errorResponse(e);
  }
}

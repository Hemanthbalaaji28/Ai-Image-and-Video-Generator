import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { deleteMedia } from '@/lib/storage/persist';
import { env } from '@/lib/env';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET(req: Request) {
  if (req.headers.get('authorization') !== `Bearer ${env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const { data, error } = await supabaseAdmin.rpc('expired_generations', { p_limit: 200 });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const rows = (data ?? []) as Array<{
    id: string;
    user_id: string;
    storage_bucket: string | null;
    storage_path: string | null;
    bytes: number | null;
  }>;

  let purged = 0;
  for (const r of rows) {
    await deleteMedia(r.user_id, r.storage_bucket, r.storage_path, r.bytes);
    await supabaseAdmin.from('generations').delete().eq('id', r.id);
    purged++;
  }
  return NextResponse.json({ purged });
}

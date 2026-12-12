import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { signedUrl } from '@/lib/storage/persist';
import { errorResponse } from '@/lib/http';
import type { GenerationRow } from '@/types/database';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  try {
    const { user } = await requireUser();
    const { searchParams } = new URL(req.url);
    const type = searchParams.get('type');
    const limit = Math.min(Math.max(Number(searchParams.get('limit') ?? 24) || 24, 1), 100);

    let query = supabaseAdmin
      .from('generations')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (type === 'image' || type === 'video') {
      query = query.eq('type', type);
    }

    const { data, error } = await query;
    if (error) throw new Error(error.message);

    const rows = (data ?? []) as GenerationRow[];
    const generations = await Promise.all(
      rows.map(async (row) => {
        let url: string | null = null;
        if (row.status === 'completed' && row.storage_path && row.storage_bucket) {
          try {
            url = await signedUrl(row.storage_bucket, row.storage_path);
          } catch {
            url = null;
          }
        }
        const { storage_path, storage_bucket, usage_event_id, client_request_id, ...safe } = row;
        void storage_path;
        void storage_bucket;
        void usage_event_id;
        void client_request_id;
        return { ...safe, url };
      })
    );

    return NextResponse.json({ generations });
  } catch (e) {
    return errorResponse(e);
  }
}

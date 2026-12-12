import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { deleteMedia, signedUrl } from '@/lib/storage/persist';
import { errorResponse } from '@/lib/http';
import type { GenerationRow } from '@/types/database';

export const runtime = 'nodejs';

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
    if (!data) {
      return NextResponse.json({ error: { code: 'not_found', message: 'Not found.' } }, { status: 404 });
    }

    const row = data as GenerationRow;
    let url: string | null = null;
    if (row.status === 'completed' && row.storage_path && row.storage_bucket) {
      url = await signedUrl(row.storage_bucket, row.storage_path);
    }

    const { storage_path, storage_bucket, usage_event_id, client_request_id, ...safe } = row;
    void storage_path;
    void storage_bucket;
    void usage_event_id;
    void client_request_id;
    return NextResponse.json({ generation: { ...safe, url } });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { user } = await requireUser();
    const { id } = await params;
    const { data } = await supabaseAdmin
      .from('generations')
      .select('id,user_id,storage_bucket,storage_path,bytes,status')
      .eq('id', id)
      .eq('user_id', user.id)
      .maybeSingle();
    if (!data) {
      return NextResponse.json({ error: { code: 'not_found', message: 'Not found.' } }, { status: 404 });
    }
    if (['pending', 'processing', 'persisting'].includes(data.status as string)) {
      return NextResponse.json(
        { error: { code: 'in_flight', message: 'Wait for the render to finish.' } },
        { status: 409 }
      );
    }

    await deleteMedia(
      user.id,
      data.storage_bucket as string | null,
      data.storage_path as string | null,
      data.bytes as number | null
    );
    await supabaseAdmin.from('generations').delete().eq('id', id).eq('user_id', user.id);
    return NextResponse.json({ deleted: id });
  } catch (e) {
    return errorResponse(e);
  }
}

import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { errorResponse } from '@/lib/http';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  try {
    const { user } = await requireUser();
    const { searchParams } = new URL(req.url);
    const limit = Math.min(Math.max(Number(searchParams.get('limit') ?? 20) || 20, 1), 100);

    const { data, error } = await supabaseAdmin
      .from('prompt_refinements')
      .select('id,generation_type,refinement_mode,original_prompt,refined_prompt,schema_json,target_provider,target_model,engine,created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) throw new Error(error.message);

    return NextResponse.json({ refinements: data ?? [] });
  } catch (e) {
    return errorResponse(e);
  }
}

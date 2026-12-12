import { NextResponse } from 'next/server';
import { publicCatalog } from '@/lib/providers/registry';

export const runtime = 'nodejs';

export async function GET() {
  return NextResponse.json(publicCatalog());
}

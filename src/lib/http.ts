import 'server-only';
import { NextResponse } from 'next/server';
import { z } from 'zod';

export class HttpError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

export function errorResponse(e: unknown) {
  if (e instanceof HttpError) {
    return NextResponse.json({ error: { code: e.code, message: e.message } }, { status: e.status });
  }

  if (e instanceof z.ZodError) {
    const issue = e.issues[0];
    const field = String(issue?.path?.[0] ?? 'request');
    const label =
      field === 'original_prompt'
        ? 'Prompt'
        : field === 'refined_prompt'
          ? 'Refined prompt'
          : field === 'negative_prompt'
            ? 'Negative prompt'
            : field === 'duration_seconds'
              ? 'Duration'
              : field;

    let message = issue?.message ?? 'Invalid request.';
    if (issue?.code === 'too_big') {
      message = `${label} is too long — max ${issue.maximum} characters.`;
    } else if (issue?.code === 'too_small') {
      message = `${label} is too short — min ${issue.minimum} characters.`;
    }

    return NextResponse.json(
      { error: { code: 'invalid_input', message } },
      { status: 400 }
    );
  }

  const message = e instanceof Error ? e.message : '';

  if (/permission denied for (table|function|schema)/i.test(message)) {
    return NextResponse.json(
      {
        error: {
          code: 'db_permissions',
          message:
            'Database permissions are missing. Run supabase/migrations/0002_grants.sql in the Supabase SQL Editor, then reload this page.',
        },
      },
      { status: 503 }
    );
  }

  const status = (e as { status?: number })?.status;
  if (typeof status === 'number' && status >= 400 && status < 600) {
    return NextResponse.json(
      { error: { code: 'provider_error', message: (e as Error).message } },
      { status: 502 }
    );
  }

  console.error('[api] unhandled', e);
  return NextResponse.json(
    { error: { code: 'internal', message: 'Something went wrong.' } },
    { status: 500 }
  );
}

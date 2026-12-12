/**
 * npm run verify:auth
 * Creates a temporary confirmed user, signs in with the password grant,
 * verifies the session, then deletes the user. Prints status codes only.
 */
import { readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';

const env = {};
for (const line of readFileSync('.env.local', 'utf8').split('\n')) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
  if (m) env[m[1]] = m[2].trim();
}

const URL = (env.NEXT_PUBLIC_SUPABASE_URL ?? '').replace(/\/+$/, '');
const ANON = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE = env.SUPABASE_SERVICE_ROLE_KEY;
const password = `Qa-${randomBytes(8).toString('hex')}`;
const email = `qa-${Date.now()}@example.com`;

const admin = { apikey: SERVICE, authorization: `Bearer ${SERVICE}`, 'content-type': 'application/json' };
const anon = { apikey: ANON, authorization: `Bearer ${ANON}`, 'content-type': 'application/json' };

async function post(path, headers, body) {
  const res = await fetch(`${URL}${path}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60_000),
  });
  const text = await res.text();
  return { status: res.status, text };
}

const created = await post('/auth/v1/admin/users', admin, {
  email,
  password,
  email_confirm: true,
  user_metadata: { display_name: 'QA Tester' },
});
console.log(`create user: ${created.status}`);
let userId = null;
try {
  userId = JSON.parse(created.text)?.id ?? null;
} catch {
  /* ignore */
}
if (created.status >= 300) console.log(`  ${created.text.replace(/\s+/g, ' ').slice(0, 300)}`);

if (userId) {
  const bad = await post('/auth/v1/token?grant_type=password', anon, {
    email,
    password: 'definitely-wrong',
  });
  console.log(`wrong password rejected: ${bad.status === 400 || bad.status === 401 ? 'PASS' : `FAIL (${bad.status})`}`);

  const login = await post('/auth/v1/token?grant_type=password', anon, { email, password });
  console.log(`password sign-in: ${login.status}`);
  let accessToken = null;
  try {
    accessToken = JSON.parse(login.text)?.access_token ?? null;
  } catch {
    /* ignore */
  }

  if (accessToken) {
    const user = await fetch(`${URL}/auth/v1/user`, {
      headers: { apikey: ANON, authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(30_000),
    });
    const body = await user.json().catch(() => ({}));
    console.log(`session user: ${user.status} email=${body?.email === email ? 'match' : 'mismatch'}`);
  }

  const del = await fetch(`${URL}/auth/v1/admin/users/${userId}`, {
    method: 'DELETE',
    headers: admin,
    signal: AbortSignal.timeout(30_000),
  });
  console.log(`cleanup delete: ${del.status}`);
} else {
  console.log('no user created; skipping sign-in test');
}

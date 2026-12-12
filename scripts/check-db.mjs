/** npm run check:db — verifies service_role can read the app tables. */
import { readFileSync } from 'node:fs';

const env = {};
for (const line of readFileSync('.env.local', 'utf8').split('\n')) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
  if (m) env[m[1]] = m[2].trim();
}

const URL = (env.NEXT_PUBLIC_SUPABASE_URL ?? '').replace(/\/+$/, '');
const SERVICE = env.SUPABASE_SERVICE_ROLE_KEY;
const headers = { apikey: SERVICE, authorization: `Bearer ${SERVICE}` };

for (const table of ['profiles', 'generations', 'usage_events', 'prompt_refinements', 'generation_jobs']) {
  const res = await fetch(`${URL}/rest/v1/${table}?select=*&limit=1`, {
    headers,
    signal: AbortSignal.timeout(30_000),
  });
  console.log(`${table}: ${res.status}${res.ok ? '' : ` ${(await res.text()).replace(/\s+/g, ' ').slice(0, 160)}`}`);
}

const rpc = await fetch(`${URL}/rest/v1/rpc/consume_quota`, {
  method: 'POST',
  headers: { ...headers, 'content-type': 'application/json' },
  body: JSON.stringify({
    p_user_id: '00000000-0000-0000-0000-000000000000',
    p_op: 'image',
    p_provider: 'check',
    p_limit: 1,
  }),
  signal: AbortSignal.timeout(30_000),
});
console.log(`rpc consume_quota: ${rpc.status}${rpc.ok ? '' : ` ${(await rpc.text()).replace(/\s+/g, ' ').slice(0, 160)}`}`);

for (const fn of ['exec_sql', 'run_sql', 'query', 'sql']) {
  const res = await fetch(`${URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { ...headers, 'content-type': 'application/json' },
    body: JSON.stringify({ sql: 'select 1' }),
    signal: AbortSignal.timeout(20_000),
  });
  console.log(`rpc ${fn}: ${res.status}`);
}

/**
 * npm run probe
 * Verifies Supabase, LLM gateway, Pollinations, and Agnes endpoints.
 * Never prints API keys.
 */
import { readFileSync } from 'node:fs';

const env = {};
for (const line of readFileSync('.env.local', 'utf8').split('\n')) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
  if (m) env[m[1]] = m[2].trim();
}

const SUPABASE = (env.NEXT_PUBLIC_SUPABASE_URL ?? '').replace(/\/+$/, '');
const ANON = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE = env.SUPABASE_SERVICE_ROLE_KEY;
const LLM_BASE = (env.LLM_BASE_URL ?? '').replace(/\/+$/, '');
const LLM_KEY = env.LLM_API_KEY;
const LLM_MODEL = env.LLM_MODEL;
const POLL = (env.POLLINATIONS_BASE_URL ?? '').replace(/\/+$/, '');
const POLL_KEY = env.POLLINATIONS_API_KEY;
const AGNES = (env.AGNES_BASE_URL ?? '').replace(/\/+$/, '');
const AGNES_KEY = env.AGNES_API_KEY;
const AGNES_MODEL = env.AGNES_VIDEO_MODEL;

const REDACT = [ANON, SERVICE, LLM_KEY, POLL_KEY, AGNES_KEY].filter(Boolean);

function clean(text, limit = 500) {
  let out = String(text ?? '');
  for (const secret of REDACT) out = out.split(secret).join('[redacted]');
  return out.replace(/\s+/g, ' ').slice(0, limit);
}

async function call(label, url, init = {}, limit = 500) {
  try {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(90_000) });
    const text = await res.text();
    console.log(`\n[${label}] ${res.status} ${res.statusText}`);
    console.log(`  ${clean(text, limit)}`);
    return { status: res.status, text };
  } catch (error) {
    console.log(`\n[${label}] ERROR ${clean(error instanceof Error ? error.message : error)}`);
    return { status: 0, text: '' };
  }
}

async function supabase() {
  console.log('\n=== SUPABASE ===');
  await call('auth health', `${SUPABASE}/auth/v1/health`, {
    headers: { apikey: ANON },
  });
  await call('admin users (service key)', `${SUPABASE}/auth/v1/admin/users?per_page=1`, {
    headers: { apikey: SERVICE, authorization: `Bearer ${SERVICE}` },
  }, 300);
  await call('table profiles (service key)', `${SUPABASE}/rest/v1/profiles?select=id&limit=1`, {
    headers: { apikey: SERVICE, authorization: `Bearer ${SERVICE}` },
  }, 300);
  await call('table profiles (anon key)', `${SUPABASE}/rest/v1/profiles?select=id&limit=1`, {
    headers: { apikey: ANON, authorization: `Bearer ${ANON}` },
  }, 300);
  await call('table generations (service key)', `${SUPABASE}/rest/v1/generations?select=id&limit=1`, {
    headers: { apikey: SERVICE, authorization: `Bearer ${SERVICE}` },
  }, 300);
  await call('storage buckets', `${SUPABASE}/storage/v1/bucket`, {
    headers: { apikey: SERVICE, authorization: `Bearer ${SERVICE}` },
  }, 500);
}

async function llm() {
  console.log('\n=== LLM GATEWAY ===');
  console.log(`  base=${LLM_BASE} model=${LLM_MODEL}`);
  await call('llm models', `${LLM_BASE}/models`, {
    headers: { authorization: `Bearer ${LLM_KEY}` },
  }, 300);

  const base = {
    model: LLM_MODEL,
    messages: [
      { role: 'system', content: 'Return only JSON.' },
      { role: 'user', content: 'Return {"ok":true} as JSON.' },
    ],
    stream: false,
  };

  await call('llm minimal chat', `${LLM_BASE}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${LLM_KEY}` },
    body: JSON.stringify(base),
  }, 400);

  await call('llm json_object + max_tokens', `${LLM_BASE}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${LLM_KEY}` },
    body: JSON.stringify({
      ...base,
      max_tokens: 300,
      temperature: 0.6,
      top_p: 0.95,
      response_format: { type: 'json_object' },
    }),
  }, 400);

  await call('llm strict schema + max_completion_tokens', `${LLM_BASE}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${LLM_KEY}` },
    body: JSON.stringify({
      ...base,
      max_completion_tokens: 300,
      temperature: 0.6,
      include_reasoning: false,
      reasoning_effort: 'low',
      response_format: {
        type: 'json_schema',
        json_schema: {
          name: 'probe',
          strict: true,
          schema: {
            type: 'object',
            additionalProperties: false,
            required: ['ok'],
            properties: { ok: { type: 'boolean' } },
          },
        },
      },
    }),
  }, 400);
}

async function pollinations() {
  console.log('\n=== POLLINATIONS ===');
  const url = new URL(`${POLL}/image/${encodeURIComponent('a red cube on a gray table')}`);
  url.searchParams.set('model', 'black-forest-labs/flux.1-schnell');
  url.searchParams.set('width', '256');
  url.searchParams.set('height', '256');
  url.searchParams.set('seed', '42');
  url.searchParams.set('nologo', 'true');
  url.searchParams.set('safe', 'true');
  try {
    const res = await fetch(url, {
      headers: { authorization: `Bearer ${POLL_KEY}` },
      signal: AbortSignal.timeout(120_000),
    });
    const buf = await res.arrayBuffer();
    console.log(`\n[pollinations image] ${res.status} ${res.statusText}`);
    console.log(
      `  content-type=${res.headers.get('content-type')} bytes=${buf.byteLength} ${clean(buf.byteLength > 0 && buf.byteLength < 5000 ? Buffer.from(buf).toString('utf8') : '', 300)}`,
    );
  } catch (error) {
    console.log(`\n[pollinations image] ERROR ${clean(error instanceof Error ? error.message : error)}`);
  }
}

async function agnes() {
  console.log('\n=== AGNES ===');
  console.log(`  base=${AGNES} model=${AGNES_MODEL}`);
  const headers = { 'content-type': 'application/json', authorization: `Bearer ${AGNES_KEY}` };
  await call('agnes models', `${AGNES}/models`, { headers: { authorization: `Bearer ${AGNES_KEY}` } }, 400);

  console.log('\n--- Agnes image ---');
  await call('agnes image b64_json', `${AGNES}/images/generations`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: 'agnes-image-2.1-flash',
      prompt: 'a blue ceramic mug on a wooden table',
      n: 1,
      size: '1024x1024',
      response_format: 'b64_json',
    }),
  }, 300);

  console.log('\n--- Agnes image content routes ---');
  const taskId = 'task_c4Js1FctAGbpsXEZupZKydgo5eL2qate';
  for (const path of [`/images/${taskId}`, `/images/generations/${taskId}`, `/images/${taskId}/content`, `/tasks/${taskId}/content`]) {
    await call(`agnes GET ${path}`, `${AGNES}${path}`, {
      headers: { authorization: `Bearer ${AGNES_KEY}` },
    }, 200);
  }

  for (const size of ['1280x720']) {
    await call(`agnes image size=${size}`, `${AGNES}/images/generations`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: 'agnes-image-2.1-flash',
        prompt: 'a blue ceramic mug on a wooden table',
        n: 1,
        size,
      }),
    }, 300);
  }

  console.log('\n--- Agnes video routes ---');
  for (const path of ['/videos/test', '/video/test', '/tasks/test', '/videos/test/status', '/videos/test/content']) {
    await call(`agnes GET ${path}`, `${AGNES}${path}`, {
      headers: { authorization: `Bearer ${AGNES_KEY}` },
    }, 300);
  }

  console.log('\n--- Agnes video ---');
  const baseVideo = {
    model: AGNES_MODEL,
    prompt: 'A slow pan across a calm ocean at sunset, cinematic.',
    mode: 'text',
    size: '720P',
  };
  const variants = [
    { ...baseVideo, seconds: 5 },
    { ...baseVideo, seconds: '5' },
    { ...baseVideo, duration: 5 },
    { ...baseVideo },
  ];
  let created = null;
  for (const [index, body] of variants.entries()) {
    const res = await call(`agnes POST /videos variant ${index + 1}`, `${AGNES}/videos`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    }, 900);
    if (res.status >= 200 && res.status < 300) {
      try {
        created = JSON.parse(res.text);
      } catch {
        /* ignore */
      }
      break;
    }
    if (
      res.text.includes('seconds is not an allowed') ||
      res.text.includes('duration is not an allowed')
    ) {
      continue;
    }
    if (res.status === 400) break;
  }

  if (created?.id) {
    console.log(`\n  created video id=${created.id}`);
    for (let attempt = 0; attempt < 18; attempt++) {
      await new Promise((r) => setTimeout(r, 10_000));
      const status = await call(`agnes GET /videos/${created.id}`, `${AGNES}/videos/${created.id}`, {
        headers: { authorization: `Bearer ${AGNES_KEY}` },
      }, 700);
      if (status.status !== 200) break;
      let parsed = null;
      try {
        parsed = JSON.parse(status.text);
      } catch {
        /* ignore */
      }
      const state = parsed?.status ?? parsed?.state ?? '';
      if (['completed', 'succeeded', 'failed', 'cancelled', 'canceled'].includes(String(state))) {
        console.log(`\n  final state: ${state}`);
        if (parsed?.url) console.log(`  url: ${parsed.url}`);
        break;
      }
    }
  }
}

async function checkOutputAccess() {
  console.log('\n=== AGNES OUTPUT NOTE ===');
  console.log(
    '  Image CDN URLs are hotlink-protected (403), so the image provider requests b64_json inline.',
  );
  console.log(
    '  Video downloads fall back to the authenticated /videos/{id}/content endpoint.',
  );
}

await supabase();
await llm();
await pollinations();
await agnes();
await checkOutputAccess();

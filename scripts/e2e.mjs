/**
 * npm run verify:e2e
 * Full authenticated flow against the running dev server:
 * temp user -> password session -> profile/usage -> refine -> image -> history -> video -> cleanup.
 * Requires the dev server on http://localhost:3000 and 0002_grants.sql applied.
 */
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

const env = {};
for (const line of readFileSync('.env.local', 'utf8').split('\n')) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
  if (m) env[m[1]] = m[2].trim();
}

const SUPABASE = (env.NEXT_PUBLIC_SUPABASE_URL ?? '').replace(/\/+$/, '');
const ANON = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE = env.SUPABASE_SERVICE_ROLE_KEY;
const APP = (env.APP_URL ?? 'http://localhost:3000').replace(/\/+$/, '');
const ref = new URL(SUPABASE).hostname.split('.')[0];
const email = `e2e-${Date.now()}@example.com`;
const password = `E2e-${randomUUID().slice(0, 12)}`;
const admin = {
  apikey: SERVICE,
  authorization: `Bearer ${SERVICE}`,
  'content-type': 'application/json',
};

let cookie = '';
let userId = null;
const createdIds = [];

function cookieFromSession(session) {
  const value = `base64-${Buffer.from(JSON.stringify(session)).toString('base64url')}`;
  const key = `sb-${ref}-auth-token`;
  if (encodeURIComponent(value).length <= 3180) return `${key}=${value}`;
  const chunks = [];
  for (let i = 0; i * 3180 < value.length; i++) {
    chunks.push(`${key}.${i}=${value.slice(i * 3180, (i + 1) * 3180)}`);
  }
  return chunks.join('; ');
}

async function api(path, init = {}, timeout = 150_000) {
  const res = await fetch(`${APP}${path}`, {
    ...init,
    headers: {
      'content-type': 'application/json',
      cookie,
      ...(init.headers ?? {}),
    },
    signal: AbortSignal.timeout(timeout),
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* ignore */
  }
  return { status: res.status, json, text };
}

function report(label, res) {
  const error = res.json?.error;
  console.log(
    `${label}: ${res.status}${error ? ` (${error.code}: ${error.message})` : ''}${
      res.status >= 300 ? ` ${res.text.replace(/\s+/g, ' ').slice(0, 180)}` : ''
    }`,
  );
}

async function createUser() {
  const res = await fetch(`${SUPABASE}/auth/v1/admin/users`, {
    method: 'POST',
    headers: admin,
    body: JSON.stringify({
      email,
      password,
      email_confirm: true,
      user_metadata: { display_name: 'E2E Tester' },
    }),
    signal: AbortSignal.timeout(60_000),
  });
  const json = await res.json().catch(() => ({}));
  console.log(`create user: ${res.status}`);
  return json.id ?? null;
}

async function signIn() {
  const res = await fetch(`${SUPABASE}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: ANON, 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
    signal: AbortSignal.timeout(60_000),
  });
  const json = await res.json().catch(() => ({}));
  console.log(`sign-in: ${res.status}`);
  if (!json.access_token) return false;
  cookie = cookieFromSession(json);
  return true;
}

async function cleanup() {
  for (const id of createdIds.reverse()) {
    const res = await api(`/api/generations/${id}`, { method: 'DELETE' }, 60_000);
    console.log(`cleanup generation ${id.slice(0, 8)}: ${res.status}`);
  }
  if (userId) {
    const res = await fetch(`${SUPABASE}/auth/v1/admin/users/${userId}`, {
      method: 'DELETE',
      headers: admin,
      signal: AbortSignal.timeout(60_000),
    });
    console.log(`cleanup user: ${res.status}`);
  }
}

async function main() {
  console.log(`app=${APP}`);
  userId = await createUser();
  if (!userId) return;

  if (!(await signIn())) return;

  const profile = await api('/api/profile');
  report('GET /api/profile', profile);
  if (profile.status !== 200) {
    console.log('\nDB privileges are not applied yet. Run supabase/migrations/0002_grants.sql.');
    return;
  }
  console.log(`  display_name=${profile.json?.profile?.display_name}`);

  const usage = await api('/api/usage');
  report('GET /api/usage', usage);
  if (usage.status === 200) {
    console.log(
      `  limits refine=${usage.json.limits.refine} image=${usage.json.limits.image} video=${usage.json.limits.video}`,
    );
  }

  const providers = await api('/api/providers');
  report('GET /api/providers', providers);
  if (providers.status === 200) {
    console.log(
      `  refinement=${providers.json.refinement.provider} image=${providers.json.image
        .map((p) => `${p.id}${p.configured ? '*' : ''}`)
        .join(',')} video=${providers.json.video.map((p) => `${p.id}${p.configured ? '*' : ''}`).join(',')}`,
    );
  }

  const refine = await api('/api/refine', {
    method: 'POST',
    body: JSON.stringify({
      original_prompt: 'a lighthouse in a storm at dusk',
      generation_type: 'image',
      provider: 'agnes',
      model: 'agnes-image-2.1-flash',
      refinement_mode: 'standard',
      aspect_ratio: '16:9',
    }),
  });
  report('POST /api/refine', refine);
  const refined =
    refine.status === 200
      ? refine.json.refinement.refined_prompt
      : 'A dramatic lighthouse on a basalt cliff during a storm at dusk, cinematic 16:9 composition, wet stone, sweeping beam, indigo storm clouds, volumetric light.';

  const image = await api('/api/generate/image', {
    method: 'POST',
    body: JSON.stringify({
      client_request_id: randomUUID(),
      original_prompt: 'a lighthouse in a storm at dusk',
      refined_prompt: refined,
      refinement_mode: 'standard',
      provider: 'agnes',
      model: 'agnes-image-2.1-flash',
      aspect_ratio: '16:9',
      seed: 1234,
    }),
  });
  report('POST /api/generate/image', image);
  if (image.status === 200) {
    const generation = image.json.generation;
    createdIds.push(generation.id);
    console.log(
      `  status=${generation.status} bytes=${generation.bytes} url=${generation.url ? 'signed' : 'missing'}`,
    );
  }

  const history = await api('/api/generations?limit=5');
  report('GET /api/generations', history);
  if (history.status === 200) console.log(`  count=${history.json.generations.length}`);

  const video = await api('/api/generate/video', {
    method: 'POST',
    body: JSON.stringify({
      client_request_id: randomUUID(),
      original_prompt: 'slow pan across a calm ocean at sunset',
      refined_prompt:
        'Slow pan across a calm ocean at sunset, cinematic, gentle motion, warm amber highlights on the water.',
      refinement_mode: 'standard',
      provider: 'huggingface',
      model: 'ltx-video-distilled',
      duration_seconds: 5,
      camera_movement: 'pan',
      motion_intensity: 0.5,
    }),
  });
  report('POST /api/generate/video', video);
  if (video.status === 202 && video.json?.generation?.id) {
    const id = video.json.generation.id;
    createdIds.push(id);
    console.log(
      `  video status=${video.json.generation.status} bytes=${video.json.generation.bytes} url=${video.json.generation.url ? 'signed' : 'missing'}`,
    );
    if (video.json.generation.status !== 'completed') {
      const job = await api(`/api/jobs/${id}`, {}, 90_000);
      report('GET /api/jobs/[id]', job);
    }
  }
}

try {
  await main();
} catch (error) {
  console.error('E2E ERROR', error instanceof Error ? error.message : error);
} finally {
  await cleanup();
}

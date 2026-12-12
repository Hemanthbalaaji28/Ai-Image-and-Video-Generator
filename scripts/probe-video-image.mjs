/** npm run probe:video-image — tests Agnes image-to-video payload shapes. */
import { readFileSync } from 'node:fs';

const env = {};
for (const line of readFileSync('.env.local', 'utf8').split('\n')) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
  if (m) env[m[1]] = m[2].trim();
}

const BASE = (env.AGNES_BASE_URL ?? '').replace(/\/+$/, '');
const KEY = env.AGNES_API_KEY;
const headers = { 'content-type': 'application/json', authorization: `Bearer ${KEY}` };
const model = env.AGNES_VIDEO_MODEL ?? 'agnes-video-2.5-flash';
const image = 'https://picsum.photos/id/1015/1280/720';

const variants = [
  { label: 'image_url', body: { model, prompt: 'gentle camera push in', mode: 'image', size: '720P', seconds: 5, image_url: image } },
  { label: 'image', body: { model, prompt: 'gentle camera push in', mode: 'image', size: '720P', seconds: 5, image } },
  { label: 'first_frame_image', body: { model, prompt: 'gentle camera push in', mode: 'image', size: '720P', seconds: 5, first_frame_image: image } },
  { label: 'source_image', body: { model, prompt: 'gentle camera push in', mode: 'image', size: '720P', seconds: 5, source_image: image } },
  { label: 'init_image', body: { model, prompt: 'gentle camera push in', mode: 'image', size: '720P', seconds: 5, init_image: image } },
  { label: 'image no seconds', body: { model, prompt: 'gentle camera push in', mode: 'image', size: '720P', image_url: image } },
  { label: 'image bare', body: { model, prompt: 'gentle camera push in', mode: 'image', size: '720P' } },
  { label: 'text retry', body: { model, prompt: 'slow pan across a calm ocean at sunset, cinematic', mode: 'text', size: '720P', seconds: 5 } },
];

for (const { label, body } of variants) {
  const started = Date.now();
  try {
    const res = await fetch(`${BASE}/videos`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(90_000),
    });
    const text = await res.text();
    console.log(`\n[${label}] ${res.status} in ${Date.now() - started}ms`);
    console.log('  ' + text.replace(/\s+/g, ' ').slice(0, 500));
    if (res.ok) break;
  } catch (error) {
    console.log(`\n[${label}] ERROR ${error instanceof Error ? error.message : error}`);
  }
}

const longPrompt = 'A cinematic slow pan across a stormy ocean at sunset, '.repeat(50);
const longRes = await fetch(`${BASE}/videos`, {
  method: 'POST',
  headers,
  body: JSON.stringify({
    model,
    prompt: longPrompt.slice(0, 3000),
    mode: 'text',
    size: '720P',
    seconds: 5,
  }),
  signal: AbortSignal.timeout(90_000),
});
console.log(`\n[long prompt ${Math.min(longPrompt.length, 3000)} chars] ${longRes.status}`);
console.log('  ' + (await longRes.text()).replace(/\s+/g, ' ').slice(0, 500));

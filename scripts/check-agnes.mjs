/** npm run check:agnes — probes Agnes chat models and both video models. */
import { readFileSync } from 'node:fs';

const env = {};
for (const line of readFileSync('.env.local', 'utf8').split('\n')) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
  if (m) env[m[1]] = m[2].trim();
}

const BASE = (env.AGNES_BASE_URL ?? '').replace(/\/+$/, '');
const KEY = env.AGNES_API_KEY;
const headers = { 'content-type': 'application/json', authorization: `Bearer ${KEY}` };

async function timed(label, url, init) {
  const started = Date.now();
  try {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(120_000) });
    const text = await res.text();
    console.log(`\n[${label}] ${res.status} in ${Date.now() - started}ms`);
    console.log('  ' + text.replace(/\s+/g, ' ').slice(0, 500));
    return { status: res.status, text };
  } catch (error) {
    console.log(`\n[${label}] ERROR ${Date.now() - started}ms ${error instanceof Error ? error.message : error}`);
    return { status: 0, text: '' };
  }
}

console.log('=== AGNES CHAT ===');
for (const model of ['agnes-2.5-flash', 'agnes-3.0-flash', 'agnes-2.5-pro']) {
  await timed(model, `${BASE}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: 'Return only JSON.' },
        { role: 'user', content: 'Rewrite "a lighthouse in a storm" as a short cinematic image prompt. Return {"refined_prompt":"..."}.' },
      ],
      stream: false,
      max_tokens: 300,
      response_format: {
        type: 'json_schema',
        json_schema: {
          name: 'probe',
          strict: true,
          schema: {
            type: 'object',
            additionalProperties: false,
            required: ['refined_prompt'],
            properties: { refined_prompt: { type: 'string' } },
          },
        },
      },
    }),
  });
}

console.log('\n=== AGNES CHAT CLIENT COMPAT (3.0-flash) ===');
const prompt = 'Rewrite "a lighthouse in a storm" as a short cinematic image prompt. Return {"refined_prompt":"..."} only.';
const schema = {
  type: 'json_schema',
  json_schema: {
    name: 'probe',
    strict: true,
    schema: {
      type: 'object',
      additionalProperties: false,
      required: ['refined_prompt'],
      properties: { refined_prompt: { type: 'string' } },
    },
  },
};
const messages = [
  { role: 'system', content: 'Return only JSON.' },
  { role: 'user', content: prompt },
];
await timed('max_completion_tokens + reasoning params + strict', `${BASE}/chat/completions`, {
  method: 'POST',
  headers,
  body: JSON.stringify({
    model: 'agnes-3.0-flash',
    messages,
    stream: false,
    max_completion_tokens: 500,
    include_reasoning: false,
    reasoning_effort: 'low',
    temperature: 0.6,
    top_p: 0.95,
    response_format: schema,
  }),
});
await timed('max_tokens + strict, no reasoning params', `${BASE}/chat/completions`, {
  method: 'POST',
  headers,
  body: JSON.stringify({
    model: 'agnes-3.0-flash',
    messages,
    stream: false,
    max_tokens: 500,
    temperature: 0.6,
    top_p: 0.95,
    response_format: schema,
  }),
});

console.log('\n=== AGNES VIDEO MODELS ===');
for (const model of ['agnes-video-2.5', 'agnes-video-2.5-flash']) {
  await timed(model, `${BASE}/videos`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      prompt: 'slow pan across a calm ocean at sunset, cinematic, gentle motion',
      mode: 'text',
      size: '720P',
      seconds: 5,
    }),
  });
}

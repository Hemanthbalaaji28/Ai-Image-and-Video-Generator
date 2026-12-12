/**
 * npm run verify:groq
 * Reads .env.local. Never prints the key.
 */
import { readFileSync } from 'node:fs';

try {
  for (const line of readFileSync('.env.local', 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z_0-9]+)\s*=\s*(.*)$/);
    if (m && !process.env[m[1]]) {
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, '').trim();
    }
  }
} catch {
  console.error('Could not read .env.local');
  process.exit(1);
}

const KEY = process.env.LLM_API_KEY;
const BASE = process.env.LLM_BASE_URL ?? 'https://api.groq.com/openai/v1';
const MODEL = process.env.LLM_MODEL ?? 'openai/gpt-oss-120b';
if (!KEY) {
  console.error('LLM_API_KEY missing in .env.local');
  process.exit(1);
}

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: [
    'refined_prompt',
    'negative_prompt',
    'style',
    'composition',
    'lighting',
    'palette',
    'subject',
    'intent_preserved',
  ],
  properties: {
    refined_prompt: { type: 'string' },
    negative_prompt: { type: 'string' },
    style: { type: 'string' },
    composition: { type: 'string' },
    lighting: { type: 'string' },
    palette: { type: 'string' },
    subject: { type: 'string' },
    intent_preserved: { type: 'boolean' },
  },
};

async function main() {
  console.log('1. Model availability (list, because IDs contain a slash)');
  const meta = await fetch(`${BASE}/models`, {
    headers: { authorization: `Bearer ${KEY}` },
  });
  console.log('   HTTP', meta.status);
  if (!meta.ok) {
    console.error(await meta.text());
    process.exit(1);
  }
  const list = (await meta.json()) as { data?: Array<{ id?: string }> };
  const ids = (list.data ?? []).map((m) => m.id);
  console.log(
    '   target present:',
    ids.includes(MODEL) ? 'YES' : `NO — saw ${ids.slice(0, 8).join(', ')}`
  );

  console.log('\n2. Real refinement (strict JSON, include_reasoning:false, effort:low)');
  const t0 = Date.now();
  const res = await fetch(`${BASE}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` },
    body: JSON.stringify({
      model: MODEL,
      messages: [
        {
          role: 'system',
          content:
            'You are a prompt director for AI image generation. Preserve the user subject exactly. Return only the JSON object. Use an empty string for negative_prompt if unsupported.',
        },
        {
          role: 'user',
          content:
            'ORIGINAL IDEA: a lighthouse in a storm at dusk\nTARGET: pollinations / flux\nPROMPT FORMAT: prose\nNEGATIVE PROMPT SUPPORTED: no — return empty string\nASPECT RATIO: 16:9\nDEPTH: full cinematic direction',
        },
      ],
      max_completion_tokens: 4096,
      temperature: 0.6,
      top_p: 0.95,
      include_reasoning: false,
      reasoning_effort: 'low',
      response_format: {
        type: 'json_schema',
        json_schema: { name: 'prompt_refinement', strict: true, schema: SCHEMA },
      },
      stream: false,
    }),
  });

  console.log('   HTTP', res.status, `in ${Date.now() - t0}ms`);
  console.log('   tokens remaining:', res.headers.get('x-ratelimit-remaining-tokens'));
  if (!res.ok) {
    console.error('   BODY:', await res.text());
    process.exit(1);
  }

  const json = (await res.json()) as {
    choices?: Array<{ finish_reason?: string; message?: { content?: string } }>;
    usage?: unknown;
  };
  console.log('   finish_reason:', json.choices?.[0]?.finish_reason);
  console.log('   usage:', JSON.stringify(json.usage));
  const parsed = JSON.parse(json.choices?.[0]?.message?.content ?? '{}');
  const missing = Object.keys(SCHEMA.properties).filter((k) => !(k in parsed));
  console.log('   schema keys:', missing.length === 0 ? 'PASS' : `MISSING ${missing.join(', ')}`);
  console.log('   refined_prompt:', parsed.refined_prompt);
  console.log('\nDone.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

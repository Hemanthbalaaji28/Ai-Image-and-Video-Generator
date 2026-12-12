/** npm run check:env — reports whether optional secrets are set, without printing them. */
import { readFileSync } from 'node:fs';

const env = {};
for (const line of readFileSync('.env.local', 'utf8').split('\n')) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
  if (m) env[m[1]] = m[2].trim();
}

for (const key of [
  'HF_TOKEN',
  'HF_VIDEO_SPACE',
  'HF_VIDEO_API',
  'LLM_PROVIDER',
  'LLM_MODEL',
  'AGNES_API_KEY',
  'POLLINATIONS_API_KEY',
  'REPLICATE_API_TOKEN',
  'FEATURE_VIDEO',
]) {
  const value = env[key];
  const display =
    key.endsWith('_KEY') || key.endsWith('_TOKEN')
      ? value
        ? `set (${value.length} chars, starts ${value.slice(0, 3)}…)`
        : 'EMPTY'
      : (value ?? 'EMPTY');
  console.log(`${key}: ${display}`);
}

/** npm run debug:refine — prints the raw refinement JSON and zod errors. */
import { readFileSync } from 'node:fs';

for (const line of readFileSync('.env.local', 'utf8').split('\n')) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
}

async function main() {
  const { chat } = await import('../src/lib/ai/client');
  const { groqChain } = await import('../src/lib/ai/groq');
  const { ImageRefinementSchema } = await import('../src/lib/ai/refine');
  const { getCapability } = await import('../src/lib/providers/registry');

  const cap = getCapability('image', 'agnes', 'agnes-image-2.1-flash');
  const system = `You are a prompt director for AI image generation. Rewrite the user's idea into a precise, model-ready prompt.

Rules:
- Preserve the user's subject and intent exactly. Never substitute a different subject.
- Add concrete visual direction: composition, lighting, palette, texture, lens where useful.
- Match the requested prompt format for the target model.
- If the target model does not support negative prompts, return an empty string for negative_prompt.
- Set intent_preserved=false only if you could not preserve the original intent.
- Return only the JSON object.`;

  const user = [
    'ORIGINAL IDEA: a lighthouse in a storm at dusk',
    'GENERATION TYPE: image',
    'TARGET: agnes / agnes-image-2.1-flash',
    `PROMPT FORMAT: ${cap.promptFormat}`,
    `NEGATIVE PROMPT SUPPORTED: ${cap.negativePrompt ? 'yes' : 'no — return empty string'}`,
    'ASPECT RATIO: 16:9',
    'DEPTH: Scene, composition, lighting, palette.',
  ].join('\n');

  const { text } = await chat(groqChain()[0], {
    system,
    user,
    jsonSchema: {
      name: 'image_prompt_refinement',
      schema: {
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
      },
    },
    maxOutputTokens: 4096,
    timeoutMs: 40_000,
  });

  console.log('RAW:\n' + text);

  const cleaned = text.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    const a = cleaned.indexOf('{');
    const b = cleaned.lastIndexOf('}');
    parsed = a >= 0 && b > a ? JSON.parse(cleaned.slice(a, b + 1)) : null;
  }

  const result = ImageRefinementSchema.safeParse(parsed);
  console.log('\nZOD:', result.success ? 'PASS' : JSON.stringify(result.error.issues, null, 2));
  if (!result.success) {
    console.log('KEYS:', parsed && typeof parsed === 'object' ? Object.keys(parsed) : parsed);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

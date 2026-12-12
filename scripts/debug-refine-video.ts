/** npm run debug:refine-video — prints raw video refinement JSON + zod issues. */
import { readFileSync } from 'node:fs';

for (const line of readFileSync('.env.local', 'utf8').split('\n')) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
}

async function main() {
  const { chat } = await import('../src/lib/ai/client');
  const { groqChain } = await import('../src/lib/ai/groq');
  const { VideoRefinementSchema } = await import('../src/lib/ai/refine');

  const schema = {
    type: 'object',
    additionalProperties: false,
    required: [
      'refined_prompt',
      'style',
      'camera_movement',
      'subject_movement',
      'scene_progression',
      'motion_intensity',
      'lighting',
      'palette',
      'subject',
      'intent_preserved',
    ],
    properties: {
      refined_prompt: { type: 'string' },
      style: { type: 'string' },
      camera_movement: { type: 'string' },
      subject_movement: { type: 'string' },
      scene_progression: { type: 'string' },
      motion_intensity: { type: 'string', enum: ['low', 'medium', 'high'] },
      lighting: { type: 'string' },
      palette: { type: 'string' },
      subject: { type: 'string' },
      intent_preserved: { type: 'boolean' },
    },
  };

  const started = Date.now();
  const { text } = await chat(groqChain()[0], {
    system: `You are a motion prompt director for AI video generation. Rewrite the user's idea into a temporal, model-ready video prompt.

Rules:
- Preserve the user's subject and intent exactly.
- Explicitly describe subject movement, camera movement, scene progression over the clip duration, and temporal continuity.
- Match the requested prompt format for the target model.
- Set intent_preserved=false only if you could not preserve the original intent.
- Return only the JSON object.`,
    user: [
      'ORIGINAL IDEA: slow pan across a calm ocean at sunset',
      'GENERATION TYPE: video',
      'TARGET: agnes / agnes-video-2.5-flash',
      'PROMPT FORMAT: temporal-beats',
      'TARGET DURATION: 5s',
      'ASPECT RATIO: 16:9',
      'DEPTH: Scene, composition, lighting, palette.',
    ].join('\n'),
    jsonSchema: { name: 'video_prompt_refinement', schema },
    maxOutputTokens: 3000,
    timeoutMs: 55_000,
  });

  console.log(`elapsed=${Date.now() - started}ms`);
  console.log('RAW:\n' + text);

  let parsed;
  try {
    parsed = JSON.parse(text.trim().replace(/^```(?:json)?/i, '').replace(/```$/, ''));
  } catch {
    const a = text.indexOf('{');
    const b = text.lastIndexOf('}');
    parsed = a >= 0 ? JSON.parse(text.slice(a, b + 1)) : null;
  }

  const result = VideoRefinementSchema.safeParse(parsed);
  console.log('\nZOD:', result.success ? 'PASS' : JSON.stringify(result.error.issues, null, 2));
  if (!result.success) {
    console.log('KEYS:', parsed && typeof parsed === 'object' ? Object.keys(parsed) : parsed);
    console.log('MOTION:', parsed?.motion_intensity, 'INTENT:', parsed?.intent_preserved);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

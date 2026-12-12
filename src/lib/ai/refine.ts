import 'server-only';
import { z } from 'zod';
import { chat, ProviderError } from './client';
import { groqChain } from './groq';
import { getCapability } from '@/lib/providers/registry';

export const ImageRefinementSchema = z.object({
  refined_prompt: z.string().min(20).max(2000),
  negative_prompt: z.string().max(1000).default(''),
  style: z.string().max(500).default(''),
  composition: z.string().max(2000).default(''),
  lighting: z.string().max(2000).default(''),
  palette: z.string().max(1000).default(''),
  subject: z.string().max(1000).default(''),
  intent_preserved: z.boolean(),
});

export const VideoRefinementSchema = z.object({
  refined_prompt: z.string().min(20).max(2000),
  style: z.string().max(500).default(''),
  camera_movement: z.string().max(500).default(''),
  subject_movement: z.string().max(1500).default(''),
  scene_progression: z.string().max(2000).default(''),
  motion_intensity: z.enum(['low', 'medium', 'high']).default('medium'),
  lighting: z.string().max(1500).default(''),
  palette: z.string().max(1000).default(''),
  subject: z.string().max(1000).default(''),
  intent_preserved: z.boolean(),
});

export type ImageRefinement = z.infer<typeof ImageRefinementSchema>;
export type VideoRefinement = z.infer<typeof VideoRefinementSchema>;
export type Refinement = ImageRefinement | VideoRefinement;

const IMAGE_JSON_SCHEMA = {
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
} as const;

const VIDEO_JSON_SCHEMA = {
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
} as const;

const IMAGE_SYSTEM = `You are a prompt director for AI image generation. Rewrite the user's idea into a precise, model-ready prompt.

Rules:
- Preserve the user's subject and intent exactly. Never substitute a different subject.
- Add concrete visual direction: composition, lighting, palette, texture, lens where useful.
- Match the requested prompt format for the target model.
- If the target model does not support negative prompts, return an empty string for negative_prompt.
- Set intent_preserved=false only if you could not preserve the original intent.
- Return only the JSON object.`;

const VIDEO_SYSTEM = `You are a motion prompt director for AI video generation. Rewrite the user's idea into a temporal, model-ready video prompt.

Rules:
- Preserve the user's subject and intent exactly.
- Explicitly describe subject movement, camera movement, scene progression over the clip duration, and temporal continuity.
- Match the requested prompt format for the target model.
- Set intent_preserved=false only if you could not preserve the original intent.
- Return only the JSON object.`;

export interface RefineInput {
  originalPrompt: string;
  generationType?: 'image' | 'video';
  provider: string;
  model: string;
  mode: 'quick' | 'standard' | 'professional';
  aspectRatio: string;
  durationSeconds?: number;
}

export async function refinePrompt(
  input: RefineInput
): Promise<{ data: Refinement; engine: string }> {
  const genType = input.generationType ?? 'image';
  const cap = getCapability(genType, input.provider, input.model);
  const depth = {
    quick: 'Light polish. Two sentences.',
    standard: 'Scene, composition, lighting, palette.',
    professional: 'Full cinematic direction including lens, atmosphere, and precision cues.',
  }[input.mode];

  const isVideo = genType === 'video';
  const req = {
    system: isVideo ? VIDEO_SYSTEM : IMAGE_SYSTEM,
    user: [
      `ORIGINAL IDEA: ${input.originalPrompt}`,
      `GENERATION TYPE: ${genType}`,
      `TARGET: ${input.provider} / ${input.model}`,
      `PROMPT FORMAT: ${cap.promptFormat}`,
      isVideo
        ? `TARGET DURATION: ${input.durationSeconds ?? 5}s`
        : `NEGATIVE PROMPT SUPPORTED: ${cap.negativePrompt ? 'yes' : 'no — return empty string'}`,
      `ASPECT RATIO: ${input.aspectRatio}`,
      `DEPTH: ${depth}`,
    ].join('\n'),
    jsonSchema: {
      name: isVideo ? 'video_prompt_refinement' : 'image_prompt_refinement',
      schema: (isVideo ? VIDEO_JSON_SCHEMA : IMAGE_JSON_SCHEMA) as unknown as Record<string, unknown>,
    },
    maxOutputTokens: 3000,
    timeoutMs: 30_000,
  };

  let lastErr: unknown;
  for (const cfg of groqChain()) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const { text, engine } = await chat(cfg, req);
        const raw = clampRefinedPrompt(extractJson(text));
        if (isVideo) {
          const parsed = VideoRefinementSchema.safeParse(raw);
          if (!parsed.success) {
            lastErr = new Error('schema validation failed');
            continue;
          }
          if (!parsed.data.intent_preserved) {
            lastErr = new Error('intent not preserved');
            continue;
          }
          return { data: parsed.data, engine };
        } else {
          const parsed = ImageRefinementSchema.safeParse(raw);
          if (!parsed.success) {
            lastErr = new Error('schema validation failed');
            continue;
          }
          if (!parsed.data.intent_preserved) {
            lastErr = new Error('intent not preserved');
            continue;
          }
          if (!cap.negativePrompt) parsed.data.negative_prompt = '';
          return { data: parsed.data, engine };
        }
      } catch (e) {
        lastErr = e;
        if (e instanceof ProviderError) {
          if (e.status === 401 || e.status === 403 || e.status === 500) break;
          if (e.status === 504) break;
          if (e.status === 429) {
            if (attempt === 0) {
              await new Promise((r) => setTimeout(r, (e.retryAfterSeconds ?? 2) * 1000));
              continue;
            }
            break;
          }
          if (!e.retryable) break;
        }
      }
    }
  }

  throw new ProviderError(
    `Refinement failed: ${lastErr instanceof Error ? lastErr.message : 'unknown'}`,
    (lastErr as { status?: number })?.status ?? 502,
    true
  );
}

function clampRefinedPrompt(value: unknown): unknown {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const record = value as Record<string, unknown>;
    if (typeof record.refined_prompt === 'string') {
      record.refined_prompt = record.refined_prompt.trim().slice(0, 2000);
    }
  }
  return value;
}

function extractJson(text: string): unknown {
  const t = text.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  try {
    return JSON.parse(t);
  } catch {
    /* fall through */
  }
  const a = t.indexOf('{');
  const b = t.lastIndexOf('}');
  if (a >= 0 && b > a) {
    try {
      return JSON.parse(t.slice(a, b + 1));
    } catch {
      /* fall through */
    }
  }
  return null;
}

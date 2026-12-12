import 'server-only';
import { z } from 'zod';

const optionalNonEmpty = z
  .string()
  .optional()
  .transform((v) => {
    const t = v?.trim();
    return t ? t : undefined;
  });

const schema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(20),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),

  LLM_PROVIDER: z.string().min(1).default('groq'),
  LLM_BASE_URL: z.string().url().default('https://api.groq.com/openai/v1'),
  LLM_MODEL: z.string().min(1).default('openai/gpt-oss-120b'),
  LLM_FALLBACK_MODEL: z.string().min(1).default('openai/gpt-oss-20b'),
  LLM_API_KEY: optionalNonEmpty,

  POLLINATIONS_BASE_URL: z.string().url().default('https://gen.pollinations.ai'),
  POLLINATIONS_API_KEY: optionalNonEmpty,

  STABILITY_BASE_URL: z.string().url().default('https://api.stability.ai'),
  STABILITY_API_KEY: optionalNonEmpty,

  FEATURE_VIDEO: z.enum(['true', 'false']).default('false'),
  HF_TOKEN: optionalNonEmpty,
  HF_VIDEO_SPACE: z.string().min(1).default('Lightricks/ltx-video-distilled'),
  HF_VIDEO_API: z.string().min(1).default('text_to_video'),
  AGNES_BASE_URL: z.string().url().default('https://apihub.agnes-ai.com/v1'),
  AGNES_API_KEY: optionalNonEmpty,
  AGNES_VIDEO_MODEL: z.string().min(1).default('agnes-video-2.5-flash'),
  REPLICATE_BASE_URL: z.string().url().default('https://api.replicate.com/v1'),
  REPLICATE_API_TOKEN: optionalNonEmpty,
  REPLICATE_WEBHOOK_SIGNING_SECRET: optionalNonEmpty,
  APP_URL: optionalNonEmpty,

  DAILY_LIMIT_REFINE: z.coerce.number().int().positive().default(40),
  DAILY_LIMIT_IMAGE: z.coerce.number().int().positive().default(20),
  DAILY_LIMIT_VIDEO: z.coerce.number().int().positive().default(4),
  REFINE_BURST_PER_MIN: z.coerce.number().int().positive().default(3),
  STORAGE_CAP_BYTES: z.coerce.number().int().positive().default(268435456),
  MAX_IMAGE_BYTES: z.coerce.number().int().positive().default(10485760),
  MAX_VIDEO_BYTES: z.coerce.number().int().positive().default(52428800),
  RETENTION_DAYS: z.coerce.number().int().positive().default(7),
  SIGNED_URL_TTL_SECONDS: z.coerce.number().int().positive().default(3600),
  CRON_SECRET: z.string().min(16),
});

export type ServerEnv = z.infer<typeof schema>;

let cached: ServerEnv | null = null;

export function getEnv(): ServerEnv {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error(
      'Invalid server environment:\n' +
        parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n') +
        '\nSet these in .env.local (dev) or Vercel Environment Variables (prod).'
    );
  }
  cached = parsed.data;
  return cached;
}

export const env: ServerEnv = new Proxy({} as ServerEnv, {
  get(_target, prop: keyof ServerEnv) {
    return getEnv()[prop];
  },
});

export const flags = {
  get video(): boolean {
    return (process.env.FEATURE_VIDEO ?? 'false') === 'true';
  },
} as const;

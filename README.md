# AI Creative Studio

Image-first MVP built with Next.js App Router, TypeScript, Tailwind CSS, and Supabase, using server-side environment variables for AI provider API keys.

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Add your Supabase URL/keys and provider API keys in `.env.local` (already created with blank placeholders, and ignored by Git).

3. Run the database migration in the Supabase SQL Editor:
   - `supabase/migrations/0001_init.sql`

## Verify

```bash
npm run verify:groq
npm run typecheck
npm run lint
npm run dev
```

## API Endpoints

- `POST /api/refine` — AI prompt refinement (Groq `openai/gpt-oss-120b` with `openai/gpt-oss-20b` fallback)
- `POST /api/generate/image` — Image generation (Pollinations / Stability adapters) + Supabase Storage persistence
- `POST /api/generate/video` — Async video job creation (feature-flagged behind `FEATURE_VIDEO=true`)
- `GET /api/jobs/[id]` — Async video job polling + persistence on completion
- `POST /api/webhooks/replicate` — Verified Replicate webhook receiver
- `GET /api/generations` — List user's generation history with signed URLs
- `GET / DELETE /api/generations/[id]` — Fetch or delete a generation and its Storage file
- `GET /api/refinements` — List user's prompt refinement history
- `GET /api/usage` — Daily quotas, remaining credits, storage usage, and 7-day events
- `GET / PATCH /api/profile` — View/update display name and per-user daily limits
- `GET /api/providers` — Public model catalog and server configuration status
- `GET /api/cron/retention` — Daily retention purge (authenticated via `CRON_SECRET`)
- `GET /auth/callback` — Supabase Auth code exchange callback

## Architecture Rules

1. All AI and generation API calls stay on the server.
2. The frontend never talks directly to generation providers.
3. Generated media is validated (magic bytes + size) and uploaded to Supabase Storage before marking a generation `completed`.
4. Temporary provider URLs are never stored as permanent media records.
5. Daily quotas and burst limits are enforced atomically in Postgres and refunded on failure.
6. Video generation remains disabled (`FEATURE_VIDEO=false`) behind provider-independent interfaces until image MVP is verified.

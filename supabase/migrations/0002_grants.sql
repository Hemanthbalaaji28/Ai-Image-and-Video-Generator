-- ============================================================
-- AI Creative Studio — API role privileges
-- Run this in the Supabase SQL Editor after 0001_init.sql.
-- Without it PostgREST returns 42501 (permission denied) even
-- for the service_role key.
-- ============================================================

grant usage on schema public to anon, authenticated, service_role;

-- Server client used by the Next.js API routes (bypasses RLS, still needs grants)
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- Browser-side reads (RLS policies still apply). No write grants:
-- profile updates go through /api/profile so users cannot raise their own quotas.
grant select on public.profiles,
                public.generations,
                public.usage_events,
                public.prompt_refinements,
                public.generation_jobs
  to authenticated;

revoke update on public.profiles from anon, authenticated;

-- Apply the same grants to objects created later.
alter default privileges in schema public
  grant all on tables to service_role;
alter default privileges in schema public
  grant all on sequences to service_role;
alter default privileges in schema public
  grant execute on functions to service_role;

-- Make PostgREST pick up the new privileges immediately.
notify pgrst, 'reload schema';

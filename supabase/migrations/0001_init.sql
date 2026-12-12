-- ============================================================
-- AI Creative Studio — initial schema
-- Image-first MVP with server-managed API keys.
-- Video tables exist behind FEATURE_VIDEO=false.
-- ============================================================
create extension if not exists pgcrypto;

create type generation_type   as enum ('image', 'video');
create type generation_status as enum ('pending', 'processing', 'persisting', 'completed', 'failed');
create type usage_op          as enum ('refine', 'image', 'video');
create type usage_status      as enum ('ok', 'failed', 'blocked');

create table public.profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  email         text not null,
  display_name  text not null default '',
  daily_limits  jsonb not null default '{}'::jsonb,
  storage_bytes bigint not null default 0,
  created_at    timestamptz not null default now()
);

create table public.prompt_refinements (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.profiles(id) on delete cascade,
  generation_type generation_type not null,
  refinement_mode text not null,
  original_prompt text not null,
  refined_prompt  text not null,
  schema_json     jsonb not null,
  target_provider text not null,
  target_model    text not null,
  engine          text not null,
  created_at      timestamptz not null default now()
);
create index on public.prompt_refinements (user_id, created_at desc);

create table public.usage_events (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  op         usage_op not null,
  provider   text not null,
  status     usage_status not null default 'ok',
  created_at timestamptz not null default now()
);
create index on public.usage_events (user_id, op, created_at desc);

create table public.generations (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references public.profiles(id) on delete cascade,
  client_request_id uuid not null,
  type              generation_type not null,
  status            generation_status not null default 'pending',
  original_prompt   text not null,
  refined_prompt    text not null,
  negative_prompt   text,
  refinement_mode   text not null,
  provider          text not null,
  model             text not null,
  params            jsonb not null default '{}'::jsonb,
  storage_bucket    text,
  storage_path      text,
  mime_type         text,
  bytes             bigint,
  width             int,
  height            int,
  provider_job_id   text,
  usage_event_id    uuid references public.usage_events(id) on delete set null,
  error_code        text,
  error_message     text,
  created_at        timestamptz not null default now(),
  completed_at      timestamptz,
  expires_at        timestamptz,
  unique (user_id, client_request_id)
);
create index on public.generations (user_id, created_at desc);
create index on public.generations (status) where status in ('pending', 'processing', 'persisting');
create index on public.generations (expires_at) where expires_at is not null;

-- Reserved for video activation. Unused while FEATURE_VIDEO=false.
create table public.generation_jobs (
  id                uuid primary key default gen_random_uuid(),
  generation_id     uuid not null references public.generations(id) on delete cascade,
  provider          text not null,
  provider_job_id   text not null,
  status            generation_status not null default 'pending',
  webhook_secret_id text,
  last_polled_at    timestamptz,
  error_message     text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (provider, provider_job_id)
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1))
  )
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

alter table public.profiles           enable row level security;
alter table public.generations        enable row level security;
alter table public.usage_events       enable row level security;
alter table public.prompt_refinements enable row level security;
alter table public.generation_jobs    enable row level security;

create policy profiles_select on public.profiles
  for select to authenticated using (id = auth.uid());
create policy profiles_update on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy generations_select on public.generations
  for select to authenticated using (user_id = auth.uid());
create policy generations_delete on public.generations
  for delete to authenticated using (user_id = auth.uid());

create policy usage_select on public.usage_events
  for select to authenticated using (user_id = auth.uid());

create policy refinements_select on public.prompt_refinements
  for select to authenticated using (user_id = auth.uid());
create policy refinements_delete on public.prompt_refinements
  for delete to authenticated using (user_id = auth.uid());

create policy jobs_select on public.generation_jobs
  for select to authenticated using (
    exists (
      select 1 from public.generations g
      where g.id = generation_id and g.user_id = auth.uid()
    )
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('generations', 'generations', false, 52428800,
        array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm'])
on conflict (id) do nothing;

create policy generations_media_read on storage.objects
  for select to authenticated using (
    bucket_id = 'generations'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create or replace function public.consume_quota(
  p_user_id uuid,
  p_op      usage_op,
  p_provider text,
  p_limit   int,
  p_burst_limit int default 6,
  p_burst_window interval default interval '60 seconds'
) returns table (allowed boolean, used_today int, event_id uuid)
language plpgsql security definer set search_path = public as $$
declare v_used int; v_burst int; v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtext(p_user_id::text || ':' || p_op::text));

  select count(*) into v_used
  from public.usage_events
  where user_id = p_user_id and op = p_op
    and created_at >= date_trunc('day', now())
    and status <> 'failed';

  select count(*) into v_burst
  from public.usage_events
  where user_id = p_user_id and op = p_op
    and created_at >= now() - p_burst_window
    and status <> 'failed';

  if v_used >= p_limit or v_burst >= p_burst_limit then
    insert into public.usage_events (user_id, op, provider, status)
    values (p_user_id, p_op, p_provider, 'blocked') returning id into v_id;
    return query select false, v_used, v_id;
    return;
  end if;

  insert into public.usage_events (user_id, op, provider, status)
  values (p_user_id, p_op, p_provider, 'ok') returning id into v_id;
  return query select true, v_used + 1, v_id;
end $$;

create or replace function public.refund_quota(p_event_id uuid)
returns void language sql security definer set search_path = public as $$
  update public.usage_events set status = 'failed' where id = p_event_id;
$$;

create or replace function public.try_reserve_storage(
  p_user_id uuid, p_bytes bigint, p_cap bigint
) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_current bigint;
begin
  perform pg_advisory_xact_lock(hashtext(p_user_id::text || ':storage'));
  select storage_bytes into v_current from public.profiles where id = p_user_id for update;
  if v_current + p_bytes > p_cap then return false; end if;
  update public.profiles set storage_bytes = storage_bytes + p_bytes where id = p_user_id;
  return true;
end $$;

create or replace function public.release_storage(p_user_id uuid, p_bytes bigint)
returns void language sql security definer set search_path = public as $$
  update public.profiles
  set storage_bytes = greatest(0, storage_bytes - p_bytes)
  where id = p_user_id;
$$;

create or replace function public.expired_generations(p_limit int default 200)
returns table (id uuid, user_id uuid, storage_bucket text, storage_path text, bytes bigint)
language sql security definer set search_path = public as $$
  select id, user_id, storage_bucket, storage_path, bytes
  from public.generations
  where expires_at is not null and expires_at < now()
  order by expires_at limit p_limit;
$$;

revoke all on function public.consume_quota(uuid, usage_op, text, int, int, interval) from public, anon, authenticated;
revoke all on function public.refund_quota(uuid) from public, anon, authenticated;
revoke all on function public.try_reserve_storage(uuid, bigint, bigint) from public, anon, authenticated;
revoke all on function public.release_storage(uuid, bigint) from public, anon, authenticated;
revoke all on function public.expired_generations(int) from public, anon, authenticated;

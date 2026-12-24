-- Run once in a new restaurant-owned Supabase project.
-- A conditional UPDATE with a revision predicate prevents lost writes.
create table if not exists public.rayato_kitchens (
  id text primary key check (id in ('test','orders')),
  revision integer not null check (revision >= 0),
  state jsonb not null check ((state->>'revision')::integer = revision),
  updated_at timestamptz not null default now()
);
alter table public.rayato_kitchens enable row level security;
revoke all on public.rayato_kitchens from public, anon, authenticated, service_role;
grant select,insert,update on public.rayato_kitchens to service_role;

-- Atomic quota for optional model calls. Uses UTC minute buckets.
create table if not exists public.rayato_quota (
  account uuid primary key,
  bucket bigint not null, hits integer not null
);
alter table public.rayato_quota enable row level security;
revoke all on public.rayato_quota from public, anon, authenticated, service_role;
grant select,insert,update on public.rayato_quota to service_role;
create or replace function public.rayato_allow_assistant(actor uuid)
returns boolean language sql security invoker set search_path = ''
as $$
 insert into public.rayato_quota as q (account,bucket,hits)
 values (actor,floor(extract(epoch from now())/60)::bigint,1)
 on conflict (account) do update
 set bucket=excluded.bucket,hits=case when q.bucket=excluded.bucket then q.hits+1 else 1 end
 returning hits<=5
$$;
revoke all on function public.rayato_allow_assistant(uuid) from public, anon, authenticated;
grant execute on function public.rayato_allow_assistant(uuid) to service_role;

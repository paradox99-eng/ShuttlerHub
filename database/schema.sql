-- ShuttlerHub schema and access policies for an empty Supabase project.
-- Run once as postgres. Configure the admin email in a private copy only.
-- The default NULL comparison denies all app admin access.
begin;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

create function private.is_admin()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.users as u
    where u.id = auth.uid()
      and u.email_confirmed_at is not null
      and lower(u.email) = null::text  -- replace null::text with the quoted, lowercase admin email
  );
$$;

create function public.is_shuttlerhub_admin()
returns boolean
language sql stable security invoker
set search_path = ''
as $$
  select private.is_admin();
$$;

create function private.valid_score(points int[], best_of int)
returns boolean
language plpgsql immutable
set search_path = ''
as $$
declare
  p int;
  a int := 0;
  b int := 0;
  wa int := 0;
  wb int := 0;
begin
  if points is null or cardinality(points) > 177 or best_of not in (1, 3) then
    return false;
  end if;
  foreach p in array points loop
    if p is null or p not in (1, 2) or greatest(wa, wb) > best_of / 2 then
      return false;
    end if;
    if p = 1 then a := a + 1; else b := b + 1; end if;
    if greatest(a, b) >= 21 and (abs(a - b) >= 2 or greatest(a, b) = 30) then
      if a > b then wa := wa + 1; else wb := wb + 1; end if;
      a := 0;
      b := 0;
    end if;
  end loop;
  return true;
end;
$$;

revoke all on function private.is_admin(), private.valid_score(int[], int),
  public.is_shuttlerhub_admin() from public, anon, authenticated, service_role;
grant execute on function private.is_admin(), private.valid_score(int[], int),
  public.is_shuttlerhub_admin() to authenticated;
grant execute on function public.is_shuttlerhub_admin() to service_role;

create table public.players (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 80),
  created_at timestamptz not null default now()
);
create unique index players_unique_name on public.players (lower(trim(name)));

create table public.tournaments (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 100),
  entrants text[] not null check (cardinality(entrants) in (4, 8, 16)),
  best_of integer not null check (best_of in (1, 3)),
  published boolean not null default false,
  created_at timestamptz default now()
);

create table public.matches (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 100),
  format text not null check (format in ('singles', 'doubles')),
  best_of integer not null check (best_of in (1, 3)),
  team_a text[] not null,
  team_b text[] not null,
  published boolean not null default false,
  points integer[] not null default array[]::integer[] check (points <@ array[1, 2]),
  created_at timestamptz not null default now(),
  tournament_id uuid references public.tournaments(id),
  bracket_round integer,
  bracket_slot integer,
  constraint matches_check check (
    cardinality(team_a) = case when format = 'singles' then 1 else 2 end
    and cardinality(team_b) = cardinality(team_a)
  ),
  constraint tournament_slot_unique unique (tournament_id, bracket_round, bracket_slot),
  constraint distinct_team_names check (
    array_position(team_a, null) is null and array_position(team_b, null) is null
    and not (team_a && team_b)
  ),
  constraint valid_match_score check (private.valid_score(points, best_of))
);

alter table public.players enable row level security;
alter table public.matches enable row level security;
alter table public.tournaments enable row level security;

-- Explicit grants avoid inheriting broader client privileges from project defaults.
revoke all on public.players, public.matches, public.tournaments from public, anon, authenticated;
grant select on public.matches, public.tournaments to anon;
grant select, insert, update, delete on public.players, public.matches to authenticated;
grant select, insert, update on public.tournaments to authenticated;
grant all on public.players, public.matches, public.tournaments to service_role;

create policy spectator_matches on public.matches
  for select to anon, authenticated using (published);
create policy tournament_read on public.tournaments
  for select to anon, authenticated using (published);

create policy admin_players on public.players
  for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));
create policy admin_matches on public.matches
  for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));
create policy tournament_admin on public.tournaments
  for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

alter publication supabase_realtime add table public.matches;
commit;

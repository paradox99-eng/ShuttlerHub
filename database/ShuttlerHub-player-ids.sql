-- One-time upgrade for the existing ShuttlerHub schema. Review preflight.sql first.
-- Back up before use. Pause scoring and switch clients together with this migration.
-- No admin identity or auth settings are changed. No rows are deleted.
begin;
set local lock_timeout = '5s';
lock table public.players, public.tournaments, public.matches in access exclusive mode;

alter table public.players add column archived_at timestamptz;
alter table public.matches
  add column team_a_ids uuid[],
  add column team_b_ids uuid[],
  add column archived_at timestamptz,
  add constraint archive_standalone_only check
    (archived_at is null or (tournament_id is null and not published));
alter table public.tournaments add column entrant_ids uuid[];

-- Map only exact, unique roster matches. Never infer a player from a similar name.
-- If preflight flagged an alias, resolve it privately before continuing.
create function pg_temp.roster_ids(labels text[]) returns uuid[]
language plpgsql stable security invoker set search_path = '' as $$
declare ids uuid[];
begin
  select array_agg(p.id order by s.pos) into ids
  from unnest(labels) with ordinality s(label,pos)
  left join public.players p on p.name = s.label;
  if ids is null or array_position(ids,null) is not null
     or cardinality(ids) <> cardinality(labels) then
    raise exception 'Unresolved roster names. Roll back and review database/preflight.sql';
  end if;
  return ids;
end;
$$;
update public.matches set team_a_ids = pg_temp.roster_ids(team_a),
                          team_b_ids = pg_temp.roster_ids(team_b);
update public.tournaments set entrant_ids = pg_temp.roster_ids(entrants);
drop function pg_temp.roster_ids(text[]);

create function private.unique_lineup(ids uuid[]) returns boolean
language sql immutable strict security invoker set search_path = '' as $$
  select array_ndims(ids) = 1 and array_lower(ids,1) = 1 and
    cardinality(ids) = (select count(distinct val) from unnest(ids) as u(val));
$$;
alter table public.matches
  alter column team_a_ids set not null, alter column team_b_ids set not null,
  add constraint matches_lineup check (
    cardinality(team_a_ids) = cardinality(team_a) and
    cardinality(team_b_ids) = cardinality(team_b) and
    private.unique_lineup(team_a_ids || team_b_ids));
alter table public.tournaments
  alter column entrant_ids set not null,
  add constraint tournaments_lineup check (
    cardinality(entrant_ids) = cardinality(entrants) and private.unique_lineup(entrant_ids));

-- Display labels stay on published rows. The roster remains admin-only.
-- Lock against a concurrent rename while deriving the labels.
create function private.lineup_labels(ids uuid[]) returns text[]
language plpgsql volatile strict security invoker set search_path = '' as $$
declare labels text[];
begin
  perform id from public.players where id = any(ids) order by id for share;
  select array_agg(p.name order by s.pos) into labels
    from unnest(ids) with ordinality s(id,pos)
    left join public.players p on p.id = s.id;
  if labels is null or array_position(labels,null) is not null then
    raise exception 'Unknown player ID' using errcode = '23503';
  end if;
  return labels;
end;
$$;

create function private.set_lineup_labels() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  -- BEFORE triggers run before the INSERT policy check. Deny early so an
  -- unprivileged request cannot probe a roster through validation responses.
  if not private.is_admin() then
    raise insufficient_privilege using message = 'Admin access required';
  end if;
  if tg_table_name = 'matches' then
    new.team_a := private.lineup_labels(new.team_a_ids);
    new.team_b := private.lineup_labels(new.team_b_ids);
  else
    new.entrants := private.lineup_labels(new.entrant_ids);
  end if;
  return new;
end;
$$;
create trigger match_labels before insert or update of team_a_ids,team_b_ids,team_a,team_b
  on public.matches for each row execute function private.set_lineup_labels();
create trigger cup_labels before insert or update of entrant_ids,entrants
  on public.tournaments for each row execute function private.set_lineup_labels();

-- The existing AFTER UPDATE OF name trigger calls this function.
create or replace function private.sync_player_name() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  update public.matches set team_a_ids = team_a_ids
    where old.id = any(team_a_ids) or old.id = any(team_b_ids);
  update public.tournaments set entrant_ids = entrant_ids where old.id = any(entrant_ids);
  return new;
end;
$$;

-- UUID arrays are ordered. Validate references on the way in and prevent
-- hard-deletes or changing a referenced identity on the other side.
create function private.keep_player_identity() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'DELETE' or old.id is distinct from new.id then
    raise exception 'Archive players instead of deleting or changing IDs' using errcode = '23503';
  end if;
  return new;
end;
$$;
create trigger keep_player_identity before delete or update of id on public.players
  for each row execute function private.keep_player_identity();
revoke all on function private.unique_lineup(uuid[]), private.lineup_labels(uuid[]),
  private.set_lineup_labels(), private.sync_player_name(), private.keep_player_identity()
  from public, anon, authenticated;
grant execute on function private.unique_lineup(uuid[]), private.lineup_labels(uuid[])
  to authenticated;

-- Preserve existing is_admin() policies. A published child must also have
-- a public parent. Neither web role may erase history, even when signed in.
alter table public.matches enable row level security;
alter table public.players enable row level security;
alter table public.tournaments enable row level security;
revoke delete, truncate on public.players, public.matches, public.tournaments
  from public, anon, authenticated;
alter policy spectator_matches on public.matches using (
  published and archived_at is null and
  (tournament_id is null or exists (
    select 1 from public.tournaments t where t.id = matches.tournament_id and t.published
  ))
);
notify pgrst, 'reload schema';
commit;

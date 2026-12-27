-- Apply once, after phase1-security.sql. No historical rows are rewritten.
begin;
set local lock_timeout = '5s';
create table private.club_events (
  seq bigint generated always as identity primary key,
  happened_at timestamptz not null default clock_timestamp(),
  actor uuid, kind text not null, object_type text not null,
  object_id uuid not null, label text not null
);
alter table private.club_events enable row level security;
revoke all on private.club_events from public, anon, authenticated;

create function private.record_club_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  item jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  previous jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) end;
  action text;
begin
  if previous = item then return null; end if;
  action := case
    when tg_op = 'INSERT' then 'Created'
    when tg_op = 'DELETE' then 'Deleted'
    when previous->>'archived_at' is distinct from item->>'archived_at'
      then case when item->>'archived_at' is null then 'Restored' else 'Archived' end
    when previous->'published' is distinct from item->'published'
      then case when item->>'published' = 'true' then 'Published' else 'Unpublished' end
    when previous->'points' is distinct from item->'points' then 'Changed score'
    when previous->'name' is distinct from item->'name' then 'Renamed'
    else 'Edited' end;
  insert into private.club_events(actor,kind,object_type,object_id,label)
    values(auth.uid(),action,tg_table_name,(item->>'id')::uuid,item->>'name');
  return null;
end $$;
revoke all on function private.record_club_change() from public,anon,authenticated;
create trigger club_event after insert or update or delete on public.players
  for each row execute function private.record_club_change();
create trigger club_event after insert or update or delete on public.matches
  for each row execute function private.record_club_change();
create trigger club_event after insert or update or delete on public.tournaments
  for each row execute function private.record_club_change();

-- Return device hints only, never the actual session ID, IP or tokens.
create function private.club_security(include_activity boolean) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if private.admin_mfa() is not true then raise insufficient_privilege; end if;
  return jsonb_build_object(
    'devices',coalesce((select jsonb_agg(jsonb_build_object(
      'current',s.id::text = auth.jwt()->>'session_id',
      'started',s.created_at,'verified',s.aal='aal2',
      'platform',case when s.user_agent like '%Android%' then 'Android'
        when s.user_agent ~ 'iPhone|iPad' then 'iOS'
        when s.user_agent like '%Windows%' then 'Windows'
        when s.user_agent like '%Macintosh%' then 'Mac'
        when s.user_agent like '%Linux%' then 'Linux' else 'Unknown device' end,
      'browser',case when s.user_agent ~ 'Edg/|EdgA/' then 'Edge'
        when s.user_agent ~ 'Firefox|FxiOS' then 'Firefox'
        when s.user_agent ~ 'Chrome|CriOS' then 'Chrome'
        when s.user_agent like '%Safari%' then 'Safari' else 'Browser' end
    ) order by s.created_at desc) from auth.sessions s where s.user_id=auth.uid()
      and (s.not_after is null or s.not_after > now())), '[]'::jsonb),
    'activity',case when include_activity then coalesce((
      select jsonb_agg(to_jsonb(e) order by e.seq desc) from (
        select seq,happened_at,kind,object_type,label,
          case when actor=auth.uid() then 'You' when actor is null then 'System' else 'Other account' end as who
        from private.club_events order by seq desc limit 50
      ) e), '[]'::jsonb) else '[]'::jsonb end
  );
end $$;
create function public.club_security(include_activity boolean default false) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select private.club_security(include_activity);
$$;

-- A single snapshot includes archived and unpublished rows. No auth data.
create function public.club_export() returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
begin
  if private.admin_mfa() is not true then raise insufficient_privilege; end if;
  return jsonb_build_object('format','shuttlerhub-v1','created',now(),
    'players',coalesce((select jsonb_agg(p order by p.id) from public.players p),'[]'::jsonb),
    'tournaments',coalesce((select jsonb_agg(t order by t.id) from public.tournaments t),'[]'::jsonb),
    'matches',coalesce((select jsonb_agg(m order by m.id) from public.matches m),'[]'::jsonb));
end $$;

-- Transactional recovery only into a provisioned, entirely empty club.
-- RLS, constraints, audit and roster validation remain enabled.
create function public.club_recover(backup jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if private.admin_mfa() is not true then raise insufficient_privilege; end if;
  if backup->>'format' is distinct from 'shuttlerhub-v1'
     or jsonb_typeof(backup->'players') is distinct from 'array'
     or jsonb_typeof(backup->'matches') is distinct from 'array'
     or jsonb_typeof(backup->'tournaments') is distinct from 'array'
     or jsonb_array_length(backup->'players') = 0 then
    raise exception 'Invalid club export';
  end if;
  lock table public.players,public.tournaments,public.matches in share row exclusive mode nowait;
  if exists(select from public.players) or exists(select from public.matches)
     or exists(select from public.tournaments) then
    raise exception 'Recovery requires an empty club';
  end if;
  insert into public.players select * from jsonb_populate_recordset(null::public.players,backup->'players');
  insert into public.tournaments select * from jsonb_populate_recordset(null::public.tournaments,backup->'tournaments');
  insert into public.matches select * from jsonb_populate_recordset(null::public.matches,backup->'matches');
end $$;
revoke all on function private.club_security(boolean), public.club_security(boolean),
  public.club_export(),public.club_recover(jsonb) from public,anon,authenticated;
grant execute on function private.club_security(boolean), public.club_security(boolean),
  public.club_export(),public.club_recover(jsonb) to authenticated;
notify pgrst,'reload schema';
commit;

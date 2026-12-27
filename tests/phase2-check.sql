-- Assertions against tests/phase2-fixture.sql only.
begin;
do $$ begin
  if current_database() <> 'club_test' then raise exception 'Wrong database'; end if;
  assert not has_function_privilege('anon','public.club_export()','execute');
  assert not has_function_privilege('anon','public.club_recover(jsonb)','execute');
  assert not has_function_privilege('anon','public.club_security(boolean)','execute');
  assert not has_table_privilege('authenticated','private.club_events','UPDATE,INSERT,DELETE,SELECT');
end $$;
set local role authenticated;
set local test.aal='aal1';
do $$ begin
  begin perform public.club_security(true); raise exception 'AAL1 read sessions'; exception when insufficient_privilege then null; end;
  begin perform public.club_export(); raise exception 'AAL1 export'; exception when insufficient_privilege then null; end;
  begin perform public.club_recover('{}'); raise exception 'AAL1 recovery'; exception when insufficient_privilege then null; end;
  begin insert into public.players(name) values('Denied'); raise exception 'AAL1 write'; exception when insufficient_privilege then null; end;
end $$;
set local test.aal='aal2';
do $$
declare backup jsonb; broken jsonb; report jsonb;
begin
  -- Roll back sample data but retain the snapshot for the restore drill.
  begin
    insert into public.players(name) values ('A'),('B'),('C'),('D');
    insert into public.tournaments(name,best_of,entrant_ids)
      select 'Cup',1,array_agg(id order by name) from public.players;
    insert into public.matches(name,best_of,format,team_a_ids,team_b_ids,tournament_id,bracket_round,bracket_slot)
      select 'Game',1,'singles',entrant_ids[1:1],entrant_ids[2:2],id,1,0 from public.tournaments;
    update public.matches set points=array[1,2,1];
    update public.players set archived_at=now() where name='D';
    report := public.club_security(true);
    assert report#>>'{devices,0,platform}'='Android';
    assert report#>>'{devices,0,current}'='true';
    assert report#>>'{activity,0,kind}'='Archived';
    assert report#>>'{activity,1,kind}'='Changed score';
    assert public.club_security(false)->'activity'='[]'::jsonb;
    backup := public.club_export();
    assert jsonb_array_length(backup->'players')=4;
    assert not backup ? 'sessions';
    raise exception 'Clean up' using errcode='P9001';
  exception when sqlstate 'P9001' then null; end;
  broken := jsonb_set(backup,'{matches,0,points}','[3]');
  begin perform public.club_recover(broken); raise exception 'Invalid score allowed';
  exception when check_violation then null; end;
  assert not exists(select from public.players);
  perform public.club_recover(backup);
  assert (public.club_export()-'created') = (backup-'created');
  begin perform public.club_recover(backup); raise exception 'Overwrite allowed' using errcode='P9002';
  exception when raise_exception then assert sqlerrm='Recovery requires an empty club'; end;
end $$;
reset role;
delete from auth.sessions;
set local role authenticated;
do $$ begin
  begin perform public.club_export(); raise exception 'Revoked session allowed'; exception when insufficient_privilege then null; end;
end $$;
rollback;

-- Team and bracket arrays use roster names as keys. Keep them in sync
-- in the same transaction and under the caller's existing admin policies.
create function private.sync_player_name()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  update public.matches
     set team_a = array_replace(team_a, old.name, new.name),
         team_b = array_replace(team_b, old.name, new.name)
   where old.name = any(team_a) or old.name = any(team_b);

  update public.tournaments
     set entrants = array_replace(entrants, old.name, new.name)
   where old.name = any(entrants);
  return new;
end;
$$;

create trigger sync_player_name
after update of name on public.players
for each row when (old.name is distinct from new.name)
execute function private.sync_player_name();

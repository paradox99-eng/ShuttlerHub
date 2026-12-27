-- Run once as project owner AFTER authenticator setup. Review first.
-- Replace the single placeholder below with your Supabase Auth user UUID.
-- No score, player, tournament or authentication records are changed.
begin;
set local lock_timeout = '5s';

do $preflight$
declare
  admin_id uuid := 'REPLACE_WITH_ADMIN_USER_UUID';
begin
  if not exists (
    select 1 from auth.users u
    join auth.sessions s on s.user_id = u.id
    join auth.mfa_factors f on f.user_id = u.id and f.id = s.factor_id
    where u.id = admin_id and u.email_confirmed_at is not null
      and f.status = 'verified' and f.factor_type = 'totp' and s.aal = 'aal2'
      and (s.not_after is null or s.not_after > now())
  ) then
    raise exception 'Stop: sign in with your authenticator and keep that session open before running this migration.';
  end if;
end
$preflight$;

-- Keep the existing private administrator identity check. Require both
-- a signed AAL2 claim and the matching active TOTP session on the server.
create function private.admin_mfa() returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.is_admin()
    and coalesce(auth.jwt()->>'aal' = 'aal2', false)
    and exists (
      select 1 from auth.sessions s
      join auth.mfa_factors f on f.id = s.factor_id and f.user_id = s.user_id
      where s.user_id = auth.uid() and s.id = (auth.jwt()->>'session_id')::uuid
        and s.aal = 'aal2' and f.status = 'verified' and f.factor_type = 'totp'
        and (s.not_after is null or s.not_after > now())
    );
$$;
revoke all on function private.admin_mfa() from public, anon;
grant execute on function private.admin_mfa() to authenticated;

alter policy admin_players on public.players to authenticated
  using ((select private.admin_mfa())) with check ((select private.admin_mfa()));
alter policy admin_matches on public.matches to authenticated
  using ((select private.admin_mfa())) with check ((select private.admin_mfa()));
alter policy tournament_admin on public.tournaments to authenticated
  using ((select private.admin_mfa())) with check ((select private.admin_mfa()));

create or replace function public.is_shuttlerhub_admin() returns boolean
language sql stable security invoker set search_path = ''
as $$ select private.admin_mfa(); $$;

-- Retain the existing legal-score and roster checks. Reject control
-- characters, nonstandard array bounds, and inconsistent cup positions.
alter table public.players add constraint player_label_safe
  check (name !~ '[[:cntrl:]]' and name ~ '[^[:space:]]');
alter table public.tournaments add constraint cup_fields_safe check (
  name !~ '[[:cntrl:]]' and name ~ '[^[:space:]]'
  and (venue is null or venue !~ '[[:cntrl:]]')
  and array_ndims(entrant_ids) = 1 and array_lower(entrant_ids,1) = 1
);
alter table public.matches add constraint match_fields_safe check (
  name !~ '[[:cntrl:]]' and name ~ '[^[:space:]]'
  and (venue is null or venue !~ '[[:cntrl:]]')
  and (cardinality(points) = 0 or (array_ndims(points) = 1 and array_lower(points,1) = 1))
  and array_lower(team_a_ids,1) = 1 and array_lower(team_b_ids,1) = 1
  and (
    (tournament_id is null and bracket_round is null and bracket_slot is null)
    or (tournament_id is not null and bracket_round is not null and bracket_slot is not null
        and bracket_round between 1 and 4
        and bracket_slot >= 0 and bracket_slot < (case bracket_round when 1 then 8 when 2 then 4 when 3 then 2 else 1 end))
  )
);
notify pgrst, 'reload schema';
commit;

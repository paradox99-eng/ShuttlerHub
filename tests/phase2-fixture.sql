-- Disposable local test database only. Stop on any existing project.
do $$ begin
  if current_database() <> 'club_test' or to_regnamespace('auth') is not null
    then raise exception 'Requires an empty club_test database'; end if;
end $$;
create role anon;
create role authenticated;
create role service_role;
create schema auth;
create table auth.users(id uuid,email text,email_confirmed_at timestamptz);
create table auth.sessions(id uuid,user_id uuid,aal text,factor_id uuid,not_after timestamptz,
  user_agent text,created_at timestamptz default now());
create table auth.mfa_factors(id uuid,user_id uuid,status text,factor_type text);
create function auth.uid() returns uuid language sql stable as $$
  select '11111111-1111-4111-8111-111111111111'::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$
  select jsonb_build_object('session_id','22222222-2222-4222-8222-222222222222','aal',current_setting('test.aal',true)) $$;
grant usage on schema auth to authenticated;
insert into auth.users values(auth.uid(),'admin@example.org',now());
insert into auth.sessions values('22222222-2222-4222-8222-222222222222',auth.uid(),'aal2',auth.uid(),null,'Android Chrome',now());
insert into auth.mfa_factors values(auth.uid(),auth.uid(),'verified','totp');
create publication supabase_realtime;

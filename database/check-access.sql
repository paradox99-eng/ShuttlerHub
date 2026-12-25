-- Read-only audit. Run as postgres in the Supabase SQL Editor.
select relname, relrowsecurity from pg_class
where relnamespace = 'public'::regnamespace and relkind = 'r';

select tablename, policyname, cmd, roles, qual, with_check
from pg_policies where schemaname = 'public';

-- Effective table privileges, including inherited grants, before RLS filtering.
select r.rolname, c.relname,
  array(
    select privilege from unnest(array[
      'SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'
    ]) as privilege where has_table_privilege(r.oid, c.oid, privilege)
  ) as privileges
from pg_class c cross join pg_roles r
where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
  and r.rolname in ('anon', 'authenticated')
order by 1, 2;

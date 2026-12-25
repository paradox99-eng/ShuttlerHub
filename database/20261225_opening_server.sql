-- Store a roster slot so that renaming a player preserves the opening serve.
alter table public.matches
  add column first_server text not null default 'a1',
  add constraint matches_first_server_valid check (
    first_server in ('a1', 'b1') or
    (format = 'doubles' and first_server in ('a2', 'b2'))
  );

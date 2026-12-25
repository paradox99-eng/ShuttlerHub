-- Doubles entrants are consecutive pairs in seed order. Keep the flat
-- names array so player renames continue to update every bracket.
create function private.valid_doubles_draw(names text[])
returns boolean language sql immutable security invoker set search_path = ''
as $$
  select array_ndims(names) = 1 and cardinality(names) in (8,16,32)
    and cardinality(names) = (
      select count(distinct lower(btrim(player)))
      from unnest(names) as player where btrim(player) <> ''
    );
$$;

alter table public.tournaments
  add column format text not null default 'singles',
  drop constraint tournaments_entrants_check,
  add constraint tournaments_draw_check check (
    (format = 'singles' and cardinality(entrants) in (4,8,16))
    or (format = 'doubles' and private.valid_doubles_draw(entrants))
  ),
  add constraint tournaments_id_format_key unique (id, format);

-- Older clients must never insert singles fixtures into a doubles bracket.
alter table public.matches
  drop constraint matches_tournament_id_fkey,
  add constraint matches_tournament_id_fkey foreign key (tournament_id, format)
    references public.tournaments(id, format);

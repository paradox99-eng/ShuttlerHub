-- Read-only check for the existing pre-ID database. Use in SQL Editor only.
-- Review every spelling change, missing player or duplicate slot before migrating.
with lineups as (
  select 'match' as kind, id, team_a || team_b as names from public.matches
  union all
  select 'cup', id, entrants from public.tournaments
), slots as (
  select l.kind, l.id, s.position, s.label, p.name, p.id as player_id,
    count(*) over (partition by l.kind, l.id, p.id) as uses
  from lineups l
  cross join lateral unnest(l.names) with ordinality as s(label,position)
  left join public.players p on lower(trim(p.name)) = lower(trim(s.label))
)
select *, case when player_id is null then 'Missing player'
               when uses > 1 then 'Repeated player'
               else 'Check spelling' end as reason
from slots where player_id is null or uses > 1 or label is distinct from name
order by kind, id, position;

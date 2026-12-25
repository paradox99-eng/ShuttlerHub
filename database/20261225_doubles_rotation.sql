-- One-based slots within the serving or receiving pair, independent of names.
-- Game one's serving side and player already live in first_server.
alter table public.matches
  add column first_receiver smallint not null default 1 check (first_receiver in (1,2)),
  add column game2_server smallint not null default 1 check (game2_server in (1,2)),
  add column game2_receiver smallint not null default 1 check (game2_receiver in (1,2)),
  add column game3_server smallint not null default 1 check (game3_server in (1,2)),
  add column game3_receiver smallint not null default 1 check (game3_receiver in (1,2));

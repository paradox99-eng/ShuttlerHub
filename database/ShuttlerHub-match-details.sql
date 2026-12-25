-- Run once in the ShuttlerHub Supabase SQL Editor before deploying this build.
-- Existing rows keep their data. The app falls back to the creation date in IST.
begin;
alter table public.matches
  add column if not exists match_date date,
  add column if not exists venue text check (char_length(venue) <= 120);
alter table public.tournaments
  add column if not exists match_date date,
  add column if not exists venue text check (char_length(venue) <= 120);
notify pgrst, 'reload schema';
commit;

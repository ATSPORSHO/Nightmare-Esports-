-- Lineup poster design (Admin Panel -> Lineups -> Poster).
-- Same jsonb shape as events.banner: theme, headline, sub-title line, note, logo and up to 6 player cutouts.
alter table public.lineups add column if not exists poster jsonb;

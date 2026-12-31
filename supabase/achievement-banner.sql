-- Achievement banner design for Successful events (Admin Panel -> Events -> Banner).
-- One jsonb column on the existing events table: theme, headline, achievement line, note, logo and up to 6 player cutouts.
alter table public.events add column if not exists banner jsonb;

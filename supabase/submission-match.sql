-- Match details for PUBG screenshot submissions.
-- Run once in Supabase -> SQL Editor (new tab) -> paste -> Run.
-- Safe to run more than once.
alter table public.submissions add column if not exists schedule_id   uuid references public.match_schedule(id) on delete set null;
alter table public.submissions add column if not exists tournament    text;
alter table public.submissions add column if not exists session       text;
alter table public.submissions add column if not exists total_matches int;
alter table public.submissions add column if not exists extracted     jsonb;

select pg_notify('pgrst', 'reload schema');

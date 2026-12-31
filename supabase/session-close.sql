-- Which scheduled sessions already have a PUBG screenshot result submitted?
-- The "Analyze PUBG Screenshot" page uses this to close sessions automatically.
-- Run once in Supabase -> SQL Editor (new tab) -> paste -> Run. Safe to run more than once.
create or replace function public.closed_schedules()
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select distinct schedule_id
  from public.submissions
  where kind = 'pubg_screenshot'
    and schedule_id is not null
    and status in ('new', 'reviewed');
$$;

revoke all on function public.closed_schedules() from public;
grant execute on function public.closed_schedules() to authenticated, anon;

select pg_notify('pgrst', 'reload schema');

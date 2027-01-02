-- Names added by the admin in the "Missing screenshots list" (admin panel -> Submissions).
-- Run once in Supabase -> SQL Editor. Safe to run more than once.
create table if not exists public.missing_list (
  id          uuid primary key default gen_random_uuid(),
  schedule_id uuid references public.match_schedule(id) on delete cascade,
  tournament  text not null default '',
  session     text not null default '',
  match_no    int,
  name        text not null,
  created_at  timestamptz not null default now()
);

alter table public.missing_list enable row level security;

drop policy if exists "missing_list read members" on public.missing_list;
create policy "missing_list read members" on public.missing_list for select to authenticated using (true);

drop policy if exists "missing_list admin write" on public.missing_list;
create policy "missing_list admin write" on public.missing_list for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

grant select, insert, update, delete on public.missing_list to authenticated;

select pg_notify('pgrst', 'reload schema');

-- AI Coaching Assistance: Knowledge layer on the Map Canvas
-- Saved map points by category (Vehicle, Boat, Garage, Hovercraft, Recall, Cluster, Compound, Building).
-- Run this once in the Supabase SQL editor (or apply as a migration).

create table if not exists public.coach_knowledge (
  id uuid primary key default gen_random_uuid(),
  lineup_id uuid references public.lineups(id) on delete cascade,
  map text not null,
  cat text not null,
  label text,
  x real not null,
  y real not null,
  author text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);

create index if not exists coach_knowledge_lineup_idx on public.coach_knowledge (lineup_id, map);

alter table public.coach_knowledge enable row level security;
alter table public.coach_knowledge replica identity full;

drop policy if exists "coach_knowledge read members" on public.coach_knowledge;
create policy "coach_knowledge read members" on public.coach_knowledge for select to authenticated using (true);

drop policy if exists "coach_knowledge read guest" on public.coach_knowledge;
create policy "coach_knowledge read guest" on public.coach_knowledge for select to anon using (public.guest_ok());

drop policy if exists "coach_knowledge member write" on public.coach_knowledge;
create policy "coach_knowledge member write" on public.coach_knowledge for all to authenticated using (true) with check (true);

-- live updates for everyone on the same canvas
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'coach_knowledge'
  ) then
    alter publication supabase_realtime add table public.coach_knowledge;
  end if;
end $$;

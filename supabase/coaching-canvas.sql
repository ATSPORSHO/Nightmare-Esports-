-- AI Coaching Assistance: shared Map Canvas
-- Every logged-in team member sees and edits the same map canvas in real time.
-- Run this once in the Supabase SQL editor (or apply as a migration).

create table if not exists public.coach_marks (
  id uuid primary key default gen_random_uuid(),
  lineup_id uuid references public.lineups(id) on delete cascade,
  map text not null,
  type text not null check (type in ('drop', 'rotation', 'zone', 'pencil', 'flight')),
  x real not null,
  y real not null,
  radius real,          -- zone circle radius, in % of the map width
  points jsonb,         -- pencil strokes and flight paths: [{ x, y }, ...]
  team text,
  author text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);

-- upgrade an older table that only had drop / rotation / zone
alter table public.coach_marks add column if not exists radius real;
alter table public.coach_marks add column if not exists points jsonb;
alter table public.coach_marks drop constraint if exists coach_marks_type_check;
alter table public.coach_marks add constraint coach_marks_type_check
  check (type in ('drop', 'rotation', 'zone', 'pencil', 'flight'));

create index if not exists coach_marks_lineup_idx on public.coach_marks (lineup_id, map);

alter table public.coach_marks enable row level security;
alter table public.coach_marks replica identity full;

drop policy if exists "coach_marks read members" on public.coach_marks;
create policy "coach_marks read members" on public.coach_marks for select to authenticated using (true);

drop policy if exists "coach_marks read guest" on public.coach_marks;
create policy "coach_marks read guest" on public.coach_marks for select to anon using (public.guest_ok());

drop policy if exists "coach_marks member write" on public.coach_marks;
create policy "coach_marks member write" on public.coach_marks for all to authenticated using (true) with check (true);

-- live updates for everyone on the same canvas
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'coach_marks'
  ) then
    alter publication supabase_realtime add table public.coach_marks;
  end if;
end $$;

-- Backbone of the organization (up to 4 people). Visible to guests on the home page.
-- Run once in Supabase -> SQL Editor (new tab).

create table if not exists public.backbone (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  role_title text,
  quote text,
  photo_url text,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

alter table public.backbone enable row level security;

-- everyone (including visitors who are not logged in) can see the backbone
create policy "backbone read all" on public.backbone for select to anon, authenticated using (true);
-- only admins can add, edit or remove
create policy "backbone admin write" on public.backbone for all to authenticated using (public.is_admin()) with check (public.is_admin());

grant select on public.backbone to anon;
grant select, insert, update, delete on public.backbone to authenticated;

select pg_notify('pgrst', 'reload schema');

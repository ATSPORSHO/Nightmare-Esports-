-- Fix: guests (not logged in) saw only part of the roster on the home page.
-- Cause: the public_roster view skipped players whose lineup_id is empty.
-- Run once in Supabase -> SQL Editor.

drop view if exists public.public_roster;
create view public.public_roster with (security_invoker = false) as
  select p.id, p.full_name, p.ign, p.player_role, p.status, p.avatar_url, p.sort_order, p.lineup_id,
         case when public.guest_ok() or auth.uid() is not null then p.game_uid end as game_uid
  from public.profiles p
  where p.role = 'player'
    and (
      p.lineup_id is null
      or exists (select 1 from public.lineups l where l.id = p.lineup_id and l.is_public and l.active)
      or (auth.uid() is not null and (public.is_staff() or p.lineup_id = public.my_lineup()))
    );
grant select on public.public_roster to anon, authenticated;

select pg_notify('pgrst', 'reload schema');

-- When a PUBG screenshot submission is saved, automatically record a match and the
-- per-player stats (kills, damage, assists, rating, survival) in the website data.
-- Player names from the screenshot are matched with roster profiles by IGN.
-- Run once in Supabase -> SQL Editor. Safe to run again.
create or replace function public.record_screenshot_stats()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  img jsonb;
  p jsonb;
  v_pid uuid;
  v_line uuid;
  v_mid uuid;
  v_sch_tour text;
  v_sch_line uuid;
  v_place int;
  v_place_pts int := 0;
  v_played date;
  v_tour text;
  v_team_kills int;
begin
  if new.kind is distinct from 'pubg_screenshot' then return new; end if;
  if new.extracted is null or jsonb_typeof(new.extracted->'images') <> 'array' then return new; end if;

  if new.schedule_id is not null then
    select tournament, lineup_id into v_sch_tour, v_sch_line
    from match_schedule where id = new.schedule_id;
  end if;

  for img in select value from jsonb_array_elements(new.extracted->'images') loop
    v_mid := null;
    v_place := null;
    v_place_pts := 0;

    for p in select value from jsonb_array_elements(coalesce(img->'players', '[]'::jsonb)) loop
      continue when regexp_replace(lower(coalesce(p->>'name', '')), '[^a-z0-9]', '', 'g') = '';

      v_pid := null;
      v_line := null;
      select pr.id, pr.lineup_id into v_pid, v_line
      from profiles pr
      where pr.role = 'player'
        and coalesce(pr.status, 'active') <> 'inactive'
        and translate(regexp_replace(lower(coalesce(nullif(pr.ign, ''), pr.full_name, '')), '[^a-z0-9]', '', 'g'), 'o', '0')
          = translate(regexp_replace(lower(p->>'name'), '[^a-z0-9]', '', 'g'), 'o', '0')
      order by (pr.ign is not null) desc, pr.sort_order
      limit 1;

      if v_pid is null then continue; end if;

      if v_mid is null then
        v_place := case when coalesce(img->>'position', '') ~ '^[0-9]+$' then (img->>'position')::int else null end;
        v_place_pts := case
          when v_place = 1 then 10
          when v_place = 2 then 6
          when v_place = 3 then 5
          when v_place = 4 then 4
          when v_place = 5 then 3
          when v_place = 6 then 2
          when v_place between 7 and 8 then 1
          else 0
        end;
        -- result is recorded on the day it is submitted, even if the schedule slot is later
        v_played := current_date;
        v_tour := coalesce(nullif(new.tournament, ''), nullif(v_sch_tour, ''), 'Scrims');

        insert into matches (played_on, tournament, map, placement, points, kills, notes, lineup_id)
        values (
          v_played, v_tour, nullif(img->>'map', ''), v_place, v_place_pts, 0,
          concat_ws(' · ', 'Auto from screenshot', nullif(new.session, '')),
          coalesce(v_sch_line, v_line)
        )
        returning id into v_mid;
      end if;

      insert into match_player_stats (match_id, player_id, kills, points, damage, assists, rating, survival_minutes)
      values (
        v_mid, v_pid,
        case when coalesce(p->>'eliminations', '') ~ '^[0-9]+$' then (p->>'eliminations')::int else 0 end,
        case when coalesce(p->>'eliminations', '') ~ '^[0-9]+$' then (p->>'eliminations')::int else 0 end,
        case when coalesce(p->>'damage', '') ~ '^[0-9]+$' then (p->>'damage')::int else 0 end,
        case when coalesce(p->>'assists', '') ~ '^[0-9]+$' then (p->>'assists')::int else 0 end,
        case when coalesce(p->>'rating', '') ~ '^[0-9]+(\.[0-9]+)?$' then (p->>'rating')::numeric else null end,
        case when coalesce(p->>'survival_minutes', '') ~ '^[0-9]+(\.[0-9]+)?$' then (p->>'survival_minutes')::numeric else 0 end
      );
    end loop;

    if v_mid is not null then
      select coalesce(sum(kills), 0) into v_team_kills from match_player_stats where match_id = v_mid;
      update matches set kills = v_team_kills, points = v_place_pts + v_team_kills where id = v_mid;
    end if;
  end loop;

  return new;
end;
$$;

revoke all on function public.record_screenshot_stats() from public, anon, authenticated;

drop trigger if exists on_submission_screenshot_stats on public.submissions;
create trigger on_submission_screenshot_stats
  after insert on public.submissions
  for each row execute function public.record_screenshot_stats();

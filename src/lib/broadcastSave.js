import { placementPoints } from './points'

export const addTotals = (a, b) => ({
  pp: (Number(a?.pp) || 0) + (Number(b?.pp) || 0),
  kills: (Number(a?.kills) || 0) + (Number(b?.kills) || 0),
  wwcd: (Number(a?.wwcd) || 0) + (Number(b?.wwcd) || 0),
  mp: (Number(a?.mp) || 0) + (Number(b?.mp) || 0),
})

/**
 * Write this match into the tournament Results (so the A4 reports show it) and refresh the group totals.
 * Returns { number: match number, warn: optional player-kills warning, bases: team id -> totals after this upload }.
 */
export async function saveResultToTournament(supabase, session, st) {
  if (!session.group_id || !session.tournament_id) throw new Error('This session is not linked to a tournament group.')
  // teams still alive at the end get the best placements, ordered by kills
  const teams = st.teams.map((t) => ({ ...t, kills: Number(t.kills) || 0 }))
  teams.filter((t) => t.placement == null || t.placement === '').sort((a, b) => b.kills - a.kills).forEach((t, i) => { t.placement = i + 1 })
  // placements must be unique: if two teams share one, order by placement then kills and renumber
  const used = teams.map((t) => Number(t.placement))
  if (new Set(used).size !== used.length) [...teams].sort((a, b) => a.placement - b.placement || b.kills - a.kills).forEach((t, i) => { t.placement = i + 1 })

  const gm = await supabase.from('tournament_matches').select('number').eq('group_id', session.group_id).order('number', { ascending: false }).limit(1)
  const number = (gm.data?.[0]?.number || 0) + 1
  const m = await supabase.from('tournament_matches').insert({ tournament_id: session.tournament_id, group_id: session.group_id, number }).select('id').single()
  if (m.error) throw m.error
  const ins = await supabase.from('tournament_match_results').insert(teams.map((t) => ({ match_id: m.data.id, team_id: t.id, placement: Number(t.placement), kills: t.kills })))
  if (ins.error) { await supabase.from('tournament_matches').delete().eq('id', m.data.id); throw ins.error }

  // player kills (kept apart from the scoreboard) feed the MVP list of the A4 report
  const prow = st.teams.flatMap((t) => (t.players || []).filter((p) => p.id && (Number(p.kills) || 0) > 0).map((p) => ({ match_id: m.data.id, team_id: t.id, player_id: p.id, kills: Number(p.kills) })))
  let warn = ''
  if (prow.length) { const ip = await supabase.from('tmatch_player_stats').insert(prow); if (ip.error) warn = ` (Player kills could not be saved for the MVP report: ${ip.error.message} — run supabase/match-players.sql once.)` }
  const bases = {}
  const ms = await supabase.from('tournament_matches').select('id').eq('group_id', session.group_id)
  const ids = (ms.data || []).map((x) => x.id)
  const rs = await supabase.from('tournament_match_results').select('*').in('match_id', ids)
  if (rs.error) throw rs.error
  const agg = {}
  ;(rs.data || []).forEach((r) => {
    if (r.placement == null) return
    const a = (agg[r.team_id] ||= { mp: 0, wwcd: 0, place_pts: 0, kill_pts: 0 })
    a.mp += 1; if (r.placement === 1) a.wwcd += 1
    a.place_pts += placementPoints(r.placement); a.kill_pts += Number(r.kills) || 0
  })
  const fresh = await supabase.from('tournament_group_teams').select('*').eq('group_id', session.group_id)
  if (fresh.error) throw fresh.error
  const ups = await Promise.all((fresh.data || []).map((x) => {
    const a = { ...(agg[x.team_id] || { mp: 0, wwcd: 0, place_pts: 0, kill_pts: 0 }) }
    a.wwcd += Number(x.cd_extra) || 0
    bases[x.team_id] = { pp: a.place_pts, kills: a.kill_pts, wwcd: a.wwcd, mp: a.mp }
    return supabase.from('tournament_group_teams').update(a).eq('id', x.id)
  }))
  if (ups.find((u) => u.error)) throw ups.find((u) => u.error).error
  return { number, warn, bases }
}

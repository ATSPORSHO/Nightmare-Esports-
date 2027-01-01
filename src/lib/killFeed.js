import { supabase } from './supabase'

/** Reads one cropped kill-feed screenshot with the kill-feed edge function. Returns entries [{killer, victim, weapon, knocked}]. */
export async function readKillFeed(image, mime = 'image/jpeg') {
  const { data, error } = await supabase.functions.invoke('kill-feed', {
    body: { image, mime_type: mime },
  })
  if (error) {
    let msg = error.message || 'Could not read the kill feed.'
    try {
      const ctx = error.context
      if (ctx && typeof ctx.json === 'function') {
        const j = await ctx.json()
        if (j?.error) msg = j.error
      }
    } catch { /* keep the generic message */ }
    if (/Failed to send a request|Failed to fetch/i.test(msg)) {
      msg = 'Kill feed reader is not available yet. Ask the admin to deploy the kill-feed function.'
    }
    throw new Error(msg)
  }
  if (!data?.ok) throw new Error(data?.error || 'Could not read the kill feed.')
  return Array.isArray(data.entries) ? data.entries : []
}

export const normName = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '')

/** Find the team (and player) of a kill-feed killer name. Matches a roster player name, else the team tag prefix. */
export function matchKiller(teams, killer) {
  const k = normName(killer)
  if (!k) return null
  let tagHit = null
  for (const t of teams || []) {
    for (const p of t.players || []) {
      const pn = normName(p.name)
      if (pn.length >= 3 && (k === pn || k.endsWith(pn) || (k.length >= 4 && pn.endsWith(k)))) {
        return { teamId: t.id, teamName: t.tag || t.name, playerKey: p.key, playerName: p.name }
      }
    }
    const tag = normName(t.tag)
    if (!tagHit && tag.length >= 2 && (k === tag || k.startsWith(tag))) tagHit = { teamId: t.id, teamName: t.tag || t.name, playerKey: null, playerName: '' }
  }
  return tagHit
}

const sigOf = (e) => `${normName(e.killer)}|${normName(e.victim)}|${e.knocked ? 'k' : 'e'}`

/** Add the newly read kill-feed lines to the broadcast state: +1 team kill (and player kill if matched) for eliminations. */
export function applyKills(state, entries, now = Date.now()) {
  const log = [...(state.kf || [])]
  const seen = new Set(log.filter((x) => now - (x.ts || 0) < 30000).map((x) => x.sig))
  let teams = state.teams || []
  let changed = false
  for (const raw of entries || []) {
    const killer = String(raw?.killer || '').trim()
    const victim = String(raw?.victim || '').trim()
    if (!killer || !victim) continue
    const knocked = Boolean(raw?.knocked)
    const sig = sigOf({ killer, victim, knocked })
    if (seen.has(sig)) continue
    seen.add(sig)
    const m = matchKiller(teams, killer)
    log.unshift({
      id: `k${now}${Math.random().toString(36).slice(2, 6)}`,
      ts: now, sig, killer, victim, weapon: String(raw?.weapon || '').trim(), knocked,
      teamId: m?.teamId || null, teamName: m?.teamName || '', playerKey: m?.playerKey || null, player: m?.playerName || '',
    })
    changed = true
    if (m && !knocked) {
      teams = teams.map((t) => {
        if (t.id !== m.teamId) return t
        return {
          ...t,
          kills: (Number(t.kills) || 0) + 1,
          players: (t.players || []).map((p) => (p.key === m.playerKey ? { ...p, kills: (Number(p.kills) || 0) + 1 } : p)),
        }
      })
    }
  }
  if (!changed) return state
  return { ...state, teams, kf: log.slice(0, 60) }
}

/** Undo one auto-read kill line (removes it from the log and takes back its team/player kill). */
export function undoKill(state, id) {
  const ev = (state.kf || []).find((x) => x.id === id)
  if (!ev) return state
  let teams = state.teams || []
  if (ev.teamId && !ev.knocked) {
    teams = teams.map((t) => {
      if (t.id !== ev.teamId) return t
      return {
        ...t,
        kills: Math.max(0, (Number(t.kills) || 0) - 1),
        players: (t.players || []).map((p) => (p.key === ev.playerKey ? { ...p, kills: Math.max(0, (Number(p.kills) || 0) - 1) } : p)),
      }
    })
  }
  return { ...state, teams, kf: (state.kf || []).filter((x) => x.id !== id) }
}

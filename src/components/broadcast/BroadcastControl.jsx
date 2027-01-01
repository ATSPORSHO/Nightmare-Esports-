import { useEffect, useRef, useState } from 'react'
import { Copy, Undo2, RotateCcw, Square, Upload } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { ErrorBox, Notice } from '../ui'
import LiveScorecard from '../LiveScorecard'
import { computeRows, LIVE_THEMES } from '../../lib/live'
import { placementPoints } from '../../lib/points'
import { addTotals, saveResultToTournament } from '../../lib/broadcastSave'
import { InfoEditor } from './BcParts'
import StageBox from './StageBox'
import TeamList from './TeamList'

const linkOf = (id, theme) => `${window.location.origin}${window.location.pathname}#/live/${id}${theme ? `?theme=${theme}` : ''}`

/**
 * Broadcast controls: while a session is live the scorecard updates by itself on its link.
 * Automatic = one-click buttons (kill +1, Eliminate), placement and points are worked out for you.
 * Manual = you type kills / placement / point adjustments yourself.
 * End = the live data is deleted from the broadcast, the match result is saved into the tournament Results.
 */
export default function BroadcastControl({ session, onClose, onEnded }) {
  const [st, setSt] = useState(session.state || { teams: [], history: [] })
  const [mode, setMode] = useState(session.mode)
  const [theme, setTheme] = useState(session.theme)
  const [err, setErr] = useState('')
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)
  const timer = useRef(null)
  const latest = useRef({ st, mode, theme })
  latest.current = { st, mode, theme }

  // push every change to the live link (small delay so fast clicks are sent together)
  const dirty = useRef(false)
  const [sync, setSync] = useState('ok') // ok | sending | error
  const push = (delay = 250) => {
    dirty.current = true
    setSync('sending')
    clearTimeout(timer.current)
    timer.current = setTimeout(async () => {
      const { st: s, mode: m, theme: t } = latest.current
      const { error } = await supabase.from('tbroadcast_sessions').update({ state: s, mode: m, theme: t, updated_at: new Date().toISOString() }).eq('id', session.id)
      if (error) { setErr(error.message); setSync('error') } else { setErr(''); dirty.current = false; setSync('ok') }
    }, delay)
  }
  useEffect(() => () => clearTimeout(timer.current), [])
  const update = (fn, delay) => { setSt((o) => fn(o)); push(delay) }

  const alive = st.teams.filter((t) => t.placement == null || t.placement === '').length
  const patch = (id, p) => update((o) => ({ ...o, teams: o.teams.map((t) => (t.id === id ? { ...t, ...p } : t)) }))
  const setPlayers = (tid, fn) => update((o) => ({ ...o, teams: o.teams.map((t) => (t.id === tid ? { ...t, players: fn(t.players || []) } : t)) }))
  const addPlayer = (tid, name) => name.trim() && setPlayers(tid, (L) => [...L, { key: `g${Date.now()}${L.length}`, id: null, name: name.trim(), kills: 0, total: 0 }])
  const editPlayer = (tid, key, patch) => setPlayers(tid, (L) => L.map((p) => (p.key === key ? { ...p, ...patch } : p)))
  const delPlayer = (tid, key) => setPlayers(tid, (L) => L.filter((p) => p.key !== key))
  const scene = st.scene || 'live'
  const setScene = (k) => update((o) => ({ ...o, scene: k }), 30)   // scene changes go out immediately
  const wwcdOn = (o) => ({ ...o, wwcd: { on: true, key: Date.now() } })
  const wwcdOff = (o) => ({ ...o, wwcd: { on: false, key: o.wwcd?.key } })
  const kill = (id, d) => patch(id, { kills: Math.max(0, (Number(st.teams.find((t) => t.id === id).kills) || 0) + d) })
  const eliminate = (id, rank) => update((o0) => { const o = Number(rank) === 2 && o0.wwcdAuto !== false ? wwcdOn(o0) : o0; return { ...o, teams: o.teams.map((t) => (t.id === id ? { ...t, placement: Number(rank) || alive, pl: ['d', 'd', 'd', 'd'] } : t)), history: [...(o.history || []), id] } })
  const undo = () => update((o) => {
    const h = [...(o.history || [])]; const last = h.pop()
    if (!last) return o
    const undone = o.teams.find((t) => t.id === last)
    const base = { ...o, history: h, teams: o.teams.map((t) => (t.id === last ? { ...t, placement: null, pl: ['a', 'a', 'a', 'a'] } : t)) }
    return Number(undone?.placement) === 2 ? wwcdOff(base) : base
  })
  const [askReset, setAskReset] = useState(false)
  /** Reset the match. save = true: this match's points/kills are first added to the overall leaderboard of the live stream (earlier points are never touched). */
  const doReset = (save) => {
    setAskReset(false)
    update((o) => {
      // final placements of this match (teams still alive get the best places, ordered by kills)
      const ts = o.teams.map((t) => ({ ...t, kills: Number(t.kills) || 0 }))
      ts.filter((t) => t.placement == null || t.placement === '').sort((a, b) => b.kills - a.kills).forEach((t, i) => { t.placement = i + 1 })
      const used = ts.map((t) => Number(t.placement))
      if (new Set(used).size !== used.length) [...ts].sort((a, b) => a.placement - b.placement || b.kills - a.kills).forEach((t, i) => { t.placement = i + 1 })
      const fin = Object.fromEntries(ts.map((t) => [t.id, t]))
      return wwcdOff({
        ...o, history: [], kf: [], wstatsHide: false, board: save ? 'overall' : o.board,
        info: save ? { ...(o.info || {}), match: String((Number(o.info?.match) || 0) + 1) } : o.info,
        teams: o.teams.map((t) => {
          const f = fin[t.id]
          const add = save ? { pp: placementPoints(f.placement), kills: f.kills, wwcd: Number(f.placement) === 1 ? 1 : 0, mp: 1 } : null
          return {
            ...t, base: add ? addTotals(t.base, add) : t.base, xtra: add ? addTotals(t.xtra, add) : t.xtra,
            kills: 0, placement: null, adj: 0, pl: ['a', 'a', 'a', 'a'],
            players: (t.players || []).map((p) => ({ ...p, total: save ? (Number(p.total) || 0) + (Number(p.kills) || 0) : p.total, kills: 0 })),
          }
        }),
      })
    })
  }
  const reset = () => (active ? setAskReset(true) : doReset(false))
  const setMd = (m) => { setMode(m); push() }
  const setTh = (t) => { setTheme(t); push() }
  const link = linkOf(session.id, theme)

  const [note, setNote] = useState('')
  const baseRef = useRef({}) // team id -> running totals after the last upload (kept when the scoreboard is reset)
  const [openT, setOpenT] = useState(null)
  const active = st.teams.some((t) => (Number(t.kills) || 0) > 0 || !(t.placement == null || t.placement === ''))

  const blank = (o, nextMatch) => wwcdOff({ ...o, history: [], kf: [], wstatsHide: false, teams: o.teams.map((t) => ({ ...t, base: baseRef.current[t.id] ? addTotals(baseRef.current[t.id], t.xtra) : t.base, kills: 0, placement: null, adj: 0, pl: ['a', 'a', 'a', 'a'], players: (t.players || []).map((p) => ({ ...p, total: (Number(p.total) || 0) + (Number(p.kills) || 0), kills: 0 })) })), info: nextMatch ? { ...(o.info || {}), match: String(nextMatch) } : o.info })

  /** save this match to Results, then clear the scoreboard ready for the next match (broadcast stays live) */
  const upload = async () => {
    if (!active) return setErr('Nothing to upload yet — no kills or eliminations in this match.')
    if (!window.confirm('Upload this match result to the tournament Results / A4 report and reset the scoreboard for the next match?')) return
    setBusy(true); setErr(''); setNote('')
    try {
      const { number: n, warn, bases } = await saveResultToTournament(supabase, session, st)
      baseRef.current = bases
      update((o) => blank(o, n + 1))
      setNote(`Match ${n} uploaded to Results. The A4 report now includes it, and the scoreboard is reset for match ${n + 1}.${warn}`)
    } catch (e) { setErr(e.message || String(e)) }
    setBusy(false)
  }

  const end = async () => {
    if (!window.confirm(active
      ? 'End this broadcast?\n\nThe current match result is saved into the tournament Results (and the A4 reports), then the live scorecard and its link are deleted.'
      : 'End this broadcast? The live scorecard and its link are deleted.')) return
    setBusy(true); setErr('')
    clearTimeout(timer.current)
    try {
      const number = active ? (await saveResultToTournament(supabase, session, st)).number : null
      const del = await supabase.from('tbroadcast_sessions').delete().eq('id', session.id)
      if (del.error) throw new Error(`${number ? 'The result was saved, but t' : 'T'}he live session could not be deleted: ${del.error.message}`)
      onEnded(number ? `Broadcast ended. Match ${number} was saved in the tournament Results — you can print it from the A4 report.` : 'Broadcast ended.')
    } catch (e) { setErr(e.message || String(e)) }
    setBusy(false)
  }

  const rows = computeRows(st, mode)
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-ink-600 bg-ink-850 p-3">
        <span className="flex items-center gap-2 font-semibold text-white"><span className="h-2 w-2 animate-pulse rounded-full bg-red-500" /> {session.title}</span>
        <input readOnly className="input !w-auto min-w-[260px] flex-1 !py-1 text-xs" value={link} onFocus={(e) => e.target.select()} />
        <button className="btn-ghost btn-sm" onClick={() => { navigator.clipboard?.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1500) }}><Copy size={13} /> {copied ? 'Copied ✓' : 'Copy link'}</button>
        <div className="flex overflow-hidden rounded-lg border border-ink-600">
          {[['auto', 'Automatic'], ['manual', 'Manual']].map(([k, l]) => <button key={k} onClick={() => setMd(k)} className={`px-3 py-1.5 text-xs font-semibold ${mode === k ? 'bg-accent text-white' : 'text-slate-300 hover:bg-ink-700'}`}>{l}</button>)}
        </div>
        <select className="input !w-auto !py-1 text-xs" value={theme} onChange={(e) => setTh(e.target.value)}>{Object.entries(LIVE_THEMES).map(([k, v]) => <option key={k} value={k}>{v.name}</option>)}</select>
        <button className="btn-ghost btn-sm" onClick={onClose}>Back</button>
        <button className="btn-primary btn-sm !bg-red-700" disabled={busy} onClick={end}><Square size={13} /> End broadcast</button>
      </div>
      <ErrorBox>{err}</ErrorBox>
      {note && <Notice>{note}</Notice>}
      <StageBox st={st} scene={scene} setScene={setScene} update={update} alive={alive} wwcdOn={wwcdOn} wwcdOff={wwcdOff} sync={sync} />
      {askReset && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={() => setAskReset(false)}>
          <div className="w-full max-w-md rounded-xl border border-ink-700 bg-ink-900 p-5" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-bold text-white">Save this match in the overall leaderboard?</h3>
            <p className="mt-2 text-sm text-slate-400">The kills, placement points and eliminations of this match will be added to the overall leaderboard of the live stream. Points from earlier matches are never removed.</p>
            <div className="mt-4 grid gap-2">
              <button className="btn-primary" onClick={() => doReset(true)}>Yes — save in overall leaderboard, then reset</button>
              <button className="btn-ghost" onClick={() => doReset(false)}>No — reset without saving this match</button>
              <button className="btn-ghost" onClick={() => setAskReset(false)}>Cancel</button>
            </div>
          </div>
        </div>
      )}
      <InfoEditor key={JSON.stringify(st.info || {})} info={st.info || {}} onApply={(info) => update((o) => ({ ...o, info }))} />
      <div className="grid gap-4 xl:grid-cols-[1fr_580px]">
        <div className="rounded-xl border border-ink-700">
          <div className="flex flex-wrap items-center gap-2 border-b border-ink-700 bg-ink-950 px-3 py-2 text-xs text-slate-400">
            <span>{alive} of {st.teams.length} alive</span>
            <span className="ml-auto flex gap-2">
              {mode === 'auto' && <button className="btn-ghost btn-sm" onClick={undo} disabled={!(st.history || []).length}><Undo2 size={13} /> Undo last elimination</button>}
              <button className="btn-ghost btn-sm" onClick={reset} title="Set every team back to alive with 0 kills — asks whether to add this match to the overall leaderboard"><RotateCcw size={13} /> Reset kills & alive teams</button>
              <button className="btn-primary btn-sm" disabled={busy} onClick={upload} title="Save this match to Results / A4 report, then reset for the next match"><Upload size={13} /> Upload result</button>
            </span>
          </div>
          <TeamList st={st} mode={mode} rows={rows} openT={openT} setOpenT={setOpenT} patch={patch} kill={kill} eliminate={eliminate} alive={alive} addPlayer={addPlayer} editPlayer={editPlayer} delPlayer={delPlayer} update={update} wwcdOn={wwcdOn} />
        </div>
        <div className="rounded-xl border border-ink-700 bg-ink-950 p-3">
          <div className="mb-2 text-xs uppercase tracking-wider text-slate-500">Preview (what viewers see)</div>
          <div className="overflow-x-auto"><LiveScorecard title={session.title} state={st} mode={mode} theme={theme} width={430} view={st.board || 'match'} /></div>
        </div>
      </div>
    </div>
  )
}

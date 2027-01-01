import { useState } from 'react'
import { Radio, Copy, Play } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useData } from '../../lib/hooks'
import { Card, ErrorBox, Field, Notice, Spinner } from '../../components/ui'
import BroadcastControl from '../../components/broadcast/BroadcastControl'
import { LIVE_THEMES } from '../../lib/live'

const linkOf = (id, theme) => `${window.location.origin}${window.location.pathname}#/live/${id}${theme ? `?theme=${theme}` : ''}`

/**
 * Broadcast: every session gets its own link. While it is live the scorecard updates by itself on the link.
 * Automatic = one-click buttons (kill +1, Eliminate), placement and points are worked out for you.
 * Manual = you type kills / placement / point adjustments yourself.
 * End = the live data is deleted from the broadcast, the match result is saved into the tournament Results.
 */
export default function BroadcastAdmin() {
  const tours = useData(() => supabase.from('tournaments').select('id, title, logo_url').order('start_date', { ascending: false }))
  const sessions = useData(() => supabase.from('tbroadcast_sessions').select('*').eq('status', 'live').order('created_at', { ascending: false }))
  const [openId, setOpenId] = useState(null)
  const [msg, setMsg] = useState('')
  const open = (sessions.data || []).find((s) => s.id === openId)

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-400">Create a broadcast session, copy its link into OBS (Browser Source) or open it in a browser, and run the scorecard from here. When you press <b>End</b> the live data disappears from the link and the match result is saved automatically into the tournament <b>Results</b>, ready for the A4 report.</p>
      {msg && <Notice>{msg}</Notice>}
      {open
        ? <BroadcastControl key={open.id} session={open} onClose={() => setOpenId(null)} onEnded={(m) => { setMsg(m); setOpenId(null); sessions.reload() }} />
        : (
          <>
            <NewSession tours={tours.data || []} onCreated={(id) => { sessions.reload(); setOpenId(id) }} />
            <Card title="Live sessions" icon={Radio}>
              {sessions.loading ? <Spinner /> : !(sessions.data || []).length ? <div className="py-4 text-center text-sm text-slate-500">No live session. Create one above.</div> : (
                <ul className="divide-y divide-ink-700/60">
                  {sessions.data.map((s) => (
                    <li key={s.id} className="flex flex-wrap items-center gap-3 py-2.5">
                      <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
                      <div className="min-w-[160px] flex-1"><div className="font-medium text-white">{s.title}</div><div className="text-xs text-slate-500">{s.mode === 'auto' ? 'Automatic' : 'Manual'} · {(s.state?.teams || []).length} teams · started {new Date(s.created_at).toLocaleString('en-GB')}</div></div>
                      <button className="btn-ghost btn-sm" onClick={() => navigator.clipboard?.writeText(linkOf(s.id, s.theme))}><Copy size={13} /> Copy link</button>
                      <button className="btn-primary btn-sm" onClick={() => setOpenId(s.id)}><Play size={13} /> Open controls</button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </>
        )}
    </div>
  )
}

function NewSession({ tours, onCreated }) {
  const [tid, setTid] = useState('')
  const [rid, setRid] = useState('')
  const [gid, setGid] = useState('')
  const [mode, setMode] = useState('auto')
  const [theme, setTheme] = useState('blue')
  const [title, setTitle] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const rounds = useData(() => (tid ? supabase.from('tournament_rounds').select('*').eq('tournament_id', tid).order('sort') : Promise.resolve({ data: [] })), [tid])
  const groups = useData(() => (tid ? supabase.from('tournament_groups').select('*').eq('tournament_id', tid).order('sort') : Promise.resolve({ data: [] })), [tid])
  const R = rounds.data || []
  const G = (groups.data || []).filter((g) => !rid || g.round_id === rid)
  const group = G.find((g) => g.id === gid)

  const create = async () => {
    setErr('')
    if (!tid || !group) return setErr('Choose the tournament and the group first.')
    setBusy(true)
    const gt0 = await supabase.from('tournament_group_teams').select('team_id, slot, place_pts, kill_pts, wwcd, mp').eq('group_id', group.id)
    const gt = { data: (gt0.data || []).map((x) => ({ ...x, base: { pp: Number(x.place_pts) || 0, kills: Number(x.kill_pts) || 0, wwcd: Number(x.wwcd) || 0, mp: Number(x.mp) || 0 } })) }
    const ids = (gt.data || []).map((x) => x.team_id)
    const tm = ids.length ? await supabase.from('tournament_teams').select('*').in('id', ids) : { data: [] }
    const pq = ids.length ? await supabase.from('tournament_team_players').select('id, team_id, name, photo_url').in('team_id', ids).order('sort') : { data: [] }
    const playersOf = {}
    ;(pq.data || []).forEach((p) => { (playersOf[p.team_id] ||= []).push({ key: p.id, id: p.id, name: p.name || '', photo: p.photo_url || '', kills: 0, total: 0 }) })
    const baseOf = Object.fromEntries((gt.data || []).map((x) => [x.team_id, x.base]))
    const slotOf = Object.fromEntries((gt.data || []).map((x) => [x.team_id, x.slot || 99]))
    const teams = (tm.data || []).sort((a, b) => slotOf[a.id] - slotOf[b.id]).map((t) => ({ id: t.id, name: t.name, tag: t.tag || '', logo: t.logo_url || '', photo: t.photo_url || '', base: baseOf[t.id] || { pp: 0, kills: 0, wwcd: 0, mp: 0 }, country: t.country || '', kills: 0, placement: null, adj: 0, pl: ['a', 'a', 'a', 'a'], players: playersOf[t.id] || [] }))
    if (!teams.length) { setBusy(false); return setErr('This group has no teams yet.') }
    const tr0 = tours.find((t) => t.id === tid)
    const ttl = tr0?.title
    const mc = await supabase.from('tournament_matches').select('number').eq('group_id', group.id).order('number', { ascending: false }).limit(1)
    const { data, error } = await supabase.from('tbroadcast_sessions').insert({
      tournament_id: tid, group_id: group.id, title: title.trim() || `${ttl} · ${group.name}`, mode, theme, state: { teams, history: [], group: group.name, scene: 'live', info: { tournament: ttl || '', logo: tr0?.logo_url || '', match: String((mc.data?.[0]?.number || 0) + 1), map: '' } },
    }).select('id').single()
    setBusy(false)
    if (error) return setErr(/tbroadcast_sessions|schema cache/i.test(error.message) ? 'Run supabase/broadcast.sql once in Supabase (SQL Editor), then try again.' : error.message)
    onCreated(data.id)
  }

  return (
    <Card title="New broadcast session" icon={Radio}>
      <div className="grid gap-3 md:grid-cols-3">
        <Field label="Tournament"><select className="input" value={tid} onChange={(e) => { setTid(e.target.value); setRid(''); setGid('') }}><option value="">— choose —</option>{tours.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</select></Field>
        <Field label="Round"><select className="input" value={rid} onChange={(e) => { setRid(e.target.value); setGid('') }} disabled={!tid}><option value="">All rounds</option>{R.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></Field>
        <Field label="Group (its teams play this match)"><select className="input" value={gid} onChange={(e) => setGid(e.target.value)} disabled={!tid}><option value="">— choose —</option>{G.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></Field>
        <Field label="Title on the scorecard (optional)"><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Nightmare Invitational · Group A · Match 1" /></Field>
        <Field label="Theme"><select className="input" value={theme} onChange={(e) => setTheme(e.target.value)}>{Object.entries(LIVE_THEMES).map(([k, v]) => <option key={k} value={k}>{v.name}</option>)}</select></Field>
        <Field label="Broadcast mode">
          <div className="flex overflow-hidden rounded-lg border border-ink-600">
            {[['auto', 'Automatic'], ['manual', 'Manual']].map(([k, l]) => <button type="button" key={k} onClick={() => setMode(k)} className={`flex-1 px-3 py-2 text-sm font-semibold ${mode === k ? 'bg-accent text-white' : 'text-slate-300 hover:bg-ink-700'}`}>{l}</button>)}
          </div>
        </Field>
      </div>
      <p className="mt-2 text-[11px] text-slate-500"><b>Automatic:</b> click “+1 kill” and “Eliminate”; placements and points are worked out for you (alive teams already count the placement points they are guaranteed). <b>Manual:</b> you type kills, placement and point adjustments yourself. You can switch while live.</p>
      <ErrorBox>{err}</ErrorBox>
      <div className="mt-3"><button className="btn-primary" disabled={busy} onClick={create}><Radio size={15} /> {busy ? 'Creating…' : 'Create session & get link'}</button></div>
    </Card>
  )
}

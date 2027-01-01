import { useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import { Field } from '../ui'
import ImageField from '../ImageField'

/** Number box that only changes the live scoreboard when you press Enter (Esc cancels). */
export function EnterNum({ value, onCommit, className = '', ...rest }) {
  const [d, setD] = useState(null)
  const shown = d ?? (value ?? '')
  return <input {...rest} type="number" className={`${className} ${d !== null ? '!border-amber-400' : ''}`} value={shown}
    onChange={(e) => setD(e.target.value)}
    onKeyDown={(e) => { if (e.key === 'Enter') { onCommit(d ?? shown); setD(null); e.target.blur() } if (e.key === 'Escape') { setD(null); e.target.blur() } }}
    onBlur={() => setD(null)} title="Type, then press Enter to send to the live scoreboard" />
}

/** Match overlay: tournament name + logo, match number, map. Sent to the live scoreboard when you press Apply. */
export function InfoEditor({ info, onApply }) {
  const [d, setD] = useState({ tournament: '', stage: '', total: '', logo: '', match: '', map: '', ...info })
  const dirty = JSON.stringify({ tournament: '', stage: '', total: '', logo: '', match: '', map: '', ...info }) !== JSON.stringify(d)
  return (
    <div className="rounded-xl border border-ink-700 bg-ink-850 p-3">
      <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">Match overlay (shown above the scorecard)</div>
      <div className="grid gap-3 md:grid-cols-[1fr_1fr_90px_90px_1fr_200px]">
        <Field label="Tournament name"><input className="input" value={d.tournament} onChange={(e) => setD({ ...d, tournament: e.target.value })} /></Field>
        <Field label="Title on overlay (e.g. Grand Final)"><input className="input" value={d.stage} onChange={(e) => setD({ ...d, stage: e.target.value })} placeholder="Grand Final" /></Field>
        <Field label="Match no."><input className="input" value={d.match} onChange={(e) => setD({ ...d, match: e.target.value })} /></Field>
        <Field label="Of total"><input className="input" value={d.total} onChange={(e) => setD({ ...d, total: e.target.value })} placeholder="16" /></Field>
        <Field label="Map name"><input className="input" list="bc-maps" value={d.map} onChange={(e) => setD({ ...d, map: e.target.value })} placeholder="Erangel" /><datalist id="bc-maps">{['Erangel', 'Miramar', 'Rondo', 'Sanhok', 'Vikendi', 'Livik', 'Karakin'].map((m) => <option key={m} value={m} />)}</datalist></Field>
        <ImageField label="Tournament logo" folder="tournament" value={d.logo || null} onChange={(v) => setD({ ...d, logo: v || '' })} />
      </div>
      <button className={`mt-2 ${dirty ? 'btn-primary' : 'btn-ghost'} btn-sm`} disabled={!dirty} onClick={() => onApply(d)}>{dirty ? 'Apply to live scoreboard' : 'Applied ✓'}</button>
    </div>
  )
}

const toLocalInput = (iso) => { if (!iso) return ''; const d = new Date(iso); if (isNaN(d)) return ''; const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}` }

/** "Starting soon" countdown: pick the match start time (or press +5 / +10 / +15 / +30 min). */
export function Countdown({ startAt, onSet }) {
  return (
    <div className="mt-3 flex flex-wrap items-end gap-2 rounded-lg border border-ink-700 bg-ink-950 p-2">
      <Field label="Match starts at (countdown on “Starting soon”)"><input type="datetime-local" className="input" value={toLocalInput(startAt)} onChange={(e) => onSet(e.target.value ? new Date(e.target.value).toISOString() : '')} /></Field>
      {[5, 10, 15, 30].map((m) => <button key={m} className="btn-ghost btn-sm" onClick={() => onSet(new Date(Date.now() + m * 60000).toISOString())}>+{m} min</button>)}
      {startAt && <button className="btn-ghost btn-sm text-red-300" onClick={() => onSet('')}>Clear</button>}
    </div>
  )
}

export const SCENES = [['starting', 'Starting soon'], ['teams', 'Participating teams'], ['live', 'Live match'], ['scoreboard', 'Live scoreboard'], ['h2h', 'Head to head'], ['mvp', 'MVP list'], ['wwcdstats', 'WWCD team stats']]

export function PlayersPanel({ team, onAdd, onEdit, onDel }) {
  const [nm, setNm] = useState('')
  return (
    <div className="space-y-1 border-t border-ink-700/60 bg-ink-950 px-4 py-2">
      {(team.players || []).map((p) => (
        <div key={p.key} className="flex flex-wrap items-center gap-2 text-sm">
          <input className="input !w-44 !py-0.5" defaultValue={p.name} onBlur={(e) => e.target.value.trim() !== p.name && onEdit(p.key, { name: e.target.value.trim() })} />
          <button className="btn-ghost btn-sm !px-2" onClick={() => onEdit(p.key, { kills: Math.max(0, (Number(p.kills) || 0) - 1) })}><Minus size={12} /></button>
          <span className="w-8 text-center font-display text-lg font-extrabold text-white">{Number(p.kills) || 0}</span>
          <button className="btn-primary btn-sm !px-2" onClick={() => onEdit(p.key, { kills: (Number(p.kills) || 0) + 1 })}><Plus size={12} /> kill</button>
          {(Number(p.total) || 0) > 0 && <span className="text-[11px] text-slate-500">earlier matches: {p.total}</span>}
          <button className="ml-auto text-xs text-red-300" onClick={() => onDel(p.key)}>remove</button>
        </div>
      ))}
      <div className="flex gap-2 pt-1">
        <input className="input !w-44 !py-0.5" placeholder="Add player name" value={nm} onChange={(e) => setNm(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { onAdd(nm); setNm('') } }} />
        <button className="btn-ghost btn-sm" onClick={() => { onAdd(nm); setNm('') }}>Add</button>
      </div>
    </div>
  )
}

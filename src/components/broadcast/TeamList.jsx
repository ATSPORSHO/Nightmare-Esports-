import { useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import { EnterNum, PlayersPanel } from './BcParts'

/** Team rows of the live scoreboard control: kills, eliminate, placement, players panel. */
export default function TeamList({ st, mode, rows, openT, setOpenT, patch, kill, eliminate, alive, addPlayer, editPlayer, delPlayer, update, wwcdOn }) {
  const [pend, setPend] = useState(null) // { id, value } — rank typed when eliminating
  return (
    <div className="max-h-[640px] divide-y divide-ink-700/60 overflow-y-auto">
      {st.teams.map((t) => {
        const isAlive = t.placement == null || t.placement === ''
        return (
          <div key={t.id}>
          <div className={`flex flex-wrap items-center gap-2 px-3 py-1.5 text-sm ${isAlive ? '' : 'opacity-60'}`}>
            <span className="flex min-w-[130px] flex-1 items-center gap-2">
              {t.logo ? <img src={t.logo} alt="" className="h-6 w-6 rounded-full bg-white object-contain" /> : <span className="h-6 w-6 rounded-full bg-ink-700" />}
              <span className="truncate font-medium text-white">{t.tag || t.name}</span>
            </span>
            {mode === 'auto' ? (
              <>
                <button className="btn-ghost btn-sm !px-2" onClick={() => kill(t.id, -1)}><Minus size={12} /></button>
                <span className="w-8 text-center font-display text-lg font-extrabold text-white">{Number(t.kills) || 0}</span>
                <button className="btn-primary btn-sm !px-2" onClick={() => kill(t.id, 1)}><Plus size={12} /> kill</button>
                {isAlive
                  ? (pend?.id === t.id
                    ? <span className="flex w-40 items-center gap-1"><span className="text-[10px] text-slate-400">Rank</span><input autoFocus className="input !w-12 !px-1 !py-0.5 text-center" type="number" min="1" max="25" value={pend.value} onChange={(e) => setPend({ id: t.id, value: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') { eliminate(t.id, pend.value); setPend(null) } if (e.key === 'Escape') setPend(null) }} /><button className="btn-primary btn-sm !px-2 !bg-red-700" onClick={() => { eliminate(t.id, pend.value); setPend(null) }}>OK</button><button className="btn-ghost btn-sm !px-1" onClick={() => setPend(null)}>✕</button></span>
                    : <button className="btn-ghost btn-sm w-28 text-red-300" onClick={() => setPend({ id: t.id, value: alive })}>Eliminate</button>)
                  : <span className={`w-28 text-center text-xs font-bold ${Number(t.placement) === 1 ? 'text-amber-300' : 'text-red-400'}`}>{Number(t.placement) === 1 ? '🍗 WWCD · #1' : `OUT · #${t.placement}`}</span>}
              </>
            ) : (
              <>
                <label className="text-[10px] text-slate-500">Kills <EnterNum className="input !w-14 !px-1 !py-0.5 text-center" min="0" value={t.kills ?? 0} onCommit={(v) => patch(t.id, { kills: Math.max(0, Number(v) || 0) })} /></label>
                <label className="text-[10px] text-slate-500">Place <EnterNum className="input !w-14 !px-1 !py-0.5 text-center" min="1" max="25" placeholder="alive" value={t.placement ?? ''} onCommit={(v) => { patch(t.id, { placement: v === '' ? null : Number(v), pl: v === '' ? undefined : ['d', 'd', 'd', 'd'] }); if (Number(v) === 2 && st.wwcdAuto !== false) update(wwcdOn, 30) }} /></label>
                <label className="text-[10px] text-slate-500">± pts <EnterNum className="input !w-14 !px-1 !py-0.5 text-center" value={t.adj ?? 0} onCommit={(v) => patch(t.id, { adj: Number(v) || 0 })} /></label>
              </>
            )}
            {isAlive && <span className="flex gap-0.5" title="Players: click to change alive → knocked → out">{[0, 1, 2, 3].map((i) => { const c = (t.pl || [])[i] || 'a'; return <button key={i} type="button" onClick={() => patch(t.id, { pl: [0, 1, 2, 3].map((j) => (j === i ? { a: 'k', k: 'd', d: 'a' }[c] : (t.pl || [])[j] || 'a')) })} className="h-5 w-2.5 rounded-sm" style={{ background: c === 'a' ? '#22c55e' : c === 'k' ? '#ef4444' : '#5b6270' }} /> })}</span>}
            <span className="w-10 text-right font-display text-lg font-extrabold text-amber-300" title="Points">{rows.find((r) => r.id === t.id)?.tp}</span>
            <button className={`btn-ghost btn-sm !px-2 ${openT === t.id ? '!bg-ink-700' : ''}`} onClick={() => setOpenT(openT === t.id ? null : t.id)} title="Player names and player kills">Players ({(t.players || []).length})</button>
          </div>
          {openT === t.id && <PlayersPanel team={t} onAdd={(n) => addPlayer(t.id, n)} onEdit={(k, p) => editPlayer(t.id, k, p)} onDel={(k) => delPlayer(t.id, k)} />}
          </div>
        )
      })}
    </div>
  )
}

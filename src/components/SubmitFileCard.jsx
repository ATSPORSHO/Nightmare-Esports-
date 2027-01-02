import { Plus, RotateCw, Trash2 } from 'lucide-react'
import { toInt } from '../lib/submitForm'
import { Card, Field } from './ui'

/** One uploaded PUBG screenshot card: match number, read status and editable player stats. */
export default function SubmitFileCard({ f, i, totalMatches, patchFile, patchImage, patchPlayer, addPlayer, removePlayer, retryRead }) {
  return (
  <Card>
    <div className="mb-3 flex items-center gap-3">
      <img src={f.preview} alt="" className="h-14 w-24 shrink-0 rounded border border-ink-600 object-cover" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-white">Match</span>
          <input className="input !w-16 !px-2 !py-1 text-center" type="number" inputMode="numeric" min="1" value={f.match_no ?? ''}
            onChange={(e) => patchFile(f.key, { match_no: e.target.value })} aria-label="Match number" placeholder={String(i + 1)} />
          {toInt(totalMatches) > 0 && toInt(f.match_no) > toInt(totalMatches) && (
            <span className="text-xs text-red-300">more than total</span>
          )}
        </div>
        <div className="truncate text-xs text-slate-500">{f.file.name}</div>
        <div className="mt-0.5 text-xs">
          {f.status === 'reading' && <span className="text-amber-300">Reading screenshot…</span>}
          {f.status === 'done' && <span className="text-emerald-300">Read OK. Check the numbers and fix anything that is wrong.</span>}
          {f.status === 'error' && <span className="text-red-300">{f.error}</span>}
        </div>
      </div>
      {f.status === 'error' && (
        <button type="button" className="btn-ghost btn-sm" onClick={() => retryRead(f)}><RotateCw size={13} /> Try again</button>
      )}
    </div>

    {(f.status === 'done' || f.status === 'error') && (
      <div className="space-y-2">
        {f.result && (
          <div className="grid gap-2 sm:grid-cols-2">
            <Field label="Position (#)">
              <input className="input" type="number" min="1" value={f.result.position ?? ''}
                onChange={(e) => patchImage(f.key, { position: e.target.value })} placeholder="3" />
            </Field>
            <Field label="Total kills" hint="Sum of the Eliminations below. Change it if the game shows a different number.">
              <input className="input" type="number" min="0" value={f.result.total_kills ?? ''}
                onChange={(e) => patchImage(f.key, { total_kills: e.target.value })} placeholder="12" />
            </Field>
          </div>
        )}
        {/* Mobile: one card per player so nothing scrolls sideways */}
        <div className="space-y-2 sm:hidden">
          {((f.result?.players) || []).map((p, j) => (
            <div key={j} className="rounded-lg border border-ink-700 p-2.5">
              <div className="mb-2 flex items-center gap-2">
                <span className="shrink-0 text-xs font-semibold text-slate-400">#{j + 1}</span>
                <input className="input min-w-0 flex-1" value={p.name ?? ''} onChange={(e) => patchPlayer(f.key, j, 'name', e.target.value)} placeholder="nmPlayer" />
                <button type="button" className="btn-ghost btn-sm shrink-0 text-red-300" onClick={() => removePlayer(f.key, j)} aria-label="Remove player"><Trash2 size={13} /></button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Eliminations"><input className="input w-full" type="number" inputMode="numeric" min="0" value={p.eliminations ?? 0} onChange={(e) => patchPlayer(f.key, j, 'eliminations', e.target.value)} /></Field>
                <Field label="Assists"><input className="input w-full" type="number" inputMode="numeric" min="0" value={p.assists ?? 0} onChange={(e) => patchPlayer(f.key, j, 'assists', e.target.value)} /></Field>
                <Field label="Damage"><input className="input w-full" type="number" inputMode="numeric" min="0" value={p.damage ?? 0} onChange={(e) => patchPlayer(f.key, j, 'damage', e.target.value)} /></Field>
                <Field label="Survived"><input className="input w-full" value={p.survival ?? ''} onChange={(e) => patchPlayer(f.key, j, 'survival', e.target.value)} placeholder="24.0m" /></Field>
                <Field label="Rating"><input className="input w-full" type="number" inputMode="decimal" step="0.1" value={p.rating ?? 0} onChange={(e) => patchPlayer(f.key, j, 'rating', e.target.value)} /></Field>
              </div>
            </div>
          ))}
        </div>
        <div className="hidden overflow-x-auto sm:block">
          <table className="tbl">
            <thead>
              <tr>
                <th>Player name</th><th>Eliminations</th><th>Assists</th><th>Damage</th><th>Survived</th><th>Rating</th><th />
              </tr>
            </thead>
            <tbody>
              {((f.result?.players) || []).map((p, j) => (
                <tr key={j}>
                  <td><input className="input min-w-[130px]" value={p.name ?? ''} onChange={(e) => patchPlayer(f.key, j, 'name', e.target.value)} placeholder="nmPlayer" /></td>
                  <td><input className="input w-20" type="number" min="0" value={p.eliminations ?? 0} onChange={(e) => patchPlayer(f.key, j, 'eliminations', e.target.value)} /></td>
                  <td><input className="input w-20" type="number" min="0" value={p.assists ?? 0} onChange={(e) => patchPlayer(f.key, j, 'assists', e.target.value)} /></td>
                  <td><input className="input w-24" type="number" min="0" value={p.damage ?? 0} onChange={(e) => patchPlayer(f.key, j, 'damage', e.target.value)} /></td>
                  <td><input className="input w-24" value={p.survival ?? ''} onChange={(e) => patchPlayer(f.key, j, 'survival', e.target.value)} placeholder="24.0m" /></td>
                  <td><input className="input w-20" type="number" step="0.1" value={p.rating ?? 0} onChange={(e) => patchPlayer(f.key, j, 'rating', e.target.value)} /></td>
                  <td><button type="button" className="btn-ghost btn-sm text-red-300" onClick={() => removePlayer(f.key, j)}><Trash2 size={13} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <button type="button" className="btn-ghost btn-sm" onClick={() => addPlayer(f.key)}><Plus size={13} /> Add player row</button>
      </div>
    )}
  </Card>
  )
}

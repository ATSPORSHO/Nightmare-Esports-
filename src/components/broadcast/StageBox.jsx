import { Field } from '../ui'
import { Countdown, SCENES } from './BcParts'
import { WWCD_THEMES } from '../../lib/live'
import AutoKillFeed from '../AutoKillFeed'
import { applyKills, undoKill } from '../../lib/killFeed'

/** "Scene on air" panel: scene buttons, countdown, scoreboard options, WWCD video, auto kill feed. */
export default function StageBox({ st, scene, setScene, update, alive, wwcdOn, wwcdOff, sync }) {
  return (
    <div className="rounded-xl border border-ink-700 bg-ink-850 p-3">
      <div className="mb-2 flex items-center gap-3 text-xs font-semibold uppercase tracking-wider text-slate-400">Scene on air <span className={`rounded px-1.5 py-0.5 text-[10px] normal-case tracking-normal ${sync === 'ok' ? 'bg-emerald-900/50 text-emerald-300' : sync === 'error' ? 'bg-red-900/60 text-red-300' : 'bg-amber-900/50 text-amber-300'}`}>{sync === 'ok' ? '✓ sent to the live link' : sync === 'error' ? '✗ not sent — check the message above' : 'sending…'}</span></div>
      <div className="flex flex-wrap gap-2">
        {SCENES.map(([k, l], i) => <button key={k} onClick={() => setScene(k)} className={`rounded-lg border px-3 py-2 text-sm font-semibold ${scene === k ? 'border-red-500 bg-red-600 text-white' : 'border-ink-600 text-slate-300 hover:bg-ink-700'}`}>{i + 1}. {l}{scene === k ? ' ● ON AIR' : ''}</button>)}
      </div>
      <Countdown startAt={st.info?.startAt} onSet={(iso) => update((o) => ({ ...o, info: { ...(o.info || {}), startAt: iso || '' } }), 30)} />
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-400">
        <span className="font-semibold uppercase tracking-wider">Live scoreboard shows</span>
        {[['match', 'This match only'], ['overall', 'Full tournament (past matches + this match)']].map(([k, l]) => <button key={k} onClick={() => update((o) => ({ ...o, board: k }), 30)} className={`rounded-lg border px-3 py-1.5 text-sm font-semibold ${(st.board || 'match') === k ? 'border-accent bg-accent text-white' : 'border-ink-600 text-slate-300 hover:bg-ink-700'}`}>{l}</button>)}
      </div>
      <div className="mt-3 rounded-lg border border-ink-700 bg-ink-950 p-3">
        <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold uppercase tracking-wider text-slate-400">🍗 WWCD video (loops on screen)</span>
          <span className={`rounded px-1.5 py-0.5 text-[10px] ${st.wwcd?.on ? 'bg-red-600 text-white' : 'bg-ink-700 text-slate-400'}`}>{st.wwcd?.on ? '● PLAYING' : 'off'}</span>
          <button className="btn-primary btn-sm" onClick={() => update(wwcdOn, 30)}>▶ Play</button>
          <button className="btn-ghost btn-sm" onClick={() => update(wwcdOff, 30)}>■ Stop</button>
          <label className="ml-2 flex items-center gap-1 text-slate-300"><input type="checkbox" checked={st.wwcdAuto !== false} onChange={(e) => update((o) => ({ ...o, wwcdAuto: e.target.checked }), 30)} /> Play automatically when a team is eliminated at 2nd place</label>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
          <span className="font-semibold uppercase tracking-wider">Background theme</span>
          {Object.entries(WWCD_THEMES).map(([k, v]) => <button key={k} onClick={() => update((o) => ({ ...o, wwcdTheme: k }), 30)} className={`rounded-lg border px-3 py-1 text-sm font-semibold ${(st.wwcdTheme || 'blue') === k ? 'border-accent bg-accent text-white' : 'border-ink-600 text-slate-300 hover:bg-ink-700'}`}>{v.name}</button>)}
        </div>
      </div>
      {st.teams.length > 8 && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-400">
          <span className="font-semibold uppercase tracking-wider">Scoreboard page (8 teams per page, like the A4 report)</span>
          {['auto', ...Array.from({ length: Math.ceil(st.teams.length / 8) }, (_, i) => i)].map((k) => <button key={k} onClick={() => update((o) => ({ ...o, boardPage: k }), 30)} className={`rounded-lg border px-3 py-1 text-sm font-semibold ${String(st.boardPage ?? 'auto') === String(k) ? 'border-accent bg-accent text-white' : 'border-ink-600 text-slate-300 hover:bg-ink-700'}`}>{k === 'auto' ? 'Auto flip' : `Page ${k + 1}`}</button>)}
        </div>
      )}
      {scene === 'h2h' && (
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          {['a', 'b'].map((side) => (
            <Field key={side} label={`Team ${side.toUpperCase()}`}><select className="input" value={st.h2h?.[side] || ''} onChange={(e) => update((o) => ({ ...o, h2h: { ...(o.h2h || {}), [side]: e.target.value } }), 30)}><option value="">— choose —</option>{st.teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>
          ))}
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-3 rounded-lg border border-ink-700 bg-ink-950 p-3 text-xs">
        <span className="font-semibold uppercase tracking-wider text-slate-400">🏆 WWCD team stats (winner's player kills of this match)</span>
        {st.teams.some((t) => Number(t.placement) === 1) || alive === 1 ? (
          <button className={`rounded-lg border px-3 py-1 text-sm font-semibold ${st.wstatsHide ? 'border-ink-600 text-slate-300 hover:bg-ink-700' : 'border-red-500 bg-red-600 text-white'}`} onClick={() => update((o) => ({ ...o, wstatsHide: !o.wstatsHide }), 30)}>{st.wstatsHide ? 'Show on stream' : 'ON AIR — click to hide'}</button>
        ) : <span className="rounded border border-ink-600 px-2 py-1 text-slate-400">Waiting for a winner</span>}
        <span className="text-slate-500">Appears by itself on the Live match scene when a team wins (needs player names in each team's Players panel). You can also press the scene button “WWCD team stats” above to show it any time. Cleared on reset / upload.</span>
      </div>
      <div className="mt-3">
        <AutoKillFeed log={st.kf || []} onEntries={(entries) => update((o) => applyKills(o, entries))} onUndo={(id) => update((o) => undoKill(o, id))} />
      </div>
      <p className="mt-2 text-[11px] text-slate-500">Open <b>Players</b> on a team below to add names and count player kills. Player kills never change the live scoreboard — they only feed Head to head and the MVP list (and the MVP report when you upload the result).</p>
    </div>
  )
}

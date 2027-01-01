import { X, Undo2, Trash2, Users } from 'lucide-react'
import { MAP_TOOLS, OTHER_TEAM, teamColor, markRadius } from '../../lib/mapCanvas'
import MapHelp from '../MapHelp'

/** Right side panel of the coaching map canvas. */
export default function MapPanel({ isIndividual, ourTeam, teamSel, teams, setTeam, customTeam, setCustomTeam, tool, setTool, activeTeam, canEdit, undo, clearAll, selectedMark, map, deleteMark, setSelected, help, helpBusy, helpErr, askCoach, loading, mapMarks, cancelDraft, online }) {
  return (
      <div className="space-y-3">
        {!isIndividual ? (
          <div className="card !p-3">
            <div className="mb-2 text-xs font-semibold text-white">Team name</div>
            <select className="input !py-1.5 text-xs" value={teamSel} onChange={(e) => setTeam(e.target.value)}>
              {teams.map((t) => <option key={t} value={t}>{t}</option>)}
              <option value={OTHER_TEAM}>Other team…</option>
            </select>
            {teamSel === OTHER_TEAM && (
              <input
                className="input mt-2 !py-1.5 text-xs"
                placeholder="Type the team name"
                value={customTeam}
                onChange={(e) => setCustomTeam(e.target.value)}
              />
            )}
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
              Pick the team before you click the map. Drop markers show the team name.
            </p>
          </div>
        ) : (
          <div className="card !p-3">
            <div className="mb-1 text-xs font-semibold text-white">Individual Rotation Plan</div>
            <p className="text-[11px] leading-relaxed text-slate-500">
              Only {ourTeam}'s plan is here. Drop markers are plain dots, without team names. Everything you add here stays separate from the Tournament Rotation Plan.
            </p>
          </div>
        )}

        <div className="card !p-3">
          <div className="mb-2 text-xs font-semibold text-white">Marker type</div>
          <div className="space-y-1.5">
            {MAP_TOOLS.map((t) => (
              <button
                key={t.key}
                onClick={() => { setTool(t.key); cancelDraft() }}
                className={`flex w-full items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition ${
                  tool === t.key ? 'border-accent bg-accent/15 text-white' : 'border-ink-700 text-slate-300 hover:bg-ink-800'
                }`}
              >
                <span className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-white text-[9px] font-bold" style={{ background: teamColor(activeTeam, ourTeam), color: '#fff' }}>
                  {t.code}
                </span>
                {t.label}
              </button>
            ))}
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
            Drop: click on the map to place a drop marker. Add more drops for a split drop. Zone: drag to draw the circle. Drag a zone circle near its ring to move it, or tap inside it to draw a new circle. Pencil: drag to draw. Flight path: drag from start to end. Drag any marker, circle ring, pencil line or flight line to move it. Use Move map to drag the map.
          </p>
          {canEdit && (
            <div className="mt-3 flex gap-2">
              <button className="btn-ghost btn-sm flex-1" onClick={undo} disabled={!mapMarks.length}><Undo2 size={13} /> Undo</button>
              <button className="btn-ghost btn-sm flex-1 text-red-300" onClick={clearAll} disabled={!mapMarks.length}><Trash2 size={13} /> Clear</button>
            </div>
          )}
        </div>

        {selectedMark && (
          <div className="card !p-3">
            <div className="mb-1.5 flex items-center justify-between">
              <div className="text-xs font-semibold text-white">
                {MAP_TOOLS.find((x) => x.key === selectedMark.type)?.label || 'Marker'}
              </div>
              <button className="text-slate-500 hover:text-white" onClick={() => setSelected(null)}><X size={13} /></button>
            </div>
            <div className="space-y-0.5 text-[11px] text-slate-400">
              <div>Team: <span className="font-semibold text-white">{selectedMark.team || ourTeam}</span></div>
              {selectedMark.author && <div>Added by: <span className="font-semibold text-white">{selectedMark.author}</span></div>}
              <div>Map: <span className="font-semibold text-white">{map.name}</span></div>
              {selectedMark.type === 'zone' && (
                <div>Radius: <span className="font-semibold text-white">{Math.round(markRadius(selectedMark))}%</span></div>
              )}
              {canEdit && <div>Tip: drag the marker on the map to move it.</div>}
            </div>
            {canEdit && (
              <button className="btn-ghost btn-sm mt-2 w-full text-red-300" onClick={() => deleteMark(selectedMark.id)}>
                <Trash2 size={13} /> Delete marker
              </button>
            )}
          </div>
        )}

        <MapHelp
          help={help}
          helpBusy={helpBusy}
          helpErr={helpErr}
          isIndividual={isIndividual}
          hasMarks={mapMarks.length > 0}
          onAsk={askCoach}
        />

        <div className="card !p-3">
          <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-white">
            <Users size={13} className="text-accent" /> Live on this canvas
          </div>
          {online.length ? (
            <div className="flex flex-wrap gap-1.5">
              {online.map((n) => (
                <span key={n} className="rounded-full border border-ink-600 bg-ink-850 px-2 py-0.5 text-[11px] text-slate-200">{n}</span>
              ))}
            </div>
          ) : (
            <div className="text-[11px] text-slate-500">Only you are here now.</div>
          )}
          <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
            Markers save to the cloud. Every team member sees changes right away.
          </p>
        </div>

        <div className="card !p-3">
          <div className="mb-1 text-xs font-semibold text-white">Saved markers · {map.name} · {isIndividual ? 'Individual' : 'Tournament'}</div>
          {loading ? (
            <div className="text-[11px] text-slate-500">Loading…</div>
          ) : mapMarks.length ? (
            <div className="space-y-1 text-[11px] text-slate-400">
              {MAP_TOOLS.map((t) => {
                const c = mapMarks.filter((m) => m.type === t.key).length
                return c ? (
                  <div key={t.key} className="flex items-center justify-between">
                    <span>{t.label}</span><span className="font-semibold text-white">{c}</span>
                  </div>
                ) : null
              })}
              <div className="mt-2 border-t border-ink-700 pt-2">
                {[...new Set(mapMarks.map((m) => m.team || ourTeam))].map((t) => (
                  <div key={t} className="flex items-center gap-1.5 py-0.5">
                    <span className="h-2 w-2 rounded-full" style={{ background: teamColor(t, ourTeam) }} />
                    <span className="flex-1 truncate">{t}</span>
                    <span className="font-semibold text-white">{mapMarks.filter((m) => (m.team || ourTeam) === t).length}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="text-[11px] text-slate-500">No markers yet.</div>
          )}
        </div>
      </div>
  )
}

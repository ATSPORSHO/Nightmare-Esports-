import { useMemo, useState } from 'react'
import { Move, ZoomIn, ZoomOut, RotateCcw, AlertTriangle } from 'lucide-react'
import { useSettings } from '../../context/SettingsContext'
import { useLineup } from '../../context/LineupContext'
import { getMapHelp } from '../../lib/mapCoach'
import { MAPS, OTHER_TEAM, markRadius } from '../../lib/mapCanvas'
import useCoachMarks from '../../hooks/useCoachMarks'
import useMapZoom from '../../hooks/useMapZoom'
import useMapDraw from '../../hooks/useMapDraw'
import MapShapes from './MapShapes'
import MapPanel from './MapPanel'

/* ------------------------------------------------------------------ */
/* Map Canvas (shared, real-time)                                      */
/* ------------------------------------------------------------------ */
export default function MapCanvas({ lineup, canEdit, profile }) {
  const lineupId = lineup?.id ?? null
  const { activeLineups } = useLineup()
  const { settings } = useSettings()
  const ourTeam = lineup?.name || settings.team_name || 'Nightmare'

  const [mapKey, setMapKey] = useState('erangel')
  const [plan, setPlan] = useState('tournament')
  const [help, setHelp] = useState(null)
  const [helpBusy, setHelpBusy] = useState('')
  const [helpErr, setHelpErr] = useState('')
  const [tool, setTool] = useState('drop')
  const [teamSel, setTeamSel] = useState(ourTeam)
  const [customTeam, setCustomTeam] = useState('')
  const [selected, setSelected] = useState(null)

  const displayName = profile?.ign || profile?.full_name || ''
  const map = MAPS.find((m) => m.key === mapKey) || MAPS[0]
  const isIndividual = plan === 'individual'
  const activeTeam = isIndividual ? ourTeam : ((teamSel === OTHER_TEAM ? customTeam : teamSel).trim() || ourTeam)
  // Individual rotation plan is saved in the same table under "<map>__individual",
  // so the existing tournament rotation plan data stays exactly as it is.
  const scopeKey = plan === 'individual' ? `${mapKey}__individual` : mapKey
  const planLabel = isIndividual ? 'Individual Rotation Plan' : 'Tournament Rotation Plan'

  const { marks, setMarks, loading, err, setErr, online, insertMark, deleteMark, undo, clearAll } = useCoachMarks({
    lineupId, profile, displayName, scopeKey, activeTeam, canEdit, mapName: map.name, planLabel,
  })
  const { zoom, panMode, setPanMode, scrollRef, mapRef, zoomBy, resetZoom, onPanDown, onPanMove, onPanUp } = useMapZoom()
  const { draft, cancelDraft, handlePointerDown, handlePointerMove, handlePointerUp, startMove } = useMapDraw({
    mapRef, canEdit, panMode, tool, insertMark, setMarks, setErr, setSelected,
  })

  const mapMarks = useMemo(
    () => marks.filter((m) => m.map === scopeKey).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at))),
    [marks, scopeKey]
  )

  const teams = useMemo(() => {
    const list = [ourTeam, ...activeLineups.map((l) => l.name)]
    marks.forEach((m) => { if (m.team) list.push(m.team) })
    if (teamSel !== OTHER_TEAM) list.push(teamSel)
    return [...new Set(list.filter(Boolean))]
  }, [activeLineups, marks, ourTeam, teamSel])

  const rotationByTeam = useMemo(() => {
    const groups = {}
    mapMarks.filter((m) => m.type === 'rotation').forEach((m) => {
      const t = m.team || ourTeam
      ;(groups[t] ||= []).push(m)
    })
    return groups
  }, [mapMarks, ourTeam])

  const dropByTeam = useMemo(() => {
    const order = {}
    mapMarks.filter((m) => m.type === 'drop').forEach((m) => {
      const t = m.team || ourTeam
      ;(order[t] ||= []).push(m.id)
    })
    return order
  }, [mapMarks, ourTeam])

  const setTeam = (v) => { setTeamSel(v); if (v !== OTHER_TEAM) setCustomTeam('') }

  const switchPlan = (next) => {
    if (next === plan) return
    setPlan(next)
    setSelected(null)
    cancelDraft()
    setHelp(null)
    setHelpErr('')
    setTeamSel(ourTeam)
    setCustomTeam('')
  }

  const switchMap = (next) => {
    setMapKey(next)
    setSelected(null)
    cancelDraft()
    setHelp(null)
    setHelpErr('')
  }

  const askCoach = async (action) => {
    if (helpBusy) return
    setHelpErr('')
    setHelpBusy(action)
    try {
      const r1 = (v) => Math.round(v * 10) / 10
      const drops = mapMarks.filter((m) => m.type === 'drop').map((m) => ({
        team: m.team || ourTeam, x: r1(m.x), y: r1(m.y),
      }))
      const rotations = Object.entries(rotationByTeam).map(([team, pts]) => ({
        team, points: pts.map((p) => ({ x: r1(p.x), y: r1(p.y) })),
      }))
      const zones = mapMarks.filter((m) => m.type === 'zone').map((m) => ({
        x: r1(m.x), y: r1(m.y), radius: r1(markRadius(m)),
      }))
      const flightMark = mapMarks.filter((m) => m.type === 'flight').slice(-1)[0]
      const flight = Array.isArray(flightMark?.points) ? flightMark.points.map((p) => ({ x: r1(p.x), y: r1(p.y) })) : []
      const notes = mapMarks.filter((m) => m.type === 'pencil').map((m) => ({
        points: (m.points || []).map((p) => ({ x: r1(p.x), y: r1(p.y) })),
      }))
      const result = await getMapHelp({
        action, plan, map: map.name, ourTeam, drops, rotations, zones, flight, notes,
      })
      setHelp({ action, ...result })
    } catch (e) {
      setHelpErr(e?.message || 'Could not analyze this plan.')
    } finally {
      setHelpBusy('')
    }
  }

  const selectedMark = selected ? marks.find((m) => m.id === selected.id) : null

  const hint = !canEdit
    ? 'Log in as a team member to add markers'
    : tool === 'drop'
      ? 'Click on the map to place a drop marker. Add more drops for a split drop'
      : tool === 'zone'
        ? 'Click the center, drag out to set the circle size'
        : tool === 'flight'
          ? 'Drag from the flight start to the flight end'
          : tool === 'pencil'
            ? 'Press and drag to draw on the map'
            : 'Click on the map to place a marker'

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_260px]">
      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-ink-700 bg-ink-850 p-1">
          {[
            { key: 'tournament', label: 'Tournament Rotation Plan' },
            { key: 'individual', label: 'Individual Rotation Plan' },
          ].map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => switchPlan(p.key)}
              className={`flex-1 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                plan === p.key ? 'bg-accent text-white' : 'text-slate-300 hover:bg-ink-700'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <p className="text-[11px] leading-relaxed text-slate-500">
          {isIndividual
            ? 'Individual Rotation Plan: only your team. Rotation line and split drops stay, and drop markers show as dots only.'
            : 'Tournament Rotation Plan: all teams on one canvas, with team names and drop numbers.'}
        </p>

        <div className="flex flex-wrap items-center gap-2">
          {MAPS.map((m) => (
            <button
              key={m.key}
              onClick={() => switchMap(m.key)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                mapKey === m.key ? 'border-accent bg-accent/20 text-white' : 'border-ink-600 text-slate-300 hover:bg-ink-700'
              }`}
            >
              {m.name}
            </button>
          ))}
          <div className="ml-auto flex items-center gap-1">
            <button
              type="button"
              className={`flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition ${
                panMode ? 'border-accent bg-accent/20 text-white' : 'border-ink-600 text-slate-300 hover:bg-ink-700'
              }`}
              onClick={() => { setPanMode((v) => !v); cancelDraft() }}
              title="Drag the map to move it"
            >
              <Move size={13} /> Move map
            </button>
            <button type="button" className="rounded-lg border border-ink-600 p-1.5 text-slate-300 hover:bg-ink-700" onClick={() => zoomBy(-0.5)} title="Zoom out"><ZoomOut size={13} /></button>
            <span className="w-9 text-center text-[11px] font-semibold text-slate-300">{Math.round(zoom * 100)}%</span>
            <button type="button" className="rounded-lg border border-ink-600 p-1.5 text-slate-300 hover:bg-ink-700" onClick={() => zoomBy(0.5)} title="Zoom in"><ZoomIn size={13} /></button>
            {zoom > 1 && (
              <button type="button" className="rounded-lg border border-ink-600 p-1.5 text-slate-300 hover:bg-ink-700" onClick={resetZoom} title="Reset zoom"><RotateCcw size={13} /></button>
            )}
          </div>
          <span className="flex items-center gap-1.5 text-[11px] text-slate-500">
            {online.length > 0 && (
              <span className="flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> {online.length} online
              </span>
            )}
            {hint}
          </span>
        </div>

        <div
          ref={scrollRef}
          className={`relative overflow-auto rounded-xl border border-ink-600 bg-ink-850 ${zoom > 1 ? 'max-h-[70vh]' : ''}`}
          style={{ touchAction: panMode ? 'none' : undefined, cursor: panMode ? 'grab' : undefined }}
          onPointerDown={onPanDown}
          onPointerMove={onPanMove}
          onPointerUp={onPanUp}
          onPointerCancel={onPanUp}
        >
          <div
            ref={mapRef}
            className={`relative select-none ${panMode ? '' : canEdit ? 'cursor-crosshair' : ''}`}
            style={{ width: `${zoom * 100}%`, touchAction: panMode ? undefined : canEdit ? 'none' : undefined }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={cancelDraft}
          >
            <img src={map.img} alt={map.name} className="pointer-events-none block h-auto w-full" draggable={false} />
                      <MapShapes
              mapMarks={mapMarks}
              rotationByTeam={rotationByTeam}
              dropByTeam={dropByTeam}
              ourTeam={ourTeam}
              canEdit={canEdit}
              selected={selected}
              startMove={startMove}
              draft={draft}
              activeTeam={activeTeam}
              isIndividual={isIndividual}
            />
          </div>
        </div>

        {err && (
          <div className="flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
            <AlertTriangle size={14} className="mt-0.5 shrink-0" /> {err}
          </div>
        )}
      </div>

      <MapPanel
        isIndividual={isIndividual}
        ourTeam={ourTeam}
        teamSel={teamSel}
        teams={teams}
        setTeam={setTeam}
        customTeam={customTeam}
        setCustomTeam={setCustomTeam}
        tool={tool}
        setTool={setTool}
        activeTeam={activeTeam}
        canEdit={canEdit}
        undo={() => undo(mapMarks)}
        clearAll={() => clearAll(mapMarks)}
        selectedMark={selectedMark}
        map={map}
        deleteMark={deleteMark}
        setSelected={setSelected}
        help={help}
        helpBusy={helpBusy}
        helpErr={helpErr}
        askCoach={askCoach}
        loading={loading}
        mapMarks={mapMarks}
        cancelDraft={cancelDraft}
        online={online}
      />
    </div>
  )
}

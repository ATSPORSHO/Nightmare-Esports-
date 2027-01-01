import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import {
  Sparkles, Map as MapIcon, Video, Undo2, Trash2, Target, Upload, ChevronLeft, ChevronRight,
  Users, Loader2, AlertTriangle, Lightbulb, RefreshCw, X, CheckCircle2, BookOpen, Search,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { useSettings } from '../context/SettingsContext'
import { useLineup } from '../context/LineupContext'
import { Spinner } from '../components/ui'
import { analyzeClip } from '../lib/videoAnalysis'
import erangel from '../assets/maps/erangel.jpg'
import miramar from '../assets/maps/miramar.jpg'
import rondo from '../assets/maps/rondo.jpg'

const TABS = [
  { key: 'map', label: 'Map Canvas', icon: MapIcon },
  { key: 'video', label: 'Video Analysis', icon: Video },
  { key: 'knowledge', label: 'Knowledge', icon: BookOpen },
]

const MAPS = [
  { key: 'erangel', name: 'Erangel', img: erangel },
  { key: 'miramar', name: 'Miramar', img: miramar },
  { key: 'rondo', name: 'Rondo', img: rondo },
]

const MAP_TOOLS = [
  { key: 'drop', label: 'Drop location', code: 'D' },
  { key: 'rotation', label: 'Rotation', code: 'R' },
  { key: 'zone', label: 'Zone circle', code: 'Z' },
  { key: 'pencil', label: 'Pencil', code: 'P' },
  { key: 'flight', label: 'Flight path', code: 'F' },
]

const DRAG_TOOLS = ['drop', 'zone', 'pencil', 'flight']
const DEFAULT_RADIUS = { drop: 6, zone: 10 }
const MAX_RADIUS = { drop: 40, zone: 60 }

const TEAM_COLORS = ['#e11d2e', '#f5a524', '#2d66dc', '#12b98c', '#a855f7', '#ec4899', '#06b6d4', '#84cc16']

const OTHER_TEAM = '__other__'

const clamp = (v) => Math.min(100, Math.max(0, v))

/* ------------------------------------------------------------------ */
/* page                                                                */
/* ------------------------------------------------------------------ */
export default function Coaching() {
  const { slug } = useParams()
  const { role, isMember, profile } = useAuth()
  const { settings } = useSettings()
  const { activeLineups } = useLineup()
  const lineup = activeLineups.find((l) => l.slug === slug) || null
  const [tab, setTab] = useState('map')

  if (slug && !lineup) {
    return activeLineups.length ? <Navigate to="/" replace /> : <div className="flex justify-center py-24"><Spinner /></div>
  }
  if (role === 'player' && lineup && profile?.lineup_id && profile.lineup_id !== lineup.id) {
    const own = activeLineups.find((l) => l.id === profile.lineup_id)
    return <Navigate to={own ? `/lineup/${own.slug}/coaching` : '/'} replace />
  }
  if (role === 'guest' && !settings.guest_enabled) {
    return (
      <div className="mx-auto mt-16 max-w-md text-center">
        <h1 className="mb-2 font-display text-3xl font-bold text-white">Members only</h1>
        <p className="mb-4 text-slate-400">Guest access is switched off. Please log in with the account your admin created.</p>
        <Link to="/login" className="btn-primary">Go to login</Link>
      </div>
    )
  }

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link to={lineup ? `/lineup/${lineup.slug}` : '/'} className="text-xs font-semibold text-red-400 hover:text-red-300">
            ← Back to {lineup ? `${lineup.name} dashboard` : 'dashboard'}
          </Link>
          <h1 className="flex items-center gap-2 font-display text-3xl font-bold text-white">
            <Sparkles size={26} className="text-accent" /> AI Coaching Assistance
          </h1>
          <p className="text-sm text-slate-400">
            Plan drops and rotations together on one shared map, then let the coach review your gameplay clip.
          </p>
        </div>
      </div>

      <div className="mb-4 flex gap-1 overflow-x-auto border-b border-ink-700">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-semibold transition ${
              tab === t.key ? 'border-accent text-white' : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <t.icon size={16} className={tab === t.key ? 'text-accent' : ''} /> {t.label}
          </button>
        ))}
      </div>

      {tab === 'map' && <MapCanvas lineup={lineup} canEdit={isMember} profile={profile} />}
      {tab === 'video' && <VideoAnalysis canAnalyze={isMember} />}
      {tab === 'knowledge' && <Knowledge />}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Map Canvas (shared, real-time)                                      */
/* ------------------------------------------------------------------ */
function teamColor(team, ourTeam) {
  if (!team || team === ourTeam) return TEAM_COLORS[0]
  let h = 0
  for (const c of team) h = (h * 31 + c.charCodeAt(0)) % 9973
  return TEAM_COLORS[(h % (TEAM_COLORS.length - 1)) + 1]
}

const pointsStr = (pts) => (Array.isArray(pts) ? pts.map((p) => `${p.x},${p.y}`).join(' ') : '')

// arrow head polygon at the end point of a flight path
function arrowPoints(from, to, size = 3.2) {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const len = Math.hypot(dx, dy) || 1
  const ux = dx / len
  const uy = dy / len
  const bx = to.x - ux * size
  const by = to.y - uy * size
  const px = -uy
  const py = ux
  const w = size * 0.5
  return `${to.x},${to.y} ${bx + px * w},${by + py * w} ${bx - px * w},${by - py * w}`
}

const dragRadius = (tool, d) => {
  const dist = Math.hypot(d.cur.x - d.start.x, d.cur.y - d.start.y)
  const def = DEFAULT_RADIUS[tool] || 10
  return dist < 2.5 ? def : Math.min(MAX_RADIUS[tool] || 60, dist)
}

const markRadius = (m) => m.radius || DEFAULT_RADIUS[m.type] || 10

// move a marker (and its points, for lines) by a percent offset
const shiftMark = (m, dx, dy) => {
  const next = { ...m, x: clamp(m.x + dx), y: clamp(m.y + dy) }
  if (Array.isArray(m.points)) next.points = m.points.map((p) => ({ x: clamp(p.x + dx), y: clamp(p.y + dy) }))
  return next
}

function MapCanvas({ lineup, canEdit, profile }) {
  const lineupId = lineup?.id ?? null
  const { activeLineups } = useLineup()
  const { settings } = useSettings()
  const ourTeam = lineup?.name || settings.team_name || 'Nightmare'

  const [marks, setMarks] = useState([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState('')
  const [mapKey, setMapKey] = useState('erangel')
  const [tool, setTool] = useState('drop')
  const [teamSel, setTeamSel] = useState(ourTeam)
  const [customTeam, setCustomTeam] = useState('')
  const [selected, setSelected] = useState(null)
  const [online, setOnline] = useState([])
  const [draft, setDraft] = useState(null)
  const draftRef = useRef(null)
  const mapRef = useRef(null)
  const moveRef = useRef(null)

  const displayName = profile?.ign || profile?.full_name || ''
  const map = MAPS.find((m) => m.key === mapKey) || MAPS[0]

  // initial load
  useEffect(() => {
    let alive = true
    setLoading(true)
    const base = supabase.from('coach_marks').select('*').order('created_at', { ascending: true })
    const q = lineupId ? base.eq('lineup_id', lineupId) : base.is('lineup_id', null)
    q.then(({ data, error }) => {
      if (!alive) return
      if (error) {
        setErr(/does not exist|schema cache/i.test(error.message || '')
          ? 'The shared canvas is not set up yet. Ask the admin to run supabase/coaching-canvas.sql.'
          : error.message)
        setMarks([])
      } else {
        setMarks(data || [])
      }
      setLoading(false)
    })
    return () => { alive = false }
  }, [lineupId])

  // realtime: everyone on the same canvas + who is online
  useEffect(() => {
    if (!lineupId) return undefined
    const ch = supabase.channel(`coach-map-${lineupId}`, { config: { presence: { key: profile?.id || `guest-${Math.random().toString(36).slice(2, 8)}` } } })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'coach_marks', filter: `lineup_id=eq.${lineupId}` }, (payload) => {
        if (payload.eventType === 'INSERT') {
          setMarks((prev) => (prev.some((m) => m.id === payload.new.id) ? prev : [...prev, payload.new]))
        } else if (payload.eventType === 'UPDATE') {
          setMarks((prev) => prev.map((m) => (m.id === payload.new.id ? payload.new : m)))
        } else if (payload.eventType === 'DELETE') {
          setMarks((prev) => prev.filter((m) => m.id !== payload.old.id))
          setSelected((s) => (s?.id === payload.old.id ? null : s))
        }
      })
      .on('presence', { event: 'sync' }, () => {
        const state = ch.presenceState()
        const names = Object.values(state).flat().map((p) => p.name).filter(Boolean)
        setOnline([...new Set(names)])
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED' && displayName) {
          try { await ch.track({ name: displayName }) } catch { /* ignore */ }
        }
      })
    return () => { supabase.removeChannel(ch) }
  }, [lineupId, profile?.id, displayName])

  const mapMarks = useMemo(
    () => marks.filter((m) => m.map === mapKey).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at))),
    [marks, mapKey]
  )

  const teams = useMemo(() => {
    const list = [ourTeam, ...activeLineups.map((l) => l.name)]
    marks.forEach((m) => { if (m.team) list.push(m.team) })
    if (teamSel !== OTHER_TEAM) list.push(teamSel)
    return [...new Set(list.filter(Boolean))]
  }, [activeLineups, marks, ourTeam, teamSel])

  const activeTeam = (teamSel === OTHER_TEAM ? customTeam : teamSel).trim() || ourTeam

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

  const posFromEvent = (e, el) => {
    const r = el.getBoundingClientRect()
    return {
      x: clamp(((e.clientX - r.left) / r.width) * 100),
      y: clamp(((e.clientY - r.top) / r.height) * 100),
    }
  }

  const insertMark = async (row) => {
    setErr('')
    const { data, error } = await supabase.from('coach_marks').insert({
      lineup_id: lineupId, map: mapKey, team: activeTeam, author: displayName || null, ...row,
    }).select().single()
    if (error) { setErr(error.message); return }
    if (data) setMarks((prev) => (prev.some((m) => m.id === data.id) ? prev : [...prev, data]))
  }

  const handlePointerDown = async (e) => {
    if (!canEdit || e.button !== 0) return
    const el = e.currentTarget
    const p = posFromEvent(e, el)
    setSelected(null)
    if (!DRAG_TOOLS.includes(tool)) {
      await insertMark({ type: tool, x: p.x, y: p.y })
      return
    }
    try { el.setPointerCapture(e.pointerId) } catch { /* ignore */ }
    const d = { tool, start: p, points: [p], cur: p }
    draftRef.current = d
    setDraft(d)
  }

  const handlePointerMove = (e) => {
    const d = draftRef.current
    if (!d) return
    const p = posFromEvent(e, e.currentTarget)
    if (d.tool === 'pencil') {
      const last = d.points[d.points.length - 1]
      if (Math.hypot(p.x - last.x, p.y - last.y) < 0.6) return
      const next = { ...d, points: [...d.points, p], cur: p }
      draftRef.current = next
      setDraft(next)
    } else {
      const next = { ...d, cur: p }
      draftRef.current = next
      setDraft(next)
    }
  }

  const handlePointerUp = async (e) => {
    const d = draftRef.current
    if (!d) return
    draftRef.current = null
    setDraft(null)
    const p = posFromEvent(e, e.currentTarget)
    if (d.tool === 'zone' || d.tool === 'drop') {
      await insertMark({ type: d.tool, x: d.start.x, y: d.start.y, radius: dragRadius(d.tool, { ...d, cur: p }) })
    } else if (d.tool === 'flight') {
      if (Math.hypot(p.x - d.start.x, p.y - d.start.y) < 2) return
      await insertMark({ type: 'flight', x: d.start.x, y: d.start.y, points: [d.start, p] })
    } else if (d.tool === 'pencil') {
      const pts = [...d.points]
      const last = pts[pts.length - 1]
      if (Math.hypot(p.x - last.x, p.y - last.y) >= 0.6) pts.push(p)
      if (pts.length < 2) return
      await insertMark({ type: 'pencil', x: pts[0].x, y: pts[0].y, points: pts })
    }
  }

  const cancelDraft = () => { draftRef.current = null; setDraft(null) }

  // drag an existing marker to move it
  const startMove = (m) => (e) => {
    e.stopPropagation()
    if (!canEdit || e.button !== 0) return
    const el = mapRef.current
    if (!el) return
    setSelected(m)
    moveRef.current = { mark: m, orig: m, startPtr: posFromEvent(e, el), dx: 0, dy: 0, moved: false }
    const onMove = (ev) => {
      const mv = moveRef.current
      if (!mv) return
      const p = posFromEvent(ev, el)
      const dx = p.x - mv.startPtr.x
      const dy = p.y - mv.startPtr.y
      if (!mv.moved && Math.hypot(dx, dy) < 0.5) return
      mv.moved = true
      mv.dx = dx
      mv.dy = dy
      setMarks((prev) => prev.map((x) => (x.id === mv.mark.id ? shiftMark(mv.orig, dx, dy) : x)))
    }
    const onEnd = () => {
      const mv = moveRef.current
      if (!mv) return
      moveRef.current = null
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onEnd)
      window.removeEventListener('pointercancel', onEnd)
      if (!mv.moved) return
      const updated = shiftMark(mv.orig, mv.dx, mv.dy)
      const patch = { x: updated.x, y: updated.y }
      if (Array.isArray(updated.points)) patch.points = updated.points
      supabase.from('coach_marks').update(patch).eq('id', mv.mark.id).then(({ error }) => {
        if (error) {
          setMarks((prev) => prev.map((x) => (x.id === mv.mark.id ? mv.orig : x)))
          setErr(error.message)
        }
      })
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onEnd)
    window.addEventListener('pointercancel', onEnd)
  }

  const deleteMark = async (id) => {
    if (!canEdit) return
    setErr('')
    const { error } = await supabase.from('coach_marks').delete().eq('id', id)
    if (error) { setErr(error.message); return }
    setMarks((prev) => prev.filter((m) => m.id !== id))
    setSelected((s) => (s?.id === id ? null : s))
  }

  const undo = async () => {
    if (!canEdit || !mapMarks.length) return
    const mine = [...mapMarks].reverse().find((m) => m.created_by && m.created_by === profile?.id)
    const target = mine || mapMarks[mapMarks.length - 1]
    await deleteMark(target.id)
  }

  const clearAll = async () => {
    if (!canEdit || !mapMarks.length) return
    if (!window.confirm(`Remove all ${mapMarks.length} markers from ${map.name} for the whole team?`)) return
    setErr('')
    const base = supabase.from('coach_marks').delete().eq('map', mapKey)
    const q = lineupId ? base.eq('lineup_id', lineupId) : base.is('lineup_id', null)
    const { error } = await q
    if (error) { setErr(error.message); return }
    setMarks((prev) => prev.filter((m) => m.map !== mapKey))
    setSelected(null)
  }

  const setTeam = (v) => { setTeamSel(v); if (v !== OTHER_TEAM) setCustomTeam('') }

  const selectedMark = selected ? marks.find((m) => m.id === selected.id) : null

  const hint = !canEdit
    ? 'Log in as a team member to add markers'
    : tool === 'drop'
      ? 'Drop: click for a circle, drag to set the size. Add more drops for a split drop'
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
        <div className="flex flex-wrap items-center gap-2">
          {MAPS.map((m) => (
            <button
              key={m.key}
              onClick={() => { setMapKey(m.key); setSelected(null); cancelDraft() }}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                mapKey === m.key ? 'border-accent bg-accent/20 text-white' : 'border-ink-600 text-slate-300 hover:bg-ink-700'
              }`}
            >
              {m.name}
            </button>
          ))}
          <span className="ml-auto flex items-center gap-1.5 text-[11px] text-slate-500">
            {online.length > 0 && (
              <span className="flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> {online.length} online
              </span>
            )}
            {hint}
          </span>
        </div>

        <div
          ref={mapRef}
          className={`relative select-none overflow-hidden rounded-xl border border-ink-600 bg-ink-850 ${canEdit ? 'cursor-crosshair' : ''}`}
          style={{ touchAction: canEdit ? 'none' : undefined }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={cancelDraft}
        >
          <img src={map.img} alt={map.name} className="pointer-events-none block h-auto w-full" draggable={false} />
          <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
            {/* rotation lines */}
            {Object.entries(rotationByTeam).map(([team, pts]) => (
              pts.length > 1 && (
                <polyline
                  key={team}
                  points={pts.map((m) => `${m.x},${m.y}`).join(' ')}
                  fill="none"
                  stroke={teamColor(team, ourTeam)}
                  strokeWidth="3"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                  opacity="0.9"
                  style={{ pointerEvents: 'none' }}
                />
              )
            ))}

            {/* drop zones (circles, split drops allowed) */}
            {mapMarks.filter((m) => m.type === 'drop').map((m) => {
              const color = teamColor(m.team, ourTeam)
              const sel = selected?.id === m.id
              return (
                <circle
                  key={m.id}
                  cx={m.x}
                  cy={m.y}
                  r={markRadius(m)}
                  fill={color}
                  fillOpacity={sel ? 0.3 : 0.2}
                  stroke={sel ? '#ffffff' : color}
                  strokeWidth={sel ? 3 : 2}
                  vectorEffect="non-scaling-stroke"
                  style={{ pointerEvents: 'auto', cursor: canEdit ? 'move' : 'pointer' }}
                  onPointerDown={startMove(m)}
                />
              )
            })}

            {/* zone circles */}
            {mapMarks.filter((m) => m.type === 'zone').map((m) => {
              const color = teamColor(m.team, ourTeam)
              const sel = selected?.id === m.id
              return (
                <circle
                  key={m.id}
                  cx={m.x}
                  cy={m.y}
                  r={markRadius(m)}
                  fill={color}
                  fillOpacity={sel ? 0.28 : 0.16}
                  stroke={sel ? '#ffffff' : color}
                  strokeWidth={sel ? 3 : 2}
                  strokeDasharray="3 2"
                  vectorEffect="non-scaling-stroke"
                  style={{ pointerEvents: 'auto', cursor: canEdit ? 'move' : 'pointer' }}
                  onPointerDown={startMove(m)}
                />
              )
            })}

            {/* flight paths */}
            {mapMarks.filter((m) => m.type === 'flight').map((m) => {
              const pts = Array.isArray(m.points) ? m.points : []
              if (pts.length < 2) return null
              const color = teamColor(m.team, ourTeam)
              const sel = selected?.id === m.id
              return (
                <g key={m.id} style={{ pointerEvents: 'auto', cursor: canEdit ? 'move' : 'pointer' }} onPointerDown={startMove(m)}>
                  <polyline
                    points={pointsStr(pts)}
                    fill="none"
                    stroke={sel ? '#ffffff' : color}
                    strokeWidth={sel ? 3.5 : 2.5}
                    strokeDasharray="5 3"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                  />
                  <polygon points={arrowPoints(pts[0], pts[pts.length - 1])} fill={sel ? '#ffffff' : color} />
                </g>
              )
            })}

            {/* pencil drawings */}
            {mapMarks.filter((m) => m.type === 'pencil').map((m) => {
              const pts = Array.isArray(m.points) ? m.points : []
              if (pts.length < 2) return null
              const color = teamColor(m.team, ourTeam)
              const sel = selected?.id === m.id
              return (
                <polyline
                  key={m.id}
                  points={pointsStr(pts)}
                  fill="none"
                  stroke={sel ? '#ffffff' : color}
                  strokeWidth={sel ? 4 : 3}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                  opacity="0.95"
                  style={{ pointerEvents: 'auto', cursor: canEdit ? 'move' : 'pointer' }}
                  onPointerDown={startMove(m)}
                />
              )
            })}

            {/* live preview while dragging */}
            {(draft?.tool === 'zone' || draft?.tool === 'drop') && (
              <circle
                cx={draft.start.x}
                cy={draft.start.y}
                r={dragRadius(draft.tool, draft)}
                fill={teamColor(activeTeam, ourTeam)}
                fillOpacity="0.18"
                stroke={teamColor(activeTeam, ourTeam)}
                strokeWidth="2"
                strokeDasharray={draft.tool === 'zone' ? '3 2' : undefined}
                vectorEffect="non-scaling-stroke"
                style={{ pointerEvents: 'none' }}
              />
            )}
            {draft?.tool === 'flight' && (
              <g style={{ pointerEvents: 'none' }}>
                <polyline
                  points={`${draft.start.x},${draft.start.y} ${draft.cur.x},${draft.cur.y}`}
                  fill="none"
                  stroke={teamColor(activeTeam, ourTeam)}
                  strokeWidth="2.5"
                  strokeDasharray="5 3"
                  vectorEffect="non-scaling-stroke"
                  opacity="0.8"
                />
                <polygon points={arrowPoints(draft.start, draft.cur)} fill={teamColor(activeTeam, ourTeam)} opacity="0.8" />
              </g>
            )}
            {draft?.tool === 'pencil' && draft.points.length > 1 && (
              <polyline
                points={pointsStr(draft.points)}
                fill="none"
                stroke={teamColor(activeTeam, ourTeam)}
                strokeWidth="3"
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
                opacity="0.8"
                style={{ pointerEvents: 'none' }}
              />
            )}
          </svg>

          {/* drop labels (D1, D2 … for split drops) + rotation markers */}
          {mapMarks.filter((m) => m.type === 'drop' || m.type === 'rotation').map((m) => {
            const color = teamColor(m.team, ourTeam)
            const t = MAP_TOOLS.find((x) => x.key === m.type) || MAP_TOOLS[0]
            const n = m.type === 'rotation'
              ? (rotationByTeam[m.team || ourTeam] || []).findIndex((r) => r.id === m.id) + 1
              : (dropByTeam[m.team || ourTeam] || []).indexOf(m.id) + 1
            const label = m.type === 'drop' ? `D${n || 1}` : (n || t.code)
            return (
              <button
                key={m.id}
                type="button"
                onPointerDown={startMove(m)}
                title={`${t.label}${m.team ? ` · ${m.team}` : ''}${m.author ? ` (by ${m.author})` : ''}`}
                className={`absolute flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 text-[9px] font-bold shadow-lg transition ${
                  selected?.id === m.id ? 'z-10 scale-125 border-white' : 'border-white/80'
                } ${canEdit ? 'cursor-move' : ''}`}
                style={{ left: `${m.x}%`, top: `${m.y}%`, background: color, color: '#fff' }}
              >
                {label}
              </button>
            )
          })}
          {mapMarks.filter((m) => m.type === 'drop' && m.team).map((m) => (
            <span
              key={`t-${m.id}`}
              className="pointer-events-none absolute -translate-x-1/2 translate-y-2.5 whitespace-nowrap rounded bg-black/75 px-1.5 py-0.5 text-[9px] font-semibold text-white"
              style={{ left: `${m.x}%`, top: `${m.y}%` }}
            >
              {m.team}
            </span>
          ))}
        </div>

        {err && (
          <div className="flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
            <AlertTriangle size={14} className="mt-0.5 shrink-0" /> {err}
          </div>
        )}
      </div>

      <div className="space-y-3">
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
            Drop: click for a circle, drag to set the size. Add more drops for a split drop. Zone: drag to set the circle. Pencil: drag to draw. Flight path: drag from start to end. Drag any marker to move it.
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
              {(selectedMark.type === 'zone' || selectedMark.type === 'drop') && (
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
          <div className="mb-1 text-xs font-semibold text-white">Saved markers · {map.name}</div>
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
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Video Analysis (AI review)                                          */
/* ------------------------------------------------------------------ */
const fmtClock = (t) => {
  const s = Math.max(0, Math.floor(Number(t) || 0))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

const SEVERITY = {
  high: { label: 'Big mistake', cls: 'border-red-500/40 bg-red-500/15 text-red-200' },
  medium: { label: 'Medium', cls: 'border-amber-500/40 bg-amber-500/15 text-amber-200' },
  low: { label: 'Small', cls: 'border-slate-500/40 bg-slate-500/15 text-slate-300' },
}

function VideoAnalysis({ canAnalyze }) {
  const [url, setUrl] = useState('')
  const [fileName, setFileName] = useState('')
  const [status, setStatus] = useState('idle') // idle | frames | ai | done | error
  const [progress, setProgress] = useState({ done: 0, total: 0 })
  const [report, setReport] = useState(null)
  const [err, setErr] = useState('')
  const videoRef = useRef(null)

  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])

  const run = async (objectUrl) => {
    setStatus('frames'); setErr(''); setReport(null); setProgress({ done: 0, total: 0 })
    try {
      const res = await analyzeClip(objectUrl, {
        onFrame: (done, total) => {
          setProgress({ done, total })
          if (done >= total) setStatus('ai')
        },
      })
      setReport(res)
      setStatus('done')
    } catch (e) {
      setErr(e?.message || 'The analysis failed.')
      setStatus('error')
    }
  }

  const pick = (e) => {
    const f = e.target.files?.[0]
    if (!f) return
    if (url) URL.revokeObjectURL(url)
    const u = URL.createObjectURL(f)
    setUrl(u)
    setFileName(f.name)
    e.target.value = ''
    if (canAnalyze) run(u)
  }

  const step = (delta) => {
    const v = videoRef.current
    if (!v) return
    v.pause()
    const max = Number.isFinite(v.duration) ? v.duration : v.currentTime + delta
    v.currentTime = Math.min(max, Math.max(0, v.currentTime + delta))
  }

  const jump = (t) => {
    const v = videoRef.current
    if (!v) return
    v.pause()
    v.currentTime = Math.min(Number.isFinite(v.duration) ? v.duration : t, Math.max(0, t))
  }

  const busy = status === 'frames' || status === 'ai'

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <label className={`btn-primary cursor-pointer ${busy ? 'pointer-events-none opacity-60' : ''}`}>
          <Upload size={15} /> {url ? 'Change clip' : 'Upload clip'}
          <input type="file" accept="video/*" className="hidden" onChange={pick} />
        </label>
        {url && <span className="min-w-0 max-w-[220px] truncate text-xs text-slate-400">{fileName}</span>}
        {url && canAnalyze && !busy && (
          <button className="btn-ghost btn-sm" onClick={() => run(url)}><RefreshCw size={13} /> Analyze again</button>
        )}
        <span className="ml-auto text-[11px] text-slate-500">The clip stays on your device. Only a few frames go to the AI.</span>
      </div>

      {!canAnalyze && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-100">
          <AlertTriangle size={14} className="mt-0.5 shrink-0" />
          Log in as a team member to run the AI review. Guests can watch the clip only.
        </div>
      )}

      {!url ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-ink-600 bg-ink-850/60 px-4 py-14 text-center">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-accent/20 text-accent"><Video size={26} /></div>
          <div className="font-display text-lg font-bold text-white">Upload a gameplay clip</div>
          <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-400">
            The AI coach watches frames from your match, finds the mistakes, and tells you what to do at that moment.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1.15fr_1fr]">
          <div className="min-w-0 space-y-2">
            <div className="overflow-hidden rounded-xl border border-ink-600 bg-black">
              <video ref={videoRef} src={url} controls playsInline className="block max-h-[380px] w-full" />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button className="btn-ghost btn-sm" onClick={() => step(-1)}><ChevronLeft size={13} /> 1s</button>
              <button className="btn-ghost btn-sm" onClick={() => step(-1 / 30)}><ChevronLeft size={13} /> Frame</button>
              <button className="btn-ghost btn-sm" onClick={() => step(1 / 30)}>Frame <ChevronRight size={13} /></button>
              <button className="btn-ghost btn-sm" onClick={() => step(1)}>1s <ChevronRight size={13} /></button>
            </div>
            {busy && (
              <div className="flex items-center gap-2 rounded-lg border border-ink-700 bg-ink-850 px-3 py-2.5 text-xs text-slate-300">
                <Loader2 size={14} className="animate-spin text-accent" />
                {status === 'frames'
                  ? `Reading the clip (${progress.done}/${progress.total || '…'} frames)…`
                  : 'The AI coach is watching your clip…'}
              </div>
            )}
            {status === 'error' && (
              <div className="flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                <AlertTriangle size={14} className="mt-0.5 shrink-0" /> {err}
              </div>
            )}
          </div>

          <div className="min-w-0 space-y-3">
            {report && (
              <>
                <div className="card !p-4">
                  <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-white">
                    <Sparkles size={14} className="text-accent" /> Coach summary
                  </div>
                  <p className="text-xs leading-relaxed text-slate-300">{report.summary}</p>
                </div>

                {report.moments.length ? (
                  <div className="space-y-2">
                    {report.moments.map((m, i) => {
                      const sev = SEVERITY[m.severity] || SEVERITY.medium
                      return (
                        <div key={i} className="rounded-xl border border-ink-700 bg-ink-850/60 p-3">
                          <div className="mb-1.5 flex flex-wrap items-center gap-2">
                            <button
                              className="rounded bg-accent/20 px-2 py-0.5 text-[11px] font-semibold text-red-200 hover:bg-accent/30"
                              onClick={() => jump(m.time_seconds)}
                              title="Jump to this moment"
                            >
                              {fmtClock(m.time_seconds)}
                            </button>
                            <span className="flex-1 text-sm font-semibold text-white">{m.title}</span>
                            <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${sev.cls}`}>{sev.label}</span>
                          </div>
                          <div className="space-y-1.5 text-xs leading-relaxed">
                            <div className="flex gap-1.5 text-slate-300">
                              <AlertTriangle size={13} className="mt-0.5 shrink-0 text-red-300" />
                              <span><span className="font-semibold text-red-200">Mistake:</span> {m.mistake}</span>
                            </div>
                            <div className="flex gap-1.5 text-slate-300">
                              <Lightbulb size={13} className="mt-0.5 shrink-0 text-emerald-300" />
                              <span><span className="font-semibold text-emerald-200">Do this:</span> {m.should_do}</span>
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-3 text-xs text-emerald-200">
                    <CheckCircle2 size={15} /> No clear mistake in these frames. Try a clip with more fights or rotations.
                  </div>
                )}
              </>
            )}

            {!report && !busy && status !== 'error' && (
              <div className="card !p-4 text-center text-xs leading-relaxed text-slate-400">
                <Target size={22} className="mx-auto mb-2 text-accent" />
                The AI report will appear here. It lists each mistake with its time and what to do instead.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Knowledge                                                           */
/* ------------------------------------------------------------------ */
const KNOWLEDGE = [
  // Zone & rotation
  { cat: 'Zone & Rotation', title: 'Rotate before the blue forces you', text: 'Start the rotation 60–90 seconds before the blue zone closes. Moving late means you fight teams that already took the good compounds.' },
  { cat: 'Zone & Rotation', title: 'Hold the edge, not the middle', text: 'In early phases stay near the zone edge. You see enemies coming from one side and you are less likely to get pinched from two sides.' },
  { cat: 'Zone & Rotation', title: 'Rotate on cover, not through fields', text: 'Move compound to compound, ridge to ridge, and tree line to tree line. Never cross a big open field in a car or on foot when the next compound is close.' },
  { cat: 'Zone & Rotation', title: 'Keep one vehicle ready', text: 'Park a car with fuel near your building from phase 2 onward. In Erangel and Miramar, a working vehicle is the fastest way out of a bad zone.' },
  { cat: 'Zone & Rotation', title: 'Wait for the next circle before you commit', text: 'Do not pick a side of the compound too early. The next circle can shift either way, so keep the team able to move to both sides.' },
  { cat: 'Zone & Rotation', title: 'Count the remaining teams and players', text: 'Check the top-right counter before each rotation. Fewer teams left means the map edge is safer; many teams left means expect company on the way.' },
  // Drop & loot
  { cat: 'Drop & Loot', title: 'Have two drop spots per map', text: 'Every team needs a primary drop spot and a backup spot. If another team lands on the primary, go to the backup at once instead of fighting with no loot.' },
  { cat: 'Drop & Loot', title: 'Spread out, loot fast, group up', text: 'Land in 2–3 nearby buildings, loot for about 60 seconds, then group up. One extra gun and a healing item are worth more than one more minute in a room.' },
  { cat: 'Drop & Loot', title: 'A vehicle is part of the loot list', text: 'On Erangel and Miramar, assign one player to grab a vehicle early. A team without a car cannot rotate safely after phase 2.' },
  { cat: 'Drop & Loot', title: 'Call the loot you find', text: 'Tell the team when you find a scope, a vest, or healing. Shared info makes the whole squad stronger than one fully geared player.' },
  // Combat
  { cat: 'Combat', title: 'Cover first, then shoot', text: 'Never peek from open ground. Find a rock, tree, wall, or small hill before you start shooting. The player with the better cover wins most fights.' },
  { cat: 'Combat', title: 'Always trade damage together', text: 'Do not push or peek alone. A partner who can shoot the enemy the moment you are hit wins a 2v1. A lonely push usually loses it.' },
  { cat: 'Combat', title: 'Use utility before the push', text: 'Smoke the enemy line, then throw a frag or molotov, then push. Use utility first; after the push it is too late.' },
  { cat: 'Combat', title: 'Heal and reset after every fight', text: 'Fix armor, reload, and heal before you move again. Count ammo and meds, then take the next position.' },
  { cat: 'Combat', title: 'Re-peek from a new spot', text: 'After you shoot, do not stand up in the same place. Move a few steps to a new angle so the enemy cannot pre-aim your head.' },
  // Utility
  { cat: 'Utility', title: 'Smoke is for movement', text: 'Do not save all your smoke for revives. Smoke across open ground to reach cover or a better building, especially in the last three circles.' },
  { cat: 'Utility', title: 'Frag before you enter', text: 'Before entering a room or clearing a compound, throw a frag or molotov. A quick push after the explosion catches the enemy while they are healing.' },
  { cat: 'Utility', title: 'Save the last smoke for the final circle', text: 'In the last two circles, smoke is often the only cover in open ground. Keep at least one smoke for the endgame.' },
  // Team play
  { cat: 'Team Play', title: 'Give direction, distance, and cover', text: 'A good call sounds like "two enemies, 330, 80 meters, behind the big rock". Short and complete calls beat long stories.' },
  { cat: 'Team Play', title: 'One shot caller for rotations', text: 'One player decides when and where to rotate. The others give info and confirm. Too many voices cause late rotations.' },
  { cat: 'Team Play', title: 'Review two minutes every match', text: 'After each match, upload one short clip to Video Analysis. Fix one mistake at a time and write down what to do next time.' },
  // Map notes
  { cat: 'Map Notes', title: 'Erangel: bridges and open fields', text: 'Bridges are choke points. Cross early, or swim if you must. Big fields have no cover, so move between tree lines and compounds.' },
  { cat: 'Map Notes', title: 'Miramar: ridges and long range', text: 'Miramar has long sight lines and steep hills. Use ridges and high ground, carry a scope, and keep a car close at all times.' },
  { cat: 'Map Notes', title: 'Rondo: compounds and high ground', text: 'Rondo mixes open land with many compounds. Watch the high ground and the rivers, and expect teams to hold the central compounds early.' },
]

const KNOWLEDGE_CATS = ['All', ...new Set(KNOWLEDGE.map((k) => k.cat))]

function Knowledge() {
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('All')

  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    return KNOWLEDGE.filter((k) => (cat === 'All' || k.cat === cat)
      && (!s || `${k.title} ${k.text} ${k.cat}`.toLowerCase().includes(s)))
  }, [q, cat])

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            className="input !py-2 pl-9 text-sm"
            placeholder="Search tips: rotation, smoke, Erangel…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {KNOWLEDGE_CATS.map((c) => (
            <button
              key={c}
              onClick={() => setCat(c)}
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                cat === c ? 'border-accent bg-accent/20 text-white' : 'border-ink-600 text-slate-300 hover:bg-ink-700'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      {list.length ? (
        <div className="grid gap-3 md:grid-cols-2">
          {list.map((k, i) => (
            <div key={i} className="card !p-4">
              <div className="mb-1 flex items-center gap-2">
                <BookOpen size={13} className="shrink-0 text-accent" />
                <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{k.cat}</span>
              </div>
              <div className="mb-1 text-sm font-semibold text-white">{k.title}</div>
              <p className="text-xs leading-relaxed text-slate-400">{k.text}</p>
            </div>
          ))}
        </div>
      ) : (
        <div className="card !p-6 text-center text-xs text-slate-400">No tip found. Try another word.</div>
      )}
    </div>
  )
}

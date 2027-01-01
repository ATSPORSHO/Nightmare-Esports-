import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import {
  Sparkles, Map as MapIcon, Video, Undo2, Trash2, Target, Upload, ChevronLeft, ChevronRight,
  Users, Loader2, AlertTriangle, Lightbulb, RefreshCw, X, CheckCircle2, BookOpen, Search,
  ZoomIn, ZoomOut, RotateCcw, Move,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { useSettings } from '../context/SettingsContext'
import { useLineup } from '../context/LineupContext'
import { Spinner } from '../components/ui'
import { VideoAnalysis, Knowledge } from '../components/CoachingTabs'
import erangel from '../assets/maps/erangel.jpg'
import miramar from '../assets/maps/miramar.jpg'
import rondo from '../assets/maps/rondo.jpg'

const TABS = [
  { key: 'map', label: 'Map Canvas', icon: MapIcon },
  { key: 'video', label: 'Video Analysis', icon: Video },
  { key: 'knowledge', label: 'Tips & Guide', icon: BookOpen },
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

const DRAG_TOOLS = ['zone', 'pencil', 'flight']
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
  const [zoom, setZoom] = useState(1)
  const zoomRef = useRef(1)
  const [panMode, setPanMode] = useState(false)
  const scrollRef = useRef(null)
  const panRef = useRef(null)
  const pointersRef = useRef(new Map())
  const pinchRef = useRef(null)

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
    if (panMode || !canEdit || e.button !== 0) return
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
    if (d.tool === 'zone') {
      await insertMark({ type: 'zone', x: d.start.x, y: d.start.y, radius: dragRadius('zone', { ...d, cur: p }) })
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

  // move an existing marker by a drag (dx, dy in map percent)
  const beginMove = (item, startPtr, initial) => {
    const el = mapRef.current
    if (!el || !canEdit) return
    setSelected(item)
    moveRef.current = { item, orig: item, startPtr, dx: 0, dy: 0, moved: false }
    const apply = (dx, dy) => {
      const mv = moveRef.current
      if (!mv) return
      mv.moved = true
      mv.dx = dx
      mv.dy = dy
      setMarks((prev) => prev.map((x) => (x.id === item.id ? shiftMark(item, dx, dy) : x)))
    }
    if (initial) apply(initial.dx, initial.dy)
    const onMove = (ev) => {
      const mv = moveRef.current
      if (!mv) return
      const p = posFromEvent(ev, el)
      const dx = p.x - mv.startPtr.x
      const dy = p.y - mv.startPtr.y
      if (!mv.moved && Math.hypot(dx, dy) < 0.5) return
      apply(dx, dy)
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
      supabase.from('coach_marks').update(patch).eq('id', mv.item.id).then(({ error }) => {
        if (error) {
          setMarks((prev) => prev.map((x) => (x.id === mv.item.id ? mv.orig : x)))
          setErr(error.message)
        }
      })
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onEnd)
    window.addEventListener('pointercancel', onEnd)
  }

  // drag an existing marker to move it
  const startMove = (item, drawInside = false) => (e) => {
    if (panMode) return
    // zone tool: tap inside a zone circle draws a new circle there, drag moves the circle
    if (drawInside && tool === 'zone') {
      if (!canEdit || e.button !== 0) return
      e.stopPropagation()
      const el = mapRef.current
      if (!el) return
      const startPtr = posFromEvent(e, el)
      const onTapMove = (ev) => {
        const p = posFromEvent(ev, el)
        const dx = p.x - startPtr.x
        const dy = p.y - startPtr.y
        if (Math.hypot(dx, dy) < 0.8) return
        window.removeEventListener('pointermove', onTapMove)
        window.removeEventListener('pointerup', onTapEnd)
        window.removeEventListener('pointercancel', onTapEnd)
        cancelDraft()
        beginMove(item, startPtr, { dx, dy })
      }
      const onTapEnd = () => {
        window.removeEventListener('pointermove', onTapMove)
        window.removeEventListener('pointerup', onTapEnd)
        window.removeEventListener('pointercancel', onTapEnd)
      }
      window.addEventListener('pointermove', onTapMove)
      window.addEventListener('pointerup', onTapEnd)
      window.addEventListener('pointercancel', onTapEnd)
      return
    }
    e.stopPropagation()
    if (!canEdit || e.button !== 0) return
    const el = mapRef.current
    if (!el) return
    beginMove(item, posFromEvent(e, el))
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

  const applyZoom = (next, clientX, clientY) => {
    const outer = scrollRef.current
    const el = mapRef.current
    const z = Math.min(4, Math.max(1, next))
    if (!outer || !el) { zoomRef.current = z; setZoom(z); return }
    const r = el.getBoundingClientRect()
    const sr = outer.getBoundingClientRect()
    const fx = r.width ? (clientX - r.left) / r.width : 0.5
    const fy = r.height ? (clientY - r.top) / r.height : 0.5
    zoomRef.current = z
    setZoom(z)
    requestAnimationFrame(() => {
      const o = scrollRef.current
      if (!o) return
      const newW = o.clientWidth * z
      o.scrollLeft = fx * newW - (clientX - sr.left)
      o.scrollTop = fy * newW - (clientY - sr.top)
    })
  }

  const zoomBy = (delta) => {
    const o = scrollRef.current
    const r = o?.getBoundingClientRect()
    applyZoom(zoomRef.current + delta, r ? r.left + r.width / 2 : 0, r ? r.top + r.height / 2 : 0)
  }

  // free zoom: mouse wheel / trackpad zoom around the pointer
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return undefined
    const onWheel = (e) => {
      e.preventDefault()
      applyZoom(zoomRef.current * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX, e.clientY)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  // free move: drag the map to pan (two fingers also pinch zoom on touch)
  const onPanDown = (e) => {
    if (e.pointerType === 'touch') {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (pointersRef.current.size === 2) {
        const pts = [...pointersRef.current.values()]
        pinchRef.current = { dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1, zoom: zoomRef.current }
        panRef.current = null
        return
      }
    }
    if (!panMode) return
    const o = scrollRef.current
    if (!o || pointersRef.current.size > 1) return
    panRef.current = { x: e.clientX, y: e.clientY, left: o.scrollLeft, top: o.scrollTop }
    try { o.setPointerCapture(e.pointerId) } catch { /* ignore */ }
  }

  const onPanMove = (e) => {
    if (e.pointerType === 'touch' && pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      const pn = pinchRef.current
      if (pn && pointersRef.current.size >= 2) {
        const pts = [...pointersRef.current.values()]
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1
        applyZoom(pn.zoom * (dist / pn.dist), (pts[0].x + pts[1].x) / 2, (pts[0].y + pts[1].y) / 2)
        return
      }
    }
    const pn = panRef.current
    const o = scrollRef.current
    if (!pn || !o) return
    o.scrollLeft = pn.left - (e.clientX - pn.x)
    o.scrollTop = pn.top - (e.clientY - pn.y)
  }

  const onPanUp = (e) => {
    pointersRef.current.delete(e.pointerId)
    if (pointersRef.current.size < 2) pinchRef.current = null
    panRef.current = null
  }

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
              <button type="button" className="rounded-lg border border-ink-600 p-1.5 text-slate-300 hover:bg-ink-700" onClick={() => { zoomRef.current = 1; setZoom(1) }} title="Reset zoom"><RotateCcw size={13} /></button>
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

            {/* zone circles */}
            {mapMarks.filter((m) => m.type === 'zone').map((m) => {
              const sel = selected?.id === m.id
              return (
                <g
                  key={m.id}
                  style={{ cursor: canEdit ? 'move' : 'pointer' }}
                  onPointerDown={startMove(m, true)}
                >
                  {/* wide invisible grab ring so a drag never misses the thin outline */}
                  <circle
                    cx={m.x}
                    cy={m.y}
                    r={markRadius(m)}
                    fill="none"
                    stroke="#000"
                    strokeOpacity="0"
                    strokeWidth="18"
                    vectorEffect="non-scaling-stroke"
                    style={{ pointerEvents: 'stroke' }}
                  />
                  <circle
                    cx={m.x}
                    cy={m.y}
                    r={markRadius(m)}
                    fill="none"
                    stroke="#ffffff"
                    strokeOpacity={sel ? 1 : 0.85}
                    strokeWidth={sel ? 3.5 : 2}
                    strokeDasharray="4 3"
                    vectorEffect="non-scaling-stroke"
                    style={{ pointerEvents: 'none' }}
                  />
                </g>
              )
            })}

            {/* flight paths */}
            {mapMarks.filter((m) => m.type === 'flight').map((m) => {
              const pts = Array.isArray(m.points) ? m.points : []
              if (pts.length < 2) return null
              const color = teamColor(m.team, ourTeam)
              const sel = selected?.id === m.id
              return (
                <g key={m.id} style={{ cursor: canEdit ? 'move' : 'pointer' }} onPointerDown={startMove(m)}>
                  {/* wide invisible grab line so a drag never misses the thin path */}
                  <polyline
                    points={pointsStr(pts)}
                    fill="none"
                    stroke="#000"
                    strokeOpacity="0"
                    strokeWidth="18"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                    style={{ pointerEvents: 'stroke' }}
                  />
                  <polyline
                    points={pointsStr(pts)}
                    fill="none"
                    stroke={sel ? '#ffffff' : color}
                    strokeWidth={sel ? 3.5 : 2.5}
                    strokeDasharray="5 3"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                    style={{ pointerEvents: 'none' }}
                  />
                  <polygon points={arrowPoints(pts[0], pts[pts.length - 1])} fill={sel ? '#ffffff' : color} style={{ pointerEvents: 'none' }} />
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
                <g
                  key={m.id}
                  style={{ cursor: canEdit ? 'move' : 'pointer' }}
                  onPointerDown={startMove(m)}
                >
                  {/* wide invisible grab line so a drag never misses the stroke */}
                  <polyline
                    points={pointsStr(pts)}
                    fill="none"
                    stroke="#000"
                    strokeOpacity="0"
                    strokeWidth="18"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                    style={{ pointerEvents: 'stroke' }}
                  />
                  <polyline
                    points={pointsStr(pts)}
                    fill="none"
                    stroke={sel ? '#ffffff' : color}
                    strokeWidth={sel ? 4 : 3}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                    opacity="0.95"
                    style={{ pointerEvents: 'none' }}
                  />
                </g>
              )
            })}

            {/* live preview while dragging */}
            {draft?.tool === 'zone' && (
              <circle
                cx={draft.start.x}
                cy={draft.start.y}
                r={dragRadius('zone', draft)}
                fill={teamColor(activeTeam, ourTeam)}
                fillOpacity="0.18"
                stroke={teamColor(activeTeam, ourTeam)}
                strokeWidth="2"
                strokeDasharray="3 2"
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

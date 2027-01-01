import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import {
  Sparkles, Map as MapIcon, Video, Undo2, Trash2, Target, Upload, ChevronLeft, ChevronRight,
  Users, Loader2, AlertTriangle, Lightbulb, RefreshCw, X, CheckCircle2, BookOpen, Search,
  ZoomIn, ZoomOut, RotateCcw,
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

const DRAG_TOOLS = ['drop', 'zone', 'pencil', 'flight']
const DEFAULT_RADIUS = { drop: 6, zone: 10 }
const MAX_RADIUS = { drop: 40, zone: 60 }

const KNOW_CATS = [
  { key: 'Vehicle', color: '#f5a524' },
  { key: 'Boat', color: '#06b6d4' },
  { key: 'Garage', color: '#a855f7' },
  { key: 'Hovercraft', color: '#2d66dc' },
  { key: 'Recall', color: '#ec4899' },
  { key: 'Cluster', color: '#84cc16' },
  { key: 'Compound', color: '#e11d2e' },
  { key: 'Building', color: '#f97316' },
]
const knowColor = (cat) => (KNOW_CATS.find((c) => c.key === cat) || KNOW_CATS[0]).color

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
  const [inside, setInside] = useState(false)
  const [know, setKnow] = useState([])
  const [hiddenCats, setHiddenCats] = useState({})
  const [knowCat, setKnowCat] = useState('Vehicle')
  const [knowLabel, setKnowLabel] = useState('')
  const [placing, setPlacing] = useState(false)
  const [selKnow, setSelKnow] = useState(null)
  const [editLabel, setEditLabel] = useState('')
  const [editCat, setEditCat] = useState('Vehicle')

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

  // knowledge layer: map points saved in coach_knowledge
  useEffect(() => {
    let alive = true
    const base = supabase.from('coach_knowledge').select('*').order('created_at', { ascending: true })
    const q = lineupId ? base.eq('lineup_id', lineupId) : base.is('lineup_id', null)
    q.then(({ data, error }) => {
      if (!alive) return
      if (error) setKnow([])
      else setKnow(data || [])
    })
    return () => { alive = false }
  }, [lineupId])

  useEffect(() => {
    if (!lineupId) return undefined
    const ch = supabase.channel(`coach-know-${lineupId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'coach_knowledge', filter: `lineup_id=eq.${lineupId}` }, (payload) => {
        if (payload.eventType === 'INSERT') {
          setKnow((prev) => (prev.some((k) => k.id === payload.new.id) ? prev : [...prev, payload.new]))
        } else if (payload.eventType === 'UPDATE') {
          setKnow((prev) => prev.map((k) => (k.id === payload.new.id ? payload.new : k)))
        } else if (payload.eventType === 'DELETE') {
          setKnow((prev) => prev.filter((k) => k.id !== payload.old.id))
          setSelKnow((s) => (s?.id === payload.old.id ? null : s))
        }
      })
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [lineupId])

  const mapMarks = useMemo(
    () => marks.filter((m) => m.map === mapKey).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at))),
    [marks, mapKey]
  )

  const knowOnMap = useMemo(() => know.filter((k) => k.map === mapKey), [know, mapKey])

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

  const insertKnowledge = async (p) => {
    setErr('')
    const label = knowLabel.trim() || knowCat
    const { data, error } = await supabase.from('coach_knowledge').insert({
      lineup_id: lineupId, map: mapKey, cat: knowCat, label, x: p.x, y: p.y, author: displayName || null,
    }).select().single()
    if (error) { setErr(error.message); return }
    if (data) setKnow((prev) => (prev.some((k) => k.id === data.id) ? prev : [...prev, data]))
    setPlacing(false)
    setKnowLabel('')
  }

  const handlePointerDown = async (e) => {
    if (!canEdit || e.button !== 0) return
    const el = e.currentTarget
    const p = posFromEvent(e, el)
    if (placing) { await insertKnowledge(p); return }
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

  // drag an existing marker (or knowledge point) to move it
  const startMove = (item, kind = 'mark') => (e) => {
    // when this is on, a click inside an existing circle starts a new circle instead
    if (kind === 'mark' && inside && (tool === 'drop' || tool === 'zone')) return
    e.stopPropagation()
    if (!canEdit || e.button !== 0) return
    const el = mapRef.current
    if (!el) return
    if (kind === 'knowledge') setSelKnow(item)
    else setSelected(item)
    moveRef.current = { item, kind, orig: item, startPtr: posFromEvent(e, el), dx: 0, dy: 0, moved: false }
    const replace = (list, id, val) => list.map((x) => (x.id === id ? val : x))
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
      const next = shiftMark(mv.orig, dx, dy)
      if (mv.kind === 'knowledge') setKnow((prev) => replace(prev, mv.item.id, next))
      else setMarks((prev) => replace(prev, mv.item.id, next))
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
      const table = mv.kind === 'knowledge' ? 'coach_knowledge' : 'coach_marks'
      supabase.from(table).update(patch).eq('id', mv.item.id).then(({ error }) => {
        if (error) {
          if (mv.kind === 'knowledge') setKnow((prev) => replace(prev, mv.item.id, mv.orig))
          else setMarks((prev) => replace(prev, mv.item.id, mv.orig))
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

  const saveKnow = async () => {
    if (!selKnow || !canEdit) return
    setErr('')
    const label = editLabel.trim() || editCat
    const { error } = await supabase.from('coach_knowledge').update({ label, cat: editCat }).eq('id', selKnow.id)
    if (error) { setErr(error.message); return }
    setKnow((prev) => prev.map((k) => (k.id === selKnow.id ? { ...k, label, cat: editCat } : k)))
    setSelKnow((s) => (s ? { ...s, label, cat: editCat } : s))
  }

  const deleteKnow = async (id) => {
    if (!canEdit) return
    setErr('')
    const { error } = await supabase.from('coach_knowledge').delete().eq('id', id)
    if (error) { setErr(error.message); return }
    setKnow((prev) => prev.filter((k) => k.id !== id))
    setSelKnow((s) => (s?.id === id ? null : s))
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

  useEffect(() => {
    if (selKnow) { setEditLabel(selKnow.label || ''); setEditCat(selKnow.cat) }
  }, [selKnow?.id])

  const hint = !canEdit
    ? 'Log in as a team member to add markers'
    : placing
      ? `Click the map to place: ${knowLabel.trim() || knowCat}`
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
              onClick={() => { setMapKey(m.key); setSelected(null); setSelKnow(null); setPlacing(false); cancelDraft() }}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                mapKey === m.key ? 'border-accent bg-accent/20 text-white' : 'border-ink-600 text-slate-300 hover:bg-ink-700'
              }`}
            >
              {m.name}
            </button>
          ))}
          <div className="ml-auto flex items-center gap-1">
            <button type="button" className="rounded-lg border border-ink-600 p-1.5 text-slate-300 hover:bg-ink-700" onClick={() => setZoom((z) => Math.max(1, z - 0.5))} title="Zoom out"><ZoomOut size={13} /></button>
            <span className="w-9 text-center text-[11px] font-semibold text-slate-300">{Math.round(zoom * 100)}%</span>
            <button type="button" className="rounded-lg border border-ink-600 p-1.5 text-slate-300 hover:bg-ink-700" onClick={() => setZoom((z) => Math.min(4, z + 0.5))} title="Zoom in"><ZoomIn size={13} /></button>
            {zoom > 1 && (
              <button type="button" className="rounded-lg border border-ink-600 p-1.5 text-slate-300 hover:bg-ink-700" onClick={() => setZoom(1)} title="Reset zoom"><RotateCcw size={13} /></button>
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

        <div className={`relative overflow-auto rounded-xl border border-ink-600 bg-ink-850 ${zoom > 1 ? 'max-h-[70vh]' : ''}`}>
          <div
            ref={mapRef}
            className={`relative select-none ${canEdit ? 'cursor-crosshair' : ''}`}
            style={{ width: `${zoom * 100}%`, touchAction: canEdit ? 'none' : undefined }}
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
                  fill="none"
                  stroke="#ffffff"
                  strokeOpacity={sel ? 1 : 0.85}
                  strokeWidth={sel ? 3.5 : 2}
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
                  fill="none"
                  stroke="#ffffff"
                  strokeOpacity={sel ? 1 : 0.85}
                  strokeWidth={sel ? 3.5 : 2}
                  strokeDasharray="4 3"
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

            {/* knowledge points */}
            {knowOnMap.filter((k) => !hiddenCats[k.cat]).map((k) => (
              <button
                key={k.id}
                type="button"
                onPointerDown={startMove(k, 'knowledge')}
                title={`${k.cat}${k.label ? ` · ${k.label}` : ''}${k.author ? ` (by ${k.author})` : ''}`}
                className={`absolute z-20 flex -translate-x-1/2 -translate-y-1/2 items-center gap-1 whitespace-nowrap rounded-full border px-1.5 py-0.5 text-[9px] font-semibold shadow ${
                  selKnow?.id === k.id ? 'border-white bg-black/90 text-white' : 'border-white/40 bg-black/70 text-slate-100'
                } ${canEdit ? 'cursor-move' : ''}`}
                style={{ left: `${k.x}%`, top: `${k.y}%` }}
              >
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: knowColor(k.cat) }} />
                {k.label || k.cat}
              </button>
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
          <label className="mt-2 flex cursor-pointer items-center gap-2 text-[11px] text-slate-300">
            <input type="checkbox" checked={inside} onChange={(e) => setInside(e.target.checked)} className="accent-red-600" />
            Draw circles inside circles
          </label>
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

        <div className="card !p-3">
          <div className="mb-2 text-xs font-semibold text-white">Knowledge · {map.name}</div>
          <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">Show / Hide</div>
          <div className="grid grid-cols-2 gap-1">
            {KNOW_CATS.map((c) => (
              <label key={c.key} className="flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-300">
                <input
                  type="checkbox"
                  checked={!hiddenCats[c.key]}
                  onChange={(e) => setHiddenCats((h) => ({ ...h, [c.key]: !e.target.checked }))}
                  className="accent-red-600"
                />
                <span className="h-2 w-2 rounded-full" style={{ background: c.color }} />
                {c.key}
              </label>
            ))}
          </div>
          {canEdit && (
            <div className="mt-3 space-y-1.5 border-t border-ink-700 pt-2">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Add knowledge</div>
              <select className="input !py-1.5 text-xs" value={knowCat} onChange={(e) => setKnowCat(e.target.value)}>
                {KNOW_CATS.map((c) => <option key={c.key} value={c.key}>{c.key}</option>)}
              </select>
              <input
                className="input !py-1.5 text-xs"
                placeholder="Name (e.g. Garage, boat spawn)"
                value={knowLabel}
                onChange={(e) => setKnowLabel(e.target.value)}
              />
              <button
                className={`btn-ghost btn-sm w-full ${placing ? 'border-accent text-white' : ''}`}
                onClick={() => { setPlacing((v) => !v); cancelDraft() }}
              >
                {placing ? 'Cancel placing' : 'Place on map'}
              </button>
            </div>
          )}
          {knowOnMap.length > 0 && (
            <div className="mt-3 max-h-44 space-y-1 overflow-auto border-t border-ink-700 pt-2">
              {knowOnMap.map((k) => (
                <div key={k.id} className="flex items-center gap-1.5 text-[11px]">
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: knowColor(k.cat) }} />
                  <button
                    className="min-w-0 flex-1 truncate text-left text-slate-300 hover:text-white"
                    onClick={() => setSelKnow(k)}
                    title={`${k.cat}${k.label ? ` · ${k.label}` : ''}`}
                  >
                    {k.label || k.cat} <span className="text-slate-500">· {k.cat}</span>
                  </button>
                  {canEdit && (
                    <button className="text-slate-500 hover:text-red-300" onClick={() => deleteKnow(k.id)} title="Delete">
                      <Trash2 size={11} />
                    </button>
                  )}
                </div>
              ))}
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

        {selKnow && (
          <div className="card !p-3">
            <div className="mb-1.5 flex items-center justify-between">
              <div className="text-xs font-semibold text-white">Knowledge point</div>
              <button className="text-slate-500 hover:text-white" onClick={() => setSelKnow(null)}><X size={13} /></button>
            </div>
            {canEdit ? (
              <div className="space-y-1.5">
                <select className="input !py-1.5 text-xs" value={editCat} onChange={(e) => setEditCat(e.target.value)}>
                  {KNOW_CATS.map((c) => <option key={c.key} value={c.key}>{c.key}</option>)}
                </select>
                <input
                  className="input !py-1.5 text-xs"
                  placeholder="Name"
                  value={editLabel}
                  onChange={(e) => setEditLabel(e.target.value)}
                />
                <button className="btn-ghost btn-sm w-full" onClick={saveKnow}>Save changes</button>
                <button className="btn-ghost btn-sm w-full text-red-300" onClick={() => deleteKnow(selKnow.id)}>
                  <Trash2 size={13} /> Delete
                </button>
              </div>
            ) : (
              <div className="text-[11px] text-slate-400">{selKnow.cat} · {selKnow.label}</div>
            )}
            <div className="mt-1.5 text-[10px] text-slate-500">Drag the point on the map to move it.</div>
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

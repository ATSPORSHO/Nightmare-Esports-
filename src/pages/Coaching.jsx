import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import {
  Sparkles, Map as MapIcon, Video, Undo2, Trash2, Target, Upload, ChevronLeft, ChevronRight,
  Users, Loader2, AlertTriangle, Lightbulb, RefreshCw, X, CheckCircle2,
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
]

const MAPS = [
  { key: 'erangel', name: 'Erangel', img: erangel },
  { key: 'miramar', name: 'Miramar', img: miramar },
  { key: 'rondo', name: 'Rondo', img: rondo },
]

const MAP_TOOLS = [
  { key: 'drop', label: 'Drop location', code: 'D' },
  { key: 'rotation', label: 'Rotation', code: 'R' },
  { key: 'zone', label: 'Zone / Danger', code: 'Z' },
]

const TEAM_COLORS = ['#e11d2e', '#f5a524', '#2d66dc', '#12b98c', '#a855f7', '#ec4899', '#06b6d4', '#84cc16']

const OTHER_TEAM = '__other__'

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

  const addMark = async (e) => {
    if (!canEdit) return
    const r = e.currentTarget.getBoundingClientRect()
    const x = Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100))
    const y = Math.min(100, Math.max(0, ((e.clientY - r.top) / r.height) * 100))
    setErr('')
    const { data, error } = await supabase.from('coach_marks').insert({
      lineup_id: lineupId, map: mapKey, type: tool, x, y,
      team: activeTeam, author: displayName || null,
    }).select().single()
    if (error) { setErr(error.message); return }
    if (data) setMarks((prev) => (prev.some((m) => m.id === data.id) ? prev : [...prev, data]))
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

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_260px]">
      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {MAPS.map((m) => (
            <button
              key={m.key}
              onClick={() => { setMapKey(m.key); setSelected(null) }}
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
            {canEdit ? 'Click on the map to place a marker' : 'Log in as a team member to add markers'}
          </span>
        </div>

        <div
          className={`relative select-none overflow-hidden rounded-xl border border-ink-600 bg-ink-850 ${canEdit ? 'cursor-crosshair' : ''}`}
          onClick={addMark}
        >
          <img src={map.img} alt={map.name} className="pointer-events-none block h-auto w-full" draggable={false} />
          <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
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
                />
              )
            ))}
          </svg>
          {mapMarks.map((m) => {
            const color = teamColor(m.team, ourTeam)
            const t = MAP_TOOLS.find((x) => x.key === m.type) || MAP_TOOLS[0]
            const n = m.type === 'rotation'
              ? (rotationByTeam[m.team || ourTeam] || []).findIndex((r) => r.id === m.id) + 1
              : null
            const label = n ? n : t.code
            return (
              <button
                key={m.id}
                type="button"
                onClick={(e) => { e.stopPropagation(); setSelected(m) }}
                title={`${t.label}${m.team ? ` · ${m.team}` : ''}${m.author ? ` (by ${m.author})` : ''}`}
                className={`absolute flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 text-[9px] font-bold shadow-lg transition ${
                  selected?.id === m.id ? 'z-10 scale-125 border-white' : 'border-white/80'
                }`}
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
                onClick={() => setTool(t.key)}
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

import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  X, Map as MapIcon, Video, Sparkles, Brain, Undo2, Trash2, Target,
  Upload, ChevronLeft, ChevronRight, RotateCcw, Compass, Swords, Crosshair, Shield,
} from 'lucide-react'
import erangel from '../assets/maps/erangel.jpg'
import miramar from '../assets/maps/miramar.jpg'
import rondo from '../assets/maps/rondo.jpg'

/* ------------------------------------------------------------------ */
/* shared helpers                                                      */
/* ------------------------------------------------------------------ */
function useStoredState(key, initial) {
  const [value, setValue] = useState(() => {
    try {
      const raw = localStorage.getItem(key)
      return raw ? JSON.parse(raw) : initial
    } catch { return initial }
  })
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* ignore */ }
  }, [key, value])
  return [value, setValue]
}

const TABS = [
  { key: 'map', label: 'Map Canvas', icon: MapIcon },
  { key: 'video', label: 'Video Analysis', icon: Video },
  { key: 'trait', label: 'Trait Profile', icon: Brain },
]

/* ------------------------------------------------------------------ */
/* Map Canvas                                                          */
/* ------------------------------------------------------------------ */
const MAPS = [
  { key: 'erangel', name: 'Erangel', img: erangel },
  { key: 'miramar', name: 'Miramar', img: miramar },
  { key: 'rondo', name: 'Rondo', img: rondo },
]

const MAP_TOOLS = [
  { key: 'drop', label: 'Drop point', code: 'D', color: '#f5a524' },
  { key: 'rotation', label: 'Rotation', code: 'R', color: '#2d66dc' },
  { key: 'zone', label: 'Zone / Danger', code: 'Z', color: '#e11d2e' },
]

function MapCanvas({ lineup }) {
  const key = `nm_coach_map_${lineup?.id || 'all'}`
  const [state, setState] = useStoredState(key, { map: 'erangel', marks: {} })
  const [tool, setTool] = useState('drop')
  const map = MAPS.find((m) => m.key === state.map) || MAPS[0]
  const marks = state.marks[map.key] || []

  const setMap = (k) => setState((s) => ({ ...s, map: k }))
  const addMark = (e) => {
    const r = e.currentTarget.getBoundingClientRect()
    const x = ((e.clientX - r.left) / r.width) * 100
    const y = ((e.clientY - r.top) / r.height) * 100
    setState((s) => {
      const cur = s.marks[map.key] || []
      return { ...s, marks: { ...s.marks, [map.key]: [...cur, { id: Date.now(), x, y, type: tool }] } }
    })
  }
  const undo = () => setState((s) => {
    const cur = s.marks[map.key] || []
    return { ...s, marks: { ...s.marks, [map.key]: cur.slice(0, -1) } }
  })
  const clear = () => setState((s) => ({ ...s, marks: { ...s.marks, [map.key]: [] } }))

  const rotation = marks.filter((m) => m.type === 'rotation')
  const rotationPoints = rotation.map((m) => `${m.x},${m.y}`).join(' ')

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_240px]">
      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {MAPS.map((m) => (
            <button
              key={m.key}
              onClick={() => setMap(m.key)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                state.map === m.key ? 'border-accent bg-accent/20 text-white' : 'border-ink-600 text-slate-300 hover:bg-ink-700'
              }`}
            >
              {m.name}
            </button>
          ))}
          <span className="ml-auto text-[11px] text-slate-500">Click on the map to place a marker</span>
        </div>

        <div
          className="relative cursor-crosshair select-none overflow-hidden rounded-xl border border-ink-600 bg-ink-850"
          onClick={addMark}
        >
          <img src={map.img} alt={map.name} className="pointer-events-none block h-auto w-full" draggable={false} />
          <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
            {rotation.length > 1 && (
              <polyline
                points={rotationPoints}
                fill="none"
                stroke="#2d66dc"
                strokeWidth="3"
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
                opacity="0.9"
              />
            )}
          </svg>
          {marks.map((m) => {
            const t = MAP_TOOLS.find((x) => x.key === m.type) || MAP_TOOLS[0]
            const n = m.type === 'rotation' ? rotation.findIndex((r) => r.id === m.id) + 1 : null
            return (
              <button
                key={m.id}
                type="button"
                onClick={(e) => e.stopPropagation()}
                title={t.label}
                className="absolute flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white text-[9px] font-bold shadow-lg"
                style={{ left: `${m.x}%`, top: `${m.y}%`, background: t.color, color: '#fff' }}
              >
                {n || t.code}
              </button>
            )
          })}
        </div>
      </div>

      <div className="space-y-3">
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
                <span className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-white text-[9px] font-bold" style={{ background: t.color, color: '#fff' }}>
                  {t.code}
                </span>
                {t.label}
              </button>
            ))}
          </div>
          <div className="mt-3 flex gap-2">
            <button className="btn-ghost btn-sm flex-1" onClick={undo} disabled={!marks.length}><Undo2 size={13} /> Undo</button>
            <button className="btn-ghost btn-sm flex-1 text-red-300" onClick={clear} disabled={!marks.length}><Trash2 size={13} /> Clear</button>
          </div>
        </div>

        <div className="card !p-3 text-[11px] leading-relaxed text-slate-400">
          <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-white"><Target size={13} className="text-accent" /> How to use</div>
          <p>Pick a marker type, then click on the map to place it.</p>
          <p className="mt-1.5">Add 2 or more <span className="text-slate-200">Rotation</span> points to draw the path line.</p>
          <p className="mt-1.5">Your plan saves on this device for this lineup.</p>
        </div>

        <div className="card !p-3">
          <div className="mb-1 text-xs font-semibold text-white">Saved markers · {map.name}</div>
          <div className="text-[11px] text-slate-400">
            {marks.length ? MAP_TOOLS.map((t) => {
              const c = marks.filter((m) => m.type === t.key).length
              return c ? <div key={t.key} className="flex items-center justify-between py-0.5"><span>{t.label}</span><span className="font-semibold text-white">{c}</span></div> : null
            }) : 'No markers yet.'}
          </div>
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Video Analysis                                                      */
/* ------------------------------------------------------------------ */
const fmtTime = (t) => {
  const m = Math.floor(t / 60)
  const s = Math.floor(t % 60)
  const ms = Math.floor((t % 1) * 10)
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${ms}`
}

function VideoAnalysis() {
  const [url, setUrl] = useState('')
  const [fileName, setFileName] = useState('')
  const [notes, setNotes] = useState([])
  const [text, setText] = useState('')
  const videoRef = useRef(null)
  const inputRef = useRef(null)

  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])

  const pick = (e) => {
    const f = e.target.files?.[0]
    if (!f) return
    if (url) URL.revokeObjectURL(url)
    setUrl(URL.createObjectURL(f))
    setFileName(f.name)
    setNotes([])
  }
  const step = (delta) => {
    const v = videoRef.current
    if (!v) return
    v.pause()
    const max = Number.isFinite(v.duration) ? v.duration : v.currentTime + delta
    v.currentTime = Math.min(max, Math.max(0, v.currentTime + delta))
  }
  const addNote = (e) => {
    e.preventDefault()
    const v = videoRef.current
    if (!v || !text.trim()) return
    setNotes((n) => [...n, { id: Date.now(), t: v.currentTime || 0, text: text.trim() }].sort((a, b) => a.t - b.t))
    setText('')
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <label className="btn-primary cursor-pointer">
          <Upload size={15} /> {url ? 'Change clip' : 'Upload clip'}
          <input ref={inputRef} type="file" accept="video/*" className="hidden" onChange={pick} />
        </label>
        {url && <span className="truncate text-xs text-slate-400">{fileName}</span>}
        <span className="ml-auto text-[11px] text-slate-500">Clip stays on your device. Nothing is uploaded.</span>
      </div>

      {!url ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-ink-600 bg-ink-850/60 px-4 py-14 text-center">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-accent/20 text-accent"><Video size={26} /></div>
          <div className="font-display text-lg font-bold text-white">Review your gameplay clip</div>
          <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-400">
            Upload a match recording. Step through key moments, add time-stamped notes, and keep the lessons that win rounds.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
          <div className="min-w-0 space-y-2">
            <div className="overflow-hidden rounded-xl border border-ink-600 bg-black">
              <video ref={videoRef} src={url} controls playsInline className="block max-h-[360px] w-full" />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button className="btn-ghost btn-sm" onClick={() => step(-1)}><ChevronLeft size={13} /> 1s</button>
              <button className="btn-ghost btn-sm" onClick={() => step(-1 / 30)}><ChevronLeft size={13} /> Frame</button>
              <button className="btn-ghost btn-sm" onClick={() => step(1 / 30)}>Frame <ChevronRight size={13} /></button>
              <button className="btn-ghost btn-sm" onClick={() => step(1)}>1s <ChevronRight size={13} /></button>
              <span className="ml-auto text-[11px] text-slate-500">Pause the clip, then step frame by frame to find the exact decision.</span>
            </div>
          </div>

          <div className="flex min-h-[240px] flex-col rounded-xl border border-ink-700 bg-ink-850/60 p-3">
            <div className="mb-2 text-xs font-semibold text-white">Coach notes</div>
            <form onSubmit={addNote} className="mb-2 flex gap-2">
              <input className="input !py-1.5" placeholder="What happened here?" value={text} onChange={(e) => setText(e.target.value)} />
              <button className="btn-primary btn-sm shrink-0" disabled={!text.trim()}>Add</button>
            </form>
            <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto">
              {notes.map((n) => (
                <div key={n.id} className="flex items-start gap-2 rounded-lg border border-ink-700 bg-ink-900 px-2.5 py-2">
                  <button className="rounded bg-accent/20 px-1.5 py-0.5 text-[10px] font-semibold text-red-200" onClick={() => { const v = videoRef.current; if (v) { v.pause(); v.currentTime = n.t } }}>
                    {fmtTime(n.t)}
                  </button>
                  <span className="flex-1 text-xs text-slate-200">{n.text}</span>
                  <button className="text-slate-500 hover:text-red-300" onClick={() => setNotes((x) => x.filter((i) => i.id !== n.id))}><X size={13} /></button>
                </div>
              ))}
              {!notes.length && <div className="py-6 text-center text-xs text-slate-500">No notes yet. Add your first note at a key moment.</div>}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Trait Profile                                                       */
/* ------------------------------------------------------------------ */
const ROLES = {
  igl: {
    name: 'IGL', full: 'In-Game Leader', icon: Compass, color: '#f5a524',
    desc: 'You read the whole map, call the plan and keep the squad calm. Your edge is timing and positioning over raw fights.',
  },
  entry: {
    name: 'Assaulter', full: 'Entry Fragger', icon: Swords, color: '#ff5a67',
    desc: 'You open fights and create space for the team. Your edge is fast decisions and confident first contact.',
  },
  sniper: {
    name: 'Sniper', full: 'Sharpshooter', icon: Crosshair, color: '#2d66dc',
    desc: 'You hold long angles, gather information and punish mistakes. Your edge is patience and precise aim.',
  },
  support: {
    name: 'Support', full: 'Anchor / Support', icon: Shield, color: '#12b98c',
    desc: 'You keep the team alive with utility, cover and smart rotations. Your edge is awareness and discipline.',
  },
}

const TRAIT_QUESTIONS = [
  {
    q: 'The plane starts. What is your first move?',
    options: [
      { label: 'Call the landing spot and set the plan', role: 'igl' },
      { label: 'Push the first enemy compound', role: 'entry' },
      { label: 'Find high ground and watch the windows', role: 'sniper' },
      { label: 'Stay back and cover the squad', role: 'support' },
    ],
  },
  {
    q: 'Mid-game, the zone is far away. What do you do?',
    options: [
      { label: 'Pick the route and timing for the team', role: 'igl' },
      { label: 'Move first and clear the way', role: 'entry' },
      { label: 'Cover open fields from a distance', role: 'sniper' },
      { label: 'Carry utility and watch our backs', role: 'support' },
    ],
  },
  {
    q: 'A fight starts. Which job feels natural?',
    options: [
      { label: 'Track enemies and tell the team where to move', role: 'igl' },
      { label: 'Break in and take the first trade', role: 'entry' },
      { label: 'Hold the angle and knock the enemy shooter', role: 'sniper' },
      { label: 'Heal, revive and keep the fight controlled', role: 'support' },
    ],
  },
  {
    q: 'Which stat do you check after a match?',
    options: [
      { label: 'Rotation timing and team placement', role: 'igl' },
      { label: 'First kills and damage in opening fights', role: 'entry' },
      { label: 'Long-range hits and survival time', role: 'sniper' },
      { label: 'Revives, utility use and assists', role: 'support' },
    ],
  },
  {
    q: 'What wins a match?',
    options: [
      { label: 'A clear plan and good zone calls', role: 'igl' },
      { label: 'Aggressive pressure and fast fights', role: 'entry' },
      { label: 'Information and strong angles', role: 'sniper' },
      { label: 'Teamwork and discipline', role: 'support' },
    ],
  },
]

function TraitProfile({ lineup }) {
  const key = `nm_coach_trait_${lineup?.id || 'all'}`
  const [answers, setAnswers] = useStoredState(key, [])
  const answered = answers.filter((a) => a !== null && a !== undefined).length
  const done = answered === TRAIT_QUESTIONS.length

  const scores = useMemo(() => {
    const s = { igl: 0, entry: 0, sniper: 0, support: 0 }
    answers.forEach((idx, qi) => {
      if (idx === null || idx === undefined) return
      const role = TRAIT_QUESTIONS[qi]?.options[idx]?.role
      if (role) s[role] += 1
    })
    return s
  }, [answers])

  const top = Object.entries(scores).sort((a, b) => b[1] - a[1])[0]?.[0]
  const TopRole = top ? ROLES[top] : null
  const TopIcon = TopRole?.icon

  const pick = (qi, oi) => {
    const next = [...TRAIT_QUESTIONS].map((_, i) => (answers[i] === undefined ? null : answers[i]))
    next[qi] = oi
    setAnswers(next)
  }
  const reset = () => setAnswers([])

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_260px]">
      <div className="min-w-0 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs text-slate-400">Answer 5 quick questions about how you play.</div>
          <div className="text-[11px] font-semibold text-slate-300">{answered}/{TRAIT_QUESTIONS.length}</div>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-ink-700">
          <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${(answered / TRAIT_QUESTIONS.length) * 100}%` }} />
        </div>

        {TRAIT_QUESTIONS.map((item, qi) => (
          <div key={qi} className="rounded-xl border border-ink-700 bg-ink-850/60 p-3">
            <div className="mb-2 text-sm font-semibold text-white"><span className="mr-1.5 text-accent">{qi + 1}.</span>{item.q}</div>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {item.options.map((o, oi) => {
                const sel = answers[qi] === oi
                return (
                  <button
                    key={oi}
                    type="button"
                    onClick={() => pick(qi, oi)}
                    className={`rounded-lg border px-3 py-2 text-left text-xs transition ${
                      sel ? 'border-accent bg-accent/20 text-white' : 'border-ink-700 text-slate-300 hover:border-ink-600 hover:bg-ink-800'
                    }`}
                  >
                    {o.label}
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-3">
        {done && TopRole ? (
          <div className="card !p-4 text-center">
            <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl border border-white/10" style={{ background: TopRole.color + '2a', color: TopRole.color }}>
              <TopIcon size={30} />
            </div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Your playstyle</div>
            <div className="font-display text-2xl font-bold text-white">{TopRole.full}</div>
            <div className="mt-0.5 text-xs font-semibold" style={{ color: TopRole.color }}>{TopRole.name}</div>
            <p className="mt-2 text-xs leading-relaxed text-slate-400">{TopRole.desc}</p>
            <div className="mt-4 space-y-2 text-left">
              {Object.entries(ROLES).map(([k, r]) => {
                const pct = Math.round((scores[k] / TRAIT_QUESTIONS.length) * 100)
                return (
                  <div key={k}>
                    <div className="mb-1 flex items-center justify-between text-[11px]">
                      <span className="text-slate-300">{r.full}</span>
                      <span className="font-semibold text-white">{pct}%</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-ink-700">
                      <div className="h-full rounded-full" style={{ width: `${pct}%`, background: r.color }} />
                    </div>
                  </div>
                )
              })}
            </div>
            <button className="btn-ghost btn-sm mt-4 w-full" onClick={reset}><RotateCcw size={13} /> Retake</button>
          </div>
        ) : (
          <div className="card !p-4 text-center">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-accent/20 text-accent"><Brain size={26} /></div>
            <div className="font-display text-lg font-bold text-white">Discover your playstyle</div>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Finish all questions to see your role: IGL, Assaulter, Sniper or Support. Your answers save on this device.
            </p>
            {answered > 0 && (
              <button className="btn-ghost btn-sm mt-3 w-full" onClick={reset}><RotateCcw size={13} /> Start over</button>
            )}
          </div>
        )}
        <div className="card !p-3 text-[11px] leading-relaxed text-slate-400">
          Use your result to choose roles for scrims and to plan practice for your weak areas.
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Modal shell                                                         */
/* ------------------------------------------------------------------ */
export default function CoachingModal({ lineup, onClose }) {
  const [tab, setTab] = useState('map')

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [onClose])

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-black/75 p-2 backdrop-blur-sm sm:p-4" onMouseDown={onClose}>
      <div
        className="my-3 w-full max-w-5xl rounded-2xl border border-ink-600 bg-ink-900 shadow-2xl sm:my-6"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3 border-b border-ink-700 p-4 sm:p-5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent/20 text-accent">
            <Sparkles size={22} />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-xl font-bold text-white sm:text-2xl">AI Coaching Assistance</h2>
            <p className="text-xs text-slate-400 sm:text-sm">
              Plan before the match, review after the match, and understand how you play{lineup?.name ? ` — ${lineup.name}` : ''}.
            </p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-ink-700 hover:text-white" aria-label="Close"><X size={20} /></button>
        </div>

        <div className="flex gap-1 overflow-x-auto border-b border-ink-700 px-3 pt-2 sm:px-5">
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

        <div className="p-4 sm:p-5">
          {tab === 'map' && <MapCanvas lineup={lineup} />}
          {tab === 'video' && <VideoAnalysis />}
          {tab === 'trait' && <TraitProfile lineup={lineup} />}
        </div>
      </div>
    </div>,
    document.body
  )
}

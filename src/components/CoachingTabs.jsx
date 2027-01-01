import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Sparkles, Video, Upload, ChevronLeft, ChevronRight, Loader2, AlertTriangle,
  Lightbulb, RefreshCw, CheckCircle2, BookOpen, Search, Target,
} from 'lucide-react'
import { analyzeClip } from '../lib/videoAnalysis'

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

const SOURCE = {
  player: { label: 'Player', cls: 'border-sky-500/40 bg-sky-500/15 text-sky-200' },
  teammate: { label: 'Teammate', cls: 'border-violet-500/40 bg-violet-500/15 text-violet-200' },
  voice: { label: 'Voice chat', cls: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200' },
}

export function VideoAnalysis({ canAnalyze }) {
  const [url, setUrl] = useState('')
  const [fileName, setFileName] = useState('')
  const [status, setStatus] = useState('idle') // idle | frames | ai | done | error
  const [progress, setProgress] = useState({ done: 0, total: 0 })
  const [report, setReport] = useState(null)
  const [err, setErr] = useState('')
  const videoRef = useRef(null)
  const runRef = useRef(0)

  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])

  const run = async (objectUrl) => {
    const id = ++runRef.current
    setStatus('frames'); setErr(''); setReport(null); setProgress({ done: 0, total: 0 })
    try {
      const res = await analyzeClip(objectUrl, {
        onFrame: (done, total) => {
          if (runRef.current !== id) return
          setProgress({ done, total })
          if (done >= total) setStatus('ai')
        },
      })
      if (runRef.current !== id) return
      setReport(res)
      setStatus('done')
    } catch (e) {
      if (runRef.current !== id) return
      setErr(e?.message || 'The analysis failed.')
      setStatus('error')
    }
  }

  const pick = (e) => {
    const f = e.target.files?.[0]
    if (!f) return
    // stop any earlier analysis of the old clip
    runRef.current += 1
    if (url) URL.revokeObjectURL(url)
    const u = URL.createObjectURL(f)
    setUrl(u)
    setFileName(f.name)
    setReport(null)
    setErr('')
    setStatus('idle')
    setProgress({ done: 0, total: 0 })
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
        <label className={`btn-primary cursor-pointer ${busy ? 'opacity-70' : ''}`}>
          <Upload size={15} /> {url ? 'Change clip' : 'Upload clip'}
          <input type="file" accept="video/*" className="hidden" onChange={pick} />
        </label>
        {url && <span className="min-w-0 max-w-[220px] truncate text-xs text-slate-400">{fileName}</span>}
        {url && canAnalyze && !busy && (
          <button className="btn-ghost btn-sm" onClick={() => run(url)}><RefreshCw size={13} /> Analyze again</button>
        )}
        <span className="ml-auto text-[11px] text-slate-500">The clip stays on your device. Only a few frames and the clip's voice chat go to the AI.</span>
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
            The AI coach watches frames from your match and listens to the team voice chat. It finds the mistakes of the player, the teammates' movement and location, and the bad callouts, then tells you what to do at that moment.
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
                    {report.audio_used && (
                      <span className="ml-auto rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-200">Voice chat reviewed</span>
                    )}
                  </div>
                  <p className="text-xs leading-relaxed text-slate-300">{report.summary}</p>
                </div>

                {report.moments.length ? (
                  <div className="space-y-2">
                    {report.moments.map((m, i) => {
                      const sev = SEVERITY[m.severity] || SEVERITY.medium
                      const src = SOURCE[m.source] || SOURCE.player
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
                            <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${src.cls}`}>{src.label}</span>
                            <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${sev.cls}`}>{sev.label}</span>
                          </div>
                          <div className="space-y-1.5 text-xs leading-relaxed">
                            {m.source === 'voice' && m.quote && (
                              <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2 py-1.5 text-[11px] italic text-emerald-100">
                                “{m.quote}”
                              </div>
                            )}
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

export function Knowledge() {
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

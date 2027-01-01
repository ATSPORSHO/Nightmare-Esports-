import { useEffect, useRef, useState } from 'react'
import { MonitorUp, Square, Play, Undo2, X } from 'lucide-react'
import { readKillFeed } from '../lib/killFeed'

const REGION_KEY = 'kf_region_v1'
const loadRegion = () => {
  try {
    const r = JSON.parse(localStorage.getItem(REGION_KEY) || 'null')
    if (r && [r.x, r.y, r.w, r.h].every((v) => typeof v === 'number')) return r
  } catch { /* use default */ }
  return { x: 55, y: 8, w: 32, h: 30 }
}

/** Mean brightness of a tiny thumbnail: used to skip API calls while the kill-feed area has not changed. */
function thumbSig(video, region) {
  try {
    const c = document.createElement('canvas')
    c.width = 24; c.height = 12
    const ctx = c.getContext('2d')
    const sx = Math.max(0, Math.round(video.videoWidth * region.x / 100))
    const sy = Math.max(0, Math.round(video.videoHeight * region.y / 100))
    const sw = Math.max(4, Math.round(video.videoWidth * region.w / 100))
    const sh = Math.max(4, Math.round(video.videoHeight * region.h / 100))
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, c.width, c.height)
    const d = ctx.getImageData(0, 0, c.width, c.height).data
    let out = ''
    for (let i = 0; i < d.length; i += 4) out += Math.round((d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 24)
    return out
  } catch { return '' }
}

const clampPct = (v) => Math.max(0, Math.min(100, v))

/**
 * Auto kill feed: share the game / OBS screen with the browser, mark the kill-feed area,
 * and read it with the kill-feed edge function. New lines are added to the scoreboard by the parent.
 */
export default function AutoKillFeed({ log = [], onEntries, onUndo }) {
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const wrapRef = useRef(null)
  const busy = useRef(false)
  const runRef = useRef(false)
  const lastSig = useRef('')
  const drag = useRef(null)
  const cbRef = useRef(onEntries)
  cbRef.current = onEntries

  const [sharing, setSharing] = useState(false)
  const [running, setRunning] = useState(false)
  const [region, setRegion] = useState(loadRegion)
  const regionRef = useRef(region)
  regionRef.current = region
  const [every, setEvery] = useState(2)
  const [err, setErr] = useState('')
  const [status, setStatus] = useState('')

  const saveRegion = (r) => { setRegion(r); regionRef.current = r; try { localStorage.setItem(REGION_KEY, JSON.stringify(r)) } catch { /* ignore */ } }

  const stopShare = () => {
    setRunning(false)
    if (streamRef.current) { streamRef.current.getTracks().forEach((t) => t.stop()); streamRef.current = null }
    if (videoRef.current) videoRef.current.srcObject = null
    setSharing(false)
    setStatus('')
  }
  useEffect(() => () => stopShare(), [])

  const startShare = async () => {
    setErr('')
    if (!navigator.mediaDevices?.getDisplayMedia) return setErr('This browser cannot share the screen. Use Chrome or Edge on a computer.')
    try {
      const s = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 5 }, audio: false })
      streamRef.current = s
      const v = videoRef.current
      if (v) { v.srcObject = s; await v.play().catch(() => {}) }
      s.getVideoTracks()[0].addEventListener('ended', stopShare)
      setSharing(true)
      setStatus('Screen shared. Drag on the preview to mark the kill-feed area, then press Start reading.')
    } catch (e) {
      if (e?.name !== 'NotAllowedError') setErr(e?.message || 'Could not share the screen.')
    }
  }

  const grab = () => {
    const v = videoRef.current
    if (!v || !v.videoWidth) return null
    const r = regionRef.current
    const sx = Math.max(0, Math.round(v.videoWidth * r.x / 100))
    const sy = Math.max(0, Math.round(v.videoHeight * r.y / 100))
    const sw = Math.max(8, Math.round(v.videoWidth * r.w / 100))
    const sh = Math.max(8, Math.round(v.videoHeight * r.h / 100))
    const scale = Math.min(1, 1000 / sw)
    const c = document.createElement('canvas')
    c.width = Math.max(1, Math.round(sw * scale))
    c.height = Math.max(1, Math.round(sh * scale))
    const ctx = c.getContext('2d')
    ctx.drawImage(v, sx, sy, sw, sh, 0, 0, c.width, c.height)
    return c.toDataURL('image/jpeg', 0.85)
  }

  const tick = async () => {
    if (busy.current || !runRef.current) return
    const v = videoRef.current
    if (!v || !v.videoWidth) return
    const sig = thumbSig(v, regionRef.current)
    if (sig && sig === lastSig.current) return
    const url = grab()
    if (!url) return
    lastSig.current = sig
    busy.current = true
    try {
      const entries = await readKillFeed(url.split(',')[1], 'image/jpeg')
      cbRef.current?.(entries)
      setErr('')
      setStatus(entries.length ? `${entries.length} line(s) read at ${new Date().toLocaleTimeString()}` : `No kill line at ${new Date().toLocaleTimeString()}`)
    } catch (e) {
      setErr(e?.message || String(e))
      lastSig.current = ''
    } finally {
      busy.current = false
    }
  }

  useEffect(() => {
    if (!running) { runRef.current = false; return }
    runRef.current = true
    lastSig.current = ''
    const t = setInterval(tick, Math.max(1, Number(every) || 2) * 1000)
    return () => { runRef.current = false; clearInterval(t) }
  }, [running, every])

  const startRun = () => {
    if (!sharing) return setErr('Share the game or OBS screen first.')
    const r = regionRef.current
    if (r.w < 3 || r.h < 3) return setErr('Mark the kill-feed area on the preview first (drag a box).')
    setErr('')
    setRunning(true)
    setStatus('Reading the kill-feed area…')
  }

  // drag to pick the kill-feed area (percent of the preview)
  const pctOf = (e) => {
    const b = wrapRef.current.getBoundingClientRect()
    return { x: clampPct(((e.clientX - b.left) / b.width) * 100), y: clampPct(((e.clientY - b.top) / b.height) * 100) }
  }
  const onDown = (e) => {
    if (!sharing) return
    const p = pctOf(e)
    drag.current = { x0: p.x, y0: p.y }
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }
  const onMove = (e) => {
    if (!drag.current) return
    const p = pctOf(e)
    const { x0, y0 } = drag.current
    const r = { x: Math.min(x0, p.x), y: Math.min(y0, p.y), w: Math.abs(p.x - x0), h: Math.abs(p.y - y0) }
    setRegion(r)
  }
  const onUp = () => {
    if (!drag.current) return
    drag.current = null
    const r = regionRef.current
    if (r.w < 3 || r.h < 3) saveRegion(loadRegion())
    else saveRegion({ x: Math.round(r.x * 10) / 10, y: Math.round(r.y * 10) / 10, w: Math.round(r.w * 10) / 10, h: Math.round(r.h * 10) / 10 })
  }

  return (
    <div className="rounded-xl border border-ink-700 bg-ink-850 p-3">
      <div className="mb-1 flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
        <span>⚡ Auto kill feed (screen read)</span>
        {running && <span className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] text-white">● READING</span>}
      </div>
      <p className="mb-2 text-[11px] text-slate-500">Share the game screen (or the OBS preview window) with this browser, drag a box over the kill feed, then press <b>Start reading</b>. New elimination lines add +1 team kill and +1 player kill by themselves. Knocks are only listed. The reader only calls Gemini when the marked area changes.</p>

      {!sharing ? (
        <button className="btn-primary btn-sm" onClick={startShare}><MonitorUp size={13} /> Share screen / OBS preview</button>
      ) : (
        <>
          <div ref={wrapRef} className="relative select-none overflow-hidden rounded-lg border border-ink-600 bg-black" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
            <video ref={videoRef} muted autoPlay playsInline className="block w-full" />
            <div className="pointer-events-none absolute border-2 border-red-500 bg-red-500/10" style={{ left: `${region.x}%`, top: `${region.y}%`, width: `${region.w}%`, height: `${region.h}%` }}>
              <span className="absolute -top-4 left-0 rounded bg-red-600 px-1 text-[10px] font-semibold text-white">kill feed</span>
            </div>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {!running
              ? <button className="btn-primary btn-sm" onClick={startRun}><Play size={13} /> Start reading</button>
              : <button className="btn-ghost btn-sm text-red-300" onClick={() => { setRunning(false); setStatus('Stopped.') }}><Square size={13} /> Stop reading</button>}
            <label className="flex items-center gap-1 text-xs text-slate-400">Every
              <select className="input !w-auto !py-0.5 text-xs" value={every} onChange={(e) => setEvery(Number(e.target.value))}>
                {[1, 2, 3, 5].map((s) => <option key={s} value={s}>{s}s</option>)}
              </select>
            </label>
            <button className="btn-ghost btn-sm" onClick={stopShare} title="Stop sharing the screen"><X size={13} /> Stop sharing</button>
          </div>
        </>
      )}
      {status && <div className="mt-2 text-[11px] text-slate-400">{status}</div>}
      {err && <div className="mt-2 rounded-lg border border-red-800 bg-red-950/60 px-2 py-1.5 text-xs text-red-300">{err}</div>}

      {!!log.length && (
        <div className="mt-3">
          <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Read kill feed ({log.length})</div>
          <ul className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-ink-700 bg-ink-950 p-2 text-xs">
            {log.map((e) => (
              <li key={e.id} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-slate-300">
                  <b className={e.teamId ? 'text-white' : 'text-amber-300'}>{e.killer}</b> {e.knocked ? 'knocked' : 'killed'} <b className="text-slate-200">{e.victim}</b>
                  {e.weapon && <span className="text-slate-500"> · {e.weapon}</span>}
                  <span className="ml-1 text-[10px] text-slate-500">{e.teamName ? `+1 ${e.teamName}${e.player ? ` · ${e.player}` : ''}` : e.knocked ? 'no points' : 'team not matched'}</span>
                </span>
                <button className="btn-ghost btn-sm !px-1.5 !py-0.5 text-[10px]" onClick={() => onUndo?.(e.id)} title="Remove this line and take back its kill"><Undo2 size={11} /> undo</button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

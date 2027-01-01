import { supabase } from './supabase'

const MAX_FRAMES = 12
const MAX_WIDTH = 640
const OPEN_TIMEOUT = 15000
const SEEK_TIMEOUT = 10000
const MAX_AUDIO_SEC = 180
const AUDIO_RATE = 16000

function openVideo(url) {
  return new Promise((resolve, reject) => {
    const v = document.createElement('video')
    v.muted = true
    v.playsInline = true
    v.preload = 'auto'
    let done = false
    const timer = setTimeout(() => {
      if (done) return
      done = true
      reject(new Error('This clip could not be opened. Try an MP4 file.'))
    }, OPEN_TIMEOUT)
    v.onloadedmetadata = () => {
      if (done) return
      done = true
      clearTimeout(timer)
      resolve(v)
    }
    v.onerror = () => {
      if (done) return
      done = true
      clearTimeout(timer)
      reject(new Error('This clip could not be opened. Try an MP4 file.'))
    }
    v.src = url
    try { v.load() } catch { /* ignore */ }
  })
}

// Wait until the browser has painted the frame for the current seek position.
function nextFrame(video) {
  return new Promise((resolve) => {
    let done = false
    const finish = () => { if (done) return; done = true; resolve() }
    if (typeof video.requestVideoFrameCallback === 'function') {
      try { video.requestVideoFrameCallback(finish) } catch { /* ignore */ }
    }
    requestAnimationFrame(() => requestAnimationFrame(finish))
    setTimeout(finish, 250)
  })
}

function seek(video, t) {
  return new Promise((resolve, reject) => {
    if (Math.abs(video.currentTime - t) < 0.02 && video.readyState >= 2) { resolve(); return }
    let done = false
    const cleanup = () => {
      clearTimeout(timer)
      video.removeEventListener('seeked', ok)
      video.removeEventListener('error', bad)
    }
    const ok = () => { if (done) return; done = true; cleanup(); resolve() }
    const bad = () => { if (done) return; done = true; cleanup(); reject(new Error('Could not read this clip.')) }
    const timer = setTimeout(bad, SEEK_TIMEOUT)
    video.addEventListener('seeked', ok)
    video.addEventListener('error', bad)
    try { video.currentTime = t } catch { bad() }
  })
}

async function durationOf(video) {
  if (Number.isFinite(video.duration) && video.duration > 0) return video.duration
  // Some recordings report Infinity until the player seeks near the end.
  await new Promise((resolve) => {
    const done = () => { video.removeEventListener('durationchange', done); resolve() }
    video.addEventListener('durationchange', done)
    try { video.currentTime = 1e101 } catch { /* ignore */ }
    setTimeout(done, 2000)
  })
  if (Number.isFinite(video.duration) && video.duration > 0) return video.duration
  throw new Error('Could not read the length of this clip.')
}

/** Grab evenly spaced frames from a clip as small JPEGs (base64, no prefix). */
export async function extractFrames(url, onFrame) {
  const video = await openVideo(url)
  try {
    const duration = await durationOf(video)
    if (!video.videoWidth) throw new Error('This file has no video picture. Try an MP4 clip.')
    const count = Math.min(MAX_FRAMES, Math.max(4, Math.ceil(duration / 5)))
    const w = Math.min(MAX_WIDTH, video.videoWidth)
    const h = Math.max(1, Math.round((w * (video.videoHeight || 360)) / (video.videoWidth || 640)))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')

    const frames = []
    for (let i = 0; i < count; i++) {
      const t = (duration * (i + 0.5)) / count
      await seek(video, Math.min(Math.max(duration - 0.05, 0), Math.max(0, t)))
      await nextFrame(video)
      ctx.drawImage(video, 0, 0, w, h)
      const dataUrl = canvas.toDataURL('image/jpeg', 0.72)
      frames.push({ t, image: dataUrl.split(',')[1] || '' })
      onFrame?.(i + 1, count)
    }
    return { frames: frames.filter((f) => f.image), duration }
  } finally {
    try { video.pause(); video.removeAttribute('src'); video.load() } catch { /* ignore */ }
  }
}

function toBase64(bytes) {
  let s = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    s += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk))
  }
  return btoa(s)
}

// mono 16-bit PCM WAV from float samples
function toWav(samples, rate) {
  const bytes = new Uint8Array(44 + samples.length * 2)
  const dv = new DataView(bytes.buffer)
  const str = (o, t) => { for (let i = 0; i < t.length; i++) dv.setUint8(o + i, t.charCodeAt(i)) }
  str(0, 'RIFF'); dv.setUint32(4, 36 + samples.length * 2, true); str(8, 'WAVE')
  str(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true)
  dv.setUint32(24, rate, true); dv.setUint32(28, rate * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true)
  str(36, 'data'); dv.setUint32(40, samples.length * 2, true)
  for (let i = 0; i < samples.length; i++) {
    const v = Math.max(-1, Math.min(1, samples[i]))
    dv.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true)
  }
  return bytes
}

/** Grab the clip's voice chat as a small mono WAV (base64). Returns null when there is no usable sound. */
export async function extractAudio(url) {
  try {
    const AC = window.AudioContext || window.webkitAudioContext
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext
    if (!AC || !OAC) return null
    const buf = await (await fetch(url)).arrayBuffer()
    const ctx = new AC()
    let decoded
    try {
      decoded = await ctx.decodeAudioData(buf.slice(0))
    } finally {
      try { ctx.close() } catch { /* ignore */ }
    }
    if (!decoded || !decoded.duration || decoded.duration < 0.4) return null
    const dur = Math.min(decoded.duration, MAX_AUDIO_SEC)
    const frames = Math.max(1, Math.ceil(dur * AUDIO_RATE))
    const off = new OAC(1, frames, AUDIO_RATE)
    const src = off.createBufferSource()
    src.buffer = decoded
    src.connect(off.destination)
    src.start(0, 0, dur)
    const rendered = await off.startRendering()
    const samples = rendered.getChannelData(0)
    // skip silent clips: no voice, no need to send audio
    let peak = 0
    for (let i = 0; i < samples.length; i += 8) {
      const a = Math.abs(samples[i])
      if (a > peak) peak = a
    }
    if (peak < 0.01) return null
    const wav = toWav(samples, AUDIO_RATE)
    return { mime_type: 'audio/wav', data: toBase64(wav), seconds: Math.round(dur) }
  } catch {
    return null
  }
}

/** Send frames and voice audio to the analyze-video edge function and get the coach report. */
export async function analyzeClip(url, { onFrame } = {}) {
  const { frames, duration } = await extractFrames(url, onFrame)
  if (!frames.length) throw new Error('Could not read frames from this clip.')
  const audio = await extractAudio(url)

  const { data, error } = await supabase.functions.invoke('analyze-video', {
    body: { frames, duration, audio },
  })

  if (error) {
    let msg = error.message || 'Could not analyze the clip.'
    try {
      const ctx = error.context
      if (ctx && typeof ctx.json === 'function') {
        const j = await ctx.json()
        if (j?.error) msg = j.error
      }
    } catch { /* keep the generic message */ }
    if (/Failed to send a request|Failed to fetch/i.test(msg)) {
      msg = 'Video analysis is not available yet. Ask the admin to deploy the analyze-video function.'
    }
    throw new Error(msg)
  }
  if (!data?.ok) throw new Error(data?.error || 'Could not analyze the clip.')
  return {
    summary: data.result?.summary || '',
    moments: Array.isArray(data.result?.moments) ? data.result.moments : [],
    audio_used: Boolean(data.result?.audio_used),
  }
}

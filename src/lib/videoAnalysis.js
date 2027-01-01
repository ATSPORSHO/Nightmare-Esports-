import { supabase } from './supabase'

const MAX_FRAMES = 12
const MAX_WIDTH = 640
const OPEN_TIMEOUT = 15000
const SEEK_TIMEOUT = 10000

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

/** Send frames to the analyze-video edge function and get the coach report. */
export async function analyzeClip(url, { onFrame } = {}) {
  const { frames, duration } = await extractFrames(url, onFrame)
  if (!frames.length) throw new Error('Could not read frames from this clip.')

  const { data, error } = await supabase.functions.invoke('analyze-video', {
    body: { frames, duration },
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
  }
}

import { supabase } from './supabase'

/** Resize a screenshot in the browser so the upload to the reader stays small. */
async function fileToBase64(file, maxWidth = 1600) {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxWidth / bitmap.width)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  try { bitmap.close() } catch { /* ignore */ }
  const dataUrl = canvas.toDataURL('image/jpeg', 0.9)
  return dataUrl.split(',')[1] || ''
}

export const emptyPlayer = () => ({
  name: '', eliminations: 0, assists: 0, damage: 0, survival: '', survival_minutes: 0, rating: 0,
})

export const emptyImageResult = () => ({
  position: null, total_teams: null, total_kills: null, mode: '', map: '', players: [],
})

/** Reads one screenshot with the analyze-screenshot edge function. */
export async function readScreenshot(file) {
  let image
  try {
    image = await fileToBase64(file)
  } catch {
    throw new Error('This image could not be opened. Please use a normal JPG or PNG screenshot.')
  }
  if (!image) throw new Error('This image is empty.')

  const { data, error } = await supabase.functions.invoke('analyze-screenshot', {
    body: { image, mime_type: 'image/jpeg' },
  })

  if (error) {
    let msg = error.message || 'Could not read the screenshot.'
    try {
      const ctx = error.context
      if (ctx && typeof ctx.json === 'function') {
        const j = await ctx.json()
        if (j?.error) msg = j.error
      }
    } catch { /* keep the generic message */ }
    if (/Failed to send a request|Failed to fetch/i.test(msg)) {
      msg = 'Screenshot reader is not available yet. Ask the admin to deploy the analyze-screenshot function.'
    }
    throw new Error(msg)
  }
  if (!data?.ok) throw new Error(data?.error || 'Could not read the screenshot.')
  const r = data.result || {}
  const players = Array.isArray(r.players) && r.players.length ? r.players.map((p) => ({ ...emptyPlayer(), ...p })) : [emptyPlayer()]
  const killSum = players.reduce((sum, p) => sum + (parseInt(p.eliminations, 10) || 0), 0)
  return {
    position: r.position ?? null,
    total_teams: r.total_teams ?? null,
    total_kills: r.total_kills ?? (killSum || null),
    mode: r.mode || '',
    map: r.map || '',
    players,
  }
}

// Edge function: kill-feed
// Reads PUBG Mobile / BGMI kill feed lines from one cropped screenshot of the kill feed area.
// Used by Broadcast Admin -> Auto kill feed (screen read).
//
// Deploy:  supabase functions deploy kill-feed
// Secret:  GEMINI_API_KEY (already set for analyze-screenshot / coach-map)
// Optional: GEMINI_MODEL (default gemini-3.5-flash-lite)
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const PROMPT = `You read PUBG Mobile / BGMI kill feed lines from a cropped screenshot.
The image shows the in-game kill feed (a short vertical list of lines). Each line usually shows:
killer name, a weapon icon, then victim name. Some lines are only a knock (downed) and show a downed icon; others are an elimination and show a skull/cross/headshot icon.
Read every complete line you can see, in the order shown from top to bottom (usually newest first).
For each line return:
- killer: name of the player who got the kill or knock (left side of the line, strip team tags only if clearly separated).
- victim: name of the player who was killed or knocked (right side of the line).
- weapon: weapon name if the icon is clearly recognizable (for example M416, AKM, UMP45, AWM, Kar98k, Grenade), otherwise "".
- knocked: true if the line is only a knock (downed), false if it is an elimination.
Rules:
- Never invent a line. If a line is cut off, blurred or unreadable, skip it.
- Ignore zone warnings, team-wipe banners, HUD numbers, compass, health and any text that is not a kill feed line.
- If there are no kill feed lines, return an empty entries array.`

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    entries: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          killer: { type: 'STRING' },
          victim: { type: 'STRING' },
          weapon: { type: 'STRING' },
          knocked: { type: 'BOOLEAN' },
        },
        required: ['killer', 'victim', 'knocked'],
      },
    },
  },
  required: ['entries'],
}

const clean = (v: unknown, n = 60) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n)

function parseJsonText(text: string) {
  const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim()
  try { return JSON.parse(cleaned) } catch { /* try harder below */ }
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  if (start >= 0 && end > start) {
    try { return JSON.parse(cleaned.slice(start, end + 1)) } catch { /* ignore */ }
  }
  return null
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })

  const url = Deno.env.get('SUPABASE_URL')!
  const anon = Deno.env.get('SUPABASE_ANON_KEY')!
  const userClient = createClient(url, anon, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  })
  const { data: { user } } = await userClient.auth.getUser()
  if (!user) return json({ error: 'Not signed in' }, 401)

  const key = Deno.env.get('GEMINI_API_KEY')
  if (!key) {
    return json({
      error: 'Kill feed reading is not set up yet. Add the GEMINI_API_KEY secret in Supabase.',
      code: 'no_api_key',
    }, 503)
  }

  let body: any
  try { body = await req.json() } catch { return json({ error: 'Invalid JSON' }, 400) }

  let mime = String(body?.mime_type || 'image/jpeg')
  let base64 = String(body?.image || '')
  if (!base64) return json({ error: 'No image sent' }, 400)
  const dataUrl = base64.match(/^data:([^;]+);base64,(.+)$/s)
  if (dataUrl) { mime = dataUrl[1]; base64 = dataUrl[2] }
  base64 = base64.replace(/\s+/g, '')
  if (!/^image\/(jpeg|jpg|png|webp)$/i.test(mime)) mime = 'image/jpeg'
  if (base64.length > 8_000_000) return json({ error: 'Image is too large.' }, 413)

  // If the first model is busy or not found, try the next one.
  const preferred = Deno.env.get('GEMINI_MODEL')
  const models = [...new Set([
    preferred,
    'gemini-3.5-flash-lite',
    'gemini-2.5-flash-lite',
    'gemini-2.5-flash',
  ].filter(Boolean) as string[])]
  const requestBody = JSON.stringify({
    contents: [{
      role: 'user',
      parts: [
        { text: PROMPT },
        { inline_data: { mime_type: mime, data: base64 } },
      ],
    }],
    generationConfig: {
      temperature: 0,
      responseMimeType: 'application/json',
      responseSchema: SCHEMA,
    },
  })

  let payload: any = null
  let busy = true
  for (const model of models) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`
    let res: Response
    try {
      res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: requestBody,
      })
    } catch {
      await new Promise((r) => setTimeout(r, 300))
      continue
    }
    payload = await res.json().catch(() => null)
    if (res.ok) { busy = false; break }
    if (!(res.status === 404 || res.status === 429 || res.status >= 500)) {
      const msg = payload?.error?.message || `Kill feed reader failed (${res.status})`
      return json({ error: msg }, 502)
    }
    await new Promise((r) => setTimeout(r, 300))
  }

  if (busy) {
    return json({
      error: 'The kill feed reader is very busy right now. Please try again in a minute.',
      code: 'model_busy',
    }, 503)
  }

  const text = (payload?.candidates?.[0]?.content?.parts || [])
    .map((p: any) => p?.text || '')
    .join('')
  const parsed = parseJsonText(text)
  if (!parsed) return json({ error: 'The kill feed reader could not read this image. Try again.' }, 422)

  const entries = (Array.isArray(parsed?.entries) ? parsed.entries : [])
    .map((e: any) => ({
      killer: clean(e?.killer, 60),
      victim: clean(e?.victim, 60),
      weapon: clean(e?.weapon, 40),
      knocked: Boolean(e?.knocked),
    }))
    .filter((e: any) => e.killer && e.victim)
    .slice(0, 12)

  return json({ ok: true, entries })
})

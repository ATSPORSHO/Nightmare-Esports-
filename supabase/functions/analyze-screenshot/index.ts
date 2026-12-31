// Edge function: analyze-screenshot
// Reads a PUBG Mobile match result screenshot and returns the scoreboard as JSON.
// Works with both screenshot layouts: the wide desktop/emulator scoreboard and the
// compact mobile results screen.
//
// Deploy:  supabase functions deploy analyze-screenshot
// Secret:  supabase secrets set GEMINI_API_KEY=your_key_here
//          (get a free key at https://aistudio.google.com/apikey)
// Optional: supabase secrets set GEMINI_MODEL=gemini-3.5-flash-lite
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const PROMPT = `You extract PUBG Mobile match result data from a screenshot.
The screenshot can have one of two layouts:
1) A wide desktop / emulator scoreboard with a dark panel, a character on the right and a placement heading at the top left like "#3 /15 Congratulations on getting 3rd place!".
2) A compact mobile results screen with a placement heading at the top left like "#9 /17 You made the top 10! Keep it up!".
Both layouts show a table with these columns: Name, Eliminations, Assists, Damage, Survived, Health Restored, Rescue, Recall, Rating.
Read ONLY the player rows inside that table. Ignore adverts, banners, logos, buttons and the footer.

Rules:
- position: placement number before the slash in the heading ("#3 /15" -> 3).
- total_teams: number after the slash ("#3 /15" -> 15).
- total_kills: the team total kills. Add up the Eliminations column of all player rows.
- mode: the mode line below the heading, if present (for example "Ranked Classic Mode (TPP) - Squad - Erangel").
- map: map name from the mode line, if present (for example Erangel, Ronda, Miramar).
- players: one object per player row, top to bottom.
  - name: the first column text, exactly as shown. Keep the whole name, including prefixes like "nm". Do NOT include the rank badge text between the name and the numbers (for example "Tactical Expert", "Tactical Medic", "Wild Shot").
  - eliminations: Eliminations column (kills).
  - assists: Assists column.
  - damage: Damage column.
  - survival: Survived column exactly as shown, for example "24.0m".
  - survival_minutes: survived time in minutes as a number, for example 24.0.
  - rating: Rating column, for example 92.0.
  - health_restored, rescues, recalls: the matching table columns.
Never invent player rows. If a value is unreadable use 0 for numbers and "" for text.`

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    position: { type: 'INTEGER' },
    total_teams: { type: 'INTEGER' },
    total_kills: { type: 'INTEGER' },
    mode: { type: 'STRING' },
    map: { type: 'STRING' },
    players: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          eliminations: { type: 'INTEGER' },
          assists: { type: 'INTEGER' },
          damage: { type: 'INTEGER' },
          survival: { type: 'STRING' },
          survival_minutes: { type: 'NUMBER' },
          rating: { type: 'NUMBER' },
          health_restored: { type: 'INTEGER' },
          rescues: { type: 'INTEGER' },
          recalls: { type: 'INTEGER' },
        },
        required: ['name', 'eliminations', 'assists', 'damage', 'survival', 'rating'],
      },
    },
  },
  required: ['position', 'total_teams', 'players'],
}

const toInt = (v: unknown) => {
  const n = parseInt(String(v ?? '').replace(/[^0-9-]/g, ''), 10)
  return Number.isFinite(n) ? n : 0
}
const toNum = (v: unknown) => {
  const n = parseFloat(String(v ?? '').replace(',', '.').replace(/[^0-9.-]/g, ''))
  return Number.isFinite(n) ? n : 0
}
const survivalMinutes = (survival: unknown, given: unknown) => {
  const g = toNum(given)
  if (g > 0) return g
  const s = String(survival ?? '').trim()
  const m = s.match(/(\d+(?:\.\d+)?)\s*m/i)
  if (m) return Number(m[1])
  const clock = s.match(/^(\d+):(\d+)$/)
  if (clock) return Number(clock[1]) + Number(clock[2]) / 60
  return toNum(s)
}
const cleanName = (v: unknown) => String(v ?? '').replace(/^[\s•·*]+|[\s•·*]+$/g, '').slice(0, 80)
const cleanText = (v: unknown) => String(v ?? '').trim().slice(0, 120)

function normalize(raw: any) {
  let position = toInt(raw?.position)
  let total = toInt(raw?.total_teams)
  const heading = String(raw?.position ?? '')
  const hm = heading.match(/#?\s*(\d+)\s*\/\s*(\d+)/)
  if (hm) { position = Number(hm[1]); if (!total) total = Number(hm[2]) }

  const players = (Array.isArray(raw?.players) ? raw.players : [])
    .map((p: any) => {
      const survival = cleanText(p?.survival ?? p?.survived ?? '')
      return {
        name: cleanName(p?.name),
        eliminations: toInt(p?.eliminations ?? p?.kills),
        assists: toInt(p?.assists),
        damage: toInt(p?.damage),
        survival,
        survival_minutes: survivalMinutes(survival, p?.survival_minutes),
        rating: toNum(p?.rating),
        health_restored: toInt(p?.health_restored),
        rescues: toInt(p?.rescues ?? p?.rescue),
        recalls: toInt(p?.recalls ?? p?.recall),
      }
    })
    .filter((p: any) => p.name)

  const kills = typeof raw?.total_kills === 'number' || typeof raw?.total_kills === 'string'
    ? toInt(raw.total_kills)
    : 0
  const killSum = players.reduce((sum: number, p: any) => sum + toInt(p.eliminations), 0)

  return {
    position: position || null,
    total_teams: total || null,
    total_kills: kills || killSum || null,
    mode: cleanText(raw?.mode),
    map: cleanText(raw?.map),
    players,
  }
}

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
      error: 'Screenshot reading is not set up yet. Add the GEMINI_API_KEY secret in Supabase.',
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
  if (base64.length > 16_000_000) return json({ error: 'Image is too large. Please use an image under 10 MB.' }, 413)

  const model = Deno.env.get('GEMINI_MODEL') || 'gemini-3.5-flash-lite'
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`

  let res: Response
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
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
      }),
    })
  } catch (e) {
    return json({ error: `Could not reach the screenshot reader: ${e?.message || e}` }, 502)
  }

  const payload = await res.json().catch(() => null)
  if (!res.ok) {
    const msg = payload?.error?.message || `Screenshot reader failed (${res.status})`
    return json({ error: msg }, 502)
  }

  const text = (payload?.candidates?.[0]?.content?.parts || [])
    .map((p: any) => p?.text || '')
    .join('')
  const parsed = parseJsonText(text)
  if (!parsed) return json({ error: 'The screenshot reader could not find the result table.' }, 422)

  return json({ ok: true, result: normalize(parsed) })
})

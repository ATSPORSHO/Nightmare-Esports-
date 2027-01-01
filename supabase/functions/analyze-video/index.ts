// Edge function: analyze-video
// A coach reads gameplay frames from a PUBG Mobile / BGMI clip and explains
// what went wrong and what should have been done at that moment.
//
// Deploy:  supabase functions deploy analyze-video
// Secret:  GEMINI_API_KEY (already used by analyze-screenshot)
// Optional: GEMINI_MODEL (default gemini-3.5-flash-lite)
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const PROMPT = `You are a PUBG Mobile / BGMI esports coach reviewing a match clip.
You get frames from one gameplay video in time order. Each frame has its timestamp in seconds.
The clip is from one player's point of view. You may also get the team's in-game voice chat audio
(the player and the teammates talking, in any language).
Review three things:
1. The player: their own mistakes and what to do instead.
2. The player's teammates: their movement, rotation and position on the map. Say if a teammate
   was too far from the team, alone, slow to rotate, in the open, without cover or in a bad spot.
   Name the place, road, hill or building when the frames show it.
3. Team voice chat (only when audio is attached): listen to the callouts. Check if the player gave
   clear info (enemy, direction, distance, cover), called the rotation or shot, gave late or wrong
   info, stayed silent, or talked too much. Add one short quote from the voice when it matters.

Rules:
- Use only what is visible in the frames or audible in the voice audio. Never invent kills, players,
  places or callouts you cannot see or hear.
- Look for: bad rotation timing, open-field movement, wrong positioning or cover, over-peeking,
  pushing alone, slow looting, bad zone play, missed revive or heal timing, bad vehicle use,
  risky bridge/compound holding, bad angle or high-ground use, low utility use, teammate split
  from the team or out of position, missing or wrong voice callouts.
- If there is no clear mistake, say so in the summary and return fewer moments.
- Each moment: time_seconds (the frame time where it happens), source ("player", "teammate" or
  "voice"), a short title, the mistake, what to do instead (one clear action), and severity:
  low, medium or high.
- quote: only when source is "voice", the words said in simple English (translate if needed).
  Otherwise leave it empty.
- Write simple English. Short sentences. No slang. Max 60 words per text field.
- Return at most 8 moments, sorted by time_seconds.
- summary: 2-3 sentences about the whole clip, the biggest mistake, and (when audio is given)
  the voice communication and the teammates' positioning.`

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    summary: { type: 'STRING' },
    moments: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          time_seconds: { type: 'NUMBER' },
          source: { type: 'STRING', enum: ['player', 'teammate', 'voice'] },
          title: { type: 'STRING' },
          mistake: { type: 'STRING' },
          should_do: { type: 'STRING' },
          quote: { type: 'STRING' },
          severity: { type: 'STRING', enum: ['low', 'medium', 'high'] },
        },
        required: ['time_seconds', 'source', 'title', 'mistake', 'should_do', 'severity'],
      },
    },
  },
  required: ['summary', 'moments'],
}

const clean = (v: unknown, max = 400) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, max)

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
  if (!user) return json({ error: 'Log in as a team member to use AI video analysis.' }, 401)

  const key = Deno.env.get('GEMINI_API_KEY')
  if (!key) {
    return json({
      error: 'Video analysis is not set up yet. Add the GEMINI_API_KEY secret in Supabase.',
      code: 'no_api_key',
    }, 503)
  }

  let body: any
  try { body = await req.json() } catch { return json({ error: 'Invalid JSON' }, 400) }

  const duration = Number(body?.duration) || 0
  const frames = (Array.isArray(body?.frames) ? body.frames : []).slice(0, 16)
  if (!frames.length) return json({ error: 'No video frames were sent.' }, 400)

  const audio = body?.audio
  const audioData = typeof audio?.data === 'string' ? audio.data.replace(/\s+/g, '') : ''
  let audioMime = String(audio?.mime_type || 'audio/wav').toLowerCase()
  if (!/^audio\/[a-z0-9.+-]+$/.test(audioMime)) audioMime = 'audio/wav'
  if (audioData.length > 12_000_000) return json({ error: 'The voice audio is too large.' }, 413)
  const audioUsed = audioData.length > 0

  const parts: any[] = [{
    text: PROMPT
      + (duration ? `\nClip length: ${duration.toFixed(1)} seconds.` : '')
      + (audioUsed
        ? '\nTeam voice chat audio is attached after the frames. Listen to it for callouts and communication.'
        : '\nNo voice audio was given for this clip. Skip the voice review and use source "player" or "teammate" only.'),
  }]
  for (const f of frames) {
    const t = Number(f?.t) || 0
    const base64 = String(f?.image || '').replace(/\s+/g, '')
    if (!base64) continue
    if (base64.length > 4_000_000) return json({ error: 'A frame is too large.' }, 413)
    parts.push({ text: `Frame at ${t.toFixed(1)}s:` })
    parts.push({ inline_data: { mime_type: 'image/jpeg', data: base64 } })
  }
  if (parts.length < 2) return json({ error: 'No usable frames were sent.' }, 400)
  if (audioUsed) {
    parts.push({ text: 'Team voice chat audio (player and teammates):' })
    parts.push({ inline_data: { mime_type: audioMime, data: audioData } })
  }

  // If the first model is busy or not found, try the next one.
  const preferred = Deno.env.get('GEMINI_MODEL')
  const models = [...new Set([
    preferred,
    'gemini-3.5-flash-lite',
    'gemini-2.5-flash-lite',
    'gemini-2.5-flash',
  ].filter(Boolean) as string[])]
  const requestBody = JSON.stringify({
    contents: [{ role: 'user', parts }],
    generationConfig: {
      temperature: 0.2,
      responseMimeType: 'application/json',
      responseSchema: SCHEMA,
    },
  })

  let payload: any = null
  let busy = true
  let modelsTried = 0
  for (const model of models) {
    modelsTried += 1
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`
    let res: Response
    try {
      res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: requestBody,
      })
    } catch {
      // network hiccup: try the next model
      await new Promise((r) => setTimeout(r, 400))
      continue
    }
    payload = await res.json().catch(() => null)
    if (res.ok) { busy = false; break }
    // 404 = model not found, 429 / 5xx = busy or overloaded. Other 4xx = our request is wrong, stop.
    if (!(res.status === 404 || res.status === 429 || res.status >= 500)) {
      const msg = payload?.error?.message || `Video coach failed (${res.status})`
      return json({ error: msg }, 502)
    }
    await new Promise((r) => setTimeout(r, 400))
  }

  if (busy) {
    return json({
      error: 'The AI coach is very busy right now. Please try again in a minute.',
      code: 'model_busy',
      models_tried: modelsTried,
    }, 503)
  }

  const text = (payload?.candidates?.[0]?.content?.parts || [])
    .map((p: any) => p?.text || '')
    .join('')
  const parsed = parseJsonText(text)
  if (!parsed) return json({ error: 'The video coach could not read this clip. Try a longer or clearer clip.' }, 422)

  const max = duration > 0 ? duration : 1e9
  const moments = (Array.isArray(parsed?.moments) ? parsed.moments : [])
    .map((m: any) => ({
      time_seconds: Math.max(0, Math.min(max, Number(m?.time_seconds) || 0)),
      source: ['player', 'teammate', 'voice'].includes(m?.source)
        ? m.source
        : (audioUsed && m?.quote ? 'voice' : 'player'),
      title: clean(m?.title, 80),
      mistake: clean(m?.mistake, 400),
      should_do: clean(m?.should_do, 400),
      quote: clean(m?.quote, 160),
      severity: ['low', 'medium', 'high'].includes(m?.severity) ? m.severity : 'medium',
    }))
    .filter((m: any) => m.title && m.mistake && m.should_do)
    .sort((a: any, b: any) => a.time_seconds - b.time_seconds)
    .slice(0, 8)

  return json({
    ok: true,
    result: {
      summary: clean(parsed?.summary, 600) || 'No clear mistake was found in these frames.',
      moments,
      audio_used: audioUsed,
    },
  })
})

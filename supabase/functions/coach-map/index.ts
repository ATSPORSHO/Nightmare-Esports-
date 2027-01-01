// Edge function: coach-map
// A coach reads a map plan (drops, rotations, zones, flight path) drawn on the
// coaching canvas and gives help: flight path guide, zone rotation, possible
// outcomes, other teams' drop analysis and the best option for our team.
//
// Deploy:  supabase functions deploy coach-map
// Secret:  GEMINI_API_KEY (already used by analyze-video)
// Optional: GEMINI_MODEL (default gemini-3.5-flash-lite)
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const BASE = `You are a PUBG Mobile / BGMI esports strategy coach.
You get a plan that a team drew on a square tactical map.
The map uses 0 to 100 coordinates on both axes:
- x goes left to right (west to east). y goes top to bottom (north to south).
- (0,0) is the north-west corner, (50,50) is the middle of the map, (100,100) is the south-east corner.
- A flight path is the plane line. Start is where the plane enters the map. End is where it leaves (arrow head).
  Teams that land near the start of the flight path land early. Teams that land far from the flight line reach the ground later.
- A drop is where a team lands. A team can have more than one drop (split drop).
- Rotation points are the order the team moves, from the first point to the last point.
- A zone circle has a center (x, y) and a radius. Radius 10 is about 1/5 of the map width.
- A pencil line is a note the team drew.
Rules:
- Use only the data given. If data is missing, say what is missing.
- Never invent real place names, road names or building names. Describe areas by direction (north-west, centre, south edge),
  distance from the flight path, distance to the zone and the other drops, and general cover types
  (compound, ridge, tree line, open field, road, water).
- Write simple English. Short sentences. No slang. Max 60 words for each text field.`

const HELP_PROMPT = BASE + `
Task: help OUR team ("ourTeam") with the whole plan.
1. flight_guide: how the flight path is (which side of the map it crosses) and what our team should do on the plane and at the drop:
   when to jump, which drop to pick, where to land on it, what to watch first.
2. zone_plan: how the zones are placed and how our team should rotate for each zone. Include when to start moving, which side to hold, where to avoid.
3. steps: 3 to 6 short steps in order (phase, action, why) from drop to final zone.
4. team_reads: for each other team that has drops, its drop and threat. Leave empty when no other team data is given.
5. outcomes: 3 to 5 possible outcomes if our team follows the plan or if it changes, with chance and if it is good for us.
6. best_option: the single best plan for our team and why.
7. do_now: 3 to 5 short checklist items to do now.`

const TEAMS_PROMPT = BASE + `
Task: tournament plan analysis. Our team is "ourTeam". Other teams have other team names in drops/rotations.
1. team_reads: read each other team: where it drops, its likely first rotation, and the threat to us (low, medium, high).
2. outcomes: 3 to 6 possible outcomes (for example: early fight at our drop, third party, safe rotation, contested zone).
   For each: scenario, chance, what_happens, good_for_us.
3. best_option: which option is best for our team and why. Compare the options.
4. flight_guide: how the flight path changes the drop order of the other teams and us, and what to do.
5. zone_plan: how to use the zone for our team against the other teams in the plan.
6. steps: 3 to 6 short steps in order for our team.
7. do_now: 3 to 5 short checklist items.`

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    summary: { type: 'STRING' },
    flight_guide: { type: 'STRING' },
    zone_plan: { type: 'STRING' },
    steps: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          phase: { type: 'STRING' },
          action: { type: 'STRING' },
          why: { type: 'STRING' },
        },
        required: ['phase', 'action'],
      },
    },
    team_reads: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          team: { type: 'STRING' },
          read: { type: 'STRING' },
          threat: { type: 'STRING', enum: ['low', 'medium', 'high'] },
        },
        required: ['team', 'read', 'threat'],
      },
    },
    outcomes: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          scenario: { type: 'STRING' },
          chance: { type: 'STRING', enum: ['low', 'medium', 'high'] },
          what_happens: { type: 'STRING' },
          good_for_us: { type: 'BOOLEAN' },
        },
        required: ['scenario', 'chance', 'what_happens', 'good_for_us'],
      },
    },
    best_option: { type: 'STRING' },
    do_now: { type: 'ARRAY', items: { type: 'STRING' } },
  },
  required: ['summary', 'flight_guide', 'zone_plan', 'steps', 'outcomes', 'best_option', 'do_now'],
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

const num = (v: unknown, min = 0, max = 100) => {
  const n = Number(v)
  return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n * 10) / 10)) : null
}

const pt = (p: any) => {
  if (!p) return null
  const x = num(p.x)
  const y = num(p.y)
  return x === null || y === null ? null : { x, y }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })

  const url = Deno.env.get('SUPABASE_URL')!
  const anon = Deno.env.get('SUPABASE_ANON_KEY')!
  const userClient = createClient(url, anon, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  })
  const { data: { user } } = await userClient.auth.getUser()
  if (!user) return json({ error: 'Log in as a team member to use the AI map coach.' }, 401)

  const key = Deno.env.get('GEMINI_API_KEY')
  if (!key) {
    return json({
      error: 'The map coach is not set up yet. Add the GEMINI_API_KEY secret in Supabase.',
      code: 'no_api_key',
    }, 503)
  }

  let body: any
  try { body = await req.json() } catch { return json({ error: 'Invalid JSON' }, 400) }

  const action = body?.action === 'teams' ? 'teams' : 'help'
  const plan = body?.plan === 'individual' ? 'individual' : 'tournament'
  const mapName = clean(body?.map, 40) || 'the map'
  const ourTeam = clean(body?.ourTeam, 60) || 'Our team'

  const flightPts = (Array.isArray(body?.flight) ? body.flight : []).map(pt).filter(Boolean).slice(0, 12)
  const drops = (Array.isArray(body?.drops) ? body.drops : []).slice(0, 60).map((d: any) => {
    const p = pt(d)
    return p ? { team: clean(d.team, 60) || ourTeam, x: p.x, y: p.y } : null
  }).filter(Boolean)
  const rotations = (Array.isArray(body?.rotations) ? body.rotations : []).slice(0, 20).map((r: any) => ({
    team: clean(r?.team, 60) || ourTeam,
    points: (Array.isArray(r?.points) ? r.points : []).map(pt).filter(Boolean).slice(0, 30),
  })).filter((r: any) => r.points.length)
  const zones = (Array.isArray(body?.zones) ? body.zones : []).slice(0, 12).map((z: any) => {
    const p = pt(z)
    const radius = num(z?.radius, 1, 100)
    return p && radius !== null ? { x: p.x, y: p.y, radius } : null
  }).filter(Boolean)
  const pencil = (Array.isArray(body?.notes) ? body.notes : []).slice(0, 12).map((n: any) =>
    (Array.isArray(n?.points) ? n.points : []).map(pt).filter(Boolean).slice(0, 40)
  ).filter((p: any[]) => p.length > 1)

  if (!drops.length && !rotations.length && !zones.length && !flightPts.length) {
    return json({ error: 'Add at least one drop, rotation, zone or flight path on the map first.' }, 400)
  }

  const data = {
    map: mapName,
    plan,
    ourTeam,
    flight_path: flightPts.length >= 2 ? { start: flightPts[0], end: flightPts[flightPts.length - 1] } : null,
    drops,
    rotations,
    zones,
    notes: pencil,
  }

  const prompt = (action === 'teams' ? TEAMS_PROMPT : HELP_PROMPT)
    + (plan === 'individual' ? '\nThis is our team\'s individual rotation plan. Only our team has markers.' : '')
    + (action === 'help' && plan === 'tournament' ? '\nAlso read the drops of the other teams in the data.' : '')
    + '\n\nMAP PLAN DATA (JSON):\n' + JSON.stringify(data)

  // If the first model is busy or not found, try the next one.
  const preferred = Deno.env.get('GEMINI_MODEL')
  const models = [...new Set([
    preferred,
    'gemini-3.5-flash-lite',
    'gemini-2.5-flash-lite',
    'gemini-2.5-flash',
  ].filter(Boolean) as string[])]
  const requestBody = JSON.stringify({
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.3,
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
      await new Promise((r) => setTimeout(r, 400))
      continue
    }
    payload = await res.json().catch(() => null)
    if (res.ok) { busy = false; break }
    if (!(res.status === 404 || res.status === 429 || res.status >= 500)) {
      const msg = payload?.error?.message || `Map coach failed (${res.status})`
      return json({ error: msg }, 502)
    }
    await new Promise((r) => setTimeout(r, 400))
  }

  if (busy) {
    return json({
      error: 'The AI coach is very busy right now. Please try again in a minute.',
      code: 'model_busy',
    }, 503)
  }

  const text = (payload?.candidates?.[0]?.content?.parts || [])
    .map((p: any) => p?.text || '')
    .join('')
  const parsed = parseJsonText(text)
  if (!parsed) return json({ error: 'The map coach could not read this plan. Try again.' }, 422)

  const pick = (v: unknown) => (['low', 'medium', 'high'].includes(String(v)) ? String(v) : 'medium')

  return json({
    ok: true,
    result: {
      summary: clean(parsed?.summary, 600),
      flight_guide: clean(parsed?.flight_guide, 600),
      zone_plan: clean(parsed?.zone_plan, 600),
      steps: (Array.isArray(parsed?.steps) ? parsed.steps : []).slice(0, 8).map((s: any) => ({
        phase: clean(s?.phase, 60),
        action: clean(s?.action, 400),
        why: clean(s?.why, 300),
      })).filter((s: any) => s.phase && s.action),
      team_reads: (Array.isArray(parsed?.team_reads) ? parsed.team_reads : []).slice(0, 12).map((t: any) => ({
        team: clean(t?.team, 60),
        read: clean(t?.read, 400),
        threat: pick(t?.threat),
      })).filter((t: any) => t.team && t.read),
      outcomes: (Array.isArray(parsed?.outcomes) ? parsed.outcomes : []).slice(0, 8).map((o: any) => ({
        scenario: clean(o?.scenario, 100),
        chance: pick(o?.chance),
        what_happens: clean(o?.what_happens, 400),
        good_for_us: Boolean(o?.good_for_us),
      })).filter((o: any) => o.scenario && o.what_happens),
      best_option: clean(parsed?.best_option, 600),
      do_now: (Array.isArray(parsed?.do_now) ? parsed.do_now : []).slice(0, 8).map((x: unknown) => clean(x, 240)).filter(Boolean),
    },
  })
})

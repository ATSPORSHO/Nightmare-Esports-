// Edge function: send-whatsapp
// Sends individual WhatsApp messages through GREEN-API (linked WhatsApp device).
// Admin only. Secrets: GREEN_API_ID, GREEN_API_TOKEN
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

/**
 * Any country. Returns the number in international format (digits only, no "+").
 * Bangladesh local numbers can be written without the country code:
 * "01845387054" -> "8801845387054", "+880 01601118615" -> "8801601118615".
 * Other countries need the country code: "+351 912 345 678" -> "351912345678".
 */
export function normalizePhone(raw: unknown) {
  let d = String(raw ?? '').replace(/\D/g, '')
  if (d.startsWith('00')) d = d.slice(2)
  if (d.startsWith('8800')) d = '880' + d.slice(4)
  else if (d.length === 11 && /^01\d{9}$/.test(d)) d = '88' + d
  else if (d.length === 10 && /^1\d{9}$/.test(d)) d = '880' + d
  // ITU E.164: country code + subscriber, 8 to 15 digits, never starts with 0
  return /^[1-9]\d{7,14}$/.test(d) ? d : ''
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })

  const url = Deno.env.get('SUPABASE_URL')!
  const anon = Deno.env.get('SUPABASE_ANON_KEY')!
  const userClient = createClient(url, anon, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  })
  const { data: { user } } = await userClient.auth.getUser()
  if (!user) return json({ error: 'Not signed in' }, 401)

  const { data: prof } = await userClient.from('profiles').select('role').eq('id', user.id).maybeSingle()
  if (prof?.role !== 'admin') return json({ error: 'Only an admin can send WhatsApp messages.' }, 403)

  const id = Deno.env.get('GREEN_API_ID')
  const token = Deno.env.get('GREEN_API_TOKEN')
  if (!id || !token) {
    return json({
      error: 'WhatsApp is not set up yet. Add GREEN_API_ID and GREEN_API_TOKEN in Supabase Edge Functions → Secrets.',
      code: 'no_whatsapp_keys',
    }, 503)
  }

  let body: any
  try { body = await req.json() } catch { return json({ error: 'Invalid JSON' }, 400) }

  const api = `https://api.green-api.com/waInstance${encodeURIComponent(id)}`
  const greenGet = async (method: string) => {
    const r = await fetch(`${api}/${method}/${encodeURIComponent(token)}`)
    const d = await r.json().catch(() => null)
    return { status: r.status, data: d }
  }
  // The WhatsApp number that is linked to GREEN-API (the sender)
  const linkedNumber = async () => {
    try {
      const s = await greenGet('getSettings')
      return String(s.data?.wid ?? '').split('@')[0].replace(/\D/g, '')
    } catch { return '' }
  }

  // Connection check: is the linked WhatsApp still authorized?
  if (body?.action === 'status') {
    const [st, linked] = await Promise.all([greenGet('getStateInstance'), linkedNumber()])
    return json({
      ok: true,
      state: st.data?.stateInstance || `unknown (${st.status})`,
      linked,
    })
  }

  const message = String(body?.message ?? '').trim()
  if (!message) return json({ error: 'Write a message first.' }, 400)
  if (message.length > 3500) return json({ error: 'Message is too long. Keep it under 3500 characters.' }, 400)

  const recipients = (Array.isArray(body?.recipients) ? body.recipients : []).slice(0, 80)
  if (!recipients.length) return json({ error: 'Pick at least one player.' }, 400)

  const self = await linkedNumber()
  const seen = new Set<string>()
  const results: { phone: string; name: string; ok: boolean; error?: string }[] = []
  let sent = 0
  let failed = 0

  for (const r of recipients) {
    const name = String(r?.name ?? '').trim().slice(0, 60)
    const phone = normalizePhone(r?.phone)
    if (!phone) {
      failed += 1
      results.push({ phone: String(r?.phone ?? ''), name, ok: false, error: 'Invalid phone number' })
      continue
    }
    if (self && phone === self) {
      failed += 1
      results.push({ phone, name, ok: false, error: 'This is the linked WhatsApp number (the sender). WhatsApp does not deliver a message to its own number. Use another number.' })
      continue
    }
    if (seen.has(phone)) continue
    seen.add(phone)

    const text = message.replace(/\{name\}/gi, name || 'Player')
    try {
      const res = await fetch(`${api}/sendMessage/${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chatId: `${phone}@c.us`, message: text }),
      })
      const data = await res.json().catch(() => null)
      if (res.ok && data?.idMessage) {
        sent += 1
        results.push({ phone, name, ok: true })
      } else {
        failed += 1
        results.push({ phone, name, ok: false, error: data?.message || data?.error || `Green API error (${res.status})` })
      }
    } catch (e) {
      failed += 1
      results.push({ phone, name, ok: false, error: String((e as any)?.message || e) })
    }
    // small pause so WhatsApp does not see a burst of messages
    await sleep(1200)
  }

  return json({ ok: true, sent, failed, linked: self, results })
})

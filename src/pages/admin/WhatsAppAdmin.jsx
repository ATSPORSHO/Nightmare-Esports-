import { useMemo, useState } from 'react'
import { Send, MessageCircle, CalendarClock, Trophy, Users } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useData } from '../../lib/hooks'
import { todayStr } from '../../lib/format'
import { Card, Empty, ErrorBox, Spinner } from '../../components/ui'

/** Same rule as the edge function. Any country works when the country code is there. */
function normalizePhone(raw) {
  let d = String(raw ?? '').replace(/\D/g, '')
  if (d.startsWith('00')) d = d.slice(2)
  if (d.startsWith('8800')) d = '880' + d.slice(4)
  else if (d.length === 11 && /^01\d{9}$/.test(d)) d = '88' + d
  else if (d.length === 10 && /^1\d{9}$/.test(d)) d = '880' + d
  return /^[1-9]\d{7,14}$/.test(d) ? d : ''
}

export default function WhatsAppAdmin() {
  const { data: players, loading, error } = useData(() =>
    supabase.from('profiles').select('id, ign, full_name, phone, status, lineup_id, sort_order')
      .eq('role', 'player').neq('status', 'inactive').order('sort_order').order('created_at'))
  const rows = players || []

  const [picked, setPicked] = useState({}) // id -> true (empty = all)
  const [message, setMessage] = useState('')
  const [testPhone, setTestPhone] = useState('')
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const [result, setResult] = useState(null)
  const [conn, setConn] = useState(null)

  const chosen = useMemo(() => {
    const ids = Object.keys(picked).filter((k) => picked[k])
    const list = ids.length ? rows.filter((r) => picked[r.id]) : rows
    return list
  }, [picked, rows])

  const toggle = (id) => setPicked((p) => ({ ...p, [id]: !p[id] }))
  const allPicked = Object.keys(picked).filter((k) => picked[k]).length === 0

  const fillUpcoming = async () => {
    setErr('')
    const today = todayStr()
    const { data } = await supabase.from('match_schedule').select('*')
      .gte('match_date', today).order('match_date').order('match_time').limit(1)
    const m = data?.[0]
    if (!m) return setErr('No upcoming match found in the match schedule.')
    const date = new Date(m.match_date + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
    const time = String(m.match_time || '').slice(0, 5)
    setMessage([
      '📢 Nightmare Esports — Upcoming Match',
      `🏆 ${m.tournament}${m.stage ? ' · ' + m.stage : ''}`,
      `📅 ${date}${time ? ' · ' + time : ''}`,
      m.map ? `🗺 Map: ${m.map}` : '',
      m.notes ? `📝 ${m.notes}` : '',
      '',
      '{name}, time মতো ready thako! 🔥',
    ].filter((x) => x !== '').join('\n'))
  }

  const fillResult = async () => {
    setErr('')
    const { data } = await supabase.from('matches').select('*').order('played_on', { ascending: false }).limit(1)
    const m = data?.[0]
    if (!m) return setErr('No match result found yet.')
    setMessage([
      '🏆 Nightmare Esports — Match Result',
      `🏆 ${m.tournament || 'Scrims'}${m.map ? ' · ' + m.map : ''}`,
      m.placement ? `📍 Placement: #${m.placement}` : '',
      `🔫 Kills: ${m.kills}  ·  ⭐ Points: ${m.points}`,
      '',
      'Well played team! 💪',
    ].filter((x) => x !== '').join('\n'))
  }

  const invoke = async (recipients, text, kind) => {
    setBusy(kind); setErr(''); setResult(null)
    const { data, error: e } = await supabase.functions.invoke('send-whatsapp', {
      body: { message: text, recipients },
    })
    setBusy('')
    if (e) {
      let msg = e.message || 'Could not send the message.'
      try {
        const ctx = e.context
        if (ctx && typeof ctx.json === 'function') { const j = await ctx.json(); if (j?.error) msg = j.error }
      } catch { /* keep the generic message */ }
      if (/Failed to send a request|Failed to fetch/i.test(msg)) msg = 'WhatsApp sender is not available yet. Ask the admin to deploy the send-whatsapp function.'
      return setErr(msg)
    }
    if (!data?.ok) return setErr(data?.error || 'Could not send the message.')
    setResult(data)
  }

  const sendAll = (e) => {
    e.preventDefault()
    if (!message.trim()) return setErr('Write a message first.')
    if (!chosen.length) return setErr('Pick at least one player.')
    const bad = chosen.filter((r) => !normalizePhone(r.phone))
    if (bad.length) {
      if (!window.confirm(`${bad.length} player(s) have no valid phone number and will be skipped. Send to the rest?`)) return
    }
    if (!window.confirm(`Send this message individually to ${chosen.length} player(s) on WhatsApp?`)) return
    invoke(chosen.map((r) => ({ name: r.ign || r.full_name, phone: r.phone })), message, 'send')
  }

  const sendTest = () => {
    if (!message.trim()) return setErr('Write a message first.')
    const phone = normalizePhone(testPhone)
    if (!phone) return setErr('Enter a valid phone number with the country code (for example +351912345678 or 01845387054).')
    if (conn?.linked && conn.linked === phone) return setErr(`This is the linked WhatsApp number (${conn.linked}). WhatsApp does not deliver a message to its own number. Test with another number.`)
    invoke([{ name: 'Test', phone: testPhone }], message, 'test')
  }

  const checkConnection = async () => {
    setBusy('status'); setErr(''); setConn(null)
    const { data, error: e } = await supabase.functions.invoke('send-whatsapp', { body: { action: 'status' } })
    setBusy('')
    if (e || !data?.ok) return setErr(e?.message || data?.error || 'Could not check the WhatsApp connection.')
    setConn(data)
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
      <Card title="Send WhatsApp Notice" icon={MessageCircle} className="min-w-0">
        <form onSubmit={sendAll} className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-ghost btn-sm" onClick={fillUpcoming}><CalendarClock size={14} /> Upcoming match</button>
            <button type="button" className="btn-ghost btn-sm" onClick={fillResult}><Trophy size={14} /> Latest result</button>
          </div>
          <div>
            <div className="label">Message (use {'{name}'} where the player's IGN should go)</div>
            <textarea
              className="input min-h-[170px] w-full"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={'📢 Nightmare Esports — Upcoming Match\n🏆 PMPL · Day 1\n📅 Today · 8:00 PM\n\n{name}, ready thako!'}
            />
            <div className="mt-1 text-[11px] text-slate-500">{message.length} / 3500 characters</div>
          </div>
          <ErrorBox>{err}</ErrorBox>
          {result && (
            <div className="rounded-lg border border-ink-700 p-3 text-sm">
              <div className="font-semibold text-white">Sent: {result.sent} · Failed: {result.failed}</div>
              {result.linked && <div className="text-xs text-slate-400">Sending from WhatsApp number: +{result.linked}</div>}
              {!!result.failed && (
                <ul className="mt-2 space-y-1 text-xs text-red-300">
                  {(result.results || []).filter((r) => !r.ok).map((r, i) => (
                    <li key={i}>{r.name || r.phone} ({r.phone}): {r.error}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-slate-400">Each player gets a separate private message.</div>
            <button className="btn-primary" disabled={!!busy}>
              <Send size={15} /> {busy === 'send' ? 'Sending…' : `Send to ${chosen.length} player(s)`}
            </button>
          </div>
        </form>
      </Card>

      <div className="space-y-4">
        <Card title="Players" icon={Users}>
          {loading ? <Spinner /> : error ? <ErrorBox>{error}</ErrorBox> : !rows.length ? <Empty>No active players found.</Empty> : (
            <>
              <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
                <span>{allPicked ? 'All players selected' : `${chosen.length} selected`}</span>
                <button type="button" className="text-red-300 hover:text-red-200" onClick={() => setPicked({})}>Select all</button>
              </div>
              <ul className="max-h-[340px] space-y-1 overflow-y-auto">
                {rows.map((p) => {
                  const on = allPicked || !!picked[p.id]
                  const ok = !!normalizePhone(p.phone)
                  return (
                    <li key={p.id}>
                      <label className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-ink-800">
                        <input type="checkbox" checked={on} onChange={() => toggle(p.id)} className="h-4 w-4 accent-[rgb(var(--accent))]" />
                        <span className="min-w-0 flex-1 truncate font-medium text-white">{p.ign || p.full_name}</span>
                        <span className={`text-[11px] ${ok ? 'text-slate-500' : 'text-red-400'}`}>{ok ? p.phone : 'no valid number'}</span>
                      </label>
                    </li>
                  )
                })}
              </ul>
            </>
          )}
        </Card>

        <Card title="Test message" icon={Send}>
          <div className="space-y-2">
            <div className="label">Send the message above to one number first</div>
            <input className="input w-full" value={testPhone} onChange={(e) => setTestPhone(e.target.value)} placeholder="+351912345678 or 01845387054" />
            <div className="text-[11px] text-slate-500">Any country: start with the country code (for example +351, +44, +91, +880).</div>
            <button type="button" className="btn-ghost w-full" disabled={!!busy} onClick={checkConnection}>
              {busy === 'status' ? 'Checking…' : 'Check WhatsApp connection'}
            </button>
            {conn && (
              <div className="rounded-lg border border-ink-700 p-2 text-xs">
                <div>Status: <span className={conn.state === 'authorized' ? 'text-green-300' : 'text-red-300'}>{conn.state}</span></div>
                {conn.linked && <div className="text-slate-400">Linked number (sender): +{conn.linked}</div>}
                {conn.linked && <div className="text-slate-500">Do not send the test to this number. WhatsApp does not deliver a message to the same number that sends it.</div>}
              </div>
            )}
            <button type="button" className="btn-ghost w-full" disabled={!!busy} onClick={sendTest}>
              {busy === 'test' ? 'Sending…' : 'Send test to this number'}
            </button>
          </div>
        </Card>
      </div>
    </div>
  )
}

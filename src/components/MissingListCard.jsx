import { useEffect, useMemo, useState } from 'react'
import { Plus, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useData } from '../lib/hooks'
import { submittedMatches, missingMatches } from '../lib/submissions'
import { Card, ErrorBox, Spinner } from './ui'

const DAY = 24 * 60 * 60 * 1000

function sessionLabel(s) {
  return [s.tournament, s.stage, s.match_date, String(s.match_time || '').slice(0, 5)].filter(Boolean).join(' · ')
}

function utcDate() {
  return new Date().toISOString().slice(0, 10)
}

function msToNextUtcMidnight() {
  const now = new Date()
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0, 0)
  return Math.max(1000, next - now.getTime()) + 1000
}

/**
 * Past sessions (before today, UTC) from the last 14 days that have no submission or missing matches.
 * The list refreshes by itself every day at 00:00 UTC.
 * Admin sees an input to add names; players see it read-only (editable = false).
 */
export default function MissingListCard({ editable = true }) {
  const [today, setToday] = useState(utcDate)
  useEffect(() => {
    const t = setTimeout(() => setToday(utcDate()), msToNextUtcMidnight())
    return () => clearTimeout(t)
  }, [today])

  const schedule = useData(() => supabase.from('match_schedule').select('*').order('match_date', { ascending: false }).order('match_time', { ascending: false }).limit(40), [today])
  const subs = useData(() => supabase.from('submissions').select('id, schedule_id, total_matches, extracted, status').eq('kind', 'pubg_screenshot').order('created_at', { ascending: false }).limit(200), [today])
  const names = useData(() => supabase.from('missing_list').select('*').order('created_at', { ascending: true }), [today])
  const [draft, setDraft] = useState({})
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')

  const rows = useMemo(() => {
    const cutoff = new Date(Date.now() - 14 * DAY).toISOString().slice(0, 10)
    const sessions = (schedule.data || []).filter((s) => s.match_date < today && s.match_date >= cutoff)
    const list = (subs.data || []).filter((s) => s.status !== 'deleted')
    return sessions.map((s) => {
      const mine = list.filter((x) => x.schedule_id === s.id)
      const total = Math.max(0, ...mine.map((x) => parseInt(x.total_matches, 10) || 0))
      const have = new Set()
      mine.forEach((x) => submittedMatches(x).forEach((n) => have.add(n)))
      const missing = total > 0 ? missingMatches({ total_matches: total, extracted: { images: [...have].map((n) => ({ match_no: n })) } }) : []
      const myNames = (names.data || []).filter((n) => n.schedule_id === s.id)
      return { s, submitted: mine.length > 0, total, missing, names: myNames }
    }).filter((r) => !r.submitted || r.missing.length > 0)
  }, [schedule.data, subs.data, names.data, today])

  const addName = async (row) => {
    const name = String(draft[row.s.id] || '').trim()
    if (!name) return
    setBusy(row.s.id); setErr('')
    const { error } = await supabase.from('missing_list').insert({
      schedule_id: row.s.id, tournament: row.s.tournament || '', session: sessionLabel(row.s), name: name.slice(0, 80),
    })
    setBusy('')
    if (error) return setErr(/missing_list|schema cache/i.test(error.message) ? 'The missing_list table is missing in the database. Run supabase/missing-list.sql once in Supabase (SQL Editor), then try again.' : error.message)
    setDraft((d) => ({ ...d, [row.s.id]: '' }))
    names.reload()
  }

  const removeName = async (n) => {
    await supabase.from('missing_list').delete().eq('id', n.id)
    names.reload()
  }

  const loading = schedule.loading || subs.loading || names.loading

  return (
    <Card title="Missing screenshots list" className={editable ? 'mb-6' : ''}>
      <p className="mb-3 text-xs text-slate-400">
        Past matches from the last 14 days that have missing screenshots. Updates every day at 12:00 AM (UTC).
        {editable ? ' Add the names of players or teams who did not submit.' : ''}
      </p>
      <ErrorBox>{err || schedule.error?.message || subs.error?.message || names.error?.message}</ErrorBox>
      {loading ? <Spinner /> : !rows.length ? (
        <div className="py-4 text-center text-sm text-slate-500">No missing screenshots right now.</div>
      ) : (
        <div className="space-y-3">
          {rows.map((row) => (
            <div key={row.s.id} className="rounded-lg border border-red-500/40 bg-red-500/10 p-3">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-semibold text-white">{sessionLabel(row.s)}</span>
                {row.submitted ? (
                  <>
                    <span className="text-red-200">Missing screenshots: {row.missing.map((n) => `Match ${n}`).join(', ')}</span>
                    <span className="text-xs text-red-300/80">· {row.total - row.missing.length} of {row.total} submitted</span>
                  </>
                ) : (
                  <span className="text-red-200">No screenshots submitted</span>
                )}
              </div>
              {(row.names.length > 0 || editable) && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {row.names.map((n) => (
                    <span key={n.id} className="inline-flex items-center gap-1 rounded-full border border-red-400/50 bg-ink-950/60 px-2 py-1 text-xs text-red-100">
                      {n.name}
                      {editable && (
                        <button onClick={() => removeName(n)} className="text-red-300 hover:text-white" title="Remove name"><X size={12} /></button>
                      )}
                    </span>
                  ))}
                  {editable && (
                    <>
                      <input
                        className="input h-8 w-44 py-1 text-xs"
                        placeholder="Add name (player / team)"
                        value={draft[row.s.id] || ''}
                        onChange={(e) => setDraft((d) => ({ ...d, [row.s.id]: e.target.value }))}
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addName(row) } }}
                      />
                      <button type="button" className="btn-primary btn-sm" disabled={busy === row.s.id || !String(draft[row.s.id] || '').trim()} onClick={() => addName(row)}>
                        <Plus size={13} /> Add
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </Card>
  )
}

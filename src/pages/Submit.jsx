import { useMemo, useRef, useState } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import { ImagePlus, X, CheckCircle2, RotateCw, Plus, Trash2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { useSettings } from '../context/SettingsContext'
import { useData } from '../lib/hooks'
import { timeAgo } from '../lib/format'
import { readScreenshot, emptyPlayer, emptyImageResult } from '../lib/analyzeScreenshot'
import { Card, ErrorBox, Field, PageHeader } from '../components/ui'

const KINDS = {
  screenshot: {
    kind: 'pubg_screenshot',
    title: 'Analyze PUBG Screenshot',
    subtitle: 'Pick the match from the schedule, upload your match result screenshots, and check the numbers that are read from them.',
    noteLabel: 'Note (optional)',
  },
  training: {
    kind: 'training_screenshot',
    title: 'Add Training Screenshot',
    subtitle: 'Upload all your screenshots from today\'s training. They are saved straight into the admin panel.',
    noteLabel: 'Session name (optional)',
  },
}

const OTHER = '__other__'
const MAX_FILES = 12
const MAX_MB = 10

const toInt = (v) => {
  const n = parseInt(String(v ?? '').replace(/[^0-9-]/g, ''), 10)
  return Number.isFinite(n) ? n : 0
}
const toNum = (v) => {
  const n = parseFloat(String(v ?? '').replace(',', '.').replace(/[^0-9.-]/g, ''))
  return Number.isFinite(n) ? n : 0
}
const toIntOrNull = (v) => {
  if (v === '' || v === null || v === undefined) return null
  const n = parseInt(String(v).replace(/[^0-9]/g, ''), 10)
  return Number.isFinite(n) ? n : null
}

const fmtSchedule = (m) => {
  const date = m.match_date
    ? new Date(m.match_date + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
    : ''
  const time = String(m.match_time || '').slice(0, 5)
  return [date, time, m.stage, m.map].filter(Boolean).join(' · ')
}

export default function Submit() {
  const { kind: param } = useParams()
  const cfg = KINDS[param]
  const isPubg = cfg?.kind === 'pubg_screenshot'
  const { session } = useAuth()
  const { settings } = useSettings()
  const input = useRef(null)
  const [files, setFiles] = useState([])
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [done, setDone] = useState(false)
  // match selection (PUBG screenshots only)
  const [tournament, setTournament] = useState('')
  const [scheduleId, setScheduleId] = useState('')
  const [manualTournament, setManualTournament] = useState('')
  const [manualSession, setManualSession] = useState('')
  const [totalMatches, setTotalMatches] = useState('')

  const mine = useData(() => cfg
    ? supabase.from('submissions').select('*').eq('user_id', session.user.id).eq('kind', cfg.kind).order('created_at', { ascending: false }).limit(8)
    : Promise.resolve({ data: [] }), [param])

  const schedule = useData(() => isPubg
    ? supabase.from('match_schedule').select('*').order('match_date', { ascending: false }).order('match_time', { ascending: false })
    : Promise.resolve({ data: [] }), [param])

  // sessions that already have a result submission are closed automatically
  const closed = useData(() => isPubg
    ? supabase.rpc('closed_schedules')
    : Promise.resolve({ data: [] }), [param])

  const scheduleRows = schedule.data || []
  const closedIds = useMemo(() => new Set(closed.data || []), [closed.data])
  const todayTeam = new Intl.DateTimeFormat('en-CA', { timeZone: settings.timezone }).format(new Date())
  // only today's (running) and future matches are open for submission
  const openRows = useMemo(
    () => scheduleRows.filter((r) => r.match_date >= todayTeam && !closedIds.has(r.id)),
    [schedule.data, closedIds, todayTeam]
  )
  const closedCount = useMemo(
    () => scheduleRows.filter((r) => r.match_date >= todayTeam && closedIds.has(r.id)).length,
    [schedule.data, closedIds, todayTeam]
  )
  const tournaments = useMemo(() => [...new Set(openRows.map((r) => r.tournament).filter(Boolean))], [openRows])
  const selectedTournament = tournament === OTHER
    ? OTHER
    : (tournaments.includes(tournament) ? tournament : (tournaments[0] || OTHER))
  const sessions = useMemo(
    () => openRows.filter((r) => r.tournament === selectedTournament),
    [openRows, selectedTournament]
  )
  const selectedSchedule = sessions.find((s) => s.id === scheduleId) || sessions[0] || null
  const isManual = selectedTournament === OTHER

  if (!cfg) return <Navigate to="/" replace />

  const patchFile = (key, patch) => setFiles((prev) => prev.map((f) => (f.key === key ? { ...f, ...patch } : f)))
  const patchImage = (key, patch) => setFiles((prev) => prev.map((f) => (f.key === key ? { ...f, result: { ...(f.result || emptyImageResult()), ...patch } } : f)))
  const sumKills = (players) => (players || []).reduce((sum, p) => sum + toInt(p.eliminations), 0)
  const patchPlayer = (key, idx, field, value) => setFiles((prev) => prev.map((f) => {
    if (f.key !== key) return f
    const players = ((f.result || emptyImageResult()).players || []).map((p, i) => (i === idx ? { ...p, [field]: value } : p))
    const result = { ...(f.result || emptyImageResult()), players }
    if (field === 'eliminations') result.total_kills = sumKills(players)
    return { ...f, result }
  }))
  const addPlayer = (key) => setFiles((prev) => prev.map((f) => {
    if (f.key !== key) return f
    const result = f.result || emptyImageResult()
    const players = [...(result.players || []), emptyPlayer()]
    return { ...f, result: { ...result, players, total_kills: sumKills(players) } }
  }))
  const removePlayer = (key, idx) => setFiles((prev) => prev.map((f) => {
    if (f.key !== key) return f
    const result = f.result || emptyImageResult()
    const players = (result.players || []).filter((_, i) => i !== idx)
    return { ...f, result: { ...result, players, total_kills: sumKills(players) } }
  }))

  const runAnalyze = async (entries) => {
    for (const entry of entries) {
      try {
        const result = await readScreenshot(entry.file)
        patchFile(entry.key, { status: 'done', error: '', result })
      } catch (e) {
        patchFile(entry.key, { status: 'error', error: e?.message || 'Could not read this screenshot.' })
      }
    }
  }

  const pick = (e) => {
    const list = Array.from(e.target.files || []).filter((f) => f.type.startsWith('image/'))
    const room = Math.max(0, MAX_FILES - files.length)
    const added = list.slice(0, room).map((f) => ({
      key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      file: f,
      preview: URL.createObjectURL(f),
      status: isPubg ? 'reading' : 'done',
      error: '',
      result: null,
    }))
    if (!room && list.length) setErr(`You can upload up to ${MAX_FILES} screenshots at once.`)
    setFiles((prev) => [...prev, ...added])
    setDone(false)
    e.target.value = ''
    if (isPubg && added.length) runAnalyze(added)
  }

  const retryRead = (entry) => {
    patchFile(entry.key, { status: 'reading', error: '' })
    runAnalyze([entry])
  }

  const removeFile = (entry) => {
    setFiles((prev) => prev.filter((f) => f.key !== entry.key))
    try { URL.revokeObjectURL(entry.preview) } catch { /* ignore */ }
  }

  const submit = async (e) => {
    e.preventDefault()
    if (!files.length) return setErr('Choose at least one screenshot.')
    if (files.some((f) => f.file.size > MAX_MB * 1024 * 1024)) return setErr(`Each image must be under ${MAX_MB} MB.`)

    let displayTournament = ''
    let sessionText = ''
    let tm = null
    if (isPubg) {
      displayTournament = isManual ? manualTournament.trim() : selectedTournament
      sessionText = isManual ? manualSession.trim() : (selectedSchedule ? fmtSchedule(selectedSchedule) : '')
      if (!displayTournament) return setErr('Select or type the tournament / scrim name.')
      if (!sessionText) return setErr('Select the session / match from the schedule.')
      tm = parseInt(totalMatches, 10)
      if (!Number.isInteger(tm) || tm < 1) return setErr('Enter the total number of matches in this session.')
      if (files.some((f) => f.status === 'reading')) return setErr('Still reading the screenshots. Please wait a moment and submit again.')
    }

    setBusy(true); setErr('')
    const uid = session.user.id
    const paths = []
    for (const entry of files) {
      const f = entry.file
      const ext = (f.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '')
      const path = `${uid}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`
      const { error } = await supabase.storage.from('submissions').upload(path, f, { contentType: f.type })
      if (error) { setErr(`Upload failed: ${error.message}`); setBusy(false); return }
      paths.push(path)
    }

    const extracted = isPubg ? {
      images: files.map((f) => {
        const r = f.result || emptyImageResult()
        return {
          position: toIntOrNull(r.position),
          total_teams: toIntOrNull(r.total_teams),
          total_kills: toIntOrNull(r.total_kills),
          mode: r.mode || '',
          map: r.map || '',
          players: (r.players || [])
            .filter((p) => String(p.name || '').trim())
            .map((p) => ({
              name: String(p.name).trim().slice(0, 80),
              eliminations: toInt(p.eliminations),
              assists: toInt(p.assists),
              damage: toInt(p.damage),
              survival: String(p.survival || '').trim().slice(0, 20),
              survival_minutes: toNum(p.survival_minutes),
              rating: toNum(p.rating),
            })),
        }
      }),
    } : null

    const payload = {
      kind: cfg.kind,
      file_paths: paths,
      note: note || null,
      ...(isPubg ? {
        schedule_id: isManual ? null : (selectedSchedule?.id || null),
        tournament: displayTournament,
        session: sessionText,
        total_matches: tm,
        extracted,
      } : {}),
    }

    let { error } = await supabase.from('submissions').insert(payload)
    // If the database update file was not run yet, still save the screenshots and put the match info in the note.
    if (error && isPubg && /column|schema cache/i.test(error.message || '')) {
      const summary = [
        note,
        `Tournament: ${displayTournament}`,
        `Session: ${sessionText}`,
        `Total matches: ${tm}`,
      ].filter(Boolean).join(' | ')
      const retry = await supabase.from('submissions').insert({ kind: cfg.kind, file_paths: paths, note: summary })
      error = retry.error
    }

    setBusy(false)
    if (error) return setErr(error.message)
    files.forEach((f) => { try { URL.revokeObjectURL(f.preview) } catch { /* ignore */ } })
    setFiles([]); setNote(''); setTotalMatches(''); setDone(true)
    mine.reload()
    closed.reload()
  }

  const reading = files.some((f) => f.status === 'reading')

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={cfg.title} subtitle={cfg.subtitle} />
      <form onSubmit={submit} className="space-y-4">
        {isPubg && (
          <Card title="Match details">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Tournament / scrim">
                <select className="input" value={selectedTournament} onChange={(e) => { setTournament(e.target.value); setScheduleId('') }}>
                  {tournaments.map((t) => <option key={t} value={t}>{t}</option>)}
                  <option value={OTHER}>Other / not in schedule</option>
                </select>
              </Field>
              {!isManual ? (
                <Field label="Session / match" hint="Today's and future matches only. Closed sessions are hidden.">
                  <select className="input" value={selectedSchedule?.id || ''} onChange={(e) => setScheduleId(e.target.value)}>
                    {sessions.map((s) => <option key={s.id} value={s.id}>{fmtSchedule(s)}</option>)}
                  </select>
                </Field>
              ) : (
                <Field label="Session / match name" hint="For example: Week 2 Day 3">
                  <input className="input" value={manualSession} onChange={(e) => setManualSession(e.target.value)} placeholder="Week 2 Day 3" />
                </Field>
              )}
              {isManual && (
                <Field label="Tournament / scrim name">
                  <input className="input" value={manualTournament} onChange={(e) => setManualTournament(e.target.value)} placeholder="Scrims" />
                </Field>
              )}
              <Field label="Total matches in this session" hint="How many matches were played in this session.">
                <input className="input" type="number" min="1" step="1" value={totalMatches} onChange={(e) => setTotalMatches(e.target.value)} placeholder="6" />
              </Field>
            </div>
            {schedule.loading && <div className="mt-3 text-xs text-slate-500">Loading schedule…</div>}
            {!schedule.loading && !tournaments.length && (
              <div className="mt-3 text-xs text-slate-500">
                {scheduleRows.length
                  ? 'No open sessions right now. Past matches and closed sessions are hidden. Choose “Other / not in schedule” and type the names.'
                  : 'No matches are in the schedule yet. Choose “Other / not in schedule” and type the names.'}
              </div>
            )}
            {!schedule.loading && closedCount > 0 && (
              <div className="mt-2 text-xs text-slate-500">{closedCount} session{closedCount === 1 ? '' : 's'} closed automatically (results already submitted).</div>
            )}
          </Card>
        )}

        <Card>
          <button
            type="button"
            onClick={() => input.current?.click()}
            className="flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed border-ink-600 py-10 text-slate-300 transition hover:border-accent hover:bg-accent/5"
          >
            <ImagePlus size={32} className="text-accent" />
            <span className="font-semibold text-white">Tap to choose screenshots</span>
            <span className="text-xs text-slate-500">Up to {MAX_FILES} images · {MAX_MB} MB each</span>
          </button>
          <input ref={input} type="file" accept="image/*" multiple className="hidden" onChange={pick} />

          {files.length > 0 && (
            <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4">
              {files.map((f) => (
                <div key={f.key} className="group relative aspect-square overflow-hidden rounded-lg border border-ink-600">
                  <img src={f.preview} alt="" className="h-full w-full object-cover" />
                  <button type="button" onClick={() => removeFile(f)}
                    className="absolute right-1 top-1 rounded-full bg-black/70 p-1 text-white"><X size={12} /></button>
                </div>
              ))}
            </div>
          )}
        </Card>

        {isPubg && files.length > 0 && (
          <div className="space-y-3">
            {files.map((f, i) => (
              <Card key={f.key}>
                <div className="mb-3 flex items-center gap-3">
                  <img src={f.preview} alt="" className="h-14 w-24 shrink-0 rounded border border-ink-600 object-cover" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-white">Screenshot {i + 1}</div>
                    <div className="truncate text-xs text-slate-500">{f.file.name}</div>
                    <div className="mt-0.5 text-xs">
                      {f.status === 'reading' && <span className="text-amber-300">Reading screenshot…</span>}
                      {f.status === 'done' && <span className="text-emerald-300">Read OK. Check the numbers and fix anything that is wrong.</span>}
                      {f.status === 'error' && <span className="text-red-300">{f.error}</span>}
                    </div>
                  </div>
                  {f.status === 'error' && (
                    <button type="button" className="btn-ghost btn-sm" onClick={() => retryRead(f)}><RotateCw size={13} /> Try again</button>
                  )}
                </div>

                {(f.status === 'done' || f.status === 'error') && (
                  <div className="space-y-2">
                    {f.result && (
                      <div className="grid gap-2 sm:grid-cols-2">
                        <Field label="Position (#)">
                          <input className="input" type="number" min="1" value={f.result.position ?? ''}
                            onChange={(e) => patchImage(f.key, { position: e.target.value })} placeholder="3" />
                        </Field>
                        <Field label="Total kills" hint="Sum of the Eliminations below. Change it if the game shows a different number.">
                          <input className="input" type="number" min="0" value={f.result.total_kills ?? ''}
                            onChange={(e) => patchImage(f.key, { total_kills: e.target.value })} placeholder="12" />
                        </Field>
                      </div>
                    )}
                    {/* Mobile: one card per player so nothing scrolls sideways */}
                    <div className="space-y-2 sm:hidden">
                      {((f.result?.players) || []).map((p, j) => (
                        <div key={j} className="rounded-lg border border-ink-700 p-2.5">
                          <div className="mb-2 flex items-center gap-2">
                            <span className="shrink-0 text-xs font-semibold text-slate-400">#{j + 1}</span>
                            <input className="input min-w-0 flex-1" value={p.name ?? ''} onChange={(e) => patchPlayer(f.key, j, 'name', e.target.value)} placeholder="nmPlayer" />
                            <button type="button" className="btn-ghost btn-sm shrink-0 text-red-300" onClick={() => removePlayer(f.key, j)} aria-label="Remove player"><Trash2 size={13} /></button>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <Field label="Eliminations"><input className="input w-full" type="number" inputMode="numeric" min="0" value={p.eliminations ?? 0} onChange={(e) => patchPlayer(f.key, j, 'eliminations', e.target.value)} /></Field>
                            <Field label="Assists"><input className="input w-full" type="number" inputMode="numeric" min="0" value={p.assists ?? 0} onChange={(e) => patchPlayer(f.key, j, 'assists', e.target.value)} /></Field>
                            <Field label="Damage"><input className="input w-full" type="number" inputMode="numeric" min="0" value={p.damage ?? 0} onChange={(e) => patchPlayer(f.key, j, 'damage', e.target.value)} /></Field>
                            <Field label="Survived"><input className="input w-full" value={p.survival ?? ''} onChange={(e) => patchPlayer(f.key, j, 'survival', e.target.value)} placeholder="24.0m" /></Field>
                            <Field label="Rating"><input className="input w-full" type="number" inputMode="decimal" step="0.1" value={p.rating ?? 0} onChange={(e) => patchPlayer(f.key, j, 'rating', e.target.value)} /></Field>
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="hidden overflow-x-auto sm:block">
                      <table className="tbl">
                        <thead>
                          <tr>
                            <th>Player name</th><th>Eliminations</th><th>Assists</th><th>Damage</th><th>Survived</th><th>Rating</th><th />
                          </tr>
                        </thead>
                        <tbody>
                          {((f.result?.players) || []).map((p, j) => (
                            <tr key={j}>
                              <td><input className="input min-w-[130px]" value={p.name ?? ''} onChange={(e) => patchPlayer(f.key, j, 'name', e.target.value)} placeholder="nmPlayer" /></td>
                              <td><input className="input w-20" type="number" min="0" value={p.eliminations ?? 0} onChange={(e) => patchPlayer(f.key, j, 'eliminations', e.target.value)} /></td>
                              <td><input className="input w-20" type="number" min="0" value={p.assists ?? 0} onChange={(e) => patchPlayer(f.key, j, 'assists', e.target.value)} /></td>
                              <td><input className="input w-24" type="number" min="0" value={p.damage ?? 0} onChange={(e) => patchPlayer(f.key, j, 'damage', e.target.value)} /></td>
                              <td><input className="input w-24" value={p.survival ?? ''} onChange={(e) => patchPlayer(f.key, j, 'survival', e.target.value)} placeholder="24.0m" /></td>
                              <td><input className="input w-20" type="number" step="0.1" value={p.rating ?? 0} onChange={(e) => patchPlayer(f.key, j, 'rating', e.target.value)} /></td>
                              <td><button type="button" className="btn-ghost btn-sm text-red-300" onClick={() => removePlayer(f.key, j)}><Trash2 size={13} /></button></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <button type="button" className="btn-ghost btn-sm" onClick={() => addPlayer(f.key)}><Plus size={13} /> Add player row</button>
                  </div>
                )}
              </Card>
            ))}
          </div>
        )}

        <Field label={cfg.noteLabel}><input className="input" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <ErrorBox>{err}</ErrorBox>
        {done && (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
            <CheckCircle2 size={18} /> Submitted! Your admin can now see it.
          </div>
        )}
        <button className="btn-primary w-full py-3" disabled={busy || !files.length || reading}>
          {busy ? 'Uploading…' : reading ? 'Reading screenshots…' : `Submit ${files.length || ''} screenshot${files.length === 1 ? '' : 's'}`}
        </button>
      </form>

      {mine.data?.length > 0 && (
        <Card title="Your recent submissions" className="mt-6">
          <ul className="divide-y divide-ink-700/60 text-sm">
            {mine.data.map((s) => (
              <li key={s.id} className="py-2">
                <div className="flex items-center justify-between gap-2">
                  <span>{s.file_paths.length} image{s.file_paths.length === 1 ? '' : 's'}{s.note ? ` · ${s.note}` : ''}</span>
                  <span className="flex items-center gap-2 text-xs text-slate-500">
                    {timeAgo(s.created_at)}
                    <span className={s.status === 'reviewed' ? 'badge-green' : 'badge-amber'}>{s.status === 'reviewed' ? 'Reviewed' : 'Sent'}</span>
                  </span>
                </div>
                {(s.tournament || s.session || s.total_matches) && (
                  <div className="mt-1 flex flex-wrap gap-2 text-xs text-slate-400">
                    {s.tournament && <span className="badge-accent">{s.tournament}</span>}
                    {s.session && <span>{s.session}</span>}
                    {s.total_matches ? <span>· {s.total_matches} match{s.total_matches === 1 ? '' : 'es'} total</span> : null}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}

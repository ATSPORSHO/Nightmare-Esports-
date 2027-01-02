import { useMemo, useRef, useState } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import { CheckCircle2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { useSettings } from '../context/SettingsContext'
import { useData } from '../lib/hooks'
import { readScreenshot, emptyPlayer, emptyImageResult } from '../lib/analyzeScreenshot'
import { toInt, toNum, toIntOrNull, fmtSchedule } from '../lib/submitForm'
import { ErrorBox, Field, PageHeader } from '../components/ui'
import SubmitFileCard from '../components/SubmitFileCard'
import SubmitMatchCard from '../components/SubmitMatchCard'
import SubmitRecentCard from '../components/SubmitRecentCard'
import SubmitUploadCard from '../components/SubmitUploadCard'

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
    const nextNo = files.reduce((m, f) => Math.max(m, toInt(f.match_no)), 0) + 1
    const added = list.slice(0, room).map((f, i) => ({
      key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      file: f,
      preview: URL.createObjectURL(f),
      match_no: String(nextNo + i),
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
      const nums = files.map((f) => toInt(f.match_no))
      if (nums.some((n) => n < 1)) return setErr('Enter a match number for every screenshot.')
      if (nums.some((n) => n > tm)) return setErr(`A match number cannot be more than the total matches (${tm}).`)
      if (new Set(nums).size !== nums.length) return setErr('Two screenshots have the same match number. Change one of them.')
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
          match_no: toIntOrNull(f.match_no),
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
          <SubmitMatchCard
            tournaments={tournaments} selectedTournament={selectedTournament} setTournament={setTournament} setScheduleId={setScheduleId}
            sessions={sessions} selectedSchedule={selectedSchedule} isManual={isManual}
            manualTournament={manualTournament} setManualTournament={setManualTournament}
            manualSession={manualSession} setManualSession={setManualSession}
            totalMatches={totalMatches} setTotalMatches={setTotalMatches}
            schedule={schedule} scheduleRows={scheduleRows} closedCount={closedCount} fmtSchedule={fmtSchedule} OTHER={OTHER} />
        )}

        <SubmitUploadCard input={input} files={files} pick={pick} removeFile={removeFile} maxFiles={MAX_FILES} maxMb={MAX_MB} />

        {isPubg && files.length > 0 && (
          <div className="space-y-3">
            {files.map((f, i) => (
              <SubmitFileCard key={f.key} f={f} i={i} totalMatches={totalMatches} patchFile={patchFile} patchImage={patchImage} patchPlayer={patchPlayer} addPlayer={addPlayer} removePlayer={removePlayer} retryRead={retryRead} />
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

      <SubmitRecentCard list={mine.data} />

    </div>
  )
}

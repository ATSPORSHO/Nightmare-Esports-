import { Card, Field } from './ui'

/** Tournament / session / total matches picker for PUBG screenshot submissions. */
export default function SubmitMatchCard({
  tournaments, selectedTournament, setTournament, setScheduleId, sessions, selectedSchedule,
  isManual, manualTournament, setManualTournament, manualSession, setManualSession,
  totalMatches, setTotalMatches, schedule, scheduleRows, closedCount, fmtSchedule, OTHER,
}) {
  return (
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
  )
}

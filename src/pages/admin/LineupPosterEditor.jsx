import { useEffect, useState } from 'react'
import { Trash2, Users } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useSettings } from '../../context/SettingsContext'
import { ErrorBox, Field, Modal } from '../../components/ui'
import ImageField from '../../components/ImageField'
import LineupPoster, { LINEUP_STYLES } from '../../components/LineupPoster'
import { BANNER_SLOTS, BANNER_THEMES, emptyBanner } from '../../components/AchievementBanner'

/** Design a team poster for one lineup (style, theme, title, rows with face photo and name). */
export default function LineupPosterEditor({ lineup, onClose, onSaved }) {
  const { settings } = useSettings()
  const [f, setF] = useState(() => {
    const base = emptyBanner({ title: lineup.name, placement: lineup.tagline || 'PUBG MOBILE TEAM', image_url: lineup.logo_url })
    const b = lineup.poster || {}
    return {
      ...base,
      ...b,
      title: b.title ?? base.title,
      tournament: b.tournament ?? '',
      achievement: b.achievement ?? base.achievement,
      note: b.note ?? '',
      logo_url: b.logo_url ?? base.logo_url,
      style: b.style || 'classic',
      players: BANNER_SLOTS.map((_, i) => ({ name: '', role: '', photo_url: null, ...(b.players?.[i] || {}) })),
    }
  })
  const [roster, setRoster] = useState([])
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  // load this lineup's active players; if no poster exists yet, place them in the rows automatically
  useEffect(() => {
    let alive = true
    supabase.from('profiles').select('ign, full_name, player_role, avatar_url').eq('role', 'player').eq('lineup_id', lineup.id).neq('status', 'inactive').order('sort_order')
      .then(({ data }) => {
        if (!alive) return
        const list = data || []
        setRoster(list)
        setF((prev) => {
          const hasPlayers = prev.players.some((p) => p?.photo_url || p?.name)
          if (hasPlayers) return prev
          return {
            ...prev,
            players: BANNER_SLOTS.map((_, i) => {
              const p = list[i]
              return p
                ? { name: p.ign || p.full_name || '', role: p.player_role || 'PLAYER', photo_url: p.avatar_url || null }
                : { name: '', role: '', photo_url: null }
            }),
          }
        })
      })
    return () => { alive = false }
  }, [lineup.id])

  const setPlayer = (i, patch) => setF((p) => ({ ...p, players: p.players.map((x, k) => (k === i ? { ...x, ...patch } : x)) }))
  const orgName = settings.org_name || settings.team_name || 'Nightmare Esports'

  const useRoster = () => setF((prev) => ({
    ...prev,
    players: BANNER_SLOTS.map((_, i) => {
      const p = roster[i]
      return p
        ? { name: p.ign || p.full_name || '', role: p.player_role || 'PLAYER', photo_url: p.avatar_url || null }
        : { name: '', role: '', photo_url: null }
    }),
  }))

  const save = async (e) => {
    e.preventDefault()
    setBusy(true); setErr('')
    const payload = {
      theme: f.theme || 'blue',
      style: f.style || 'classic',
      title: (f.title || '').trim(),
      tournament: (f.tournament || '').trim(),
      achievement: (f.achievement || '').trim(),
      note: (f.note || '').trim(),
      logo_url: f.logo_url || null,
      players: f.players.map((p) => ({ name: p.name || '', role: p.role || '', photo_url: p.photo_url || null })),
    }
    const { error } = await supabase.from('lineups').update({ poster: payload }).eq('id', lineup.id).select('id').single()
    setBusy(false)
    if (error) {
      setErr(/poster/.test(error.message) ? 'The poster column is missing in the database. Run supabase/lineup-poster.sql once in Supabase (SQL Editor), then press Save again.' : error.message)
      return
    }
    onSaved()
  }

  const removePoster = async () => {
    if (!window.confirm('Remove this lineup poster?')) return
    setBusy(true); setErr('')
    const { error } = await supabase.from('lineups').update({ poster: null }).eq('id', lineup.id)
    setBusy(false)
    if (error) setErr(error.message); else onSaved()
  }

  return (
    <Modal title={`Lineup poster — ${lineup.name}`} onClose={onClose} wide>
      <form onSubmit={save} className="grid gap-5 lg:grid-cols-[1fr_300px]">
        <div className="space-y-3">
          <Field label="Poster style" hint="Pick the look you like. The live preview on the right changes at once.">
            <div className="grid grid-cols-3 gap-2">
              {LINEUP_STYLES.map((s) => {
                const v = BANNER_THEMES[f.theme] || BANNER_THEMES.blue
                const active = (f.style || 'classic') === s.key
                return (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => setF({ ...f, style: s.key })}
                    className={`rounded-lg border p-2 text-left ${active ? 'border-white bg-ink-700 text-white' : 'border-ink-600 text-slate-300 hover:bg-ink-700'}`}
                  >
                    {/* tiny layout sketch of each style */}
                    <div className="mb-1.5 flex h-14 flex-col justify-between overflow-hidden rounded bg-black/60 p-1.5">
                      {s.key === 'classic' && (
                        <div className="flex h-full flex-col justify-center gap-0.5">
                          {[0, 1, 2, 3].map((k) => (
                            <span key={k} className="flex h-1.5 items-center gap-0.5">
                              <span className="h-1.5 w-2 rounded-sm" style={{ background: v.head }} />
                              <span className="h-1 w-3/5 rounded-sm" style={{ background: v.line }} />
                            </span>
                          ))}
                        </div>
                      )}
                      {s.key === 'matchday' && (
                        <div className="flex h-full gap-0.5">
                          {[0, 1, 2, 3].map((k) => <span key={k} className="flex-1 rounded-sm" style={{ background: k % 2 ? v.head : v.line }} />)}
                        </div>
                      )}
                      {s.key === 'diagonal' && (
                        <div className="flex h-full flex-col justify-center gap-0.5 -rotate-6">
                          {[0, 1, 2, 3].map((k) => <span key={k} className="h-1.5 w-full rounded-sm" style={{ background: k % 2 ? v.head : v.line }} />)}
                        </div>
                      )}
                    </div>
                    <div className="text-xs font-semibold">{s.name}</div>
                    <div className="text-[10px] text-slate-400">{s.desc}</div>
                  </button>
                )
              })}
            </div>
          </Field>
          <Field label="Theme">
            <div className="flex flex-wrap gap-2">
              {Object.entries(BANNER_THEMES).map(([k, v]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setF({ ...f, theme: k })}
                  className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold ${f.theme === k ? 'border-white bg-ink-700 text-white' : 'border-ink-600 text-slate-300 hover:bg-ink-700'}`}
                >
                  <span className="h-4 w-4 rounded-full" style={{ background: `linear-gradient(135deg, ${v.head}, ${v.line})` }} />
                  {v.name}
                </button>
              ))}
            </div>
          </Field>
          <Field label="Headline (big text at the top, always one line)" hint="For example STARTING 6 or the lineup name.">
            <input className="input" required maxLength={42} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="STARTING 6" />
          </Field>
          <Field label="Tournament name" hint="Shown above the achievement name.">
            <input className="input" maxLength={42} value={f.tournament || ''} onChange={(e) => setF({ ...f, tournament: e.target.value })} placeholder="PUBG MOBILE GRAND FINAL" />
          </Field>
          <Field label="Achievement name" hint="Shown on the ribbon above the footer.">
            <input className="input" maxLength={42} value={f.achievement} onChange={(e) => setF({ ...f, achievement: e.target.value })} placeholder="GRAND FINAL QUALIFIED" />
          </Field>
          <Field label="Small note (optional)" hint="For example season or region.">
            <input className="input" maxLength={60} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="SEASON 2026 · BANGLADESH" />
          </Field>
          <ImageField label="Team logo (right side of the footer)" folder="lineup-poster" value={f.logo_url} onChange={(v) => setF({ ...f, logo_url: v })} />

          <div className="rounded-xl border border-ink-600 bg-ink-850 p-3">
            <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
              <div className="label !mb-0">Players (one row each, up to 6)</div>
              <button type="button" className="btn-ghost btn-sm" onClick={useRoster}><Users size={13} /> Load roster players</button>
            </div>
            <p className="mb-3 text-[11px] text-slate-500">
              Row 1 shows at the top. Your active lineup players (name and photo) are placed automatically. A clear face photo works best.
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {BANNER_SLOTS.map((s, i) => (
                <div key={s.key} className="rounded-lg border border-ink-700 p-2">
                  <div className="label">Row {i + 1}</div>
                  <input className="input text-xs" placeholder="Player name" value={f.players[i]?.name || ''} onChange={(e) => setPlayer(i, { name: e.target.value })} />
                  <div className="mt-1.5">
                    <ImageField
                      label="Photo"
                      folder={`lineup-${s.key}`}
                      value={f.players[i]?.photo_url}
                      onChange={(v) => setPlayer(i, { photo_url: v })}
                    />
                  </div>
                  <select
                    className="input mt-1.5 text-xs"
                    value=""
                    onChange={(e) => {
                      const p = roster.find((r) => (r.ign || r.full_name) === e.target.value)
                      if (p) setPlayer(i, { name: p.ign || p.full_name || '', role: p.player_role || 'PLAYER', photo_url: p.avatar_url || null })
                    }}
                  >
                    <option value="">Use a lineup player…</option>
                    {roster.map((p) => (
                      <option key={`${p.ign || p.full_name}`} value={p.ign || p.full_name}>{p.ign || p.full_name}</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
            <button type="button" className="btn-ghost btn-sm mt-2" onClick={() => setF({ ...f, players: BANNER_SLOTS.map(() => ({ name: '', role: '', photo_url: null })) })}>
              Clear all players
            </button>
          </div>

          <ErrorBox>{err}</ErrorBox>
          <div className="flex flex-wrap justify-end gap-2">
            {lineup.poster && <button type="button" className="btn-ghost text-red-300" disabled={busy} onClick={removePoster}><Trash2 size={14} /> Remove poster</button>}
            <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
            <button className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save poster'}</button>
          </div>
        </div>

        <div className="order-first lg:order-last">
          <div className="label">Live preview</div>
          <div className="mx-auto max-w-[300px]">
            <LineupPoster banner={f} orgName={orgName} orgLogo={settings.logo_url} />
          </div>
          <p className="mt-2 text-center text-[11px] text-slate-500">This poster shows on the home page and on the lineup page.</p>
        </div>
      </form>
    </Modal>
  )
}

import { useEffect, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useSettings } from '../../context/SettingsContext'
import { ErrorBox, Field, Modal } from '../../components/ui'
import ImageField from '../../components/ImageField'
import AchievementBanner, { BANNER_SLOTS, BANNER_STYLES, BANNER_THEMES, emptyBanner } from '../../components/AchievementBanner'

/** Design an achievement poster for one event (Successful events on the home page). */
export default function AchievementBannerEditor({ event, onClose, onSaved }) {
  const { settings } = useSettings()
  const [f, setF] = useState(() => {
    const base = emptyBanner(event)
    const b = event.banner || {}
    return {
      ...base,
      ...b,
      title: b.title ?? base.title,
      achievement: b.achievement ?? base.achievement,
      note: b.note ?? '',
      logo_url: b.logo_url ?? base.logo_url,
      style: b.style || base.style || 'classic',
      players: BANNER_SLOTS.map((_, i) => ({ name: '', photo_url: null, ...(b.players?.[i] || {}) })),
    }
  })
  const [roster, setRoster] = useState([])
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    supabase.from('profiles').select('ign, full_name, avatar_url').eq('role', 'player').eq('status', 'active').order('sort_order')
      .then(({ data }) => { if (alive) setRoster(data || []) })
    return () => { alive = false }
  }, [])

  const setPlayer = (i, patch) => setF((p) => ({ ...p, players: p.players.map((x, k) => (k === i ? { ...x, ...patch } : x)) }))
  const orgName = settings.org_name || settings.team_name || 'Nightmare Esports'

  const save = async (e) => {
    e.preventDefault()
    setBusy(true); setErr('')
    const payload = {
      theme: f.theme || 'blue',
      style: f.style || 'classic',
      title: (f.title || '').trim(),
      achievement: (f.achievement || '').trim(),
      note: (f.note || '').trim(),
      logo_url: f.logo_url || null,
      players: f.players.map((p) => ({ name: p.name || '', photo_url: p.photo_url || null })),
    }
    const { error } = await supabase.from('events').update({ banner: payload }).eq('id', event.id).select('id').single()
    setBusy(false)
    if (error) {
      setErr(/banner/.test(error.message) ? 'The banner column is missing in the database. Run supabase/achievement-banner.sql once in Supabase (SQL Editor), then press Save again.' : error.message)
      return
    }
    onSaved()
  }

  const removeBanner = async () => {
    if (!window.confirm('Remove this achievement banner from the event?')) return
    setBusy(true); setErr('')
    const { error } = await supabase.from('events').update({ banner: null }).eq('id', event.id)
    setBusy(false)
    if (error) setErr(error.message); else onSaved()
  }

  return (
    <Modal title={`Achievement banner — ${event.title}`} onClose={onClose} wide>
      <form onSubmit={save} className="grid gap-5 lg:grid-cols-[1fr_300px]">
        <div className="space-y-3">
          <Field label="Banner style" hint="Pick the look you like. The live preview on the right changes at once.">
            <div className="grid grid-cols-3 gap-2">
              {BANNER_STYLES.map((s) => {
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
                        <div className="flex h-full items-end justify-center gap-0.5">
                          <span className="h-3 w-3 rounded-sm" style={{ background: v.line }} />
                          <span className="h-5 w-4 rounded-sm" style={{ background: v.line }} />
                          <span className="h-3 w-3 rounded-sm" style={{ background: v.line }} />
                          <span className="h-2 w-3 rounded-sm" style={{ background: v.line }} />
                          <span className="h-2 w-3 rounded-sm" style={{ background: v.line }} />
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
          <Field label="Headline (big text at the top)" hint="For example the tournament name.">
            <input className="input" required maxLength={42} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="PUBG MOBILE GRAND FINAL" />
          </Field>
          <Field label="Achievement line" hint="Shown on the ribbon above the footer.">
            <input className="input" maxLength={42} value={f.achievement} onChange={(e) => setF({ ...f, achievement: e.target.value })} placeholder="GRAND FINAL QUALIFIED" />
          </Field>
          <Field label="Small note (optional)" hint="For example date or prize.">
            <input className="input" maxLength={60} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="DEC 2026 · ৳50,000 PRIZE POOL" />
          </Field>
          <ImageField label="Tournament logo (right side of the footer)" folder="achievement" value={f.logo_url} onChange={(v) => setF({ ...f, logo_url: v })} />

          <div className="rounded-xl border border-ink-600 bg-ink-850 p-3">
            <div className="label">Players (up to 6 cutouts)</div>
            <p className="mb-3 text-[11px] text-slate-500">
              Place them like the example poster: big top center, two at the sides, one in front in the middle, two at the bottom. A transparent PNG cutout (no background) looks best.
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {BANNER_SLOTS.map((s, i) => (
                <div key={s.key} className="rounded-lg border border-ink-700 p-2">
                  <ImageField
                    label={s.label}
                    folder={`achievement-${s.key}`}
                    value={f.players[i]?.photo_url}
                    onChange={(v) => setPlayer(i, { photo_url: v })}
                  />
                  <select
                    className="input mt-1.5 text-xs"
                    value=""
                    onChange={(e) => {
                      const p = roster.find((r) => (r.ign || r.full_name) === e.target.value)
                      if (p) setPlayer(i, { name: p.ign || p.full_name || '', photo_url: p.avatar_url || null })
                    }}
                  >
                    <option value="">Use a roster player…</option>
                    {roster.map((p) => (
                      <option key={`${p.ign || p.full_name}`} value={p.ign || p.full_name}>{p.ign || p.full_name}</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
            <button type="button" className="btn-ghost btn-sm mt-2" onClick={() => setF({ ...f, players: BANNER_SLOTS.map(() => ({ name: '', photo_url: null })) })}>
              Clear all players
            </button>
          </div>

          <ErrorBox>{err}</ErrorBox>
          <div className="flex flex-wrap justify-end gap-2">
            {event.banner && <button type="button" className="btn-ghost text-red-300" disabled={busy} onClick={removeBanner}><Trash2 size={14} /> Remove banner</button>}
            <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
            <button className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save banner'}</button>
          </div>
        </div>

        <div className="order-first lg:order-last">
          <div className="label">Live preview</div>
          <div className="mx-auto max-w-[300px]">
            <AchievementBanner banner={f} event={event} orgName={orgName} orgLogo={settings.logo_url} />
          </div>
          <p className="mt-2 text-center text-[11px] text-slate-500">This poster will show on the home page under Successful events.</p>
        </div>
      </form>
    </Modal>
  )
}

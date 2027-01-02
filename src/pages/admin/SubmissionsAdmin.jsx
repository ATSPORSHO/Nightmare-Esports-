import { useEffect, useState } from 'react'
import { CheckCheck, Trash2, X } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useData } from '../../lib/hooks'
import { timeAgo } from '../../lib/format'
import { missingMatches, missingText } from '../../lib/submissions'
import { Card, Empty, ErrorBox, Spinner } from '../../components/ui'
import MissingListCard from '../../components/MissingListCard'

const KIND_LABEL = { pubg_screenshot: 'PUBG screenshot', training_screenshot: 'Training screenshot' }

/** Everything players upload lands here. Files live in a private bucket, so we sign short-lived URLs. */
export default function SubmissionsAdmin() {
  const [filter, setFilter] = useState('all')
  const { data, loading, error, reload } = useData(() =>
    supabase.from('submissions').select('*, profiles(full_name, ign)').order('created_at', { ascending: false }).limit(100))
  const [urls, setUrls] = useState({})
  const [lightbox, setLightbox] = useState(null)

  useEffect(() => {
    const paths = (data || []).flatMap((s) => s.file_paths).filter((p) => !urls[p])
    if (!paths.length) return
    supabase.storage.from('submissions').createSignedUrls(paths, 3600).then(({ data: signed }) => {
      const next = { ...urls }
      ;(signed || []).forEach((x) => { if (x.signedUrl) next[x.path] = x.signedUrl })
      setUrls(next)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data])

  const rows = (data || []).filter((s) => filter === 'all' || (filter === 'new' ? s.status === 'new' : s.kind === filter))

  const markReviewed = async (s) => {
    await supabase.from('submissions').update({ status: s.status === 'new' ? 'reviewed' : 'new' }).eq('id', s.id)
    reload()
  }
  const remove = async (s) => {
    if (!window.confirm('Delete this submission and its images?')) return
    await supabase.storage.from('submissions').remove(s.file_paths)
    await supabase.from('submissions').delete().eq('id', s.id)
    reload()
  }

  return (
    <div className="space-y-4">
      <MissingListCard />
      <div className="flex flex-wrap gap-2">
        {[['all', 'All'], ['new', 'Not reviewed'], ['pubg_screenshot', 'PUBG screenshots'], ['training_screenshot', 'Training screenshots']].map(([k, l]) => (
          <button key={k} onClick={() => setFilter(k)} className={`btn btn-sm ${filter === k ? 'bg-accent text-white' : 'border border-ink-600 text-slate-300'}`}>{l}</button>
        ))}
      </div>
      <ErrorBox>{error}</ErrorBox>
      {loading ? <Spinner /> : !rows.length ? <Card><Empty>No submissions yet.</Empty></Card> : (
        <div className="space-y-3">
          {rows.map((s) => {
            const missing = missingMatches(s)
            return (
            <Card key={s.id}>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <span className="font-semibold text-white">{s.profiles?.ign || s.profiles?.full_name || 'Player'}</span>
                <span className="badge-accent">{KIND_LABEL[s.kind]}</span>
                <span className="text-xs text-slate-500">{timeAgo(s.created_at)} · {new Date(s.created_at).toLocaleString()}</span>
                {s.note && <span className="text-sm text-slate-300">· {s.note}</span>}
                <div className="ml-auto flex items-center gap-2">
                  <span className={s.status === 'new' ? 'badge-amber' : 'badge-green'}>{s.status === 'new' ? 'New' : 'Reviewed'}</span>
                  <button className="btn-ghost btn-sm" onClick={() => markReviewed(s)}><CheckCheck size={13} /> {s.status === 'new' ? 'Mark reviewed' : 'Mark new'}</button>
                  <button className="btn-ghost btn-sm text-red-300" onClick={() => remove(s)}><Trash2 size={13} /></button>
                </div>
              </div>
              {(s.tournament || s.session || s.total_matches) && (
                <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  {s.tournament && <span className="badge-accent">{s.tournament}</span>}
                  {s.session && <span>{s.session}</span>}
                  {s.total_matches ? <span>· {s.total_matches} match{s.total_matches === 1 ? '' : 'es'} total</span> : null}
                </div>
              )}
              {missing.length > 0 && (
                <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">
                  <span className="font-semibold">Missing screenshots:</span>
                  <span>{missingText(s)}</span>
                  <span className="text-xs text-red-300/80">· {Number(s.total_matches) - missing.length} of {s.total_matches} submitted</span>
                </div>
              )}
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-6">
                {s.file_paths.map((p) => (
                  <button key={p} onClick={() => urls[p] && setLightbox(urls[p])} className="aspect-square overflow-hidden rounded-lg border border-ink-600 bg-ink-950">
                    {urls[p] ? <img src={urls[p]} alt="" className="h-full w-full object-cover" /> : <Spinner className="mx-auto mt-8" />}
                  </button>
                ))}
              </div>
              {s.extracted?.images?.length > 0 && (
                <div className="mt-3 space-y-2">
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">Read results</div>
                  {s.extracted.images.map((img, i) => (
                    <div key={i} className="rounded-lg border border-ink-700 bg-ink-950/60 p-2">
                      <div className="mb-1 flex flex-wrap items-center gap-2 text-xs text-slate-300">
                        <span className="font-semibold text-white">Match {Number(img.match_no) > 0 ? img.match_no : i + 1}</span>
                        {img.position ? <span className="badge-amber">#{img.position}{img.total_teams ? ` / ${img.total_teams}` : ''}</span> : null}
                        {img.total_kills != null ? <span className="badge-green">{img.total_kills} kills</span> : null}
                        {img.map && <span>· {img.map}</span>}
                        {img.mode && <span className="truncate text-slate-500">· {img.mode}</span>}
                      </div>
                      {img.players?.length ? (
                        <div className="overflow-x-auto">
                          <table className="tbl">
                            <thead>
                              <tr><th>Player</th><th>Eliminations</th><th>Assists</th><th>Damage</th><th>Survived</th><th>Rating</th></tr>
                            </thead>
                            <tbody>
                              {img.players.map((p, j) => (
                                <tr key={j}>
                                  <td className="font-medium text-white">{p.name}</td>
                                  <td>{p.eliminations}</td>
                                  <td>{p.assists}</td>
                                  <td>{p.damage}</td>
                                  <td>{p.survival || `${p.survival_minutes || 0}m`}</td>
                                  <td>{p.rating}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <div className="text-xs text-slate-500">No player rows were read from this screenshot.</div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </Card>
            )
          })}
        </div>
      )}

      {lightbox && (
        <div className="dark-scope fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4" onClick={() => setLightbox(null)}>
          <button className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white"><X /></button>
          <img src={lightbox} alt="" className="max-h-full max-w-full rounded-lg" />
        </div>
      )}
    </div>
  )
}

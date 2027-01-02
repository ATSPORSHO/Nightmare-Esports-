import { timeAgo } from '../lib/format'
import { missingText } from '../lib/submissions'
import { Card } from './ui'

/** The player's last few submissions of this kind, with any missing match screenshots. */
export default function SubmitRecentCard({ list }) {
  if (!list?.length) return null
  return (
      <Card title="Your recent submissions" className="mt-6">
        <ul className="divide-y divide-ink-700/60 text-sm">
          {list.map((s) => (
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
              {missingText(s) && (
                <div className="mt-1 text-xs text-red-300">Missing screenshots: {missingText(s)}</div>
              )}
            </li>
          ))}
        </ul>
      </Card>
  )
}

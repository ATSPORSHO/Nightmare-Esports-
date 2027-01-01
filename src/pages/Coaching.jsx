import { useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { Sparkles, Map as MapIcon, Video, BookOpen } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useSettings } from '../context/SettingsContext'
import { useLineup } from '../context/LineupContext'
import { Spinner } from '../components/ui'
import { VideoAnalysis, Knowledge } from '../components/CoachingTabs'
import MapCanvas from '../components/map/MapCanvas'

const TABS = [
  { key: 'map', label: 'Map Canvas', icon: MapIcon },
  { key: 'video', label: 'Video Analysis', icon: Video },
  { key: 'knowledge', label: 'Tips & Guide', icon: BookOpen },
]

/* ------------------------------------------------------------------ */
/* page                                                                */
/* ------------------------------------------------------------------ */
export default function Coaching() {
  const { slug } = useParams()
  const { role, isMember, profile } = useAuth()
  const { settings } = useSettings()
  const { activeLineups } = useLineup()
  const lineup = activeLineups.find((l) => l.slug === slug) || null
  const [tab, setTab] = useState('map')

  if (slug && !lineup) {
    return activeLineups.length ? <Navigate to="/" replace /> : <div className="flex justify-center py-24"><Spinner /></div>
  }
  if (role === 'player' && lineup && profile?.lineup_id && profile.lineup_id !== lineup.id) {
    const own = activeLineups.find((l) => l.id === profile.lineup_id)
    return <Navigate to={own ? `/lineup/${own.slug}/coaching` : '/'} replace />
  }
  if (role === 'guest' && !settings.guest_enabled) {
    return (
      <div className="mx-auto mt-16 max-w-md text-center">
        <h1 className="mb-2 font-display text-3xl font-bold text-white">Members only</h1>
        <p className="mb-4 text-slate-400">Guest access is switched off. Please log in with the account your admin created.</p>
        <Link to="/login" className="btn-primary">Go to login</Link>
      </div>
    )
  }

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link to={lineup ? `/lineup/${lineup.slug}` : '/'} className="text-xs font-semibold text-red-400 hover:text-red-300">
            ← Back to {lineup ? `${lineup.name} dashboard` : 'dashboard'}
          </Link>
          <h1 className="flex items-center gap-2 font-display text-3xl font-bold text-white">
            <Sparkles size={26} className="text-accent" /> AI Coaching Assistance
          </h1>
          <p className="text-sm text-slate-400">
            Plan drops and rotations together on one shared map, then let the coach review your gameplay clip.
          </p>
        </div>
      </div>

      <div className="mb-4 flex gap-1 overflow-x-auto border-b border-ink-700">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-semibold transition ${
              tab === t.key ? 'border-accent text-white' : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <t.icon size={16} className={tab === t.key ? 'text-accent' : ''} /> {t.label}
          </button>
        ))}
      </div>

      {tab === 'map' && <MapCanvas lineup={lineup} canEdit={isMember} profile={profile} />}
      {tab === 'video' && <VideoAnalysis canAnalyze={isMember} />}
      {tab === 'knowledge' && <Knowledge />}
    </div>
  )
}

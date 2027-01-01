import { useRef } from 'react'
import { BANNER_THEMES } from './posterThemes'
import PosterDownloadButton from './PosterDownloadButton'
import MatchDayBanner from './MatchDayBanner'
import DiagonalBanner from './DiagonalBanner'
import { posterFileName } from '../lib/posterPng'

export const LINEUP_STYLES = [
  { key: 'classic', name: 'Starting Lineup', desc: 'Photo rows and names' },
  { key: 'matchday', name: 'Match Day', desc: 'Vertical photo strips' },
  { key: 'diagonal', name: 'Diagonal', desc: 'Angled face bands' },
]

/** Lineup poster (3:4) — the picked style: starting lineup, match day or diagonal. */
export default function LineupPoster(props) {
  const style = props.banner?.style || 'classic'
  if (style === 'matchday') return <MatchDayBanner {...props} footerTag="OFFICIAL LINEUP" />
  if (style === 'diagonal') return <DiagonalBanner {...props} footerTag="OFFICIAL LINEUP" />
  return <StartingLineupPoster {...props} />
}

/**
 * Starting lineup style (3:4):
 * dark textured background, big italic title, one row per player with the
 * face photo on the left and the player name starting right after it.
 */
function StartingLineupPoster({ banner, orgName = 'Nightmare Esports', orgLogo = null, className = '' }) {
  const th = BANNER_THEMES[banner?.theme] || BANNER_THEMES.blue
  const rows = (banner?.players || []).filter((p) => p?.photo_url || p?.name).slice(0, 6)
  const count = rows.length || 5
  const title = String(banner?.title || `STARTING ${count}`).toUpperCase()
  const tournament = String(banner?.tournament || '').toUpperCase()
  const achievement = String(banner?.achievement || '').toUpperCase()
  const note = banner?.note || ''
  const logo = banner?.logo_url || null
  const posterRef = useRef(null)

  // one line only: size follows the text length so it always fits
  const tSize = Math.min(12, 86 / Math.max(6, title.length * 0.82))
  const baseNameSize = rows.length > 4 ? 4.6 : rows.length > 3 ? 5.4 : 6

  return (
    <div className={`relative ${className}`}>
    <div
      ref={posterRef}
      className="relative isolate overflow-hidden rounded-2xl border border-red-900/50 shadow-[0_0_40px_-18px_rgba(0,0,0,.9)]"
      style={{
        aspectRatio: '3 / 4',
        containerType: 'inline-size',
        color: '#fff',
        background: '#0b0c0f',
      }}
    >
      {/* textured dark background + theme glow + diagonal light streaks on the right */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          zIndex: 0,
          backgroundImage: [
            `radial-gradient(45% 30% at 82% 46%, ${th.line}38, transparent 70%)`,
            'repeating-linear-gradient(0deg, rgba(255,255,255,.035) 0 1px, transparent 1px 3px)',
            'repeating-linear-gradient(90deg, rgba(255,255,255,.025) 0 1px, transparent 1px 4px)',
            'repeating-linear-gradient(118deg, rgba(255,255,255,.05) 0 .2cqw, transparent .2cqw 2.8cqw)',
            'linear-gradient(160deg, #17181c 0%, #0d0e11 45%, #08090b 100%)',
          ].join(','),
        }}
      />
      {/* vertical theme bar top-left + light streaks bottom-right */}
      <div className="pointer-events-none absolute" style={{ left: '3.5cqw', top: '4cqw', width: '2.2cqw', height: '11cqw', background: th.line, zIndex: 1 }} />
      <div className="pointer-events-none absolute" style={{ right: '-12%', top: '56%', width: '58%', height: '.55cqw', background: `linear-gradient(90deg, transparent, ${th.line})`, transform: 'rotate(-14deg)', filter: 'blur(1px)', opacity: 0.85, zIndex: 1 }} />
      <div className="pointer-events-none absolute" style={{ right: '-14%', top: '64%', width: '64%', height: '.4cqw', background: `linear-gradient(90deg, transparent, ${th.line})`, transform: 'rotate(-14deg)', filter: 'blur(1px)', opacity: 0.6, zIndex: 1 }} />
      <div className="pointer-events-none absolute" style={{ right: '-10%', top: '72%', width: '52%', height: '.9cqw', background: 'linear-gradient(90deg, transparent, #fff)', transform: 'rotate(-14deg)', filter: 'blur(1.5px)', opacity: 0.55, zIndex: 1 }} />
      <div className="pointer-events-none absolute" style={{ right: '-16%', bottom: '10%', width: '66%', height: '.6cqw', background: `linear-gradient(90deg, transparent, ${th.line})`, transform: 'rotate(-14deg)', filter: 'blur(1px)', opacity: 0.75, zIndex: 1 }} />
      {/* bottom shade */}
      <div className="pointer-events-none absolute inset-0" style={{ backgroundImage: 'linear-gradient(180deg, rgba(0,0,0,.35) 0%, transparent 20%, transparent 70%, rgba(0,0,0,.85) 100%)', zIndex: 1 }} />

      {/* big italic title */}
      <div className="absolute left-0 right-0 text-center" style={{ top: '3.2cqw', padding: '0 4cqw', zIndex: 2 }}>
        <div
          className="font-display font-extrabold uppercase italic"
          style={{
            fontSize: `${tSize}cqw`,
            lineHeight: 1,
            letterSpacing: '.02em',
            color: th.line,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'clip',
            textShadow: '0 .4cqw 1.4cqw rgba(0,0,0,.9)',
          }}
        >
          {title}
        </div>
      </div>

      {/* player rows: face photo on the left, name starts right after it */}
      <div className="absolute flex flex-col" style={{ left: '4cqw', right: '4cqw', top: '17.5cqw', bottom: '35cqw', gap: '1.4cqw', zIndex: 2 }}>
        {rows.map((p, i) => {
          const name = String(p.name || `PLAYER ${i + 1}`).trim().toUpperCase()
          // shrink only when the name is long, so it never gets cut with "..."
          const nameSize = Math.min(baseNameSize, 46 / Math.max(6, name.length * 0.72))
          return (
            <div
              key={i}
              className="relative flex min-h-0 flex-1 items-center overflow-hidden"
              style={{
                borderRadius: '1cqw',
                border: '1px solid rgba(255,255,255,.07)',
                background: 'linear-gradient(90deg, rgba(255,255,255,.08) 0%, rgba(255,255,255,.03) 45%, rgba(0,0,0,.25) 100%)',
              }}
            >
              {/* left accent */}
              <div style={{ position: 'absolute', left: 0, top: '18%', bottom: '18%', width: '.7cqw', background: th.line, zIndex: 3 }} />
              {/* face photo */}
              <div style={{ position: 'relative', width: '33%', height: '100%', flexShrink: 0, overflow: 'hidden', background: 'linear-gradient(120deg, #1b1d22, #0c0d10)' }}>
                {p.photo_url && (
                  <img
                    src={p.photo_url}
                    alt={p.name || ''}
                    style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: '50% 18%' }}
                  />
                )}
                {/* fade the right edge of the photo into the row */}
                <div style={{ position: 'absolute', inset: 0, backgroundImage: 'linear-gradient(90deg, rgba(10,11,14,.1) 0%, rgba(10,11,14,.3) 55%, #101114 100%)' }} />
              </div>
              {/* name */}
              <div style={{ flex: 1, minWidth: 0, paddingLeft: '2.4cqw', paddingRight: '1.4cqw', zIndex: 2 }}>
                <div
                  className="font-display font-extrabold uppercase"
                  style={{
                    fontSize: `${nameSize}cqw`,
                    lineHeight: 1,
                    letterSpacing: '.03em',
                    color: '#fff',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textShadow: '0 .25cqw .8cqw rgba(0,0,0,.6)',
                  }}
                >
                  {name}
                </div>
                <div style={{ height: '.22cqw', width: '38%', background: th.line, marginTop: '.8cqw', opacity: 0.9 }} />
              </div>
            </div>
          )
        })}
        {!rows.length && (
          <div className="flex flex-1 items-center justify-center text-sm text-slate-500">No players yet — upload player photos in the editor.</div>
        )}
      </div>

      {/* bottom panel: tournament name, achievement ribbon, note */}
      {(tournament || achievement || note) && (
        <div
          className="absolute left-[4cqw] right-[4cqw] flex flex-col items-center text-center"
          style={{
            bottom: '10cqw',
            zIndex: 3,
            padding: '2cqw 3cqw 2.2cqw',
            borderRadius: '1.2cqw',
            border: '1px solid rgba(255,255,255,.08)',
            background: 'linear-gradient(180deg, rgba(12,13,17,.75), rgba(8,9,12,.9))',
            boxShadow: `0 -.2cqw 0 ${th.line}`,
          }}
        >
          {tournament && (
            <div className="flex w-full items-center justify-center gap-[1.6cqw]" style={{ marginBottom: '1.2cqw' }}>
              <span style={{ flex: 1, height: '.18cqw', background: `linear-gradient(90deg, transparent, ${th.line})`, maxWidth: '22%' }} />
              <span className="font-display font-extrabold uppercase" style={{ fontSize: '2.5cqw', lineHeight: 1.05, letterSpacing: '.18em', color: th.line, whiteSpace: 'nowrap' }}>
                {tournament}
              </span>
              <span style={{ flex: 1, height: '.18cqw', background: `linear-gradient(90deg, ${th.line}, transparent)`, maxWidth: '22%' }} />
            </div>
          )}
          {achievement && (
            <div
              className="inline-block font-display font-extrabold uppercase"
              style={{
                fontSize: '3.9cqw',
                lineHeight: 1.05,
                letterSpacing: '.12em',
                color: '#fff',
                background: `linear-gradient(90deg, transparent, ${th.block} 10%, ${th.block} 90%, transparent)`,
                borderTop: `.22cqw solid ${th.line}`,
                borderBottom: `.22cqw solid ${th.line}`,
                padding: '.75cqw 3cqw',
                maxWidth: '100%',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {achievement}
            </div>
          )}
          {note && (
            <div style={{ marginTop: '1cqw', fontSize: '2cqw', letterSpacing: '.16em', textTransform: 'uppercase', color: 'rgba(255,255,255,.68)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%' }}>
              {note}
            </div>
          )}
        </div>
      )}

      {/* footer: org on the left, team logo on the right */}
      <div className="absolute left-0 right-0 bottom-0 flex items-center justify-between" style={{ padding: '1.8cqw 4.5cqw 2.4cqw', zIndex: 3 }}>
        <div className="flex min-w-0 items-center gap-[1.8cqw]">
          {orgLogo && <img src={orgLogo} alt="" style={{ height: '6.5cqw', width: '6.5cqw', objectFit: 'contain', filter: 'drop-shadow(0 0 1cqw rgba(255,255,255,.25))' }} />}
          <div className="min-w-0 text-left">
            <div className="font-display font-extrabold uppercase" style={{ fontSize: '2.7cqw', lineHeight: 1.05, letterSpacing: '.1em', color: '#fff' }}>{orgName}</div>
            <div style={{ fontSize: '1.45cqw', letterSpacing: '.24em', color: th.line, marginTop: '.4cqw' }}>OFFICIAL LINEUP</div>
          </div>
        </div>
        {logo && <img src={logo} alt="" style={{ height: '7.5cqw', width: '13cqw', objectFit: 'contain', filter: 'drop-shadow(0 1cqw 1.4cqw rgba(0,0,0,.7))' }} />}
      </div>
    </div>
    <PosterDownloadButton targetRef={posterRef} filename={posterFileName(`${title} lineup poster`, 'lineup-poster')} />
    </div>
  )
}

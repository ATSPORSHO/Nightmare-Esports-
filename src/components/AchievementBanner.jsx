/**
 * Achievement poster (3:4). Same three theme colours as the tournament A4 report.
 * Player placement follows the reference poster: one big cutout at the top
 * center, two at the sides, one in front in the middle, two at the bottom.
 */

import { useRef } from 'react'
import LineupPoster from './LineupPoster'
import MatchDayBanner from './MatchDayBanner'
import DiagonalBanner from './DiagonalBanner'
import { BANNER_THEMES } from './posterThemes'
import PosterDownloadButton from './PosterDownloadButton'
import { posterFileName } from '../lib/posterPng'

export { BANNER_THEMES }

// top/width/height are in cqw (percent of the poster width), so the poster scales as one piece.
export const BANNER_SLOTS = [
  { key: 'top', label: 'Top center (big)', left: '50%', top: 19, width: 55, height: 51, z: 1, center: true },
  { key: 'front', label: 'Center front', left: '50%', top: 46, width: 38, height: 45, z: 3, center: true },
  { key: 'left', label: 'Middle left', left: '0%', top: 34, width: 40, height: 42, z: 2 },
  { key: 'right', label: 'Middle right', right: '0%', top: 36, width: 40, height: 42, z: 2 },
  { key: 'bl', label: 'Bottom left', left: '8%', top: 62, width: 38, height: 46, z: 4 },
  { key: 'br', label: 'Bottom right', right: '6%', top: 64, width: 38, height: 46, z: 4 },
]

export const BANNER_STYLES = [
  { key: 'classic', name: 'Classic', desc: 'Fan player layout' },
  { key: 'matchday', name: 'Match Day', desc: 'Vertical photo strips' },
  { key: 'diagonal', name: 'Diagonal', desc: 'Angled face bands' },
]

export const emptyBanner = (event) => ({
  theme: 'blue',
  style: 'classic',
  title: event?.title || '',
  tournament: '',
  achievement: event?.placement || '',
  note: '',
  logo_url: event?.image_url || null,
  players: BANNER_SLOTS.map(() => ({ name: '', photo_url: null })),
})

export default function AchievementBanner({ banner, event, orgName = 'Nightmare Esports', orgLogo = null, className = '', footerTag = 'ORGANIZE BY' }) {
  // lineup posters use their own "starting lineup" design
  if (footerTag === 'OFFICIAL LINEUP') {
    return <LineupPoster banner={banner} orgName={orgName} orgLogo={orgLogo} className={className} />
  }
  // other event banner styles can be picked in the editor
  if (banner?.style === 'matchday') {
    return <MatchDayBanner banner={banner} event={event} orgName={orgName} orgLogo={orgLogo} className={className} footerTag={footerTag} />
  }
  if (banner?.style === 'diagonal') {
    return <DiagonalBanner banner={banner} event={event} orgName={orgName} orgLogo={orgLogo} className={className} footerTag={footerTag} />
  }
  const th = BANNER_THEMES[banner?.theme] || BANNER_THEMES.blue
  const title = String(banner?.title || event?.title || '').toUpperCase()
  const tournament = String(banner?.tournament || '').toUpperCase()
  const achievement = String(banner?.achievement || '').toUpperCase()
  const note = banner?.note || ''
  const logo = banner?.logo_url || null
  const players = BANNER_SLOTS.map((_, i) => banner?.players?.[i]).map((p) => (p?.photo_url ? p : null))
  const posterRef = useRef(null)

  // one line only: the size follows the text length so the headline always fits
  const tSize = Math.min(10, 84 / Math.max(6, title.length * 0.84))

  return (
    <div className={`relative ${className}`}>
    <div
      ref={posterRef}
      className="relative isolate overflow-hidden rounded-2xl border border-red-900/50 shadow-[0_0_40px_-18px_rgba(0,0,0,.9)]"
      style={{
        aspectRatio: '3 / 4',
        containerType: 'inline-size',
        color: '#fff',
        backgroundImage: [
          `radial-gradient(52% 34% at 50% 42%, ${th.line}59, transparent 72%)`,
          `radial-gradient(40% 26% at 82% 12%, ${th.line}33, transparent 70%)`,
          `repeating-linear-gradient(118deg, rgba(255,255,255,.045) 0 .18cqw, transparent .18cqw 2.6cqw)`,
          `linear-gradient(168deg, #0b0b0e 0%, ${th.head} 48%, #070708 100%)`,
        ].join(','),
      }}
    >
      {/* dark floor + top shade for readable text */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage: 'linear-gradient(180deg, rgba(0,0,0,.55) 0%, transparent 22%, transparent 66%, rgba(0,0,0,.92) 100%)',
          zIndex: 0,
        }}
      />
      {/* thin theme bars at the very top, like the report theme */}
      <div className="pointer-events-none absolute left-0 right-0 top-0" style={{ height: '.9cqw', background: th.line, zIndex: 7 }} />

      {/* smoke effect in the theme colour (soft blurred clouds behind the players) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" style={{ zIndex: 1 }}>
        <div style={{ position: 'absolute', left: '-22%', bottom: '-6%', width: '95%', height: '44%', background: `radial-gradient(closest-side, rgba(255,255,255,.34), ${th.line}66 38%, transparent 74%)`, filter: 'blur(16px)', opacity: 0.85 }} />
        <div style={{ position: 'absolute', right: '-24%', bottom: '-8%', width: '98%', height: '46%', background: `radial-gradient(closest-side, rgba(255,255,255,.3), ${th.line}59 40%, transparent 74%)`, filter: 'blur(18px)', opacity: 0.8 }} />
        <div style={{ position: 'absolute', left: '6%', bottom: '14%', width: '52%', height: '30%', background: 'radial-gradient(closest-side, rgba(255,255,255,.32), transparent 72%)', filter: 'blur(14px)', opacity: 0.75, mixBlendMode: 'screen' }} />
        <div style={{ position: 'absolute', right: '4%', bottom: '18%', width: '50%', height: '28%', background: 'radial-gradient(closest-side, rgba(255,255,255,.28), transparent 72%)', filter: 'blur(14px)', opacity: 0.75, mixBlendMode: 'screen' }} />
        <div style={{ position: 'absolute', left: '-10%', top: '26%', width: '46%', height: '28%', background: `radial-gradient(closest-side, ${th.line}59, transparent 74%)`, filter: 'blur(16px)', opacity: 0.6, mixBlendMode: 'screen' }} />
        <div style={{ position: 'absolute', right: '-10%', top: '30%', width: '46%', height: '28%', background: `radial-gradient(closest-side, ${th.line}59, transparent 74%)`, filter: 'blur(16px)', opacity: 0.6, mixBlendMode: 'screen' }} />
        <div style={{ position: 'absolute', left: '14%', top: '6%', width: '72%', height: '26%', background: 'radial-gradient(closest-side, rgba(255,255,255,.2), transparent 75%)', filter: 'blur(18px)', opacity: 0.65, mixBlendMode: 'screen' }} />
        <div style={{ position: 'absolute', left: '20%', bottom: '26%', width: '60%', height: '34%', background: 'radial-gradient(closest-side, rgba(0,0,0,.5), transparent 75%)', filter: 'blur(16px)', opacity: 0.7 }} />
      </div>

      {/* big headline — always one line */}
      <div
        className="pointer-events-none absolute left-0 right-0 text-center"
        style={{ top: '3.6cqw', padding: '0 3cqw', zIndex: 1 }}
      >
        <div
          className="font-display font-extrabold uppercase"
          style={{
            fontSize: `${tSize}cqw`,
            lineHeight: 1,
            letterSpacing: '.015em',
            color: '#fff',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'clip',
            textShadow: `0 .45cqw 0 ${th.block}, 0 1.4cqw 3cqw rgba(0,0,0,.85)`,
          }}
        >
          {title || 'ACHIEVEMENT'}
        </div>
      </div>

      {/* player cutouts: top center big, sides, center front, bottom two */}
      {players.map((p, i) => {
        if (!p) return null
        const s = BANNER_SLOTS[i]
        return (
          <div
            key={i}
            className="pointer-events-none absolute"
            style={{
              left: s.left,
              right: s.center ? undefined : s.right,
              top: `${s.top}cqw`,
              width: `${s.width}cqw`,
              height: `${s.height}cqw`,
              transform: s.center ? 'translateX(-50%)' : undefined,
              zIndex: s.z * 2,
            }}
          >
            <img
              src={p.photo_url}
              alt={p.name || ''}
              className="h-full w-full object-contain object-bottom"
              style={{ filter: `drop-shadow(0 1cqw 1.6cqw rgba(0,0,0,.7)) drop-shadow(0 0 2.4cqw ${th.line}40)` }}
            />
            {/* smoke right at the bottom edge, where the body picture ends (like the reference poster) */}
            <div
              style={{
                position: 'absolute',
                left: '-16%',
                right: '-16%',
                bottom: '-7%',
                height: '44%',
                pointerEvents: 'none',
                zIndex: 1,
                background: [
                  'radial-gradient(58% 70% at 46% 70%, rgba(255,255,255,.34), transparent 72%)',
                  `radial-gradient(82% 82% at 54% 78%, ${th.line}59, transparent 76%)`,
                  'linear-gradient(to top, rgba(6,7,9,.96) 0%, rgba(6,7,9,.6) 32%, transparent 72%)',
                ].join(','),
                filter: 'blur(5px)',
              }}
            />
          </div>
        )
      })}

      {/* tournament name + achievement ribbon + note, above the footer */}
      <div
        className="absolute left-0 right-0 flex flex-col items-center text-center"
        style={{ bottom: '15.5cqw', padding: '0 5cqw', zIndex: 6 }}
      >
        {tournament && (
          <div
            className="font-display font-extrabold uppercase"
            style={{
              fontSize: '3cqw',
              lineHeight: 1.05,
              letterSpacing: '.16em',
              color: th.line,
              marginBottom: '1cqw',
              textShadow: '0 .3cqw .8cqw rgba(0,0,0,.75)',
            }}
          >
            {tournament}
          </div>
        )}
        {achievement && (
          <div
            className="inline-block font-display font-extrabold uppercase"
            style={{
              fontSize: '4.2cqw',
              lineHeight: 1.05,
              letterSpacing: '.14em',
              color: '#fff',
              background: `linear-gradient(90deg, transparent, ${th.block} 12%, ${th.block} 88%, transparent)`,
              borderTop: `.25cqw solid ${th.line}`,
              borderBottom: `.25cqw solid ${th.line}`,
              padding: '.9cqw 3.2cqw',
              textShadow: '0 .3cqw .8cqw rgba(0,0,0,.6)',
            }}
          >
            {achievement}
          </div>
        )}
        {note && (
          <div style={{ marginTop: '1.2cqw', fontSize: '2.2cqw', letterSpacing: '.16em', textTransform: 'uppercase', color: 'rgba(255,255,255,.72)' }}>
            {note}
          </div>
        )}
      </div>

      {/* footer: org on the left, tournament logo on the right */}
      <div
        className="absolute left-0 right-0 bottom-0 flex items-center justify-between"
        style={{ padding: '2.4cqw 4.5cqw 3cqw', zIndex: 6 }}
      >
        <div className="flex min-w-0 items-center gap-[1.8cqw]">
          {orgLogo && (
            <img src={orgLogo} alt="" style={{ height: '8cqw', width: '8cqw', objectFit: 'contain', filter: 'drop-shadow(0 0 1cqw rgba(255,255,255,.25))' }} />
          )}
          <div className="min-w-0 text-left">
            <div className="font-display font-extrabold uppercase" style={{ fontSize: '2.9cqw', lineHeight: 1.05, letterSpacing: '.1em', color: '#fff' }}>
              {orgName}
            </div>
            <div style={{ fontSize: '1.6cqw', letterSpacing: '.24em', color: th.line, marginTop: '.5cqw' }}>{footerTag}</div>
          </div>
        </div>
        {logo && (
          <img src={logo} alt="" style={{ height: '9cqw', width: '15cqw', objectFit: 'contain', filter: 'drop-shadow(0 1cqw 1.4cqw rgba(0,0,0,.7))' }} />
        )}
      </div>
    </div>
    <PosterDownloadButton targetRef={posterRef} filename={posterFileName(`${title || 'achievement'} poster`, 'achievement-poster')} />
    </div>
  )
}

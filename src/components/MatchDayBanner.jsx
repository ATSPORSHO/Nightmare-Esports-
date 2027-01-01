import { useRef } from 'react'
import { BANNER_THEMES } from './posterThemes'
import PosterDownloadButton from './PosterDownloadButton'
import { posterFileName } from '../lib/posterPng'

/** Match Day style banner (3:4): vertical photo strips at the top, big bold title, theme ribbon for the achievement. */
export default function MatchDayBanner({ banner, event, orgName = 'Nightmare Esports', orgLogo = null, className = '', footerTag = 'ORGANIZE BY' }) {
  const th = BANNER_THEMES[banner?.theme] || BANNER_THEMES.blue
  const title = String(banner?.title || event?.title || 'MATCH DAY').toUpperCase()
  const tournament = String(banner?.tournament || '').toUpperCase()
  const achievement = String(banner?.achievement || '').toUpperCase()
  const note = banner?.note || ''
  const logo = banner?.logo_url || null
  const posterRef = useRef(null)

  // event banners use 4 strips; lineup posters use every filled player row (up to 6)
  const list = footerTag === 'OFFICIAL LINEUP'
    ? (banner?.players || []).filter((p) => p?.photo_url || p?.name).slice(0, 6)
    : [0, 1, 2, 3].map((i) => banner?.players?.[i] || null)
  const strips = list.length ? list : [null, null, null, null]

  const tSize = Math.min(13, 90 / Math.max(5, title.length * 0.74))
  const aSize = achievement ? Math.min(4.4, 78 / Math.max(8, achievement.length * 0.72)) : 4.4

  return (
    <div className={`relative ${className}`}>
      <div
        ref={posterRef}
        className="relative isolate overflow-hidden rounded-2xl border border-red-900/50 shadow-[0_0_40px_-18px_rgba(0,0,0,.9)]"
        style={{ aspectRatio: '3 / 4', containerType: 'inline-size', color: '#fff', background: '#0b0c0f' }}
      >
        {/* background: dark + theme diagonal stripes + glow */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            zIndex: 0,
            backgroundImage: [
              `radial-gradient(60% 38% at 50% 62%, ${th.line}44, transparent 72%)`,
              `repeating-linear-gradient(118deg, ${th.line}22 0 1.6cqw, transparent 1.6cqw 3.4cqw)`,
              'linear-gradient(170deg, #121318 0%, #0b0c0f 55%, #07080a 100%)',
            ].join(','),
          }}
        />

        {/* top photo strips, bottom cut in a V shape */}
        <div
          className="absolute flex"
          style={{
            left: '2.5cqw', right: '2.5cqw', top: '2.5cqw', height: '45cqw',
            gap: '.9cqw', zIndex: 2,
            clipPath: 'polygon(0 0, 100% 0, 100% 80%, 50% 100%, 0 80%)',
          }}
        >
          {strips.map((p, i) => (
            <div
              key={i}
              style={{
                position: 'relative', flex: 1, overflow: 'hidden',
                background: `linear-gradient(160deg, ${th.head}, ${th.line} 55%, #101114 100%)`,
              }}
            >
              {p?.photo_url && (
                <img
                  src={p.photo_url}
                  alt={p.name || ''}
                  crossOrigin="anonymous"
                  style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: '50% 18%' }}
                />
              )}
              {/* theme tint + bottom shade */}
              <div style={{ position: 'absolute', inset: 0, backgroundImage: `linear-gradient(180deg, ${th.line}33 0%, transparent 35%, ${th.head}cc 100%)` }} />
              {/* lineup: player name written up the strip so long names still fit */}
              {footerTag === 'OFFICIAL LINEUP' && p?.name && (
                <div style={{ position: 'absolute', left: '50%', bottom: '5%', transform: 'translateX(-50%)', zIndex: 2 }}>
                  <div
                    className="font-display font-extrabold uppercase"
                    style={{
                      writingMode: 'vertical-rl',
                      transform: 'rotate(180deg)',
                      fontSize: `${Math.min(2.1, 25 / Math.max(6, String(p.name).length * 0.68))}cqw`,
                      lineHeight: 1,
                      letterSpacing: '.04em',
                      color: '#fff',
                      whiteSpace: 'nowrap',
                      textShadow: '0 .25cqw .8cqw rgba(0,0,0,.9)',
                    }}
                  >
                    {p.name}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* top theme bar */}
        <div className="pointer-events-none absolute left-0 right-0 top-0" style={{ height: '.8cqw', background: th.line, zIndex: 3 }} />

        {/* big title */}
        <div className="absolute left-0 right-0 text-center" style={{ top: '46cqw', padding: '0 3cqw', zIndex: 4 }}>
          <div
            className="font-display font-extrabold uppercase"
            style={{
              fontSize: `${tSize}cqw`, lineHeight: 1, letterSpacing: '.02em',
              color: th.line, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'clip',
              textShadow: `0 .5cqw 0 ${th.block}, 0 1cqw 2cqw rgba(0,0,0,.8)`,
            }}
          >
            {title}
          </div>
          {tournament && (
            <div
              className="font-display font-extrabold uppercase"
              style={{ marginTop: '1.2cqw', fontSize: '4cqw', lineHeight: 1.05, letterSpacing: '.08em', color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', textShadow: '0 .3cqw .8cqw rgba(0,0,0,.8)' }}
            >
              {tournament}
            </div>
          )}
        </div>

        {/* achievement ribbon + note */}
        <div className="absolute left-0 right-0 flex flex-col items-center text-center" style={{ top: '68.5cqw', padding: '0 4cqw', zIndex: 4 }}>
          {achievement && (
            <div
              className="font-display font-extrabold uppercase"
              style={{
                width: '100%', fontSize: `${aSize}cqw`, lineHeight: 1.1, letterSpacing: '.06em',
                color: '#0b0c0f', background: th.line, padding: '1cqw 1.6cqw', borderRadius: '.4cqw',
                whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'clip',
                boxShadow: '0 .5cqw 1.4cqw rgba(0,0,0,.55)',
              }}
            >
              {achievement}
            </div>
          )}
          {note && (
            <div
              style={{ marginTop: '1.4cqw', fontSize: '2.4cqw', fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%', textShadow: '0 .25cqw .7cqw rgba(0,0,0,.8)' }}
            >
              {note}
            </div>
          )}
        </div>

        {/* footer */}
        <div className="absolute left-0 right-0 bottom-0 flex items-center justify-between" style={{ padding: '2cqw 4.5cqw 2.6cqw', zIndex: 4 }}>
          <div className="flex min-w-0 items-center gap-[1.8cqw]">
            {orgLogo && <img src={orgLogo} alt="" crossOrigin="anonymous" style={{ height: '7.5cqw', width: '7.5cqw', objectFit: 'contain', filter: 'drop-shadow(0 0 1cqw rgba(255,255,255,.25))' }} />}
            <div className="min-w-0 text-left">
              <div className="font-display font-extrabold uppercase" style={{ fontSize: '2.8cqw', lineHeight: 1.05, letterSpacing: '.1em', color: '#fff' }}>{orgName}</div>
              <div style={{ fontSize: '1.5cqw', letterSpacing: '.24em', color: th.line, marginTop: '.45cqw' }}>{footerTag}</div>
            </div>
          </div>
          {logo && <img src={logo} alt="" crossOrigin="anonymous" style={{ height: '8.5cqw', width: '14cqw', objectFit: 'contain', filter: 'drop-shadow(0 1cqw 1.4cqw rgba(0,0,0,.7))' }} />}
        </div>
      </div>
      <PosterDownloadButton targetRef={posterRef} filename={posterFileName(`${title} match day poster`, 'match-day-poster')} />
    </div>
  )
}

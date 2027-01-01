import { useRef } from 'react'
import { BANNER_THEMES } from './posterThemes'
import PosterDownloadButton from './PosterDownloadButton'
import { posterFileName } from '../lib/posterPng'

/** Diagonal style banner (3:4): angled photo bands with name tags, big italic title in the middle. */
export default function DiagonalBanner({ banner, event, orgName = 'Nightmare Esports', orgLogo = null, className = '', footerTag = 'ORGANIZE BY' }) {
  const th = BANNER_THEMES[banner?.theme] || BANNER_THEMES.blue
  const title = String(banner?.title || event?.title || 'MATCH DAY').toUpperCase()
  const tournament = String(banner?.tournament || '').toUpperCase()
  const achievement = String(banner?.achievement || '').toUpperCase()
  const note = banner?.note || ''
  const logo = banner?.logo_url || null
  const posterRef = useRef(null)

  // event banners use 5 bands; lineup posters use every filled player row (up to 6)
  const list = footerTag === 'OFFICIAL LINEUP'
    ? (banner?.players || []).filter((p) => p?.photo_url || p?.name).slice(0, 6)
    : [0, 1, 2, 3, 4].map((i) => banner?.players?.[i] || null)
  const players = list.length ? list : [null, null, null, null, null]
  const n = players.length
  const step = 100 / n
  const bandH = step + 2.5
  const tagSize = n > 5 ? 2.3 : 2.7

  const tSize = Math.min(9.5, 78 / Math.max(6, title.length * 0.74))
  const aSize = achievement ? Math.min(6.4, 44 / Math.max(5, achievement.length * 0.72)) : 6.4

  return (
    <div className={`relative ${className}`}>
      <div
        ref={posterRef}
        className="relative isolate overflow-hidden rounded-2xl border border-red-900/50 shadow-[0_0_40px_-18px_rgba(0,0,0,.9)]"
        style={{ aspectRatio: '3 / 4', containerType: 'inline-size', color: '#fff', background: '#07080c' }}
      >
        {/* background: dark with theme diagonal light streaks */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            zIndex: 0,
            backgroundImage: [
              `radial-gradient(60% 42% at 50% 42%, ${th.line}55, transparent 72%)`,
              `repeating-linear-gradient(112deg, ${th.line}2e 0 1.2cqw, transparent 1.2cqw 3.2cqw)`,
              `repeating-linear-gradient(112deg, rgba(255,255,255,.12) 0 .25cqw, transparent .25cqw 7cqw)`,
              'linear-gradient(170deg, #131420 0%, #0a0b12 55%, #06070a 100%)',
            ].join(','),
          }}
        />

        {/* five angled photo bands, each with a name tag */}
        {players.map((p, i) => (
          <div
            key={i}
            className="absolute overflow-hidden"
            style={{
              left: '-10%', right: '-10%',
              top: `${-3 + i * step}cqw`, height: `${bandH}cqw`,
              transform: 'skewY(-6deg)',
              borderTop: '.65cqw solid rgba(255,255,255,.92)',
              borderBottom: '.65cqw solid rgba(255,255,255,.92)',
              background: `linear-gradient(115deg, ${th.head}, #0c0d14 55%, ${th.line}66 100%)`,
              boxShadow: `0 0 1.8cqw ${th.line}55`,
              zIndex: 1,
            }}
          >
            {p?.photo_url ? (
              <img
                src={p.photo_url}
                alt={p.name || ''}
                crossOrigin="anonymous"
                style={{ position: 'absolute', inset: '-14%', width: '128%', height: '128%', objectFit: 'cover', objectPosition: '50% 22%', transform: 'scale(2.3)', transformOrigin: '50% 20%' }}
              />
            ) : null}
            {/* theme tint + dark edges */}
            <div style={{ position: 'absolute', inset: 0, backgroundImage: `linear-gradient(110deg, ${th.head}99 0%, transparent 35%, transparent 65%, ${th.line}59 100%)` }} />
            {/* name tag, alternating sides */}
            {p?.name && (
              <div
                style={{
                  position: 'absolute',
                  top: '50%',
                  [i % 2 === 0 ? 'right' : 'left']: '8%',
                  transform: 'translateY(-50%) skewX(-14deg)',
                  background: th.line,
                  padding: '.55cqw 2cqw',
                  boxShadow: '0 .5cqw 1.2cqw rgba(0,0,0,.5)',
                  maxWidth: '46%',
                  zIndex: 2,
                }}
              >
                <div
                  className="font-display font-extrabold uppercase"
                  style={{ transform: 'skewX(14deg)', fontSize: `${tagSize}cqw`, lineHeight: 1.15, letterSpacing: '.04em', color: '#0b0c0f', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                >
                  {p.name}
                </div>
              </div>
            )}
          </div>
        ))}

        {/* readable dark scrim in the middle */}
        <div className="pointer-events-none absolute inset-0" style={{ zIndex: 2, backgroundImage: 'linear-gradient(180deg, rgba(0,0,0,.15) 0%, rgba(0,0,0,.55) 38%, rgba(0,0,0,.55) 62%, rgba(0,0,0,.8) 100%)' }} />

        {/* center title block */}
        <div className="absolute left-0 right-0 text-center" style={{ top: '36cqw', padding: '0 4cqw', zIndex: 4 }}>
          <div
            className="font-display font-extrabold uppercase italic"
            style={{
              fontSize: `${tSize}cqw`, lineHeight: 1, letterSpacing: '.01em', color: '#fff',
              whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'clip',
              textShadow: `0 .45cqw 0 ${th.block}, 0 1.2cqw 2.4cqw rgba(0,0,0,.9)`,
              transform: 'rotate(-3deg)',
            }}
          >
            {title}
          </div>
          {tournament && (
            <div
              className="font-display font-extrabold uppercase"
              style={{ marginTop: '2cqw', fontSize: '2.9cqw', lineHeight: 1.05, letterSpacing: '.2em', color: th.line, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', textShadow: '0 .3cqw .8cqw rgba(0,0,0,.9)' }}
            >
              {tournament}
            </div>
          )}
        </div>

        {/* achievement block, slanted like a sticker */}
        {achievement && (
          <div
            className="absolute"
            style={{
              top: '57cqw', right: '5cqw', zIndex: 5,
              transform: 'rotate(-5deg)',
              background: th.block,
              border: `.25cqw solid ${th.line}`,
              padding: '1.2cqw 2.6cqw',
              maxWidth: '78%',
              boxShadow: '0 .8cqw 2cqw rgba(0,0,0,.65)',
            }}
          >
            <div
              className="font-display font-extrabold uppercase italic"
              style={{ fontSize: `${aSize}cqw`, lineHeight: 1.05, letterSpacing: '.03em', color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', textShadow: '0 .3cqw .7cqw rgba(0,0,0,.6)' }}
            >
              {achievement}
            </div>
          </div>
        )}

        {/* note */}
        {note && (
          <div
            className="absolute left-0 right-0 text-center"
            style={{ bottom: '8.2cqw', zIndex: 4, padding: '0 6cqw', fontSize: '2cqw', fontWeight: 800, letterSpacing: '.16em', textTransform: 'uppercase', color: 'rgba(255,255,255,.85)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
          >
            {note}
          </div>
        )}

        {/* footer: org on the left, team logo on the right */}
        <div className="absolute left-0 right-0 bottom-0 flex items-center justify-between" style={{ padding: '1.8cqw 4.5cqw 2.2cqw', zIndex: 5 }}>
          <div className="flex min-w-0 items-center gap-[1.6cqw]">
            {orgLogo && <img src={orgLogo} alt="" crossOrigin="anonymous" style={{ height: '6cqw', width: '6cqw', objectFit: 'contain', filter: 'drop-shadow(0 0 1cqw rgba(255,255,255,.3))' }} />}
            <div className="min-w-0 text-left">
              <div className="font-display font-extrabold uppercase" style={{ fontSize: '2.4cqw', lineHeight: 1.05, letterSpacing: '.1em', color: '#fff' }}>{orgName}</div>
              <div style={{ fontSize: '1.35cqw', letterSpacing: '.24em', color: th.line, marginTop: '.35cqw' }}>{footerTag}</div>
            </div>
          </div>
          {logo && <img src={logo} alt="" crossOrigin="anonymous" style={{ height: '7cqw', width: '12cqw', objectFit: 'contain', filter: 'drop-shadow(0 1cqw 1.4cqw rgba(0,0,0,.7))' }} />}
        </div>
      </div>
      <PosterDownloadButton targetRef={posterRef} filename={posterFileName(`${title} diagonal poster`, 'diagonal-poster')} />
    </div>
  )
}

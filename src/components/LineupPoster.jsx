import { BANNER_THEMES } from './posterThemes'

/**
 * Lineup poster (3:4) — "starting lineup" style like the reference:
 * dark textured background, big italic title, one row per player with the
 * face photo on the left, role label and the name in the middle.
 */
export default function LineupPoster({ banner, orgName = 'Nightmare Esports', orgLogo = null, className = '' }) {
  const th = BANNER_THEMES[banner?.theme] || BANNER_THEMES.blue
  const rows = (banner?.players || []).filter((p) => p?.photo_url || p?.name).slice(0, 6)
  const count = rows.length || 5
  const title = String(banner?.title || `STARTING ${count}`).toUpperCase()
  const tournament = String(banner?.tournament || '').toUpperCase()
  const achievement = String(banner?.achievement || '').toUpperCase()
  const note = banner?.note || ''
  const logo = banner?.logo_url || null

  // one line only: size follows the text length so it always fits
  const tSize = Math.min(12, 86 / Math.max(6, title.length * 0.82))
  const nameSize = rows.length > 4 ? 4.6 : rows.length > 3 ? 5.4 : 6.2

  return (
    <div
      className={`relative isolate overflow-hidden rounded-2xl border border-red-900/50 shadow-[0_0_40px_-18px_rgba(0,0,0,.9)] ${className}`}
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

      {/* player rows */}
      <div className="absolute flex flex-col" style={{ left: '4cqw', right: '4cqw', top: '17.5cqw', bottom: '31cqw', gap: '1.4cqw', zIndex: 2 }}>
        {rows.map((p, i) => {
          const parts = String(p.name || '').trim().split(/\s+/).filter(Boolean)
          const first = (parts[0] || `PLAYER ${i + 1}`).toUpperCase()
          const rest = parts.slice(1).join(' ').toUpperCase()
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
              <div style={{ position: 'relative', width: '36%', height: '100%', flexShrink: 0, overflow: 'hidden', background: 'linear-gradient(120deg, #1b1d22, #0c0d10)' }}>
                {p.photo_url && (
                  <img
                    src={p.photo_url}
                    alt={p.name || ''}
                    style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: '50% 18%' }}
                  />
                )}
                {/* fade the right edge of the photo into the row */}
                <div style={{ position: 'absolute', inset: 0, backgroundImage: 'linear-gradient(90deg, rgba(10,11,14,.15) 0%, rgba(10,11,14,.35) 55%, #101114 100%)' }} />
              </div>
              {/* role */}
              <div style={{ width: '22%', flexShrink: 0, paddingLeft: '2cqw', zIndex: 2 }}>
                <div style={{ height: '.22cqw', background: 'rgba(255,255,255,.55)', marginBottom: '.7cqw', width: '80%' }} />
                <div style={{ fontFamily: 'cursive', fontSize: '2.1cqw', fontWeight: 700, letterSpacing: '.04em', color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {(p.role || 'PLAYER').toUpperCase()}
                </div>
                <div style={{ height: '.22cqw', background: 'rgba(255,255,255,.55)', marginTop: '.7cqw', width: '80%' }} />
              </div>
              {/* name: first word white bold, rest in theme italic (like the handwritten surname) */}
              <div style={{ flex: 1, minWidth: 0, paddingRight: '1.5cqw', zIndex: 2, lineHeight: 0.95 }}>
                <div className="font-display font-extrabold uppercase" style={{ fontSize: `${nameSize}cqw`, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', letterSpacing: '.02em' }}>
                  {first}
                </div>
                {rest && (
                  <div className="font-display font-extrabold uppercase italic" style={{ fontSize: `${nameSize * 0.82}cqw`, color: th.line, marginTop: '-.35cqw', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', letterSpacing: '.02em' }}>
                    {rest}
                  </div>
                )}
              </div>
            </div>
          )
        })}
        {!rows.length && (
          <div className="flex flex-1 items-center justify-center text-sm text-slate-500">No players yet — upload player photos in the editor.</div>
        )}
      </div>

      {/* tournament name + achievement ribbon + note, above the footer */}
      <div className="absolute left-0 right-0 flex flex-col items-center text-center" style={{ bottom: '13.5cqw', padding: '0 5cqw', zIndex: 3 }}>
        {tournament && (
          <div className="font-display font-extrabold uppercase" style={{ fontSize: '2.9cqw', lineHeight: 1.05, letterSpacing: '.16em', color: th.line, marginBottom: '.8cqw', textShadow: '0 .3cqw .8cqw rgba(0,0,0,.75)' }}>
            {tournament}
          </div>
        )}
        {achievement && (
          <div
            className="inline-block font-display font-extrabold uppercase"
            style={{
              fontSize: '4cqw',
              lineHeight: 1.05,
              letterSpacing: '.14em',
              color: '#fff',
              background: `linear-gradient(90deg, transparent, ${th.block} 12%, ${th.block} 88%, transparent)`,
              borderTop: `.25cqw solid ${th.line}`,
              borderBottom: `.25cqw solid ${th.line}`,
              padding: '.8cqw 3cqw',
              textShadow: '0 .3cqw .8cqw rgba(0,0,0,.6)',
            }}
          >
            {achievement}
          </div>
        )}
        {note && (
          <div style={{ marginTop: '1cqw', fontSize: '2.1cqw', letterSpacing: '.16em', textTransform: 'uppercase', color: 'rgba(255,255,255,.72)' }}>{note}</div>
        )}
      </div>

      {/* footer: org on the left, team logo on the right */}
      <div className="absolute left-0 right-0 bottom-0 flex items-center justify-between" style={{ padding: '2cqw 4.5cqw 2.6cqw', zIndex: 3 }}>
        <div className="flex min-w-0 items-center gap-[1.8cqw]">
          {orgLogo && <img src={orgLogo} alt="" style={{ height: '7cqw', width: '7cqw', objectFit: 'contain', filter: 'drop-shadow(0 0 1cqw rgba(255,255,255,.25))' }} />}
          <div className="min-w-0 text-left">
            <div className="font-display font-extrabold uppercase" style={{ fontSize: '2.8cqw', lineHeight: 1.05, letterSpacing: '.1em', color: '#fff' }}>{orgName}</div>
            <div style={{ fontSize: '1.5cqw', letterSpacing: '.24em', color: th.line, marginTop: '.4cqw' }}>OFFICIAL LINEUP</div>
          </div>
        </div>
        {logo && <img src={logo} alt="" style={{ height: '8cqw', width: '14cqw', objectFit: 'contain', filter: 'drop-shadow(0 1cqw 1.4cqw rgba(0,0,0,.7))' }} />}
      </div>
    </div>
  )
}

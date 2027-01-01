import { MAP_TOOLS, teamColor, pointsStr, arrowPoints, dragRadius, markRadius } from '../../lib/mapCanvas'

/** SVG shapes, drop/rotation markers and team labels on the coaching map. */
export default function MapShapes({ mapMarks, rotationByTeam, dropByTeam, ourTeam, canEdit, selected, startMove, draft, activeTeam, isIndividual }) {
  return (
    <>
<svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
            {/* rotation lines */}
            {Object.entries(rotationByTeam).map(([team, pts]) => (
              pts.length > 1 && (
                <polyline
                  key={team}
                  points={pts.map((m) => `${m.x},${m.y}`).join(' ')}
                  fill="none"
                  stroke={teamColor(team, ourTeam)}
                  strokeWidth="3"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                  opacity="0.9"
                  style={{ pointerEvents: 'none' }}
                />
              )
            ))}

            {/* zone circles */}
            {mapMarks.filter((m) => m.type === 'zone').map((m) => {
              const sel = selected?.id === m.id
              return (
                <g
                  key={m.id}
                  style={{ cursor: canEdit ? 'move' : 'pointer' }}
                  onPointerDown={startMove(m, true)}
                >
                  {/* wide invisible grab ring so a drag never misses the thin outline */}
                  <circle
                    cx={m.x}
                    cy={m.y}
                    r={markRadius(m)}
                    fill="none"
                    stroke="#000"
                    strokeOpacity="0"
                    strokeWidth="18"
                    vectorEffect="non-scaling-stroke"
                    style={{ pointerEvents: 'stroke' }}
                  />
                  <circle
                    cx={m.x}
                    cy={m.y}
                    r={markRadius(m)}
                    fill="none"
                    stroke="#ffffff"
                    strokeOpacity={sel ? 1 : 0.85}
                    strokeWidth={sel ? 3.5 : 2}
                    strokeDasharray="4 3"
                    vectorEffect="non-scaling-stroke"
                    style={{ pointerEvents: 'none' }}
                  />
                </g>
              )
            })}

            {/* flight paths */}
            {mapMarks.filter((m) => m.type === 'flight').map((m) => {
              const pts = Array.isArray(m.points) ? m.points : []
              if (pts.length < 2) return null
              const color = teamColor(m.team, ourTeam)
              const sel = selected?.id === m.id
              return (
                <g key={m.id} style={{ cursor: canEdit ? 'move' : 'pointer' }} onPointerDown={startMove(m)}>
                  {/* wide invisible grab line so a drag never misses the thin path */}
                  <polyline
                    points={pointsStr(pts)}
                    fill="none"
                    stroke="#000"
                    strokeOpacity="0"
                    strokeWidth="18"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                    style={{ pointerEvents: 'stroke' }}
                  />
                  <polyline
                    points={pointsStr(pts)}
                    fill="none"
                    stroke={sel ? '#ffffff' : color}
                    strokeWidth={sel ? 3.5 : 2.5}
                    strokeDasharray="5 3"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                    style={{ pointerEvents: 'none' }}
                  />
                  <polygon points={arrowPoints(pts[0], pts[pts.length - 1])} fill={sel ? '#ffffff' : color} style={{ pointerEvents: 'none' }} />
                </g>
              )
            })}

            {/* pencil drawings */}
            {mapMarks.filter((m) => m.type === 'pencil').map((m) => {
              const pts = Array.isArray(m.points) ? m.points : []
              if (pts.length < 2) return null
              const color = teamColor(m.team, ourTeam)
              const sel = selected?.id === m.id
              return (
                <g
                  key={m.id}
                  style={{ cursor: canEdit ? 'move' : 'pointer' }}
                  onPointerDown={startMove(m)}
                >
                  {/* wide invisible grab line so a drag never misses the stroke */}
                  <polyline
                    points={pointsStr(pts)}
                    fill="none"
                    stroke="#000"
                    strokeOpacity="0"
                    strokeWidth="18"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                    style={{ pointerEvents: 'stroke' }}
                  />
                  <polyline
                    points={pointsStr(pts)}
                    fill="none"
                    stroke={sel ? '#ffffff' : color}
                    strokeWidth={sel ? 4 : 3}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                    opacity="0.95"
                    style={{ pointerEvents: 'none' }}
                  />
                </g>
              )
            })}

            {/* live preview while dragging */}
            {draft?.tool === 'zone' && (
              <circle
                cx={draft.start.x}
                cy={draft.start.y}
                r={dragRadius('zone', draft)}
                fill={teamColor(activeTeam, ourTeam)}
                fillOpacity="0.18"
                stroke={teamColor(activeTeam, ourTeam)}
                strokeWidth="2"
                strokeDasharray="3 2"
                vectorEffect="non-scaling-stroke"
                style={{ pointerEvents: 'none' }}
              />
            )}
            {draft?.tool === 'flight' && (
              <g style={{ pointerEvents: 'none' }}>
                <polyline
                  points={`${draft.start.x},${draft.start.y} ${draft.cur.x},${draft.cur.y}`}
                  fill="none"
                  stroke={teamColor(activeTeam, ourTeam)}
                  strokeWidth="2.5"
                  strokeDasharray="5 3"
                  vectorEffect="non-scaling-stroke"
                  opacity="0.8"
                />
                <polygon points={arrowPoints(draft.start, draft.cur)} fill={teamColor(activeTeam, ourTeam)} opacity="0.8" />
              </g>
            )}
            {draft?.tool === 'pencil' && draft.points.length > 1 && (
              <polyline
                points={pointsStr(draft.points)}
                fill="none"
                stroke={teamColor(activeTeam, ourTeam)}
                strokeWidth="3"
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
                opacity="0.8"
                style={{ pointerEvents: 'none' }}
              />
            )}
          </svg>

          {/* drop labels (D1, D2 … for split drops) + rotation markers */}
          {mapMarks.filter((m) => m.type === 'drop' || m.type === 'rotation').map((m) => {
            const color = teamColor(m.team, ourTeam)
            const t = MAP_TOOLS.find((x) => x.key === m.type) || MAP_TOOLS[0]
            const n = m.type === 'rotation'
              ? (rotationByTeam[m.team || ourTeam] || []).findIndex((r) => r.id === m.id) + 1
              : (dropByTeam[m.team || ourTeam] || []).indexOf(m.id) + 1
            const dotOnly = isIndividual && m.type === 'drop'
            const label = dotOnly ? '' : (m.type === 'drop' ? `D${n || 1}` : (n || t.code))
            return (
              <button
                key={m.id}
                type="button"
                onPointerDown={startMove(m)}
                title={`${t.label}${m.team ? ` · ${m.team}` : ''}${m.author ? ` (by ${m.author})` : ''}`}
                className={`absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full transition ${
                  dotOnly
                    ? `h-5 w-5 bg-transparent ${selected?.id === m.id ? 'z-10 scale-125' : ''}`
                    : `h-5 w-5 border-2 text-[9px] font-bold shadow-lg ${
                      selected?.id === m.id ? 'z-10 scale-125 border-white' : 'border-white/80'
                    }`
                } ${canEdit ? 'cursor-move' : ''}`}
                style={dotOnly
                  ? { left: `${m.x}%`, top: `${m.y}%` }
                  : { left: `${m.x}%`, top: `${m.y}%`, background: color, color: '#fff' }}
              >
                {dotOnly
                  ? <span className="block h-2.5 w-2.5 rounded-full border border-white/80 shadow" style={{ background: color }} />
                  : label}
              </button>
            )
          })}
            {!isIndividual && mapMarks.filter((m) => m.type === 'drop' && m.team).map((m) => (
              <span
                key={`t-${m.id}`}
                className="pointer-events-none absolute -translate-x-1/2 translate-y-2.5 whitespace-nowrap rounded bg-black/75 px-1.5 py-0.5 text-[9px] font-semibold text-white"
                style={{ left: `${m.x}%`, top: `${m.y}%` }}
              >
                {m.team}
              </span>
            ))}

    </>
  )
}

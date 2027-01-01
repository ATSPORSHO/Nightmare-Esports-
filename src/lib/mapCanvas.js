import erangel from '../assets/maps/erangel.jpg'
import miramar from '../assets/maps/miramar.jpg'
import rondo from '../assets/maps/rondo.jpg'

export const MAPS = [
  { key: 'erangel', name: 'Erangel', img: erangel },
  { key: 'miramar', name: 'Miramar', img: miramar },
  { key: 'rondo', name: 'Rondo', img: rondo },
]

export const MAP_TOOLS = [
  { key: 'drop', label: 'Drop location', code: 'D' },
  { key: 'rotation', label: 'Rotation', code: 'R' },
  { key: 'zone', label: 'Zone circle', code: 'Z' },
  { key: 'pencil', label: 'Pencil', code: 'P' },
  { key: 'flight', label: 'Flight path', code: 'F' },
]

export const DRAG_TOOLS = ['zone', 'pencil', 'flight']
export const DEFAULT_RADIUS = { drop: 6, zone: 10 }
export const MAX_RADIUS = { drop: 40, zone: 60 }

export const TEAM_COLORS = ['#e11d2e', '#f5a524', '#2d66dc', '#12b98c', '#a855f7', '#ec4899', '#06b6d4', '#84cc16']

export const OTHER_TEAM = '__other__'

export const clamp = (v) => Math.min(100, Math.max(0, v))

export function teamColor(team, ourTeam) {
  if (!team || team === ourTeam) return TEAM_COLORS[0]
  let h = 0
  for (const c of team) h = (h * 31 + c.charCodeAt(0)) % 9973
  return TEAM_COLORS[(h % (TEAM_COLORS.length - 1)) + 1]
}

export const pointsStr = (pts) => (Array.isArray(pts) ? pts.map((p) => `${p.x},${p.y}`).join(' ') : '')

// arrow head polygon at the end point of a flight path
export function arrowPoints(from, to, size = 3.2) {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const len = Math.hypot(dx, dy) || 1
  const ux = dx / len
  const uy = dy / len
  const bx = to.x - ux * size
  const by = to.y - uy * size
  const px = -uy
  const py = ux
  const w = size * 0.5
  return `${to.x},${to.y} ${bx + px * w},${by + py * w} ${bx - px * w},${by - py * w}`
}

export const dragRadius = (tool, d) => {
  const dist = Math.hypot(d.cur.x - d.start.x, d.cur.y - d.start.y)
  const def = DEFAULT_RADIUS[tool] || 10
  return dist < 2.5 ? def : Math.min(MAX_RADIUS[tool] || 60, dist)
}

export const markRadius = (m) => m.radius || DEFAULT_RADIUS[m.type] || 10

// move a marker (and its points, for lines) by a percent offset
export const shiftMark = (m, dx, dy) => {
  const next = { ...m, x: clamp(m.x + dx), y: clamp(m.y + dy) }
  if (Array.isArray(m.points)) next.points = m.points.map((p) => ({ x: clamp(p.x + dx), y: clamp(p.y + dy) }))
  return next
}

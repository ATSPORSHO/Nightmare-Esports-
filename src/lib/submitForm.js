import { emptyImageResult } from './analyzeScreenshot'

export const toInt = (v) => {
  const n = parseInt(String(v ?? '').replace(/[^0-9-]/g, ''), 10)
  return Number.isFinite(n) ? n : 0
}
export const toNum = (v) => {
  const n = parseFloat(String(v ?? '').replace(',', '.').replace(/[^0-9.-]/g, ''))
  return Number.isFinite(n) ? n : 0
}
export const toIntOrNull = (v) => {
  if (v === '' || v === null || v === undefined) return null
  const n = parseInt(String(v).replace(/[^0-9]/g, ''), 10)
  return Number.isFinite(n) ? n : null
}

export const fmtSchedule = (m) => {
  const date = m.match_date
    ? new Date(m.match_date + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
    : ''
  const time = String(m.match_time || '').slice(0, 5)
  return [date, time, m.stage, m.map].filter(Boolean).join(' · ')
}

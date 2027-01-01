import { supabase } from './supabase'

/** Send the drawn map plan to the coach-map edge function and get the help report. */
export async function getMapHelp(payload) {
  const { data, error } = await supabase.functions.invoke('coach-map', { body: payload })

  if (error) {
    let msg = error.message || 'Could not analyze this plan.'
    try {
      const ctx = error.context
      if (ctx && typeof ctx.json === 'function') {
        const j = await ctx.json()
        if (j?.error) msg = j.error
      }
    } catch { /* keep the generic message */ }
    if (/Failed to send a request|Failed to fetch/i.test(msg)) {
      msg = 'The map coach is not available yet. Ask the admin to deploy the coach-map function.'
    }
    throw new Error(msg)
  }
  if (!data?.ok) throw new Error(data?.error || 'Could not analyze this plan.')

  const r = data.result || {}
  const list = (v) => (Array.isArray(v) ? v : [])
  return {
    summary: r.summary || '',
    flight_guide: r.flight_guide || '',
    zone_plan: r.zone_plan || '',
    steps: list(r.steps).filter((s) => s?.phase && s?.action),
    team_reads: list(r.team_reads).filter((t) => t?.team && t?.read),
    outcomes: list(r.outcomes).filter((o) => o?.scenario && o?.what_happens),
    best_option: r.best_option || '',
    do_now: list(r.do_now).filter(Boolean),
  }
}

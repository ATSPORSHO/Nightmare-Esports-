import { Lightbulb, Loader2, Users, AlertTriangle, CheckCircle2 } from 'lucide-react'

/** "Need Help?" card for the coaching map canvas: buttons + coach report. */
export default function MapHelp({ help, helpBusy, helpErr, isIndividual, hasMarks, onAsk }) {
  return (
    <div className="card !p-3">
      <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-white">
        <Lightbulb size={13} className="text-accent" /> Need Help?
      </div>
      <p className="mb-2 text-[11px] leading-relaxed text-slate-500">
        {isIndividual
          ? 'The coach reads your drop, flight path, zones and rotation line, then explains what to do.'
          : 'The coach reads all drops, flight path, zones and rotations on the tournament plan, then explains what to do.'}
      </p>
      <div className="space-y-1.5">
        <button
          type="button"
          className="btn-primary btn-sm w-full"
          onClick={() => onAsk('help')}
          disabled={Boolean(helpBusy) || !hasMarks}
        >
          {helpBusy === 'help' ? <Loader2 size={13} className="animate-spin" /> : <Lightbulb size={13} />}
          {helpBusy === 'help' ? 'Coach is thinking…' : 'Need Help?'}
        </button>
        {!isIndividual && (
          <button
            type="button"
            className="btn-ghost btn-sm w-full"
            onClick={() => onAsk('teams')}
            disabled={Boolean(helpBusy) || !hasMarks}
          >
            {helpBusy === 'teams' ? <Loader2 size={13} className="animate-spin" /> : <Users size={13} />}
            {helpBusy === 'teams' ? 'Coach is thinking…' : 'Other teams analysis'}
          </button>
        )}
      </div>
      {!hasMarks && (
        <p className="mt-1.5 text-[11px] text-slate-500">Add your drop, flight path, rotation and zones first.</p>
      )}
      {helpErr && (
        <div className="mt-2 flex items-start gap-1.5 rounded-lg border border-red-500/40 bg-red-500/10 px-2 py-1.5 text-[11px] text-red-200">
          <AlertTriangle size={12} className="mt-0.5 shrink-0" /> {helpErr}
        </div>
      )}
      {help && (
        <div className="mt-2 space-y-2 border-t border-ink-700 pt-2 text-[11px]">
          <div className="text-[10px] font-semibold uppercase tracking-wide text-accent">
            {help.action === 'teams' ? 'Other teams analysis' : 'Coach help'}
          </div>
          {help.summary && <p className="leading-relaxed text-slate-200">{help.summary}</p>}

          {help.flight_guide && (
            <div>
              <div className="mb-0.5 font-semibold text-white">Plane path & drop</div>
              <p className="leading-relaxed text-slate-400">{help.flight_guide}</p>
            </div>
          )}

          {help.zone_plan && (
            <div>
              <div className="mb-0.5 font-semibold text-white">Zone rotation plan</div>
              <p className="leading-relaxed text-slate-400">{help.zone_plan}</p>
            </div>
          )}

          {help.team_reads.length > 0 && (
            <div>
              <div className="mb-0.5 font-semibold text-white">Other teams' drop</div>
              <div className="space-y-1.5">
                {help.team_reads.map((t, i) => (
                  <div key={i} className="rounded-lg border border-ink-700 bg-ink-850 px-2 py-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white">{t.team}</span>
                      <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-semibold uppercase ${
                        t.threat === 'high' ? 'bg-red-500/20 text-red-300'
                          : t.threat === 'medium' ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-emerald-500/20 text-emerald-300'
                      }`}>{t.threat} threat</span>
                    </div>
                    <p className="mt-0.5 leading-relaxed text-slate-400">{t.read}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {help.steps.length > 0 && (
            <div>
              <div className="mb-0.5 font-semibold text-white">Step by step</div>
              <ol className="space-y-1">
                {help.steps.map((s, i) => (
                  <li key={i} className="rounded-lg border border-ink-700 bg-ink-850 px-2 py-1.5">
                    <div className="font-semibold text-white">{i + 1}. {s.phase}</div>
                    <div className="text-slate-300">{s.action}</div>
                    {s.why && <div className="mt-0.5 text-slate-500">Why: {s.why}</div>}
                  </li>
                ))}
              </ol>
            </div>
          )}

          {help.outcomes.length > 0 && (
            <div>
              <div className="mb-0.5 font-semibold text-white">Possible outcomes</div>
              <div className="space-y-1.5">
                {help.outcomes.map((o, i) => (
                  <div key={i} className={`rounded-lg border px-2 py-1.5 ${
                    o.good_for_us ? 'border-emerald-500/40 bg-emerald-500/5' : 'border-ink-700 bg-ink-850'
                  }`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white">{o.scenario}</span>
                      <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-semibold uppercase ${
                        o.good_for_us ? 'bg-emerald-500/20 text-emerald-300' : 'bg-red-500/20 text-red-300'
                      }`}>{o.good_for_us ? 'Good for us' : 'Bad for us'}</span>
                    </div>
                    <div className="text-[10px] uppercase tracking-wide text-slate-500">Chance: {o.chance}</div>
                    <p className="mt-0.5 leading-relaxed text-slate-400">{o.what_happens}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {help.best_option && (
            <div className="rounded-lg border border-accent/50 bg-accent/10 px-2 py-1.5">
              <div className="mb-0.5 font-semibold text-white">Best option for us</div>
              <p className="leading-relaxed text-slate-200">{help.best_option}</p>
            </div>
          )}

          {help.do_now.length > 0 && (
            <div>
              <div className="mb-0.5 font-semibold text-white">Do now</div>
              <ul className="space-y-0.5">
                {help.do_now.map((x, i) => (
                  <li key={i} className="flex items-start gap-1.5 text-slate-300">
                    <CheckCircle2 size={11} className="mt-0.5 shrink-0 text-emerald-400" /> {x}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

import { STAGES, type StageInfo } from '../../lib/citizenReport'

/**
 * The one progress line a citizen sees for a report: five stages, the current one marked, and a sentence on what it means and what happens next.
 * A report the team did not take forward shows a plain notice instead of a line, never a stage.
 */
const TONE: Record<StageInfo['tone'], string> = {
  waiting: 'border-ink-200 bg-ink-50 text-ink-700',
  working: 'border-sky-200 bg-sky-50 text-sky-900',
  done: 'border-green-200 bg-green-50 text-green-900',
  stopped: 'border-amber-300 bg-amber-50 text-amber-900',
}

export default function StageTracker({ stage, showNext = true }: { stage: StageInfo; showNext?: boolean }) {
  if (stage.index < 0) {
    return (
      <div className={`rounded-lg border px-3 py-2 text-xs ${TONE.stopped}`} role="status">
        <p className="font-semibold">{stage.label}</p>
        {showNext && <p className="mt-0.5">{stage.next}</p>}
      </div>
    )
  }
  return (
    <div>
      <ol className="flex items-start" aria-label="Progress of your report">
        {STAGES.map((label, i) => {
          const done = i < stage.index
          const current = i === stage.index
          return (
            <li key={label} className="relative flex min-w-0 flex-1 flex-col items-center" aria-current={current ? 'step' : undefined}>
              {i > 0 && <span aria-hidden="true" className={`absolute right-1/2 top-[7px] h-0.5 w-full ${i <= stage.index ? 'bg-brand-600' : 'bg-ink-200'}`} />}
              <span
                aria-hidden="true"
                className={`relative z-[1] h-4 w-4 rounded-full border-2 ${done ? 'border-brand-600 bg-brand-600' : current ? 'border-brand-600 bg-white ring-4 ring-brand-600/15' : 'border-ink-200 bg-white'}`}
              />
              <span className={`mt-1 px-0.5 text-center text-[10px] leading-tight ${current ? 'font-semibold text-ink-900' : done ? 'text-ink-600' : 'text-ink-400'}`}>{label}</span>
            </li>
          )
        })}
      </ol>
      {showNext && (
        <p className={`mt-2.5 rounded-lg border px-3 py-2 text-xs leading-snug ${TONE[stage.tone]}`} role="status">
          <span className="font-semibold">{stage.label}.</span> {stage.next}
        </p>
      )}
    </div>
  )
}

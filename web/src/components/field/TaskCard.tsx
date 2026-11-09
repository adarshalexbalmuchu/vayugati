import { ago, referenceCode } from '../../lib/citizenReport'
import { WAITING_TEXT, categoryWords, fieldAction, priorityWords } from '../../lib/fieldWork'

/** One report in the officer's queue, in plain words: how urgent, what kind, what the citizen wrote, and the one thing the officer can do next (or why there is none). */
export interface TaskCardItem {
  id: number
  description: string | null
  ai_category: string | null
  photo_url: string | null
  status: string
  created_at: string
}

export default function TaskCard({ item, rank, score, busy, onAct }: { item: TaskCardItem; rank: number; score: number; busy: boolean; onAct: () => void }) {
  const action = fieldAction(item.status)
  const pr = priorityWords(score)
  return (
    <li className="px-4 py-4">
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="w-4 pt-0.5 text-center text-sm font-bold text-ink-300">{rank}</span>
        {item.photo_url && (
          <a href={item.photo_url} target="_blank" rel="noreferrer" className="shrink-0">
            <img src={item.photo_url} alt="Photo from the citizen" className="h-16 w-16 rounded-xl object-cover" />
          </a>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${pr.cls}`}>{pr.label}</span>
            <span className="text-xs font-semibold text-ink-700">{categoryWords(item.ai_category)}</span>
            <span className="font-mono text-[11px] text-ink-400">{referenceCode(item.id)}</span>
          </div>
          <p className="mt-1 text-sm text-ink-900">{item.description || '(no description)'}</p>
          <p className="mt-1 text-[11px] text-ink-400">{ago(item.created_at)}</p>
        </div>
      </div>
      <div className="mt-3 pl-7">
        {action ? (
          <button type="button" disabled={busy} onClick={onAct} className="focus-ring w-full rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60 sm:w-auto">
            {action.label}
          </button>
        ) : (
          <p className="rounded-lg bg-ink-50 px-3 py-2 text-xs text-ink-600">{WAITING_TEXT[item.status] ?? 'Waiting for the next step.'}</p>
        )}
      </div>
    </li>
  )
}

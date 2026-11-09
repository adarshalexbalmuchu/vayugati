import { useEffect, useState, type ReactNode } from 'react'
import { STRINGS, ago, referenceCode, reportStage } from '../../lib/citizenReport'
import StageTracker from './StageTracker'

/** The citizen's reports, each with the one progress line. The incident's own status (when the report has joined one) is loaded here and wins over the report's. */
export interface MyReportItem {
  id: number
  description: string | null
  status: string
  created_at: string
  incident_id: number | null
  hindi_advisory?: string | null
}

export interface MyReportsProps {
  items: MyReportItem[]
  /** The incident's status word, or null if it cannot be read. */
  loadIncidentStatus?: (incidentId: number) => Promise<string | null>
  /** What to show under "Details" (the incident's timeline and checks). */
  renderDetails?: (item: MyReportItem) => ReactNode
}

function Row({ item, loadIncidentStatus, renderDetails }: { item: MyReportItem } & Omit<MyReportsProps, 'items'>) {
  const [incidentStatus, setIncidentStatus] = useState<string | null>(null)
  const [openDetails, setOpenDetails] = useState(false)
  useEffect(() => {
    if (item.incident_id == null || !loadIncidentStatus) return
    let cancelled = false
    loadIncidentStatus(item.incident_id).then((s) => { if (!cancelled) setIncidentStatus(s) }).catch(() => { /* the report's own status is used */ })
    return () => { cancelled = true }
  }, [item.incident_id, loadIncidentStatus])

  const stage = reportStage(item.status, incidentStatus)
  return (
    <li className="px-4 py-4">
      <div className="flex items-start justify-between gap-3">
        <p className="line-clamp-2 min-w-0 text-sm font-medium text-ink-900">{item.description ?? '(no description)'}</p>
        <span className="shrink-0 font-mono text-[11px] text-ink-400">{referenceCode(item.id)}</span>
      </div>
      <p className="mt-0.5 text-[11px] text-ink-400">{ago(item.created_at)}</p>
      {item.hindi_advisory && <p className="mt-1 text-xs text-ink-500">{item.hindi_advisory}</p>}
      <div className="mt-3"><StageTracker stage={stage} /></div>
      {item.incident_id != null && renderDetails && (
        <div className="mt-2">
          <button type="button" onClick={() => setOpenDetails((o) => !o)} aria-expanded={openDetails} className="focus-ring rounded text-xs font-semibold text-brand-700 hover:underline">
            {openDetails ? STRINGS.hide : STRINGS.details}
          </button>
          {openDetails && <div className="mt-2">{renderDetails(item)}</div>}
        </div>
      )}
    </li>
  )
}

export default function MyReports({ items, loadIncidentStatus, renderDetails }: MyReportsProps) {
  return (
    <section className="rounded-2xl border border-ink-900/10 bg-white shadow-sm" aria-labelledby="my-reports">
      <h2 id="my-reports" className="border-b border-ink-900/5 px-4 py-3 text-sm font-bold text-ink-900">{STRINGS.myReports}</h2>
      {items.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-ink-400">{STRINGS.noReports}</p>
      ) : (
        <ul className="divide-y divide-ink-900/5">
          {items.map((it) => <Row key={it.id} item={it} loadIncidentStatus={loadIncidentStatus} renderDetails={renderDetails} />)}
        </ul>
      )}
    </section>
  )
}

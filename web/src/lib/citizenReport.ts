/**
 * The rules of the citizen's report-and-follow screen, kept apart from the screen so they can be tested and, later, translated: every word a citizen reads here is in this file.
 *
 * One status vocabulary. A report has its own status (submitted ... rejected) and, once it joins an incident, the incident has another (detected ... closed). The citizen sees one
 * five-stage line built from both, and each stage says what happens next. No stage promises a time, and "Closed" never claims the air improved: that is said only where the impact
 * evaluation says so (see `CitizenIncidentCard`).
 */

export interface ReportCategory { key: string; label: string; hint: string }

/** The kinds of source a citizen can pick. `key` is the database's `source_category`; the label is written into the report text, which the classifier reads. */
export const REPORT_CATEGORIES: ReportCategory[] = [
  { key: 'open_burning', label: 'Burning', hint: 'Waste, leaves or crop residue being burnt' },
  { key: 'construction_dust', label: 'Construction dust', hint: 'Building work, demolition, heaps of sand or soil' },
  { key: 'industrial', label: 'Factory, kiln or mine', hint: 'Chimney smoke, brick kiln, coal or ore dust' },
  { key: 'vehicular', label: 'Vehicle smoke', hint: 'Smoky vehicles, idling traffic' },
  { key: 'road_dust', label: 'Road dust', hint: 'Dust from roads and trucks' },
  { key: 'waste', label: 'Waste dumped', hint: 'Dumping or a landfill' },
  { key: 'other', label: 'Something else', hint: 'Anything else you think is polluting the air' },
]

export const MIN_TEXT = 8
export const MAX_TEXT = 600

/** The text saved with the report: the chosen type first, then what the citizen wrote. */
export function composeDescription(categoryKey: string | null, text: string): string {
  const cat = REPORT_CATEGORIES.find((c) => c.key === categoryKey)
  const body = text.trim()
  return cat ? `${cat.label}: ${body}` : body
}

export interface ReportDraft { category: string | null; text: string; hasLocation: boolean }

/** What is still missing, in plain words (empty when the report can be sent). Location is asked for but never required: a report without it is still read. */
export function reportProblems(d: ReportDraft): string[] {
  const out: string[] = []
  if (!d.category) out.push('Choose what kind of problem it is.')
  const n = d.text.trim().length
  if (n < MIN_TEXT) out.push(`Say a little more (at least ${MIN_TEXT} letters): where it is and what you see.`)
  if (n > MAX_TEXT) out.push(`Please keep it under ${MAX_TEXT} letters.`)
  return out
}

/** A short code the citizen can quote: VG followed by the report number, six digits. */
export function referenceCode(id: number): string {
  return `VG-${String(Math.max(0, Math.trunc(id))).padStart(6, '0')}`
}

export const STAGES = ['Received', 'Being checked', 'Action underway', 'Result being checked', 'Closed'] as const

export interface StageInfo {
  /** 0 to 4 for the five stages; -1 for a report the team did not take forward. */
  index: number
  label: string
  /** What this means and what happens next, one or two plain sentences. */
  next: string
  tone: 'waiting' | 'working' | 'done' | 'stopped'
}

const BY_INDEX: Omit<StageInfo, 'index'>[] = [
  { label: STAGES[0], next: 'We have your report. A person will look at it and decide what to check.', tone: 'waiting' },
  { label: STAGES[1], next: 'The team is working out what is causing this and where it comes from.', tone: 'working' },
  { label: STAGES[2], next: 'The responsible authority has been told, and action is planned or under way.', tone: 'working' },
  { label: STAGES[3], next: 'The work is done. We are now checking whether the air actually improved.', tone: 'working' },
  { label: STAGES[4], next: 'This has been closed. If the problem comes back, report it again and mention this number.', tone: 'done' },
]

/** Incident status to stage. Several internal states share one public stage on purpose: the exact step of an enforcement process is not public. */
const FROM_INCIDENT: Record<string, number> = {
  detected: 0,
  under_review: 1,
  evidence_gathering: 1,
  routed: 2,
  action_approved: 2,
  action_dispatched: 2,
  in_progress: 2,
  verifying: 3,
  closed: 4,
}

const FROM_REPORT: Record<string, number> = { submitted: 0, verified: 1, assigned: 2, acted: 2, resolved: 4 }

/** The stage of one report. The incident, when there is one, knows more than the report does, so it wins; otherwise the report's own status is used. */
export function reportStage(reportStatus: string, incidentStatus?: string | null): StageInfo {
  if (reportStatus === 'rejected') {
    return {
      index: -1, label: 'Not taken forward', tone: 'stopped',
      next: 'The team did not take this forward. If you can add a photo or the exact place, send a new report.',
    }
  }
  const idx = (incidentStatus != null ? FROM_INCIDENT[incidentStatus] : undefined) ?? FROM_REPORT[reportStatus] ?? 0
  return { index: idx, ...BY_INDEX[idx] }
}

/** "3 hours ago" style, in whole units, never more precise than it knows. */
export function ago(ts: string | null, now: number = Date.now()): string {
  if (!ts) return ''
  const mins = Math.floor((now - new Date(ts).getTime()) / 60_000)
  if (!Number.isFinite(mins) || mins < 0) return ''
  if (mins < 2) return 'just now'
  if (mins < 60) return `${mins} minutes ago`
  const h = Math.floor(mins / 60)
  if (h < 24) return h === 1 ? '1 hour ago' : `${h} hours ago`
  const d = Math.floor(h / 24)
  return d === 1 ? 'yesterday' : `${d} days ago`
}

export const STRINGS = {
  reportTitle: 'Report a problem',
  reportLead: 'Tell us about something that is polluting the air near you.',
  stepWhat: 'What is it?',
  stepWhere: 'Where is it?',
  stepSend: 'Photo and send',
  next: 'Next',
  back: 'Back',
  send: 'Send report',
  sending: 'Sending…',
  addPhoto: 'Add a photo',
  changePhoto: 'Change photo',
  useLocation: 'Use my location',
  locating: 'Finding you…',
  locationAdded: 'Location added',
  locationNote: 'Your exact position is shared only with the team that handles reports.',
  noLocation: 'You can send without a location, but a place helps the team find it.',
  receiptTitle: 'Report received',
  receiptNext: 'What happens next: a person looks at your report, and you can follow it below. We cannot promise a time.',
  myReports: 'My reports',
  noReports: 'Your reports will appear here.',
  details: 'Details',
  hide: 'Hide',
  airToday: 'Air near you today',
} as const

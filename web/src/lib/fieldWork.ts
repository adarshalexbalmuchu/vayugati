import type { ReportStatus } from './data'

/**
 * The rules of the field officer's screen, kept apart from it so they can be tested and translated.
 *
 * Nothing moves forward without something to show for it. An officer can CHECK a report (what did you find?) and mark WORK DONE (what was done, with a photo). There is no
 * one-tap "resolve": whether the air actually improved is checked afterwards by the command centre from the impact evaluation, never by the officer's own say-so.
 * The note, the photo link and the place travel with the status change (the `update_report_status` call already carries a note into the report's event log).
 */
export interface FieldAction {
  key: 'check' | 'work_done'
  label: string
  next: ReportStatus
  /** The question the officer answers. */
  prompt: string
  hint: string
  needsPhoto: boolean
  minNote: number
}

export const FIELD_ACTIONS: Record<string, FieldAction> = {
  submitted: { key: 'check', label: 'Check it', next: 'verified', prompt: 'What did you find?', hint: 'Go to the place if you can. Say what you saw: is it there, how big, what is causing it.', needsPhoto: false, minNote: 10 },
  verified: { key: 'work_done', label: 'Work done', next: 'acted', prompt: 'What was done?', hint: 'Say what action was taken. Add a photo of the place after the work.', needsPhoto: true, minNote: 10 },
  assigned: { key: 'work_done', label: 'Work done', next: 'acted', prompt: 'What was done?', hint: 'Say what action was taken. Add a photo of the place after the work.', needsPhoto: true, minNote: 10 },
}

/** The action open to an officer on a report in this status, or null (nothing to do: the report is waiting for someone else). */
export const fieldAction = (status: string): FieldAction | null => FIELD_ACTIONS[status] ?? null

export const WAITING_TEXT: Record<string, string> = {
  acted: 'Work recorded. The command centre checks whether it helped.',
  resolved: 'Closed.',
  rejected: 'Not taken forward.',
}

/** What is missing before the officer can send, in plain words. */
export function proofProblems(a: FieldAction, p: { note: string; hasPhoto: boolean }): string[] {
  const out: string[] = []
  if (p.note.trim().length < a.minNote) out.push(`Write a few words (at least ${a.minNote} letters) so the next person knows what happened.`)
  if (a.needsPhoto && !p.hasPhoto) out.push('Add a photo of the place.')
  return out
}

/** The note saved with the status change: the officer's words, then the photo link and the place when there are some. */
export function composeFieldNote(p: { note: string; photoUrl?: string | null; coords?: { lat: number; lng: number } | null }): string {
  const lines = [p.note.trim()]
  if (p.photoUrl) lines.push(`Photo: ${p.photoUrl}`)
  if (p.coords) lines.push(`Place: ${p.coords.lat.toFixed(5)}, ${p.coords.lng.toFixed(5)}`)
  return lines.join('\n')
}

const CATEGORY_WORDS: Record<string, string> = {
  construction_dust: 'Construction dust', road_dust: 'Road dust', open_burning: 'Burning', industrial: 'Factory, kiln or mine',
  vehicular: 'Vehicle smoke', waste: 'Waste dumped', other: 'Something else', mixed: 'Several causes', unresolved: 'Cause not yet known',
}
/** A source category in the citizen's words. */
export const categoryWords = (c: string | null): string => (c ? CATEGORY_WORDS[c] ?? 'Something else' : 'Not yet sorted')

/** Priority in words, from the queue's own score (the ranking itself is unchanged). */
export function priorityWords(score: number): { label: 'High' | 'Medium' | 'Low'; cls: string } {
  if (score >= 4) return { label: 'High', cls: 'bg-red-100 text-red-800' }
  if (score >= 2.5) return { label: 'Medium', cls: 'bg-orange-100 text-orange-800' }
  return { label: 'Low', cls: 'bg-ink-100 text-ink-700' }
}

/**
 * The station card's "What it reported": wording and chart geometry for station_status.json
 * (built by ingest/scripts/jharkhand/station_status.py from the hourly readings of the CPCB feed).
 * Pure: no React, no MapLibre, no DOM.
 *
 * What it says and does not say: the checks are ours (two rules, stated in the file and shown on the card) applied to the readings the feed
 * published. A flag is a prompt to look at the readings; the card never says a monitor is faulty, and it names the rules it used.
 */

export interface PollutantCheck {
  unit: string
  first_day: string
  last_day: string
  days_with_data: number
  /** Hourly readings each day of the window has, 0 to 24. */
  hours: number[]
  /** Day numbers (0 = start_day) the "barely moved" check flagged. */
  flat: number[]
  /** Day numbers the "same value for hours" check flagged (a non-zero value repeated). */
  repeat: number[]
  /** Day numbers the "zero for hours" check flagged. */
  zero: number[]
  /** Daily mean for days with 18 or more hours, else null. */
  mean: (number | null)[]
}

export interface StationCheck {
  openaq_id: number
  name: string
  last_reading_utc: string
  pollutants: Record<string, PollutantCheck>
}

export interface StationStatusFile {
  generated: string
  start_day: string
  n_days: number
  /** Stations in the pull, the ones shown and their neighbours. */
  stations_read: number
  /** Day numbers on which none of those stations had any reading. */
  days_no_station: number[]
  source: string
  rules: { A: string; B: string; C: string }
  stations: StationCheck[]
}

export const POLLUTANT_ORDER = ['pm25', 'pm10', 'no2', 'so2', 'co', 'o3'] as const
export const POLLUTANT_LABEL: Record<string, string> = { pm25: 'PM2.5', pm10: 'PM10', no2: 'NO₂', so2: 'SO₂', co: 'CO', o3: 'O₃' }

const days = (n: number) => `${n.toLocaleString('en-IN')} ${n === 1 ? 'day' : 'days'}`

/** One line for a pollutant: the facts, no verdict. `stationLastDay` is the newest day any pollutant of the station has; a pollutant that stopped earlier says so. */
export function summaryLine(p: PollutantCheck, stationLastDay?: string): string {
  const parts = [`readings on ${days(p.days_with_data)}`]
  if (p.flat.length) parts.push(`${days(p.flat.length)} barely moved`)
  if (p.repeat.length) parts.push(`${days(p.repeat.length)} with 12 or more identical hours`)
  if (p.zero.length) parts.push(`${days(p.zero.length)} with 12 or more hours of zero`)
  if (!p.flat.length && !p.repeat.length && !p.zero.length) parts.push('no day flagged')
  if (stationLastDay && p.last_day < stationLastDay) parts.push(`last reading ${dayLabel(p.last_day)}`)
  return parts.join(' · ')
}

/** Hours a day needs before it gets a daily average (the same limit station_status.py uses). */
export const FULL_DAY_HOURS = 18

/** What a day looks like: enough hours, only some, none, or marked by one of our three checks. */
export type DayState = 'full' | 'part' | 'none' | 'marked'

export function dayStates(p: PollutantCheck): DayState[] {
  const marked = new Set([...p.flat, ...p.repeat, ...p.zero])
  return p.hours.map((h, i) => (h === 0 ? 'none' : marked.has(i) ? 'marked' : h >= FULL_DAY_HOURS ? 'full' : 'part'))
}

export const fullDays = (p: PollutantCheck): number => p.hours.filter((h) => h >= FULL_DAY_HOURS).length

/** Neighbouring days in the same state, joined, so the strip draws without seams. */
export function dayRuns(states: DayState[]): { from: number; length: number; state: DayState }[] {
  const out: { from: number; length: number; state: DayState }[] = []
  states.forEach((state, i) => {
    const last = out[out.length - 1]
    if (last && last.state === state) last.length += 1
    else out.push({ from: i, length: 1, state })
  })
  return out
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** Every third month start in the window, as a share (0 to 1) of its width. Only the first carries the year: the narrow panel has no room for two. */
export function monthTicks(startDay: string, nDays: number): { at: number; label: string }[] {
  const start = Date.parse(`${startDay}T00:00:00Z`)
  const out: { at: number; label: string }[] = []
  let months = 0
  for (let i = 0; i < nDays; i++) {
    const d = new Date(start + i * 86_400_000)
    if (d.getUTCDate() !== 1) continue
    if (months % 3 === 0) out.push({ at: i / nDays, label: out.length ? MONTHS[d.getUTCMonth()] : `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}` })
    months += 1
  }
  return out
}

/** Geometry of the daily-mean line: x by day number (the middle of that day's place in the strip), y by value, min at the bottom. */
export function chartGeometry(p: PollutantCheck, w: number, h: number, pad = 4, standard?: number): { path: string; min: number | null; max: number | null; standardY?: number } {
  const n = p.mean.length
  const vals = p.mean.filter((v): v is number => v != null)
  if (!n || !vals.length) return { path: '', min: null, max: null }
  const min = Math.min(...vals)
  const max = Math.max(...vals)
  const x = (i: number) => ((i + 0.5) / n) * w
  // with a standard to compare with, the scale starts at nothing and reaches the standard, so heights can be read against it
  const [low, high] = standard == null ? [min, max] : [0, Math.max(max, standard)]
  const y = (v: number) => (high === low ? h / 2 : pad + (1 - (v - low) / (high - low)) * (h - 2 * pad))
  let path = ''
  let pen = false
  p.mean.forEach((v, i) => {
    if (v == null) {
      pen = false
      return
    }
    path += `${pen ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`
    pen = true
  })
  return standard == null ? { path, min, max } : { path, min, max, standardY: y(standard) }
}

/** "1 Nov 2025" from "2025-11-01". */
export function dayLabel(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  if (!y || !m || !d) return iso
  return `${d} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]} ${y}`
}

export function findStation(file: StationStatusFile | null, openaqId: number): StationCheck | null {
  return file?.stations.find((s) => s.openaq_id === openaqId) ?? null
}

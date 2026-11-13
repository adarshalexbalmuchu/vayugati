/**
 * The station card's "Our check of its readings": wording and chart geometry for station_status.json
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

export interface ChartGeometry {
  /** SVG path of the daily mean, broken where a day has no mean. */
  path: string
  /** Where the "barely moved" days sit on the line. */
  flat: { x: number; y: number }[]
  /** x of the "same value for hours" days (drawn as ticks at the bottom). */
  repeat: number[]
  /** x of the "zero for hours" days (ticks at the bottom, in another colour). */
  zero: number[]
  min: number | null
  max: number | null
}

/** Geometry of the little chart: x by day number, y by daily mean (min at the bottom). */
export function chartGeometry(p: PollutantCheck, w: number, h: number, pad = 4): ChartGeometry {
  const n = p.mean.length
  const vals = p.mean.filter((v): v is number => v != null)
  if (!n || !vals.length) return { path: '', flat: [], repeat: [], zero: [], min: null, max: null }
  const min = Math.min(...vals)
  const max = Math.max(...vals)
  const x = (i: number) => (n > 1 ? (i / (n - 1)) * w : w / 2)
  const y = (v: number) => (max === min ? h / 2 : pad + (1 - (v - min) / (max - min)) * (h - 2 * pad))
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
  const flat = p.flat.filter((d) => p.mean[d] != null).map((d) => ({ x: x(d), y: y(p.mean[d] as number) }))
  return { path, flat, repeat: p.repeat.map(x), zero: p.zero.map(x), min, max }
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

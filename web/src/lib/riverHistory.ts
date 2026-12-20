/** The past readings of a river station (riverhistory.json, ingest/scripts/states/datagov_layers.py) and how one value of them is
 *  set on a chart. The readings are drawn as published: nothing is averaged or graded. */
export interface StationHistory {
  /** days since 1 January 1970, oldest first */
  d: number[]
  [value: string]: (number | null)[]
}
export interface RiverHistoryFile { stations: Record<string, StationHistory> }

export const RIVER_VALUES: { key: string; label: string; unit: string }[] = [
  { key: 'do', label: 'Dissolved oxygen', unit: 'mg/L' },
  { key: 'bod', label: 'Biochemical oxygen demand (BOD)', unit: 'mg/L' },
  { key: 'ph', label: 'Acidity (pH)', unit: '' },
  { key: 'ec', label: 'Conductivity', unit: '\u00B5S/cm' },
  { key: 'tds', label: 'Total dissolved solids', unit: 'mg/L' },
  { key: 'no3', label: 'Nitrate-nitrogen', unit: 'mg/L' },
  { key: 'f', label: 'Fluoride', unit: 'mg/L' },
]

export interface Point { day: number; value: number }

export function series(station: StationHistory, key: string): Point[] {
  return station.d.flatMap((day, i) => {
    const value = station[key]?.[i]
    return value == null ? [] : [{ day, value }]
  })
}

export interface Scale {
  low: number
  high: number
  ticks: number[]
  /** readings drawn at the top or bottom edge because they are outside the scale */
  outside: number
}

/** A scale that a few extreme readings cannot flatten: where the largest is far above nearly all the rest, the scale stops short
 *  of it and those readings are marked at the edge (and counted, so the reader is told). pH does not start at nought. */
export function scaleFor(values: number[], key: string): Scale {
  const sorted = [...values].sort((a, b) => a - b)
  const at = (share: number) => sorted[Math.round(share * (sorted.length - 1))]
  const max = sorted[sorted.length - 1]
  const near = at(0.98)
  const top = near > 0 && max > near * 1.6 ? near * 1.15 : max
  const bottom = key === 'ph' ? Math.max(sorted[0], at(0.02) - 0.5) : 0
  const rough = Math.max(top - bottom, 0.1) / 3
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= rough * 0.999) ?? 10 * power
  const round = (x: number) => Number(x.toPrecision(10))
  const low = round(Math.floor(bottom / step) * step)
  const high = round(Math.max(Math.ceil(top / step - 1e-9) * step, low + step))
  const ticks: number[] = []
  for (let t = low; t <= high + step / 2; t += step) ticks.push(round(t))
  return { low, high, ticks, outside: values.filter((v) => v < low || v > high).length }
}

const YEAR_0 = 1970
export const dayOfYear = (year: number) => Math.round(Date.UTC(year, 0, 1) / 86_400_000)
export const yearOfDay = (day: number) => new Date(day * 86_400_000).getUTCFullYear() || YEAR_0

/** At most five year marks between two days. */
export function yearTicks(from: number, to: number): number[] {
  const first = yearOfDay(from)
  const last = yearOfDay(to)
  const every = [1, 2, 5, 10, 20].find((n) => (last - first) / n <= 4) ?? 20
  const out: number[] = []
  for (let y = Math.ceil(first / every) * every; y <= last; y += every) if (dayOfYear(y) >= from) out.push(y)
  return out
}

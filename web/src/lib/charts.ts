/**
 * What the district charts need and nothing else: where the squares and dots go, and the sentence each chart is headed with.
 * A heading may count (of blocks, of districts) but works out no share, sum or score of our own. Pure.
 */

/** Whole squares out of `total`, by largest remainder, so that they add up to exactly `total`. */
export function squares(values: number[], total = 100): number[] {
  const sum = values.reduce((a, b) => a + Math.max(0, b), 0)
  if (!sum) return values.map(() => 0)
  // published shares that add up to 100 give or take their rounding are used as they are, so a square count never contradicts a share
  const scale = Math.abs(sum - total) <= 1 ? 1 : total / sum
  const exact = values.map((v) => Math.max(0, v) * scale)
  const out = exact.map(Math.floor)
  const order = exact.map((v, i) => [Math.round((v - Math.floor(v)) * 1e6), i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1])
  let left = total - out.reduce((a, b) => a + b, 0)
  for (let k = 0; left > 0; k++, left--) out[order[k % order.length][1]]++
  while (left < 0) { out[out.indexOf(Math.max(...out))]--; left++ }
  return out
}

/** Heights for dots along a line so that none overlap: each takes the free place nearest the line. `xs` in the same units as `r`. */
export function swarm(xs: number[], r: number, gap = 0.4): number[] {
  const d = 2 * r + gap
  const ys = new Array<number>(xs.length).fill(0)
  const placed: [number, number][] = []
  for (const i of xs.map((_, i) => i).sort((a, b) => xs[a] - xs[b] || a - b)) {
    const near = placed.filter(([x]) => Math.abs(x - xs[i]) < d)
    // free places are on the line itself or just touching a neighbour, above or below
    const tries = [0, ...near.flatMap(([x, y]) => { const h = Math.sqrt(d * d - (x - xs[i]) ** 2); return [y + h, y - h] })]
      .sort((a, b) => Math.abs(a) - Math.abs(b) || a - b)
    const y = tries.find((t) => near.every(([x, y2]) => (x - xs[i]) ** 2 + (y2 - t) ** 2 >= d * d - 1e-6)) ?? 0
    ys[i] = y
    placed.push([xs[i], y])
  }
  return ys
}

/** Which rows of a long ranking to show: the top three, this one with a neighbour each side, and the last. -1 marks rows left out. */
export function rankWindow(n: number, at: number): number[] {
  const keep = [...new Set([0, 1, 2, at - 1, at, at + 1, n - 1])].filter((i) => i >= 0 && i < n).sort((a, b) => a - b)
  // a single row left out is shown rather than marked
  return keep.flatMap((i, k) => {
    const gap = k ? i - keep[k - 1] - 1 : 0
    return gap === 0 ? [i] : gap === 1 ? [i - 1, i] : [-1, i]
  })
}

export const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`

const SIMPLE: Record<string, string> = {
  'Tree cover': 'tree cover', Shrubland: 'shrubland', Grassland: 'grassland', Cropland: 'cropland', 'Built-up': 'built-up land',
  'Bare / sparse vegetation': 'bare land', 'Permanent water': 'water', 'Herbaceous wetland': 'wetland',
}

/** "Of every 100 squares of land, about 34 are tree cover and 31 cropland": an estimate, so it says "about". Labels largest first. */
export function landHeading(labels: string[], counts: number[]): string {
  const name = (i: number) => SIMPLE[labels[i]] ?? labels[i].toLowerCase()
  if (!counts.length) return 'Land cover here'
  return counts.length > 1 && counts[1] > 0
    ? `Of every 100 squares of land, about ${counts[0]} are ${name(0)} and ${counts[1]} ${name(1)}`
    : `Of every 100 squares of land, about ${counts[0]} are ${name(0)}`
}

/** From the Board's own ratings of the district's blocks. */
export function groundWaterHeading(categories: (string | null | undefined)[]): string {
  const assessed = categories.filter((c) => c === 'Safe' || c === 'Semi-Critical' || c === 'Critical' || c === 'Over Exploited')
  const n = assessed.length
  if (!n) return 'No block here has been assessed'
  const over = assessed.filter((c) => c === 'Over Exploited').length
  const near = assessed.filter((c) => c === 'Critical' || c === 'Semi-Critical').length
  if (over) return `${over} of ${n} blocks here ${over === 1 ? 'is' : 'are'} rated over-exploited`
  if (near) return `${near} of ${n} blocks here ${near === 1 ? 'is' : 'are'} rated critical or semi-critical`
  return n === 1 ? 'The one assessed block here is rated safe' : `All ${n} assessed blocks here are rated safe`
}

/** `place` counts from the largest. */
export function rankHeading(subject: 'population' | 'forest', name: string, value: string, place: number, of: number): string {
  const rank = place === 1 ? 'the highest' : place === of ? 'the lowest' : ordinal(place)
  return subject === 'population'
    ? `${name}: ${value} people, ${rank} of ${of} districts`
    : `${value} of ${name} is forest, ${rank} of ${of} districts`
}

export function monitorHeading(name: string | null, live: number, manual: number, liveDistricts: number, total: number): string {
  if (name == null) return liveDistricts === 1 ? `Only 1 of ${total} districts has a monitor in the national live feed` : `${liveDistricts} of ${total} districts have a monitor in the national live feed`
  if (live > 0) return liveDistricts === 1 ? `${name} is the only district with a monitor in the national live feed` : `${name} is one of ${liveDistricts} districts with a monitor in the national live feed`
  return manual > 0 ? `${name} has manual monitoring, but no monitor in the national live feed` : `${name} has no monitor in the national live feed or on the manual list`
}

export function forestHeading(parts: { label: string; value: number }[]): string {
  const sum = parts.reduce((a, p) => a + p.value, 0)
  const top = [...parts].sort((a, b) => b.value - a.value)[0]
  if (!top || !sum) return 'Forest by density'
  const kind = `${top.label.toLowerCase()} forest`
  return top.value * 2 > sum ? `Most of the forest here is ${kind}` : `The largest part of the forest here is ${kind}`
}

export const groupHeading = (kind: 'st' | 'sc', name: string, people: string) => `Largest ${kind === 'st' ? 'tribe' : 'caste'} here: ${name}, ${people} people`

/** The national 24-hour standards (CPCB, National Ambient Air Quality Standards 2009), µg/m³. Carbon monoxide and ozone have none for a day. */
export const NAAQS_24H: Record<string, number> = { pm25: 60, pm10: 100, no2: 80, so2: 80 }

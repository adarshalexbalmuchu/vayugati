import { FOREST_LOST, type ForestMeta } from './timeLayer'

/**
 * The small chart under the tree cover loss map: hectares of tree cover lost in each year from 2015, for the whole state or the open district.
 *
 * Why only 2015 onward: Global Forest Watch says the loss data before 2015 are not consistent with later years (the method changed in 2011 and Landsat 8
 * came in 2013), so a bar for 2008 beside a bar for 2022 would compare two different measurements. From 2015 the data are one series.
 * The figures are the dataset's own 30 m loss pixels (Hansen et al., GFC-2025-v1.13, tree cover of 10% or more in 2000) added up by forest_time.py
 * inside the state or district outline, in hectares (1 km2 = 100 ha), as Global Forest Watch reports them. Checked 14 Dec 2026 against an independent
 * sum in Earth Engine over the same data: the same yearly figures for the state.
 */
export const COMPARABLE_FROM = 2015

export interface LossSeries {
  years: number[]
  /** hectares lost in each year */
  ha: number[]
  max: number
}

/** The yearly series for a district (by name), or for the state when the name is empty or unknown. */
export function lossSeries(meta: ForestMeta, scope: string | null): LossSeries {
  const src = (scope && meta.districts[scope]) || meta.state
  const years: number[] = []
  const ha: number[] = []
  for (let i = 0; i < meta.years; i++) {
    const y = meta.year0 + i
    if (y < COMPARABLE_FROM) continue
    years.push(y)
    ha.push(Math.round(src.loss_km2[i] * 100))
  }
  return { years, ha, max: Math.max(0, ...ha) }
}

const fmt = (n: number) => n.toLocaleString('en-IN')
const NS = 'http://www.w3.org/2000/svg'
const svg = (tag: string, attrs: Record<string, string | number>) => {
  const n = document.createElementNS(NS, tag)
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v))
  return n
}

const W = 300
const H = 92
const PAD = { l: 30, r: 4, t: 12, b: 16 }
/** Bars are grey; only the year being shown on the map is in the loss colour of the map, so the eye follows the time-lapse. */
const BAR = '#94A3B8'

/** A round top for the scale (1, 2, 4, 6 or 8 times a power of ten, so half of it is round too): ticks read 0, 400, 800, not 0, 362, 724. */
export function niceMax(v: number): number {
  if (v <= 0) return 1
  const p = Math.pow(10, Math.floor(Math.log10(v)))
  for (const m of [1, 2, 4, 6, 8, 10]) if (m * p >= v) return m * p
  return 10 * p
}

/** The chart. `show(series, place, year)` redraws it; `year` is the year being shown on the map, or null before 2015. A bar can be clicked to jump to its year. */
export class LossChart {
  readonly root: HTMLDivElement
  private title: HTMLDivElement
  private stat: HTMLDivElement
  private note: HTMLDivElement
  private plot: SVGSVGElement

  constructor(private onYear: (year: number) => void) {
    this.root = document.createElement('div')
    this.root.className = 'flex flex-col gap-0.5'
    this.root.setAttribute('data-loss-chart', '1')
    this.title = document.createElement('div')
    this.title.className = 'flex items-baseline justify-between gap-2'
    this.stat = document.createElement('div')
    this.stat.className = 'flex items-baseline gap-2'
    this.plot = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', class: 'block h-auto w-full' }) as SVGSVGElement
    this.note = document.createElement('div')
    this.note.className = 'text-[12px] leading-snug text-slate-600'
    this.root.className = 'flex flex-col gap-2'
    this.root.append(this.title, this.stat, this.plot, this.note)
  }

  show(series: LossSeries, place: string, year: number | null): void {
    const { years, ha } = series
    const n = years.length
    this.title.replaceChildren()
    const head = document.createElement('span')
    head.className = 'text-[10px] font-semibold uppercase tracking-widest text-slate-500'
    head.textContent = 'Hectares lost each year'
    const where = document.createElement('span')
    where.className = 'truncate text-[11px] text-slate-500'
    where.textContent = `${years[0]}\u2013${years[n - 1]}`
    where.title = place
    this.title.append(head, where)

    const total = ha.reduce((a, b) => a + b, 0)
    this.plot.setAttribute('aria-label', `Hectares of tree cover lost in ${place} each year from ${years[0]} to ${years[n - 1]}: ${total === 0 ? 'none detected' : years.map((y, i) => `${y}, ${fmt(ha[i])}`).join('; ')}`)
    this.plot.replaceChildren()
    const top = niceMax(series.max)
    const padL = fmt(top).length > 5 ? 38 : PAD.l // five figures of hectares need more room than Jharkhand's four
    const iw = W - padL - PAD.r
    const ih = H - PAD.t - PAD.b
    const slot = iw / n
    const bw = Math.min(slot - 4, 20)
    const base = PAD.t + ih

    if (total === 0) {
      const t = svg('text', { x: padL + iw / 2, y: PAD.t + ih / 2 + 4, 'text-anchor': 'middle', 'font-size': 11, fill: '#475569' })
      t.textContent = `No tree cover loss detected here, ${years[0]}\u2013${years[n - 1]}`
      this.plot.appendChild(t)
      this.plot.appendChild(svg('line', { x1: padL, x2: W - PAD.r, y1: base, y2: base, stroke: '#94a3b8', 'stroke-width': 1 }))
    } else {
      // three ticks: 0, half and the top, in hectares (the unit is in the title)
      for (const f of [0.5, 1]) {
        const y = base - f * ih
        this.plot.appendChild(svg('line', { x1: padL, x2: W - PAD.r, y1: y, y2: y, stroke: '#e2e8f0', 'stroke-width': 1 }))
        const l = svg('text', { x: padL - 4, y: y + 3, 'text-anchor': 'end', 'font-size': 9.5, fill: '#64748b' })
        l.textContent = fmt(top * f)
        this.plot.appendChild(l)
      }
      const z = svg('text', { x: padL - 4, y: base + 3, 'text-anchor': 'end', 'font-size': 9.5, fill: '#64748b' })
      z.textContent = '0'
      this.plot.appendChild(z)
      years.forEach((y, i) => {
        const x = padL + i * slot + (slot - bw) / 2
        const h = Math.max(ha[i] > 0 ? 2 : 0, (ha[i] / top) * ih)
        const on = y === year
        const yTop = base - h
        const r = Math.min(3, h, bw / 2)
        // a bar with a rounded top and a square foot on the baseline
        const d = h <= 0 ? '' : `M${x},${base}V${yTop + r}Q${x},${yTop} ${x + r},${yTop}H${x + bw - r}Q${x + bw},${yTop} ${x + bw},${yTop + r}V${base}Z`
        const g = svg('g', { 'data-year': y })
        const tip = svg('title', {})
        tip.textContent = `${y}: ${fmt(ha[i])} ha`
        g.appendChild(tip)
        if (d) g.appendChild(svg('path', { d, fill: on ? FOREST_LOST : BAR, opacity: on ? 1 : 0.55 }))
        if (on) {
          const v = svg('text', { x: x + bw / 2, y: Math.max(yTop - 3, 9), 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 600, fill: '#1e293b' })
          v.textContent = fmt(ha[i])
          g.appendChild(v)
        }
        // a hit area wider and taller than the bar, so a thin bar is easy to hover or click
        const hit = svg('rect', { x: padL + i * slot, y: PAD.t, width: slot, height: ih + PAD.b - 2, fill: 'transparent', style: 'cursor:pointer' })
        hit.addEventListener('click', () => this.onYear(y))
        g.appendChild(hit)
        this.plot.appendChild(g)
      })
      this.plot.appendChild(svg('line', { x1: padL, x2: W - PAD.r, y1: base, y2: base, stroke: '#94a3b8', 'stroke-width': 1 }))
    }
    for (const y of [years[0], years[Math.floor((n - 1) / 2)], years[n - 1]]) {
      const i = years.indexOf(y)
      const t = svg('text', { x: padL + i * slot + slot / 2, y: H - 3, 'text-anchor': 'middle', 'font-size': 9.5, fill: '#64748b' })
      t.textContent = String(y)
      this.plot.appendChild(t)
    }
    // the number for the year on the map, big, as the district sheet shows its figures
    this.stat.replaceChildren()
    const i = year == null ? -1 : years.indexOf(year)
    if (i >= 0 && total > 0) {
      const big = document.createElement('span')
      big.className = 'text-[19px] font-bold leading-tight tabular-nums text-slate-900'
      big.textContent = fmt(ha[i])
      const lab = document.createElement('span')
      lab.className = 'text-[11px] text-slate-500'
      lab.textContent = `hectares lost in ${year}`
      this.stat.append(big, lab)
    }
    this.stat.style.display = this.stat.childElementCount ? '' : 'none'
    this.note.textContent = changeNote(series, year)
  }
}

/** One plain sentence on how the year being shown differs from the year before (whole hectares, same unit as the bars). */
export function changeNote(series: LossSeries, year: number | null): string {
  const { years, ha } = series
  const total = ha.reduce((a, b) => a + b, 0)
  if (total === 0) return ''
  if (year == null) return `Bars start in ${COMPARABLE_FROM}: earlier years were made with a different method and cannot be compared. Click a bar to see that year.`
  const i = years.indexOf(year)
  if (i < 0) return ''
  if (i === 0) return 'The first year of the bars. Click a bar to see another year.'
  const d = ha[i] - ha[i - 1]
  const move = d === 0 ? `the same as in ${years[i - 1]}` : `${d > 0 ? 'up' : 'down'} ${fmt(Math.abs(d))} ha from ${years[i - 1]}`
  return `${move[0].toUpperCase()}${move.slice(1)}. Click a bar to see another year.`
}

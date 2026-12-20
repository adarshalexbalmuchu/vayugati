/** A river station's past readings on its card: one value at a time, each published reading a dot against its date. Dots, not a
 *  line, because readings are uneven and some years have none. Plain DOM and SVG, like the tested-well chart. */
import { dayOfYear, RIVER_VALUES, scaleFor, series, yearTicks, type RiverHistoryFile, type StationHistory } from '../../../lib/riverHistory'

const COLOUR = '#6A1B9A'
const W = 300
const H = 150
const PAD = { left: 30, right: 8, top: 8, bottom: 18 }

const cache = new Map<string, Promise<RiverHistoryFile | null>>()
function load(base: string): Promise<RiverHistoryFile | null> {
  let p = cache.get(base)
  if (!p) {
    p = fetch(`${base}/riverhistory.json`)
      .then((r) => (r.ok && (r.headers.get('content-type') ?? '').includes('json') ? (r.json() as Promise<RiverHistoryFile>) : null))
      .catch(() => null)
    cache.set(base, p)
  }
  return p
}

const el = (tag: string, cls: string, text?: string) => {
  const n = document.createElement(tag)
  n.className = cls
  if (text != null) n.textContent = text
  return n
}
const svg = (tag: string, attrs: Record<string, string | number>, text?: string) => {
  const n = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v))
  if (text != null) n.textContent = text
  return n
}
const date = (day: number) => new Date(day * 86_400_000).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

function select(options: { value: string; label: string }[], name: string, onChange: (value: string) => void) {
  const s = document.createElement('select')
  s.className = 'w-full rounded border border-slate-200 bg-white px-1.5 py-1 text-[12px] font-semibold text-slate-900'
  s.setAttribute('aria-label', name)
  for (const o of options) s.append(new Option(o.label, o.value))
  s.addEventListener('change', () => onChange(s.value))
  s.addEventListener('click', (e) => e.stopPropagation())
  return s
}

function draw(box: HTMLElement, station: StationHistory, key: string) {
  const value = RIVER_VALUES.find((v) => v.key === key)!
  const points = series(station, key)
  box.replaceChildren()
  if (!points.length) {
    box.append(el('p', 'py-4 text-[12px] text-slate-500', 'No reading of this has been published for this station.'))
    return
  }
  const scale = scaleFor(points.map((p) => p.value), key)
  const first = points[0].day
  const last = points[points.length - 1].day
  const from = first === last ? first - 180 : first
  const to = first === last ? last + 180 : last
  const x = (day: number) => PAD.left + ((day - from) / (to - from)) * (W - PAD.left - PAD.right)
  const y = (v: number) => PAD.top + (1 - (Math.min(Math.max(v, scale.low), scale.high) - scale.low) / (scale.high - scale.low)) * (H - PAD.top - PAD.bottom)
  const say = (p: { day: number; value: number }) => `${date(p.day)}: ${p.value}${value.unit ? ` ${value.unit}` : ''}`

  const readout = el('p', 'min-h-4 text-[11px] tabular-nums text-slate-600', `Latest ${say(points[points.length - 1])}`)
  const plot = svg('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', role: 'img', 'aria-label': `${value.label}, ${points.length} readings from ${date(first)} to ${date(last)}` })
  plot.style.touchAction = 'pan-y'
  for (const t of scale.ticks) {
    plot.append(svg('line', { x1: PAD.left, x2: W - PAD.right, y1: y(t), y2: y(t), stroke: '#E2E8F0', 'stroke-width': 1 }))
    plot.append(svg('text', { x: PAD.left - 4, y: y(t) + 3, 'text-anchor': 'end', 'font-size': 9, fill: '#64748B' }, String(t)))
  }
  for (const year of yearTicks(from, to)) {
    plot.append(svg('text', { x: x(dayOfYear(year)), y: H - 5, 'text-anchor': 'middle', 'font-size': 9, fill: '#64748B' }, String(year)))
  }
  for (const p of points) {
    if (p.value > scale.high) plot.append(svg('path', { d: `M${x(p.day) - 3} ${PAD.top + 3}l3 -6 3 6z`, fill: COLOUR }))
    else plot.append(svg('circle', { cx: x(p.day), cy: y(p.value), r: 1.8, fill: COLOUR, 'fill-opacity': 0.65 }))
  }
  const mark = svg('circle', { r: 4, fill: 'none', stroke: '#0F172A', 'stroke-width': 1.2, visibility: 'hidden' })
  plot.append(mark)
  const point = (e: PointerEvent) => {
    const r = plot.getBoundingClientRect()
    const px = ((e.clientX - r.left) / r.width) * W
    const py = ((e.clientY - r.top) / r.height) * H
    const near = points.reduce((a, b) => ((x(b.day) - px) ** 2 * 4 + (y(b.value) - py) ** 2 < (x(a.day) - px) ** 2 * 4 + (y(a.value) - py) ** 2 ? b : a))
    mark.setAttribute('cx', String(x(near.day)))
    mark.setAttribute('cy', String(y(near.value)))
    mark.setAttribute('visibility', 'visible')
    readout.textContent = say(near)
  }
  plot.addEventListener('pointermove', point)
  plot.addEventListener('pointerdown', point)
  const count = `${points.length} readings, ${date(first)} to ${date(last)}.`
  const beyond = scale.outside ? ` ${scale.outside} outside the scale, shown at its edge.` : ''
  box.append(readout, plot, el('p', 'text-[10px] leading-snug text-slate-500', count + beyond))
}

/** Fill the card's "past readings" slot when the history file is in. */
export function attachRiverHistory(node: HTMLElement, base: string) {
  const slot = node.querySelector<HTMLElement>('[data-river-history]')
  const names = slot?.dataset.riverHistory?.split('|')
  if (!slot || !names) return
  load(base).then((file) => {
    const known = names.filter((n) => file?.stations[n])
    if (!file || !known.length) return
    let name = known[0]
    let key: string = RIVER_VALUES.find((v) => series(file.stations[name], v.key).length)?.key ?? RIVER_VALUES[0].key
    const chart = el('div', 'mt-1.5')
    const redraw = () => draw(chart, file.stations[name], key)
    const head = el('div', 'space-y-1.5')
    head.append(el('p', 'text-[10px] font-medium uppercase tracking-wider text-slate-500', 'Past readings'))
    if (known.length > 1) head.append(select(known.map((n) => ({ value: n, label: n })), 'Station', (v) => { name = v; redraw() }))
    const values = select(RIVER_VALUES.map((v) => ({ value: v.key, label: v.unit ? `${v.label}, ${v.unit}` : v.label })), 'What to show', (v) => { key = v; redraw() })
    values.value = key
    head.append(values)
    slot.replaceChildren(head, chart)
    redraw()
  })
}

/** The stations a point stands for: its own, and any that share its position. */
export const historyNames = (props: Record<string, unknown>) => [props.name, ...String(props.also_names ?? '').split('|')].filter(Boolean).join('|')

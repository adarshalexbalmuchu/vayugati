/**
 * The small drawing tools of the water card: a flow diagram (streams in, the area, streams out), bar lists, a stacked bar, a figures row, a two-column
 * table and a fold. Plain DOM and SVG, light and quiet like the tested-well chart (waterChart.ts): thin marks, a slate track, one colour per meaning,
 * the numbers written next to every mark, so nothing has to be read off an axis. Words are English; the page's translator does the rest.
 */
import { el } from './waterUseCard'

export const BLUE = '#1D4ED8' // water coming in: the blue ring of the entry marks on the map
export const AMBER = '#D97706' // water going out: the amber ring of the exit marks
export const NEUTRAL = '#7FA8C9' // a quantity with no good or bad meaning (the colour of the tested-well bars)
const INK = '#0f172a'
const MUTED = '#64748b'
const SVG_NS = 'http://www.w3.org/2000/svg'

const s = (tag: string, attrs: Record<string, string | number>, text?: string): SVGElement => {
  const n = document.createElementNS(SVG_NS, tag)
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v))
  if (text != null) n.textContent = text
  return n
}

/** Big numbers over small captions, in columns divided by hairlines: type and rules only, no tiles. */
export function figures(items: { value: string; label: string }[]): HTMLElement {
  const box = el('div', 'mt-2 grid divide-x divide-slate-200 border-y border-slate-200/80 py-2')
  box.style.gridTemplateColumns = `repeat(${items.length}, minmax(0, 1fr))`
  items.forEach((it, i) => {
    const c = el('div', i === 0 ? 'pr-2' : 'px-2')
    c.append(el('p', 'text-[15px] font-semibold leading-tight tabular-nums text-slate-900', it.value), el('p', 'mt-0.5 text-[10px] leading-snug text-slate-500', it.label))
    box.append(c)
  })
  return box
}

export interface Band { name: string; km2: number; shown?: string }

const fmt = (n: number) => Math.round(n).toLocaleString('en-IN')

/**
 * Streams in on the left, the area in the middle, streams out on the right. The width of a band is the land that drains through the largest crossing
 * of that stream (km2): a stream that drains more is a wider band. Blue comes in, amber goes out, as the marks on the map.
 */
export function flowDiagram(ins: Band[], outs: Band[], centreName: string): SVGElement {
  const W = 340, LAB = 112, LEFT = LAB, CX0 = 146, CX1 = 194, RIGHT = W - LAB
  const MINROW = 28, GAP = 4
  const maxKm2 = Math.max(1, ...ins.map((b) => b.km2), ...outs.map((b) => b.km2))
  const k = 44 / maxKm2 // px of band for each km2: the widest band is 44 px
  const thick = (b: Band) => Math.max(2, b.km2 * k)
  const rows = (list: Band[]) => {
    let y = 0
    return list.map((b) => {
      const t = thick(b)
      const h = Math.max(t, MINROW)
      const r = { b, t, top: y + (h - t) / 2, mid: y + h / 2 }
      y += h + GAP
      return r
    })
  }
  const L = rows(ins), R = rows(outs)
  const height = (list: ReturnType<typeof rows>) => (list.length ? list[list.length - 1].mid + Math.max(list[list.length - 1].t, MINROW) / 2 : 0)
  const H = Math.max(height(L), height(R), 70)
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', role: 'img', 'aria-label': `${centreName}: ${ins.length} streams in, ${outs.length} streams out` }) as SVGElement
  svg.setAttribute('style', 'display:block;max-width:100%;height:auto')
  svg.append(s('rect', { x: CX0, y: 0, width: CX1 - CX0, height: H, fill: '#E2E8F0' }))
  const name = s('text', { x: (CX0 + CX1) / 2, y: H / 2, 'text-anchor': 'middle', 'dominant-baseline': 'middle', 'font-size': 10, fill: '#475569', transform: `rotate(-90 ${(CX0 + CX1) / 2} ${H / 2})` }, centreName.length > 26 ? `${centreName.slice(0, 25)}…` : centreName)
  const band = (list: ReturnType<typeof rows>, side: 'in' | 'out') => {
    const total = list.reduce((t, r) => t + r.t, 0) + GAP / 2 * Math.max(0, list.length - 1)
    let cy = (H - total) / 2
    for (const r of list) {
      const a0 = r.top, a1 = r.top + r.t, b0 = cy, b1 = cy + r.t
      cy += r.t + GAP / 2
      const [ax, bx] = side === 'in' ? [LEFT, CX0] : [CX1, RIGHT]
      const mid = (ax + bx) / 2
      // in: source on the left, centre on the right; out: centre on the left, destination on the right
      const [sy0, sy1, dy0, dy1] = side === 'in' ? [a0, a1, b0, b1] : [b0, b1, a0, a1]
      svg.append(s('path', { d: `M${ax},${sy0} C${mid},${sy0} ${mid},${dy0} ${bx},${dy0} L${bx},${dy1} C${mid},${dy1} ${mid},${sy1} ${ax},${sy1} Z`, fill: side === 'in' ? BLUE : AMBER, 'fill-opacity': 0.3 }))
      const capX = side === 'in' ? LEFT - 3 : RIGHT
      svg.append(s('rect', { x: capX, y: a0, width: 3, height: r.t, fill: side === 'in' ? BLUE : AMBER }))
      const tx = side === 'in' ? LEFT - 8 : RIGHT + 8
      const anchor = side === 'in' ? 'end' : 'start'
      svg.append(s('text', { x: tx, y: r.mid - 2, 'text-anchor': anchor, 'font-size': 10.5, 'font-weight': 600, fill: INK }, r.b.name))
      svg.append(s('text', { x: tx, y: r.mid + 10, 'text-anchor': anchor, 'font-size': 10, fill: MUTED }, r.b.shown ?? `${fmt(r.b.km2)} km²`))
    }
  }
  band(L, 'in')
  band(R, 'out')
  svg.append(name)
  return svg
}

export interface BarRow { name: string; value: number | null; shown: string; sub?: string; color?: string }

/** Rows of a name, a thin bar on a slate track and the value, the bars drawn to one scale (`max`). More rows than `limit` fold behind a button. */
export function bars(rows: BarRow[], o: { max?: number; limit?: number; more?: (n: number) => string; color?: string; mark?: { at: number; label: string } } = {}): HTMLElement {
  const box = el('div', 'mt-1')
  const max = o.max ?? Math.max(1, ...rows.map((r) => r.value ?? 0))
  const line = (r: BarRow) => {
    const row = el('div', 'py-1')
    const top = el('div', 'flex items-baseline justify-between gap-3')
    top.append(el('span', 'min-w-0 text-xs font-medium leading-snug text-slate-900', r.name), el('span', 'shrink-0 text-xs tabular-nums text-slate-700', r.shown))
    row.append(top)
    if (r.value != null) {
      const track = el('div', 'relative mt-0.5 h-1.5 bg-slate-100')
      const fill = el('div', 'absolute left-0 top-0 h-1.5')
      fill.style.width = `${Math.min(100, Math.max(1, (r.value / max) * 100))}%`
      fill.style.background = r.color ?? o.color ?? NEUTRAL
      track.append(fill)
      if (o.mark) {
        const m = el('div', 'absolute -top-0.5 h-2.5 border-l border-dashed border-slate-700')
        m.style.left = `${(o.mark.at / max) * 100}%`
        track.append(m)
      }
      row.append(track)
    }
    if (r.sub) row.append(el('p', 'mt-0.5 text-[11px] leading-snug text-slate-500', r.sub))
    return row
  }
  const limit = o.limit ?? rows.length
  for (const r of rows.slice(0, limit)) box.append(line(r))
  if (rows.length > limit) {
    const rest = rows.slice(limit)
    const label = o.more ? o.more(rest.length) : `and ${rest.length} more`
    const more = el('div', '')
    more.hidden = true
    const btn = el('button', 'block py-0.5 text-left text-[11px] text-slate-500 underline decoration-slate-300 underline-offset-2 hover:text-slate-800', label) as HTMLButtonElement
    btn.type = 'button'
    btn.setAttribute('aria-expanded', 'false')
    btn.addEventListener('click', () => {
      if (!more.childElementCount) more.append(...rest.map(line))
      more.hidden = !more.hidden
      btn.setAttribute('aria-expanded', String(!more.hidden))
      btn.textContent = more.hidden ? label : 'Show fewer'
    })
    box.append(more, btn)
  }
  return box
}

export interface StackPart { label: string; value: number; shown: string; color: string }

/** One bar cut into the parts of a whole (a gap of 2 px between them), with a key of square, name and number under it. */
export function stack(parts: StackPart[]): HTMLElement {
  const box = el('div', 'mt-1')
  const total = parts.reduce((t, p) => t + p.value, 0)
  if (total <= 0) return box
  const bar = el('div', 'flex h-2.5 w-full')
  parts.filter((p) => p.value > 0).forEach((p, i) => {
    const seg = el('div', 'h-2.5')
    seg.style.width = `${(p.value / total) * 100}%`
    seg.style.minWidth = '3px'
    seg.style.background = p.color
    if (i > 0) seg.style.marginLeft = '2px'
    bar.append(seg)
  })
  box.append(bar)
  const key = el('div', 'mt-1 flex flex-wrap gap-x-3 gap-y-0.5')
  for (const p of parts.filter((x) => x.value > 0)) {
    const item = el('span', 'flex items-center gap-1 text-[11px] text-slate-600')
    const sw = el('span', 'inline-block h-2 w-2 shrink-0')
    sw.style.background = p.color
    item.append(sw, el('span', '', p.label), el('span', 'tabular-nums font-medium text-slate-900', p.shown))
    key.append(item)
  }
  box.append(key)
  return box
}

/** A small table: a head row, then rows; the first column is words, the others right-aligned numbers. */
export function table(head: string[], rows: string[][]): HTMLElement {
  const t = el('div', 'mt-1')
  const cols = `minmax(0,1fr) ${head.slice(1).map(() => '4.5rem').join(' ')}`
  const line = (cells: string[], cls: string, last = false) => {
    const r = el('div', `grid items-baseline gap-2 py-0.5 ${last ? '' : 'border-b border-slate-100'}`)
    r.style.gridTemplateColumns = cols
    cells.forEach((c, i) => r.append(el('span', `${cls} ${i === 0 ? '' : 'text-right tabular-nums'}`, c)))
    return r
  }
  t.append(line(head, 'text-[10px] uppercase tracking-wide text-slate-400'))
  rows.forEach((r, i) => t.append(line(r, 'text-xs text-slate-800', i === rows.length - 1)))
  return t
}

/** A section that opens and closes. The content is built the first time it is opened, so a closed section costs nothing. */
export function fold(title: string, hint: string | null, build: (body: HTMLElement) => void, open = false): HTMLElement {
  const d = el('details', 'group mt-2 border-t border-slate-200/80 pt-1.5') as HTMLDetailsElement
  const sum = el('summary', 'flex cursor-pointer list-none items-baseline justify-between gap-2 py-0.5 [&::-webkit-details-marker]:hidden')
  const left = el('span', 'flex items-baseline gap-1.5')
  left.append(el('span', 'text-[9px] text-slate-400 transition-transform group-open:rotate-90', '▶'), el('span', 'text-[10px] font-semibold uppercase tracking-widest text-slate-500', title))
  sum.append(left)
  if (hint) sum.append(el('span', 'text-[11px] text-slate-500', hint))
  d.append(sum)
  const body = el('div', 'pt-1')
  let built = false
  const fill = () => { if (!built) { built = true; build(body) } }
  d.addEventListener('toggle', () => { if (d.open) fill() })
  d.append(body)
  if (open) { d.open = true; fill() }
  return d
}

/** A section of the card with a small title and a rule above it. */
export function section(title: string, sub?: string): HTMLElement {
  const box = el('div', 'mt-2.5 border-t border-slate-200/80 pt-1.5')
  box.append(el('p', 'text-[10px] font-semibold uppercase tracking-widest text-slate-500', title))
  if (sub) box.append(el('p', 'mt-0.5 text-[11px] leading-snug text-slate-500', sub))
  return box
}

/** The fine print of the card, in one place that is shut until asked for. */
export function notes(title: string, texts: string[]): HTMLElement {
  const d = el('details', 'mt-3 border-t border-slate-200/80 pt-1.5')
  d.append(el('summary', 'cursor-pointer text-[11px] text-slate-500 underline decoration-slate-300 underline-offset-2', title))
  for (const t of texts) d.append(el('p', 'mt-1.5 text-[11px] leading-snug text-slate-500', t))
  return d
}

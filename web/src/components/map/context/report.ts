/**
 * The district report: one page over the map with the map picture and the district's figures as published, each table with its sources.
 * It is read on screen first; "Print or save as PDF" uses the browser's own printing, which prints this page only (index.css).
 */
import type { FigureRow } from '../../../lib/areaFigures'

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string) => {
  const n = document.createElement(tag)
  n.className = cls
  if (text != null) n.textContent = text
  return n
}

/** A published value with its unit, written for reading. */
export function readValue(value: string | number, unit: string): string {
  const v = typeof value === 'number' ? value.toLocaleString('en-IN', { maximumFractionDigits: 2 }) : value
  if (unit === 'category' || unit === 'name' || unit === 'monitors' || unit === 'blocks' || unit === 'people') return v
  if (unit === 'km2') return `${v} km²`
  if (unit === '%') return `${v}%`
  if (unit === '% (estimate)') return `${v}% (estimate)`
  return typeof value === 'number' ? `${v} ${unit}` : v
}

/** A block's share drawn and its rating are two rows in the spreadsheet; on the page they read as one line. */
export function onePerBlock(rows: FigureRow[]): FigureRow[] {
  const ratings = new Map(rows.filter((r) => r.item.endsWith(' block, rating')).map((r) => [r.item.replace(/, rating$/, ''), r]))
  const out: FigureRow[] = []
  for (const r of rows) {
    if (r.item.endsWith(' block, share drawn')) {
      const name = r.item.replace(/, share drawn$/, '')
      const rating = ratings.get(name)
      ratings.delete(name)
      out.push(rating ? { ...r, item: name, value: `${readValue(r.value, r.unit)} drawn · ${rating.value}`, unit: 'category' } : r)
    } else if (!r.item.endsWith(' block, rating')) out.push(r)
  }
  // a block with a rating but no figure (not assessed)
  for (const [name, r] of ratings) out.push({ ...r, item: name })
  return out
}

let open: (() => void) | null = null
/** Close the report if it is open; says whether it was (the phone's Back button asks). */
export function closeReport(): boolean {
  if (!open) return false
  open()
  return true
}

export function showReport(o: { title: string; made: string; picture: string | null; rows: FigureRow[]; onClose?: () => void }): void {
  closeReport()
  const sheet = el('div', 'fixed inset-0 z-[80] overflow-y-auto bg-white text-slate-800')
  sheet.setAttribute('data-vg-report-sheet', '1')
  sheet.setAttribute('data-no-translate', '1') // the report is in English throughout, not half and half
  sheet.setAttribute('role', 'dialog')
  sheet.setAttribute('aria-label', `Report: ${o.title}`)
  const close = () => {
    open = null
    sheet.remove()
    delete document.documentElement.dataset.vgReport
    window.removeEventListener('keydown', escape, true)
    o.onClose?.()
  }
  const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); close() } }
  const button = (cls: string, text: string, run: () => void) => {
    const b = el('button', `focus-ring h-10 rounded-md px-4 text-sm font-semibold ${cls}`, text)
    b.type = 'button'
    b.addEventListener('click', run)
    return b
  }
  const bar = el('div', 'sticky top-0 z-10 flex justify-end gap-2 border-b border-slate-200 bg-white px-4 py-2.5 print:hidden')
  const print = button('bg-accent-500 text-white hover:bg-accent-600', 'Print or save as PDF', () => window.print())
  print.setAttribute('data-report-print', '1')
  const shut = button('border border-slate-300 text-slate-800 hover:bg-slate-50', 'Close', close)
  shut.setAttribute('data-report-close', '1')
  bar.append(print, shut)

  const page = el('article', 'mx-auto max-w-3xl px-5 py-6 print:max-w-none print:px-0 print:py-0')
  page.append(el('p', 'text-[11px] font-bold uppercase tracking-widest text-slate-500', 'Vayu Gati'))
  page.append(el('h1', 'mt-1 text-2xl font-bold leading-tight text-slate-900', o.title))
  page.append(el('p', 'mt-1 text-xs text-slate-500', `Made ${o.made}. Figures are as published by their sources, which are named under each table.`))
  if (o.picture) {
    const img = el('img', 'mt-4 w-full border border-slate-200')
    img.src = o.picture
    img.alt = `Map of ${o.title}`
    page.appendChild(img)
  }
  for (const topic of [...new Set(o.rows.map((r) => r.topic))]) {
    const rows = onePerBlock(o.rows.filter((r) => r.topic === topic))
    const section = el('section', 'mt-6')
    section.appendChild(el('h2', 'border-b-2 border-slate-800 pb-1 text-sm font-bold text-slate-900', topic))
    const table = el('table', 'w-full border-collapse text-[13px]')
    const body = el('tbody', '')
    for (const r of rows) {
      const tr = el('tr', 'break-inside-avoid border-b border-slate-200')
      tr.append(el('td', 'py-1 pr-3 align-top', r.item), el('td', 'py-1 text-right align-top font-semibold tabular-nums', readValue(r.value, r.unit)))
      body.appendChild(tr)
    }
    table.appendChild(body)
    section.appendChild(table)
    const sources = [...new Set(rows.map((r) => r.source).filter(Boolean))]
    if (sources.length) section.appendChild(el('p', 'mt-1 text-[11px] leading-snug text-slate-500', `Sources: ${sources.join(' · ')}`))
    page.appendChild(section)
  }
  sheet.append(bar, page)
  document.body.appendChild(sheet)
  document.documentElement.dataset.vgReport = '1'
  window.addEventListener('keydown', escape, true)
  open = close
}

/**
 * The district report, shown as the pages it will print: choices in a column on the left, A4 pages beside it, two across where there is
 * room. The reader picks the language and what goes in (each section, its chart's kind, its table) and the pages are laid out again.
 * Hindi words come from lib/i18n/hi.ts; names, figures and sources stay as published. "Print or save as PDF" uses the browser's own
 * printing, which prints those pages only (index.css).
 */
import { ringSlices } from '../../../lib/donut'
import { DISTRICTS_HI } from '../../../lib/i18n/hi'
import { sayIn, type Say } from '../../../lib/i18n/say'
import type { Lang } from '../../../lib/i18n/translate'
import { paginate, type PageItem } from '../../../lib/paginate'
import type { ChartKind, ReportCell, ReportSection } from '../../../lib/reportModel'
import { waterChart } from './waterChart'

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string) => {
  const n = document.createElement(tag)
  n.className = cls
  if (text != null) n.textContent = text
  return n
}
const SVG = 'http://www.w3.org/2000/svg'

/** An A4 page at 96 dots to the inch, its margins, and what is left for the blocks above the page number. */
const PAGE = { width: 794, height: 1122, side: 52, top: 48, bottom: 52 }
const CONTENT_WIDTH = PAGE.width - 2 * PAGE.side
const CAPACITY = PAGE.height - PAGE.top - PAGE.bottom - 12
const WHOLE_CHART_ROWS = 36
const WHOLE_TABLE_ROWS = 10

export const CHART_NAMES: Record<ChartKind | 'none', string> = { bar: 'Bar chart', pie: 'Pie chart', wells: 'Chart for each well', none: 'No chart' }

export interface SectionChoice { include: boolean; chart: ChartKind | 'none'; table: boolean }

/** What a section starts with. The well by well charts take pages, so the table says it first and the charts are there on asking. */
export function firstChoice(s: ReportSection): SectionChoice {
  const kind = s.chart?.kinds[0] ?? 'none'
  return { include: true, chart: kind === 'wells' ? 'none' : kind, table: true }
}

type Chart = NonNullable<ReportSection['chart']>
interface Block extends PageItem {
  node?: HTMLElement
  /** a table row, and the head its table starts with on each page */
  row?: HTMLTableRowElement
  makeTable?: () => { table: HTMLTableElement; body: HTMLTableSectionElement }
  continued?: () => HTMLElement
}

function barRow(p: Chart['parts'][number], max: number): HTMLElement {
  const row = el('div', 'grid grid-cols-[11rem_1fr_6rem] items-center gap-3 py-[3px]')
  const track = el('div', 'h-3.5 bg-slate-100')
  const bar = el('div', 'h-3.5')
  bar.style.width = `${Math.max(0.5, (p.value / max) * 100)}%`
  bar.style.background = p.color
  track.appendChild(bar)
  row.append(el('span', 'truncate text-[12px] text-slate-700', p.label), track, el('span', 'text-right text-[12px] font-semibold tabular-nums text-slate-900', p.shown))
  return row
}

function pieChart(chart: Chart): HTMLElement {
  const box = el('div', 'flex items-center gap-8 py-1')
  const svg = document.createElementNS(SVG, 'svg')
  svg.setAttribute('viewBox', '0 0 100 100')
  svg.setAttribute('class', 'h-44 w-44 shrink-0')
  svg.setAttribute('role', 'img')
  svg.setAttribute('aria-label', chart.parts.map((p) => `${p.label} ${p.shown}`).join(', '))
  ringSlices(chart.parts.map((p) => p.value), 48, 28).forEach((d, i) => {
    if (!d) return
    const slice = document.createElementNS(SVG, 'path')
    slice.setAttribute('d', d)
    slice.setAttribute('fill', chart.parts[i].color)
    svg.appendChild(slice)
  })
  const key = el('ul', 'min-w-0 flex-1 space-y-1')
  for (const p of chart.parts) {
    const li = el('li', 'flex items-center gap-2 text-[12px]')
    const sw = el('span', 'h-3 w-3 shrink-0 border border-slate-900/20')
    sw.style.background = p.color
    li.append(sw, el('span', 'min-w-0 flex-1 text-slate-700', p.label), el('span', 'font-semibold tabular-nums text-slate-900', p.shown))
    key.appendChild(li)
  }
  box.append(svg, key)
  return box
}

/** The chart as blocks that may fall on different pages. */
function chartBlocks(chart: Chart, kind: ChartKind, say: Say): HTMLElement[] {
  if (kind === 'pie') return [pieChart(chart)]
  if (kind === 'wells') {
    const wells = chart.wells ?? []
    const out: HTMLElement[] = []
    for (let i = 0; i < wells.length; i += 2) {
      const pair = el('div', 'grid grid-cols-2 gap-6 pb-3')
      for (const w of wells.slice(i, i + 2)) {
        const one = el('div', 'border-t border-slate-300 pt-2')
        one.append(el('p', 'mb-1 text-[13px] font-bold text-slate-900', String(w.name)), waterChart(w, { say }))
        pair.appendChild(one)
      }
      out.push(pair)
    }
    return out
  }
  const max = chart.max ?? Math.max(...chart.parts.map((p) => p.value), 1)
  const rows = chart.parts.map((p) => barRow(p, max))
  // a chart that fits on one page stays whole; a longer one breaks between its bars
  if (rows.length > WHOLE_CHART_ROWS) return rows
  const whole = el('div', '')
  whole.append(...rows)
  return [whole]
}

function tableMaker(head: string[]): () => { table: HTMLTableElement; body: HTMLTableSectionElement } {
  return () => {
    const table = el('table', 'w-full table-fixed border-collapse text-[12px]')
    // the same widths on every page the table runs over
    const cols = el('colgroup', '')
    head.forEach((_, i) => {
      const col = el('col', '')
      col.style.width = head.length === 1 ? '100%' : i === 0 ? '34%' : `${66 / (head.length - 1)}%`
      cols.appendChild(col)
    })
    const tr = el('tr', 'border-b-2 border-slate-800')
    head.forEach((h, i) => tr.appendChild(el('th', `pb-1 pr-2 pt-3 align-bottom font-bold text-slate-900 ${i ? 'text-right' : 'text-left'}`, h)))
    const thead = el('thead', '')
    thead.appendChild(tr)
    const body = el('tbody', '')
    table.append(cols, thead, body)
    return { table, body }
  }
}

function tableRow(row: (string | ReportCell)[], n: number): HTMLTableRowElement {
  const tr = el('tr', `border-b border-slate-200 ${n % 2 ? 'bg-slate-50' : ''}`)
  row.forEach((cell, i) => {
    const c: ReportCell = typeof cell === 'string' ? { text: cell } : cell
    const td = el('td', `break-words py-[3px] pr-2 align-top tabular-nums ${i ? 'text-right' : 'text-left'} ${c.strong ? 'font-bold' : ''}`)
    if (c.swatch) {
      const sw = el('span', 'mr-1.5 inline-block h-2.5 w-2.5 border border-slate-900/20 align-baseline')
      sw.style.background = c.swatch
      td.appendChild(sw)
    }
    td.appendChild(document.createTextNode(c.text))
    if (c.colour) td.style.color = c.colour
    tr.appendChild(td)
  })
  return tr
}

const heading = (title: string) => el('h2', 'border-b-2 border-slate-800 pb-1 text-[15px] font-bold text-slate-900', title)
const wrap = (node: HTMLElement, cls = '') => {
  const box = el('div', `flow-root ${cls}`)
  box.appendChild(node)
  return box
}

function sectionBlocks(s: ReportSection, choice: SectionChoice, say: Say): Block[] {
  const id = s.id
  const more = { section: id, contHeight: 40, continued: () => wrap(heading(say('{title} (continued)', { title: s.title })), 'pb-2') }
  const title = wrap(heading(s.title), 'pb-2 pt-5')
  title.setAttribute('data-report-section', id)
  const out: Block[] = [{ height: 0, keepWithNext: true, node: title, ...more }]
  const add = (node: HTMLElement, cls = '') => out.push({ height: 0, node: wrap(node, cls), ...more })
  if (s.figures) {
    const grid = el('dl', 'grid grid-cols-3 gap-x-4 gap-y-3')
    for (const f of s.figures) {
      const one = el('div', 'flex flex-col-reverse justify-end')
      one.append(el('dt', 'text-[11px] text-slate-500', f.label), el('dd', 'text-[22px] font-bold leading-tight tabular-nums text-slate-900', f.value))
      grid.appendChild(one)
    }
    add(grid, 'pb-1')
  }
  if (s.chart && choice.chart !== 'none') {
    for (const node of chartBlocks(s.chart, choice.chart, say)) {
      const box = wrap(node)
      box.setAttribute('data-report-chart', choice.chart)
      out.push({ height: 0, node: box, ...more })
    }
    if (s.chart.caption && choice.chart !== 'wells') add(el('p', 'text-[11px] text-slate-500', s.chart.caption), 'pt-1')
  }
  if (s.table && choice.table) {
    const makeTable = tableMaker(s.table.head)
    const count = s.table.rows.length
    // a short table stays whole; a long one never ends with a single row on the next page
    s.table.rows.forEach((row, n) => out.push({ height: 0, row: tableRow(row, n), makeTable, group: `table-${id}`, keepWithNext: n < count - 1 && (count <= WHOLE_TABLE_ROWS || n === count - 2), ...more }))
  }
  // the notes and the source stay with the end of what they speak of, so that none of them starts a page alone
  const stay = () => { out[out.length - 1].keepWithNext = true }
  for (const note of s.notes ?? []) { stay(); add(el('p', 'text-[11px] leading-snug text-slate-600', note), 'pt-2') }
  if (s.sources.length) { stay(); add(el('p', 'text-[10px] leading-snug text-slate-500', say('Source: {sources}', { sources: [...new Set(s.sources)].join(' · ') })), 'pt-1') }
  return out
}

/** Measure every block in a box as wide as a page's text, out of sight. */
function measure(blocks: Block[]): void {
  const bench = el('div', 'pointer-events-none absolute left-0 top-0 text-slate-800')
  bench.style.cssText = `visibility:hidden;width:${CONTENT_WIDTH}px`
  document.body.appendChild(bench)
  const tables = new Map<string, { table: HTMLTableElement; body: HTMLTableSectionElement }>()
  for (const b of blocks) {
    if (b.row && b.makeTable && b.group) {
      let t = tables.get(b.group)
      if (!t) {
        t = b.makeTable()
        tables.set(b.group, t)
        bench.appendChild(t.table)
      }
      t.body.appendChild(b.row)
    } else if (b.node) bench.appendChild(b.node)
  }
  for (const b of blocks) {
    if (b.row && b.group) {
      b.height = b.row.getBoundingClientRect().height
      b.headHeight = tables.get(b.group)?.table.tHead?.getBoundingClientRect().height ?? 0
    } else b.height = b.node?.getBoundingClientRect().height ?? 0
  }
  bench.remove()
}

function pageNode(blocks: Block[], indexes: number[], started: Set<string>, title: string, number: number, of: number, say: Say): HTMLElement {
  const page = el('section', 'relative overflow-hidden bg-white text-slate-800 shadow-card-lg print:shadow-none')
  page.setAttribute('data-report-page', String(number))
  page.style.cssText = `width:${PAGE.width}px;height:${PAGE.height}px;padding:${PAGE.top}px ${PAGE.side}px ${PAGE.bottom}px`
  let table: { group: string; body: HTMLTableSectionElement } | null = null
  indexes.forEach((i, at) => {
    const b = blocks[i]
    if (at === 0 && b.section && started.has(b.section) && b.continued) page.appendChild(b.continued())
    if (b.row && b.makeTable && b.group) {
      if (table?.group !== b.group) {
        const made = b.makeTable()
        page.appendChild(made.table)
        table = { group: b.group, body: made.body }
      }
      table.body.appendChild(b.row)
    } else if (b.node) {
      table = null
      page.appendChild(b.node)
    }
    if (b.section) started.add(b.section)
  })
  const foot = el('p', 'absolute bottom-5 flex justify-between border-t border-slate-200 pt-1.5 text-[10px] text-slate-500')
  foot.style.cssText = `left:${PAGE.side}px;right:${PAGE.side}px`
  foot.append(el('span', '', `Vayu Gati · ${title}`), el('span', '', say('Page {n} of {of}', { n: number, of })))
  page.appendChild(foot)
  return page
}

function tick(label: string, checked: boolean, changed: (on: boolean) => void, cls = ''): HTMLElement {
  const l = el('label', `flex cursor-pointer items-center gap-2 ${cls}`)
  const input = el('input', 'h-4 w-4 shrink-0 accent-accent-500')
  input.type = 'checkbox'
  input.checked = checked
  input.addEventListener('change', () => changed(input.checked))
  l.append(input, document.createTextNode(label))
  return l
}

/** One section's choices in the left column. */
function choiceNode(s: ReportSection, choice: SectionChoice, changed: () => void, say: Say): HTMLElement {
  const box = el('div', 'border-b border-slate-200 py-2')
  box.setAttribute('data-report-choice', s.id)
  const more = el('div', `mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 pl-6 text-slate-600 ${choice.include ? '' : 'hidden'}`)
  box.appendChild(tick(s.title, choice.include, (on) => { choice.include = on; more.classList.toggle('hidden', !on); changed() }, 'items-start font-semibold text-slate-900'))
  if (s.chart) {
    const select = el('select', 'focus-ring rounded-md border border-slate-300 bg-white px-1.5 py-1 text-xs text-slate-800')
    select.setAttribute('data-report-kind', s.id)
    select.setAttribute('aria-label', say('Chart for {title}', { title: s.title }))
    for (const k of [...s.chart.kinds, 'none' as const]) {
      const option = el('option', '', say(CHART_NAMES[k]))
      option.value = k
      select.appendChild(option)
    }
    select.value = choice.chart
    select.addEventListener('change', () => { choice.chart = select.value as ChartKind | 'none'; changed() })
    more.appendChild(select)
  }
  if (s.table) more.appendChild(tick(say('Table'), choice.table, (on) => { choice.table = on; changed() }))
  if (more.childElementCount) box.appendChild(more)
  return box
}

let open: (() => void) | null = null
/** Close the report if it is open; says whether it was (the phone's Back button asks). */
export function closeReport(): boolean {
  if (!open) return false
  open()
  return true
}

export function showReport(o: {
  district: string
  picture: string | null
  lang: Lang
  /** the sections, written in the language asked for */
  sections: (say: Say) => ReportSection[]
  onClose?: () => void
}): void {
  closeReport()
  const sheet = el('div', 'fixed inset-0 z-[80] flex flex-col bg-white text-slate-800 md:flex-row')
  sheet.setAttribute('data-vg-report-sheet', '1')
  sheet.setAttribute('data-no-translate', '1') // the report has its own language choice
  sheet.setAttribute('role', 'dialog')

  let lang = o.lang
  let say = sayIn(lang)
  let sections = o.sections(say)
  const choices = new Map(sections.map((s) => [s.id, firstChoice(s)]))
  let withMap = o.picture != null
  let across: 'auto' | 1 | 2 = 'auto'
  const view = el('div', 'min-h-0 flex-1 overflow-auto bg-slate-200 p-4 print:overflow-visible print:bg-white print:p-0')
  const pages = el('div', 'mx-auto grid w-max gap-6')
  pages.setAttribute('data-report-pages', '1')
  view.appendChild(pages)

  /** Two pages across where they stay readable, and no larger than life. */
  const fit = () => {
    const room = view.clientWidth - 32
    const columns = across === 'auto' ? (room >= 2 * PAGE.width * 0.55 + 24 && pages.childElementCount > 1 ? 2 : 1) : across
    pages.style.gridTemplateColumns = `repeat(${columns}, ${PAGE.width}px)`
    pages.style.zoom = String(Math.min(1, (room - (columns - 1) * 24) / (columns * PAGE.width)))
  }

  const titleNow = () => say('{district} district, Jharkhand', { district: lang === 'hi' ? (DISTRICTS_HI[o.district] ?? o.district) : o.district })

  const build = () => {
    const title = titleNow()
    const made = new Date().toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'long', year: 'numeric' })
    const cover = el('div', 'pb-1')
    cover.append(
      el('p', 'text-[11px] font-bold uppercase tracking-widest text-slate-500', 'Vayu Gati'),
      el('h1', 'mt-1 text-[26px] font-bold leading-tight text-slate-900', title),
      el('p', 'mt-1 text-[11px] text-slate-500', say('Made {date}. Figures are as published by their sources, which are named under each section.', { date: made })),
    )
    const blocks: Block[] = [{ height: 0, node: wrap(cover) }]
    const included = sections.filter((s) => choices.get(s.id)!.include)
    // the headline figures come before the map, so that the first page reads on its own
    for (const s of included.filter((x) => x.figures)) blocks.push(...sectionBlocks(s, choices.get(s.id)!, say))
    if (o.picture && withMap) {
      const img = el('img', 'h-[560px] w-full object-contain')
      img.src = o.picture
      img.alt = say('Map of {title}', { title })
      blocks.push({ height: 0, node: wrap(img, 'pt-4') })
    }
    for (const s of included.filter((x) => !x.figures)) blocks.push(...sectionBlocks(s, choices.get(s.id)!, say))
    measure(blocks)
    const laid = paginate(blocks, CAPACITY)
    const started = new Set<string>()
    pages.replaceChildren(...laid.map((indexes, i) => pageNode(blocks, indexes, started, title, i + 1, laid.length, say)))
    pages.lang = lang
    sheet.setAttribute('aria-label', title)
    fit()
  }

  // the report is a dialog over everything: the page behind it takes no keys or clicks until it closes
  const before = document.activeElement
  let held: Element[] = []
  const close = () => {
    open = null
    held.forEach((n) => n.removeAttribute('inert'))
    sheet.remove()
    delete document.documentElement.dataset.vgReport
    window.removeEventListener('keydown', escape, true)
    window.removeEventListener('resize', fit)
    // back to what opened it; a menu entry is gone by now, so its button then
    const back = before instanceof HTMLElement && before.isConnected && before !== document.body ? before : document.querySelector<HTMLElement>('[data-export-button]')
    back?.focus()
    o.onClose?.()
  }
  const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); close() } }
  const button = (cls: string, text: string, run: () => void) => {
    const b = el('button', `focus-ring min-h-10 rounded-md px-4 text-sm font-semibold ${cls}`, text)
    b.type = 'button'
    b.addEventListener('click', run)
    return b
  }
  const pickOne = (label: string, options: [string, string][], value: string, changed: (v: string) => void, cls: string) => {
    const row = el('label', `items-center justify-between gap-2 text-slate-700 ${cls}`)
    const select = el('select', 'focus-ring rounded-md border border-slate-300 bg-white px-1.5 py-1 text-xs text-slate-800')
    for (const [v, text] of options) {
      const option = el('option', '', text)
      option.value = v
      select.appendChild(option)
    }
    select.value = value
    select.addEventListener('change', () => changed(select.value))
    row.append(document.createTextNode(label), select)
    return { row, select }
  }

  const side = el('aside', 'flex max-h-[45%] w-full shrink-0 flex-col border-b border-slate-200 bg-white text-xs md:max-h-none md:w-72 md:border-b-0 md:border-r print:hidden')
  /** The choices, written in the report's language: drawn again when it changes. What was picked stays picked. */
  const panel = () => {
    const top = el('div', 'flex gap-2 border-b border-slate-200 p-3')
    const print = button('flex-1 bg-accent-500 text-white hover:bg-accent-600', say('Print or save as PDF'), () => window.print())
    print.setAttribute('data-report-print', '1')
    const shut = button('border border-slate-300 text-slate-800 hover:bg-slate-50', say('Close'), close)
    shut.setAttribute('data-report-close', '1')
    top.append(print, shut)
    const list = el('div', 'min-h-0 flex-1 overflow-y-auto px-3 pb-3')
    const language = pickOne('भाषा / Language', [['en', 'English'], ['hi', 'हिन्दी']], lang, (v) => {
      lang = v === 'hi' ? 'hi' : 'en'
      say = sayIn(lang)
      sections = o.sections(say)
      panel()
      build()
      side.querySelector<HTMLElement>('[data-report-lang]')?.focus() // the panel was drawn again: stay where the reader was
    }, 'flex pt-3')
    language.select.setAttribute('data-report-lang', '1')
    list.append(language.row, el('p', 'pt-3 text-[11px] font-bold uppercase tracking-widest text-slate-500', say('What goes in')))
    if (o.picture) list.appendChild(tick(say('Map picture'), withMap, (on) => { withMap = on; build() }, 'border-b border-slate-200 py-2 font-semibold text-slate-900'))
    for (const s of sections) list.appendChild(choiceNode(s, choices.get(s.id)!, build, say))
    const preview = pickOne(say('Preview'), [['auto', say('Fit the screen')], ['1', say('One page across')], ['2', say('Two pages across')]], String(across), (v) => {
      across = v === 'auto' ? 'auto' : (Number(v) as 1 | 2)
      fit()
    }, 'mt-3 hidden md:flex')
    preview.select.setAttribute('data-report-across', '1')
    list.appendChild(preview.row)
    side.replaceChildren(top, list)
  }

  sheet.append(side, view)
  document.body.appendChild(sheet)
  document.documentElement.dataset.vgReport = '1'
  window.addEventListener('keydown', escape, true)
  window.addEventListener('resize', fit)
  open = close
  panel()
  build()
  sheet.setAttribute('aria-modal', 'true')
  held = [...document.body.children].filter((n) => n !== sheet && !n.hasAttribute('inert'))
  held.forEach((n) => n.setAttribute('inert', ''))
  side.querySelector<HTMLElement>('[data-report-print]')?.focus()
}

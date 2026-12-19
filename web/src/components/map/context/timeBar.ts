import { Playback, SPEEDS, clampTime, displayYear, timeForKey, type TimeRange } from '../../../lib/timeline'
import { glassify } from './dom'
import { picLabel, picSource, type PicOption } from './landsat'
import { FOREST_LOST, type ForestMeta } from './timeLayer'
import { COMPARABLE_FROM, LossChart, lossSeries } from './lossChart'
import { MAP_STATE } from '../../../lib/mapState'

/**
 * The time bar of the "Change over time" layer. Two views share it: the tree cover loss map (2001 to 2025, played over time) and a
 * side-by-side comparison of two real satellite pictures (2016 to 2025, chosen by hand). It owns the play head; every change goes to `onTime`, which moves the GPU layer or the pictures.
 * Playback runs from requestAnimationFrame, only while playing; dragging and keys move it by hand and pause it.
 */
export type TimeMode = 'loss' | 'compare'
/** Loss map: everything lost so far, or only the year being shown. */
export type LossView = 'all' | 'year'

export interface TimePlace { label: string; note: string; go: () => void }

export interface TimeBarOptions {
  /** The card was folded down or opened again by the visitor. */
  onFold?: (folded: boolean) => void
  meta: ForestMeta
  onTime: (t: number) => void
  /** The view changed (the owner shows the right layers). */
  onMode: (mode: TimeMode, t: number, rightPic: string) => void
  /** The two years of the comparison changed (left is the earlier picture). */
  onCompareYears: (left: string, right: string) => void
  /** The satellite pictures that can be compared (Landsat from 2001 when built, Sentinel-2 from 2016). */
  pics: PicOption[]
  /** The loss map shows everything so far or only this year. */
  onView: (view: LossView) => void
  /** The open district, when only it is counted (its own yearly figures), else null for the whole state. */
  scope: () => string | null
  /** Places to look at, shown as buttons above the bar (the whole state, then where most of the loss is). */
  places?: TimePlace[]
  /** Whether the mines and quarries layer is on, and a way to switch it, so loss can be seen beside the mines. */
  minesOn: () => boolean
  toggleMines: () => void
  /** Close the time view altogether (switch the layer off). */
  onClose: () => void
  /** The time-lapse of the pictures started or stopped (the comparison line steps aside while it plays). */
  onPlaying?: (on: boolean) => void
}

const LOSS_RANGE = (m: ForestMeta): TimeRange => ({ start: m.year0, end: m.year0 + m.years })

const EXPLAIN_LOSS = MAP_STATE.full
  ? 'Green is tree cover that stood in 2000. Pink is where it has been lost since. Amber is loss from the last year or so. Most of the green is still standing: the loss is in a few places.'
  : 'Green is tree cover that stood in 2000. Pink is where it has been lost since: zoomed out, a stronger pink means a larger share of the trees there. Amber is loss from the last year or so.'
/** The phone's colour key: the same colours in fewer lines, so the year and the Play button keep the room. */
const EXPLAIN_LOSS_SHORT = 'Green: tree cover that stood in 2000. Pink: lost since. Amber: lost in the last year or so.'
const EXPLAIN_COMPARE_SHORT = 'Drag the line: the earlier year is on the left, the later on the right.'
const EXPLAIN_YEAR = 'Only the loss of the year shown is bright pink, with an amber glow. Loss from earlier years is faint, so you can see where it happened this year.'
const EXPLAIN_COMPARE = 'Drag the line: the earlier year is on the left, the later on the right. Zoom in on a mine or clearing (the buttons fly to some).'

/** The plain words behind the tree cover loss map: what it counts, and why yearly bars start in 2015 (Global Forest Watch: data before 2015 are not consistent with later years). */
const aboutLoss = (canopyPct: number) =>
  `Tree cover means trees taller than 5 m with at least ${canopyPct}% canopy in 2000 (the definition used by FAO and by the Forest Survey of India); data: Hansen et al. (University of Maryland, Google, USGS, NASA) through Global Forest Watch, 30 m. ` +
  'Loss means the trees were removed or destroyed in that year: felling, mining, fire, harvest or storms. It is not the same as deforestation, plantations and tree crops are included, and regrowth is not netted off.\n\n' +
  'Where loss happened can be read from the map. How much was lost in one year can be compared with another only from 2015: the satellites and the method changed (new detection from 2011, Landsat 8 from 2013), and Global Forest Watch says the data before 2015 are not consistent with later years. So the yearly bars start in 2015, and the map before then shows where loss happened, not how much. The bars are hectares of tree cover lost in each year, counted on the 30 m pixels of the dataset inside the state or district outline (district outlines are approximate).'

/** The look of the district sheet: small grey capitals for a section, bold titles, blue text links, thin rules between sections. */
export const SUB = 'text-[10px] font-semibold uppercase tracking-widest text-slate-500'
export const LINK = 'focus-ring text-[13px] font-semibold text-accent-600 hover:underline'
export const TOGGLE = 'focus-ring rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[12px] font-semibold text-slate-700 hover:bg-slate-50'
const el = (tag: string, cls: string, text?: string) => {
  const n = document.createElement(tag)
  n.className = cls
  if (text != null) n.textContent = text
  return n
}

export class TimeBar {
  readonly root: HTMLDivElement
  private mode: TimeMode = 'loss'
  private view: LossView = 'all'
  private compareLeft = ''
  private compareRight = ''
  private row!: HTMLDivElement
  private compareRow!: HTMLDivElement
  private viewBtn!: HTMLButtonElement
  private pb: Playback
  private range: TimeRange
  private bars: HTMLDivElement[] = []
  private barsBox: HTMLDivElement
  private ticks: HTMLDivElement
  private track: HTMLDivElement
  private thumb: HTMLDivElement
  private fill: HTMLDivElement
  private year: HTMLSpanElement
  private total: HTMLSpanElement
  private chart!: LossChart
  private chartHost!: HTMLElement
  private chartKey = ''
  private readSection!: HTMLDivElement
  private cTimer = 0
  private cPlay!: HTMLButtonElement
  private rightSel: HTMLSelectElement | null = null
  private caption: HTMLSpanElement
  private source: HTMLSpanElement
  private explain: HTMLParagraphElement
  private about!: HTMLDetailsElement
  private aboutSummary!: HTMLElement
  private collapsed = false
  private body!: HTMLDivElement
  private tabsEl!: HTMLDivElement
  private titlesEl!: HTMLDivElement
  private titleEl!: HTMLHeadingElement
  private subEl!: HTMLParagraphElement
  private miniLabel!: HTMLSpanElement
  private foldBtn!: HTMLButtonElement
  private aboutText!: HTMLParagraphElement
  private tabBtns: Record<TimeMode, HTMLButtonElement>
  private minesBtn: HTMLButtonElement | null = null
  private playBtn: HTMLButtonElement
  private speedBtn: HTMLButtonElement
  private placeNote: string | null = null
  private raf = 0
  private last = 0
  private lastYear = -1
  private lastScope: string | null | undefined
  /** A phone: the two views, the year and Play come first; places, mines and speed wait under one line. */
  private phone = typeof document !== 'undefined' && document.documentElement.dataset.vgLayout === 'phone'
  private escape: (e: KeyboardEvent) => void

  constructor(private opts: TimeBarOptions) {
    const { meta } = opts
    this.range = LOSS_RANGE(meta)
    this.pb = new Playback(this.range)

    const root = el('div', 'absolute bottom-[calc(var(--src-bar-h,0px)+0.75rem)] max-md:bottom-[calc(var(--src-bar-h,0px)+4.5rem)] left-3 right-3 z-10 mx-auto flex max-w-[640px] flex-col gap-3 rounded-xl px-4 py-3 text-slate-800 md:left-1/2 md:right-auto md:w-[min(640px,calc(100%-30rem))] md:-translate-x-1/2 md:mx-0') as HTMLDivElement
    root.setAttribute('data-time-bar', '1')
    root.setAttribute('role', 'group')
    root.setAttribute('aria-label', 'Change over time')

    // the title block (eyebrow, name, one line of what is shown), the fold and close buttons, then the two views as underlined tabs like the district sheet
    const tabs = el('div', 'flex border-b border-slate-300')
    const mk = (m: TimeMode, label: string) => {
      const b = el('button', 'focus-ring min-w-0 flex-1 truncate border-b-2 pb-2 text-xs font-semibold', label) as HTMLButtonElement
      b.type = 'button'
      b.addEventListener('click', () => this.setMode(m))
      tabs.appendChild(b)
      return b
    }
    this.tabBtns = { loss: mk('loss', 'Loss over time'), compare: mk('compare', 'Compare pictures') }
    const head = el('div', 'flex items-start gap-2')
    this.titlesEl = el('div', 'min-w-0 flex-1') as HTMLDivElement
    this.titleEl = el('h2', 'text-xl font-bold leading-tight text-slate-900') as HTMLHeadingElement
    this.subEl = el('p', 'mt-0.5 text-[13px] text-slate-500') as HTMLParagraphElement
    this.titlesEl.append(el('p', `${SUB} mb-0.5`, 'Change over time'), this.titleEl, this.subEl)
    const closeBtn = el('button', 'focus-ring flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-slate-300 bg-white/80 text-base leading-none text-slate-700 hover:bg-white') as HTMLButtonElement
    closeBtn.type = 'button'
    closeBtn.textContent = '\u00D7'
    closeBtn.setAttribute('aria-label', 'Close the time view')
    closeBtn.title = 'Close the time view'
    closeBtn.addEventListener('click', () => opts.onClose())
    // the arrow folds the panel down to a small pill, so the map is clear; the same arrow opens it again
    this.tabsEl = tabs as HTMLDivElement
    this.miniLabel = el('span', 'hidden min-w-0 flex-1 truncate px-1 text-[12px] font-semibold text-slate-800') as HTMLSpanElement
    const fold = el('button', 'focus-ring flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-slate-300 bg-white/80 text-slate-700 hover:bg-white') as HTMLButtonElement
    fold.type = 'button'
    fold.addEventListener('click', () => { this.setCollapsed(!this.collapsed); this.opts.onFold?.(this.collapsed) })
    this.foldBtn = fold
    head.append(this.titlesEl, this.miniLabel, fold, closeBtn)
    root.append(head, tabs)

    // where to look, and the mines beside the loss
    const chips = el('div', 'flex flex-wrap items-center gap-x-4 gap-y-1.5')
    chips.append(el('span', `${SUB} w-full`, 'Look at'))
    for (const p of opts.places ?? []) {
      const b = el('button', LINK, p.label) as HTMLButtonElement
      b.type = 'button'
      b.addEventListener('click', () => {
        this.placeNote = p.note || null
        p.go()
        this.syncText()
      })
      chips.appendChild(b)
    }
    const viewBtn = el('button', `${TOGGLE} ml-auto`) as HTMLButtonElement
    viewBtn.type = 'button'
    viewBtn.addEventListener('click', () => this.setView(this.view === 'all' ? 'year' : 'all'))
    this.viewBtn = viewBtn
    chips.appendChild(viewBtn)
    const mines = el('button', TOGGLE) as HTMLButtonElement
    mines.type = 'button'
    mines.addEventListener('click', () => {
      opts.toggleMines()
      this.syncMines()
    })
    this.minesBtn = mines
    chips.appendChild(mines)
    if (!this.phone) root.appendChild(chips)

    // the play button, the scrubber and the year
    const row = el('div', 'flex items-center gap-3') as HTMLDivElement
    this.row = row
    this.playBtn = el('button', 'focus-ring flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-900 text-white shadow transition-transform active:scale-95') as HTMLButtonElement
    this.playBtn.type = 'button'
    this.playBtn.addEventListener('click', () => this.toggle())

    const trackWrap = el('div', 'min-w-0 flex-1')
    this.track = el('div', 'relative h-11 cursor-pointer touch-none select-none') as HTMLDivElement
    this.track.tabIndex = 0
    this.track.setAttribute('role', 'slider')
    this.track.setAttribute('aria-label', 'Year')
    this.barsBox = el('div', 'absolute inset-x-0 bottom-3 top-0 flex items-end gap-[2px]') as HTMLDivElement
    const rail = el('div', 'absolute inset-x-0 bottom-[10px] h-[3px] rounded-full bg-slate-300/80')
    this.fill = el('div', 'absolute bottom-[10px] left-0 h-[3px] rounded-full bg-slate-900') as HTMLDivElement
    this.thumb = el('div', 'pointer-events-none absolute bottom-[3px] -ml-[7px] h-[17px] w-[14px]') as HTMLDivElement
    this.thumb.innerHTML = '<div class="absolute left-1/2 top-[-34px] h-[38px] w-px -translate-x-1/2 bg-slate-900/70"></div><div class="absolute inset-x-0 bottom-0 mx-auto h-[14px] w-[14px] rounded-full border-2 border-white bg-slate-900 shadow"></div>'
    this.ticks = el('div', 'absolute inset-x-0 bottom-[-6px] flex justify-between text-[9px] tabular-nums text-slate-500') as HTMLDivElement
    this.track.append(this.barsBox, rail, this.fill, this.thumb, this.ticks)
    trackWrap.appendChild(this.track)

    const readout = el('div', 'flex w-[4.5rem] shrink-0 flex-col items-end leading-none')
    this.year = el('span', 'text-[34px] font-bold tabular-nums tracking-tight text-slate-900') as HTMLSpanElement
    this.speedBtn = el('button', 'focus-ring mt-1.5 rounded-md border border-slate-300 px-2 py-0.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50') as HTMLButtonElement
    this.speedBtn.type = 'button'
    this.speedBtn.setAttribute('aria-label', 'Playback speed')
    this.speedBtn.addEventListener('click', () => {
      this.pb.cycleSpeed()
      this.syncButtons()
    })
    readout.append(this.year, this.speedBtn)
    row.append(this.playBtn, trackWrap, readout)
    root.appendChild(row)

    // the comparison: two years to pick
    const compareRow = el('div', 'flex items-center gap-3 text-[12px]') as HTMLDivElement
    compareRow.style.display = 'none'
    const pick = (label: string, side: 'left' | 'right', pics: PicOption[], value: string) => {
      const wrap = el('label', 'flex items-center gap-1.5 text-slate-600', label)
      const sel = el('select', 'focus-ring rounded-md border border-slate-300 bg-white px-2 py-1 text-sm font-semibold tabular-nums text-slate-900') as HTMLSelectElement
      sel.setAttribute('aria-label', `${label} year`)
      const groups = new Map<string, HTMLOptGroupElement>()
      for (const p of pics) {
        let g = groups.get(p.group)
        if (!g) { g = document.createElement('optgroup'); g.label = p.group; groups.set(p.group, g); sel.appendChild(g) }
        g.appendChild(new Option(p.label, p.key, false, p.key === value))
      }
      if (side === 'right') this.rightSel = sel
      sel.addEventListener('change', () => {
        this.stopComparePlay()
        if (side === 'left') this.compareLeft = sel.value
        else this.compareRight = sel.value
        this.opts.onCompareYears(this.compareLeft, this.compareRight)
        this.syncText()
        this.render(true)
      })
      wrap.appendChild(sel)
      return wrap
    }
    const pics = this.opts.pics
    // like with like by default: the first and the last Landsat year when built (they are listed first), else the first and last Sentinel-2 years
    const lsPics = pics.filter((p) => p.key.startsWith('ls'))
    this.compareLeft = (lsPics[0] ?? pics[0]).key
    this.compareRight = (lsPics[lsPics.length - 1] ?? pics[pics.length - 1]).key
    this.cPlay = el('button', 'focus-ring flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-900 text-white shadow transition-transform active:scale-95') as HTMLButtonElement
    this.cPlay.type = 'button'
    this.cPlay.addEventListener('click', () => this.toggleComparePlay())
    compareRow.append(pick('Left', 'left', pics, this.compareLeft), pick('Right', 'right', pics, this.compareRight), this.cPlay)
    this.paintComparePlay()
    this.compareRow = compareRow
    root.appendChild(compareRow)

    // the figures, and a plain sentence on what the picture means
    const foot = el('div', 'flex flex-col gap-3 text-[12px] leading-snug')
    this.total = el('span', 'text-[13px] font-semibold text-slate-800') as HTMLSpanElement
    const sub = el('div', 'flex items-baseline justify-between gap-2 text-[10px] leading-snug text-slate-500')
    this.caption = el('span', 'min-w-0') as HTMLSpanElement
    this.source = el('span', 'shrink-0') as HTMLSpanElement
    sub.append(this.caption, this.source)
    this.explain = el('p', 'text-[12px] leading-snug text-slate-600') as HTMLParagraphElement
    this.readSection = el('div', 'border-t border-slate-200 pt-3') as HTMLDivElement
    this.readSection.append(el('p', `${SUB} mb-1.5`, 'How to read this'), this.explain)
    // the long part (where the pictures come from, and why colours differ) is folded away so the bar stays small
    this.about = document.createElement('details')
    this.about.className = 'text-[11px] text-slate-600'
    const summary = el('summary', 'focus-ring cursor-pointer select-none text-slate-500 hover:text-slate-800', 'About this map')
    this.aboutSummary = summary
    this.aboutText = el('p', 'mt-1.5 whitespace-pre-line text-[12px] leading-snug text-slate-600') as HTMLParagraphElement
    this.aboutText.setAttribute('data-about-text', '1')
    this.about.append(summary, this.aboutText)
    this.chart = new LossChart((y) => this.scrub(y))
    if (this.phone) {
      const d = el('details', 'text-[12px] text-slate-700') as HTMLDetailsElement
      d.append(el('summary', 'focus-ring cursor-pointer select-none py-2 text-sm font-semibold text-accent-700', `Loss each year since ${COMPARABLE_FROM}`), this.chart.root)
      this.chartHost = d
    } else {
      this.chartHost = this.chart.root
      this.chartHost.classList.add('border-t', 'border-slate-200', 'pt-3')
    }
    foot.append(this.total, this.chartHost, this.readSection, sub, this.about)
    if (this.phone) {
      const more = el('details', 'text-[12px] text-slate-700') as HTMLDetailsElement
      more.setAttribute('data-time-more', '1')
      row.classList.add('mt-2') // the year marker reaches above the track: clear of the two views
      this.speedBtn.classList.remove('mt-1.5')
      chips.classList.add('pb-1')
      chips.appendChild(this.speedBtn)
      more.append(el('summary', 'focus-ring cursor-pointer select-none py-3 text-sm font-semibold text-accent-700', 'Places and options'), chips)
      foot.insertBefore(more, this.about)
    }
    root.appendChild(foot)
    const body = el('div', 'flex flex-col gap-3') as HTMLDivElement
    body.append(...(this.phone ? [] : [chips]), row, compareRow, foot)
    root.appendChild(body)
    this.body = body
    glassify(root, { tint: 0.84 })
    this.root = root

    // dragging and keys move the play head by hand
    const toT = (clientX: number) => {
      const r = this.track.getBoundingClientRect()
      return this.range.start + ((clientX - r.left) / Math.max(r.width, 1)) * (this.range.end - this.range.start)
    }
    this.track.addEventListener('pointerdown', (e) => {
      this.track.setPointerCapture(e.pointerId)
      this.scrub(toT(e.clientX))
    })
    this.track.addEventListener('pointermove', (e) => {
      if (this.track.hasPointerCapture(e.pointerId)) this.scrub(toT(e.clientX))
    })
    this.track.addEventListener('keydown', (e) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault()
        this.toggle()
        return
      }
      const t = timeForKey(e.key, e.shiftKey, this.pb.t, this.range)
      if (t != null) {
        e.preventDefault()
        this.scrub(t)
      }
    })
    this.escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && this.mode === 'compare') this.setMode('loss')
    }
    document.addEventListener('keydown', this.escape)
    this.buildScale()
    this.syncScope()
    this.syncButtons()
    this.syncMines()
    this.syncText()
    this.render(true)
    this.setCollapsed(false)
  }

  /** Whether the visitor has asked the system for less motion (then nothing starts playing by itself). */
  static get reducedMotion(): boolean {
    return typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
  }

  get t(): number {
    return this.pb.t
  }

  get playing(): boolean {
    return this.pb.playing
  }

  get currentMode(): TimeMode {
    return this.mode
  }

  play(): void {
    this.pb.play()
    this.start()
  }

  toggle(): void {
    if (this.pb.playing) this.pause()
    else this.play()
  }

  pause(): void {
    this.pb.pause()
    this.stop()
    this.syncButtons()
  }

  scrub(t: number): void {
    this.pb.scrub(clampTime(t, this.range))
    this.stop()
    this.syncButtons()
    this.render(false)
  }

  /** Switch between the loss map and the comparison of two satellite pictures. */
  setMode(mode: TimeMode): void {
    if (mode === this.mode) return
    this.stop()
    this.stopComparePlay()
    this.mode = mode
    this.pb = new Playback(this.range, this.range.end)
    this.placeNote = null
    this.row.style.display = mode === 'compare' ? 'none' : ''
    this.compareRow.style.display = mode === 'compare' ? '' : 'none'
    if (this.phone) {
      // the two year menus and the labels on the map already say which picture is where
      this.total.style.display = mode === 'compare' ? 'none' : ''
      this.speedBtn.style.display = mode === 'compare' ? 'none' : ''
    }
    this.chartHost.style.display = mode === 'loss' ? '' : 'none'
    this.buildScale()
    this.opts.onMode(mode, this.pb.t, this.compareRight)
    if (mode === 'compare') this.opts.onCompareYears(this.compareLeft, this.compareRight)
    this.syncButtons()
    this.syncText()
    this.render(true)
  }

  /** The loss map shows everything lost so far, or only the loss of the year being shown (earlier years faint). */
  setView(view: LossView): void {
    this.view = view
    this.opts.onView(view)
    this.syncText()
    this.render(true)
  }

  get lossView(): LossView {
    return this.view
  }

  /** The open district changed: say so in the caption (the map itself already shows only that district). */
  syncScope(): void {
    const scope = this.opts.scope()
    if (scope === this.lastScope) return
    this.lastScope = scope
    this.syncText()
    this.render(true)
  }

  /** The mines and quarries layer was switched somewhere else: keep the button right. */
  syncMines(): void {
    if (!this.minesBtn) return
    const on = this.opts.minesOn()
    this.minesBtn.textContent = on ? 'Hide mines' : 'Show mines'
    this.minesBtn.setAttribute('aria-pressed', String(on))
    this.minesBtn.className = `focus-ring rounded-md border px-2.5 py-1 text-[12px] font-semibold ${on ? 'border-slate-800 bg-slate-800 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`
  }

  /** The time-lapse of the pictures: the left one stays, the right one steps through the later pictures of its kind (Landsat, or Sentinel-2), one every 1.8 s. */
  private toggleComparePlay(): void {
    if (this.cTimer) { this.stopComparePlay(); return }
    const pics = this.opts.pics
    const group = pics.find((p) => p.key === this.compareRight)?.group
    const family = pics.filter((p) => p.group === group)
    const last = family.length - 1
    const li = family.findIndex((p) => p.key === this.compareLeft)
    const at = family.findIndex((p) => p.key === this.compareRight)
    const step = (i: number) => {
      this.compareRight = family[i].key
      if (this.rightSel) this.rightSel.value = this.compareRight
      this.opts.onCompareYears(this.compareLeft, this.compareRight)
      this.syncText()
      this.render(true)
    }
    let i = at >= last || at <= li ? li + 1 : at + 1
    if (i > last) i = last
    step(i)
    if (i >= last) { this.paintComparePlay(); return }
    this.cTimer = window.setInterval(() => {
      const n = family.findIndex((p) => p.key === this.compareRight) + 1
      step(Math.min(n, last))
      if (n >= last) this.stopComparePlay()
    }, 1800)
    this.paintComparePlay()
    this.opts.onPlaying?.(true)
  }

  private stopComparePlay(): void {
    const was = this.cTimer !== 0
    if (this.cTimer) window.clearInterval(this.cTimer)
    this.cTimer = 0
    this.paintComparePlay()
    if (was) this.opts.onPlaying?.(false)
  }

  private paintComparePlay(): void {
    if (!this.cPlay) return
    const playing = this.cTimer !== 0
    this.cPlay.setAttribute('aria-label', playing ? 'Pause the time-lapse' : 'Play the years one after another')
    this.cPlay.innerHTML = playing
      ? '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><rect x="2" y="1" width="3.6" height="12" rx="1" fill="currentColor"/><rect x="8.4" y="1" width="3.6" height="12" rx="1" fill="currentColor"/></svg>'
      : '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M3 1.5v11l9-5.5z" fill="currentColor"/></svg>'
  }

  destroy(): void {
    this.stopComparePlay()
    document.removeEventListener('keydown', this.escape)
    this.stop()
    this.root.remove()
  }

  // ---- scale: the bars and year labels of the current view -----------------------------------------------------------------------------

  private buildScale(): void {
    const n = this.range.end - this.range.start
    this.barsBox.replaceChildren()
    this.bars = []
    for (let i = 0; i < n; i++) {
      const b = el('div', 'min-w-0 flex-1 rounded-t-[2px]') as HTMLDivElement
      b.style.background = FOREST_LOST
      this.bars.push(b)
      this.barsBox.appendChild(b)
    }
    this.track.setAttribute('aria-valuemin', String(this.range.start))
    this.track.setAttribute('aria-valuemax', String(this.range.end - 1))
    this.ticks.replaceChildren()
    // a phone's track is short (very short held sideways): three evenly spaced years
    const marks = this.mode === 'loss' ? (this.phone ? [0, 12, n - 1] : [0, 8, 16, n - 1]) : [0, 2, 4, 6, 9]
    for (const m of marks) this.ticks.appendChild(el('span', '', String(this.range.start + m)))
    this.layoutBars()
  }

  private layoutBars(): void {
    this.bars.forEach((b) => {
      b.style.height = '34%' // every year is the same height: yearly amounts are not comparable across years (see ABOUT_LOSS), so none is drawn
    })
  }

  /** Fold the panel down to a pill (the name of the view, the arrow, the close button), or open it again. */
  private setCollapsed(on: boolean): void {
    this.collapsed = on
    this.body.style.display = on ? 'none' : ''
    this.tabsEl.style.display = on ? 'none' : ''
    this.titlesEl.style.display = on ? 'none' : ''
    this.miniLabel.classList.toggle('hidden', !on)
    this.root.style.width = on ? 'min(360px, calc(100% - 1.5rem))' : ''
    this.foldBtn.setAttribute('aria-expanded', String(!on))
    this.foldBtn.setAttribute('aria-label', on ? 'Open the panel' : 'Fold the panel away')
    this.foldBtn.title = on ? 'Open the panel' : 'Fold the panel away'
    this.foldBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="${on ? 'M3 9l4-4 4 4' : 'M3 5l4 4 4-4'}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`
  }

  private syncText(): void {
    const { meta } = this.opts
    const scope = this.lastScope
    if (this.mode === 'loss') {
      this.caption.textContent = `${scope ? `${scope} district` : MAP_STATE.name} · Hansen et al. / Global Forest Watch, 30 m`
        this.aboutText.textContent = aboutLoss(meta.canopy_pct)
      this.source.textContent = 'satellite estimate'
      this.explain.textContent = this.view === 'year' ? EXPLAIN_YEAR : this.placeNote ?? (this.phone ? EXPLAIN_LOSS_SHORT : EXPLAIN_LOSS)
    } else if (this.mode === 'compare') {
      const ls = [this.compareLeft, this.compareRight].filter((p) => p.startsWith('ls')).length
      this.caption.textContent = ls === 2 ? 'Landsat pictures, 30 m' : ls === 0 ? 'Sentinel-2 cloudless mosaics by EOX, 10 m' : 'Landsat (30 m) and Sentinel-2 (10 m)'
      this.caption.title = picSource(this.compareLeft, this.compareRight)
      this.source.textContent = 'two pictures'
      this.explain.textContent = this.phone ? EXPLAIN_COMPARE_SHORT : EXPLAIN_COMPARE
      this.aboutText.textContent = picSource(this.compareLeft, this.compareRight)
    }
    this.titleEl.textContent = this.mode === 'compare' ? 'Compare satellite pictures' : 'Tree cover loss'
    this.subEl.textContent = this.mode === 'compare' ? `${picLabel(this.compareLeft)} and ${picLabel(this.compareRight)}` : `${scope ? `${scope} district` : MAP_STATE.name} \u00B7 2001\u20132025`
    this.miniLabel.textContent = this.mode === 'compare' ? `Comparing ${picLabel(this.compareLeft)} and ${picLabel(this.compareRight)}` : 'Tree cover loss, 2001\u20132025'
    this.aboutSummary.textContent = this.mode === 'compare' ? 'About these pictures' : 'About this map'
    this.viewBtn.style.display = this.mode === 'loss' ? '' : 'none'
    this.viewBtn.textContent = this.view === 'all' ? 'Just this year' : 'All loss so far'
    this.viewBtn.setAttribute('aria-pressed', String(this.view === 'year'))
    const tab = (m: TimeMode) => `focus-ring min-h-9 min-w-0 flex-1 truncate border-b-2 pb-2 text-xs font-semibold ${this.mode === m ? 'border-accent-500 text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-900'}`
    for (const m of ['loss', 'compare'] as const) {
      this.tabBtns[m].className = tab(m)
      this.tabBtns[m].setAttribute('aria-pressed', String(this.mode === m))
    }
  }

  // ---- playing --------------------------------------------------------------------------------------------------------------------------

  private start(): void {
    this.syncButtons()
    if (this.raf) return
    this.last = performance.now()
    const tick = (now: number) => {
      const dt = now - this.last
      this.last = now
      if (this.pb.advance(dt)) this.render(false)
      if (this.pb.playing) this.raf = requestAnimationFrame(tick)
      else {
        this.raf = 0
        this.syncButtons()
      }
    }
    this.raf = requestAnimationFrame(tick)
  }

  private stop(): void {
    if (this.raf) cancelAnimationFrame(this.raf)
    this.raf = 0
  }

  private syncButtons(): void {
    this.playBtn.setAttribute('aria-label', this.pb.playing ? 'Pause' : this.pb.t >= this.range.end - 1e-6 ? 'Play again' : 'Play')
    this.playBtn.innerHTML = this.pb.playing
      ? '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><rect x="2" y="1" width="3.6" height="12" rx="1" fill="currentColor"/><rect x="8.4" y="1" width="3.6" height="12" rx="1" fill="currentColor"/></svg>'
      : this.pb.t >= this.range.end - 1e-6
        ? '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M13 8a5 5 0 1 1-1.6-3.7M13 2.5v3h-3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>'
        : '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M3 1.5v11l9-5.5z" fill="currentColor"/></svg>'
    this.speedBtn.textContent = SPEEDS[this.pb.speedIndex].label
  }

  /** Draw the state of the play head: the layer or pictures, the thumb, the bars and the figures. `force` redraws the text. */
  private render(force: boolean): void {
    if (this.mode === 'compare') {
      this.total.textContent = `Left: ${picLabel(this.compareLeft)} \u00B7 Right: ${picLabel(this.compareRight)}`
      return
    }
    const t = this.pb.t
    this.opts.onTime(t)
    const f = (t - this.range.start) / (this.range.end - this.range.start)
    this.thumb.style.left = `${f * 100}%`
    this.fill.style.width = `${f * 100}%`
    const x = t - this.range.start
    this.bars.forEach((b, i) => {
      b.style.opacity = i + 1 <= x ? '1' : i < x ? String(0.28 + 0.72 * (x - i)) : '0.28'
    })
    const yr = displayYear(t, this.range)
    if (force || yr !== this.lastYear) {
      this.lastYear = yr
      this.year.textContent = String(yr)
      this.track.setAttribute('aria-valuenow', String(yr))
      this.track.setAttribute('aria-valuetext', `${yr}`)
    }
    if (this.mode === 'loss') {
      const place = this.lastScope ?? MAP_STATE.name
      const shown = yr >= COMPARABLE_FROM ? yr : null
      const key = `${place}|${shown}`
      if (key !== this.chartKey) {
        this.chartKey = key
        this.chart.show(lossSeries(this.opts.meta, this.lastScope ?? null), this.lastScope ? `${this.lastScope} district` : MAP_STATE.name, shown)
      }
      this.total.textContent = this.view === 'year'
        ? `${yr}: tree cover lost in this year (earlier years faint)`
        : yr <= this.range.start ? `Tree cover lost in ${yr}` : `Tree cover lost between ${this.range.start} and ${yr}`
    }
    if (this.pb.t >= this.range.end - 1e-6 && !this.pb.playing) this.syncButtons()
  }
}

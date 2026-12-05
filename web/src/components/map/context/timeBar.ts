import { Playback, SPEEDS, clampTime, displayYear, timeForKey, type TimeRange } from '../../../lib/timeline'
import { glassify } from './dom'
import { picLabel, picSource, type PicOption } from './landsat'
import { FOREST_LOST, type ForestMeta } from './timeLayer'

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
}

const LOSS_RANGE = (m: ForestMeta): TimeRange => ({ start: m.year0, end: m.year0 + m.years })

const EXPLAIN_LOSS = 'Green is tree cover that stood in 2000. Pink is where it has been lost since. Amber is loss from the last year or so. Most of the green is still standing: the loss is in a few places.'
/** The phone's colour key: the same colours in fewer lines, so the year and the Play button keep the room. */
const EXPLAIN_LOSS_SHORT = 'Green: tree cover that stood in 2000. Pink: lost since. Amber: lost in the last year or so.'
const EXPLAIN_COMPARE_SHORT = 'Drag the line: the earlier year is on the left, the later on the right.'
const EXPLAIN_YEAR = 'Only the loss of the year shown is bright pink, with an amber glow. Loss from earlier years is faint, so you can see where it happened this year.'
const EXPLAIN_COMPARE = 'Drag the line: the earlier year is on the left, the later on the right. Zoom in on a mine or clearing (the buttons fly to some).'

/** The plain words behind the tree cover loss map: what it counts, and why no yearly totals are shown (Global Forest Watch: data before 2015 are not consistent with later years). */
const aboutLoss = (canopyPct: number) =>
  `Tree cover means trees taller than 5 m with at least ${canopyPct}% canopy in 2000 (the definition used by FAO and by the Forest Survey of India); data: Hansen et al. (University of Maryland, Google, USGS, NASA) through Global Forest Watch, 30 m. ` +
  'Loss means the trees were removed or destroyed in that year: felling, mining, fire, harvest or storms. It is not the same as deforestation, plantations and tree crops are included, and regrowth is not netted off. ' +
  'Where loss happened can be read from the map. How much was lost in one year cannot be compared with another year: the satellites and the method changed (Landsat 8 from 2013, new detection from 2011 and 2015), and Global Forest Watch says the data before 2015 are not consistent with later years. So no yearly totals or bars are shown.'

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
  private caption: HTMLSpanElement
  private source: HTMLSpanElement
  private explain: HTMLParagraphElement
  private about!: HTMLDetailsElement
  private aboutSummary!: HTMLElement
  private collapsed = false
  private body!: HTMLDivElement
  private tabsEl!: HTMLDivElement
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

    const root = el('div', 'absolute bottom-[calc(var(--src-bar-h,0px)+0.75rem)] max-md:bottom-[calc(var(--src-bar-h,0px)+4.5rem)] left-3 right-3 z-10 mx-auto flex max-w-[640px] flex-col gap-1.5 rounded-xl px-3 py-2 text-slate-800 md:left-1/2 md:right-auto md:w-[min(640px,calc(100%-30rem))] md:-translate-x-1/2 md:mx-0') as HTMLDivElement
    root.setAttribute('data-time-bar', '1')
    root.setAttribute('role', 'group')
    root.setAttribute('aria-label', 'Change over time')

    // what to look at: the two views
    const tabs = el('div', 'flex items-center gap-1 rounded-lg bg-slate-200/70 p-0.5 text-[11px] font-semibold')
    const mk = (m: TimeMode, label: string) => {
      const b = el('button', 'focus-ring min-w-0 flex-1 truncate rounded-md px-2 py-1', label) as HTMLButtonElement
      b.type = 'button'
      b.addEventListener('click', () => this.setMode(m))
      tabs.appendChild(b)
      return b
    }
    this.tabBtns = { loss: mk('loss', this.phone ? 'Tree cover loss' : 'Tree cover loss, 2001\u20132025'), compare: mk('compare', this.phone ? 'Compare pictures' : 'Compare satellite pictures') }
    const head = el('div', 'flex items-center gap-1.5')
    head.append(tabs)
    tabs.classList.add('min-w-0', 'flex-1')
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
    head.append(this.miniLabel, fold, closeBtn)
    root.appendChild(head)

    // where to look, and the mines beside the loss
    const chips = el('div', 'flex flex-wrap items-center gap-1.5 text-[11px]')
    chips.append(el('span', 'text-slate-500', 'Look at'))
    for (const p of opts.places ?? []) {
      const b = el('button', 'focus-ring rounded-full border border-slate-300 bg-white/70 px-2 py-0.5 font-medium text-slate-700 hover:bg-white', p.label) as HTMLButtonElement
      b.type = 'button'
      b.addEventListener('click', () => {
        this.placeNote = p.note || null
        p.go()
        this.syncText()
      })
      chips.appendChild(b)
    }
    const viewBtn = el('button', 'focus-ring rounded-full border border-slate-300 bg-white/70 px-2 py-0.5 font-medium text-slate-700 hover:bg-white') as HTMLButtonElement
    viewBtn.type = 'button'
    viewBtn.addEventListener('click', () => this.setView(this.view === 'all' ? 'year' : 'all'))
    this.viewBtn = viewBtn
    chips.appendChild(viewBtn)
    const mines = el('button', 'focus-ring ml-auto rounded-full border border-slate-300 bg-white/70 px-2 py-0.5 font-medium text-slate-700 hover:bg-white') as HTMLButtonElement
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
    this.year = el('span', 'text-[28px] font-bold tabular-nums tracking-tight text-slate-900') as HTMLSpanElement
    this.speedBtn = el('button', 'focus-ring mt-1 rounded-full border border-slate-300 px-2 py-0.5 text-[10px] font-semibold text-slate-600 hover:bg-white/60') as HTMLButtonElement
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
      sel.addEventListener('change', () => {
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
    compareRow.append(pick('Left', 'left', pics, this.compareLeft), pick('Right', 'right', pics, this.compareRight))
    this.compareRow = compareRow
    root.appendChild(compareRow)

    // the figures, and a plain sentence on what the picture means
    const foot = el('div', 'flex flex-col gap-0.5 text-[11px] leading-tight')
    this.total = el('span', 'font-medium tabular-nums text-slate-800') as HTMLSpanElement
    const sub = el('div', 'flex items-baseline justify-between gap-2 text-slate-500')
    this.caption = el('span', 'truncate') as HTMLSpanElement
    this.source = el('span', 'shrink-0 text-slate-400') as HTMLSpanElement
    sub.append(this.caption, this.source)
    this.explain = el('p', 'mt-0.5 border-t border-slate-200/80 pt-1 text-[11px] leading-snug text-slate-600') as HTMLParagraphElement
    // the long part (where the pictures come from, and why colours differ) is folded away so the bar stays small
    this.about = document.createElement('details')
    this.about.className = 'text-[11px] text-slate-600'
    const summary = el('summary', 'focus-ring cursor-pointer select-none text-slate-500 hover:text-slate-800', 'About this map')
    this.aboutSummary = summary
    this.aboutText = el('p', 'mt-1 max-h-24 overflow-y-auto leading-snug') as HTMLParagraphElement
    this.about.append(summary, this.aboutText)
    foot.append(this.total, sub, this.explain, this.about)
    if (this.phone) {
      const more = el('details', 'text-[12px] text-slate-700') as HTMLDetailsElement
      more.setAttribute('data-time-more', '1')
      row.classList.add('mt-2') // the year marker reaches above the track: clear of the two views
      this.speedBtn.classList.remove('mt-1')
      chips.classList.add('pb-1')
      chips.appendChild(this.speedBtn)
      more.append(el('summary', 'focus-ring cursor-pointer select-none py-3 text-sm font-semibold text-accent-700', 'Places and options'), chips)
      foot.insertBefore(more, this.about)
    }
    root.appendChild(foot)
    const body = el('div', 'flex flex-col gap-1.5') as HTMLDivElement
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
    this.minesBtn.className = `focus-ring ml-auto rounded-full border px-2 py-0.5 font-medium ${on ? 'border-slate-800 bg-slate-800 text-white' : 'border-slate-300 bg-white/70 text-slate-700 hover:bg-white'}`
  }

  destroy(): void {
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
    const marks = this.mode === 'loss' ? (this.phone ? [0, 12, n - 1] : [0, 4, 9, 14, 19, n - 1]) : [0, 2, 4, 6, 9]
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
      this.caption.textContent = `${scope ? `${scope} district` : 'Jharkhand'} · Hansen et al. / Global Forest Watch, 30 m`
      this.caption.title = aboutLoss(meta.canopy_pct)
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
    this.miniLabel.textContent = this.mode === 'compare' ? `Comparing ${picLabel(this.compareLeft)} and ${picLabel(this.compareRight)}` : 'Tree cover loss, 2001\u20132025'
    this.aboutSummary.textContent = this.mode === 'compare' ? 'About these pictures' : 'About this map'
    this.viewBtn.style.display = this.mode === 'loss' ? '' : 'none'
    this.viewBtn.textContent = this.view === 'all' ? 'Just this year' : 'All loss so far'
    this.viewBtn.setAttribute('aria-pressed', String(this.view === 'year'))
    const tab = (m: TimeMode) => `focus-ring min-w-0 flex-1 truncate rounded-md px-2 py-1 transition ${this.mode === m ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`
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
      this.total.textContent = this.view === 'year'
        ? `${yr}: tree cover lost in this year (earlier years faint)`
        : yr <= this.range.start ? `Tree cover lost in ${yr}` : `Tree cover lost between ${this.range.start} and ${yr}`
    }
    if (this.pb.t >= this.range.end - 1e-6 && !this.pb.playing) this.syncButtons()
  }
}

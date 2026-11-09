import { Playback, SPEEDS, clampTime, cumulativeAt, displayYear, roughKm2, timeForKey, type TimeRange } from '../../../lib/timeline'
import { glassify } from './dom'
import { FOREST_RAMP, type ForestMeta } from './timeLayer'

/**
 * The time slider bar for the tree cover loss time-lapse: a play button, a scrubber drawn as the yearly loss (so you see when it happened),
 * the year in large figures and the running total. It owns the play head; every change goes to `onTime`, which moves the GPU layer.
 * Playback runs from requestAnimationFrame, only while playing; dragging and keys move it by hand and pause it.
 */
export interface TimeBarOptions {
  meta: ForestMeta
  onTime: (t: number) => void
  /** The open district, when only it is counted (its own yearly figures), else null for the whole state. */
  scope: () => string | null
  /** Places to look at, shown as buttons above the bar (the whole state, then where most of the loss is). */
  places?: { label: string; go: () => void }[]
}

const el = (tag: string, cls: string, text?: string) => {
  const n = document.createElement(tag)
  n.className = cls
  if (text != null) n.textContent = text
  return n
}

function ramp(f: number): string {
  const [a, b, c] = FOREST_RAMP
  const mix = (x: string, y: string, k: number) => {
    const p = (h: string, i: number) => parseInt(h.slice(i, i + 2), 16)
    return `rgb(${[1, 3, 5].map((i) => Math.round(p(x, i) + (p(y, i) - p(x, i)) * k)).join(',')})`
  }
  return f < 0.5 ? mix(a, b, f * 2) : mix(b, c, f * 2 - 1)
}

export class TimeBar {
  readonly root: HTMLDivElement
  private pb: Playback
  private range: TimeRange
  private series: number[]
  private bars: HTMLDivElement[] = []
  private track: HTMLDivElement
  private thumb: HTMLDivElement
  private fill: HTMLDivElement
  private year: HTMLSpanElement
  private total: HTMLSpanElement
  private caption: HTMLSpanElement
  private playBtn: HTMLButtonElement
  private speedBtn: HTMLButtonElement
  private raf = 0
  private last = 0
  private lastYear = -1
  private lastScope: string | null | undefined
  private maxLoss = 1

  constructor(private opts: TimeBarOptions) {
    const { meta } = opts
    this.range = { start: meta.year0, end: meta.year0 + meta.years }
    this.pb = new Playback(this.range)
    this.series = meta.state.loss_km2

    const root = el('div', 'absolute bottom-[calc(var(--src-bar-h,0px)+0.75rem)] max-md:bottom-[calc(var(--src-bar-h,0px)+4.5rem)] left-3 right-3 z-10 mx-auto flex max-w-[640px] flex-col gap-1 rounded-xl px-3 py-2 text-slate-800 md:left-1/2 md:right-auto md:w-[min(640px,calc(100%-30rem))] md:-translate-x-1/2 md:mx-0') as HTMLDivElement
    root.setAttribute('data-time-bar', '1')
    root.setAttribute('role', 'group')
    root.setAttribute('aria-label', 'Tree cover loss over time')

    if (opts.places?.length) {
      const chips = el('div', 'flex flex-wrap items-center gap-1.5 text-[11px]')
      chips.append(el('span', 'text-slate-500', 'Look at'))
      for (const p of opts.places) {
        const b = el('button', 'focus-ring rounded-full border border-slate-300 bg-white/70 px-2 py-0.5 font-medium text-slate-700 hover:bg-white', p.label) as HTMLButtonElement
        b.type = 'button'
        b.addEventListener('click', p.go)
        chips.appendChild(b)
      }
      root.appendChild(chips)
    }
    const row = el('div', 'flex items-center gap-3')
    this.playBtn = el('button', 'focus-ring flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-900 text-white shadow transition-transform active:scale-95') as HTMLButtonElement
    this.playBtn.type = 'button'
    this.playBtn.addEventListener('click', () => this.toggle())

    const trackWrap = el('div', 'min-w-0 flex-1')
    this.track = el('div', 'relative h-11 cursor-pointer touch-none select-none') as HTMLDivElement
    this.track.tabIndex = 0
    this.track.setAttribute('role', 'slider')
    this.track.setAttribute('aria-label', 'Year')
    this.track.setAttribute('aria-valuemin', String(this.range.start))
    this.track.setAttribute('aria-valuemax', String(this.range.end - 1))
    const barsBox = el('div', 'absolute inset-x-0 bottom-3 top-0 flex items-end gap-[2px]')
    for (let i = 0; i < meta.years; i++) {
      const b = el('div', 'min-w-0 flex-1 rounded-t-[2px]') as HTMLDivElement
      b.style.background = ramp(i / Math.max(meta.years - 1, 1))
      this.bars.push(b)
      barsBox.appendChild(b)
    }
    const rail = el('div', 'absolute inset-x-0 bottom-[10px] h-[3px] rounded-full bg-slate-300/80')
    this.fill = el('div', 'absolute bottom-[10px] left-0 h-[3px] rounded-full bg-slate-900') as HTMLDivElement
    this.thumb = el('div', 'pointer-events-none absolute bottom-[3px] -ml-[7px] h-[17px] w-[14px]') as HTMLDivElement
    this.thumb.innerHTML = '<div class="absolute left-1/2 top-[-34px] h-[38px] w-px -translate-x-1/2 bg-slate-900/70"></div><div class="absolute inset-x-0 bottom-0 mx-auto h-[14px] w-[14px] rounded-full border-2 border-white bg-slate-900 shadow"></div>'
    const ticks = el('div', 'absolute inset-x-0 bottom-[-6px] flex justify-between text-[9px] tabular-nums text-slate-500')
    for (const y of [meta.year0, meta.year0 + 4, meta.year0 + 9, meta.year0 + 14, meta.year0 + 19, meta.year0 + meta.years - 1]) ticks.appendChild(el('span', '', String(y)))
    this.track.append(barsBox, rail, this.fill, this.thumb, ticks)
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

    const foot = el('div', 'flex flex-col gap-0.5 text-[11px] leading-tight')
    this.total = el('span', 'font-medium tabular-nums text-slate-800') as HTMLSpanElement
    const sub = el('div', 'flex items-baseline justify-between gap-2 text-slate-500')
    this.caption = el('span', 'truncate') as HTMLSpanElement
    sub.append(this.caption, el('span', 'shrink-0 text-slate-400', 'satellite estimate'))
    foot.append(this.total, sub)
    root.append(row, foot)
    glassify(root, { tint: 0.82 })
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
    this.syncScope()
    this.syncButtons()
    this.render(true)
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

  /** The open district changed: count its own yearly figures. */
  syncScope(): void {
    const scope = this.opts.scope()
    if (scope === this.lastScope) return
    this.lastScope = scope
    const d = scope ? this.opts.meta.districts[scope] : null
    this.series = (d ?? this.opts.meta.state).loss_km2
    this.maxLoss = Math.max(...this.series, 0.01)
    this.bars.forEach((b, i) => {
      b.style.height = `${Math.max(6, (this.series[i] / this.maxLoss) * 100)}%`
    })
    const forest = d ? d.forest2000_km2 : this.opts.meta.state.forest2000_km2
    this.caption.textContent = `${scope ? `${scope} district` : 'Jharkhand'} · tree cover in 2000: about ${roughKm2(forest)} km²`
    this.caption.title = `Satellite estimate (Hansen et al., Global Forest Watch, 30 m). Tree cover means ${this.opts.meta.canopy_pct}% or more canopy in 2000. Areas are rounded; they are estimates, not surveyed figures.`
    this.render(true)
  }

  destroy(): void {
    this.stop()
    this.root.remove()
  }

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

  /** Draw the state of the play head: the layer, the thumb, the bars and the figures. `force` redraws the text. */
  private render(force: boolean): void {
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
    const lost = cumulativeAt(this.series, t, this.range)
    const inYear = this.series[Math.min(Math.max(yr - this.range.start, 0), this.series.length - 1)] ?? 0
    this.total.textContent = lost < 0.5 ? 'No tree cover lost yet' : `About ${roughKm2(lost)} km² of tree cover lost since ${this.range.start} · ${yr} alone: ${inYear < 0.5 ? 'under 1' : `about ${roughKm2(inYear)}`} km²`
    if (this.pb.t >= this.range.end - 1e-6 && !this.pb.playing) this.syncButtons()
  }
}

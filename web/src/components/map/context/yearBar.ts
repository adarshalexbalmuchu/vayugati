import { glassify } from './dom'
import { LINK, SUB } from './timeBar'
import type { YearInfo } from './yearPics'
import type { YearTopic } from './yearTopics'

/**
 * The card of a "compare two years" view: what the two sides are, the two years to pick, what the colours mean, where to look, and the limits in plain words.
 * The dividing line itself is drawn by SatCompare; this card only explains, offers years and places to fly to, and folds away with an arrow.
 */
export interface YearBarPlace { label: string; note: string; go: () => void }

export interface YearBarOptions {
  topic: YearTopic
  /** The years to choose from (a year may carry a note, like that part of the state has no data that year). */
  years: YearInfo[]
  /** The two years changed (left is the earlier picture). */
  onYears: (left: string, right: string) => void
  places: YearBarPlace[]
  onClose: () => void
  /** The card was folded down or opened again by the visitor. */
  onFold?: (folded: boolean) => void
  /** The time-lapse started or stopped (the comparison line steps aside while it plays). */
  onPlaying?: (on: boolean) => void
  /** The brightened set was switched on or off (only topics with a `brighten` option). */
  onBrighten?: (on: boolean) => void
}

const el = (tag: string, cls: string, text?: string) => {
  const n = document.createElement(tag)
  n.className = cls
  if (text != null) n.textContent = text
  return n
}

export class YearBar {
  readonly root: HTMLDivElement
  private note: HTMLParagraphElement
  private yearNote: HTMLParagraphElement
  private body: HTMLDivElement
  private foldBtn: HTMLButtonElement
  private collapsed = false
  private onFold?: (folded: boolean) => void
  private timer = 0

  constructor(opts: YearBarOptions) {
    const t = opts.topic
    this.onFold = opts.onFold
    const root = el('div', 'absolute bottom-[calc(var(--src-bar-h,0px)+0.75rem)] max-md:bottom-[calc(var(--src-bar-h,0px)+4.5rem)] left-3 right-3 z-10 mx-auto flex max-w-[640px] flex-col gap-3 rounded-xl px-4 py-3 text-slate-800 md:left-1/2 md:right-auto md:w-[min(640px,calc(100%-30rem))] md:-translate-x-1/2 md:mx-0') as HTMLDivElement
    root.setAttribute('data-year-bar', t.key)
    root.setAttribute('role', 'group')
    root.setAttribute('aria-label', t.kicker)

    const head = el('div', 'flex items-start gap-2')
    const title = el('div', 'min-w-0 flex-1')
    title.append(el('p', `${SUB} mb-0.5`, t.kicker), el('h2', 'text-xl font-bold leading-tight text-slate-900', t.heading))
    const round = 'focus-ring flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-slate-300 bg-white/80 text-slate-700 hover:bg-white'
    const fold = el('button', round) as HTMLButtonElement
    fold.type = 'button'
    fold.addEventListener('click', () => { this.setCollapsed(!this.collapsed); this.onFold?.(this.collapsed) })
    this.foldBtn = fold
    const close = el('button', `${round} text-base leading-none`) as HTMLButtonElement
    close.type = 'button'
    close.textContent = '×'
    close.setAttribute('aria-label', 'Close the comparison')
    close.title = 'Close the comparison'
    close.addEventListener('click', opts.onClose)
    head.append(title, fold, close)
    root.appendChild(head)

    const body = el('div', 'flex flex-col gap-3') as HTMLDivElement
    this.body = body
    const chips = el('div', 'flex flex-wrap items-center gap-x-4 gap-y-1.5')
    chips.append(el('span', `${SUB} w-full`, 'Look at'))
    for (const p of opts.places) {
      const b = el('button', LINK, p.label) as HTMLButtonElement
      b.type = 'button'
      b.addEventListener('click', () => {
        this.note.textContent = p.note || t.explain
        p.go()
      })
      chips.appendChild(b)
    }
    // a phone: the years, the colours and one caution come first; places and method wait under "How to read this"
    const phone = typeof document !== 'undefined' && document.documentElement.dataset.vgLayout === 'phone'
    if (!phone) body.appendChild(chips)

    // the two years
    let left = opts.years[0].key
    let right = opts.years[opts.years.length - 1].key
    const infoOf = (k: string) => opts.years.find((y) => y.key === k)
    const showNotes = () => {
      this.yearNote.textContent = [infoOf(left)?.note, infoOf(right)?.note].filter(Boolean).join(' ')
      this.yearNote.style.display = this.yearNote.textContent ? '' : 'none'
    }
    let rightSel: HTMLSelectElement | null = null
    const row = el('div', 'flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-slate-200 pt-3 text-[12px]')
    row.append(el('span', `${SUB} w-full`, 'Compare two years'))
    const pick = (label: string, side: 'left' | 'right', value: string) => {
      const wrap = el('label', 'flex items-center gap-1.5 text-slate-600', label)
      const sel = el('select', 'focus-ring rounded-md border border-slate-300 bg-white px-2 py-1 text-[15px] font-bold tabular-nums text-slate-900') as HTMLSelectElement
      sel.setAttribute('aria-label', `${label} year`)
      if (side === 'right') rightSel = sel
      for (const y of opts.years) sel.add(new Option(y.label, y.key, false, y.key === value))
      sel.addEventListener('change', () => {
        if (side === 'left') left = sel.value
        else right = sel.value
        this.stopPlay()
        opts.onYears(left, right)
        showNotes()
        this.paintPlay()
      })
      wrap.appendChild(sel)
      return wrap
    }
    row.append(pick('Left', 'left', left), pick('Right', 'right', right))
    body.appendChild(row)

    // the time-lapse: the left year stays as the starting point and the right picture steps through the years after it, one by one
    const idx = (k: string) => opts.years.findIndex((y) => y.key === k)
    const playRow = el('div', 'flex items-center gap-3')
    const playBtn = el('button', 'focus-ring flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-900 text-white shadow transition-transform active:scale-95') as HTMLButtonElement
    playBtn.type = 'button'
    const strip = el('div', 'flex h-9 min-w-0 flex-1 items-end gap-[3px]')
    const segs = opts.years.map((y) => {
      const b = el('button', 'focus-ring min-w-0 flex-1 rounded-t-[2px] transition-[height,background-color]') as HTMLButtonElement
      b.type = 'button'
      b.setAttribute('aria-label', `Show ${y.label} on the right`)
      b.title = y.label
      b.addEventListener('click', () => { this.stopPlay(); setRight(y.key) })
      strip.appendChild(b)
      return b
    })
    const yearOut = el('span', 'w-[4.5rem] shrink-0 text-right text-[28px] font-bold tabular-nums leading-none tracking-tight text-slate-900') as HTMLSpanElement
    const paint = () => {
      const r = idx(right)
      segs.forEach((b, i) => { b.style.height = i === r ? '100%' : '55%'; b.style.background = i === r ? '#0f172a' : i < r && i > idx(left) ? '#64748b' : '#cbd5e1' })
      yearOut.textContent = infoOf(right)?.label ?? ''
      const playing = this.timer !== 0
      playBtn.setAttribute('aria-label', playing ? 'Pause the time-lapse' : 'Play the years one after another')
      playBtn.innerHTML = playing
        ? '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><rect x="2" y="1" width="3.6" height="12" rx="1" fill="currentColor"/><rect x="8.4" y="1" width="3.6" height="12" rx="1" fill="currentColor"/></svg>'
        : '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M3 1.5v11l9-5.5z" fill="currentColor"/></svg>'
    }
    const setRight = (k: string) => {
      right = k
      if (rightSel) rightSel.value = k
      opts.onYears(left, right)
      showNotes()
      paint()
    }
    this.paintPlay = paint
    this.stopPlay = () => {
      const was = this.timer !== 0
      if (this.timer) window.clearInterval(this.timer)
      this.timer = 0
      paint()
      if (was) opts.onPlaying?.(false)
    }
    playBtn.addEventListener('click', () => {
      if (this.timer) { this.stopPlay(); return }
      const last = opts.years.length - 1
      // from the year after the left one when the right is already at the end (or not after the left); else carry on from where it is
      let i = idx(right) >= last || idx(right) <= idx(left) ? idx(left) + 1 : idx(right) + 1
      if (i > last) i = last
      setRight(opts.years[i].key)
      if (i >= last) return
      this.timer = window.setInterval(() => {
        const n = idx(right) + 1
        setRight(opts.years[Math.min(n, last)].key)
        if (n >= last) this.stopPlay()
      }, 1600)
      paint()
      opts.onPlaying?.(true)
    })
    playRow.append(playBtn, strip, yearOut)
    if (t.timelapse) body.appendChild(playRow)

    if (t.brighten) {
      const bright = el('label', 'flex cursor-pointer items-start gap-2 border-t border-slate-200 pt-3 text-[12px] leading-snug')
      const box = document.createElement('input')
      box.type = 'checkbox'
      box.className = 'mt-0.5 h-4 w-4 shrink-0 accent-accent-500'
      box.addEventListener('change', () => opts.onBrighten?.(box.checked))
      const words = el('span', 'flex flex-col gap-0.5')
      words.append(el('span', 'text-[13px] font-semibold text-slate-900', t.brighten.label), el('span', 'text-slate-600', t.brighten.note))
      bright.append(box, words)
      body.appendChild(bright)
    }
    const key = el('div', 'flex flex-col gap-1.5 border-t border-slate-200 pt-3 text-[12px] leading-tight')
    key.appendChild(el('p', SUB, 'What the colours mean'))
    for (const [color, label] of t.key_) {
      const item = el('p', 'flex items-center gap-1.5 text-slate-700')
      const sw = el('span', 'h-2.5 w-2.5 shrink-0 rounded-sm border border-white/70')
      sw.style.background = color
      item.append(sw, el('span', '', label))
      key.appendChild(item)
    }
    body.appendChild(key)

    this.yearNote = el('p', 'text-[12px] leading-snug text-slate-700') as HTMLParagraphElement
    body.appendChild(this.yearNote)
    showNotes()
    opts.onYears(left, right)
    paint()

    this.note = el('p', 'border-t border-slate-200 pt-3 text-[12px] leading-snug text-slate-600') as HTMLParagraphElement
    this.note.textContent = t.explain
    const limits = el('p', 'text-[10px] leading-snug text-slate-500', t.limits)
    limits.append(` ${t.source}`)
    if (phone) {
      body.append(el('p', 'text-[12px] font-medium leading-snug text-slate-800', t.caution), el('p', 'text-[11px] text-slate-500', `Source: ${t.from}`))
      const more = el('details', 'text-slate-700')
      more.setAttribute('data-year-more', '1')
      more.append(el('summary', 'focus-ring cursor-pointer select-none py-3 text-sm font-semibold text-accent-700', 'How to read this'), chips, this.note, limits)
      chips.classList.add('mb-2')
      body.appendChild(more)
    } else body.append(this.note, limits)
    root.appendChild(body)
    glassify(root, { tint: 0.84 })
    this.root = root
    this.setCollapsed(false)
  }

  /** Fold the card down to its title and buttons, or open it again. */
  private setCollapsed(on: boolean): void {
    this.collapsed = on
    this.body.style.display = on ? 'none' : ''
    this.root.style.width = on ? 'min(360px, calc(100% - 1.5rem))' : ''
    this.foldBtn.setAttribute('aria-expanded', String(!on))
    this.foldBtn.setAttribute('aria-label', on ? 'Open the panel' : 'Fold the panel away')
    this.foldBtn.title = on ? 'Open the panel' : 'Fold the panel away'
    this.foldBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="${on ? 'M3 9l4-4 4 4' : 'M3 5l4 4 4-4'}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`
  }

  /** Set by the constructor: pause the time-lapse, and redraw its strip. */
  private stopPlay: () => void = () => {}
  private paintPlay: () => void = () => {}

  destroy(): void {
    this.stopPlay()
    this.root.remove()
  }
}

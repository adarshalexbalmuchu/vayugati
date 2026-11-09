import { glassify } from './dom'

/**
 * The card of the surface water comparison: what the two sides are, what the colours mean, where to look, and the limits in plain words.
 * The dividing line itself is drawn by SatCompare; this card only explains and offers places to fly to.
 */
export interface WaterPlace { label: string; note: string; go: () => void }

export interface WaterBarOptions {
  places: WaterPlace[]
  onClose: () => void
}

const el = (tag: string, cls: string, text?: string) => {
  const n = document.createElement(tag)
  n.className = cls
  if (text != null) n.textContent = text
  return n
}

const EXPLAIN = 'Drag the line: on the left permanent water at the start of the satellite record (1984 at the earliest, earlier in some places than others), on the right in 2021. Reservoirs and mine pit lakes that appeared show in turquoise on the right.'
const LIMITS = 'Only permanent water is shown. Seasonal ponds and flooded fields are left out: the early record has far fewer satellite looks in India, so they would seem to appear just because they are better observed. Dam names carry the year each was completed (National Register of Large Dams).'

const KEY: { side: string; items: [string, string][] }[] = [
  { side: 'Left, at the start', items: [['#1D4E9E', 'still permanent water now'], ['#E8770E', 'no longer water'], ['#F2C200', 'now only seasonal']] },
  { side: 'Right, in 2021', items: [['#1D4E9E', 'permanent at both ends'], ['#00B8D4', 'new permanent water'], ['#5BD6A5', 'was seasonal, now permanent']] },
]

export class WaterBar {
  readonly root: HTMLDivElement
  private note: HTMLParagraphElement

  constructor(opts: WaterBarOptions) {
    const root = el('div', 'absolute bottom-[calc(var(--src-bar-h,0px)+0.75rem)] max-md:bottom-[calc(var(--src-bar-h,0px)+4.5rem)] left-3 right-3 z-10 mx-auto flex max-w-[640px] flex-col gap-1.5 rounded-xl px-3 py-2 text-slate-800 md:left-1/2 md:right-auto md:w-[min(640px,calc(100%-30rem))] md:-translate-x-1/2 md:mx-0') as HTMLDivElement
    root.setAttribute('data-water-bar', '1')
    root.setAttribute('role', 'group')
    root.setAttribute('aria-label', 'Surface water: before and after')

    const head = el('div', 'flex items-start gap-2')
    const title = el('div', 'min-w-0 flex-1')
    title.append(el('p', 'text-[10px] font-medium uppercase tracking-wider text-slate-400', 'Surface water: before and after'), el('p', 'text-sm font-semibold leading-snug text-slate-900', 'Permanent water, start of the record and 2021'))
    const close = el('button', 'focus-ring flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-slate-300 bg-white/80 text-base leading-none text-slate-700 hover:bg-white') as HTMLButtonElement
    close.type = 'button'
    close.textContent = '×'
    close.setAttribute('aria-label', 'Close the water comparison')
    close.title = 'Close the water comparison'
    close.addEventListener('click', opts.onClose)
    head.append(title, close)
    root.appendChild(head)

    const chips = el('div', 'flex flex-wrap items-center gap-1.5 text-[11px]')
    chips.append(el('span', 'text-slate-500', 'Look at'))
    for (const p of opts.places) {
      const b = el('button', 'focus-ring rounded-full border border-slate-300 bg-white/70 px-2 py-0.5 font-medium text-slate-700 hover:bg-white', p.label) as HTMLButtonElement
      b.type = 'button'
      b.addEventListener('click', () => {
        this.note.textContent = p.note || EXPLAIN
        p.go()
      })
      chips.appendChild(b)
    }
    root.appendChild(chips)

    const key = el('div', 'grid grid-cols-2 gap-x-3 text-[11px] leading-tight')
    for (const g of KEY) {
      const col = el('div', 'space-y-0.5')
      col.appendChild(el('p', 'font-semibold text-slate-600', g.side))
      for (const [color, label] of g.items) {
        const row = el('p', 'flex items-center gap-1.5 text-slate-700')
        const sw = el('span', 'h-2.5 w-2.5 shrink-0 rounded-sm border border-white/70')
        sw.style.background = color
        row.append(sw, el('span', '', label))
        col.appendChild(row)
      }
      key.appendChild(col)
    }
    root.appendChild(key)

    this.note = el('p', 'border-t border-slate-200/80 pt-1 text-[11px] leading-snug text-slate-600') as HTMLParagraphElement
    this.note.textContent = EXPLAIN
    root.appendChild(this.note)
    const limits = el('p', 'text-[10px] leading-snug text-slate-400', LIMITS)
    limits.append(' Source: JRC Global Surface Water v1.4 (Pekel et al. 2016), 30 m, shown at about 90 m.')
    root.appendChild(limits)
    glassify(root, { tint: 0.84 })
    this.root = root
  }

  destroy(): void {
    this.root.remove()
  }
}

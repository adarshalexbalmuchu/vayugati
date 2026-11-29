/**
 * The phone layout's one panel: it pulls up from the bottom over the map, and holds whatever has been opened (the cards of
 * context/sideColumn.ts). Three heights: peek (the top of what is open), half, full. It is dragged by its handle only, so the map's own
 * panning is never in question; tapping the handle does the same without a drag.
 *
 * The panel lies over the map and never resizes it (redrawing the map at every step would stutter on a cheap phone). Its height is written
 * to --vg-sheet-h on the page, so that map framing and the floating buttons can keep clear of it.
 */
export type SheetSize = 'peek' | 'half' | 'full'

const PEEK = 104

export function sheetHeight(size: SheetSize, room: number): number {
  if (size === 'peek') return Math.min(PEEK, room)
  if (size === 'half') return Math.round(room * 0.52)
  return Math.max(PEEK, room - 8)
}

/** The size nearest to a height let go of by hand. */
export function nearestSize(height: number, room: number): SheetSize {
  const sizes: SheetSize[] = ['peek', 'half', 'full']
  return sizes.reduce((best, s) => (Math.abs(sheetHeight(s, room) - height) < Math.abs(sheetHeight(best, room) - height) ? s : best), 'half')
}

/** The next size when the handle is tapped. */
export function nextSize(size: SheetSize): SheetSize {
  return size === 'peek' ? 'half' : size === 'half' ? 'full' : 'peek'
}

/** How much of the map the panel covers now, in pixels (0 where there is no panel). */
export function sheetCover(): number {
  if (typeof document === 'undefined') return 0
  return parseFloat(document.documentElement.style.getPropertyValue('--vg-sheet-h')) || 0
}

export class PhoneSheet {
  /** where the cards go */
  readonly body: HTMLDivElement
  private root: HTMLDivElement
  private handle: HTMLButtonElement
  private size: SheetSize = 'half'
  private open = false
  private ro: ResizeObserver
  onChange: (() => void) | null = null

  /** `host` is the box the map is in: the panel is laid over its lower part. */
  constructor(private host: HTMLElement) {
    this.root = document.createElement('div')
    this.root.setAttribute('data-phone-sheet', '1')
    this.root.className = 'absolute inset-x-0 bottom-0 z-[46] flex flex-col overflow-clip rounded-t-2xl border-t border-slate-300 bg-white shadow-[0_-6px_20px_rgba(15,23,42,0.18)]'
    this.handle = document.createElement('button')
    this.handle.type = 'button'
    this.handle.setAttribute('data-sheet-handle', '1')
    this.handle.className = 'focus-ring flex h-7 w-full shrink-0 touch-none items-center justify-center'
    const bar = document.createElement('span')
    bar.className = 'h-1 w-10 rounded-full bg-slate-300'
    this.handle.appendChild(bar)
    this.body = document.createElement('div')
    this.body.className = 'min-h-0 flex-1'
    this.root.append(this.handle, this.body)
    host.appendChild(this.root)
    this.drag()
    this.ro = new ResizeObserver(() => this.apply())
    this.ro.observe(host)
    this.apply()
  }

  get isOpen(): boolean {
    return this.open
  }

  get current(): SheetSize {
    return this.size
  }

  /** Show or put away the panel (it is put away when nothing is open). */
  setOpen(open: boolean): void {
    if (open === this.open) return
    this.open = open
    this.apply()
  }

  setSize(size: SheetSize): void {
    this.size = size
    this.apply()
  }

  destroy(): void {
    this.ro.disconnect()
    this.root.remove()
    document.documentElement.style.removeProperty('--vg-sheet-h')
    delete document.documentElement.dataset.vgSheet
  }

  private apply(): void {
    const height = this.open ? sheetHeight(this.size, this.host.clientHeight) : 0
    this.root.style.display = this.open ? '' : 'none'
    this.root.style.height = `${height}px`
    this.root.dataset.size = this.size
    this.handle.setAttribute('aria-label', this.size === 'full' ? 'Make the panel smaller' : 'Make the panel taller')
    const was = document.documentElement.style.getPropertyValue('--vg-sheet-h')
    const now = `${height}px`
    document.documentElement.style.setProperty('--vg-sheet-h', now)
    document.documentElement.dataset.vgSheet = this.open ? this.size : 'closed' // at full height the floating buttons are put away
    if (was !== now) this.onChange?.()
  }

  private drag(): void {
    let from: { y: number; height: number; id: number; moved: boolean } | null = null
    this.handle.addEventListener('pointerdown', (e) => {
      from = { y: e.clientY, height: this.root.offsetHeight, id: e.pointerId, moved: false }
      try { this.handle.setPointerCapture(e.pointerId) } catch { /* the pointer is gone */ }
    })
    this.handle.addEventListener('pointermove', (e) => {
      if (!from || e.pointerId !== from.id) return
      if (!from.moved && Math.abs(e.clientY - from.y) < 6) return
      from.moved = true
      const room = this.host.clientHeight
      this.root.style.height = `${Math.min(room - 8, Math.max(PEEK / 2, from.height + from.y - e.clientY))}px`
    })
    const end = (e: PointerEvent) => {
      if (!from || e.pointerId !== from.id) return
      const dragged = from.moved
      from = null
      if (dragged) this.setSize(nearestSize(this.root.offsetHeight, this.host.clientHeight))
    }
    this.handle.addEventListener('pointerup', (e) => {
      const tapped = from != null && !from.moved
      end(e)
      if (tapped) this.setSize(nextSize(this.size))
    })
    this.handle.addEventListener('pointercancel', end)
    // the keyboard "clicks" a button without pointer events
    this.handle.addEventListener('click', (e) => { if (e.detail === 0) this.setSize(nextSize(this.size)) })
  }
}

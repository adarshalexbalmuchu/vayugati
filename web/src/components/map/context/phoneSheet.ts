/**
 * The phone layout's one panel: it pulls up from the bottom over the map, and holds whatever has been opened (the cards of
 * context/sideColumn.ts). Three heights: peek (the top of what is open), half, full. It is dragged by its handle only, so the map's own
 * panning is never in question; tapping the handle does the same without a drag.
 *
 * The panel lies over the map and never resizes it (redrawing the map at every step would stutter on a cheap phone). How much it covers is
 * written to --vg-sheet-h (and --vg-sheet-w) on the page, so that map framing and the floating buttons can keep clear of it.
 *
 * With the phone held sideways there is no height to spare: the panel then stands at the right side, as tall as the map, with no handle.
 */
export type SheetSize = 'peek' | 'half' | 'full'

const PEEK = 104
/** the pull handle above the cards */
const HANDLE = 28

/** The half-height panel takes only what a short page needs (with its handle): the map keeps the rest. */
export function fittedHeight(size: SheetSize, room: number, content: number | null): number {
  const height = sheetHeight(size, room)
  if (size !== 'half' || content == null) return height
  return Math.min(height, Math.max(PEEK, content + HANDLE))
}

export function sheetHeight(size: SheetSize, room: number): number {
  if (size === 'peek') return Math.min(PEEK, room)
  if (size === 'half') return Math.round(room * 0.58) // enough for a district's name, tabs and the first chart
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

/** A phone held sideways: little height, more width. */
export function standsAtSide(width: number, height: number): boolean {
  return height < 500 && width > height * 1.25
}

export function sideWidth(width: number): number {
  return Math.min(380, Math.round(width * 0.52))
}

let handleTappedAt = 0
/** A tap on the panel's handle has just moved the panel; the click that follows it must not land on the map under it (it would
 *  start a water trace or pick a place the visitor never pointed at). */
export const justTappedHandle = () => Date.now() - handleTappedAt < 700

const covered = (name: '--vg-sheet-h' | '--vg-sheet-w') => (typeof document === 'undefined' ? 0 : parseFloat(document.documentElement.style.getPropertyValue(name)) || 0)

/** How much of the map the panel covers now, from the bottom and from the right, in pixels (0 where there is no panel). */
export const sheetCover = () => covered('--vg-sheet-h')
export const sheetCoverSide = () => covered('--vg-sheet-w')

/** Padding that keeps what is framed on the map clear of the panel; null where there is no phone layout. */
export function framePadding(mapHeight: number): { top: number; bottom: number; left: number; right: number } | null {
  if (typeof document === 'undefined' || document.documentElement.dataset.vgLayout !== 'phone') return null
  const beside = sheetCoverSide()
  return { top: beside ? 20 : 56, bottom: Math.max(14, Math.min(sheetCover() + 14, mapHeight - 140)), left: 14, right: beside + 14 }
}

export class PhoneSheet {
  /** where the cards go */
  readonly body: HTMLDivElement
  private root: HTMLDivElement
  private handle: HTMLButtonElement
  private size: SheetSize = 'half'
  private open = false
  /** how tall the cards showing are, so a short page gets a short panel */
  private content: number | null = null
  private ro: ResizeObserver
  onChange: (() => void) | null = null
  /** The visitor set the panel's height themselves (the handle: a drag, a tap or the keyboard). */
  onUserSize: (() => void) | null = null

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

  /** Say how tall the cards showing are (null: not known, or the assistant). */
  setContent(height: number | null): void {
    if (height === this.content || (height != null && this.content != null && Math.abs(height - this.content) < 6)) return
    this.content = height
    this.apply()
  }

  setSize(size: SheetSize): void {
    // what was measured at another height may not hold at this one (the lowest height hides all but a page's head): measure afresh
    if (size !== this.size) this.content = null
    this.size = size
    this.apply()
  }

  destroy(): void {
    this.ro.disconnect()
    this.root.remove()
    document.documentElement.style.removeProperty('--vg-sheet-h')
    document.documentElement.style.removeProperty('--vg-sheet-w')
    delete document.documentElement.dataset.vgSheet
  }

  private apply(): void {
    const side = standsAtSide(this.host.clientWidth, this.host.clientHeight)
    const height = !this.open || side ? 0 : fittedHeight(this.size, this.host.clientHeight, this.content)
    const width = this.open && side ? sideWidth(this.host.clientWidth) : 0
    this.root.className = `absolute z-[46] flex flex-col overflow-clip border-slate-300 bg-white ${side
      ? 'inset-y-0 right-0 border-l shadow-[-6px_0_20px_rgba(15,23,42,0.18)]'
      : 'inset-x-0 bottom-0 rounded-t-2xl border-t shadow-[0_-6px_20px_rgba(15,23,42,0.18)]'}`
    this.root.style.display = this.open ? '' : 'none'
    this.root.style.height = side ? '' : `${height}px`
    this.root.style.width = side ? `${width}px` : ''
    this.handle.style.display = side ? 'none' : ''
    this.root.dataset.size = side ? 'side' : this.size
    this.handle.setAttribute('aria-label', this.size === 'full' ? 'Make the panel smaller' : 'Make the panel taller')
    const page = document.documentElement
    const was = `${page.style.getPropertyValue('--vg-sheet-h')} ${page.style.getPropertyValue('--vg-sheet-w')}`
    page.style.setProperty('--vg-sheet-h', `${height}px`)
    page.style.setProperty('--vg-sheet-w', `${width}px`)
    page.dataset.vgSheet = this.open ? (side ? 'side' : this.size) : 'closed' // at full height the floating buttons are put away
    if (was !== `${height}px ${width}px`) this.onChange?.()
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
      if (dragged) {
        this.setSize(nearestSize(this.root.offsetHeight, this.host.clientHeight))
        this.onUserSize?.()
      }
    }
    this.handle.addEventListener('pointerup', (e) => {
      const tapped = from != null && !from.moved
      if (from) handleTappedAt = Date.now()
      end(e)
      if (tapped) {
        this.setSize(nextSize(this.size))
        this.onUserSize?.()
      }
    })
    this.handle.addEventListener('pointercancel', end)
    // the keyboard "clicks" a button without pointer events
    this.handle.addEventListener('click', (e) => { if (e.detail === 0) { this.setSize(nextSize(this.size)); this.onUserSize?.() } })
  }
}

/**
 * The column to the right of the map (wide screens). Everything that prints text over the map (the time and compare cards, the order and opacity panel,
 * the water-flow answer, the district profile, the "near this site" card, the assistant's answers, and what a click on the map used to show in a popup)
 * is put here as a card, so the map stays clean. The chat has its own tab. The column is closed (width 0) while it has nothing to show.
 *
 * A card is a node that decides for itself whether it is shown (it sets `style.display = 'none'`, or it is removed); the column watches for that and
 * opens or closes. Cards are marked `data-docked="1"` so one rule in index.css takes away their floating position, shadow and width.
 */
const el = (tag: string, cls: string, text?: string) => {
  const n = document.createElement(tag)
  n.className = cls
  if (text != null) n.textContent = text
  return n
}

/** Order of the cards, top to bottom. */
const ORDER = ['view', 'flow', 'slab-options', 'slab-water', 'slab-wind', 'story', 'info', 'sources', 'compare', 'near', 'slab', 'siting', 'district', 'answers', 'order', 'area', 'layers']
/** In the new layout these are controls of what is on the map: they stay above whatever page is showing. */
const CONTROLS = new Set(['view', 'flow', 'slab-options', 'slab-water', 'slab-wind'])
export const COLUMN_WIDTH = 'min(340px, 32vw)'

export class SideColumn {
  readonly chatPane: HTMLElement
  private details: HTMLElement
  private tabsBar: HTMLElement
  private tabBtns: Record<'details' | 'ask', HTMLButtonElement>
  private wrappers = new Map<string, HTMLElement>()
  private chatOpen = false
  private tab: 'details' | 'ask' = 'details'
  private hadDetails = false
  private hidden = false
  private queued = false
  private width = COLUMN_WIDTH
  /** New layout: one page at a time (the newest), so nothing opens out of sight below a long one. */
  private single = false
  private seq = 0
  private shownAt = new Map<string, number>()
  private front_: string | null = null
  /** Closed with its own tab (the new layout); unlike `hidden` it leaves the rest of the screen as it is. */
  private shut = false
  private mo: MutationObserver
  private onEnd: () => void

  /** `sheet`: the phone layout's panel holds the column, which then has no width or tabs of its own and says when it has something. */
  constructor(private aside: HTMLElement, private onLayout: () => void, private sheet = false) {
    const inner = el('div', 'flex h-full min-h-0 flex-col')
    inner.setAttribute('data-side-column', '1')
    this.tabsBar = el('div', 'flex shrink-0 gap-1 border-b border-slate-200 bg-slate-50 p-1.5')
    const mk = (k: 'details' | 'ask', label: string) => {
      const b = document.createElement('button')
      b.textContent = label
      b.type = 'button'
      b.addEventListener('click', () => { this.tab = k; this.sync() })
      this.tabsBar.appendChild(b)
      return b
    }
    this.tabBtns = { details: mk('details', 'Details'), ask: mk('ask', 'Ask the map') }
    this.details = el('div', 'min-h-0 flex-1 space-y-2.5 overflow-y-auto bg-slate-50 p-2.5 text-xs text-slate-700')
    this.details.setAttribute('data-side-details', '1')
    this.chatPane = el('div', 'min-h-0 flex-1')
    inner.append(this.tabsBar, this.details, this.chatPane)
    aside.appendChild(inner)
    this.mo = new MutationObserver(() => this.queue())
    this.mo.observe(this.details, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] })
    this.onEnd = () => this.onLayout()
    aside.addEventListener('transitionend', this.onEnd)
    this.sync()
  }

  /** Show a node as a card in the column (again, if it was already there). */
  put(id: string, node: HTMLElement): void {
    let w = this.wrappers.get(id)
    if (!w) {
      w = el('div', '')
      w.setAttribute('data-side-section', id)
      w.style.order = String(Math.max(ORDER.indexOf(id), 0))
      this.wrappers.set(id, w)
      this.details.appendChild(w)
    }
    node.setAttribute('data-docked', '1')
    if (node.parentElement !== w) w.replaceChildren(node)
    this.sync()
  }

  /** Take a card away (the node is left for the caller to put somewhere else or discard). */
  drop(id: string, node?: HTMLElement): void {
    node?.removeAttribute('data-docked')
    const w = this.wrappers.get(id)
    if (w) {
      w.remove()
      this.wrappers.delete(id)
    }
    this.sync()
  }

  /** Close every panel at once (the map is then clean): the column is shut but keeps its cards, and opens again when this is turned off. */
  setHidden(on: boolean): void {
    this.hidden = on
    this.sync()
  }

  /** Told when the column gains or loses something to show (its tab is only there when it has). */
  onContent: ((has: boolean) => void) | null = null

  setShut(on: boolean): void {
    this.shut = on
    this.sync()
  }

  setWidth(width: string): void {
    this.width = width
    this.sync()
  }

  setSingle(): void {
    this.single = true
    this.details.classList.remove('space-y-2.5')
    this.details.classList.add('flex', 'flex-col', 'gap-2.5', '[&>*]:shrink-0')
    this.sync()
  }

  /** The page showing (new layouts show one at a time). */
  get frontId(): string | null {
    return this.front_
  }

  get chatShowing(): boolean {
    return this.chatOpen
  }

  /** How tall the showing cards are when nothing squeezes them (null while the assistant covers them, or with nothing showing). */
  contentHeight(): number | null {
    if (this.chatOpen) return null
    const shown = [...this.wrappers.values()].filter((w) => w.style.display !== 'none' && w.offsetHeight > 0)
    if (!shown.length) return null
    const style = getComputedStyle(this.details)
    const gap = parseFloat(style.rowGap) || 0
    return Math.ceil(shown.reduce((sum, w) => sum + w.offsetHeight, 0) + gap * (shown.length - 1) + (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0))
  }

  /** Bring a page to the front again (it has new content). */
  front(id: string): void {
    this.shownAt.set(id, ++this.seq)
    this.sync()
  }

  setChatOpen(open: boolean): void {
    if (open && !this.chatOpen) this.tab = 'ask'
    this.chatOpen = open
    this.sync()
  }

  /** Whether any card is showing. */
  get hasCards(): boolean {
    return this.hadDetails
  }

  /** Open the Details tab (a new card arrived). */
  showDetails(): void {
    this.tab = 'details'
    this.sync()
  }

  destroy(): void {
    this.mo.disconnect()
    this.aside.removeEventListener('transitionend', this.onEnd)
    if (!this.sheet) this.aside.style.width = '0px'
    this.aside.replaceChildren()
  }

  private queue(): void {
    if (this.queued) return
    this.queued = true
    queueMicrotask(() => {
      this.queued = false
      this.sync()
    })
  }

  private sync(): void {
    let any = false
    for (const [id, w] of [...this.wrappers]) {
      const child = w.firstElementChild as HTMLElement | null
      if (!child || child.parentElement !== w || !child.isConnected) {
        w.remove()
        this.wrappers.delete(id)
        continue
      }
      const show = child.style.display !== 'none'
      if (!show) this.shownAt.delete(id)
      else if (!this.shownAt.has(id)) this.shownAt.set(id, ++this.seq)
      if (show) any = true
    }
    for (const id of this.shownAt.keys()) if (!this.wrappers.has(id)) this.shownAt.delete(id)
    const pages = [...this.shownAt].filter(([id]) => !CONTROLS.has(id)).sort((a, b) => b[1] - a[1])
    const front = this.single ? (pages[0]?.[0] ?? null) : null
    for (const [id, w] of this.wrappers) {
      const show = this.shownAt.has(id) && (!this.single || CONTROLS.has(id) || id === front)
      const want = show ? '' : 'none'
      if (w.style.display !== want) w.style.display = want
    }
    if (front !== this.front_) {
      this.front_ = front
      this.details.scrollTop = 0
    }
    if (any && !this.hadDetails) this.tab = 'details'
    if (this.sheet && this.chatOpen) this.tab = 'ask' // the panel has no tabs: the assistant covers the pages until it is closed
    this.hadDetails = any
    const both = any && this.chatOpen
    const showDetails = any && (this.tab === 'details' || !this.chatOpen)
    const showChat = this.chatOpen && (this.tab === 'ask' || !any)
    this.details.style.display = showDetails ? '' : 'none'
    this.chatPane.style.display = showChat ? '' : 'none'
    this.tabsBar.style.display = both && !this.sheet ? '' : 'none'
    for (const k of ['details', 'ask'] as const) {
      const b = this.tabBtns[k]
      const on = (k === 'details') === showDetails
      b.className = `min-w-0 flex-1 truncate rounded-lg px-2 py-1.5 text-xs font-semibold transition ${on ? 'bg-accent-500 text-white shadow-sm' : 'text-slate-600 hover:bg-white'}`
      b.setAttribute('aria-pressed', String(on))
    }
    if (!this.sheet) {
      const width = !this.hidden && !this.shut && (any || this.chatOpen) ? this.width : '0px'
      if (this.aside.style.width !== width) this.aside.style.width = width
    }
    this.onContent?.(any || this.chatOpen)
  }
}

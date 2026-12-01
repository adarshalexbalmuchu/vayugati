/** The header's "Export" button: a short list of what can be taken away. Plain DOM, like the Sources list beside it. */
export interface ExportItem {
  id: 'picture' | 'report' | 'csv'
  label: string
  note: string
  run: () => void
}

export function exportMenu(button: HTMLButtonElement, items: () => ExportItem[]): () => void {
  let box: HTMLElement | null = null
  const close = () => {
    box?.remove()
    box = null
    button.setAttribute('aria-expanded', 'false')
    document.removeEventListener('pointerdown', outside, true)
    window.removeEventListener('keydown', keys, true)
  }
  const outside = (e: Event) => { if (box && !box.contains(e.target as Node) && e.target !== button) close() }
  const entries = () => [...(box?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])]
  // the keys of a menu button: arrows, Home and End move among the entries, Escape and Tab close it
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.stopImmediatePropagation(); close(); button.focus(); return }
    if (e.key === 'Tab') { close(); button.focus(); return } // the focus then moves on from the button
    const list = entries()
    const at = list.indexOf(document.activeElement as HTMLButtonElement)
    const to = e.key === 'ArrowDown' ? at + 1 : e.key === 'ArrowUp' ? (at < 0 ? -1 : at - 1) : e.key === 'Home' ? 0 : e.key === 'End' ? -1 : null
    if (to == null || !list.length) return
    e.preventDefault()
    e.stopImmediatePropagation()
    list[(to + list.length) % list.length].focus()
  }
  const open = () => {
    box = document.createElement('div')
    box.className = 'fixed z-[60] w-72 rounded-lg border border-slate-200 bg-white p-1.5 shadow-card-lg'
    box.setAttribute('role', 'menu')
    box.setAttribute('data-export-menu', '1')
    const at = button.getBoundingClientRect()
    box.style.top = `${at.bottom + 8}px`
    box.style.left = `${Math.max(8, Math.min(at.left, window.innerWidth - 296))}px`
    for (const item of items()) {
      const b = document.createElement('button')
      b.type = 'button'
      b.setAttribute('role', 'menuitem')
      b.setAttribute('data-export', item.id)
      b.className = 'focus-ring block w-full rounded-md px-2.5 py-2 text-left hover:bg-slate-100'
      const name = document.createElement('span')
      name.className = 'block text-[13px] font-semibold text-slate-900'
      name.textContent = item.label
      const note = document.createElement('span')
      note.className = 'block text-[11px] leading-snug text-slate-500'
      note.textContent = item.note
      b.append(name, note)
      b.addEventListener('click', () => { close(); item.run() })
      box.appendChild(b)
    }
    document.body.appendChild(box)
    button.setAttribute('aria-expanded', 'true')
    document.addEventListener('pointerdown', outside, true)
    window.addEventListener('keydown', keys, true)
    entries()[0]?.focus()
  }
  button.setAttribute('aria-haspopup', 'menu')
  button.setAttribute('aria-expanded', 'false')
  button.addEventListener('click', () => (box ? close() : open()))
  button.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown' && !box) { e.preventDefault(); open() } })
  return close
}

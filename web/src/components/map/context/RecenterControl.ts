import type * as maplibregl from 'maplibre-gl'

/** A button in the map's bottom-right corner that puts the map back where a choice of place would have put it: the open district, or the whole
 *  state, framed in the space the panels leave free (north up, flat if the map was not tilted on purpose). It is only there once the map has been dragged or zoomed away. */
export class RecenterControl implements maplibregl.IControl {
  private box: HTMLDivElement | null = null
  private dial: Element | null = null
  constructor(private readonly go: () => void) {}

  onAdd(): HTMLElement {
    const box = document.createElement('div')
    box.className = 'maplibregl-ctrl maplibregl-ctrl-group'
    box.setAttribute('data-recenter', '')
    // a small compass: N, E, S and W round a needle. The dial turns with the map so N always points to true north.
    box.style.cssText = 'width:56px;height:56px;border-radius:28px'
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'focus-ring'
    b.style.cssText = 'width:56px;height:56px;border-radius:28px;display:flex;align-items:center;justify-content:center'
    b.title = 'Back to the full view (the needle points north)'
    b.setAttribute('aria-label', 'Back to the full view of the map: the open district, or the whole state. The compass shows which way is north.')
    const t = (x: number, y: number, ch: string, fill: string) => `<text x="${x}" y="${y}" text-anchor="middle" font-size="9" font-weight="700" fill="${fill}" font-family="Inter,system-ui,sans-serif">${ch}</text>`
    b.innerHTML =
      '<svg width="52" height="52" viewBox="0 0 44 44" aria-hidden="true"><g data-dial>' +
      '<circle cx="22" cy="22" r="20" fill="#fff" stroke="#cbd5e1" stroke-width="1.5"/>' +
      t(22, 10, 'N', '#B91C1C') + t(35.5, 25, 'E', '#475569') + t(22, 39.5, 'S', '#475569') + t(8.5, 25, 'W', '#475569') +
      '<path d="M22 13.5 26 22 22 20.4 18 22Z" fill="#B91C1C"/>' +
      '<path d="M22 30.5 18 22 22 23.6 26 22Z" fill="#fff" stroke="#334155" stroke-width="1.3" stroke-linejoin="round"/></g></svg>'
    b.addEventListener('click', this.go)
    this.dial = b.querySelector('[data-dial]')
    box.appendChild(b)
    this.box = box
    return box
  }

  /** Turn the dial so N keeps pointing north. It stays flat (leaning it with the tilt made it too thin to read). */
  setView(bearing: number): void {
    this.dial?.setAttribute('transform', `rotate(${-bearing} 22 22)`)
  }

  /** On when the visitor has dragged or zoomed the map away from the framed view; off when the view is framed again. */
  setShown(on: boolean): void {
    if (this.box) this.box.style.display = on ? '' : 'none'
  }

  onRemove(): void {
    this.box?.remove()
    this.box = null
  }
}

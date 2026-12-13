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
    box.style.cssText = 'width:40px;height:40px;border-radius:20px;background:rgba(255,255,255,.92);border:1px solid rgba(66,43,27,.25);box-shadow:0 1px 3px rgba(66,43,27,.14);backdrop-filter:blur(4px);overflow:hidden'
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'focus-ring'
    b.style.cssText = 'width:38px;height:38px;border-radius:19px;background:transparent;display:flex;align-items:center;justify-content:center'
    b.title = 'Back to the full view (the needle points north)'
    b.setAttribute('aria-label', 'Back to the full view of the map: the open district, or the whole state. The compass shows which way is north.')
    // the platform's own ink (the logo's dark brown): a thin ring, a red north needle and N like any compass, the south half left open
    const ink = '#422B1B'
    const red = '#C62828'
    const t = (x: number, y: number, ch: string, op: number, fill = ink) => `<text x="${x}" y="${y}" text-anchor="middle" font-size="8.5" font-weight="700" fill="${fill}" fill-opacity="${op}" font-family="Inter,system-ui,sans-serif">${ch}</text>`
    b.innerHTML =
      '<svg width="36" height="36" viewBox="0 0 44 44" aria-hidden="true"><g data-dial>' +
      t(22, 9.5, 'N', 1, red) + t(36, 25, 'E', 0.5) + t(22, 40.5, 'S', 0.5) + t(8, 25, 'W', 0.5) +
      `<path d="M22 13 25.6 22 22 20.2 18.4 22Z" fill="${red}"/>` +
      `<path d="M22 31 18.4 22 22 23.8 25.6 22Z" fill="none" stroke="${ink}" stroke-opacity=".55" stroke-width="1.2" stroke-linejoin="round"/></g></svg>`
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

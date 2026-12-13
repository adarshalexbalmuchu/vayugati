import type * as maplibregl from 'maplibre-gl'

/** A button in the map's bottom-right corner that puts the map back where a choice of place would have put it: the open district, or the whole
 *  state, framed in the space the panels leave free (north up, flat if the map was not tilted on purpose). It is only there once the map has been dragged or zoomed away. */
export class RecenterControl implements maplibregl.IControl {
  private box: HTMLDivElement | null = null
  constructor(private readonly go: () => void) {}

  onAdd(): HTMLElement {
    const box = document.createElement('div')
    box.className = 'maplibregl-ctrl maplibregl-ctrl-group'
    box.setAttribute('data-recenter', '')
    // small and plain, like the compass needle it is named after: a pointed needle, half filled, turned a quarter of the way round
    box.style.cssText = 'width:24px;height:24px;border-radius:12px'
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'focus-ring'
    b.style.cssText = 'width:24px;height:24px;border-radius:12px;display:flex;align-items:center;justify-content:center'
    b.title = 'Back to the full view'
    b.setAttribute('aria-label', 'Back to the full view of the map: the open district, or the whole state')
    b.innerHTML =
      '<svg width="14" height="14" viewBox="0 0 20 20" aria-hidden="true" style="transform:rotate(45deg)">' +
      '<path d="M10 1.5 14 10 10 8.4 6 10Z" fill="#334155"/>' +
      '<path d="M10 18.5 6 10 10 11.6 14 10Z" fill="none" stroke="#334155" stroke-width="1.5" stroke-linejoin="round"/></svg>'
    b.addEventListener('click', this.go)
    box.appendChild(b)
    box.style.display = 'none' // shown only once the map has been moved away (setShown)
    this.box = box
    return box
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

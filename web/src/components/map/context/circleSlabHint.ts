/** The note shown on the map while a circle centre is being picked (development preview, see lib/circleSlabBus.ts). */
const ID = 'vg-circle-hint'

export function setCircleHint(host: HTMLElement, on: boolean): void {
  host.querySelector(`#${ID}`)?.remove()
  if (!on) return
  const h = document.createElement('div')
  h.id = ID
  h.setAttribute('role', 'status')
  h.textContent = 'Press where the centre should be, drag out to the size you want, let go to open the 3D slab · a plain click gives options · Esc to cancel'
  h.style.cssText =
    'position:absolute;left:50%;top:12px;transform:translateX(-50%);z-index:5;background:#1d4ed8;color:#fff;font:600 12px system-ui,sans-serif;padding:6px 12px;border-radius:999px;box-shadow:0 4px 14px rgba(0,0,0,.25);pointer-events:none;white-space:nowrap;max-width:calc(100% - 24px);overflow:hidden;text-overflow:ellipsis'
  host.appendChild(h)
}

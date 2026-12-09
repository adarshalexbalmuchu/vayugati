/** The note shown on the map while a circle centre is being picked (development preview, see lib/circleSlabBus.ts). */
const ID = 'vg-circle-hint'

/** `polygon` gives the polygon tool its two buttons on the note: take the last corner away, and close the shape. */
export function setCircleHint(host: HTMLElement, on: boolean, shape: 'circle' | 'box' | 'free' = 'circle', onCancel?: () => void, polygon?: { undo: () => void; finish: () => void }): void {
  host.querySelector(`#${ID}`)?.remove()
  if (!on) return
  const phone = document.documentElement.dataset.vgLayout === 'phone'
  const h = document.createElement('div')
  h.id = ID
  h.setAttribute('role', 'status')
  const text = document.createElement('span')
  const end = phone ? '' : ' · Esc to cancel'
  text.textContent = {
    circle: `Press where the centre should be, drag out to the size you want, let go to open it in 3D${end}`,
    box: `Press at one corner, drag to the opposite one, let go to open it in 3D${end}`,
    free: phone ? 'Tap each corner of the area, then Finish to open it in 3D' : `Click each corner · click the first one again to close it and open it in 3D · Backspace takes a corner away${end}`,
  }[shape]
  /** the polygon's two buttons: they must be pressable even where the note itself lets clicks through to the map */
  const polyButtons = (): HTMLButtonElement[] => {
    if (shape !== 'free' || !polygon) return []
    const mk = (name: string, run: () => void, strong: boolean) => {
      const b = document.createElement('button')
      b.type = 'button'
      b.textContent = name
      b.style.cssText = `pointer-events:auto;flex:none;${phone ? 'min-height:44px;padding:0 14px;font:600 14px' : 'margin-left:8px;padding:2px 10px;font:600 12px'} system-ui,sans-serif;border:1px solid #fff;border-radius:${phone ? 8 : 999}px;${strong ? 'background:#fff;color:#1d4ed8' : 'background:transparent;color:#fff'}`
      b.addEventListener('click', run)
      return b
    }
    return [mk('Undo', polygon.undo, false), mk('Finish', polygon.finish, true)]
  }
  if (phone) {
    // a phone: under the top bar and the 2D/3D switch, wrapping, with a button to stop (there is no Esc key)
    h.style.cssText = 'position:absolute;left:8px;right:8px;top:56px;z-index:46;display:flex;align-items:center;gap:10px;background:#1d4ed8;color:#fff;font:600 13px/1.3 system-ui,sans-serif;padding:8px 10px 8px 12px;border-radius:10px;box-shadow:0 4px 14px rgba(0,0,0,.25)'
    h.appendChild(text)
    text.style.flex = '1'
    for (const b of polyButtons()) h.appendChild(b)
    const cancel = document.createElement('button')
    cancel.type = 'button'
    cancel.textContent = 'Cancel'
    cancel.style.cssText = 'flex:none;min-height:44px;padding:0 14px;border:1px solid #fff;border-radius:8px;background:transparent;color:#fff;font:600 14px system-ui,sans-serif'
    cancel.addEventListener('click', () => onCancel?.())
    h.appendChild(cancel)
  } else {
    h.appendChild(text)
    for (const b of polyButtons()) h.appendChild(b)
    h.style.cssText =
      'position:absolute;left:50%;top:12px;transform:translateX(-50%);z-index:5;background:#1d4ed8;color:#fff;font:600 12px system-ui,sans-serif;padding:6px 12px;border-radius:999px;box-shadow:0 4px 14px rgba(0,0,0,.25);pointer-events:none;white-space:nowrap;max-width:calc(100% - 24px);overflow:hidden;text-overflow:ellipsis'
    // the polygon's note carries buttons and a longer line: it wraps rather than cutting them off
    if (shape === 'free') { h.style.whiteSpace = 'normal'; h.style.textAlign = 'center'; h.style.overflow = 'visible'; h.style.borderRadius = '18px' }
  }
  host.appendChild(h)
}

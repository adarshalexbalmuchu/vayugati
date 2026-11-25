/**
 * Circle slab (development preview): the header button and the map are in different parts of the page, so they talk through two window events.
 * The header button asks to start or stop picking a circle centre; the map answers with whether picking is now on (the button follows).
 */
const TOGGLE = 'vg:circle-slab-toggle'
const STATE = 'vg:circle-slab-state'
const READY = 'vg:circle-slab-ready'
let ready = false

export function toggleCircleSlab(): void {
  window.dispatchEvent(new CustomEvent(TOGGLE))
}

export function announceCircleSlab(on: boolean): void {
  window.dispatchEvent(new CustomEvent<boolean>(STATE, { detail: on }))
}

/** Map side: call `cb` whenever the header button is pressed. Returns the way to stop listening. */
export function onCircleSlabToggle(cb: () => void): () => void {
  window.addEventListener(TOGGLE, cb)
  return () => window.removeEventListener(TOGGLE, cb)
}

/** Header side: call `cb(on)` whenever the map starts or stops picking. Returns the way to stop listening. */
export function onCircleSlabState(cb: (on: boolean) => void): () => void {
  const h = (e: Event) => cb((e as CustomEvent<boolean>).detail === true)
  window.addEventListener(STATE, h)
  return () => window.removeEventListener(STATE, h)
}

/** Map side: say whether a map that can pick a circle centre is on the page (the header button only shows then). */
export function announceCircleSlabReady(on: boolean): void {
  ready = on
  window.dispatchEvent(new CustomEvent<boolean>(READY, { detail: on }))
}

export function circleSlabReady(): boolean {
  return ready
}

/** Header side: call `cb(ready)` whenever a map that can pick a circle appears or goes away. */
export function onCircleSlabReady(cb: (on: boolean) => void): () => void {
  const h = (e: Event) => cb((e as CustomEvent<boolean>).detail === true)
  window.addEventListener(READY, h)
  return () => window.removeEventListener(READY, h)
}

const OPEN = 'vg:open-slab'

/** Ask the page to show the 3D slab at `href` (an /air-scene address) in this same tab. Plain links on the map use it so the slab opens without a new window. */
export function openSlab(href: string): void {
  window.dispatchEvent(new CustomEvent<string>(OPEN, { detail: href }))
}

export function onOpenSlab(cb: (href: string) => void): () => void {
  const h = (e: Event) => cb((e as CustomEvent<string>).detail)
  window.addEventListener(OPEN, h)
  return () => window.removeEventListener(OPEN, h)
}

/** Make a link open the slab in this tab; a modified click (new tab, new window) is left to the browser. */
export function linkToSlab(a: HTMLAnchorElement): void {
  a.addEventListener('click', (e) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    openSlab(a.getAttribute('href') ?? '/air-scene')
  })
}

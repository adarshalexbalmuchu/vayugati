/**
 * The three-part desktop layout (area and layers on the left, tools in the header, figures on the right) of the Jharkhand map: the usual one
 * on a wide screen. ?layout=old brings back the floating cards (?layout=new returns), remembered for the browser tab. Screens narrower than
 * NEW_LAYOUT_MIN_WIDTH, phones among them, keep the floating cards.
 */
const KEY = 'vg-layout'
export const NEW_LAYOUT_MIN_WIDTH = 1180

export type LayoutMode = 'desktop' | 'phone' | 'floating'

/** A phone held either way: narrow, or a touch screen whose short side is a phone's. Tablets are not. */
export function isPhoneScreen(): boolean {
  if (typeof window === 'undefined') return false
  const short = Math.min(window.innerWidth, window.innerHeight)
  const touch = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches
  return window.innerWidth < 768 || (touch && short < 600)
}

/** The layout for this screen, chosen once when the map page opens. The phone layout is on trial: ?layout=phone shows it. */
export function layoutMode(): LayoutMode {
  if (typeof window === 'undefined') return 'floating'
  let asked = new URLSearchParams(window.location.search).get('layout')
  try {
    if (asked === 'new' || asked === 'old' || asked === 'phone') sessionStorage.setItem(KEY, asked)
    asked = asked ?? sessionStorage.getItem(KEY)
  } catch { /* storage blocked: the address alone decides */ }
  if (isPhoneScreen()) return asked === 'phone' ? 'phone' : 'floating'
  return window.innerWidth >= NEW_LAYOUT_MIN_WIDTH && asked !== 'old' ? 'desktop' : 'floating'
}

export function newLayout(): boolean {
  return layoutMode() === 'desktop'
}

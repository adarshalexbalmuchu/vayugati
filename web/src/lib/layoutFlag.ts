/**
 * Which layout the Jharkhand map takes: three parts on a wide screen (area and layers left, tools in the header, figures right), one
 * pull-up panel on a phone, and the floating cards on screens in between. ?layout=old brings back the floating cards (?layout=new, or
 * ?layout=phone, returns), remembered for the browser tab.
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

/** The layout for this screen, chosen once when the map page opens. */
export function layoutMode(): LayoutMode {
  if (typeof window === 'undefined') return 'floating'
  let asked = new URLSearchParams(window.location.search).get('layout')
  try {
    if (asked === 'new' || asked === 'old' || asked === 'phone') sessionStorage.setItem(KEY, asked)
    asked = asked ?? sessionStorage.getItem(KEY)
  } catch { /* storage blocked: the address alone decides */ }
  if (isPhoneScreen()) return asked === 'old' ? 'floating' : 'phone'
  return window.innerWidth >= NEW_LAYOUT_MIN_WIDTH && asked !== 'old' ? 'desktop' : 'floating'
}

export function newLayout(): boolean {
  return layoutMode() === 'desktop'
}

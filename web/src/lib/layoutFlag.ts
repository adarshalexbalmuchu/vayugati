/**
 * The three-part desktop layout (area and layers on the left, tools in the header, figures on the right) of the Jharkhand map: the usual one
 * on a wide screen. ?layout=old brings back the floating cards (?layout=new returns), remembered for the browser tab. Screens narrower than
 * NEW_LAYOUT_MIN_WIDTH, phones among them, keep the floating cards.
 */
const KEY = 'vg-layout'
export const NEW_LAYOUT_MIN_WIDTH = 1180

export function newLayout(): boolean {
  if (typeof window === 'undefined' || window.innerWidth < NEW_LAYOUT_MIN_WIDTH) return false
  const asked = new URLSearchParams(window.location.search).get('layout')
  try {
    if (asked === 'new' || asked === 'old') sessionStorage.setItem(KEY, asked)
    return (asked ?? sessionStorage.getItem(KEY)) !== 'old'
  } catch {
    return asked !== 'old'
  }
}

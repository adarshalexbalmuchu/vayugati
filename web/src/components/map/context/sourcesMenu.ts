/**
 * New desktop layout: the header's "Sources" button. One list, always there: what is on the map now, then where every figure comes
 * from. (The short source name under each section of a panel stays.) Plain DOM, like the other header buttons.
 */
import { loadGeography } from '../../../lib/geography'
import type { ProfilesDoc } from './profiles'

export interface SourcesContext {
  /** the credits of what is on screen, as the strip at the bottom has them */
  onScreen: () => string[]
  profiles: () => ProfilesDoc | null
  /** the open district, for its own notes */
  district: () => string | null
  /** where the area's data files are */
  base: string
}

const el = (tag: string, cls: string, text?: string) => {
  const n = document.createElement(tag)
  n.className = cls
  if (text != null) n.textContent = text
  return n
}

const FIGURES: [string, string][] = [
  ['area_km2', 'Area'], ['population_2011', 'Population'], ['forest', 'Forest'], ['elevation', 'Elevation'], ['landcover', 'Land cover'],
  ['coal_plants', 'Coal power plants'], ['monitors', 'Air monitors'], ['groundwater', 'Ground water'], ['outline', 'Outlines'],
]

export function sourcesMenu(button: HTMLButtonElement, ctx: SourcesContext): () => void {
  let box: HTMLElement | null = null
  const close = () => {
    box?.remove()
    box = null
    button.setAttribute('aria-expanded', 'false')
    document.removeEventListener('pointerdown', outside, true)
    window.removeEventListener('keydown', escape, true)
  }
  const outside = (e: Event) => { if (box && !box.contains(e.target as Node) && e.target !== button) close() }
  // taken before anything else on the page hears it: Escape closes this list only
  const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); close() } }

  const heading = (text: string) => el('h2', 'mb-1.5 mt-3 text-[11px] font-bold uppercase tracking-widest text-slate-500 first:mt-0', text)
  const item = (label: string, text: string) => {
    const li = el('li', '')
    li.append(el('span', 'font-semibold text-slate-800', `${label}: `), document.createTextNode(text))
    return li
  }

  const open = () => {
    box = el('div', 'fixed right-3 top-14 z-[60] max-h-[calc(100dvh-5rem)] w-[26rem] overflow-y-auto rounded-lg border border-slate-200 bg-white p-4 text-[12px] leading-snug text-slate-600 shadow-card-lg')
    // from a button on the left, the list opens beside it, level with the button's foot
    const r = button.getBoundingClientRect()
    if (r.left < window.innerWidth / 2) {
      box.className = box.className.replace('right-3 top-14', '')
      box.style.left = `${Math.round(r.right + 8)}px`
      box.style.bottom = `${Math.max(8, Math.round(window.innerHeight - r.bottom))}px`
      box.style.maxHeight = `${Math.round(r.bottom - 64)}px`
    }
    box.setAttribute('role', 'dialog')
    box.setAttribute('aria-label', 'Sources')
    box.setAttribute('data-sources-menu', '1')
    box.setAttribute('data-no-translate', '1')
    box.appendChild(heading('On screen now'))
    const now = el('ul', 'space-y-1')
    for (const line of ctx.onScreen()) now.appendChild(el('li', '', line))
    box.appendChild(now)

    box.appendChild(heading('Figures'))
    const list = el('ul', 'space-y-2')
    const doc = ctx.profiles()
    for (const [key, label] of FIGURES) if (doc?.sources[key]) list.appendChild(item(label, doc.sources[key]))
    box.appendChild(list)
    const name = ctx.district()
    const note = name ? doc?.districts[name]?.area_note : null
    if (note) box.appendChild(el('p', 'mt-2', `${name}, area: ${note}`))
    box.appendChild(el('p', 'mt-2', 'NA: no verified government figure found.'))

    const water = el('div', '')
    box.appendChild(water)
    const mine = box
    void loadGeography(ctx.base).then((g) => {
      if (box !== mine) return
      water.appendChild(heading('Rivers, dams and water'))
      const ul = el('ul', 'space-y-2')
      ul.append(
        item('Rivers and basins', g.sources.rivers),
        item('Large dams', `${g.sources.dams}. Values as registered; the owner is sometimes a short office code.`),
        item('Canals', g.sources.canals),
        item('Protected areas', g.sources.protected),
        item('Ground water by block', `${g.sources.ground_water}. Bands: Ground Water Resource Estimation Committee (2015), used by CGWB, which also checks them against water-level trends.`),
        item('Descriptions', `${g.sources.quotes}. Spelling is as on the page.`),
      )
      water.appendChild(ul)
    }).catch(() => {})
    document.body.appendChild(box)
    button.setAttribute('aria-expanded', 'true')
    document.addEventListener('pointerdown', outside, true)
    window.addEventListener('keydown', escape, true)
  }

  button.setAttribute('aria-haspopup', 'dialog')
  button.setAttribute('aria-expanded', 'false')
  button.addEventListener('click', () => (box ? close() : open()))
  return close
}

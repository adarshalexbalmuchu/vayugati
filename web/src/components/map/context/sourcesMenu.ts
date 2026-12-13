/**
 * New desktop layout: the "Sources" button at the foot of the left panel. It opens a page in the right-hand column (the same place the
 * district and compare pages open): what is on the map now, then where every figure comes from, one figure to a block with its name
 * on top and the source below. Long source notes are cut to three lines with "Read more". (The short source name under each section
 * of a panel stays.) Plain DOM, like the other cards.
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

/** Where the page goes: the caller docks it in the right-hand column and takes it away again. */
export interface SourcesHost {
  show: (card: HTMLElement) => void
  hide: (card: HTMLElement) => void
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

/** Notes longer than this are cut to three lines until "Read more" is pressed. */
const LONG = 170

/** One figure: its name above, its source below. */
function entry(label: string, text: string): HTMLElement {
  const li = el('li', 'py-2.5 first:pt-0 last:pb-0')
  li.appendChild(el('p', 'text-[12px] font-semibold text-slate-900', label))
  const p = el('p', 'mt-0.5 text-[12px] leading-[1.55] text-slate-600', text)
  p.setAttribute('data-no-translate', '1')
  li.appendChild(p)
  if (text.length > LONG) {
    p.classList.add('line-clamp-3')
    const more = el('button', 'focus-ring mt-0.5 rounded text-[11px] font-semibold text-accent-700 hover:underline', 'Read more')
    more.setAttribute('type', 'button')
    more.addEventListener('click', () => {
      const cut = p.classList.toggle('line-clamp-3')
      more.textContent = cut ? 'Read more' : 'Show less'
    })
    li.appendChild(more)
  }
  return li
}

/** What is on the map now: the credits, one to a line. */
function creditLine(text: string): HTMLElement {
  const li = el('li', 'py-1.5 text-[12px] leading-snug text-slate-700 first:pt-0 last:pb-0', text)
  li.setAttribute('data-no-translate', '1')
  return li
}

export function sourcesMenu(button: HTMLButtonElement, ctx: SourcesContext, host: SourcesHost): () => void {
  let card: HTMLElement | null = null
  const close = () => {
    if (card) host.hide(card)
    card = null
    button.setAttribute('aria-expanded', 'false')
    window.removeEventListener('keydown', escape, true)
  }
  // Escape closes this page only
  const escape = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return
    const t = e.target as HTMLElement | null
    if (t && /^(input|textarea|select)$/i.test(t.tagName)) return
    e.stopImmediatePropagation()
    close()
  }

  const section = (title: string, list: HTMLElement, note?: string) => {
    const s = el('section', 'border-t border-slate-200 px-3.5 py-3')
    s.appendChild(el('h3', 'mb-2 text-[10px] font-bold uppercase tracking-widest text-slate-500', title))
    s.appendChild(list)
    if (note) s.appendChild(el('p', 'mt-2.5 text-[11px] leading-snug text-slate-500', note))
    return s
  }

  const open = () => {
    const c = el('div', 'overflow-hidden rounded-lg border border-slate-200 bg-white text-xs text-slate-700')
    c.setAttribute('role', 'region')
    c.setAttribute('aria-label', 'Sources')
    c.setAttribute('data-sources-card', '1')

    const head = el('div', 'flex items-start justify-between gap-2 px-3.5 pb-3 pt-3')
    const titles = el('div', 'min-w-0')
    titles.append(el('p', 'text-[10px] font-semibold uppercase tracking-widest text-slate-500', 'Where it comes from'), el('h2', 'mt-0.5 text-base font-bold leading-tight text-slate-900', 'Sources'))
    const x = el('button', 'focus-ring -mr-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-lg leading-none text-slate-500 hover:bg-slate-100', '×')
    x.setAttribute('type', 'button')
    x.setAttribute('aria-label', 'Close')
    x.addEventListener('click', close)
    head.append(titles, x)
    c.appendChild(head)

    const now = el('ul', 'divide-y divide-slate-100')
    for (const line of ctx.onScreen()) now.appendChild(creditLine(line))
    c.appendChild(section('On this map now', now))

    const figures = el('ul', 'divide-y divide-slate-100')
    const doc = ctx.profiles()
    const name = ctx.district()
    const note = name ? doc?.districts[name]?.area_note : null
    if (note) figures.appendChild(entry(`Area of ${name}`, note))
    for (const [key, label] of FIGURES) if (doc?.sources[key]) figures.appendChild(entry(label, doc.sources[key]))
    c.appendChild(section('Figures', figures, 'NA: no verified government figure found.'))

    const water = el('div', '')
    c.appendChild(water)
    void loadGeography(ctx.base).then((g) => {
      if (card !== c) return
      const ul = el('ul', 'divide-y divide-slate-100')
      ul.append(
        entry('Rivers and basins', g.sources.rivers),
        entry('Large dams', `${g.sources.dams}. Values as registered; the owner is sometimes a short office code.`),
        entry('Canals', g.sources.canals),
        entry('Protected areas', g.sources.protected),
        entry('Ground water by block', `${g.sources.ground_water}. Bands: Ground Water Resource Estimation Committee (2015), used by CGWB, which also checks them against water-level trends.`),
        entry('Descriptions', `${g.sources.quotes}. Spelling is as on the page.`),
      )
      water.appendChild(section('Rivers, dams and water', ul))
    }).catch(() => {})

    card = c
    host.show(c)
    button.setAttribute('aria-expanded', 'true')
    window.addEventListener('keydown', escape, true)
  }

  button.setAttribute('aria-expanded', 'false')
  button.addEventListener('click', () => (card ? close() : open()))
  return close
}

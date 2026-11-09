import circle from '@turf/circle'
import type { FeatureCollection } from 'geojson'
import * as maplibregl from '../../../lib/maplibre'
import { RADII_KM, type NearData, type NearResult } from '../../../lib/nearSite'
import { alive } from './geo'
import { MASK_DISTRICT } from './ids'
import { FILES } from './pack'

/** A clicked site: where it is, what it is called, and the layer it came from (so it is left out of its own "other sites" list). */
export interface NearSite { name: string | null; layerKey: string; layerLabel: string; lng: number; lat: number }

const SITE_LAYERS: { key: string; file: keyof typeof FILES; label: string }[] = [
  { key: 'coalmines', file: 'coalmines', label: 'Coal mines (Global Energy Monitor)' },
  { key: 'ironmines', file: 'ironmines', label: 'Iron ore mines (Global Energy Monitor)' },
  { key: 'mining', file: 'mining', label: 'Mine and quarry outlines' },
  { key: 'steelplants', file: 'steelplants', label: 'Steel plants (Global Energy Monitor)' },
  { key: 'cementplants', file: 'cementplants', label: 'Cement plants (Global Energy Monitor)' },
  { key: 'coalplants', file: 'coalplants', label: 'Coal power plants (Global Energy Monitor)' },
  { key: 'renewables', file: 'renewables', label: 'Solar and hydro plants (Global Energy Monitor)' },
  { key: 'brickyards', file: 'brickyards', label: 'Brick yards (OpenStreetMap)' },
]

async function getFc(base: string, file: keyof typeof FILES): Promise<FeatureCollection> {
  try {
    const res = await fetch(`${base}/${FILES[file]}`)
    return res.ok ? ((await res.json()) as FeatureCollection) : { type: 'FeatureCollection', features: [] }
  } catch {
    return { type: 'FeatureCollection', features: [] }
  }
}

const dataCache = new Map<string, Promise<NearData>>()
/** Every layer the analysis reads, fetched once (the browser already holds most of them for the map). */
export function loadNearData(base: string): Promise<NearData> {
  let p = dataCache.get(base)
  if (!p) {
    p = (async () => {
      const [places, majorrivers, rivers, lakes, dams, protectedAreas, blocks, ...sites] = await Promise.all([
        getFc(base, 'places'), getFc(base, 'majorrivers'), getFc(base, 'rivers'), getFc(base, 'water'), getFc(base, 'dams'), getFc(base, 'protected'), getFc(base, 'blocks'),
        ...SITE_LAYERS.map((s) => getFc(base, s.file)),
      ])
      return {
        places, rivers: [majorrivers, rivers], lakes, dams, protectedAreas, blocks,
        // every site list is a list of what is mapped, never a total (volunteer maps; places GEM only roughly is left out)
        sites: SITE_LAYERS.map((s, i) => ({ key: s.key, label: s.label, partial: true, fc: sites[i] })),
      }
    })()
    dataCache.set(base, p)
  }
  return p
}

// ---- the circle on the map ----------------------------------------------------------------------------------------------------

const SRC = 'ctx-near'
const FILL = 'ctx-near-fill'
const LINE = 'ctx-near-line'
const DOT = 'ctx-near-dot'

export function drawNearCircle(map: maplibregl.Map, site: NearSite, radiusKm: number): void {
  if (!alive(map)) return
  const ring = circle([site.lng, site.lat], radiusKm, { steps: 96, units: 'kilometers' })
  const fc: FeatureCollection = { type: 'FeatureCollection', features: [ring, { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [site.lng, site.lat] } }] }
  const src = map.getSource(SRC) as maplibregl.GeoJSONSource | undefined
  if (src) {
    src.setData(fc)
    return
  }
  map.addSource(SRC, { type: 'geojson', data: fc })
  const before = map.getLayer(MASK_DISTRICT) ? MASK_DISTRICT : undefined
  map.addLayer({ id: FILL, type: 'fill', source: SRC, filter: ['==', '$type', 'Polygon'], paint: { 'fill-color': '#1D4ED8', 'fill-opacity': 0.07 } }, before)
  map.addLayer({ id: LINE, type: 'line', source: SRC, filter: ['==', '$type', 'Polygon'], paint: { 'line-color': '#1D4ED8', 'line-width': 1.6, 'line-dasharray': [3, 2] } }, before)
  map.addLayer({ id: DOT, type: 'circle', source: SRC, filter: ['==', '$type', 'Point'], paint: { 'circle-radius': 5, 'circle-color': '#FFFFFF', 'circle-stroke-color': '#1D4ED8', 'circle-stroke-width': 2.2 } }, before)
}

export function clearNearCircle(map: maplibregl.Map | null): void {
  if (!alive(map)) return
  for (const id of [DOT, LINE, FILL]) if (map.getLayer(id)) map.removeLayer(id)
  if (map.getSource(SRC)) map.removeSource(SRC)
}

// ---- the card ---------------------------------------------------------------------------------------------------------------------

export interface NearView {
  site: NearSite
  radiusKm: number
  result: NearResult | null
  /** The open district, when only its inside is used. */
  scopeName: string | null
  onRadius: (km: number) => void
  onClose: () => void
}

const el = (tag: string, cls: string, text?: string) => {
  const n = document.createElement(tag)
  n.className = cls
  if (text != null) n.textContent = text
  return n
}
const people = (n: number) => n.toLocaleString('en-IN')
/** A distance in plain words. They are straight-line and approximate, so they always say "about". */
export const distance = (km: number): string => (km === 0 ? 'right at the site' : km < 0.3 ? 'next to the site' : `about ${km.toLocaleString('en-IN', { maximumFractionDigits: 1 })} km`)
const placeLine = (p: { name: string; kind: string; km: number; pop: number | null }) =>
  `${p.name}${p.kind === 'village' ? '' : ` (${p.kind})`}: ${p.pop != null ? `${people(p.pop)} people in 2011, ` : ''}${distance(p.km)}`

/** Fill `box` with the card for a site: what the platform's layers hold within the radius, in plain words, with the source of each part
 *  and what is approximate. Only published figures are shown (each Census count is that place's own): nothing is added up or turned
 *  into a percentage. */
export function renderNearCard(box: HTMLElement, v: NearView): void {
  box.replaceChildren()
  box.classList.add('relative')
  const close = el('button', 'focus-ring absolute right-1.5 top-1.5 rounded px-1.5 text-base leading-none text-slate-500 hover:bg-slate-100', '\u00D7')
  ;(close as HTMLButtonElement).type = 'button'
  close.setAttribute('aria-label', 'Close')
  close.addEventListener('click', v.onClose)
  box.append(close)
  box.append(el('p', 'pr-6 text-[10px] font-medium uppercase tracking-wider text-slate-400', 'Around this site'))
  box.append(el('p', 'pr-6 text-sm font-semibold leading-snug text-slate-900', v.site.name ?? v.site.layerLabel))
  box.append(el('p', 'text-[11px] leading-snug text-slate-500', `${v.site.layerLabel}. Distances are measured from ${v.site.layerKey === 'mining' ? 'the middle of its outline' : 'its marker on the map'}.`))
  const chips = el('div', 'mt-1.5 flex items-center gap-1')
  chips.append(el('span', 'mr-1 text-[11px] text-slate-500', 'Look within'))
  for (const r of RADII_KM) {
    const b = el('button', `focus-ring rounded-full border px-2 py-0.5 text-[11px] font-medium ${r === v.radiusKm ? 'border-slate-800 bg-slate-800 text-white' : 'border-slate-300 text-slate-700 hover:bg-slate-50'}`, `${r} km`)
    ;(b as HTMLButtonElement).type = 'button'
    b.setAttribute('aria-pressed', String(r === v.radiusKm))
    b.addEventListener('click', () => v.onRadius(r))
    chips.append(b)
  }
  box.append(chips)
  if (v.scopeName) box.append(el('p', 'mt-1 text-[11px] text-slate-500', `Showing only what is inside ${v.scopeName} district, the one that is open.`))
  const r = v.result
  if (!r) {
    box.append(el('p', 'mt-2 text-slate-500', 'Reading the map\u2026'))
    return
  }
  const sec = (title: string) => {
    box.append(el('p', 'mt-2.5 text-[10px] font-semibold uppercase tracking-widest text-slate-500', title))
    return (note?: string) => note && box.append(el('p', 'mt-0.5 text-[10px] leading-snug text-slate-400', note))
  }
  const line = (text: string, cls = 'mt-0.5 leading-snug text-slate-800') => box.append(el('p', cls, text))
  const list = (items: string[], max = 6) => {
    const l = el('ul', 'mt-0.5 space-y-0.5')
    for (const t of items.slice(0, max)) l.append(el('li', 'leading-snug text-slate-800', t))
    if (items.length > max) l.append(el('li', 'text-slate-500', 'and more further out'))
    box.append(l)
  }

  const people$ = sec('Towns and villages')
  const near = [...r.people.towns, ...r.people.villages]
  if (!near.length) line(`No town or village centre within ${v.radiusKm} km.`)
  else {
    if (r.people.towns.length) list(r.people.towns.map(placeLine), 4)
    if (r.people.villages.length) {
      box.append(el('p', 'mt-1 text-[11px] font-medium text-slate-600', 'Villages'))
      list(r.people.villages.map(placeLine), 6)
    }
  }
  if (r.people.nearest && !near.length) line(`The nearest one is ${r.people.nearest.name} (${r.people.nearest.kind}), ${distance(r.people.nearest.km)}.`, 'mt-0.5 text-slate-500')
  people$('Source: Census of India 2011. Each figure is that whole town or village, counted in 2011 and higher now. A place is listed when its centre point is inside the circle.')

  const water$ = sec('Water')
  if (!r.rivers.length && !r.lakes.length && !r.dams.length) line(`No named river, lake or large dam within ${v.radiusKm} km.`)
  if (r.rivers.length) line(`Rivers and streams: ${r.rivers.slice(0, 6).map((x) => `${x.name} (${distance(x.km)})`).join(', ')}${r.rivers.length > 6 ? ', and more' : ''}.`)
  if (r.lakes.length) line(`Lakes and reservoirs: ${r.lakes.slice(0, 4).map((x) => `${x.name} (${distance(x.km)})`).join(', ')}.`)
  if (r.dams.length) line(`Large dams: ${r.dams.slice(0, 4).map((x) => `${x.name}${x.river ? ` on the ${x.river}` : ''} (${distance(x.km)})`).join(', ')}.`)
  water$('Sources: India-WRIS (major rivers), OpenStreetMap (named streams and lakes, drawn by volunteers, not complete), National Register of Large Dams.')

  const nature$ = sec('Protected nature')
  if (r.protectedAreas.length) list(r.protectedAreas.map((p) => `${p.name}${p.category ? `, ${p.category.toLowerCase()}` : ''}: ${p.km === 0 ? 'the site is inside it' : distance(p.km)}`), 4)
  else line(`No national park or wildlife sanctuary within ${v.radiusKm} km.`)
  nature$('Source: India-WRIS. The outlines are approximate.')

  const withItems = r.sites.filter((s) => s.items.length)
  const sites$ = sec('Other mines, plants and yards on the map')
  if (!withItems.length) line(`None mapped within ${v.radiusKm} km.`)
  for (const s of withItems) {
    box.append(el('p', 'mt-1 text-[11px] font-medium text-slate-600', s.label))
    list(s.items.map((i) => `${i.name ?? 'Unnamed outline'}: ${distance(i.km)}`), 5)
  }
  sites$('Only what is mapped is listed. These maps are not complete, so a place with nothing listed may still have one.')

  if (r.block) {
    const gw$ = sec('Ground water in this block')
    line(`${r.block.name} block${r.block.district ? `, ${r.block.district} district` : ''}.${r.block.gwClass ? ` Status in 2025: ${r.block.gwClass}${r.block.gwStagePct != null ? `; about ${Math.round(r.block.gwStagePct)}% of the yearly recharge is used` : ''}.` : ''}`)
    gw$('Source: Central Ground Water Board, 2025 assessment, via India-WRIS. It describes the whole block, not this spot.')
  }

  box.append(el('p', 'mt-2.5 border-t border-slate-200 pt-1.5 text-[10px] leading-snug text-slate-400',
    'Distances are straight-line and approximate. This is a look at what is mapped around the site, not a health or pollution assessment.'))
}

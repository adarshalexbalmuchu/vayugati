import circle from '@turf/circle'
import type { FeatureCollection } from 'geojson'
import * as maplibregl from '../../../lib/maplibre'
import { RADII_KM, type NearData, type NearResult, type ShapeResult } from '../../../lib/nearSite'
import { groundWords, type Ground } from '../../../lib/terrainAt'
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
      const [places, townAreas, majorrivers, rivers, lakes, dams, protectedAreas, blocks, ...sites] = await Promise.all([
        getFc(base, 'places'), getFc(base, 'townareas'), getFc(base, 'majorrivers'), getFc(base, 'rivers'), getFc(base, 'water'), getFc(base, 'dams'), getFc(base, 'protected'), getFc(base, 'blocks'),
        ...SITE_LAYERS.map((s) => getFc(base, s.file)),
      ])
      return {
        places, townAreas, rivers: [majorrivers, rivers], lakes, dams, protectedAreas, blocks,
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
  /** The card is for the circle shown in 3D: its radius is the circle's own, set in the 3D view. */
  circle?: boolean
  /** What the ground is like at the point (or the middle of the circle): height, steepness and facing. Absent while it is read or if it cannot be. */
  ground?: Ground | null
  /** Trace the surface water from this point (what it passes downstream, what drains in). Absent for the circle. */
  onWater?: () => void
}

const el = (tag: string, cls: string, text?: string) => {
  const n = document.createElement(tag)
  n.className = cls
  if (text != null) n.textContent = text
  return n
}
const people = (n: number) => n.toLocaleString('en-IN')
const kmText = (km: number) => km.toLocaleString('en-IN', { maximumFractionDigits: 1 })
/** A distance in plain words. They are straight-line and approximate, so they always say "about". */
export const distance = (km: number): string => (km === 0 ? 'right at the site' : km < 0.3 ? 'next to the site' : `about ${kmText(km)} km`)
const kmShort = (km: number) => (km === 0 ? 'at the site' : km < 0.3 ? 'next to it' : `${kmText(km)} km`)
const placeNote = (p: { kind: string; pop: number | null }) =>
  `${p.kind === 'village' ? 'Village' : p.kind === 'city' ? 'City' : 'Town'}${p.pop == null ? '' : p.pop === 0 ? ', no one counted in 2011' : `, ${people(p.pop)} people in 2011`}`

/** Fill `box` with the card for a site: what the platform's layers hold within the radius, in plain words, with the source of each part
 *  and what is approximate. Only published figures are shown (each Census count is that place's own): nothing is added up or turned
 *  into a percentage. Built to be read quickly: a few "at a glance" tiles first, then one folding section per kind of thing, each row a
 *  name on the left and its distance on the right. */
export function renderNearCard(box: HTMLElement, v: NearView): void {
  box.replaceChildren()
  box.classList.add('relative')
  const close = el('button', 'focus-ring absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-slate-100 text-sm leading-none text-slate-600 hover:bg-slate-200', '\u00D7')
  ;(close as HTMLButtonElement).type = 'button'
  close.setAttribute('aria-label', 'Close')
  close.addEventListener('click', v.onClose)
  box.append(close)
  box.append(el('p', 'pr-8 text-[10px] font-semibold uppercase tracking-widest text-accent-600', v.circle ? 'In this circle' : v.site.layerKey === 'point' ? 'Around this point' : 'Around this site'))
  box.append(el('p', 'pr-8 text-base font-semibold leading-snug text-slate-900', v.site.name ?? (v.circle ? `${v.radiusKm} km circle` : v.site.layerLabel)))
  box.append(el('p', 'mt-0.5 text-[11px] leading-snug text-slate-500', v.circle ? 'Distances are measured from the middle of the circle.' : `${v.site.layerLabel}. Distances are measured from ${v.site.layerKey === 'point' ? 'the point you clicked' : v.site.layerKey === 'mining' ? 'the middle of its outline' : 'its marker on the map'}.`))
  // the words for "no distance": the circle has a middle, a clicked place is a site
  const here = (text: string) => (v.circle ? text.replace('right at the site', 'at the middle').replace('next to the site', 'next to the middle').replace('at the site', 'at the middle').replace('next to it', 'next to the middle') : text)
  const chips = el('div', 'mt-2 flex items-center gap-1')
  chips.append(el('span', 'mr-1 text-[11px] font-medium text-slate-600', 'Look within'))
  for (const r of RADII_KM) {
    const b = el('button', `focus-ring rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${r === v.radiusKm ? 'border-accent-500 bg-accent-500 text-white' : 'border-slate-300 text-slate-700 hover:bg-slate-50'}`, `${r} km`)
    ;(b as HTMLButtonElement).type = 'button'
    b.setAttribute('aria-pressed', String(r === v.radiusKm))
    b.addEventListener('click', () => v.onRadius(r))
    chips.append(b)
  }
  if (!v.circle) box.append(chips)
  if (v.onWater && !v.circle) {
    const w = el('button', 'focus-ring mt-2 w-full rounded-md border border-accent-500 px-2.5 py-1.5 text-left text-xs font-semibold text-accent-700 hover:bg-accent-50 max-sm:min-h-11', 'Where does water from here go? What drains into it?')
    ;(w as HTMLButtonElement).type = 'button'
    w.addEventListener('click', v.onWater)
    box.append(w)
  }
  if (v.scopeName) box.append(el('p', 'mt-1.5 text-[11px] leading-snug text-slate-500', `Showing only what is inside ${v.scopeName} district, the one that is open.`))
  const r = v.result
  if (!r) {
    box.append(el('p', 'mt-3 text-slate-500', 'Reading the map\u2026'))
    return
  }

  // ---- at a glance: the nearest of each thing, straight from the lists below (nothing new is calculated)
  const settlements = [...r.people.towns, ...r.people.villages].sort((a, b) => a.km - b.km)
  const nearestPlace = settlements[0] ?? (r.people.nearest ? { ...r.people.nearest, pop: null } : null)
  const river = [...r.rivers].sort((a, b) => a.km - b.km)[0]
  const protectedArea = [...r.protectedAreas].sort((a, b) => a.km - b.km)[0]
  const tile = (label: string, main: string, sub: string) => {
    const t = el('div', 'min-w-0 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5')
    t.append(el('p', 'text-[10px] font-medium uppercase tracking-wide text-slate-500', label))
    t.append(el('p', 'truncate text-xs font-semibold text-slate-900', main))
    t.append(el('p', 'truncate text-[11px] text-slate-500', sub))
    return t
  }
  const glance = el('div', 'mt-2.5 grid grid-cols-2 gap-1.5')
  glance.append(
    tile('Nearest place', nearestPlace ? nearestPlace.name : 'None listed', nearestPlace ? here(distance(nearestPlace.km)) : `within ${v.radiusKm} km`),
    tile('Nearest river', river ? river.name : 'None named', river ? here(distance(river.km)) : `within ${v.radiusKm} km`),
    tile('Protected nature', protectedArea ? protectedArea.name : 'None', protectedArea ? (protectedArea.km === 0 ? (v.circle ? 'the middle is inside it' : 'the site is inside it') : here(distance(protectedArea.km))) : `within ${v.radiusKm} km`),
    tile('Ground water', r.block?.gwClass ?? 'Not listed', r.block ? `${r.block.name} block, 2025` : ''),
  )
  if (v.ground) {
    const words = groundWords(v.ground)
    glance.append(
      tile('Height', words.height, 'above sea level'),
      tile('Ground', words.steep, words.facing),
    )
  }
  box.append(glance)
  if (v.ground) box.append(el('p', 'mt-1 text-[10px] leading-snug text-slate-400', `Height and ground are for ${v.circle ? 'the middle of the circle' : 'the point itself'}, from the FABDEM elevation model (University of Bristol, 30 m, as it was in 2011 to 2015): an estimate. Steepness classes: FAO Guidelines for soil description (2006).`))

  // ---- sections
  const section = (title: string, open: boolean) => {
    const d = el('details', 'mt-2.5 border-t border-slate-200 pt-2') as HTMLDetailsElement
    d.open = open
    const sm = el('summary', 'focus-ring flex cursor-pointer list-none items-center justify-between text-xs font-semibold text-slate-900')
    sm.append(el('span', '', title), el('span', 'text-slate-400', '\u25BE'))
    d.append(sm)
    const body = el('div', 'mt-1.5')
    d.append(body)
    box.append(d)
    return {
      row(name: string, note: string | null, right: string | null) {
        const rw = el('div', 'flex items-baseline justify-between gap-3 py-1')
        const left = el('div', 'min-w-0')
        left.append(el('p', 'text-xs font-medium leading-snug text-slate-800', name))
        if (note) left.append(el('p', 'text-[11px] leading-snug text-slate-500', note))
        rw.append(left)
        if (right) rw.append(el('p', 'shrink-0 whitespace-nowrap text-right text-xs font-medium tabular-nums text-slate-700', right))
        body.append(rw)
      },
      group(label: string) { body.append(el('p', 'mt-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500', label)) },
      text(t: string) { body.append(el('p', 'py-1 text-xs leading-snug text-slate-600', t)) },
      more() { body.append(el('p', 'py-0.5 text-[11px] text-slate-500', 'and more further out')) },
      source(t: string) { body.append(el('p', 'mt-1 text-[10px] leading-snug text-slate-400', t)) },
    }
  }

  const ppl = section('Towns and villages', true)
  if (!settlements.length) ppl.text(`No town or village centre within ${v.radiusKm} km.`)
  if (r.people.towns.length) {
    ppl.group('Towns')
    r.people.towns.slice(0, 4).forEach((p) => ppl.row(p.name, placeNote(p).replace(/^Town, ?/, ''), here(kmShort(p.km))))
    if (r.people.towns.length > 4) ppl.more()
  }
  if (r.people.villages.length) {
    ppl.group('Villages')
    r.people.villages.slice(0, 5).forEach((p) => ppl.row(p.name, placeNote(p).replace(/^Village, ?/, ''), here(kmShort(p.km))))
    if (r.people.villages.length > 5) ppl.more()
  }
  if (r.people.nearest && !settlements.length) ppl.text(`The nearest one is ${r.people.nearest.name} (${r.people.nearest.kind}), ${here(distance(r.people.nearest.km))}.`)
  ppl.source('Source: Census of India 2011. Each figure is that whole town or village, counted in 2011 and higher now. A place is listed when its centre point is inside the circle.')

  const wat = section('Water', true)
  if (!r.rivers.length && !r.lakes.length && !r.dams.length) wat.text(`No named river, lake or large dam within ${v.radiusKm} km.`)
  if (r.rivers.length) {
    wat.group('Rivers and streams')
    r.rivers.slice(0, 6).forEach((x) => wat.row(x.name, null, here(kmShort(x.km))))
    if (r.rivers.length > 6) wat.more()
  }
  if (r.lakes.length) {
    wat.group('Lakes and reservoirs')
    r.lakes.slice(0, 4).forEach((x) => wat.row(x.name, null, here(kmShort(x.km))))
  }
  if (r.dams.length) {
    wat.group('Large dams')
    r.dams.slice(0, 4).forEach((x) => wat.row(x.name, x.river ? `on the ${x.river}` : null, here(kmShort(x.km))))
  }
  wat.source('Sources: India-WRIS (major rivers), OpenStreetMap (named streams and lakes, drawn by volunteers, not complete), National Register of Large Dams.')

  const nat = section('Protected nature', true)
  if (r.protectedAreas.length) r.protectedAreas.slice(0, 4).forEach((p) => nat.row(p.name, p.category ? p.category.toLowerCase() : null, p.km === 0 ? 'inside' : here(kmShort(p.km))))
  else nat.text(`No national park or wildlife sanctuary within ${v.radiusKm} km.`)
  nat.source('Source: India-WRIS. The outlines are approximate.')

  const withItems = r.sites.filter((s) => s.items.length)
  const oth = section('Other mines, plants and yards', false)
  if (!withItems.length) oth.text(`None mapped within ${v.radiusKm} km.`)
  for (const s of withItems) {
    oth.group(s.label)
    const shown = s.items.slice(0, 5)
    const unnamed = shown.filter((i) => !i.name)
    shown.filter((i) => i.name).forEach((i) => oth.row(i.name as string, null, here(kmShort(i.km))))
    if (unnamed.length === 1) oth.row('Unnamed outline', null, here(kmShort(unnamed[0].km)))
    else if (unnamed.length > 1) oth.row(`${unnamed.length} unnamed outlines`, null, `${unnamed.map((i) => kmText(i.km)).join(', ')} km`)
    if (s.items.length > 5) oth.more()
  }
  oth.source('Only what is mapped is listed. These maps are not complete, so a place with nothing listed may still have one.')

  if (r.block) {
    const gw = section(v.circle ? 'Ground water in the block at the middle' : 'Ground water in this block', false)
    gw.row(`${r.block.name} block${r.block.district ? `, ${r.block.district} district` : ''}`, r.block.gwClass ? `Status in 2025: ${r.block.gwClass}${r.block.gwStagePct != null ? `; about ${Math.round(r.block.gwStagePct)}% of the yearly recharge is used` : ''}.` : null, null)
    gw.source('Source: Central Ground Water Board, 2025 assessment, via India-WRIS. It describes the whole block, not this spot.')
  }

  box.append(el('p', 'mt-3 border-t border-slate-200 pt-2 text-[10px] leading-snug text-slate-400',
    `Distances are straight-line and approximate. This is a look at what is mapped ${v.circle ? 'inside the circle' : 'around the site'}, not a health or pollution assessment.`))
}

// ---- a drawn box or free shape ------------------------------------------------------------------------------------------------------

/** What the map's layers hold in a shape, as names and published figures: no distances, counts of people or areas are worked out. */
export function renderShapeCard(box: HTMLElement, r: ShapeResult | null, onClose: () => void): void {
  box.replaceChildren()
  box.classList.add('relative')
  const close = el('button', 'focus-ring absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-slate-100 text-sm leading-none text-slate-600 hover:bg-slate-200', '\u00D7') as HTMLButtonElement
  close.type = 'button'
  close.setAttribute('aria-label', 'Close')
  close.addEventListener('click', onClose)
  box.append(close)
  box.append(el('p', 'pr-8 text-[10px] font-semibold uppercase tracking-widest text-accent-600', 'In the area you drew'))
  box.append(el('p', 'pr-8 text-base font-semibold leading-snug text-slate-900', 'What is mapped inside it'))
  if (!r) {
    box.append(el('p', 'mt-3 text-slate-500', 'Reading the map\u2026'))
    return
  }
  const section = (title: string, open: boolean) => {
    const d = el('details', 'mt-2.5 border-t border-slate-200 pt-2') as HTMLDetailsElement
    d.open = open
    const sm = el('summary', 'focus-ring flex cursor-pointer list-none items-center justify-between text-xs font-semibold text-slate-900')
    sm.append(el('span', '', title), el('span', 'text-slate-400', '\u25BE'))
    d.append(sm)
    const body = el('div', 'mt-1.5')
    d.append(body)
    box.append(d)
    return {
      row(name: string, right: string | null) {
        const rw = el('div', 'flex items-baseline justify-between gap-3 py-1')
        rw.append(el('p', 'min-w-0 text-xs font-medium leading-snug text-slate-800', name))
        if (right) rw.append(el('p', 'shrink-0 whitespace-nowrap text-right text-xs tabular-nums text-slate-700', right))
        body.append(rw)
      },
      group(label: string) { body.append(el('p', 'mt-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500', label)) },
      text(t: string) { body.append(el('p', 'py-1 text-xs leading-snug text-slate-600', t)) },
      source(t: string) { body.append(el('p', 'mt-1 text-[10px] leading-snug text-slate-400', t)) },
    }
  }
  /** at most `limit` of a list, and a line saying the list goes on */
  const some = <T,>(list: T[], limit: number, row: (x: T) => void, more: () => void) => {
    list.slice(0, limit).forEach(row)
    if (list.length > limit) more()
  }
  const goesOn = (s: ReturnType<typeof section>) => () => s.text('and more; only the first are listed here')

  const ppl = section('Towns and villages', true)
  if (!r.towns.length && !r.villages.length) ppl.text('No town or village centre inside it.')
  if (r.towns.length) {
    ppl.group('Towns, largest first')
    some(r.towns, 8, (p) => ppl.row(p.name, p.pop == null ? null : people(p.pop)), goesOn(ppl))
  }
  if (r.villages.length) {
    ppl.group('Villages, largest first')
    some(r.villages, 10, (p) => ppl.row(p.name, p.pop == null ? null : people(p.pop)), goesOn(ppl))
  }
  ppl.source('Source: Census of India 2011: each figure is that whole town or village in 2011. A place is listed when its centre point is inside the shape.')

  const wat = section('Water', true)
  if (!r.rivers.length && !r.lakes.length && !r.dams.length) wat.text('No named river, lake or large dam in it.')
  if (r.rivers.length) {
    wat.group('Rivers and streams')
    some(r.rivers, 12, (n) => wat.row(n, null), goesOn(wat))
  }
  if (r.lakes.length) {
    wat.group('Lakes and reservoirs')
    some(r.lakes, 8, (n) => wat.row(n, null), goesOn(wat))
  }
  if (r.dams.length) {
    wat.group('Large dams')
    some(r.dams, 8, (d) => wat.row(d.name, d.river ? `on the ${d.river}` : null), goesOn(wat))
  }
  wat.source('Sources: India-WRIS (major rivers), OpenStreetMap (named streams and lakes, drawn by volunteers, not complete), National Register of Large Dams.')

  const nat = section('Protected nature', true)
  if (r.protectedAreas.length) r.protectedAreas.forEach((p) => nat.row(p.name, p.category ? p.category.toLowerCase() : null))
  else nat.text('No national park or wildlife sanctuary in it.')
  nat.source('Source: India-WRIS. The outlines are approximate.')

  const withItems = r.sites.filter((s) => s.names.length)
  const oth = section('Mines, plants and yards', withItems.length > 0)
  if (!withItems.length) oth.text('None mapped in it.')
  for (const s of withItems) {
    oth.group(s.label)
    const named = s.names.filter((n): n is string => n != null)
    some(named, 8, (n) => oth.row(n, null), goesOn(oth))
    const unnamed = s.names.length - named.length
    if (unnamed) oth.row(unnamed === 1 ? 'An unnamed outline' : 'Unnamed outlines', null)
  }
  oth.source('Only what is mapped is listed. These maps are not complete, so an area with nothing listed may still have one.')

  if (r.blocks.length) {
    const gw = section('Ground water, blocks it touches', false)
    for (const b of r.blocks) gw.row(`${b.name} block, ${b.district}`, b.gwClass ?? 'Not listed')
    gw.source('Source: Central Ground Water Board, 2025, via India-WRIS. Each rating describes the whole block.')
  }
  box.append(el('p', 'mt-3 border-t border-slate-200 pt-2 text-[10px] leading-snug text-slate-400',
    'This is a look at what is mapped inside the shape, not a health or pollution assessment.'))
}

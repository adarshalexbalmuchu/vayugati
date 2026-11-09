import circle from '@turf/circle'
import type { FeatureCollection } from 'geojson'
import * as maplibregl from '../../../lib/maplibre'
import { RADII_KM, type LngLat, type NearData, type NearResult } from '../../../lib/nearSite'
import { alive } from './geo'
import { MASK_DISTRICT } from './ids'
import { FILES, type LandcoverMeta, loadLandcover } from './pack'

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

// ---- land cover inside the circle -------------------------------------------------------------------------------------------

type Sampler = (p: LngLat) => string | null
const samplerCache = new Map<string, Promise<Sampler | null>>()
const mercY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))

/** A function that gives the land cover class (ESA WorldCover 2021, as drawn on the map) at a point, read from the picture itself. */
export function landcoverSampler(base: string): Promise<Sampler | null> {
  let p = samplerCache.get(base)
  if (!p) {
    p = (async () => {
      const meta: LandcoverMeta | null = await loadLandcover(base)
      if (!meta) return null
      const res = await fetch(`${base}/landcover_2021.png`)
      if (!res.ok) return null
      const bmp = await createImageBitmap(await res.blob())
      const cv = document.createElement('canvas')
      cv.width = bmp.width
      cv.height = bmp.height
      const ctx = cv.getContext('2d', { willReadFrequently: true })
      if (!ctx) return null
      ctx.drawImage(bmp, 0, 0)
      const px = ctx.getImageData(0, 0, cv.width, cv.height).data
      const pal = meta.classes.map((c) => ({ label: c.label, rgb: [1, 3, 5].map((i) => parseInt(c.color.slice(i, i + 2), 16)) }))
      const [[W, N], [E], , [, S]] = meta.coordinates
      const top = mercY(N)
      const span = top - mercY(S)
      const cache = new Map<number, string | null>()
      return (q: LngLat) => {
        const fx = (q.lng - W) / (E - W)
        const fy = (top - mercY(q.lat)) / span // an image source is stretched linearly in Web Mercator
        if (fx < 0 || fx >= 1 || fy < 0 || fy >= 1) return null
        const o = (Math.floor(fy * cv.height) * cv.width + Math.floor(fx * cv.width)) * 4
        if (px[o + 3] < 128) return null
        const key = (px[o] << 16) | (px[o + 1] << 8) | px[o + 2]
        if (cache.has(key)) return cache.get(key) ?? null
        let best = pal[0]
        let bd = Infinity
        for (const c of pal) {
          const d = (c.rgb[0] - px[o]) ** 2 + (c.rgb[1] - px[o + 1]) ** 2 + (c.rgb[2] - px[o + 2]) ** 2
          if (d < bd) { bd = d; best = c }
        }
        const label = bd < 30 * 30 ? best.label : null // a colour that is no class (an edge pixel) is no data
        cache.set(key, label)
        return label
      }
    })().catch(() => null)
    samplerCache.set(base, p)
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
  /** Land cover shares: null while loading, an empty list when the picture could not be read. */
  cover: { label: string; pct: number }[] | null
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
const km = (v: number) => (v === 0 ? 'at the site' : `${v.toLocaleString('en-IN', { maximumFractionDigits: 1 })} km`)
const people = (n: number) => n.toLocaleString('en-IN')

/** Fill `box` with the card for a site: what the platform's layers hold within the radius, with the limits in words. */
export function renderNearCard(box: HTMLElement, v: NearView): void {
  box.replaceChildren()
  box.classList.add('relative')
  const close = el('button', 'focus-ring absolute right-1.5 top-1.5 rounded px-1.5 text-base leading-none text-slate-500 hover:bg-slate-100', '×')
  ;(close as HTMLButtonElement).type = 'button'
  close.setAttribute('aria-label', 'Close')
  close.addEventListener('click', v.onClose)
  box.append(close)
  box.append(el('p', 'pr-6 text-[10px] font-medium uppercase tracking-wider text-slate-400', 'What is near this site'))
  box.append(el('p', 'pr-6 text-sm font-semibold leading-snug text-slate-900', v.site.name ?? v.site.layerLabel))
  const chips = el('div', 'mt-1.5 flex items-center gap-1')
  chips.append(el('span', 'mr-1 text-[11px] text-slate-500', 'Within'))
  for (const r of RADII_KM) {
    const b = el('button', `focus-ring rounded-full border px-2 py-0.5 text-[11px] font-medium ${r === v.radiusKm ? 'border-slate-800 bg-slate-800 text-white' : 'border-slate-300 text-slate-700 hover:bg-slate-50'}`, `${r} km`)
    ;(b as HTMLButtonElement).type = 'button'
    b.setAttribute('aria-pressed', String(r === v.radiusKm))
    b.addEventListener('click', () => v.onRadius(r))
    chips.append(b)
  }
  box.append(chips)
  if (v.scopeName) box.append(el('p', 'mt-1 text-[11px] text-slate-500', `Inside ${v.scopeName} district only (the district that is open).`))
  const r = v.result
  if (!r) {
    box.append(el('p', 'mt-2 text-slate-500', 'Reading the layers…'))
    return
  }
  const sec = (title: string) => box.append(el('p', 'mt-2.5 text-[10px] font-semibold uppercase tracking-widest text-slate-500', title))
  const line = (text: string, cls = 'mt-0.5 leading-snug text-slate-800') => box.append(el('p', cls, text))
  const ul = (items: string[], more = 6) => {
    const l = el('ul', 'mt-0.5 space-y-0.5')
    for (const t of items.slice(0, more)) l.append(el('li', 'leading-snug text-slate-800', t))
    if (items.length > more) l.append(el('li', 'text-slate-500', 'and others'))
    box.append(l)
  }

  sec('People (Census 2011)')
  const nv = r.people.villages
  const nt = r.people.towns.length
  if (nv + nt === 0) {
    line(`No village or town centre within ${v.radiusKm} km.`)
  } else {
    line(`About ${people(r.people.pop2011)} people lived in the ${nv} ${nv === 1 ? 'village' : 'villages'}${nt ? ` and ${nt} ${nt === 1 ? 'town' : 'towns'}` : ''} whose centres lie within ${v.radiusKm} km.`)
    if (nt) ul(r.people.towns.map((t) => `${t.name}: ${km(t.km)}${t.pop != null ? `, ${people(t.pop)} people` : ''}`), 4)
  }
  if (r.people.nearest) line(`Nearest settlement: ${r.people.nearest.name} (${r.people.nearest.kind}), ${km(r.people.nearest.km)}.`, 'mt-0.5 text-slate-500')

  sec('Water')
  if (!r.rivers.length && !r.lakes.length && !r.dams.length) line(`No named river, lake or large dam within ${v.radiusKm} km.`)
  if (r.rivers.length) line(`Rivers and streams: ${r.rivers.slice(0, 6).map((x) => `${x.name} (${km(x.km)})`).join(', ')}${r.rivers.length > 6 ? ' and others' : ''}.`)
  if (r.lakes.length) line(`Lakes and reservoirs: ${r.lakes.slice(0, 4).map((x) => `${x.name} (${km(x.km)})`).join(', ')}.`)
  if (r.dams.length) line(`Large dams: ${r.dams.slice(0, 4).map((x) => `${x.name}${x.river ? ` on the ${x.river}` : ''} (${km(x.km)})`).join(', ')}.`)

  sec('Nature')
  if (r.protectedAreas.length) ul(r.protectedAreas.map((p) => `${p.name}${p.category ? `, ${p.category.toLowerCase()}` : ''}: ${p.km === 0 ? 'the site lies inside' : km(p.km)}`), 4)
  else line(`No national park or sanctuary within ${v.radiusKm} km.`)
  if (v.cover === null) line('Reading land cover…', 'mt-0.5 text-slate-500')
  else if (v.cover.length) line(`Land cover (ESA WorldCover 2021): ${v.cover.slice(0, 5).map((c) => `${c.label} ${c.pct < 1 ? '<1' : Math.round(c.pct)}%`).join(', ')}.`)

  const withItems = r.sites.filter((s) => s.items.length)
  sec('Other mapped sites')
  if (!withItems.length) line(`None of the mapped mines, plants or yards within ${v.radiusKm} km.`)
  for (const s of withItems) {
    box.append(el('p', 'mt-1 text-[11px] font-medium text-slate-600', s.label))
    ul(s.items.map((i) => `${i.name ?? 'Unnamed outline'}: ${km(i.km)}`), 5)
  }

  if (r.block) {
    sec('Ground and district')
    line(`${r.block.name} block${r.block.district ? `, ${r.block.district} district` : ''}.${r.block.gwClass ? ` Ground water (CGWB 2025): ${r.block.gwClass}${r.block.gwStagePct != null ? `, ${Math.round(r.block.gwStagePct)}% of the yearly recharge used` : ''}.` : ''}`)
  }

  box.append(el('p', 'mt-2.5 border-t border-slate-200 pt-1.5 text-[10px] leading-snug text-slate-400',
    'Straight-line distances to what is mapped on this platform, so a place with nothing listed may still have it. Population counts whole villages and towns by their centre points. A circle of facts, not an exposure or health assessment.'))
}

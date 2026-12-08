import circle from '@turf/circle'
import type { Feature, FeatureCollection, Geometry, Point, Polygon } from 'geojson'
import * as maplibregl from '../../../lib/maplibre'
import {
  CELL_KM, GRID_KM, HALF_GRID_KM, NODE_COUNTS, ROLE_LABEL, SEASONS, SEASON_LABEL, checklist, design, makeGrid, markGrid, squareOf, toCsv,
  type Grid, type NamedPoint, type Place, type Role, type Season, type Sensitive, type WindRose, type Zone,
} from '../../../lib/siting'
import { alive, labelFont } from './geo'
import { MASK_DISTRICT } from './ids'
import { FILES } from './pack'

/** "Plan monitors": a shortlist of 1 km zones to survey for our own low-cost nodes. The plan is made in lib/siting.ts (roles and spacing from Breathe London and
 *  Beijing's network; downwind placement from CPCB 2003 and IS 5182); this file loads the layers it reads, draws the zones on the map and prints the card. */

type Poly = { type: 'Polygon'; coordinates: number[][][] } | { type: 'MultiPolygon'; coordinates: number[][][][] }

export interface SitingData {
  grid: Grid
  places: Place[]
  monitors: NamedPoint[]
  references: NamedPoint[]
  sources: NamedPoint[]
  sensitive: Sensitive[]
  wind: WindRose | null
  /** monitors drawn on the map inside the district, and stations just across the border counted for coverage only */
  insideCount: number
  outsideCount: number
  /** monitors in public records with no published position: not placed */
  unplaced: number
}

async function getJson<T = FeatureCollection>(base: string, file: string, empty: T): Promise<T> {
  try {
    const res = await fetch(`${base}/${file}`)
    return res.ok ? ((await res.json()) as T) : empty
  } catch {
    return empty
  }
}
const noFc: FeatureCollection = { type: 'FeatureCollection', features: [] }
const pointOf = (f: Feature): { lng: number; lat: number } | null => (f.geometry?.type === 'Point' ? { lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] } : null)
const polys = (fc: FeatureCollection): Poly[] => fc.features.map((f) => f.geometry).filter((g): g is Poly => g?.type === 'Polygon' || g?.type === 'MultiPolygon')

interface Raw {
  places: FeatureCollection; airmonitors: FeatureCollection; coalmines: FeatureCollection; coalplants: FeatureCollection; stations: FeatureCollection
  water: FeatureCollection; mining: FeatureCollection; coalboundaries: FeatureCollection; roads: FeatureCollection; sensitive: FeatureCollection
  wind: (Omit<WindRose, 'rose'> & { rose: Partial<Record<Season, number[]>> }) | null; unplaced: number
}
const cache = new Map<string, Promise<Raw>>()
function loadRaw(base: string): Promise<Raw> {
  let p = cache.get(base)
  if (!p) {
    p = (async () => {
      const [places, airmonitors, coalmines, coalplants, stations, water, mining, coalboundaries, roads, sensitive, wind, reg] = await Promise.all([
        getJson(base, FILES.places, noFc), getJson(base, FILES.airmonitors, noFc), getJson(base, FILES.coalmines, noFc), getJson(base, FILES.coalplants, noFc), getJson(base, 'stations.geojson', noFc),
        getJson(base, FILES.water, noFc), getJson(base, FILES.mining, noFc), getJson(base, FILES.coalboundaries, noFc), getJson(base, FILES.roads, noFc), getJson(base, 'sensitive.geojson', noFc),
        getJson<Raw['wind']>(base, 'wind_rose_belt.json', null), getJson<{ entries?: { tier?: string | null }[] }>(base, 'monitor_register.json', {}),
      ])
      return { places, airmonitors, coalmines, coalplants, stations, water, mining, coalboundaries, roads, sensitive, wind, unplaced: (reg.entries ?? []).filter((e) => !e.tier).length }
    })()
    cache.set(base, p)
  }
  return p
}

/** Everything the plan reads, for one district: places, monitors and sensitive sites inside it (the district rule). Two things beyond its border are counted
 *  but never drawn or listed: the continuous stations just across it (they measure the places near them) and nothing else. Coal sites are the operating ones mapped in Jharkhand. */
export async function loadSitingData(base: string, area: Geometry, inDistrict: (p: { lng: number; lat: number }) => boolean): Promise<SitingData> {
  const raw = await loadRaw(base)
  const named = (fc: FeatureCollection, keep: (f: Feature) => boolean, label: (f: Feature) => string): NamedPoint[] =>
    fc.features.filter(keep).flatMap((f) => { const at = pointOf(f); return at ? [{ name: label(f), ...at }] : [] })
  const places: Place[] = raw.places.features.flatMap((f) => {
    const at = pointOf(f)
    const pr = f.properties ?? {}
    return at && typeof pr.name === 'string' && typeof pr.pop === 'number' && pr.pop > 0 && inDistrict(at) ? [{ name: pr.name, kind: String(pr.kind ?? ''), pop: pr.pop, ...at }] : []
  })
  const inside = named(raw.airmonitors, () => true, (f) => String(f.properties?.label ?? f.properties?.name ?? 'Monitor')).filter(inDistrict)
  const references = raw.airmonitors.features.flatMap((f) => (f.properties?.feed === true && f.properties?.kind === 'continuous' && pointOf(f) && inDistrict(pointOf(f) as { lng: number; lat: number }) ? [{ name: String(f.properties?.label ?? f.properties?.name), ...(pointOf(f) as { lng: number; lat: number }) }] : []))
  const across = named(raw.stations, () => true, (f) => String(f.properties?.name ?? 'Station').split(' - ')[0]).filter((s) => !inDistrict(s)).map((s) => ({ ...s, outside: true }))
  const sources = [
    ...named(raw.coalmines, (f) => f.properties?.status === 'Operating', (f) => String(f.properties?.name ?? 'Coal mine')),
    ...named(raw.coalplants, (f) => f.properties?.status === 'operating', (f) => String(f.properties?.name ?? 'Coal power plant')),
  ]
  const sensitive: Sensitive[] = raw.sensitive.features.flatMap((f) => { const at = pointOf(f); return at && inDistrict(at) ? [{ kind: String(f.properties?.kind ?? ''), name: String(f.properties?.name ?? ''), ...at }] : [] })
  const grid = makeGrid(area as Poly)
  const lines = raw.roads.features.flatMap((f) => (f.geometry?.type === 'LineString' ? [f.geometry.coordinates as number[][]] : f.geometry?.type === 'MultiLineString' ? (f.geometry.coordinates as number[][][]) : []))
  const lats = grid.cells.map((c) => c.lat)
  const lngs = grid.cells.map((c) => c.lng)
  const [w, e, so, no] = [Math.min(...lngs) - 0.02, Math.max(...lngs) + 0.02, Math.min(...lats) - 0.02, Math.max(...lats) + 0.02]
  markGrid(grid, { water: polys(raw.water), mine: [...polys(raw.mining), ...polys(raw.coalboundaries)], roads: lines.filter((l) => l.some(([x, y]) => x >= w && x <= e && y >= so && y <= no)) })
  const rose = raw.wind && SEASONS.every((s) => Array.isArray(raw.wind?.rose[s])) ? (raw.wind as WindRose) : null
  return { grid, places, monitors: [...inside, ...across], references, sources, sensitive, wind: rose, insideCount: inside.length, outsideCount: across.length, unplaced: raw.unplaced }
}

export function computePlan(data: SitingData, n: number, season: Season): Zone[] {
  return design({ cells: data.grid.cells, places: data.places, monitors: data.monitors, references: data.references, sources: data.sources, sensitive: data.sensitive, wind: data.wind }, { n, season })
}

export function sitingCsv(zones: Zone[], scope: string, season: Season): string {
  return toCsv(zones, `${scope} district`, season, 'Made on the Vayu Gati map from published criteria and facts.')
}

// ---- the zones on the map ------------------------------------------------------------------------------------------------------------

const SRC = 'ctx-siting'
const REACH = 'ctx-siting-reach'
const FILL = 'ctx-siting-fill'
const LINE = 'ctx-siting-line'
const NUM = 'ctx-siting-num'
const ROLE_COLOR: Record<Role, string> = { calibration: '#1D4ED8', exposure: '#0F766E', source: '#B45309' }

export function drawSiting(map: maplibregl.Map, zones: Zone[], grid: Grid, openRank: number | null): void {
  if (!alive(map)) return
  const features: Feature[] = []
  for (const z of zones) {
    const props = { n: z.rank, role: z.role, open: z.rank === openRank, color: ROLE_COLOR[z.role] }
    features.push({ type: 'Feature', properties: { ...props, kind: 'square' }, geometry: { type: 'Polygon', coordinates: [squareOf(z.cell, grid)] } as Polygon })
    features.push({ type: 'Feature', properties: { ...props, kind: 'reach' }, geometry: circle([z.cell.lng, z.cell.lat], HALF_GRID_KM, { steps: 64, units: 'kilometers' }).geometry })
    features.push({ type: 'Feature', properties: { ...props, kind: 'num' }, geometry: { type: 'Point', coordinates: [z.cell.lng, z.cell.lat] } as Point })
  }
  const fc: FeatureCollection = { type: 'FeatureCollection', features }
  const src = map.getSource(SRC) as maplibregl.GeoJSONSource | undefined
  if (src) {
    src.setData(fc)
    return
  }
  map.addSource(SRC, { type: 'geojson', data: fc })
  const before = map.getLayer(MASK_DISTRICT) ? MASK_DISTRICT : undefined
  map.addLayer({ id: REACH, type: 'line', source: SRC, filter: ['==', ['get', 'kind'], 'reach'], paint: { 'line-color': ['get', 'color'], 'line-width': ['case', ['get', 'open'], 2, 1], 'line-opacity': ['case', ['get', 'open'], 0.9, 0.45], 'line-dasharray': [3, 2] } }, before)
  map.addLayer({ id: FILL, type: 'fill', source: SRC, filter: ['==', ['get', 'kind'], 'square'], paint: { 'fill-color': ['get', 'color'], 'fill-opacity': ['case', ['get', 'open'], 0.5, 0.3] } }, before)
  map.addLayer({ id: LINE, type: 'line', source: SRC, filter: ['==', ['get', 'kind'], 'square'], paint: { 'line-color': ['get', 'color'], 'line-width': 2 } }, before)
  const font = labelFont(map)
  if (font) {
    map.addLayer({ id: NUM, type: 'symbol', source: SRC, filter: ['==', ['get', 'kind'], 'num'], layout: { 'text-field': ['to-string', ['get', 'n']], 'text-font': font, 'text-size': 13, 'text-allow-overlap': true, 'text-ignore-placement': true }, paint: { 'text-color': '#FFFFFF', 'text-halo-color': ['get', 'color'], 'text-halo-width': 2 } }, before)
  }
}

export function clearSiting(map: maplibregl.Map | null): void {
  if (!alive(map)) return
  for (const id of [NUM, LINE, FILL, REACH]) if (map.getLayer(id)) map.removeLayer(id)
  if (map.getSource(SRC)) map.removeSource(SRC)
}

// ---- the card -----------------------------------------------------------------------------------------------------------------------

export interface SitingView {
  scopeName: string
  data: SitingData | null
  zones: Zone[]
  n: number
  season: Season
  openRank: number | null
  onCount: (n: number) => void
  onSeason: (s: Season) => void
  onZone: (z: Zone | null) => void
  onClose: () => void
}

const el = (tag: string, cls: string, text?: string) => {
  const n = document.createElement(tag)
  n.className = cls
  if (text != null) n.textContent = text
  return n
}
const people = (n: number) => n.toLocaleString('en-IN')
const km = (v: number) => `about ${v.toLocaleString('en-IN', { maximumFractionDigits: 1 })} km`
const chip = (label: string, on: boolean, click: () => void) => {
  const b = el('button', `focus-ring rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${on ? 'border-accent-500 bg-accent-500 text-white' : 'border-slate-300 text-slate-700 hover:bg-slate-50'}`, label) as HTMLButtonElement
  b.type = 'button'
  b.setAttribute('aria-pressed', String(on))
  b.addEventListener('click', click)
  return b
}
const ROLE_NOTE: Record<Role, string> = {
  calibration: 'beside a reference station, to calibrate the other nodes',
  exposure: 'people here are not near any monitor',
  source: 'downwind of coal sites, near people at risk',
}
const NODE_LABEL: Record<number, string> = { 2: '2 (prototypes)', 6: '6', 12: '12' }

export function renderSitingCard(box: HTMLElement, v: SitingView): void {
  box.replaceChildren()
  box.classList.add('relative')
  const close = el('button', 'focus-ring absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-slate-100 text-sm leading-none text-slate-600 hover:bg-slate-200', '×') as HTMLButtonElement
  close.type = 'button'
  close.setAttribute('aria-label', 'Close')
  close.addEventListener('click', v.onClose)
  box.append(close)
  box.append(el('p', 'pr-8 text-[10px] font-semibold uppercase tracking-widest text-accent-600', 'Plan monitors'))
  box.append(el('p', 'pr-8 text-base font-semibold leading-snug text-slate-900', `Zones to survey for our nodes, ${v.scopeName}`))
  box.append(el('p', 'mt-0.5 text-[11px] leading-snug text-slate-500', 'A shortlist of 1 km squares, not locations. The spot inside each is chosen on site with the checklist, after a short survey.'))
  const d = v.data
  if (!d) {
    box.append(el('p', 'mt-3 text-slate-500', 'Reading the map…'))
    return
  }

  const count = el('div', 'mt-2.5 flex items-center gap-1')
  count.append(el('span', 'mr-1 text-[11px] font-medium text-slate-600', 'Nodes'))
  for (const n of NODE_COUNTS) count.append(chip(NODE_LABEL[n] ?? String(n), n === v.n, () => v.onCount(n)))
  box.append(count)
  const season = el('div', 'mt-2 flex flex-wrap items-center gap-1')
  season.append(el('span', 'mr-1 text-[11px] font-medium text-slate-600', 'Wind of'))
  for (const s of SEASONS) season.append(chip(SEASON_LABEL[s].split(' (')[0], s === v.season, () => v.onSeason(s)))
  box.append(season)
  if (!d.wind) box.append(el('p', 'mt-1 text-[11px] leading-snug text-slate-500', 'The wind file is missing, so no source-side zone is placed.'))

  const legend = el('div', 'mt-2.5 flex flex-wrap gap-x-3 gap-y-1')
  for (const r of ['calibration', 'exposure', 'source'] as Role[]) {
    const k = el('span', 'flex items-center gap-1 text-[11px] text-slate-600')
    const sw = el('span', 'inline-block h-2.5 w-2.5 rounded-sm', '')
    sw.style.background = ROLE_COLOR[r]
    k.append(sw, document.createTextNode(ROLE_LABEL[r]))
    legend.append(k)
  }
  box.append(legend)

  if (!v.zones.length) box.append(el('p', 'mt-3 text-xs text-slate-600', 'No square qualifies with the monitors and places mapped here.'))
  const list = el('div', 'mt-1.5 divide-y divide-slate-100')
  for (const z of v.zones) {
    const det = el('details', 'py-1.5') as HTMLDetailsElement
    det.open = z.rank === v.openRank
    const sm = el('summary', 'focus-ring flex cursor-pointer list-none items-start gap-2 rounded-md px-1 py-1 hover:bg-slate-100')
    const badge = el('span', 'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-white', String(z.rank))
    badge.style.background = ROLE_COLOR[z.role]
    sm.append(badge)
    const left = el('div', 'min-w-0 flex-1')
    left.append(el('p', 'text-xs font-medium leading-snug text-slate-800', z.role === 'calibration' ? `Beside ${z.station}` : z.nearestPlace ? `Near ${z.nearestPlace.name}${z.nearestPlace.km >= 0.3 ? `, ${km(z.nearestPlace.km)}` : ''}` : 'Zone'))
    left.append(el('p', 'text-[11px] leading-snug text-slate-500', `${ROLE_LABEL[z.role]}: ${ROLE_NOTE[z.role]}`))
    sm.append(left, el('span', 'text-slate-400', '▾'))
    det.append(sm)
    det.addEventListener('toggle', () => { if (det.open) v.onZone(z); else if (v.openRank === z.rank) v.onZone(null) })
    const body = el('div', 'mt-1.5 space-y-2 pl-7')
    body.append(el('p', 'text-[11px] leading-snug text-slate-500', `Square centre ${z.cell.lat.toFixed(4)} N, ${z.cell.lng.toFixed(4)} E (${CELL_KM} km across).`))
    if (z.covers.length) {
      const shown = z.covers.slice(0, 4)
      const rest = z.covers.length - shown.length
      body.append(el('p', 'text-[11px] leading-snug text-slate-700', `Would newly reach people in: ${shown.map((c) => `${c.name} (${people(c.pop)})`).join(', ')}${rest > 0 ? `, and ${rest} smaller place${rest > 1 ? 's' : ''}` : ''}. Each figure is that whole place, counted in the 2011 Census.`))
    }
    for (const g of checklist(z, v.season)) {
      if (!g.items.length) continue
      const grp = el('div', '')
      grp.append(el('p', 'text-[10px] font-semibold uppercase tracking-wider text-slate-500', g.title))
      const ul = el('ul', 'mt-0.5 space-y-1')
      for (const it of g.items) {
        const li = el('li', 'flex gap-1.5')
        li.append(el('span', 'mt-1 h-2.5 w-2.5 shrink-0 rounded-sm border border-slate-400', ''))
        const t = el('div', 'min-w-0')
        t.append(el('p', 'text-[11px] leading-snug text-slate-700', it.text))
        t.append(el('p', 'text-[10px] leading-snug text-slate-400', it.ref))
        li.append(t)
        ul.append(li)
      }
      grp.append(ul)
      body.append(grp)
    }
    det.append(body)
    list.append(det)
  }
  box.append(list)

  if (v.zones.length) {
    const save = el('button', 'focus-ring mt-2 rounded-lg border border-slate-300 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50', 'Save the shortlist and checklist (CSV)') as HTMLButtonElement
    save.type = 'button'
    save.addEventListener('click', () => {
      const blob = new Blob([sitingCsv(v.zones, v.scopeName, v.season)], { type: 'text/csv;charset=utf-8' })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `zones-to-survey-${v.scopeName.toLowerCase().replace(/\W+/g, '-')}.csv`
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 2000)
    })
    box.append(save)
  }

  // the basis, folded: how other networks do it and what this takes from each
  const basis = el('details', 'mt-3 border-t border-slate-200 pt-2') as HTMLDetailsElement
  const bsm = el('summary', 'focus-ring flex cursor-pointer list-none items-center justify-between text-xs font-semibold text-slate-900')
  bsm.append(el('span', '', 'Why these zones'), el('span', 'text-slate-400', '▾'))
  basis.append(bsm)
  const b = el('div', 'mt-1.5 space-y-1.5 text-[11px] leading-snug text-slate-600')
  b.append(el('p', '', 'Roles come from Breathe London (UK): fill gaps in the existing network, put sensors at sensitive places such as schools and hospitals, especially near industry, and keep a few sensors beside reference monitors to calibrate the rest. Its guide says you do not need hundreds of monitors to start: prioritise sensitive and suspect areas.'))
  b.append(el('p', '', `Spacing and coverage come from Beijing’s network of 1,500 sensors: even coverage, more where it matters, one sensor per ${GRID_KM} km grid cell in the plains, calibrated against the standard stations. So nodes here are at least ${GRID_KM} km apart, and a place counts as covered when a node or monitor is within ${HALF_GRID_KM} km.`))
  b.append(el('p', '', 'Wind: the Indian CPCB guideline (2003) says stations should be downwind of the sources, and IS 5182 (Part 14) asks for one upwind and one downwind of a source. Here the wind only says how often, in the chosen season, air moves from an operating coal mine or plant within 3 km to a square (ERA5, one point for the district; direction only). It is not a pollution model: one built on the same wind did not rank nearby stations’ readings better than chance, so treat source-side zones as places to check, not proven hot spots.'))
  b.append(el('p', '', 'The split between source-side and gap-filling zones, 6 to 4, is the WHO split in CPCB Table 4.2 (6 of 10 stations on the industrial side). The first nodes go beside the two reference stations in Jharkhand, Jorapokhar and Sardar Patel Nagar.'))
  b.append(el('p', 'text-slate-400', `Sources: Breathe London pilot technical report and Blueprint guide (Environmental Defense Fund, Imperial College London); Beijing Municipal Environmental Monitoring Center slides (2018); CPCB Guidelines for Ambient Air Quality Monitoring (April 2003); IS 5182 (Part 14): 2000. Places: Census of India 2011, each at its centre point. Monitors: the ${d.insideCount} drawn on the map from public records${d.outsideCount ? ` plus ${d.outsideCount} continuous stations just across the border, counted for coverage only` : ''}${d.unplaced ? `; ${d.unplaced} more in public records have no published position and are not counted` : ''}; monitors we do not hold are not counted. Coal sites: operating mines and plants mapped by Global Energy Monitor, not a complete list. Schools and hospitals: OpenStreetMap, volunteer-mapped and partial (${d.sensitive.length} in the district). Roads: OpenStreetMap. Distances are straight-line and approximate.`))
  basis.append(b)
  box.append(basis)
}

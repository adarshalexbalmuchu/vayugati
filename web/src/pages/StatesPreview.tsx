/**
 * /states: an unlisted preview. The state is chosen first, then the district (lib/states.ts). It shows the basic layers built by
 * ingest/scripts/states/, on a page of its own so that nothing on the Jharkhand map changes while other states are tried out.
 * As on the Jharkhand map, an open district shows every layer inside it only. Only published figures are shown, with their source.
 */
import 'maplibre-gl/dist/maplibre-gl.css'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import type { Feature, FeatureCollection, MultiPolygon, Polygon, Position } from 'geojson'
import * as maplibregl from '../lib/maplibre'
import { STATES, stateBase, type StateEntry } from '../lib/states'

/** OpenFreeMap's plain street map: free and without a key, so the preview takes nothing from the MapTiler allowance. */
const BACKGROUND = 'https://tiles.openfreemap.org/styles/positron'
/** Before a state is chosen. */
const EAST_INDIA: [[number, number], [number, number]] = [[81, 17.5], [89, 26]]

const GROUNDWATER: [string, string][] = [
  ['Safe', '#7CC576'], ['Semi-Critical', '#F2D45C'], ['Critical', '#F29B4B'], ['Over Exploited', '#D9534F'], ['Saline', '#8E7CC3'], ['Not assessed', '#BDBDBD'],
]

interface Layer {
  key: string
  label: string
  note: string
  swatch: string
  on: boolean
  /** style layers, each naming its source file (without .geojson) */
  draw: Draw[]
}

interface Draw {
  file: string
  /** `raster` is a picture, placed by the corners in <file>_2021.json. */
  type: 'fill' | 'line' | 'circle' | 'raster'
  paint: Record<string, unknown>
  filter?: unknown[]
  minzoom?: number
}

const line = (color: string, width: unknown, extra: Record<string, unknown> = {}) => ({ type: 'line' as const, paint: { 'line-color': color, 'line-width': width, ...extra } })
const dot = (color: string, radius: unknown, stroke = '#FFFFFF') => ({ type: 'circle' as const, paint: { 'circle-color': color, 'circle-radius': radius, 'circle-stroke-color': stroke, 'circle-stroke-width': 1.2 } })

/** Bottom of the map first. */
const LAYERS: Layer[] = [
  { key: 'landcover', label: 'Land cover (2021)', on: false, swatch: '#006400',
    note: 'ESA WorldCover 10 m, 2021 (European Space Agency, CC BY 4.0), shown here at about 170 m.',
    draw: [{ file: 'landcover', type: 'raster', paint: { 'raster-opacity': 0.65, 'raster-resampling': 'nearest' } }] },
  { key: 'groundwater', label: 'Ground water by block', on: false, swatch: '#7CC576',
    note: 'Central Ground Water Board, Dynamic Ground Water Resources of India 2025 (India-WRIS).',
    draw: [{ file: 'blocks', type: 'fill', paint: { 'fill-color': ['match', ['get', 'gw_class'], ...GROUNDWATER.flat(), '#BDBDBD'] as never, 'fill-opacity': 0.55 } }] },
  { key: 'protected', label: 'Protected areas', on: true, swatch: '#1B5E20',
    note: 'Wildlife sanctuaries and national parks listed in India-WRIS. Outlines are approximate.',
    draw: [
      { file: 'protected', type: 'fill', paint: { 'fill-color': '#1B5E20', 'fill-opacity': 0.14 } },
      { file: 'protected', ...line('#1B5E20', 1.2, { 'line-dasharray': [3, 2] }) },
    ] },
  { key: 'water', label: 'Named water bodies and streams', on: false, swatch: '#3B82C4',
    note: 'Named lakes, reservoirs, rivers and canals mapped in OpenStreetMap. Unnamed ones are left out.',
    draw: [
      { file: 'water', type: 'fill', paint: { 'fill-color': '#3B82C4', 'fill-opacity': 0.7 } },
      { file: 'rivers', ...line('#3B82C4', 0.9) },
    ] },
  { key: 'basins', label: 'River sub-basins', on: false, swatch: '#5B7FA6',
    note: 'Central Water Commission sub-basins (India-WRIS).',
    draw: [{ file: 'basins', ...line('#5B7FA6', 1.2, { 'line-dasharray': [4, 3] }) }] },
  { key: 'canals', label: 'Canals', on: false, swatch: '#4FA3D9', note: 'Canal network as published in India-WRIS.',
    draw: [{ file: 'canals', ...line('#4FA3D9', 1) }] },
  { key: 'majorrivers', label: 'Major rivers', on: true, swatch: '#1D6FB8', note: 'Main rivers mapped by the Central Water Commission (India-WRIS).',
    draw: [{ file: 'majorrivers', ...line('#1D6FB8', ['interpolate', ['linear'], ['zoom'], 6, 1.5, 11, 3.2]) }] },
  { key: 'blocks', label: 'Block outlines', on: false, swatch: '#7A7A7A', note: 'Block units of the 2025 ground water assessment (India-WRIS).',
    draw: [{ file: 'blocks', ...line('#7A7A7A', 0.9, { 'line-dasharray': [3, 2] }) }] },
  { key: 'districts', label: 'State and district outlines', on: true, swatch: '#5B4A3A',
    note: "Datameet's district map (CC BY 2.5 India), from the Census of India 2011. Not the Survey of India's own file.",
    draw: [
      { file: 'districts', type: 'fill', paint: { 'fill-color': '#FFFFFF', 'fill-opacity': 0.01 } },
      { file: 'districts', ...line('#5B4A3A', ['interpolate', ['linear'], ['zoom'], 6, 0.8, 10, 1.6]) },
    ] },
  { key: 'roads', label: 'Highways and main roads', on: false, swatch: '#C0392B', note: 'OpenStreetMap: motorways to secondary roads.',
    draw: [{ file: 'roads', ...line('#C0392B', ['match', ['get', 'highway'], ['motorway', 'trunk'], 1.6, 'primary', 1, 0.6], { 'line-opacity': 0.75 }) }] },
  { key: 'railways', label: 'Railways', on: false, swatch: '#2B2B2B', note: 'Railway lines mapped in OpenStreetMap.',
    draw: [{ file: 'railways', ...line('#2B2B2B', ['match', ['get', 'kind'], 'main', 1.4, 0.7]) }] },
  { key: 'dams', label: 'Dams', on: true, swatch: '#8B1E3F', note: 'National Register of Large Dams, as published in India-WRIS.',
    draw: [{ file: 'dams', ...dot('#8B1E3F', ['interpolate', ['linear'], ['zoom'], 6, 2.6, 10, 5]) }] },
  { key: 'towns', label: 'Towns', on: false, swatch: '#2E2219', note: 'Towns of the Census of India 2011 (India-WRIS).',
    draw: [{ file: 'places', filter: ['!=', ['get', 'kind'], 'village'], ...dot('#FFFFFF', ['step', ['zoom'], 2.5, 8, 4], '#2E2219') }] },
  { key: 'villages', label: 'Villages (zoom in)', on: false, swatch: '#5B4A3A', note: 'Villages of the Census of India 2011 (India-WRIS).',
    draw: [{ file: 'places', minzoom: 9, filter: ['==', ['get', 'kind'], 'village'], ...dot('#5B4A3A', 2.4) }] },
]

const MASK = 'od-mask'
type Area = Feature<Polygon | MultiPolygon>
const polygons = (a: Area): Position[][][] => (a.geometry.type === 'Polygon' ? [a.geometry.coordinates] : a.geometry.coordinates)

/** Everything outside the area, as one shape with the area cut out of it. */
function outside(a: Area): Feature<Polygon> {
  const world: Position[] = [[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]]
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [world, ...polygons(a).map((p) => p[0])] } }
}

function inside(a: Area, x: number, y: number): boolean {
  return polygons(a).some((rings) => rings.reduce((within, ring) => {
    let odd = false
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j]
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) odd = !odd
    }
    return odd ? !within : within
  }, false))
}

function boundsOf(a: Area): [[number, number], [number, number]] {
  const pts = polygons(a).flatMap((p) => p[0])
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1])
  return [[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]]
}

interface Picture {
  coordinates: [[number, number], [number, number], [number, number], [number, number]]
  classes: { value: number; label: string; color: string }[]
}

const styleIds = (l: Layer) => l.draw.map((_, i) => `od-${l.key}-${i}`)
const count = (v: unknown) => Number(v).toLocaleString('en-IN')

/** The lines of a popup for a feature: published values only. */
function facts(key: string, p: Record<string, unknown>): [string, string][] {
  const has = (v: unknown) => v !== undefined && v !== null && v !== '' && v !== 'null'
  const out: [string, string][] = []
  const add = (label: string, v: unknown, text?: string) => { if (has(v)) out.push([label, text ?? String(v)]) }
  if (key === 'towns' || key === 'villages') {
    add('District', p.district)
    add('Block', p.block)
    add('Population (2011)', p.pop, count(p.pop))
    add('Households (2011)', p.hh, count(p.hh))
  } else if (key === 'groundwater' || key === 'blocks') {
    add('District', p.district)
    add('Ground water (2025)', p.gw_class)
    add('Stage of extraction', p.gw_stage_pct, `${p.gw_stage_pct}%`)
  } else if (key === 'dams') {
    add('River', p.river)
    add('Completed', p.year)
    add('Height', p.height_m, `${p.height_m} m`)
    add('Purpose', p.purpose)
    add('Owner', p.owner)
  } else if (key === 'protected') {
    add('Type', p.category)
    add('Notified', p.year)
    add('Notified area', p.notified_km2, `${p.notified_km2} km²`)
  } else if (key === 'canals') {
    add('Type', p.kind)
    add('Project', p.project)
  } else if (key === 'majorrivers' || key === 'basins') {
    add('Basin', p.basin)
    add('Sub-basin', p.sub_basin)
  } else if (key === 'roads') add('Route', p.ref)
  return out
}

function popupNode(key: string, p: Record<string, unknown>): HTMLElement {
  const el = document.createElement('div')
  el.className = 'min-w-[170px] max-w-[240px] pr-4 text-xs text-slate-700'
  const title = document.createElement('p')
  title.className = 'text-sm font-semibold text-slate-900'
  title.textContent = String(p.name || (key === 'basins' ? p.sub_basin : '') || LAYERS.find((l) => l.key === key)?.label)
  el.appendChild(title)
  for (const [label, value] of facts(key, p)) {
    const row = document.createElement('p')
    row.className = 'mt-1'
    const b = document.createElement('span')
    b.className = 'text-slate-500'
    b.textContent = `${label}: `
    row.append(b, value)
    el.appendChild(row)
  }
  return el
}

/** The colours of a layer. */
function Key({ items }: { items: [string, string][] }) {
  return (
    <p className="ml-9 mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-600">
      {items.map(([name, color]) => (
        <span key={name} className="flex items-center gap-1"><span aria-hidden className="h-2 w-2" style={{ background: color }} />{name}</span>
      ))}
    </p>
  )
}

export default function StatesPreview() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const state = STATES.find((s) => s.slug === params.get('state') && !s.fullMap) ?? null

  const chooseState = (slug: string) => {
    const next = STATES.find((s) => s.slug === slug)
    if (next?.fullMap) navigate(next.fullMap)
    else setParams(next ? { state: next.slug } : {})
  }

  useEffect(() => {
    document.title = state ? `${state.name} preview · DISUM` : 'Choose a state · DISUM'
    const robots = document.createElement('meta')
    robots.name = 'robots'
    robots.content = 'noindex'
    document.head.appendChild(robots)
    return () => robots.remove()
  }, [state])

  // a new map for each state, so no layer of one state can be left behind in another
  return <StateMap key={state?.slug ?? 'none'} state={state} onState={chooseState} />
}

function StateMap({ state, onState }: { state: StateEntry | null; onState: (slug: string) => void }) {
  const holder = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const [params, setParams] = useSearchParams()
  const [ready, setReady] = useState(false)
  const [on, setOn] = useState<Record<string, boolean>>(() => Object.fromEntries(LAYERS.map((l) => [l.key, l.on])))
  const [open, setOpen] = useState(() => window.innerWidth >= 768)
  const [shapes, setShapes] = useState<{ state: Area; districts: Area[] } | null>(null)
  const [land, setLand] = useState<Picture | null>(null)
  const district = shapes?.districts.find((d) => d.properties?.name === params.get('district')) ?? null
  const districtRef = useRef(district)
  districtRef.current = district
  const shapesRef = useRef(shapes)
  shapesRef.current = shapes
  const chooseDistrict = (name: string) => { if (state) setParams(name ? { state: state.slug, district: name } : { state: state.slug }) }
  const chooseRef = useRef(chooseDistrict)
  chooseRef.current = chooseDistrict

  useEffect(() => {
    if (!state) return
    let live = true
    const get = (file: string) => fetch(`${stateBase(state.slug)}/${file}.geojson`).then((r) => r.json() as Promise<FeatureCollection>)
    Promise.all([get('state'), get('districts')])
      .then(([s, d]) => live && setShapes({ state: s.features[0] as Area, districts: d.features as Area[] }))
      .catch((err) => console.warn('[states]', err))
    fetch(`${stateBase(state.slug)}/landcover_2021.json`)
      .then((r) => r.json() as Promise<Picture>)
      .then((m) => live && setLand(m))
      .catch((err) => console.warn('[states] land cover', err))
    return () => { live = false }
  }, [state])

  useEffect(() => {
    if (!holder.current) return
    const map = new maplibregl.Map({
      container: holder.current, style: BACKGROUND, bounds: state?.bounds ?? EAST_INDIA,
      fitBoundsOptions: { padding: 24 }, attributionControl: { compact: true },
    })
    mapRef.current = map
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
    map.on('load', () => setReady(true))
    const popup = new maplibregl.Popup({ maxWidth: '260px', focusAfterOpen: false })
    // what a click means: the topmost layer under it (dots before lines before areas, since LAYERS is bottom first). The district areas
    // lie over the other areas only to be clickable, so they answer last.
    const hit = (at: maplibregl.Point) => {
      const ids = LAYERS.flatMap(styleIds).filter((id) => map.getLayer(id))
      const found = map.queryRenderedFeatures([[at.x - 4, at.y - 4], [at.x + 4, at.y + 4]], { layers: ids })
      // in the whole-state view a click on open ground or an area picks the district; dots and lines still answer for themselves
      const own = found.find((f) => f.layer.id.split('-')[1] !== 'districts' && (districtRef.current || f.layer.type !== 'fill'))
      return own ?? found.find((f) => f.layer.id.split('-')[1] === 'districts')
    }
    map.on('click', (e) => {
      popup.remove()
      const open = districtRef.current
      // with a district open, the rest of the state is covered: a click there does nothing
      if (open && !inside(open, e.lngLat.lng, e.lngLat.lat)) return
      const f = hit(e.point)
      if (!f) return
      const key = f.layer.id.split('-')[1]
      if (key === 'districts') {
        if (!open) chooseRef.current(String(f.properties?.name))
        return
      }
      popup.setLngLat(e.lngLat).setDOMContent(popupNode(key, f.properties ?? {})).addTo(map)
    })
    map.on('mousemove', (e) => { map.getCanvas().style.cursor = hit(e.point) ? 'pointer' : '' })
    return () => {
      popup.remove()
      mapRef.current = null
      map.remove()
    }
  }, [state])

  // the cover over everything outside the state, or outside the open district, and the view framed on it
  const framed = useRef(false)
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready || !shapes) return
    const area = district ?? shapes.state
    const cover = outside(area)
    const source = map.getSource(MASK) as maplibregl.GeoJSONSource | undefined
    if (source) source.setData(cover)
    else {
      map.addSource(MASK, { type: 'geojson', data: cover })
      map.addLayer({ id: MASK, type: 'fill', source: MASK, paint: { 'fill-color': '#EEF2F6' } })
    }
    map.setPaintProperty(MASK, 'fill-opacity', district ? 0.97 : 0.65)
    if (district || framed.current) {
      const wide = window.innerWidth >= 768
      map.fitBounds(boundsOf(area), { padding: wide ? { left: 360, top: 40, right: 60, bottom: 40 } : { left: 24, top: 24, right: 24, bottom: 180 } })
    }
    framed.current = true
  }, [district, shapes, ready])

  // A layer's file is fetched when it is first switched on. New style layers are slotted in by their place in LAYERS, under the cover.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready || !state) return
    LAYERS.forEach((l, at) => {
      l.draw.forEach(({ file, ...spec }, i) => {
        const id = `od-${l.key}-${i}`
        if (map.getLayer(id)) {
          map.setLayoutProperty(id, 'visibility', on[l.key] ? 'visible' : 'none')
          return
        }
        if (!on[l.key]) return
        if (spec.type === 'raster' && !land) return // drawn once its corners have been read
        if (!map.getSource(file)) {
          map.addSource(file, spec.type === 'raster'
            ? { type: 'image', url: `${stateBase(state.slug)}/${file}_2021.png`, coordinates: land!.coordinates }
            : { type: 'geojson', data: `${stateBase(state.slug)}/${file}.geojson` })
        }
        const above = LAYERS.slice(at + 1).flatMap(styleIds).find((x) => map.getLayer(x))
        map.addLayer({ ...spec, id, source: file } as unknown as maplibregl.LayerSpecification, above ?? (map.getLayer(MASK) ? MASK : undefined))
      })
    })
  }, [on, ready, state, land])

  const field = 'w-full border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-900 disabled:text-slate-400'
  return (
    <div className="relative h-[100dvh] w-full bg-slate-100">
      <div ref={holder} className="h-full w-full" />
      <section className="absolute inset-x-2 bottom-8 max-h-[60dvh] overflow-y-auto border border-slate-300 bg-white md:inset-x-auto md:bottom-auto md:left-3 md:top-3 md:max-h-[calc(100dvh-4rem)] md:w-80">
        <header className="space-y-2 px-4 py-3">
          <div className="flex items-baseline justify-between gap-3">
            <h1 className="font-display text-2xl leading-tight text-slate-900">{district ? String(district.properties?.name) : state?.name ?? 'Choose a state'}</h1>
            {state && (
              <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="shrink-0 text-xs font-medium text-slate-700 underline">
                {open ? 'Hide layers' : 'Layers'}
              </button>
            )}
          </div>
          <label className="block text-xs text-slate-600">
            State
            <select className={`mt-1 ${field}`} value={state?.slug ?? ''} onChange={(e) => onState(e.target.value)}>
              <option value="">Choose a state</option>
              {STATES.map((s) => <option key={s.slug} value={s.slug}>{s.name}{s.fullMap ? ' (full map)' : ' (preview)'}</option>)}
            </select>
          </label>
          <label className="block text-xs text-slate-600">
            District
            <select className={`mt-1 ${field}`} value={district ? String(district.properties?.name) : ''} disabled={!shapes} onChange={(e) => chooseDistrict(e.target.value)}>
              <option value="">{state ? 'Whole state' : 'Choose a state first'}</option>
              {shapes?.districts.map((d) => String(d.properties?.name)).sort().map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          <p className="text-xs text-slate-600">
            {state ? 'Preview: basic layers only. ' : 'Jharkhand opens the full map. Other states are previews with basic layers. '}
            <Link to="/disum" className="underline">Open the Jharkhand map</Link>
          </p>
        </header>
        {state && open && (
          <ul className="border-t border-slate-200 px-4 py-1">
            {[...LAYERS].reverse().map((l) => (
              <li key={l.key} className="border-b border-slate-100 py-2 last:border-0">
                <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-800">
                  <input type="checkbox" checked={on[l.key]} onChange={(e) => setOn((v) => ({ ...v, [l.key]: e.target.checked }))} />
                  <span aria-hidden className="h-2.5 w-2.5 shrink-0" style={{ background: l.swatch }} />
                  {l.label}
                </label>
                {on[l.key] && <p className="ml-9 mt-1 text-[11px] leading-snug text-slate-500">{l.note}</p>}
                {on[l.key] && l.key === 'groundwater' && <Key items={GROUNDWATER} />}
                {on[l.key] && l.key === 'landcover' && land && <Key items={land.classes.map((c) => [c.label, c.color])} />}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

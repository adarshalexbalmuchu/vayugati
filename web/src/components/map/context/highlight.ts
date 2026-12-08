/** Draws what a district chart asks for (lib/mapHighlight.ts): blocks or a town's area filled and outlined, or a ring round a town with no area. */
import type { FeatureCollection } from 'geojson'
import type * as maplibregl from '../../../lib/maplibre'
import { TOWN_AREA_COLOR } from '../../../lib/contextLayers'
import { groundWaterColor } from '../../../lib/geography'
import { matches, type Highlight } from '../../../lib/mapHighlight'
import { alive } from './geo'
import { FILES } from './pack'

const SRC = 'ctx-highlight'
const LAYERS = ['ctx-highlight-fill', 'ctx-highlight-edge', 'ctx-highlight-line', 'ctx-highlight-ring', 'ctx-highlight-dot'] as const

const files = new Map<string, Promise<FeatureCollection>>()
function load(url: string): Promise<FeatureCollection> {
  let p = files.get(url)
  if (!p) {
    p = fetch(url).then((r) => {
      if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`)
      return r.json() as Promise<FeatureCollection>
    })
    p.catch(() => files.delete(url))
    files.set(url, p)
  }
  return p
}

export async function highlightFeatures(base: string, h: Highlight): Promise<FeatureCollection> {
  const read = async (file: string) =>
    (await load(`${base}/${file}`)).features.filter((f) => matches(h, (f.properties ?? {}) as Record<string, unknown>))
  const found = h.kind === 'town'
    // the outline where the town has one, its point where it has none
    ? [...await read(FILES.townareas), ...(await read(FILES.places)).filter((f) => !f.properties?.outline)]
    : await read(FILES.blocks)
  return {
    type: 'FeatureCollection',
    features: found.map((f) => ({ ...f, properties: { colour: h.kind === 'town' ? TOWN_AREA_COLOR : groundWaterColor((f.properties?.gw_class as string | undefined) ?? null) } })),
  }
}

export function clearHighlight(map: maplibregl.Map): void {
  if (!alive(map)) return
  for (const id of LAYERS) if (map.getLayer(id)) map.removeLayer(id)
  if (map.getSource(SRC)) map.removeSource(SRC)
}

/** On top of everything else: it is what was just asked for, and it only ever holds features of the open district. */
export function drawHighlight(map: maplibregl.Map, data: FeatureCollection): void {
  if (!alive(map)) return
  clearHighlight(map)
  map.addSource(SRC, { type: 'geojson', data })
  const area: maplibregl.FilterSpecification = ['==', '$type', 'Polygon']
  const point: maplibregl.FilterSpecification = ['==', '$type', 'Point']
  map.addLayer({ id: 'ctx-highlight-fill', type: 'fill', source: SRC, filter: area, paint: { 'fill-color': ['get', 'colour'], 'fill-opacity': 0.55 } })
  map.addLayer({ id: 'ctx-highlight-edge', type: 'line', source: SRC, filter: area, paint: { 'line-color': '#FFFFFF', 'line-width': 5 } })
  map.addLayer({ id: 'ctx-highlight-line', type: 'line', source: SRC, filter: area, paint: { 'line-color': '#0F172A', 'line-width': 2.2 } })
  map.addLayer({ id: 'ctx-highlight-ring', type: 'circle', source: SRC, filter: point, paint: { 'circle-radius': 15, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': '#FFFFFF', 'circle-stroke-width': 6 } })
  map.addLayer({ id: 'ctx-highlight-dot', type: 'circle', source: SRC, filter: point, paint: { 'circle-radius': 15, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': '#0F172A', 'circle-stroke-width': 3 } })
}

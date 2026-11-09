import type { Feature, Polygon } from 'geojson'
import * as maplibregl from '../../../lib/maplibre'
import { WORLD_RING, alive, labelFont } from './geo'
import { MASK_DISTRICT, MASK_STATE } from './ids'
import { drawPieces, removePieces, type Bbox, type YearInfo, type YearSet } from './yearPics'
import type { YearTopic } from './yearTopics'

/**
 * The scene of a "compare two years" view: the pictures of one year on a plain background with district lines and the larger towns (and, for water, the dams with the
 * year each was completed). It is drawn on the main map (the right side) and on the look-alike map of the comparison (the left side) with the same background and labels,
 * so the only thing that differs is the pictures.
 */
export interface YearManifest {
  years: YearInfo[]
  pieces: { name: string; bbox: Bbox; size: [number, number]; minzoom: number }[]
  ext: 'png'
  source: string
}
export interface YearData { set: YearSet }

const WORLD: Feature<Polygon> = { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [WORLD_RING] } }

/** What the loader needs of a set of pictures: where its manifest and files are. A compare topic and a single-picture layer both have it. */
export interface PieceFiles { key: string; prefix: string; manifest: string; folder: string; resampling: YearSet['resampling'] }

const cache = new Map<string, Promise<YearData | null>>()
export function loadYearTopic(base: string, topic: PieceFiles): Promise<YearData | null> {
  const k = `${base}|${topic.key}`
  let p = cache.get(k)
  if (!p) {
    p = fetch(`${base}/${topic.manifest}`)
      .then((r) => (r.ok ? (r.json() as Promise<YearManifest>) : null))
      .then((m) => (m && m.years?.length && m.pieces?.length ? { set: { prefix: `${topic.prefix}img-`, folder: topic.folder, ext: m.ext, resampling: topic.resampling, pieces: m.pieces.map((q) => ({ name: q.name, bbox: q.bbox, minzoom: q.minzoom })), years: m.years, source: m.source } } : null))
      .catch(() => null)
    cache.set(k, p)
  }
  return p
}

/** Draw one year on a map, under the district lines of the scene. */
export function setYearPicture(map: maplibregl.Map | null, base: string, topic: YearTopic, data: YearData, year: string): void {
  drawPieces(map, base, data.set, year, `${topic.prefix}districts`)
}

/** The picture of a year with its plain background and labels, under the cover that hides everything outside the state. */
export function addYearScene(map: maplibregl.Map, base: string, topic: YearTopic, data: YearData, year: string, font?: string[] | null): void {
  const P = topic.prefix
  if (!alive(map) || map.getSource(`${P}bg`)) return
  const before = map.getLayer(MASK_DISTRICT) ? MASK_DISTRICT : map.getLayer(MASK_STATE) ? MASK_STATE : map.getLayer('cover') ? 'cover' : undefined
  const f = font ?? labelFont(map)
  const s = topic.scene
  map.addSource(`${P}bg`, { type: 'geojson', data: WORLD })
  map.addLayer({ id: `${P}bg`, type: 'fill', source: `${P}bg`, paint: { 'fill-color': s.bg, 'fill-opacity': 1 } }, before)
  map.addSource(`${P}districts`, { type: 'geojson', data: `${base}/districts.geojson` })
  map.addLayer({ id: `${P}districts`, type: 'line', source: `${P}districts`, paint: { 'line-color': s.line, 'line-width': 0.8, 'line-opacity': s.lineOpacity } }, before)
  setYearPicture(map, base, topic, data, year)
  if (s.dams) {
    map.addSource(`${P}dams`, { type: 'geojson', data: `${base}/dams.geojson` })
    map.addLayer({ id: `${P}dams`, type: 'circle', source: `${P}dams`, paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 6, 1.8, 11, 4], 'circle-color': '#37474F', 'circle-stroke-color': '#FFFFFF', 'circle-stroke-width': 1 } }, before)
  }
  map.addSource(`${P}places`, { type: 'geojson', data: `${base}/water_places.geojson` })
  if (f) {
    if (s.dams) {
      map.addLayer({ id: `${P}dam-labels`, type: 'symbol', source: `${P}dams`, minzoom: 8.8,
        layout: { 'text-field': ['concat', ['get', 'name'], ' dam (', ['to-string', ['get', 'year']], ')'], 'text-font': f, 'text-size': 10.5, 'text-offset': [0, 0.9], 'text-anchor': 'top', 'text-optional': true, 'text-max-width': 9 },
        paint: { 'text-color': '#263238', 'text-halo-color': '#FFFFFF', 'text-halo-width': 1.3 } }, before)
    }
    map.addLayer({ id: `${P}place-labels`, type: 'symbol', source: `${P}places`,
      layout: { 'text-field': ['get', 'name'], 'text-font': f, 'text-size': ['match', ['get', 'kind'], 'city', 12.5, 10.5], 'text-optional': true, 'text-max-width': 8 },
      paint: { 'text-color': s.label, 'text-halo-color': s.halo, 'text-halo-width': 1.4 } }, before)
  }
}

export function removeYearScene(map: maplibregl.Map | null, topic: YearTopic): void {
  if (!alive(map)) return
  removePieces(map, topic.prefix)
}

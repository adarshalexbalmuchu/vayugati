import * as maplibregl from '../../../lib/maplibre'
import { alive } from './geo'

/**
 * Pictures by year, cut into pieces. The shared part of every "before and after" view (Landsat pictures, surface water, and the topics to come): a set
 * of years, and for each year the same pieces (each with its own corners, in Web Mercator, saved as image files). One year of a set is drawn at a time
 * as raster layers over image sources; the pieces that only make sense up close (a 30 m close-up over a 100 m picture) carry a `minzoom`.
 * The files are made by the Earth Engine scripts in ingest/scripts/jharkhand/ee_*.py; the pieces are listed in the topic's manifest.
 */
export type Bbox = [number, number, number, number]
export interface Piece { name: string; bbox: Bbox; minzoom: number }
export interface YearInfo { key: string; label: string; /** One plain sentence, shown when this year is chosen (for example that part of the state has no data that year). */ note?: string }
export interface YearSet {
  /** Prefix of the layer and source ids on a map, like `ctx-ls-`. */
  prefix: string
  /** Where the files are, under the city pack. */
  folder: string
  ext: 'jpg' | 'png'
  resampling: 'linear' | 'nearest'
  pieces: Piece[]
  years: YearInfo[]
  source: string
}

const corners = (b: Bbox): [[number, number], [number, number], [number, number], [number, number]] => [[b[0], b[3]], [b[2], b[3]], [b[2], b[1]], [b[0], b[1]]]

/** Remove the pictures of a set from a map. */
export function removePieces(map: maplibregl.Map | null, prefix: string): void {
  if (!alive(map)) return
  for (const l of map.getStyle()?.layers ?? []) if (l.id.startsWith(prefix)) map.removeLayer(l.id)
  for (const id of Object.keys(map.getStyle()?.sources ?? {})) if (id.startsWith(prefix)) map.removeSource(id)
}

/** Draw one year of a set on a map, under `before` (when that layer exists). Any year of the set drawn before is removed first. */
export function drawPieces(map: maplibregl.Map | null, base: string, set: YearSet, year: string, before?: string): void {
  if (!alive(map)) return
  removePieces(map, set.prefix)
  const anchor = before && map.getLayer(before) ? before : undefined
  for (const p of set.pieces) {
    const id = `${set.prefix}${p.name}`
    map.addSource(id, { type: 'image', url: `${base}/${set.folder}/${p.name}_${year}.${set.ext}`, coordinates: corners(p.bbox) })
    map.addLayer({ id, type: 'raster', source: id, minzoom: p.minzoom, paint: { 'raster-fade-duration': 0, 'raster-resampling': set.resampling } }, anchor)
  }
}

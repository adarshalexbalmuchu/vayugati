import * as maplibregl from '../../../lib/maplibre'
import { alive } from './geo'
import { MASK_DISTRICT } from './ids'

/**
 * Satellite pictures by year, 2016 to 2025: the Sentinel-2 cloudless mosaics of EOX (10 m, one cloud-free picture a year made from that
 * year's images; https://s2maps.eu, "Sentinel-2 cloudless" by EOX IT Services GmbH, contains modified Copernicus Sentinel data, CC BY-NC-SA 4.0).
 * Nothing like it is ready-made for before 2016 (checked 9 Nov 2026). One raster layer per year, one shown at a time (the later year of the comparison).
 */
export const SAT_FIRST = 2016
export const SAT_LAST = 2025
export const SAT_YEARS = Array.from({ length: SAT_LAST - SAT_FIRST + 1 }, (_, i) => SAT_FIRST + i)
export const SAT_CREDIT = 'Sentinel-2 cloudless by EOX IT Services GmbH (contains modified Copernicus Sentinel data), CC BY-NC-SA 4.0'

const id = (y: number) => `ctx-satyear-${y}`
/** The tile address of a year: the 2016 mosaic has no year in its name. */
export const tilesOf = (y: number) => `https://tiles.maps.eox.at/wmts/1.0.0/${y === 2016 ? 's2cloudless_3857' : `s2cloudless-${y}_3857`}/default/g/{z}/{y}/{x}.jpg`

/** Add one hidden layer per year, below the thematic layers. Safe to call again. */
export function addSatYears(map: maplibregl.Map): void {
  if (!alive(map)) return
  const before = map.getLayer('ctx-protected-fill') ? 'ctx-protected-fill' : map.getLayer(MASK_DISTRICT) ? MASK_DISTRICT : undefined
  for (const y of SAT_YEARS) {
    if (map.getLayer(id(y))) continue
    if (!map.getSource(id(y))) map.addSource(id(y), { type: 'raster', tiles: [tilesOf(y)], tileSize: 256, maxzoom: 13, attribution: SAT_CREDIT })
    // opacity 0 draws nothing and loads nothing; the layer is fed tiles by the time it is first needed (see setSatTime)
    map.addLayer({ id: id(y), type: 'raster', source: id(y), paint: { 'raster-opacity': 0, 'raster-fade-duration': 0 } }, before)
  }
}

export function removeSatYears(map: maplibregl.Map | null): void {
  if (!alive(map)) return
  for (const y of SAT_YEARS) {
    if (map.getLayer(id(y))) map.removeLayer(id(y))
    if (map.getSource(id(y))) map.removeSource(id(y))
  }
}

/** Show exactly one year's picture (null: none). Only that year is visible, so only that year's tiles are requested. */
export function showSatYear(map: maplibregl.Map | null, year: number | null): void {
  if (!alive(map)) return
  if (year != null) addSatYears(map)
  for (const y of SAT_YEARS) {
    if (!map.getLayer(id(y))) continue
    const on = y === year
    map.setLayoutProperty(id(y), 'visibility', on ? 'visible' : 'none')
    map.setPaintProperty(id(y), 'raster-opacity', on ? 1 : 0)
  }
}

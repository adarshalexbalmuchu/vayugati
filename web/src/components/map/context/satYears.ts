import * as maplibregl from '../../../lib/maplibre'
import { alive } from './geo'
import { MASK_DISTRICT } from './ids'

/**
 * Satellite pictures by year, 2016 to 2025: the Sentinel-2 cloudless mosaics of EOX (10 m, one cloud-free picture a year made from that
 * year's images; https://s2maps.eu, "Sentinel-2 cloudless" by EOX IT Services GmbH, contains modified Copernicus Sentinel data, CC BY-NC-SA 4.0).
 * Nothing like it is ready-made for before 2016 (checked 9 Nov 2026). One raster layer per year; the time bar fades one year into the next.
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

/** Which two years show at time t, and how much of the later one: t = 2016 is the 2016 picture, 2020.5 is half way from 2020 to 2021, 2025 and later is 2025. */
export function satBlend(t: number): { year: number; next: number; amount: number } {
  const x = Math.min(Math.max(t - SAT_FIRST, 0), SAT_YEARS.length - 1)
  const k = Math.min(Math.floor(x), SAT_YEARS.length - 1)
  return { year: SAT_FIRST + k, next: Math.min(SAT_FIRST + k + 1, SAT_LAST), amount: k >= SAT_YEARS.length - 1 ? 0 : x - k }
}

/** Show the picture of year(t) with the next year fading in over it, and keep the year after that barely visible so its tiles are already
 *  loaded when it is needed. Every other year is hidden, so only two or three pictures are ever requested for the view. */
export function setSatTime(map: maplibregl.Map | null, t: number): void {
  if (!alive(map)) return
  const { year, next, amount } = satBlend(t)
  for (const y of SAT_YEARS) {
    if (!map.getLayer(id(y))) continue
    const shown = y === year || y === next || y === Math.min(next + 1, SAT_LAST)
    map.setLayoutProperty(id(y), 'visibility', shown ? 'visible' : 'none')
    map.setPaintProperty(id(y), 'raster-opacity', y === year ? 1 : y === next ? amount : shown ? 0.004 : 0)
  }
}

/** Switch the whole set on or off without removing it. */
export function showSatYears(map: maplibregl.Map | null, on: boolean, t: number): void {
  if (!alive(map)) return
  if (on) {
    addSatYears(map)
    setSatTime(map, t)
  } else {
    for (const y of SAT_YEARS) if (map.getLayer(id(y))) map.setLayoutProperty(id(y), 'visibility', 'none')
  }
}

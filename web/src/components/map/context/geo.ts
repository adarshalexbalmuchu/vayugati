import * as maplibregl from '../../../lib/maplibre'
import type { Feature, FeatureCollection, Geometry, Polygon, Position } from 'geojson'

export const WORLD_RING: Position[] = [[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]]

export function ringArea(r: Position[]): number {
  let a = 0
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1])
  return a / 2
}

/** The world with `g` cut out, so everything outside `g` can be covered. */
export function maskOutside(g: Geometry): Feature<Polygon> {
  const outers: Position[][] =
    g.type === 'Polygon' ? [g.coordinates[0]] : g.type === 'MultiPolygon' ? g.coordinates.map((p) => p[0]) : []
  // Holes wind opposite to the outer ring (WORLD_RING is counter-clockwise).
  const holes = outers.map((r) => (ringArea(r) > 0 ? r : [...r].reverse()))
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [WORLD_RING, ...holes] } }
}

/** False once map.remove() has run (MapLibre then drops its style, and
 *  getLayer/setFilter throw). React can still hold the old instance for a
 *  render, e.g. on a hot reload or when the page unmounts. */
export function alive(map: maplibregl.Map | null | undefined): map is maplibregl.Map {
  return map != null && (map as unknown as { style?: unknown }).style != null
}

export function bboxOf(g: Geometry): [number, number, number, number] {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity
  const walk = (c: unknown): void => {
    if (Array.isArray(c) && typeof c[0] === 'number') {
      const [x, y] = c as number[]
      if (x < w) w = x
      if (x > e) e = x
      if (y < s) s = y
      if (y > n) n = y
    } else if (Array.isArray(c)) c.forEach(walk)
  }
  if ('coordinates' in g) walk(g.coordinates)
  return [w, s, e, n]
}

/** Which district a point is in (ray casting over the district outlines). */
export function districtAt(fc: FeatureCollection | undefined, lng: number, lat: number): string | null {
  const p = polygonAt(fc, lng, lat)
  return p ? String(p.name ?? '') : null
}

/** The river basin and sub-basin at a point, as one line ("Damodar sub-basin, Ganga basin"). */
export function basinAt(fc: FeatureCollection | undefined, lng: number, lat: number): string | null {
  const p = polygonAt(fc, lng, lat)
  if (!p) return null
  return [p.sub_basin ? `${p.sub_basin} sub-basin` : '', p.basin ? `${p.basin} basin` : ''].filter(Boolean).join(', ') || null
}

/** Properties of the first polygon of a collection that contains the point (ray casting). */
export function polygonAt(fc: FeatureCollection | undefined, lng: number, lat: number): Record<string, unknown> | null {
  if (!fc) return null
  const inRing = (ring: number[][]) => {
    let inside = false
    for (let a = 0, b = ring.length - 1; a < ring.length; b = a++) {
      const [xi, yi] = ring[a]
      const [xj, yj] = ring[b]
      if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside
    }
    return inside
  }
  const inPoly = (poly: number[][][]) => inRing(poly[0]) && !poly.slice(1).some(inRing)
  for (const f of fc.features) {
    const g = f.geometry
    const hit = g.type === 'Polygon' ? inPoly(g.coordinates) : g.type === 'MultiPolygon' ? g.coordinates.some(inPoly) : false
    if (hit) return f.properties ?? {}
  }
  return null
}

/** A font the current style's glyph server has (taken from one of its own
 *  label layers); null if the style has no glyphs, then no labels. */
export function labelFont(map: maplibregl.Map): string[] | null {
  const style = map.getStyle()
  if (!style?.glyphs) return null
  for (const l of style.layers ?? []) {
    const f = (l as { layout?: Record<string, unknown> }).layout?.['text-font']
    if (Array.isArray(f) && f.every((x) => typeof x === 'string')) return f as string[]
  }
  return null
}

/**
 * Town names with a district open. The district cover hides everything outside it (only the open district shows), so a name written below
 * a town near the edge was cut in half. Here each town's name is put on the side of its dot where the whole of it falls inside the
 * district; where no side has room it stays below, as before. The geometry is worked out in screen pixels and redone when the view moves.
 */
import type * as maplibregl from '../../../lib/maplibre'
import type { Geometry } from 'geojson'

export type Anchor = 'top' | 'bottom' | 'left' | 'right' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'
type Point = [number, number]

/** The text's offset from its dot, in ems, for each anchor: "top" means the top of the text is at the dot, so the text sits below. */
export const OFFSETS: Record<Anchor, Point> = {
  top: [0, 0.9], bottom: [0, -0.9], left: [0.8, 0], right: [-0.8, 0],
  'top-left': [0.6, 0.6], 'top-right': [-0.6, 0.6], 'bottom-left': [0.6, -0.6], 'bottom-right': [-0.6, -0.6],
}
const ANCHORS = Object.keys(OFFSETS) as Anchor[]

/** Where the text would be: [left, top, right, bottom] in pixels. */
export function labelBox([x, y]: Point, width: number, height: number, anchor: Anchor, size: number): [number, number, number, number] {
  const [dx, dy] = OFFSETS[anchor].map((v) => v * size)
  const left = anchor.endsWith('left') ? x + dx : anchor.endsWith('right') ? x + dx - width : x - width / 2
  const top = anchor.startsWith('top') ? y + dy : anchor.startsWith('bottom') ? y + dy - height : y - height / 2
  return [left, top, left + width, top + height]
}

function inside([x, y]: Point, rings: Point[][]): boolean {
  let odd = false
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [ax, ay] = ring[i]
      const [bx, by] = ring[j]
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) odd = !odd
    }
  }
  return odd
}

/** Whether the whole box lies within the outline: its edges are inside, and no corner of the outline pokes into it. */
export function boxInside([l, t, r, b]: [number, number, number, number], rings: Point[][]): boolean {
  const step = 4
  for (let x = l; ; x = Math.min(r, x + step)) {
    if (!inside([x, t], rings) || !inside([x, b], rings)) return false
    if (x === r) break
  }
  for (let y = t; ; y = Math.min(b, y + step)) {
    if (!inside([l, y], rings) || !inside([r, y], rings)) return false
    if (y === b) break
  }
  return !rings.some((ring) => ring.some(([x, y]) => x > l && x < r && y > t && y < b))
}

export function chooseAnchor(at: Point, width: number, height: number, size: number, rings: Point[][]): Anchor {
  return ANCHORS.find((a) => boxInside(labelBox(at, width, height, a, size), rings)) ?? 'top'
}

export interface Town { name: string; pop: number; city: boolean; at: Point }

/** About how large MapLibre draws a name: it wraps after ten ems. The few pixels more are its white edge. */
export function labelSize(name: string, size: number): [number, number] {
  const ems = name.length * 0.56
  const lines = Math.max(1, Math.ceil(ems / 10))
  return [Math.min(ems, 10) * size + 4, lines * size * 1.2 + 3]
}

export const TOWN_LABEL_LAYERS = ['ctx-places-label-town', 'ctx-places-label-town2', 'ctx-places-label-town3']

/** Place the town names for the open district; with none open, put them back below their dots. */
export function placeTownLabels(map: maplibregl.Map, towns: Town[], district: Geometry | null): void {
  const rings: Point[][] = []
  if (district?.type === 'Polygon' || district?.type === 'MultiPolygon') {
    const polygons = district.type === 'Polygon' ? [district.coordinates] : district.coordinates
    for (const polygon of polygons) for (const ring of polygon) rings.push(ring.map((c) => { const p = map.project(c as Point); return [p.x, p.y] as Point }))
  }
  const moved = new Map<string, Anchor>()
  if (rings.length) {
    for (const town of towns) {
      const p = map.project(town.at)
      if (!inside([p.x, p.y], rings)) continue
      const size = town.city ? 13 : 11
      const anchor = chooseAnchor([p.x, p.y], ...labelSize(town.name, size), size, rings)
      if (anchor !== 'top') moved.set(`${town.name}|${town.pop}`, anchor)
    }
  }
  // two Census towns can share a name, so a town is known by its name and population
  const which = ['concat', ['get', 'name'], '|', ['to-string', ['coalesce', ['get', 'pop'], 0]]]
  const anchors = moved.size ? ['match', which, ...[...moved].flatMap(([k, a]) => [k, a]), 'top'] : 'top'
  const offsets = moved.size ? ['match', which, ...[...moved].flatMap(([k, a]) => [k, ['literal', OFFSETS[a]]]), ['literal', OFFSETS.top]] : OFFSETS.top
  for (const id of TOWN_LABEL_LAYERS) {
    if (!map.getLayer(id)) continue
    map.setLayoutProperty(id, 'text-anchor', anchors as never)
    map.setLayoutProperty(id, 'text-offset', offsets as never)
  }
}

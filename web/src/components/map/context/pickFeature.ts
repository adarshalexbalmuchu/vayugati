/**
 * What a click or the pointer is "on". A dot a few pixels wide is hard to hit exactly, so a dot or a line close to the pointer counts too, and
 * a name label counts as its dot. Order: a 3D column under the pointer, the nearest dot within reach, a name under the pointer, a line within
 * reach, a mine, plant or brick yard outline under or close to the pointer, then whatever area is under it (district shading last).
 */
import type * as maplibregl from 'maplibre-gl'
import { COLUMN_LAYER_IDS } from './ids'

/** How far from a dot a click may land, in screen pixels (a finger is less exact than a mouse). Lines get half. */
export const REACH_MOUSE = 12
export const REACH_TOUCH = 20

const DISTRICT_FILL = 'ctx-districts-fill'
/** Outlines of single sites. Many are only a few pixels across (a brick yard is about a hectare), so like dots they can be clicked from close by. */
const SITE_AREAS = new Set(['ctx-brickyards', 'ctx-coaloutlines-fill', 'ctx-ironoutlines-fill', 'ctx-coalplantoutlines-fill', 'ctx-steelplantoutlines-fill', 'ctx-cementplantoutlines-fill', 'ctx-planunitoutlines-fill', 'ctx-renewableoutlines-fill'])

/** Name labels, and the dot layer each one stands for (the label and the dot share their data). */
export const LABEL_OF: Record<string, string> = {
  'ctx-places-label-town': 'ctx-places-town',
  'ctx-places-label-town2': 'ctx-places-town',
  'ctx-places-label-town3': 'ctx-places-town',
  'ctx-places-label-village': 'ctx-places-village',
  'ctx-landmarks-label': 'ctx-landmarks',
  'ctx-airmonitors-label': 'ctx-airmonitors',
  'ctx-coalplants-label': 'ctx-coalplants',
  'ctx-coalmines-label': 'ctx-coalmines',
  'ctx-cementplants-label': 'ctx-cementplants',
  'ctx-renewables-label': 'ctx-renewables',
  'ctx-steelplants-label': 'ctx-steelplants',
  'ctx-ironmines-label': 'ctx-ironmines',
  'ctx-dams-label': 'ctx-dams',
}

/**
 * Smaller towns have a dot of size 0 until you zoom in (see 'ctx-places-town' in layers.ts, which these limits must match). They are on the map
 * data but not on the screen, so they must not be picked.
 */
export function townDrawn(population: unknown, zoom: number): boolean {
  const pop = Number(population) || 0
  return zoom >= 9.5 || pop >= (zoom >= 8 ? 30000 : 100000)
}

export interface Picked {
  /** the layer to treat the feature as (a label is reported as its dot's layer) */
  id: string
  feature: maplibregl.MapGeoJSONFeature
}

type PickMap = Pick<maplibregl.Map, 'queryRenderedFeatures' | 'project' | 'getLayer'>

export function pickFeature(
  map: PickMap,
  at: { x: number; y: number },
  layers: string[],
  reach: number,
  /** false for a feature that must not be picked (not drawn at this zoom, or outside the open district) */
  allow: (f: maplibregl.MapGeoJSONFeature) => boolean = () => true,
): Picked | null {
  if (layers.length === 0) return null
  const point: [number, number] = [at.x, at.y]
  const box = (r: number): [[number, number], [number, number]] => [[at.x - r, at.y - r], [at.x + r, at.y + r]]
  const as = (f: maplibregl.MapGeoJSONFeature): Picked => ({ id: f.layer.id, feature: f })

  const exact = map.queryRenderedFeatures(point, { layers }).filter(allow)
  if (exact[0] && COLUMN_LAYER_IDS.includes(exact[0].layer.id)) return as(exact[0])

  const near = map.queryRenderedFeatures(box(reach), { layers }).filter(allow)
  let dot: maplibregl.MapGeoJSONFeature | null = null
  let best = Infinity
  for (const f of [...exact, ...near]) {
    if (f.geometry.type !== 'Point') continue
    const p = map.project(f.geometry.coordinates as [number, number])
    const d = Math.hypot(p.x - at.x, p.y - at.y)
    if (d < best) {
      best = d
      dot = f
    }
  }
  if (dot) return as(dot)

  const labels = Object.keys(LABEL_OF).filter((id) => layers.includes(LABEL_OF[id]) && map.getLayer(id))
  const label = labels.length ? map.queryRenderedFeatures(point, { layers: labels }).filter(allow)[0] : undefined
  if (label) return { id: LABEL_OF[label.layer.id], feature: label }

  const isLine = (f: maplibregl.MapGeoJSONFeature) => f.geometry.type === 'LineString' || f.geometry.type === 'MultiLineString'
  const direct = exact.find((f) => f.layer.id !== DISTRICT_FILL)
  if (direct && isLine(direct)) return as(direct)
  const line = map.queryRenderedFeatures(box(reach / 2), { layers }).filter(allow).find(isLine)
  if (line) return as(line)

  const site = exact.find((f) => SITE_AREAS.has(f.layer.id)) ?? near.find((f) => SITE_AREAS.has(f.layer.id))
  if (site) return as(site)

  // The district shading is drawn above the thematic areas, so it only wins when nothing else is under the pointer.
  const area = direct ?? exact[0]
  return area ? as(area) : null
}

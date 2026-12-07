/**
 * The legend of the 3D slab: what is drawn on THIS slab, and nothing else.
 * Sections, in order: the ground picture, then each map layer that is switched on (its symbols are the map's own, from CONTEXT_LEGEND, because
 * the slab draws those layers with the map's own styles), then the raised markers, the wind streaks and the water trace when they are shown.
 * Pure (no React, no DOM) so it can be tested.
 */
import { CONTEXT_LAYER_DEFS, CONTEXT_LEGEND, CONTEXT_SOURCES, activeSources, type CityContextLayerKey, type CityContextVisibility, type LegendSymbol } from './contextLayers'
import { AERIAL_CREDIT } from './airSceneAerial'

/** Coal outlines are near black on the map; on the slab's dark satellite picture they would not show, so they are drawn bright there. */
export const SLAB_COAL = '#ff8a3d'

export interface LegendItem {
  shape: LegendSymbol['shape'] | 'cube' | 'pin' | 'puff' | 'none'
  color: string
  label: string
}
export interface LegendSection {
  title: string
  items: LegendItem[]
}

export interface LegendInput {
  layers: CityContextVisibility
  /** the layers the slab can show, in the order they are listed */
  keys: CityContextLayerKey[]
  /** the land-cover classes (the layer's own metadata), when loaded */
  landcover: { label: string; color: string }[] | null
  /** 'sharp', a Landsat year such as '2020', or 'colours' */
  ground: string
  no2Year: string | null
  windOn: boolean
  /** a water trace is on the slab */
  traced: boolean
  timeScale: number
}

/** The colours of "Colours by height" (the engine's own ramp), low to high. */
export const HEIGHT_RAMP = 'linear-gradient(90deg,#1f4a40,#3f7a4a,#9a9a52,#b58d5c,#ece6d8)'
export const NO2_RAMP = 'linear-gradient(90deg,black,blue,purple,cyan,green,yellow,red)'

export function slabLegend(i: LegendInput): LegendSection[] {
  const out: LegendSection[] = []

  const ground: LegendItem[] = []
  if (i.ground === 'colours') ground.push({ shape: 'ramp', color: HEIGHT_RAMP, label: 'Ground height, low to high (the colours stretch across this area)' })
  else {
    ground.push({ shape: 'none', color: '', label: i.ground === 'aerial' ? 'Aerial picture (Esri), sharpest when close; dates vary' : i.ground === 'sharp' ? 'Satellite picture: Sentinel-2, 10 m' : `Satellite picture: Landsat ${i.ground}, about 90 m` })
    if (i.no2Year) ground.push({ shape: 'ramp', color: NO2_RAMP, label: `Satellite NO₂ in the whole air column, ${i.no2Year} mean: 0 to 200 µmol/m²` })
  }
  out.push({ title: 'Ground', items: ground })

  for (const k of i.keys) {
    if (!i.layers[k]) continue
    const label = CONTEXT_LAYER_DEFS.find((d) => d.key === k)?.label ?? k
    const items: LegendItem[] =
      k === 'landcover'
        ? (i.landcover ?? []).map((c) => ({ shape: 'area' as const, color: c.color, label: c.label }))
        : CONTEXT_LEGEND[k]
            // on the slab, coal outlines are drawn bright and mines without one are cubes (listed under "Raised on the slab"), not rings
            .filter((s) => !s.only3D && !(k === 'coalmines' && s.shape === 'ring'))
            .map((s) => ({ shape: k === 'watertests' ? ('pin' as const) : s.shape, color: k === 'coalmines' ? SLAB_COAL : s.color, label: s.label }))
    if (items.length > 0) out.push({ title: label, items })
  }

  const raised: LegendItem[] = []
  if (i.layers.coalmines) raised.push({ shape: 'cube', color: '#ff8a3d', label: 'Cube: a coal mine with no mapped outline' })
  if (i.layers.airmonitors) {
    raised.push({ shape: 'pin', color: '#3ee6c5', label: 'Pin: continuous air monitor' })
    raised.push({ shape: 'pin', color: '#ffd166', label: 'Pin: manual station' })
  }
  if (raised.length > 0) out.push({ title: 'Raised on the slab', items: raised })

  if (i.windOn) out.push({ title: 'Wind flow', items: [{ shape: 'puff', color: '#eef2f6', label: `Smoke: drifts the way the regional wind blows (shown ${i.timeScale === 1 ? 'at the speed of that wind' : `about ${i.timeScale} times faster`})` }] })
  if (i.traced) out.push({ title: 'Water trace', items: CONTEXT_LEGEND.waterflow.map((s) => ({ shape: s.shape, color: s.color, label: s.label })) })
  return out
}

export interface SourcesInput {
  layers: CityContextVisibility
  /** 'sharp', a Landsat year such as '2020', or 'colours' */
  ground: string
  no2Year: string | null
  windOn: boolean
  traced: boolean
}

/**
 * Who the data on this slab comes from: only what is drawn now. The ground shape is always there; the ground picture, the NO2 picture,
 * the wind, the water trace and each map layer that is on add their own. Each source is named once.
 */
export function slabSources(i: SourcesInput): string[] {
  const out: string[] = ['FABDEM V1-2, University of Bristol (CC BY-NC-SA 4.0): ground shape']
  if (i.ground === 'sharp') out.push('Contains modified Copernicus Sentinel data (2024–25): ground picture')
  else if (i.ground === 'aerial') out.push(`${AERIAL_CREDIT}: ground picture`)
  else if (i.ground !== 'colours') out.push('USGS Landsat (public domain), via Google Earth Engine, contrast and colour raised a little for display: ground picture')
  if (i.no2Year) out.push(`Contains modified Copernicus Sentinel-5P data (ESA), ${i.no2Year} mean, via Google Earth Engine: satellite NO₂`)
  if (i.windOn) out.push('Open-Meteo regional weather model: wind')
  if (i.traced) out.push(...CONTEXT_SOURCES.waterflow.map((s) => `${s}: water trace`))
  out.push(...activeSources(i.layers))
  return [...new Set(out)]
}

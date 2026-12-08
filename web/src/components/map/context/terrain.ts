import { elevationStops } from '../../../lib/elevationScale'
import * as maplibregl from '../../../lib/maplibre'
import { SATELLITE_MAX_ZOOM, basemapProvider, freeTerrainSource, maptilerKey } from '../../../lib/basemaps'
import type { CityContextVisibility } from '../../../lib/contextLayers'
import { alive, labelFont } from './geo'

/** Default height exaggeration in the district 3D view. Jharkhand's relief
 *  (about 100 to 1,350 m) reads as flat at true scale over a whole district;
 *  the control shows the factor and lets the viewer change it (1x to 6x). */
export const EXAGGERATION_3D = 3
export const CONTOUR_SOURCE = 'ctx-contours'
export const CONTOUR_LINE = 'ctx-contours-line'
export const CONTOUR_LABEL = 'ctx-contours-label'
/** MapView's own terrain source on /map (MapTiler); reused when present. */
export const MAPVIEW_DEM_SOURCE = 'maptiler-terrain-dem'
export const DEM_SOURCE = 'ctx-dem'
/** The same terrain at coarse detail, for Light 3D (a second source, so switching Light never removes the terrain). */
export const DEM_LIGHT_SOURCE = 'ctx-dem-light'
export const HILLSHADE_SOURCE = 'ctx-hillshade-dem'
export const HILLSHADE_LAYER = 'ctx-hillshade'
export const SAT_SOURCE = 'ctx-satellite'
export const SAT_LAYER = 'ctx-satellite'

/** A slow computer or a phone: start with the light 3D. */
export function lowEndDevice(): boolean {
  if (typeof navigator === 'undefined') return false
  const nav = navigator as Navigator & { deviceMemory?: number }
  return (nav.hardwareConcurrency ?? 8) <= 4 || (nav.deviceMemory ?? 8) <= 4 ||
    (typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches)
}

/** Elevation tiles. The model is about 30 m, which zoom 12 tiles already show in full (zoom 13 and 14 would be 4 and 16 times the
 *  requests for the same data); 9 is the coarse tiles Light 3D uses. */
export function demSourceSpec(maxzoom = 12): maplibregl.RasterDEMSourceSpecification {
  const key = basemapProvider() === 'maptiler' ? maptilerKey() : null // otherwise the free terrain, which costs no quota
  if (key) {
    // MapTiler Terrain RGB v2: a global 30 m-class elevation model.
    return { type: 'raster-dem', url: `https://api.maptiler.com/tiles/terrain-rgb-v2/tiles.json?key=${key}`, tileSize: 512, maxzoom }
  }
  // our FABDEM tiles over Jharkhand, AWS Terrain Tiles elsewhere: no key, no quota
  return freeTerrainSource(maxzoom)
}

export const SKY: maplibregl.SkySpecification = {
  'sky-color': '#9CC3E4',
  'horizon-color': '#E9EEF2',
  'fog-color': '#EFECE6',
  'sky-horizon-blend': 0.5,
  'horizon-fog-blend': 0.6,
  'fog-ground-blend': 0.2,
}

/** Satellite imagery and relief are added only while switched on (or while a
 *  district is in 3D, which manages them itself). */
export function applyOnDemand(map: maplibregl.Map, visible: CityContextVisibility) {
  if (!alive(map)) return
  if (visible.satellite) ensureSatellite(map, true)
  else removeSatellite(map)
  if (visible.elevation) ensureElevation(map)
  else removeElevation(map)
  if (visible.relief) ensureRelief(map, !visible.satellite, visible.satellite)
  else removeRelief(map)
}

/** Esri's picture squares are 256 px. On a computer with a fine screen they were stretched to twice their size and looked soft, so
 *  there they are declared 128: the map asks for the next level down (about 3 times the squares). Phones and tablets keep 256, which
 *  spares mobile data. */
export function esriTileSize(): 128 | 256 {
  if (typeof matchMedia !== 'function') return 256
  return window.devicePixelRatio >= 1.5 && !matchMedia('(pointer: coarse)').matches ? 128 : 256
}

/** The credit Esri's own service asks for (its copyrightText, read 8 Dec 2026). */
export const SAT_IMAGERY_CREDIT = 'Imagery: Esri, Vantor, Earthstar Geographics, and the GIS User Community'

/** Satellite imagery under the vector layers: Esri World Imagery, whether or not there is a MapTiler key. Compared on 8 Dec 2026,
 *  MapTiler's satellite pictures were much hazier and softer here, and they used up its free allowance. Esri's terms for a public
 *  site without an account are not confirmed. */
export function ensureSatellite(map: maplibregl.Map, visible = true) {
  if (!alive(map)) return
  if (!map.getSource(SAT_SOURCE)) {
    map.addSource(SAT_SOURCE, { type: 'raster', tiles: ['https://services.arcgisonline.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
      tileSize: esriTileSize(), maxzoom: SATELLITE_MAX_ZOOM, attribution: SAT_IMAGERY_CREDIT })
  }
  if (!map.getLayer(SAT_LAYER)) {
    map.addLayer({ id: SAT_LAYER, type: 'raster', source: SAT_SOURCE,
      paint: { 'raster-saturation': 0.1, 'raster-contrast': 0.12 } }, anchorBelow(map, 'ctx-protected-fill'))
  }
  map.setLayoutProperty(SAT_LAYER, 'visibility', visible ? 'visible' : 'none')
}

export function removeSatellite(map: maplibregl.Map) {
  if (map.getLayer(SAT_LAYER)) map.removeLayer(SAT_LAYER)
  if (map.getSource(SAT_SOURCE)) map.removeSource(SAT_SOURCE)
}

/** Hill shading plus contour lines (with height labels where the style has glyphs). */
export function ensureRelief(map: maplibregl.Map, strong: boolean, onSatellite: boolean) {
  if (!alive(map)) return
  const key = maptilerKey()
  if (!map.getSource(HILLSHADE_SOURCE)) map.addSource(HILLSHADE_SOURCE, demSourceSpec())
  if (!map.getLayer(HILLSHADE_LAYER)) {
    map.addLayer({ id: HILLSHADE_LAYER, type: 'hillshade', source: HILLSHADE_SOURCE, paint: {
      'hillshade-illumination-direction': 315, 'hillshade-shadow-color': '#2B2218',
      'hillshade-highlight-color': '#FFFFFF', 'hillshade-accent-color': '#5C4B3A' } }, anchorBelow(map, 'ctx-protected-fill'))
  }
  map.setPaintProperty(HILLSHADE_LAYER, 'hillshade-exaggeration', strong ? 0.85 : 0.4)
  if (key && !map.getSource(CONTOUR_SOURCE)) {
    map.addSource(CONTOUR_SOURCE, { type: 'vector', url: `https://api.maptiler.com/tiles/contours-v2/tiles.json?key=${key}` })
  }
  if (key && !map.getLayer(CONTOUR_LINE)) {
    // nth_line marks index lines (every 2nd, 5th or 10th); thin lines fade in as you zoom.
    const nth = ['coalesce', ['get', 'nth_line'], 1]
    map.addLayer({ id: CONTOUR_LINE, type: 'line', source: CONTOUR_SOURCE, 'source-layer': 'contour', paint: {
      'line-opacity': ['interpolate', ['linear'], ['zoom'],
        9, ['match', nth, 10, 0.85, 5, 0.6, 0],
        11, ['match', nth, 10, 0.9, 5, 0.75, 0.35],
        13, ['match', nth, 10, 0.9, 5, 0.8, 0.55]] as unknown as maplibregl.ExpressionSpecification,
      'line-width': ['match', nth, 10, 1.3, 5, 0.9, 0.5] as unknown as maplibregl.ExpressionSpecification,
    } }, anchorBelow(map, 'ctx-districts-fill'))
  }
  if (map.getLayer(CONTOUR_LINE)) map.setPaintProperty(CONTOUR_LINE, 'line-color', onSatellite ? '#FFF4DC' : '#6B4F2E')
  const font = labelFont(map)
  if (key && font && !map.getLayer(CONTOUR_LABEL)) {
    map.addLayer({ id: CONTOUR_LABEL, type: 'symbol', source: CONTOUR_SOURCE, 'source-layer': 'contour',
      filter: ['in', ['get', 'nth_line'], ['literal', [5, 10]]],
      layout: { 'symbol-placement': 'line', 'text-field': ['concat', ['to-string', ['get', 'height']], ' m'],
        'text-font': font, 'text-size': 10, 'symbol-spacing': 350 },
      paint: { 'text-color': '#3A2A1A', 'text-halo-color': '#FFFFFF', 'text-halo-width': 1.4 } },
      // under the district cover (a layer added without a position lands on top of it and shows outside the open district)
      map.getLayer('ctx-mask-district') ? 'ctx-mask-district' : undefined)
  }
}

export function removeRelief(map: maplibregl.Map) {
  for (const id of [CONTOUR_LABEL, CONTOUR_LINE, HILLSHADE_LAYER]) if (map.getLayer(id)) map.removeLayer(id)
  for (const id of [CONTOUR_SOURCE, HILLSHADE_SOURCE]) if (map.getSource(id)) map.removeSource(id)
}

export function anchorBelow(map: maplibregl.Map, id: string): string | undefined {
  return map.getLayer(id) ? id : map.getLayer('ctx-districts-fill') ? 'ctx-districts-fill' : undefined
}

// ---- elevation colours -----------------------------------------------------------------------------------------------

const ELEV_SOURCE = 'ctx-elev-dem'
const ELEV_LAYER = 'ctx-elevation'

/** The colour range now shown (metres): the state's, or the open district's. Set by the view control. */
let elevationRange: [number, number] = [50, 780]
export function setElevationRange(lo: number, hi: number): void {
  elevationRange = [lo, hi]
}

function elevationExpression(): maplibregl.ExpressionSpecification {
  const stops = elevationStops(elevationRange[0], elevationRange[1])
  return ['interpolate', ['linear'], ['elevation'], ...stops.flat()] as unknown as maplibregl.ExpressionSpecification
}

/** Height as colour, drawn by the GPU from the elevation tiles, under the vector layers. */
export function ensureElevation(map: maplibregl.Map): void {
  if (!alive(map)) return
  if (!map.getSource(ELEV_SOURCE)) map.addSource(ELEV_SOURCE, demSourceSpec())
  if (!map.getLayer(ELEV_LAYER)) {
    map.addLayer({ id: ELEV_LAYER, type: 'color-relief', source: ELEV_SOURCE,
      paint: { 'color-relief-color': elevationExpression(), 'color-relief-opacity': 0.82 } }, anchorBelow(map, 'ctx-protected-fill'))
  }
}

/** Re-colour the layer after the range changed (a district was opened or closed). */
export function updateElevationColors(map: maplibregl.Map): void {
  if (alive(map) && map.getLayer(ELEV_LAYER)) map.setPaintProperty(ELEV_LAYER, 'color-relief-color', elevationExpression())
}

export function removeElevation(map: maplibregl.Map): void {
  if (map.getLayer(ELEV_LAYER)) map.removeLayer(ELEV_LAYER)
  if (map.getSource(ELEV_SOURCE)) map.removeSource(ELEV_SOURCE)
}

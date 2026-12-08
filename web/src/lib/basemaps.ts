import { TERRAIN_ATTRIBUTION, TERRAIN_MAX_ZOOM, TERRAIN_TILES } from './terrainTiles'
import type { RasterDEMSourceSpecification, StyleSpecification, TransformStyleFunction } from 'maplibre-gl'

/**
 * Basemap style resolution for the Map page (MapTiler-backed, Phase 14).
 *
 * MapTiler was chosen because one API key's hosted style catalog covers all
 * 5 requested looks with real, published style ids - no bespoke style JSON
 * to author or maintain. Unset key -> only Operational Light is available,
 * mapped to a keyless Esri Light Gray basemap (see FALLBACK_STYLE below), so
 * the page keeps working with zero configuration. The other 4 modes are
 * never silently faked - they're visibly disabled.
 */

export type BasemapMode = 'operational-light' | 'operational-dark' | 'satellite-hybrid' | 'terrain' | 'minimal-grey'

export interface BasemapOption {
  mode: BasemapMode
  label: string
  description: string
  /** MapTiler style id (https://api.maptiler.com/maps/{id}/style.json). Null
   *  for the fallback-only Operational Light entry when no key is configured. */
  maptilerStyleId: string
}

/**
 * No-key fallback for Operational Light - Esri's free, keyless "Light Gray
 * Canvas" raster tiles (base + reference/label overlay): a real, widely-used,
 * low-saturation civic/admin basemap, not MapLibre's own public "demo" style
 * (a colourful political atlas, wrong tone for an operations console). No API
 * key of any kind is involved - this is a public tile endpoint, proper
 * attribution included.
 *
 * Previously used CARTO's basemaps.cartocdn.com/light_all - that endpoint now
 * requires an API key and, without one, serves a watermarked "API key
 * required" placeholder tile with an HTTP 200 (so it fails silently instead
 * of erroring). Esri's Canvas/World_Light_Gray_Base + _Reference endpoints
 * were verified to still serve real, unwatermarked tiles without a key.
 */
export const FALLBACK_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    'esri-gray-base': {
      type: 'raster',
      tiles: [
        'https://services.arcgisonline.com/arcgis/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
      ],
      tileSize: 256,
      maxzoom: 16,
      attribution:
        '© <a href="https://www.esri.com">Esri</a>, HERE, Garmin, © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    },
    'esri-gray-reference': {
      type: 'raster',
      tiles: [
        'https://services.arcgisonline.com/arcgis/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
      ],
      tileSize: 256,
      maxzoom: 16,
    },
  },
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': '#F1F5F9' } },
    { id: 'esri-gray-base-layer', type: 'raster', source: 'esri-gray-base' },
    { id: 'esri-gray-reference-layer', type: 'raster', source: 'esri-gray-reference' },
  ],
}

export const BASEMAP_OPTIONS: BasemapOption[] = [
  { mode: 'operational-light', label: 'Operational Light', description: 'Default - most readable for overlays', maptilerStyleId: 'dataviz' },
  { mode: 'operational-dark', label: 'Operational Dark', description: 'Low-glare night operations view', maptilerStyleId: 'dataviz-dark' },
  { mode: 'satellite-hybrid', label: 'Satellite Hybrid', description: 'Evidence review and visual context', maptilerStyleId: 'hybrid' },
  { mode: 'terrain', label: 'Terrain', description: 'Topographic and wind-context analysis', maptilerStyleId: 'outdoor-v2' },
  { mode: 'minimal-grey', label: 'Minimal Grey GIS', description: 'Lowest-noise base for dense overlays', maptilerStyleId: 'backdrop' },
]

export const DEFAULT_BASEMAP_MODE: BasemapMode = 'operational-dark'

const clean = (k: string | undefined): string | null => (k && k.trim().length > 0 ? k.trim() : null)

/** The keys set in the environment, main first, backup (another MapTiler account) second, without repeats. */
function configuredKeys(): string[] {
  const list = [clean(import.meta.env.VITE_MAPTILER_KEY), clean(import.meta.env.VITE_MAPTILER_KEY_BACKUP)]
  return list.filter((k, i): k is string => k != null && list.indexOf(k) === i)
}

/** undefined until chooseMaptilerKey() has run; null once every key was rejected (the keyless basemap is used then). */
let activeKey: string | null | undefined
const KEY_CHOICE = 'vayugati.maptilerKey.v1'

/** The MapTiler key to use now. Before the check has run it is the main key only (the backup is never used unchecked). */
export function maptilerKey(): string | null {
  if (activeKey !== undefined) return activeKey
  return clean(import.meta.env.VITE_MAPTILER_KEY)
}

/** true: accepted. false: MapTiler refused it (401 or 403: quota used up, key suspended or blocked for this address). null: could not tell (offline, slow). */
async function keyAccepted(key: string): Promise<boolean | null> {
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), 4000)
  try {
    const res = await fetch(`https://api.maptiler.com/tiles/v3/tiles.json?key=${encodeURIComponent(key)}`, { signal: ctl.signal, cache: 'no-store' })
    return res.status === 401 || res.status === 403 ? false : true
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

/**
 * MapTiler refused something in the middle of a visit (the key's allowance ran out, or it was suspended). Nothing changes on screen, where a
 * visitor may have things drawn; the saved choice of key is forgotten, so the next page load asks again: the main key, the backup, then the
 * free map. True when a choice was forgotten.
 */
export function noteMaptilerRefusal(error: unknown): boolean {
  const e = error as { status?: unknown; url?: unknown } | null | undefined
  if (!e || (e.status !== 401 && e.status !== 403) || typeof e.url !== 'string' || !e.url.startsWith('https://api.maptiler.com/')) return false
  try {
    if (sessionStorage.getItem(KEY_CHOICE) == null) return false
    sessionStorage.removeItem(KEY_CHOICE)
    return true
  } catch {
    return false // storage blocked: nothing was saved
  }
}

let choosing: Promise<void> | null = null
/** The key check, started once; the map waits for this, the rest of the app does not. */
export function maptilerKeyReady(): Promise<void> {
  return (choosing ??= chooseMaptilerKey())
}
export const maptilerKeyChosen = (): boolean => activeKey !== undefined

/** Run once before the app draws its first map. Uses the first key MapTiler accepts, so when the main key hits its monthly
 *  quota the backup takes over; when every key is refused the map falls back to the keyless basemap instead of going blank.
 *  Checked once per browser tab session (one small request). A key that fails only mid-session is picked up on the next load. */
export async function chooseMaptilerKey(): Promise<void> {
  const keys = configuredKeys()
  if (keys.length === 0) { activeKey = null; return }
  try {
    const saved = sessionStorage.getItem(KEY_CHOICE)
    if (saved === 'none') { activeKey = null; return }
    if (saved && keys.includes(saved)) { activeKey = saved; return }
  } catch { /* storage blocked: check again */ }
  let chosen: string | null = null
  for (const key of keys) {
    const ok = await keyAccepted(key)
    if (ok !== false) { chosen = key; break } // accepted, or could not tell (offline): keep it and let the map try
  }
  activeKey = chosen
  try { sessionStorage.setItem(KEY_CHOICE, chosen ?? 'none') } catch { /* optional */ }
}

/** Whether a given mode can actually be selected right now - only
 *  Operational Light works without a configured API key. */
export function isBasemapAvailable(mode: BasemapMode): boolean {
  if (openFreeMapStyle(mode)) return true
  if (mode === 'operational-light') return true
  return maptilerKey() != null
}

/** Which service draws the map.
 *  "smart" (the default): MapTiler's street maps and contour lines, which are the parts where its quality matters (satellite pictures are Esri's, see terrain.ts),
 *  while everything that only costs requests goes elsewhere: terrain heights (hill shading, colours, 3D) come from the free source
 *  below (no key, no quota), the map style's own hill shading is re-pointed to the same free
 *  tiles, hidden street tiles are not fetched under satellite imagery, and satellite stops at zoom 18. When MapTiler refuses every key
 *  the street map falls back to OpenFreeMap instead of the grey Esri canvas.
 *  "free": OpenFreeMap street map and the free terrain, MapTiler only for contours (smallest quota use, plainer street map).
 *  "maptiler": everything from MapTiler, as before the trial (the most requests). */
export type BasemapProvider = 'smart' | 'free' | 'maptiler'
export function basemapProvider(): BasemapProvider {
  const v = import.meta.env.VITE_BASEMAP_PROVIDER
  return v === 'maptiler' || v === 'free' ? v : 'smart'
}

/** The free elevation source (Terrarium encoding, no key, no quota): our own FABDEM tiles over Jharkhand and its surroundings, AWS
 *  Terrain Tiles elsewhere (lib/terrainTiles.ts). 256 px tiles; zoom 12 shows the whole 30 m model. */
export function freeTerrainSource(maxzoom = TERRAIN_MAX_ZOOM): RasterDEMSourceSpecification {
  return {
    type: 'raster-dem',
    tiles: [TERRAIN_TILES],
    encoding: 'terrarium',
    tileSize: 256,
    maxzoom,
    attribution: TERRAIN_ATTRIBUTION,
  }
}

/** Satellite imagery is real photographs up to about zoom 17 or 18 in most of India; deeper levels are the same pixels enlarged,
 *  at 4 times the requests per zoom step. */
export const SATELLITE_MAX_ZOOM = 18

/** Marks a layer as part of the map style (as opposed to a layer the app adds), so the app can tell them apart. */
export const BASEMAP_LAYER_FLAG = 'vg:basemap'

/** Applied to every style the app loads (MapLibre `transformStyle`, kept for later setStyle calls): tags the style's own layers and,
 *  with the smart provider, re-points MapTiler's terrain-height source (used by its hill shading) to the free terrain tiles and caps
 *  MapTiler satellite imagery at SATELLITE_MAX_ZOOM. Pure: returns a changed copy, never edits the style it was given. */
export const prepareStyle: TransformStyleFunction = (_previous, next) => {
  const sources = { ...next.sources }
  if (basemapProvider() === 'smart') {
    for (const [id, src] of Object.entries(sources)) {
      const url = (src as { url?: string }).url ?? ''
      if (src.type === 'raster-dem' && /terrain-rgb/.test(url)) sources[id] = freeTerrainSource()
      else if (src.type === 'raster' && /tiles\/satellite/.test(url)) sources[id] = { ...src, maxzoom: SATELLITE_MAX_ZOOM }
    }
  }
  const layers = next.layers.map((l) => ({ ...l, metadata: { ...(l.metadata as object | undefined), [BASEMAP_LAYER_FLAG]: true } }))
  return { ...next, sources, layers }
}

const OPEN_FREE_MAP_STYLES: Partial<Record<BasemapMode, string>> = {
  'operational-light': 'positron', 'operational-dark': 'dark', terrain: 'liberty', 'minimal-grey': 'positron',
}
/** The OpenFreeMap style address for a look, or null when that look needs satellite imagery or the provider is MapTiler. */
export function openFreeMapStyle(mode: BasemapMode): string | null {
  const name = OPEN_FREE_MAP_STYLES[mode]
  const p = basemapProvider()
  // "smart" uses OpenFreeMap only when no MapTiler key is accepted (instead of the grey Esri canvas)
  const use = p === 'free' || (p === 'smart' && maptilerKey() == null)
  return use && name ? `https://tiles.openfreemap.org/styles/${name}` : null
}

/** The style to hand to maplibregl.Map for a given mode - a MapTiler style
 *  URL when a key is configured, otherwise the keyless CARTO fallback
 *  (defensive - callers should gate on isBasemapAvailable first). */
export function resolveStyleUrl(mode: BasemapMode): string | StyleSpecification {
  const free = openFreeMapStyle(mode)
  if (free) return free
  const key = maptilerKey()
  if (key == null) return FALLBACK_STYLE
  const option = BASEMAP_OPTIONS.find((o) => o.mode === mode) ?? BASEMAP_OPTIONS[0]
  return `https://api.maptiler.com/maps/${option.maptilerStyleId}/style.json?key=${key}`
}

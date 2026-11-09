import * as maplibregl from '../../../lib/maplibre'
import { alive } from './geo'
import { drawPieces, removePieces, type YearSet } from './yearPics'
import { MASK_DISTRICT } from './ids'
import { SAT_CREDIT, SAT_FIRST, SAT_LAST, SAT_YEARS, showSatYear, tilesOf } from './satYears'

/**
 * Landsat pictures of Jharkhand for 2000, 2005, 2010, 2015, 2020 and 2025: USGS Landsat 5, 7, 8 and 9, 30 m, public domain, made on Google Earth Engine
 * (ingest/scripts/jharkhand/ee_landsat.py). Each is the median of the cloud-free pixels of one dry season (1 Nov of the year before to 31 Mar), stretched alike for every year.
 * The whole state at 100 m (a 3 x 3 grid) and 30 m close-ups of four mining areas, which draw over it from zoom 8.5. Saved as image files in Web Mercator,
 * so they are placed by their corners.
 *
 * A "picture" in the comparison is named by a key: `ls2005` is the Landsat picture of 2005, `s2016` is the Sentinel-2 cloudless picture of 2016.
 */
export interface LandsatMeta {
  periods: { key: string; label: string }[]
  /** The whole state, in pieces (a 3 x 3 grid, 100 m): drawn at every zoom. */
  base: { name: string; bbox: [number, number, number, number]; size: [number, number] }[]
  areas: Record<string, { label: string; bbox: [number, number, number, number]; size: [number, number] }>
  source: string
}
export interface PicOption { key: string; label: string; group: string }

export const LANDSAT_CREDIT = 'Landsat 5, 7, 8 and 9 (USGS, public domain), dry-season pictures made on Google Earth Engine'
const PREFIX = 'ctx-ls-'
let meta: LandsatMeta | null = null
let root = ''

export async function loadLandsat(base: string): Promise<LandsatMeta | null> {
  if (meta && root === base) return meta
  try {
    const r = await fetch(`${base}/landsat.json`)
    if (!r.ok) return null
    const m = (await r.json()) as LandsatMeta
    if (!m.periods?.length || !m.base?.length) return null
    meta = m
    root = base
    return m
  } catch {
    return null
  }
}

export const isLandsat = (pic: string) => pic.startsWith('ls')
/** The Sentinel-2 year of a picture (Landsat pictures are periods, see `periodOf`). */
export const picYear = (pic: string) => Number(pic.slice(1))
/** The Landsat year of a picture, like `2005`. */
export const periodOf = (pic: string) => pic.slice(2)
export const picLabel = (pic: string) => (isLandsat(pic) ? periodOf(pic) : String(picYear(pic)))
/** What the two pictures come from, in a sentence (shown under the dividing line's bar). */
export const picSource = (a: string, b: string) => {
  const kinds = new Set([a, b].map((p) => (isLandsat(p) ? 'ls' : 's')))
  if (kinds.size === 2) return `${LANDSAT_CREDIT}; ${SAT_CREDIT}. The two come from different satellites, so colours differ a little: look at shapes (pits, clearings, roads), not at tone.`
  return kinds.has('ls')
    ? `${LANDSAT_CREDIT}. Each blends one dry season (November to March) into one picture. Older years come from older satellites, so colours differ a little: look at shapes (pits, clearings, roads), not at tone. Every year is stretched to the screen the same way, a little brighter than Earth Engine's default, which changes how the pictures look and not what is in them.`
    : `${SAT_CREDIT}.`
}

/** The pictures to choose from: Landsat when it is built, then the sharper Sentinel-2 years. */
export function picOptions(): PicOption[] {
  const out: PicOption[] = []
  for (const p of meta?.periods ?? []) out.push({ key: `ls${p.key}`, label: p.label, group: 'Landsat (30 m), every five years' })
  // the sharper Sentinel-2 pictures: not every year, five years apart is enough to see change
  for (const y of [SAT_FIRST, 2020, SAT_LAST]) out.push({ key: `s${y}`, label: String(y), group: 'Sentinel-2 (10 m), a sharper look from 2016' })
  return out
}

/** The Landsat manifest, as a set of pictures by year: the state in nine 100 m pieces at every zoom, and the 30 m close-ups from zoom 8.5. */
function landsatSet(m: LandsatMeta): YearSet {
  return {
    prefix: PREFIX, folder: 'landsat', ext: 'jpg', resampling: 'linear', source: m.source,
    years: m.periods.map((p) => ({ key: p.key, label: p.label })),
    pieces: [...m.base.map((b) => ({ name: b.name, bbox: b.bbox, minzoom: 0 })), ...Object.entries(m.areas).map(([name, a]) => ({ name, bbox: a.bbox, minzoom: 8.5 }))],
  }
}

/** Remove every Landsat picture from a map. */
export function removeLandsat(map: maplibregl.Map | null): void {
  removePieces(map, PREFIX)
}

/** Draw one year of Landsat on a map: the state pieces, and the close-ups over them from zoom 8.5. `before` is the layer they go under. */
export function addLandsat(map: maplibregl.Map | null, period: string, before?: string): void {
  if (!meta) return
  drawPieces(map, root, landsatSet(meta), period, before)
}

/** Show exactly one picture on a map (null: none): Landsat or Sentinel-2, whichever the key names. */
export function showPic(map: maplibregl.Map | null, pic: string | null): void {
  if (!alive(map)) return
  if (pic && isLandsat(pic)) {
    showSatYear(map, null)
    addLandsat(map, periodOf(pic), map.getLayer('ctx-protected-fill') ? 'ctx-protected-fill' : map.getLayer(MASK_DISTRICT) ? MASK_DISTRICT : undefined)
  } else {
    removeLandsat(map)
    showSatYear(map, pic ? picYear(pic) : null)
  }
}

export { SAT_YEARS, tilesOf }

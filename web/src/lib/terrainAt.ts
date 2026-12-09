/**
 * What the ground is like at a point: how steep it is, which way it faces, and its height. The steepness and the facing are read from the two
 * map pictures made by ingest/scripts/jharkhand/terrain_slope_aspect.py (the classes are the colours of the pictures, so the map and the card
 * can never disagree); the height comes from the same elevation tiles as the 3D view. All of it is from the FABDEM elevation model: an estimate.
 */
import { fetchTerrainTile, TERRAIN_PROTOCOL, TERRAIN_MAX_ZOOM } from './terrainTiles'

/** FAO Guidelines for soil description (2006), Table 7, with the four flattest classes combined (see the ingest script). */
export const SLOPE_NAMES = ['Flat to very gently sloping', 'Gently sloping', 'Sloping', 'Strongly sloping', 'Moderately steep', 'Steep', 'Very steep'] as const
export const SLOPE_RANGES = ['under 2 %', '2 to 5 %', '5 to 10 %', '10 to 15 %', '15 to 30 %', '30 to 60 %', 'over 60 %'] as const
export const ASPECT_NAMES = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'] as const
const NONE = 255

export interface TerrainFrame { west: number; east: number; north: number; south: number; w: number; h: number }
export interface TerrainGrid extends TerrainFrame { slope: Uint8Array; aspect: Uint8Array }
export interface Ground {
  /** index into SLOPE_NAMES, or null when the point is outside the picture */
  slope: number | null
  /** index into ASPECT_NAMES; null on ground under 2 % slope, where no direction is given */
  aspect: number | null
  /** metres above sea level (FABDEM), or null if the tile could not be read */
  heightM: number | null
}

const mercY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))

/** The pixel of a picture on `frame` (its rows are equal steps in Web Mercator) that holds a point, or null outside it. */
export function pixelOf(f: TerrainFrame, lng: number, lat: number): { x: number; y: number } | null {
  if (lng < f.west || lng >= f.east || lat > f.north || lat <= f.south) return null
  const x = Math.floor(((lng - f.west) / (f.east - f.west)) * f.w)
  const y = Math.floor(((mercY(f.north) - mercY(lat)) / (mercY(f.north) - mercY(f.south))) * f.h)
  return { x: Math.min(f.w - 1, x), y: Math.min(f.h - 1, y) }
}

export function classesAt(g: TerrainGrid, lng: number, lat: number): { slope: number | null; aspect: number | null } {
  const p = pixelOf(g, lng, lat)
  if (!p) return { slope: null, aspect: null }
  const i = p.y * g.w + p.x
  return { slope: g.slope[i] === NONE ? null : g.slope[i], aspect: g.aspect[i] === NONE ? null : g.aspect[i] }
}

/** Terrarium encoding: metres = R * 256 + G + B / 256 - 32768. */
export const heightFromTerrarium = (r: number, g: number, b: number): number => r * 256 + g + b / 256 - 32768

const hexKey = (hex: string) => (parseInt(hex.slice(1, 3), 16) << 16) | (parseInt(hex.slice(3, 5), 16) << 8) | parseInt(hex.slice(5, 7), 16)

interface RasterEntry { image: string; size: [number, number]; legend: { color: string }[] }
interface RastersMeta { coordinates: [[number, number], [number, number], [number, number], [number, number]]; terrain_slope?: RasterEntry; terrain_aspect?: RasterEntry }

async function pixels(url: string): Promise<{ data: Uint8ClampedArray; w: number; h: number }> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${url}: ${res.status}`)
  const bmp = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none' })
  const c = document.createElement('canvas')
  c.width = bmp.width
  c.height = bmp.height
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(bmp, 0, 0)
  return { data: ctx.getImageData(0, 0, bmp.width, bmp.height).data, w: bmp.width, h: bmp.height }
}

/** One class number per pixel: the picture's colours are matched to its own legend, in order; a transparent pixel is NONE. */
async function classGrid(base: string, e: RasterEntry): Promise<Uint8Array> {
  const key = new Map(e.legend.map((l, i) => [hexKey(l.color), i]))
  const { data, w, h } = await pixels(`${base}/${e.image}`)
  const out = new Uint8Array(w * h).fill(NONE)
  for (let i = 0; i < w * h; i++) {
    if (data[i * 4 + 3] < 128) continue
    const k = key.get((data[i * 4] << 16) | (data[i * 4 + 1] << 8) | data[i * 4 + 2])
    if (k != null) out[i] = k
  }
  return out
}

const gridCache = new Map<string, Promise<TerrainGrid | null>>()
/** The two pictures as grids of classes (about 4 MB downloaded, once). Null if they cannot be had. */
export function loadTerrainGrid(base: string): Promise<TerrainGrid | null> {
  let p = gridCache.get(base)
  if (!p) {
    p = (async () => {
      const meta = (await (await fetch(`${base}/rasters.json`)).json()) as RastersMeta
      const s = meta.terrain_slope
      const a = meta.terrain_aspect
      if (!s || !a) return null
      const [[west, north], [east], [, south]] = meta.coordinates
      const [slope, aspect] = await Promise.all([classGrid(base, s), classGrid(base, a)])
      return { west, east, north, south, w: s.size[0], h: s.size[1], slope, aspect }
    })().catch(() => null)
    gridCache.set(base, p)
  }
  return p
}

/** The height at a point from the elevation tile of the finest zoom we hold, in metres (FABDEM, about 30 m). */
export async function heightAt(lng: number, lat: number): Promise<number | null> {
  try {
    const z = TERRAIN_MAX_ZOOM
    const n = 2 ** z
    const fx = ((lng + 180) / 360) * n
    const fy = ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n
    const [x, y] = [Math.floor(fx), Math.floor(fy)]
    const buf = await fetchTerrainTile(`${TERRAIN_PROTOCOL}://${z}/${x}/${y}`)
    const bmp = await createImageBitmap(new Blob([buf]), { colorSpaceConversion: 'none' })
    const c = document.createElement('canvas')
    c.width = bmp.width
    c.height = bmp.height
    const ctx = c.getContext('2d', { willReadFrequently: true })!
    ctx.drawImage(bmp, 0, 0)
    const px = Math.min(bmp.width - 1, Math.floor((fx - x) * bmp.width))
    const py = Math.min(bmp.height - 1, Math.floor((fy - y) * bmp.height))
    const d = ctx.getImageData(px, py, 1, 1).data
    return Math.round(heightFromTerrarium(d[0], d[1], d[2]))
  } catch {
    return null
  }
}

/** Steepness, facing and height at a point; null when nothing could be read at all. */
export async function groundAt(base: string, lng: number, lat: number): Promise<Ground | null> {
  const [grid, heightM] = await Promise.all([loadTerrainGrid(base), heightAt(lng, lat)])
  const c = grid ? classesAt(grid, lng, lat) : { slope: null, aspect: null }
  if (c.slope == null && heightM == null) return null
  return { slope: c.slope, aspect: c.aspect, heightM }
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** Words for a reading: "Gently sloping (2 to 5 %), faces south-west". Ground under 2 % has no direction. */
export function groundWords(g: Ground): { steep: string; facing: string; height: string } {
  const steep = g.slope == null ? 'Not listed' : `${SLOPE_NAMES[g.slope]}`
  const range = g.slope == null ? '' : SLOPE_RANGES[g.slope]
  const facing = g.slope == null ? '' : g.aspect == null ? `slope ${range}, no clear direction` : `${range}, faces ${ASPECT_NAMES[g.aspect]}`
  return { steep, facing: cap(facing), height: g.heightM == null ? 'Not listed' : `about ${g.heightM.toLocaleString('en-IN')} m` }
}

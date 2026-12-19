/**
 * Which elevation tile to load. Over Jharkhand, Odisha and their surroundings the map uses its own tiles, made from FABDEM (the same model as the
 * 3D slab) by ingest/scripts/jharkhand/terrain_tiles.py, because the free global tiles carry errors there that show as cones and holes.
 * Elsewhere, and if one of our tiles cannot be fetched, the global AWS Terrain Tiles are used. Both are Terrarium encoded.
 * TERRAIN_BOXES and the zooms must be the same as in that script.
 */
import { SCENE_BASE } from './airSceneData'

/** The squares we have tiles for, each [west, south, east, north]: around Jharkhand and around Odisha. */
export const TERRAIN_BOXES = [[83, 21, 88, 26], [81, 17, 88, 23]] as const
export const TERRAIN_MIN_ZOOM = 5
export const TERRAIN_MAX_ZOOM = 12

/** The address MapLibre asks for; lib/maplibre.ts answers it with `fetchTerrainTile`. */
export const TERRAIN_PROTOCOL = 'vgdem'
export const TERRAIN_TILES = `${TERRAIN_PROTOCOL}://{z}/{x}/{y}`

export const TERRAIN_CREDIT = 'FABDEM (Univ. of Bristol, CC BY-NC-SA 4.0)'
export const TERRAIN_ATTRIBUTION = `Elevation: ${TERRAIN_CREDIT}; AWS Terrain Tiles elsewhere`

/** The columns and rows of the tiles of a zoom level that overlap one square: [first, one past the last]. */
export function terrainTileRange(z: number, [w, s, e, n]: readonly [number, number, number, number]): { x: [number, number]; y: [number, number] } {
  const col = (lon: number) => ((lon + 180) / 360) * 2 ** z
  const row = (lat: number) => ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * 2 ** z
  return { x: [Math.floor(col(w)), Math.ceil(col(e))], y: [Math.floor(row(n)), Math.ceil(row(s))] }
}

export function isOwnTile(z: number, x: number, y: number): boolean {
  if (z < TERRAIN_MIN_ZOOM || z > TERRAIN_MAX_ZOOM) return false
  return TERRAIN_BOXES.some((box) => {
    const r = terrainTileRange(z, box)
    return x >= r.x[0] && x < r.x[1] && y >= r.y[0] && y < r.y[1]
  })
}

export const globalTileUrl = (z: number, x: number, y: number) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`

/** The address of a tile: ours where we have one. */
export const terrainTileUrl = (z: number, x: number, y: number) => (isOwnTile(z, x, y) ? `${SCENE_BASE}terrain/${z}/${x}/${y}.webp` : globalTileUrl(z, x, y))

/** The tile's bytes. One of ours that cannot be fetched is replaced by the global tile, so the ground never goes missing. */
export async function fetchTerrainTile(address: string, signal?: AbortSignal): Promise<ArrayBuffer> {
  const m = /^[a-z]+:\/\/(\d+)\/(\d+)\/(\d+)$/.exec(address)
  if (!m) throw new Error(`not a terrain tile address: ${address}`)
  const [z, x, y] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const get = async (url: string) => {
    const r = await fetch(url, { signal })
    if (!r.ok) throw new Error(`${url}: ${r.status}`)
    return r.arrayBuffer()
  }
  if (!isOwnTile(z, x, y)) return get(globalTileUrl(z, x, y))
  try {
    return await get(terrainTileUrl(z, x, y))
  } catch (error) {
    if (signal?.aborted) throw error
    return get(globalTileUrl(z, x, y))
  }
}

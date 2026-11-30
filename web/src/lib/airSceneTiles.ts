/**
 * A round (or any) piece of ground built in the browser from the 30 m ground tiles (ingest/scripts/jharkhand/air_scene_tiles.py).
 * A tile is a 0.1 degree square of 360 x 360 source cells (each 1/3600 degree), Int16 decimetres, row 0 = north. Nothing is resampled:
 * a cell is the source's own cell, and when a circle is big the cells are block-averaged so the box has at most maxCells.
 */
import type { TerrainMeta } from './airScene'

export interface TileIndex {
  originLon: number
  originLat: number
  stepDeg: number
  cells: number
  tiles: string[] // "row_col", row 0 northernmost
}

export type Box = { west: number; south: number; east: number; north: number }

const PAD = 0.004 // degrees of ground kept around the circle, as for the district files
export const MAX_CELLS = 2_000_000

/** The box around a circle of radius km (the circle's own box plus PAD). */
export function circleBox(lat: number, lon: number, km: number): Box {
  const dlat = km / 110.574
  const dlon = km / (111.32 * Math.cos((lat * Math.PI) / 180))
  return { west: lon - dlon - PAD, south: lat - dlat - PAD, east: lon + dlon + PAD, north: lat + dlat + PAD }
}

/** The ground box of a drawn shape, with the same margin as a circle's. */
export function ringBox(ring: [number, number][]): Box {
  const lons = ring.map((p) => p[0])
  const lats = ring.map((p) => p[1])
  return { west: Math.min(...lons) - PAD, south: Math.min(...lats) - PAD, east: Math.max(...lons) + PAD, north: Math.max(...lats) + PAD }
}

/** Source cell ranges (global column and row indices, inclusive) whose centres lie inside the box. */
function cellRange(ix: TileIndex, b: Box): { gx0: number; gx1: number; gy0: number; gy1: number } {
  const px = ix.stepDeg / ix.cells
  return {
    gx0: Math.ceil((b.west - ix.originLon) / px - 0.5),
    gx1: Math.floor((b.east - ix.originLon) / px - 0.5),
    gy0: Math.ceil((ix.originLat - b.north) / px - 0.5),
    gy1: Math.floor((ix.originLat - b.south) / px - 0.5),
  }
}

/** The tile names ("row_col") the box needs. */
export function tilesNeeded(ix: TileIndex, b: Box): string[] {
  const { gx0, gx1, gy0, gy1 } = cellRange(ix, b)
  const out: string[] = []
  for (let r = Math.floor(gy0 / ix.cells); r <= Math.floor(gy1 / ix.cells); r++) {
    for (let c = Math.floor(gx0 / ix.cells); c <= Math.floor(gx1 / ix.cells); c++) out.push(`${r}_${c}`)
  }
  return out
}

/** Join the tiles (name -> cells) into one height file for the box, in the same form as the district files: Int16 decimetres and its TerrainMeta. */
export function assembleGround(ix: TileIndex, tiles: Map<string, Int16Array>, b: Box, maxCells = MAX_CELLS): { meta: TerrainMeta; bin: ArrayBuffer } {
  const { gx0, gx1, gy0, gy1 } = cellRange(ix, b)
  const n = ix.cells
  const px = ix.stepDeg / n
  const wCells = gx1 - gx0 + 1
  const hCells = gy1 - gy0 + 1
  if (wCells < 2 || hCells < 2) throw new Error('that area is too small')
  const block = Math.max(1, Math.ceil(Math.sqrt((wCells * hCells) / maxCells)))
  const cols = Math.floor(wCells / block)
  const rows = Math.floor(hCells / block)
  const out = new Int16Array(cols * rows)
  const cell = (gx: number, gy: number): number => {
    const t = tiles.get(`${Math.floor(gy / n)}_${Math.floor(gx / n)}`)
    if (!t) throw new Error('ground data is missing there')
    return t[(gy - Math.floor(gy / n) * n) * n + (gx - Math.floor(gx / n) * n)]
  }
  let lo = Infinity
  let hi = -Infinity
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      let s = 0
      for (let y = 0; y < block; y++) for (let x = 0; x < block; x++) s += cell(gx0 + i * block + x, gy0 + j * block + y)
      const v = Math.round(s / (block * block))
      out[j * cols + i] = v
      if (v < lo) lo = v
      if (v > hi) hi = v
    }
  }
  // grid points are the cell (or block) centres, so the box is the span of the centres
  const lon = (i: number): number => ix.originLon + (gx0 + (i + 0.5) * block) * px
  const lat = (j: number): number => ix.originLat - (gy0 + (j + 0.5) * block) * px
  const midLat = (lat(0) + lat(rows - 1)) / 2
  const meta: TerrainMeta = {
    west: lon(0),
    east: lon(cols - 1),
    north: lat(0),
    south: lat(rows - 1),
    cols,
    rows,
    minM: lo / 10,
    maxM: hi / 10,
    cellM: Math.round(block * px * 111320 * Math.cos((midLat * Math.PI) / 180)),
  }
  return { meta, bin: out.buffer }
}

/**
 * "Follow water" for the 3D slab: from a point on the ground, where its water comes from (the upstream catchment) and where it goes
 * (the downstream path). It uses the same flow grid and the same functions as the map's "Follow water" (lib/hydro.ts, built offline from
 * FABDEM by ingest/scripts/jharkhand/hydrology.py), so both give the same answer for the same point. A terrain-based estimate: it does not
 * know dams, canals, pumping or drains. River names are India-WRIS (the authority); the computation only supplies the geometry.
 */
import { cellOf, followDownstream, isFlat, loadHydro, lngLatOf, snapToStream, upstreamOf, type HydroGrid } from './hydro'
import { loadRivers, nearestRiver } from '../components/map/waterTool'

export type LonLat = [number, number]

/** Where the flow grid and the river names live (public files of the site). */
export const HYDRO_BASE = '/city-packs/jharkhand'

export interface Catchment {
  /** 1 where a cell's water reaches the point; one byte a cell, rows north to south, for the rows and columns in `bounds`. */
  mask: Uint8Array
  bounds: { r0: number; r1: number; c0: number; c1: number }
  west: number
  north: number
  cellDeg: number
}

/** Is this place on land whose water reaches the traced point (inside the catchment)? */
export function catchmentContains(c: Catchment, lng: number, lat: number): boolean {
  const k = Math.floor((lng - c.west) / c.cellDeg) - c.bounds.c0
  const r = Math.floor((c.north - lat) / c.cellDeg) - c.bounds.r0
  const w = c.bounds.c1 - c.bounds.c0 + 1
  const h = c.bounds.r1 - c.bounds.r0 + 1
  return r >= 0 && k >= 0 && r < h && k < w && c.mask[r * w + k] === 1
}

export interface WaterTrace {
  /** The point the trace starts from (the click, moved onto a stream next to it when there is one). */
  start: LonLat
  snapped: boolean
  /** Downstream from the start, until the water leaves the mapped grid or reaches a low point with no outflow. */
  path: LonLat[]
  /** Stretches of the path on very flat ground, where the direction is less certain. */
  flat: LonLat[][]
  catchment: Catchment
  /** Area upstream of the point, km2, inside the mapped grid. */
  areaKm2: number
  /** The catchment reaches the edge of the grid, or was cut short: the real area is larger. */
  areaIsLowerBound: boolean
  rivers: string[]
  nearRiver: string | null
}

const cellM = (g: HydroGrid) => g.meta.cellDeg * 110540

/** How many grid cells a click may be moved to land on a stream: about 12 screen pixels, between 3 and 25 cells (the map's rule). */
export function snapCells(g: HydroGrid, metresPerPixel: number): number {
  return Math.max(3, Math.min(25, Math.round((12 * metresPerPixel) / cellM(g))))
}

export async function traceWater(lng: number, lat: number, metresPerPixel: number, base = HYDRO_BASE): Promise<WaterTrace | { error: string }> {
  const grid = await loadHydro(base)
  const cell = cellOf(grid, lng, lat)
  if (!cell) return { error: 'That point is outside the mapped flow grid.' }
  const s = snapToStream(grid, cell.r, cell.c, snapCells(grid, metresPerPixel))
  const up = upstreamOf(grid, s.r, s.c)
  const down = followDownstream(grid, s.r, s.c)
  const path: LonLat[] = down.cells.map((c) => lngLatOf(grid, c.r, c.c))
  const flat: LonLat[][] = []
  if (grid.flat) {
    let run: LonLat[] = []
    for (let i = 1; i < path.length; i++) {
      if (isFlat(grid, down.cells[i - 1].r, down.cells[i - 1].c)) {
        if (run.length === 0) run.push(path[i - 1])
        run.push(path[i])
      } else if (run.length) {
        flat.push(run)
        run = []
      }
    }
    if (run.length) flat.push(run)
  }
  const start = lngLatOf(grid, s.r, s.c)
  const segs = await loadRivers(base)
  const rivers: string[] = []
  for (let i = 0; i < path.length; i += 6) {
    const n = nearestRiver(segs, path[i][0], path[i][1], 400)
    if (n && rivers[rivers.length - 1] !== n) rivers.push(n)
  }
  return {
    start,
    snapped: s.snapped,
    path: path.length > 1 ? path : [start, start],
    flat,
    catchment: { mask: up.mask, bounds: up.bounds, west: grid.meta.west, north: grid.meta.north, cellDeg: grid.meta.cellDeg },
    areaKm2: up.areaKm2,
    areaIsLowerBound: up.touchesEdge || up.truncated,
    rivers,
    nearRiver: nearestRiver(segs, start[0], start[1], 400),
  }
}

/**
 * The catchment as a picture of the slab's box (north at the top), for the engine to lay over the ground: a pale blue wash, with a stronger
 * edge. Only cells inside the box are drawn, so the part of a catchment that lies beyond the cropped area is simply not shown.
 */
export function paintCatchment(c: Catchment, box: { west: number; east: number; south: number; north: number }): HTMLCanvasElement | null {
  const wDeg = box.east - box.west
  const hDeg = box.north - box.south
  const scale = Math.min(1, 2048 / Math.max(wDeg, hDeg) / (1 / c.cellDeg))
  const W = Math.max(2, Math.round((wDeg / c.cellDeg) * scale))
  const H = Math.max(2, Math.round((hDeg / c.cellDeg) * scale))
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const img = ctx.createImageData(W, H)
  const w = c.bounds.c1 - c.bounds.c0 + 1
  const h = c.bounds.r1 - c.bounds.r0 + 1
  const inCatch = (r: number, k: number) => r >= 0 && k >= 0 && r < h && k < w && c.mask[r * w + k] === 1
  for (let py = 0; py < H; py++) {
    const lat = box.north - ((py + 0.5) / H) * hDeg
    const r = Math.floor((c.north - lat) / c.cellDeg) - c.bounds.r0
    if (r < -1 || r > h) continue
    for (let px = 0; px < W; px++) {
      const lon = box.west + ((px + 0.5) / W) * wDeg
      const k = Math.floor((lon - c.west) / c.cellDeg) - c.bounds.c0
      if (!inCatch(r, k)) continue
      const edge = !inCatch(r - 1, k) || !inCatch(r + 1, k) || !inCatch(r, k - 1) || !inCatch(r, k + 1)
      const i = (py * W + px) * 4
      img.data[i] = 37
      img.data[i + 1] = 99
      img.data[i + 2] = 235
      img.data[i + 3] = edge ? 235 : 95
    }
  }
  ctx.putImageData(img, 0, 0)
  return canvas
}

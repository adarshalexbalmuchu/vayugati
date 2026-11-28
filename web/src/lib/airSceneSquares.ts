/**
 * Buildings and trees for a whole district, in squares of about 1 km that are fetched around the point looked at and then kept.
 * The files are made by ingest/scripts/jharkhand/slab_objects.py (layout described there). A square that has arrived stays drawn while the
 * view is anywhere near it; only squares far from the view are dropped, and only once many are held.
 */
import * as THREE from 'three'
import { fromScene, toScene, type TerrainGrid } from './airScene'
import { isPhone, loadAerial } from './airSceneAerial'
import { ObjectKit, ObjectsLayer, type SlabObjects } from './airSceneObjects'

export interface SquareIndex {
  name: string
  year: number
  squaresPerDeg: number
  treeCols: number
  treeRows: number
  sources: string[]
  /** "i_j" of every square that has a file */
  squares: string[]
}

/** Squares whose nearest edge is within this of the point looked at are fetched... */
export const LOAD_M = 900
/** ...when the camera is this close to it */
export const WITHIN_M = 4500
/** squares held; beyond this, the ones farthest from the view (and past KEEP_M) are dropped */
const KEEP = 24
const KEEP_M = 2500
const AT_ONCE = 2
/** on a phone: fewer squares of houses and trees, and smaller roof pictures */
const PHONE = { load: 600, keep: 12, roofSide: 512 }
/** an area no wider than this (a circle of up to 2 km radius) is small enough to load all of it, however far the camera is */
const WHOLE_UP_TO_M = 5000

type Box = [number, number, number, number] // west, south, east, north

export function squareBox(key: string, perDeg: number): Box {
  const [i, j] = key.split('_').map(Number)
  return [i / perDeg, j / perDeg, (i + 1) / perDeg, (j + 1) / perDeg]
}

/** The listed squares within reach metres of a point, nearest first. */
export function squaresNear(listed: Set<string>, perDeg: number, lon: number, lat: number, reach: number): string[] {
  const kx = 111320 * Math.cos((lat * Math.PI) / 180)
  const ky = 110574
  const ci = Math.floor(lon * perDeg)
  const cj = Math.floor(lat * perDeg)
  const di = Math.ceil((reach / kx) * perDeg)
  const dj = Math.ceil((reach / ky) * perDeg)
  const out: { key: string; near: number; mid: number }[] = []
  for (let i = ci - di; i <= ci + di; i++) {
    for (let j = cj - dj; j <= cj + dj; j++) {
      const key = `${i}_${j}`
      if (!listed.has(key)) continue
      const [w, s, e, n] = squareBox(key, perDeg)
      const near = Math.hypot(Math.max(w - lon, 0, lon - e) * kx, Math.max(s - lat, 0, lat - n) * ky)
      if (near <= reach) out.push({ key, near, mid: Math.hypot(((w + e) / 2 - lon) * kx, ((s + n) / 2 - lat) * ky) })
    }
  }
  return out.sort((a, b) => a.near - b.near || a.mid - b.mid).map((s) => s.key)
}

export interface Square {
  buildings: SlabObjects['buildings']
  /** canopy height in metres by cell, 0 = none, south row first */
  cells: Uint8Array
}

/** Read one square's file, already unpacked. */
export function decodeSquare(data: ArrayBuffer, key: string, index: Pick<SquareIndex, 'squaresPerDeg' | 'treeCols' | 'treeRows'>): Square {
  const view = new DataView(data)
  if (data.byteLength < 8 || String.fromCharCode(...new Uint8Array(data, 0, 4)) !== 'SQ01') throw new Error(`square ${key}: not a square file`)
  const n = view.getUint32(4, true)
  const heightsAt = 8
  const countsAt = heightsAt + 2 * n
  let points = 0
  for (let b = 0; b < n; b++) points += view.getUint8(countsAt + b)
  const stepsAt = countsAt + n
  const cellsAt = stepsAt + 4 * points
  const cells = index.treeCols * index.treeRows
  if (data.byteLength !== cellsAt + cells) throw new Error(`square ${key}: file is the wrong length`)
  const [i, j] = key.split('_').map(Number)
  let x = Math.round((i * 1e6) / index.squaresPerDeg)
  let y = Math.round((j * 1e6) / index.squaresPerDeg)
  const buildings: Square['buildings'] = []
  let at = stepsAt
  for (let b = 0; b < n; b++) {
    const ring: number[] = []
    for (let p = view.getUint8(countsAt + b); p > 0; p--, at += 4) {
      x += view.getInt16(at, true)
      y += view.getInt16(at + 2, true)
      ring.push(x / 1e6, y / 1e6)
    }
    buildings.push([view.getUint16(heightsAt + 2 * b, true) / 10, ring])
  }
  return { buildings, cells: new Uint8Array(data, cellsAt, cells) }
}

/**
 * Tree shapes from the canopy cells: one a cell, except that where all four cells of a 2 x 2 group have canopy they get one wider tree.
 * Thick forest would otherwise need more shapes than a laptop can draw, and its crowns merge anyway.
 */
export function treesFromCells(cells: Uint8Array, key: string, index: Pick<SquareIndex, 'squaresPerDeg' | 'treeCols' | 'treeRows'>): SlabObjects['trees'] {
  const { treeCols: cols, treeRows: rows } = index
  const [w, s, e, n] = squareBox(key, index.squaresPerDeg)
  const lon = (col: number) => w + (col / cols) * (e - w)
  const lat = (row: number) => s + (row / rows) * (n - s)
  const out: SlabObjects['trees'] = []
  for (let r = 0; r < rows; r += 2) {
    for (let c = 0; c < cols; c += 2) {
      const group = [[r, c], [r, c + 1], [r + 1, c], [r + 1, c + 1]].filter(([y, x]) => y < rows && x < cols)
      const planted = group.filter(([y, x]) => cells[y * cols + x] > 0)
      if (planted.length === 4) {
        const heights = planted.map(([y, x]) => cells[y * cols + x]).sort((a, b) => a - b)
        out.push([lon(c + 1), lat(r + 1), (heights[1] + heights[2]) / 2, 1.7])
      } else {
        for (const [y, x] of planted) out.push([lon(x + 0.5), lat(y + 0.5), cells[y * cols + x], 1])
      }
    }
  }
  return out
}

/** The file's bytes, unpacked if they arrive still gzipped (a server may or may not unpack them on the way). */
export async function unpack(data: ArrayBuffer): Promise<ArrayBuffer> {
  const head = new Uint8Array(data, 0, Math.min(2, data.byteLength))
  if (head[0] !== 0x1f || head[1] !== 0x8b) return data
  return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}

interface Held { layer: ObjectsLayer | null; x: number; z: number }

export class SquareObjects {
  private held = new Map<string, Held>()
  private loading = new Set<string>()
  private failed = new Map<string, number>()
  private listed: Set<string>
  private kit = new ObjectKit()
  private phone = isPhone()
  private show = { buildings: true, trees: true }
  private exag = 1
  private disposed = false

  constructor(
    private scene: THREE.Scene,
    private grid: TerrainGrid,
    private index: SquareIndex,
    private base: string,
    private inside: (lon: number, lat: number) => boolean,
    private onChange: () => void,
  ) {
    this.listed = new Set(index.squares)
  }

  /** Squares drawn and buildings in them, for tests and measuring. */
  stats(): { squares: number; loading: number; buildings: number; trees: number } {
    const out = { squares: 0, loading: this.loading.size, buildings: 0, trees: 0 }
    for (const h of this.held.values()) {
      if (!h.layer) continue
      out.squares++
      out.buildings += h.layer.count.buildings
      out.trees += h.layer.count.trees
    }
    return out
  }

  /** Fetch what is missing around the point looked at (scene x, z), and give each square the trees that suit its distance. */
  update(x: number, z: number, distance: number, camera: THREE.Vector3): void {
    if (this.disposed) return
    if (this.whole) this.fetch(0, 0, Math.hypot(this.grid.widthM, this.grid.depthM) / 2, camera)
    else if (distance < WITHIN_M) this.fetch(x, z, this.phone ? PHONE.load : LOAD_M, camera)
    for (const h of this.held.values()) h.layer?.update(camera)
  }

  private get whole(): boolean {
    return Math.max(this.grid.widthM, this.grid.depthM) <= WHOLE_UP_TO_M
  }

  private fetch(x: number, z: number, reach: number, camera: THREE.Vector3): void {
    const { lon, lat } = fromScene(this.grid.meta, x, z)
    for (const key of squaresNear(this.listed, this.index.squaresPerDeg, lon, lat, reach)) {
      if (this.loading.size >= AT_ONCE) break
      if (!this.held.has(key) && !this.loading.has(key) && (this.failed.get(key) ?? 0) < 3) void this.load(key, camera)
    }
  }

  private async load(key: string, camera: THREE.Vector3): Promise<void> {
    this.loading.add(key)
    try {
      const res = await window.fetch(`${this.base}${key}.bin`)
      if (!res.ok) throw new Error(`square ${key}: ${res.status}`)
      const square = decodeSquare(await unpack(await res.arrayBuffer()), key, this.index)
      if (this.disposed) return
      const box = squareBox(key, this.index.squaresPerDeg)
      const trees = treesFromCells(square.cells, key, this.index).filter(([lon, lat]) => this.inside(lon, lat))
      const buildings = square.buildings.filter(([, ring]) => this.inside(ring[0], ring[1]))
      const mid = toScene(this.grid.meta, (box[0] + box[2]) / 2, (box[1] + box[3]) / 2)
      if (buildings.length === 0 && trees.length === 0) {
        this.held.set(key, { layer: null, x: mid.x, z: mid.z })
        return
      }
      const layer = new ObjectsLayer(this.scene, this.grid, box, { buildings, trees }, this.kit)
      layer.place(this.exag)
      layer.setVisible('buildings', this.show.buildings)
      layer.setVisible('trees', this.show.trees)
      layer.update(camera)
      this.held.set(key, { layer, x: mid.x, z: mid.z })
      if (!this.whole) this.trim(camera)
      this.onChange()
      // roof and tree colours follow when this square's piece of the aerial picture is in
      void loadAerial(box, this.phone ? PHONE.roofSide : 1024)
        .then((canvas) => {
          if (this.disposed || this.held.get(key)?.layer !== layer) return
          layer.dress(canvas)
          this.onChange()
        })
        .catch(() => {})
    } catch (e) {
      this.failed.set(key, (this.failed.get(key) ?? 0) + 1)
      console.warn(e)
    } finally {
      this.loading.delete(key)
      if (!this.disposed) this.onChange() // so that the next square is asked for
    }
  }

  private trim(camera: THREE.Vector3): void {
    const drawn = [...this.held]
      .filter(([, h]) => h.layer)
      .map(([key, h]) => ({ key, h, far: Math.hypot(h.x - camera.x, h.z - camera.z) }))
      .sort((a, b) => b.far - a.far)
    let over = drawn.length - (this.phone ? PHONE.keep : KEEP)
    for (const d of drawn) {
      if (over <= 0 || d.far < KEEP_M) break
      d.h.layer!.dispose()
      this.held.delete(d.key)
      over--
    }
  }

  place(exag: number): void {
    this.exag = exag
    for (const h of this.held.values()) h.layer?.place(exag)
  }

  setVisible(kind: 'buildings' | 'trees', on: boolean): void {
    this.show[kind] = on
    for (const h of this.held.values()) h.layer?.setVisible(kind, on)
  }

  dispose(): void {
    this.disposed = true
    for (const h of this.held.values()) h.layer?.dispose()
    this.held.clear()
    this.kit.dispose()
  }
}

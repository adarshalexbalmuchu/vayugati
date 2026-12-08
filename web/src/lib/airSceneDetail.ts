/**
 * Sharper ground where the view is. The whole area wears one aerial picture, which is coarse over a district (about 35 m a pixel). On top of
 * it the ground is divided into fixed squares (map tiles), each with its own finer picture, at three levels: the closer the view, the finer
 * the level fetched, and the coarser ones stay underneath to fill the distance. Squares that have arrived are kept, so ground that has
 * sharpened does not turn soft again when the view moves.
 */
import * as THREE from 'three'
import { fromScene, imageUV, toScene, type TerrainGrid } from './airScene'
import { isPhone, loadTile, tileAt } from './airSceneAerial'

/**
 * Coarsest first. A square is one map tile at `zoom`, its picture the 4 x 4 tiles two zooms finer: about 9 m, 2 m and 0.55 m a pixel.
 * `within`: fetched when the view is this close (twice as far on a computer, for the two finer levels). `keep`: squares held before the
 * longest unused is dropped.
 */
export const LEVELS = [
  { zoom: 12, within: 30000, keep: 12 },
  { zoom: 14, within: 5600, keep: 16 },
  { zoom: 16, within: 1400, keep: 24 },
]
/** finer tiles making up one square, across and down: [on a computer, on a phone] and how many zooms finer they are */
const SPLIT = { full: { across: 4, finer: 2 }, phone: { across: 2, finer: 1 } }
/** above the ground it lies on, to be drawn over it */
const LIFT_M = 0.15
const AT_ONCE = 2
/** on a phone: only the nine squares round the view at each level, as picture memory is small there */
const KEEP_ON_PHONE = 9

type Box = [number, number, number, number] // west, south, east, north

/** The box in degrees of one square (numbered like a map tile at its zoom). */
export function cellBox(x: number, y: number, zoom = 16): Box {
  const n = 2 ** zoom
  const lon = (i: number) => (i / n) * 360 - 180
  const lat = (j: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * j) / n))) * 180) / Math.PI
  return [lon(x), lat(y + 1), lon(x + 1), lat(y)]
}

/** The squares around a point, the one holding it first, then the nearest. */
export function cellsAround(lon: number, lat: number, zoom = 16): { x: number; y: number }[] {
  const c = tileAt(lon, lat, zoom)
  const out: { x: number; y: number }[] = []
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) out.push({ x: Math.floor(c.x) + dx, y: Math.floor(c.y) + dy })
  const far = (t: { x: number; y: number }) => Math.hypot(t.x + 0.5 - c.x, t.y + 0.5 - c.y)
  return out.sort((a, b) => far(a) - far(b))
}

type P = [number, number, number] // x, height, z

/** The part of a flat polygon on one side of a line x = at (axis 0) or z = at (axis 2). */
function cut(poly: P[], axis: 0 | 2, at: number, keepAbove: boolean): P[] {
  const out: P[] = []
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    const inA = keepAbove ? a[axis] >= at : a[axis] <= at
    const inB = keepAbove ? b[axis] >= at : b[axis] <= at
    if (inA) out.push(a)
    if (inA !== inB) {
      const f = (at - a[axis]) / (b[axis] - a[axis])
      out.push([a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1]), a[2] + f * (b[2] - a[2])])
    }
  }
  return out
}

/**
 * The ground mesh's own triangles inside a rectangle of the scene, cut off at its edges: a piece that lies exactly on the ground as drawn,
 * so nothing of the ground can show through it. Returned as triangle corners, three after three.
 */
export function groundPatch(grid: TerrainGrid, x0: number, z0: number, x1: number, z1: number): P[] {
  const { cols, rows } = grid.meta
  const dx = grid.widthM / (cols - 1)
  const dz = grid.depthM / (rows - 1)
  const corner = (c: number, r: number): P => [c * dx - grid.widthM / 2, grid.h[r * cols + c], r * dz - grid.depthM / 2]
  const out: P[] = []
  const first = (v: number, size: number, step: number, n: number) => Math.min(n - 2, Math.max(0, Math.floor((v + size / 2) / step)))
  for (let r = first(z0, grid.depthM, dz, rows); r <= first(z1, grid.depthM, dz, rows); r++) {
    for (let c = first(x0, grid.widthM, dx, cols); c <= first(x1, grid.widthM, dx, cols); c++) {
      const a = corner(c, r)
      const b = corner(c + 1, r)
      const d = corner(c, r + 1)
      const e = corner(c + 1, r + 1)
      for (const tri of [[a, d, b], [b, d, e]] as P[][]) {
        const poly = cut(cut(cut(cut(tri, 0, x0, true), 0, x1, false), 2, z0, true), 2, z1, false)
        for (let i = 2; i < poly.length; i++) out.push(poly[0], poly[i - 1], poly[i])
      }
    }
  }
  return out
}

interface Cell {
  level: number
  /** null: nothing to draw there (outside the area) */
  mesh: THREE.Mesh | null
  used: number
}

export class SharpGround {
  private cells = new Map<string, Cell>()
  private loading = new Set<string>()
  private failed = new Map<string, number>()
  private visible = true
  private clock = 0
  private disposed = false
  private phone = isPhone()

  constructor(
    private world: THREE.Group,
    private grid: TerrainGrid,
    private inside: (x: number, z: number) => boolean,
    private anisotropy: number,
    private onChange: () => void,
  ) {}

  /** Fetch what is missing around the point looked at (scene x, z), seen from this far. */
  update(x: number, z: number, distance: number): void {
    if (this.disposed) return
    const { lon, lat } = fromScene(this.grid.meta, x, z)
    this.clock++
    LEVELS.forEach((level, n) => {
      if (distance > level.within * (n > 0 && !this.phone ? 2 : 1)) return
      for (const c of cellsAround(lon, lat, level.zoom)) {
        const key = `${level.zoom}_${c.x}_${c.y}`
        const have = this.cells.get(key)
        if (have) have.used = this.clock
        else if (!this.loading.has(key) && (this.failed.get(key) ?? 0) < 3 && [...this.loading].filter((k) => k.startsWith(`${level.zoom}_`)).length < AT_ONCE) void this.load(key, n, c.x, c.y)
      }
    })
  }

  setVisible(on: boolean): void {
    this.visible = on
    for (const c of this.cells.values()) if (c.mesh) c.mesh.visible = on
  }

  private async load(key: string, level: number, cx: number, cy: number): Promise<void> {
    this.loading.add(key)
    const { zoom } = LEVELS[level]
    try {
      const geometry = this.shape(cellBox(cx, cy, zoom))
      if (!geometry) {
        this.cells.set(key, { level, mesh: null, used: this.clock })
        return
      }
      const canvas = document.createElement('canvas')
      const { across, finer } = this.phone ? SPLIT.phone : SPLIT.full
      canvas.width = 256 * across
      canvas.height = 256 * across
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      const jobs: Promise<boolean>[] = []
      for (let i = 0; i < across; i++) {
        for (let j = 0; j < across; j++) {
          // a tile that does not arrive is left clear, so the coarser picture under it shows
          jobs.push(loadTile(zoom + finer, cx * across + i, cy * across + j).then((img) => {
            if (img) ctx.drawImage(img, i * 256, j * 256, 256, 256)
            return img != null
          }))
        }
      }
      const got = await Promise.all(jobs)
      if (this.disposed || !got.some(Boolean)) {
        geometry.dispose()
        this.failed.set(key, (this.failed.get(key) ?? 0) + 1)
        return
      }
      const texture = new THREE.CanvasTexture(canvas)
      texture.colorSpace = THREE.SRGBColorSpace
      texture.anisotropy = this.anisotropy
      const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
        map: texture, color: new THREE.Color(1.45, 1.45, 1.45), roughness: 1, metalness: 0,
        transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -0.5, polygonOffsetUnits: -2,
      }))
      mesh.receiveShadow = true
      mesh.renderOrder = 0.3 + level * 0.01 // finer over coarser, all under the data layers laid on the ground
      mesh.visible = this.visible
      this.world.add(mesh)
      this.cells.set(key, { level, mesh, used: this.clock })
      this.trim(level)
    } finally {
      this.loading.delete(key)
      if (!this.disposed) this.onChange() // so that it is drawn, and the next square asked for
    }
  }

  /** The square as a piece of ground in true heights (it goes inside the stretched world); null if it is wholly outside the area. */
  private shape(box: Box): THREE.BufferGeometry | null {
    const nw = toScene(this.grid.meta, box[0], box[3])
    const se = toScene(this.grid.meta, box[2], box[1])
    const corners = groundPatch(this.grid, nw.x, nw.z, se.x, se.z)
    const pos: number[] = []
    const uv: number[] = []
    for (let i = 0; i + 2 < corners.length; i += 3) {
      const tri = [corners[i], corners[i + 1], corners[i + 2]]
      if (!tri.every(([x, , z]) => this.inside(x, z))) continue
      for (const [x, y, z] of tri) {
        const { lon, lat } = fromScene(this.grid.meta, x, z)
        const at = imageUV(box, lon, lat)
        pos.push(x, y + LIFT_M, z)
        uv.push(at.u, at.v)
      }
    }
    if (pos.length === 0) return null
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    geo.computeVertexNormals()
    return geo
  }

  private trim(level: number): void {
    const drawn = [...this.cells].filter(([, c]) => c.mesh && c.level === level).sort((a, b) => a[1].used - b[1].used)
    for (const [key, c] of drawn.slice(0, Math.max(0, drawn.length - (this.phone ? KEEP_ON_PHONE : LEVELS[level].keep)))) {
      this.drop(c.mesh!)
      this.cells.delete(key)
    }
  }

  private drop(mesh: THREE.Mesh): void {
    this.world.remove(mesh)
    mesh.geometry.dispose()
    const m = mesh.material as THREE.MeshStandardMaterial
    m.map?.dispose()
    m.dispose()
  }

  dispose(): void {
    this.disposed = true
    for (const c of this.cells.values()) if (c.mesh) this.drop(c.mesh)
    this.cells.clear()
  }
}

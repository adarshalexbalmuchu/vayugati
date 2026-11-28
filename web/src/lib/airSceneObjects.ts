/**
 * Buildings and tree canopy on the 3D slab, drawn so that a laptop can keep up:
 *  - cut into square blocks, so that blocks outside the view are not drawn;
 *  - near trees have a trunk and a crown of several clumps, far ones a single clump of the same size, colour and leaves. Which one a block
 *    gets depends only on how far it is (never on whether the view is moving), and changes far enough away to be hardly seen.
 * They are not stretched with the ground: the vertical stretch moves where they stand, never how tall they are.
 */
import * as THREE from 'three'
import { fromScene, imageUV, surfaceAt, toScene, type TerrainGrid } from './airScene'
import { CROWNS, crownGeometry, farCrownGeometry, leafTexture, treeShape, trunkGeometry } from './airSceneTrees'

/** Buildings (height in metres, 0 = no height known, drawn flat; outline as lon, lat, lon, lat...) and tree shapes (lon, lat, height, width: 1 = one cell). */
export interface SlabObjects {
  buildings: [number, number[]][]
  trees: [number, number, number, number][]
}

const TREE_BLOCK_M = 160
const BUILDING_BLOCK_M = 800
/** a block closer to the camera than this gets the near trees, and keeps them until farther than NEAR_OUT_M (so it does not flicker) */
export const NEAR_IN_M = 520
export const NEAR_OUT_M = 620

export function nearNow(was: boolean, distance: number): boolean {
  return distance < (was ? NEAR_OUT_M : NEAR_IN_M)
}

interface Solid { mesh: THREE.Mesh; ground: Float32Array; rise: Float32Array }
interface TreeBlock {
  /** the block's middle on the ground (true height, not stretched) */
  x: number
  y: number
  z: number
  ids: number[]
  near: boolean
  far: THREE.InstancedMesh
  trunks: THREE.InstancedMesh
  crowns: THREE.InstancedMesh[]
}

const noise = (i: number, a: number, b: number) => Math.abs(Math.sin(i * a) * b) % 1

/** Which square block a point falls in. */
export function blockKey(x: number, z: number, size: number): string {
  return `${Math.floor(x / size)}_${Math.floor(z / size)}`
}

/** The shapes, leaves and materials every square of buildings and trees shares. */
export class ObjectKit {
  readonly leaves = leafTexture()
  readonly leafy = new THREE.MeshStandardMaterial({ map: this.leaves, vertexColors: true, roughness: 1, metalness: 0 })
  readonly bark = new THREE.MeshStandardMaterial({ color: '#6b5239', roughness: 1 })
  readonly walls = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, side: THREE.DoubleSide, flatShading: true })
  readonly roofs = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, side: THREE.DoubleSide, flatShading: true })
  readonly farCrown = farCrownGeometry()
  readonly trunk = trunkGeometry()
  readonly crowns = CROWNS.map((c) => crownGeometry(c.seed, c.wide, c.tall))

  dispose(): void {
    for (const g of [this.farCrown, this.trunk, ...this.crowns]) g.dispose()
    for (const m of [this.leafy, this.bark, this.walls, this.roofs]) m.dispose()
    this.leaves.dispose()
  }
}

export class ObjectsLayer {
  readonly count: { buildings: number; trees: number }
  private walls: Solid[] = []
  private roofs: Solid[] = []
  private blocks: TreeBlock[] = []
  /** x, ground, z, height, width of every tree */
  private at = new Float32Array(0)
  /** each roof: which vertices are its own, and a few spots on it to read its colour from the aerial picture */
  private roofSpots: { roof: number; start: number; count: number; at: [number, number][] }[] = []
  private show = { buildings: true, trees: true }
  private exag = 1

  /** bbox: the ground the aerial picture given to dress() covers */
  constructor(private scene: THREE.Scene, private grid: TerrainGrid, private bbox: [number, number, number, number], o: SlabObjects, private kit: ObjectKit) {
    this.count = { buildings: o.buildings.length, trees: o.trees.length }
    this.buildBuildings(o.buildings)
    this.buildTrees(o.trees)
  }

  private buildBuildings(list: SlabObjects['buildings']): void {
    const g = this.grid
    type Part = { pos: number[]; col: number[]; ground: number[]; rise: number[] }
    type Block = { walls: Part; roofs: Part; spots: { start: number; count: number; at: [number, number][] }[] }
    const empty = (): Part => ({ pos: [], col: [], ground: [], rise: [] })
    const blocks = new Map<string, Block>()
    // three off-whites very close together: enough to tell one block from the next, claiming nothing about its real colour
    const tones = ['#eee9dd', '#e6e1d6', '#f3efe5'].map((t) => new THREE.Color(t))
    const roofTone = new THREE.Color('#cfc9bc')
    const flatTone = new THREE.Color('#9b958a')
    let n = 0
    for (const [height, ll] of list) {
      const pts: THREE.Vector2[] = []
      const at: [number, number][] = []
      for (let i = 0; i + 1 < ll.length; i += 2) {
        const p = toScene(g.meta, ll[i], ll[i + 1])
        pts.push(new THREE.Vector2(p.x, p.z))
        at.push([ll[i], ll[i + 1]])
      }
      if (pts.length < 3) continue
      if (!THREE.ShapeUtils.isClockWise(pts)) { pts.reverse(); at.reverse() } // so that every wall faces outwards
      const key = blockKey(pts[0].x, pts[0].y, BUILDING_BLOCK_M)
      let block = blocks.get(key)
      if (!block) blocks.set(key, (block = { walls: empty(), roofs: empty(), spots: [] }))
      const base = Math.min(...pts.map((p) => surfaceAt(g, p.x, p.y)))
      const up = height > 0 ? height : 0.4
      const tone = tones[Math.floor(noise(n++, 91.7, 5821.3) * tones.length)]
      if (height > 0) {
        const w = block.walls
        const point = (x: number, rise: number, z: number) => {
          w.pos.push(x, 0, z)
          const shade = rise === 0 ? 0.72 : 1 // darker towards the foot, as light is between buildings
          w.col.push(tone.r * shade, tone.g * shade, tone.b * shade)
          w.ground.push(base)
          w.rise.push(rise)
        }
        for (let i = 0; i < pts.length; i++) {
          const a = pts[i]
          const b = pts[(i + 1) % pts.length]
          point(a.x, 0, a.y); point(b.x, up, b.y); point(b.x, 0, b.y)
          point(a.x, 0, a.y); point(a.x, up, a.y); point(b.x, up, b.y)
        }
      }
      const r = block.roofs
      const start = r.pos.length / 3
      const c = height > 0 ? roofTone : flatTone
      for (const tri of THREE.ShapeUtils.triangulateShape(pts, [])) {
        for (const k of tri) {
          r.pos.push(pts[k].x, 0, pts[k].y)
          r.col.push(c.r, c.g, c.b)
          r.ground.push(base)
          r.rise.push(up)
        }
      }
      if (height > 0) {
        const mid: [number, number] = [at.reduce((t, p) => t + p[0], 0) / at.length, at.reduce((t, p) => t + p[1], 0) / at.length]
        const spots: [number, number][] = [mid, ...at.slice(0, 6).map((p): [number, number] => [(p[0] + mid[0]) / 2, (p[1] + mid[1]) / 2])]
        block.spots.push({ start, count: r.pos.length / 3 - start, at: spots })
      }
    }
    const solid = (d: Part, mat: THREE.Material): Solid => {
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(d.pos), 3))
      geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(d.col), 3))
      const mesh = new THREE.Mesh(geo, mat)
      mesh.castShadow = true
      mesh.receiveShadow = true
      this.scene.add(mesh)
      return { mesh, ground: new Float32Array(d.ground), rise: new Float32Array(d.rise) }
    }
    for (const b of blocks.values()) {
      if (b.walls.pos.length > 0) this.walls.push(solid(b.walls, this.kit.walls))
      if (b.roofs.pos.length > 0) {
        for (const spot of b.spots) this.roofSpots.push({ roof: this.roofs.length, ...spot })
        this.roofs.push(solid(b.roofs, this.kit.roofs))
      }
    }
  }

  private buildTrees(list: SlabObjects['trees']): void {
    if (list.length === 0) return
    const g = this.grid
    this.at = new Float32Array(list.length * 5)
    const byBlock = new Map<string, number[]>()
    list.forEach(([lon, lat, h, wide], i) => {
      const p = toScene(g.meta, lon, lat)
      // a small, repeatable shift, so the canopy does not look like a printed grid
      const x = p.x + (noise(i, 12.9898, 43758.5453) - 0.5) * 4.8 * wide
      const z = p.z + (noise(i, 78.233, 24634.6345) - 0.5) * 4.8 * wide
      this.at.set([x, surfaceAt(g, x, z), z, h, wide], i * 5)
      const key = blockKey(x, z, TREE_BLOCK_M)
      const ids = byBlock.get(key)
      if (ids) ids.push(i)
      else byBlock.set(key, [i])
    })
    const { leafy, bark, farCrown, trunk, crowns } = this.kit
    const start = new THREE.Color('#5f8a3c')
    const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, n: number, tinted: boolean) => {
      const m = new THREE.InstancedMesh(geo, mat, n)
      if (tinted) for (let i = 0; i < n; i++) m.setColorAt(i, start)
      this.scene.add(m)
      return m
    }
    for (const ids of byBlock.values()) {
      const kinds = ids.map((i) => this.kind(i))
      const mid = ids.reduce((s, i) => ({ x: s.x + this.at[i * 5], y: s.y + this.at[i * 5 + 1], z: s.z + this.at[i * 5 + 2] }), { x: 0, y: 0, z: 0 })
      this.blocks.push({
        x: mid.x / ids.length,
        y: mid.y / ids.length,
        z: mid.z / ids.length,
        ids,
        near: false,
        far: mesh(farCrown, leafy, ids.length, true),
        trunks: mesh(trunk, bark, ids.length, false),
        crowns: crowns.map((geo, k) => mesh(geo, leafy, kinds.filter((v) => v === k).length, true)),
      })
    }
  }

  /** Which of the crown shapes a tree has. */
  private kind(i: number): number {
    return Math.floor(noise(i, 39.425, 9631.17) * CROWNS.length)
  }

  /** Stand everything on the ground as it is stretched now. */
  place(exag: number): void {
    this.exag = exag
    for (const part of [...this.walls, ...this.roofs]) {
      const attr = part.mesh.geometry.getAttribute('position') as THREE.BufferAttribute
      const a = attr.array as Float32Array
      for (let i = 0; i < part.ground.length; i++) a[i * 3 + 1] = part.ground[i] * exag + part.rise[i]
      attr.needsUpdate = true
      part.mesh.geometry.computeBoundingSphere()
    }
    const m = new THREE.Matrix4()
    const turn = new THREE.Matrix4()
    for (const b of this.blocks) {
      const slot = b.crowns.map(() => 0)
      b.ids.forEach((i, n) => {
        const x = this.at[i * 5]
        const base = this.at[i * 5 + 1] * exag
        const z = this.at[i * 5 + 2]
        const t = treeShape(this.at[i * 5 + 3])
        const spread = (0.82 + 0.36 * noise(i, 57.13, 7193.91)) * this.at[i * 5 + 4]
        turn.makeRotationY(i * 2.4)
        m.makeScale(t.trunkRadius, t.trunkHeight, t.trunkRadius).setPosition(x, base, z)
        b.trunks.setMatrixAt(n, m)
        m.makeScale(t.crownRadius * spread, t.crownHalf, t.crownRadius * spread).premultiply(turn).setPosition(x, base + t.crownY, z)
        const k = this.kind(i)
        b.crowns[k].setMatrixAt(slot[k]++, m)
        b.far.setMatrixAt(n, m)
      })
      for (const mesh of [b.far, b.trunks, ...b.crowns]) {
        mesh.instanceMatrix.needsUpdate = true
        mesh.computeBoundingSphere()
      }
    }
  }

  /** Once the aerial picture is in: each roof takes its own colour from it, and each tree the colour of the ground it stands on. */
  dress(canvas: HTMLCanvasElement): void {
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const px = ctx.getImageData(0, 0, canvas.width, canvas.height).data
    const pixel = (lon: number, lat: number) => {
      const { u, v } = imageUV(this.bbox, lon, lat)
      const x = Math.min(canvas.width - 1, Math.max(0, Math.round(u * canvas.width)))
      const y = Math.min(canvas.height - 1, Math.max(0, Math.round((1 - v) * canvas.height)))
      return (y * canvas.width + x) * 4
    }
    const concrete = new THREE.Color('#cdc8bd')
    const roofColour = new THREE.Color()
    for (const spot of this.roofSpots) {
      const sum = [0, 0, 0]
      for (const [lon, lat] of spot.at) {
        const o = pixel(lon, lat)
        for (let k = 0; k < 3; k++) sum[k] += px[o + k]
      }
      const n = spot.at.length * 255
      // lifted, and eased a little towards concrete: a roof's average photographs darker than it looks
      roofColour.setRGB(sum[0] / n, sum[1] / n, sum[2] / n, THREE.SRGBColorSpace).multiplyScalar(1.5).lerp(concrete, 0.25)
      const attr = this.roofs[spot.roof].mesh.geometry.getAttribute('color') as THREE.BufferAttribute
      for (let i = spot.start; i < spot.start + spot.count; i++) attr.setXYZ(i, Math.min(1, roofColour.r), Math.min(1, roofColour.g), Math.min(1, roofColour.b))
      attr.needsUpdate = true
    }
    if (this.blocks.length === 0) return
    const c = new THREE.Color()
    const leaf = new THREE.Color('#5a8a38')
    for (const b of this.blocks) {
      const slot = b.crowns.map(() => 0)
      b.ids.forEach((i, n) => {
        const { lon, lat } = fromScene(this.grid.meta, this.at[i * 5], this.at[i * 5 + 2])
        const o = pixel(lon, lat)
        c.setRGB(px[o] / 255, px[o + 1] / 255, px[o + 2] / 255, THREE.SRGBColorSpace)
        // part picture, part leaf green: a canopy photographed from above is often very dark
        c.lerp(leaf, 0.6).multiplyScalar(1.45).offsetHSL(0.03 * (noise(i, 12.9898, 43758.5453) - 0.5), 0, 0.07 * (noise(i, 78.233, 24634.6345) - 0.5))
        const k = this.kind(i)
        b.crowns[k].setColorAt(slot[k]++, c)
        b.far.setColorAt(n, c)
      })
      for (const mesh of [b.far, ...b.crowns]) if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }

  setVisible(kind: 'buildings' | 'trees', on: boolean): void {
    this.show[kind] = on
    if (kind === 'buildings') for (const p of [...this.walls, ...this.roofs]) p.mesh.visible = on
  }

  /** Near or far trees, block by block, from how far each block is. */
  update(camera: THREE.Vector3): void {
    for (const b of this.blocks) {
      b.near = nearNow(b.near, Math.hypot(camera.x - b.x, camera.y - b.y * this.exag, camera.z - b.z))
      b.far.visible = this.show.trees && !b.near
      b.trunks.visible = this.show.trees && b.near
      for (const c of b.crowns) c.visible = this.show.trees && b.near
    }
  }

  dispose(): void {
    for (const p of [...this.walls, ...this.roofs]) {
      this.scene.remove(p.mesh)
      p.mesh.geometry.dispose()
    }
    for (const b of this.blocks) {
      for (const mesh of [b.far, b.trunks, ...b.crowns]) {
        this.scene.remove(mesh)
        mesh.dispose()
      }
    }
    this.roofSpots = []
    this.walls = []
    this.roofs = []
    this.blocks = []
  }
}

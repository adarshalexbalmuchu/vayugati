/**
 * Tree shapes for the 3D slab: a trunk, and a crown of a few uneven clumps painted with leaves. Everything is solid (no see-through cards,
 * which are costly where trees are thick), so the same trees can be drawn while the view moves and while it is still.
 * They stand for canopy of a given height; the data does not say which kind of tree grows there, so these are plain broadleaf shapes.
 */
import * as THREE from 'three'

/** A repeatable random number from 0 to 1, so the same area always looks the same. */
export function seeded(seed: number): () => number {
  let s = (seed * 2654435761) >>> 0 || 1
  return () => {
    s ^= s << 13
    s >>>= 0
    s ^= s >>> 17
    s ^= s << 5
    s >>>= 0
    return s / 4294967296
  }
}

/** Leaves seen close together, in pale greens with darker gaps: each tree's own colour is multiplied in. */
export function leafTexture(): THREE.CanvasTexture {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = 'hsl(95, 22%, 52%)'
  ctx.fillRect(0, 0, size, size)
  const r = seeded(7)
  for (let i = 0; i < 1500; i++) {
    ctx.fillStyle = `hsl(${76 + 36 * r()}, ${18 + 24 * r()}%, ${40 + 56 * r()}%)`
    ctx.beginPath()
    ctx.ellipse(r() * size, r() * size, 5 + 6 * r(), 2.5 + 3 * r(), r() * Math.PI, 0, Math.PI * 2)
    ctx.fill()
  }
  const t = new THREE.CanvasTexture(canvas)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = THREE.RepeatWrapping
  t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 4
  return t
}

interface Clump { x: number; y: number; z: number; r: number }

/** Uneven balls merged into one shape, lit as one round crown (darker underneath), each face showing its own patch of leaves. */
function clumpGeometry(seed: number, clumps: Clump[], wide: number, tall: number): THREE.BufferGeometry {
  const r = seeded(seed)
  const pos: number[] = []
  const nor: number[] = []
  const uv: number[] = []
  const col: number[] = []
  const ball = new THREE.IcosahedronGeometry(1, 0)
  const p = ball.getAttribute('position') as THREE.BufferAttribute
  const v = new THREE.Vector3()
  const at = new THREE.Vector3()
  const n = new THREE.Vector3()
  clumps.forEach((c, k) => {
    const phase = r() * 6
    for (let face = 0; face < p.count; face += 3) {
      const u0 = r()
      const v0 = r()
      const corners = [[0, 0], [0.42, 0], [0.21, 0.4]]
      for (let j = 0; j < 3; j++) {
        v.fromBufferAttribute(p, face + j)
        // the same bump for a corner wherever it is shared, so the surface stays closed
        const bump = 1 + 0.24 * Math.sin(v.x * 7.1 + v.y * 3.7 + phase + k) * Math.cos(v.z * 5.3 - v.y * 2.9 + phase)
        at.copy(v).multiplyScalar(c.r * bump).add(c)
        pos.push(at.x * wide, at.y * tall, at.z * wide)
        n.copy(at).add(v).add(new THREE.Vector3(0, 0.7, 0)).normalize()
        nor.push(n.x, n.y, n.z)
        uv.push(u0 + corners[j][0], v0 + corners[j][1])
        const shade = 0.6 + 0.45 * Math.min(1, Math.max(0, (at.y + 0.8) / 1.6))
        col.push(shade, shade, shade)
      }
    }
  })
  ball.dispose()
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  return geo
}

/** The near crown, within a ball of radius about 1: a heart, three clumps round it and one on top. */
export function crownGeometry(seed: number, wide: number, tall: number): THREE.BufferGeometry {
  const r = seeded(seed)
  const turn = r() * Math.PI * 2
  const clumps: Clump[] = [{ x: 0, y: 0, z: 0, r: 0.66 }, { x: (r() - 0.5) * 0.2, y: 0.52, z: (r() - 0.5) * 0.2, r: 0.46 }]
  for (let i = 0; i < 3; i++) {
    const a = turn + (i * Math.PI * 2) / 3
    clumps.push({ x: Math.cos(a) * 0.55, y: (r() - 0.6) * 0.45, z: Math.sin(a) * 0.55, r: 0.42 + 0.1 * r() })
  }
  return clumpGeometry(seed, clumps, wide, tall)
}

/** The crown seen from far off: one clump of the same size, leaves and light, so that changing between the two is hardly seen. */
export function farCrownGeometry(): THREE.BufferGeometry {
  return clumpGeometry(3, [{ x: 0, y: 0.08, z: 0, r: 0.92 }], 1, 1)
}

/** The three near crowns used: rounded, spreading and upright. */
export const CROWNS: { seed: number; wide: number; tall: number }[] = [
  { seed: 11, wide: 1, tall: 1 },
  { seed: 23, wide: 1.16, tall: 0.82 },
  { seed: 41, wide: 0.84, tall: 1.18 },
]

/** A tapered trunk of height 1 and radius 1, standing on the ground. */
export function trunkGeometry(): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(0.55, 1, 1, 5, 1, true)
  geo.translate(0, 0.5, 0)
  return geo
}

/** How a tree of a given canopy height is proportioned, in metres: trunk, and the crown's middle height and half-sizes. */
export function treeShape(height: number): { trunkRadius: number; trunkHeight: number; crownY: number; crownRadius: number; crownHalf: number } {
  const h = Math.max(3, height)
  return {
    trunkRadius: Math.min(0.45, 0.07 + h * 0.022),
    trunkHeight: h * 0.55,
    crownY: h * 0.66,
    crownRadius: Math.min(4.6, 1.1 + h * 0.27),
    crownHalf: h * 0.34,
  }
}

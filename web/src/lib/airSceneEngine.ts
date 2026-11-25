/**
 * "Air today" scene: the three.js drawing code. It only draws data (terrain, mapped features, weather-model wind and mixing
 * height). It does not simulate pollution. See airScene.ts for the tested calculations.
 *
 * Heights: everything inside `world` is in true metres and is stretched together by world.scale.y (the vertical exaggeration).
 * Markers and the wind smoke sit outside `world` and are placed at ground * exaggeration, so they stay the same size.
 */
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { CSS2DObject, CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js'
import {
  advance,
  densifyRing,
  fromScene,
  heightAt,
  heightRange,
  imageUV,
  insideBox,
  maskAt,
  maskCentroid,
  maskFraction,
  rasterMask,
  toScene,
  windAtHeight,
  type Hour,
  type Mask,
  type Ring,
  type TerrainGrid,
} from './airScene'

export type LonLat = [number, number]

export interface PointFeature {
  lng: number
  lat: number
  title: string
  lines: string[]
  kind?: string
}

export interface EngineData {
  grid: TerrainGrid
  monitors: PointFeature[]
  mines: PointFeature[]
  rivers: LonLat[][]
  roads: LonLat[][]
  /** lines drawn along the edge of the area (not cut to it) */
  outline: LonLat[][]
  /**
   * The area's outline as polygons, each a list of rings (the first is the edge, any others are holes). The ground, walls, floor,
   * wind and every layer are cut to it. null = the whole rectangle of the height file.
   */
  polygons: Ring[][] | null
  /** approximate mine areas (polygon rings) */
  leases: LonLat[][]
  /**
   * The real satellite picture to drape on the ground. bbox = [west, south, east, north] of the picture, in Web Mercator;
   * load(year, maxSide) returns it (maxSide = the biggest picture side the graphics card can take).
   */
  imagery: { bbox: [number, number, number, number]; sharp: boolean; no2: boolean; load: (year: string, maxSide: number, no2Year?: string | null) => Promise<TexImageSource> }
  /** towns to name on the ground (Census 2011 towns), biggest first is not required */
  places: { lng: number; lat: number; name: string; pop: number }[]
  /** what the area is called, for the note on the slab */
  name: string
}

export interface Hover {
  title: string
  lines: string[]
  x: number
  y: number
}

export type LayerKey = 'wind' | 'mines' | 'monitors' | 'lines' | 'leases' | 'places'

/** What "Follow water" draws: the start, the downstream path, stretches of very flat ground on it, and the catchment as a picture of the whole box (north at the top). */
export interface WaterDraw {
  start: LonLat
  path: LonLat[]
  flat: LonLat[][]
  overlay: HTMLCanvasElement | null
}

/** The smoke drifts about this many times faster than the real wind, so that a day's wind can be watched in seconds. */
export const TIME_SCALE = 400
/** puffs of smoke over an area that is fully drawn (more when part of the box lies outside the outline) */
const PARTICLES = 2000

const RAMP: [number, THREE.Color][] = [
  [0, new THREE.Color('#1f4a40')],
  [0.2, new THREE.Color('#3f7a4a')],
  [0.45, new THREE.Color('#9a9a52')],
  [0.75, new THREE.Color('#b58d5c')],
  [1, new THREE.Color('#ece6d8')],
]

function ramp(t: number, out: THREE.Color): THREE.Color {
  const x = Math.min(Math.max(t, 0), 1)
  for (let i = 1; i < RAMP.length; i++) {
    const [t1, c1] = RAMP[i]
    const [t0, c0] = RAMP[i - 1]
    if (x <= t1) return out.copy(c0).lerp(c1, (x - t0) / (t1 - t0))
  }
  return out.copy(RAMP[RAMP.length - 1][1])
}

export function shortMonitorName(name: string): string {
  return name
    .replace(/\s*\(Dhanbad Municipal Corporation\)/i, ' (DMC)')
    .replace(/\s*-\s*JSPCB$/i, '')
    .replace(/^Tata Stadium, /, '')
    .replace(/, Dhanbad$/, '')
}

interface Marker {
  mesh: THREE.Mesh
  x: number
  z: number
  halfH: number
  info: PointFeature
  label?: CSS2DObject
}

export class AirSceneEngine {
  private renderer: THREE.WebGLRenderer
  private labels: CSS2DRenderer
  private scene = new THREE.Scene()
  private camera: THREE.PerspectiveCamera
  private controls: OrbitControls
  private world = new THREE.Group()
  private markersGroup = new THREE.Group()
  private labelsShown = true
  /** pins and cubes are drawn for a whole district; in a smaller area they shrink with it (1 at 60 km across and above) */
  private markerScale = 1
  private monitors: Marker[] = []
  private mines: Marker[] = []
  private towns: { label: CSS2DObject; x: number; z: number }[] = []
  private townsGroup = new THREE.Group()
  private pickables: THREE.Object3D[] = []
  private lines!: THREE.Group
  private leasesGroup!: THREE.Group
  private terrainMesh!: THREE.Mesh
  private colourMat!: THREE.MeshStandardMaterial
  private imageMat!: THREE.MeshStandardMaterial
  private textures = new Map<string, THREE.Texture>()
  private smoke!: THREE.Points
  private smokeAge = new Float32Array(0)
  private smokeLife = new Float32Array(0)
  private smokeClock = 0
  private nP = PARTICLES
  private px = new Float32Array(0)
  private pz = new Float32Array(0)
  private ph = new Float32Array(0)
  private mask: Mask | null = null
  private maskTex: THREE.DataTexture | null = null
  private lo = 0
  private hi = 1
  /** the middle of the drawn area in scene metres (the camera looks here) */
  private mid = { x: 0, z: 0 }
  private hour: Hour | null = null
  private exag = 5
  private windOn = true
  private raf = 0
  private last = performance.now()
  private ray = new THREE.Raycaster()
  /** "Follow water": what is drawn (inside the scaled world), its moving dashes, and the pin that marks the start (drawn outside the scaled world, like the markers) */
  private waterGroup: THREE.Group | null = null
  /** the platform's data layers, drawn as one picture over the ground (see lib/airSceneDrape.ts) */
  private drape: THREE.Mesh | null = null
  private waterDash: THREE.CanvasTexture | null = null
  private waterPin: { mesh: THREE.Group; x: number; z: number; r: number } | null = null
  private pickCb: ((p: { lng: number; lat: number }) => void) | null = null
  private pressed: { x: number; y: number; t: number } | null = null
  private pointer = new THREE.Vector2()
  private reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  private ro: ResizeObserver
  private disposed = false

  constructor(private container: HTMLElement, private data: EngineData, private onHover: (h: Hover | null) => void) {
    const { grid } = data
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    this.renderer.setClearColor(0x000000, 0) // the page draws the sky behind it
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    container.appendChild(this.renderer.domElement)
    this.renderer.domElement.style.display = 'block'

    this.labels = new CSS2DRenderer()
    this.labels.domElement.style.position = 'absolute'
    this.labels.domElement.style.inset = '0'
    this.labels.domElement.style.pointerEvents = 'none'
    container.appendChild(this.labels.domElement)

    this.camera = new THREE.PerspectiveCamera(38, 1, 300, 400000)
    this.controls = new OrbitControls(this.camera, this.renderer.domElement)
    this.controls.enableDamping = true
    this.controls.dampingFactor = 0.08
    this.controls.maxPolarAngle = Math.PI * 0.49
    this.controls.minDistance = 2500
    this.controls.maxDistance = 220000
    // Map-style controls: drag moves the map, scrolling zooms towards the pointer, right-drag (or Ctrl/Shift-drag) turns it.
    this.controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE }
    this.controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE }
    this.controls.screenSpacePanning = true
    this.controls.zoomToCursor = true
    this.controls.zoomSpeed = 0.8
    this.controls.panSpeed = 1.1
    this.controls.keyPanSpeed = 14
    // arrow keys move the map once the map has been clicked (the canvas, not the page, so typing in the command box never moves it)
    this.renderer.domElement.tabIndex = 0
    this.renderer.domElement.style.outline = 'none'
    this.controls.listenToKeyEvents(this.renderer.domElement)

    // Light from the north-west, about 30 degrees above the horizon: the usual way a relief map is lit, so ridges read as ridges.
    this.scene.add(new THREE.HemisphereLight('#bcd0ff', '#1b2433', 0.5))
    const sun = new THREE.DirectionalLight('#fff1da', 2.6)
    const reach = Math.max(grid.widthM, grid.depthM)
    sun.position.set(-0.55 * reach, 0.42 * reach, -0.55 * reach)
    sun.castShadow = true
    sun.shadow.mapSize.set(4096, 4096)
    sun.shadow.camera.left = -0.75 * reach
    sun.shadow.camera.right = 0.75 * reach
    sun.shadow.camera.top = 0.75 * reach
    sun.shadow.camera.bottom = -0.75 * reach
    sun.shadow.camera.near = 100
    sun.shadow.camera.far = 3 * reach
    sun.shadow.bias = -0.0004
    sun.shadow.normalBias = 40
    this.scene.add(sun)

    this.scene.add(this.world)
    this.scene.add(this.markersGroup)
    if (data.polygons) {
      this.mask = rasterMask(data.polygons.flat(), grid.meta)
      const r = heightRange(grid, this.mask)
      this.lo = r.min
      this.hi = Math.max(r.max, r.min + 1)
      this.maskTex = this.makeMaskTexture(this.mask)
      const c = maskCentroid(this.mask)
      if (c) this.mid = { x: (c.fx - 0.5) * grid.widthM, z: (c.fy - 0.5) * grid.depthM }
    } else {
      this.lo = grid.meta.minM
      this.hi = grid.meta.maxM
    }
    this.buildTerrain(grid)
    this.buildSlabWalls(grid)
    this.buildLines(grid)
    this.buildMarkers(grid)
    this.buildTowns(grid)
    this.buildSmoke(grid)
    this.setExaggeration(this.exag)
    this.resetView()

    this.ro = new ResizeObserver(() => this.resize())
    this.ro.observe(container)
    this.resize()

    const dom = this.renderer.domElement
    dom.addEventListener('pointermove', this.onPointerMove)
    dom.addEventListener('pointerleave', this.onPointerLeave)
    dom.addEventListener('pointerdown', this.onPointerDown)
    dom.addEventListener('pointerup', this.onPointerUp)
    this.raf = requestAnimationFrame(this.frame)
  }

  // ---------- building ----------

  private buildTerrain(g: TerrainGrid): void {
    const { cols, rows } = g.meta
    const pos = new Float32Array(cols * rows * 3)
    const col = new Float32Array(cols * rows * 3)
    const uv = new Float32Array(cols * rows * 2)
    const uvMask = new Float32Array(cols * rows * 2)
    const c = new THREE.Color()
    const m = g.meta
    for (let r = 0; r < rows; r++) {
      for (let k = 0; k < cols; k++) {
        const i = r * cols + k
        const h = g.h[i]
        pos[i * 3] = (k / (cols - 1) - 0.5) * g.widthM
        pos[i * 3 + 1] = h
        pos[i * 3 + 2] = (r / (rows - 1) - 0.5) * g.depthM
        ramp((h - this.lo) / (this.hi - this.lo), c)
        col[i * 3] = c.r
        col[i * 3 + 1] = c.g
        col[i * 3 + 2] = c.b
        const { u, v } = imageUV(this.data.imagery.bbox, m.west + (k / (cols - 1)) * (m.east - m.west), m.north - (r / (rows - 1)) * (m.north - m.south))
        uv[i * 2] = u
        uv[i * 2 + 1] = v
        uvMask[i * 2] = k / (cols - 1)
        uvMask[i * 2 + 1] = r / (rows - 1)
      }
    }
    const idx = new Uint32Array((cols - 1) * (rows - 1) * 6)
    let n = 0
    for (let r = 0; r < rows - 1; r++) {
      for (let k = 0; k < cols - 1; k++) {
        const a = r * cols + k
        const b = a + 1
        const d = a + cols
        const e = d + 1
        idx[n++] = a
        idx[n++] = d
        idx[n++] = b
        idx[n++] = b
        idx[n++] = d
        idx[n++] = e
      }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    geo.setAttribute('uv1', new THREE.BufferAttribute(uvMask, 2))
    geo.setIndex(new THREE.BufferAttribute(idx, 1))
    geo.computeVertexNormals()
    const cut = this.maskTex ? { alphaMap: this.maskTex, alphaTest: 0.5 } : {}
    this.colourMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, ...cut })
    this.imageMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(1.55, 1.55, 1.55), roughness: 1, metalness: 0, ...cut })
    this.terrainMesh = new THREE.Mesh(geo, this.colourMat)
    this.terrainMesh.castShadow = true
    this.terrainMesh.receiveShadow = true
    this.world.add(this.terrainMesh)
  }

  /** One data texture of the outline, read by the ground and the mixing-height sheet to cut themselves to it. */
  private makeMaskTexture(m: Mask): THREE.DataTexture {
    const rgba = new Uint8Array(m.w * m.h * 4)
    for (let i = 0; i < m.data.length; i++) rgba.fill(m.data[i], i * 4, i * 4 + 4)
    const t = new THREE.DataTexture(rgba, m.w, m.h, THREE.RGBAFormat)
    t.magFilter = THREE.LinearFilter
    t.minFilter = THREE.LinearFilter
    t.generateMipmaps = false
    t.channel = 1 // read through the second set of texture coordinates, so the satellite picture can use the first
    t.needsUpdate = true
    return t
  }

  /** The outline as polygons in scene metres. With no outline, the box edge. */
  private scenePolygons(g: TerrainGrid): { x: number; z: number }[][][] {
    const m = g.meta
    const polys: Ring[][] = this.data.polygons ?? [[[[m.west, m.north], [m.east, m.north], [m.east, m.south], [m.west, m.south], [m.west, m.north]]]]
    return polys.map((rings) => rings.map((ring) => ring.map(([lo, la]) => toScene(m, lo, la))))
  }

  /** Walls straight down from the ground along the outline to a flat floor, and the floor itself. All of this is only a drawing. */
  private buildSlabWalls(g: TerrainGrid): void {
    const floor = this.lo - 90
    const polys = this.scenePolygons(g)
    const pos: number[] = []
    const col: number[] = []
    const idx: number[] = []
    const c = new THREE.Color()
    const bottom = new THREE.Color('#0d1520')
    const floors = new THREE.Group()
    let southZ = -Infinity
    for (const rings of polys) {
      for (const ring of rings) {
        const pts = densifyRing(ring, 150)
        const base = pos.length / 3
        for (const p of pts) {
          const h = heightAt(g, p.x, p.z)
          ramp((Math.min(Math.max(h, this.lo), this.hi) - this.lo) / (this.hi - this.lo), c).multiplyScalar(0.7)
          pos.push(p.x, h, p.z, p.x, floor, p.z)
          col.push(c.r, c.g, c.b, bottom.r, bottom.g, bottom.b)
          if (p.z > southZ) southZ = p.z
        }
        for (let i = 0; i < pts.length - 1; i++) {
          const a = base + i * 2
          idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3)
        }
      }
      // the floor: the outline, with any holes, flat at the floor height
      const shape = new THREE.Shape(rings[0].map((p) => new THREE.Vector2(p.x, -p.z)))
      for (const hole of rings.slice(1)) shape.holes.push(new THREE.Path(hole.map((p) => new THREE.Vector2(p.x, -p.z))))
      const plate = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color: '#0d1520', side: THREE.DoubleSide }))
      plate.rotation.x = -Math.PI / 2
      plate.position.y = floor
      floors.add(plate)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    geo.setIndex(idx)
    geo.computeVertexNormals()
    this.world.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })))
    this.world.add(floors)
    const note = this.makeLabel('Sides and floor are only a drawing, not real rock')
    note.position.set(this.mid.x, floor + 50, southZ + 250) // centred under the slab, just past its southern edge
    this.world.add(note)
  }

  /** Inside the box and, when there is an outline, inside it. Every mapped layer goes through this, so nothing shows outside the area. */
  private inside(lon: number, lat: number): boolean {
    const m = this.data.grid.meta
    return insideBox(m, lon, lat) && (!this.mask || maskAt(this.mask, m, lon, lat))
  }

  private insideXZ(x: number, z: number): boolean {
    if (!this.mask) return true
    const { lon, lat } = fromScene(this.data.grid.meta, x, z)
    return maskAt(this.mask, this.data.grid.meta, lon, lat)
  }

  private lineSet(g: TerrainGrid, lines: LonLat[][], colour: string, opacity: number, offsetM: number, cutToArea = true): THREE.LineSegments {
    const pts: number[] = []
    for (const line of lines) {
      for (let i = 0; i < line.length - 1; i++) {
        const [lo0, la0] = line[i]
        const [lo1, la1] = line[i + 1]
        if (!insideBox(g.meta, lo0, la0) || !insideBox(g.meta, lo1, la1)) continue
        if (cutToArea && (!this.inside(lo0, la0) || !this.inside(lo1, la1))) continue
        const a = toScene(g.meta, lo0, la0)
        const b = toScene(g.meta, lo1, la1)
        const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 250))
        for (let s = 0; s < n; s++) {
          const x0 = a.x + ((b.x - a.x) * s) / n
          const z0 = a.z + ((b.z - a.z) * s) / n
          const x1 = a.x + ((b.x - a.x) * (s + 1)) / n
          const z1 = a.z + ((b.z - a.z) * (s + 1)) / n
          pts.push(x0, heightAt(g, x0, z0) + offsetM, z0, x1, heightAt(g, x1, z1) + offsetM, z1)
        }
      }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    return new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: colour, transparent: true, opacity }))
  }

  private buildLines(g: TerrainGrid): void {
    this.lines = new THREE.Group()
    this.lines.add(this.lineSet(g, this.data.roads, '#e0b873', 0.75, 12))
    this.lines.add(this.lineSet(g, this.data.rivers, '#4da6ff', 0.95, 14))
    this.lines.add(this.lineSet(g, this.data.outline, '#ffffff', 0.55, 16, false))
    this.world.add(this.lines)
    this.leasesGroup = new THREE.Group()
    this.leasesGroup.add(this.lineSet(g, this.data.leases, '#ff8a3d', 0.95, 22))
    this.world.add(this.leasesGroup)
  }

  private makeLabel(text: string): CSS2DObject {
    const el = document.createElement('div')
    el.textContent = text
    el.style.cssText = 'font:500 10px/1.2 system-ui,sans-serif;color:#e8f1ff;background:rgba(9,17,27,.72);padding:1px 5px;border-radius:3px;white-space:nowrap;transform:translateY(-4px)'
    return new CSS2DObject(el)
  }

  private buildMarkers(g: TerrainGrid): void {
    const s = (this.markerScale = Math.min(1, Math.max(0.2, Math.max(g.widthM, g.depthM) / 60000)))
    const pinGeo = new THREE.CylinderGeometry(110 * s, 110 * s, 1800 * s, 10)
    const headGeo = new THREE.SphereGeometry(420 * s, 16, 12)
    for (const m of this.data.monitors) {
      if (!this.inside(m.lng, m.lat)) continue
      const { x, z } = toScene(g.meta, m.lng, m.lat)
      const colour = m.kind === 'continuous' ? '#3ee6c5' : '#ffd166'
      const head = new THREE.Mesh(headGeo, new THREE.MeshBasicMaterial({ color: colour }))
      const pin = new THREE.Mesh(pinGeo, new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.8 }))
      pin.position.y = (-900 - 420) * s
      head.add(pin)
      const label = this.makeLabel(shortMonitorName(m.title))
      label.position.set(0, 700 * s, 0)
      head.add(label)
      this.markersGroup.add(head)
      this.pickables.push(head)
      head.userData.info = m
      this.monitors.push({ mesh: head, x, z, halfH: 1800 * s, info: m, label })
    }
    const mineGeo = new THREE.BoxGeometry(420 * s, 420 * s, 420 * s)
    for (const m of this.data.mines) {
      if (!this.inside(m.lng, m.lat)) continue
      const { x, z } = toScene(g.meta, m.lng, m.lat)
      const mesh = new THREE.Mesh(mineGeo, new THREE.MeshBasicMaterial({ color: '#ff8a3d' }))
      this.markersGroup.add(mesh)
      this.pickables.push(mesh)
      mesh.userData.info = m
      this.mines.push({ mesh, x, z, halfH: 210 * s, info: m })
    }
  }

  /** The biggest towns inside the area, named on the ground. */
  private buildTowns(g: TerrainGrid): void {
    this.scene.add(this.townsGroup)
    const inside = this.data.places.filter((p) => this.inside(p.lng, p.lat)).sort((a, b) => b.pop - a.pop)
    const placed: { x: number; z: number }[] = []
    for (const p of inside) {
      if (placed.length >= 10) break
      const { x, z } = toScene(g.meta, p.lng, p.lat)
      // a town within about 6 km (less in a small area) of a bigger one that is already named would only pile its name on top of it
      if (placed.some((q) => Math.hypot(q.x - x, q.z - z) < 6000 * this.markerScale)) continue
      placed.push({ x, z })
      const el = document.createElement('div')
      el.textContent = p.name
      el.style.cssText = `font:${p.pop > 250000 ? 700 : 600} ${p.pop > 250000 ? 13 : 11}px/1.1 system-ui,sans-serif;color:#fff;text-shadow:0 0 3px #000,0 0 6px #000,0 1px 2px #000;white-space:nowrap;letter-spacing:.02em`
      const label = new CSS2DObject(el)
      this.townsGroup.add(label)
      this.towns.push({ label, x, z })
    }
  }

  /** Where a puff starts: somewhere inside the drawn area, 15 to 275 m above the ground (most of them low). */
  private seedPuff(i: number, g: TerrainGrid): void {
    let x = 0
    let z = 0
    for (let tries = 0; tries < 60; tries++) {
      x = (Math.random() - 0.5) * g.widthM
      z = (Math.random() - 0.5) * g.depthM
      if (this.insideXZ(x, z)) break
    }
    this.px[i] = x
    this.pz[i] = z
    this.ph[i] = 15 + Math.pow(Math.random(), 1.6) * 260
    this.smokeAge[i] = 0
    this.smokeLife[i] = 7 + Math.random() * 6 // seconds of scene time
  }

  /**
   * The wind as smoke: soft grey puffs that appear, drift the way the wind blows (the 10 m wind near the ground, the 100 m wind higher up),
   * swell and fade away, so the direction and the strength can be read from how the haze moves. Each puff is a point drawn by a small shader
   * (a soft disc whose size and see-through-ness follow its age).
   */
  private buildSmoke(g: TerrainGrid): void {
    const share = this.mask ? Math.max(maskFraction(this.mask), 0.2) : 1
    this.nP = Math.min(Math.round(PARTICLES / share), 5000)
    this.px = new Float32Array(this.nP)
    this.pz = new Float32Array(this.nP)
    this.ph = new Float32Array(this.nP)
    this.smokeAge = new Float32Array(this.nP)
    this.smokeLife = new Float32Array(this.nP)
    const size = new Float32Array(this.nP)
    const base = Math.max(g.widthM, g.depthM) * 0.024
    for (let i = 0; i < this.nP; i++) {
      this.seedPuff(i, g)
      this.smokeAge[i] = Math.random() // start part-way through life, so they do not all fade in together
      size[i] = base * (0.7 + Math.random() * 0.8)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.nP * 3), 3))
    geo.setAttribute('aAge', new THREE.BufferAttribute(new Float32Array(this.nP), 1))
    geo.setAttribute('aVis', new THREE.BufferAttribute(new Float32Array(this.nP), 1))
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1))
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uScale: { value: 800 }, uColor: { value: new THREE.Color('#eef2f6') }, uOpacity: { value: 0.19 } },
      vertexShader: `
        attribute float aAge; attribute float aVis; attribute float aSize;
        uniform float uScale;
        varying float vAlpha;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float grow = 0.55 + aAge * 1.6;
          gl_PointSize = max(1.0, aSize * grow * uScale / -mv.z);
          vAlpha = aVis * smoothstep(0.0, 0.18, aAge) * (1.0 - smoothstep(0.55, 1.0, aAge));
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform vec3 uColor; uniform float uOpacity;
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float soft = exp(-d * d * 3.2) * (1.0 - smoothstep(0.85, 1.0, d));
          gl_FragColor = vec4(uColor, soft * vAlpha * uOpacity);
        }`,
    })
    this.smoke = new THREE.Points(geo, mat)
    this.smoke.frustumCulled = false
    this.smoke.renderOrder = 3
    this.scene.add(this.smoke)
  }

  // ---------- public controls ----------

  setHour(h: Hour | null): void {
    this.hour = h
  }

  /** 'colours' = ground coloured by height; a year such as '2025' = the Landsat picture of that year; 'sharp' = the Sentinel-2 picture (where there is one). no2Year adds that year's satellite NO2 picture on top of a photo. */
  async setGround(mode: string, no2Year: string | null = null): Promise<void> {
    if (mode === 'colours') {
      this.terrainMesh.material = this.colourMat
      return
    }
    const key = no2Year ? `${mode}|no2-${no2Year}` : mode
    let tex = this.textures.get(key)
    if (!tex) {
      const src = await this.data.imagery.load(mode, Math.min(4096, this.renderer.capabilities.maxTextureSize), no2Year)
      if (this.disposed) return
      tex = new THREE.Texture(src)
      tex.needsUpdate = true
      tex.colorSpace = THREE.SRGBColorSpace
      tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy()
      this.textures.set(key, tex)
    }
    if (this.disposed) return
    this.imageMat.map = tex
    this.imageMat.needsUpdate = true
    this.terrainMesh.material = this.imageMat
  }

  setExaggeration(v: number): void {
    this.exag = v
    this.world.scale.y = v
    this.placeMarkers()
  }

  private placeMarkers(): void {
    const g = this.data.grid
    for (const m of this.monitors) m.mesh.position.set(m.x, heightAt(g, m.x, m.z) * this.exag + m.halfH + 420 * this.markerScale, m.z)
    for (const m of this.mines) m.mesh.position.set(m.x, heightAt(g, m.x, m.z) * this.exag + m.halfH, m.z)
    for (const t of this.towns) t.label.position.set(t.x, heightAt(g, t.x, t.z) * this.exag + 250, t.z)
    if (this.waterPin) this.waterPin.mesh.position.set(this.waterPin.x, heightAt(g, this.waterPin.x, this.waterPin.z) * this.exag + this.waterPin.r, this.waterPin.z)
  }

  setVisible(key: LayerKey, on: boolean): void {
    if (key === 'wind') {
      this.windOn = on
      this.smoke.visible = on
    } else if (key === 'mines') this.mines.forEach((m) => (m.mesh.visible = on))
    else if (key === 'monitors') {
      this.monitorsOn = on
      this.monitors.forEach((m) => { m.mesh.visible = on; if (m.label) m.label.visible = on && this.labelsShown })
    }
    else if (key === 'lines') this.lines.visible = on
    else if (key === 'places') this.townsGroup.visible = on
    else if (key === 'leases') this.leasesGroup.visible = on
  }

  /** How many records of each kind are drawn inside the area (plain counts of the map-layer records, for the legend). */
  counts(): { continuous: number; manual: number; mines: number; towns: number } {
    const continuous = this.monitors.filter((m) => m.info.kind === 'continuous').length
    return { continuous, manual: this.monitors.length - continuous, mines: this.mines.length, towns: this.towns.length }
  }

  /** Move the camera towards or away from what it looks at (the on-screen + and - buttons). factor < 1 comes closer. */
  zoomBy(factor: number): void {
    const offset = this.camera.position.clone().sub(this.controls.target)
    const len = Math.min(Math.max(offset.length() * factor, this.controls.minDistance), this.controls.maxDistance)
    this.camera.position.copy(this.controls.target).add(offset.setLength(len))
    this.controls.update()
  }

  /** Look straight down (easiest for moving around), keeping the same point and distance. */
  topView(): void {
    const dist = this.camera.position.distanceTo(this.controls.target)
    this.camera.position.set(this.controls.target.x, this.controls.target.y + dist, this.controls.target.z + 1)
    this.controls.update()
  }

  resetView(): void {
    const g = this.data.grid
    this.camera.position.set(this.mid.x - 0.25 * g.widthM, 0.72 * g.widthM, this.mid.z + 1.38 * g.depthM)
    this.controls.target.set(this.mid.x, 1200, this.mid.z + 0.02 * g.depthM)
    this.controls.update()
  }

  // ---------- frame loop ----------

  private resize(): void {
    const w = this.container.clientWidth || 1
    const h = this.container.clientHeight || 1
    this.renderer.setSize(w, h)
    this.labels.setSize(w, h)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
  }

  private frame = (now: number): void => {
    if (this.disposed) return
    const dt = Math.min((now - this.last) / 1000, 0.05)
    this.last = now
    if (this.windOn && this.hour) this.stepSmoke(this.reduced ? 0 : dt)
    if (this.waterDash && !this.reduced) this.waterDash.offset.x -= dt * 0.9 // the dashes run downstream
    this.controls.update()
    this.keepInView()
    this.updateLabels()
    this.renderer.render(this.scene, this.camera)
    this.labels.render(this.scene, this.camera)
    this.raf = requestAnimationFrame(this.frame)
  }

  private monitorsOn = true

  /** Stop the map being moved away until the slab is out of sight: the point looked at stays inside the box. */
  private keepInView(): void {
    const g = this.data.grid
    const t = this.controls.target
    const x = Math.min(Math.max(t.x, -g.widthM / 2), g.widthM / 2)
    const z = Math.min(Math.max(t.z, -g.depthM / 2), g.depthM / 2)
    if (x === t.x && z === t.z) return
    this.camera.position.x += x - t.x
    this.camera.position.z += z - t.z
    t.x = x
    t.z = z
  }

  private updateLabels(): void {
    const near = this.camera.position.distanceTo(this.controls.target) < 36000
    if (near === this.labelsShown) return
    this.labelsShown = near
    for (const m of this.monitors) if (m.label) m.label.visible = near && this.monitorsOn
  }

  private stepSmoke(dt: number): void {
    const g = this.data.grid
    const h = this.hour
    if (!h) return
    const geo = this.smoke.geometry
    const pos = (geo.getAttribute('position') as THREE.BufferAttribute).array as Float32Array
    const ageA = geo.getAttribute('aAge') as THREE.BufferAttribute
    const visA = geo.getAttribute('aVis') as THREE.BufferAttribute
    const pt = { x: 0, z: 0 }
    this.smokeClock += dt
    const t = this.smokeClock
    for (let i = 0; i < this.nP; i++) {
      if (dt > 0) {
        this.smokeAge[i] += dt / this.smokeLife[i]
        if (this.smokeAge[i] >= 1) this.seedPuff(i, g)
      }
      pt.x = this.px[i]
      pt.z = this.pz[i]
      const v = windAtHeight(h, this.ph[i])
      if (dt > 0) {
        // a little swirl across the wind and a slow rise, so it moves like smoke and not like a conveyor belt
        const speed = Math.hypot(v.x, v.z)
        const sway = Math.sin(t * 0.7 + i * 1.7) * 0.28
        const w = { x: v.x - v.z * sway, z: v.z + v.x * sway }
        advance(pt, w, dt * TIME_SCALE, g.widthM, g.depthM)
        this.ph[i] += dt * (4 + speed * 2)
        this.px[i] = pt.x
        this.pz[i] = pt.z
      }
      const inside = this.insideXZ(pt.x, pt.z)
      visA.setX(i, inside ? 1 : 0)
      ageA.setX(i, this.smokeAge[i])
      pos[i * 3] = pt.x
      pos[i * 3 + 1] = (heightAt(g, pt.x, pt.z) + this.ph[i]) * this.exag
      pos[i * 3 + 2] = pt.z
    }
    ;(geo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true
    ageA.needsUpdate = true
    visA.needsUpdate = true
    // a point's size on screen: metres * (pixels per metre at distance 1)
    ;(this.smoke.material as THREE.ShaderMaterial).uniforms.uScale.value = this.renderer.domElement.height / (2 * Math.tan((this.camera.fov * Math.PI) / 360))
  }

  /**
   * Lay one transparent picture over the ground: the platform's data layers, drawn top-down over the same Web Mercator box as the ground
   * picture (so it uses the ground picture's own coordinates). null removes it. The area's outline cuts it like everything else.
   */
  setDrape(canvas: HTMLCanvasElement | null): void {
    if (this.drape) {
      this.world.remove(this.drape)
      ;(this.drape.material as THREE.MeshBasicMaterial).map?.dispose()
      ;(this.drape.material as THREE.Material).dispose()
      this.drape = null
    }
    if (!canvas || this.disposed) return
    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy()
    tex.needsUpdate = true
    const cut = this.maskTex ? { alphaMap: this.maskTex } : {}
    const mesh = new THREE.Mesh(
      this.terrainMesh.geometry,
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, ...cut }),
    )
    mesh.renderOrder = 0.5
    this.drape = mesh
    this.world.add(mesh)
  }

  // ---------- follow water ----------

  /** The scene's box in degrees (the page paints the catchment picture over it). */
  box(): { west: number; east: number; south: number; north: number } {
    const m = this.data.grid.meta
    return { west: m.west, east: m.east, south: m.south, north: m.north }
  }

  /** Metres of ground a screen pixel covers at the point the camera looks at (to decide how far a click may be moved onto a stream). */
  metresPerPixel(): number {
    const d = this.camera.position.distanceTo(this.controls.target)
    return (2 * d * Math.tan((this.camera.fov * Math.PI) / 360)) / Math.max(1, this.container.clientHeight)
  }

  /** While a callback is set, a click (not a drag) on the ground reports where; the cursor becomes a cross. */
  setPicking(cb: ((p: { lng: number; lat: number }) => void) | null): void {
    this.pickCb = cb
    this.renderer.domElement.style.cursor = cb ? 'crosshair' : ''
  }

  private onPointerDown = (e: PointerEvent): void => {
    this.pressed = { x: e.clientX, y: e.clientY, t: performance.now() }
  }

  private onPointerUp = (e: PointerEvent): void => {
    const d = this.pressed
    this.pressed = null
    if (!d || !this.pickCb || e.button !== 0) return
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5 || performance.now() - d.t > 600) return
    const r = this.renderer.domElement.getBoundingClientRect()
    this.pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
    this.ray.setFromCamera(this.pointer, this.camera)
    const hit = this.ray.intersectObject(this.terrainMesh, false)[0]
    if (!hit) return
    const local = this.world.worldToLocal(hit.point.clone())
    const { lon, lat } = fromScene(this.data.grid.meta, local.x, local.z)
    if (this.inside(lon, lat)) this.pickCb({ lng: lon, lat })
  }

  /** A flat ribbon that follows the ground along a line, for the path of the water. u runs along it in units of `dash`. */
  private ribbon(pts: { x: number; z: number }[], hw: number, lift: number, dash: number): THREE.BufferGeometry | null {
    if (pts.length < 2) return null
    const g = this.data.grid
    const pos: number[] = []
    const uv: number[] = []
    const idx: number[] = []
    let along = 0
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)]
      const b = pts[Math.min(pts.length - 1, i + 1)]
      let tx = b.x - a.x
      let tz = b.z - a.z
      const len = Math.hypot(tx, tz) || 1
      tx /= len
      tz /= len
      if (i > 0) along += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z)
      for (const side of [-1, 1]) {
        const x = pts[i].x - tz * hw * side
        const z = pts[i].z + tx * hw * side
        pos.push(x, heightAt(g, x, z) + lift, z)
        uv.push(along / dash, side < 0 ? 0 : 1)
      }
      if (i > 0) {
        const k = (i - 1) * 2
        idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3)
      }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    geo.setIndex(idx)
    return geo
  }

  /** Runs of consecutive points that lie inside the drawn area, in scene metres. */
  private insideRuns(line: LonLat[]): { x: number; z: number }[][] {
    const m = this.data.grid.meta
    const runs: { x: number; z: number }[][] = []
    let cur: { x: number; z: number }[] = []
    for (const [lo, la] of line) {
      if (this.inside(lo, la)) cur.push(toScene(m, lo, la))
      else if (cur.length) {
        runs.push(cur)
        cur = []
      }
    }
    if (cur.length) runs.push(cur)
    return runs
  }

  /** Show the water from one point (or, with null, clear it). Everything is cut to the area, like every other layer. */
  setWater(d: WaterDraw | null): void {
    this.clearWater()
    if (!d) return
    const g = this.data.grid
    const group = new THREE.Group()
    const hw = Math.max(12, Math.max(g.widthM, g.depthM) / 500)
    const dash = hw * 8

    if (d.overlay) {
      const tex = new THREE.CanvasTexture(d.overlay)
      tex.flipY = false
      tex.channel = 1 // the ground's second set of coordinates: 0 to 1 across the box, north first
      tex.colorSpace = THREE.SRGBColorSpace
      tex.needsUpdate = true
      const cut = this.maskTex ? { alphaMap: this.maskTex } : {}
      const wash = new THREE.Mesh(
        this.terrainMesh.geometry,
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, ...cut }),
      )
      wash.renderOrder = 1
      group.add(wash)
    }

    const dashCanvas = document.createElement('canvas')
    dashCanvas.width = 32
    dashCanvas.height = 4
    const dc = dashCanvas.getContext('2d')
    if (dc) {
      dc.fillStyle = '#ffffff'
      dc.fillRect(0, 0, 16, 4)
    }
    const dashTex = new THREE.CanvasTexture(dashCanvas)
    dashTex.wrapS = THREE.RepeatWrapping
    dashTex.colorSpace = THREE.SRGBColorSpace
    this.waterDash = dashTex

    const add = (geo: THREE.BufferGeometry | null, mat: THREE.Material, order: number) => {
      if (!geo) return
      const mesh = new THREE.Mesh(geo, mat)
      mesh.renderOrder = order
      group.add(mesh)
    }
    const flat = (order: number, colour: string, map?: THREE.Texture) =>
      new THREE.MeshBasicMaterial({ color: colour, ...(map ? { map } : {}), transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 - order, polygonOffsetUnits: -4 - order })
    for (const run of this.insideRuns(d.path)) {
      add(this.ribbon(run, hw * 1.5, hw * 0.3, dash), flat(1, '#0b3c7d'), 2)
      add(this.ribbon(run, hw * 0.7, hw * 0.45, dash), flat(2, '#ffffff', dashTex), 3)
    }
    for (const line of d.flat) for (const run of this.insideRuns(line)) add(this.ribbon(run, hw * 0.55, hw * 0.6, dash), flat(3, '#f59e0b'), 4)

    this.world.add(group)
    this.waterGroup = group

    // the start: a white ball with a dark ring, drawn outside the stretched world (so it stays round) and kept on the ground
    const [lo, la] = d.start
    if (this.inside(lo, la)) {
      const { x, z } = toScene(g.meta, lo, la)
      const r = hw * 2.6
      const pin = new THREE.Group()
      pin.add(new THREE.Mesh(new THREE.SphereGeometry(r * 1.3, 18, 12), new THREE.MeshBasicMaterial({ color: '#0b3c7d' })))
      pin.add(new THREE.Mesh(new THREE.SphereGeometry(r, 18, 12), new THREE.MeshBasicMaterial({ color: '#ffffff' })))
      this.markersGroup.add(pin)
      this.waterPin = { mesh: pin, x, z, r }
      this.placeMarkers()
    }
  }

  private clearWater(): void {
    if (this.waterGroup) {
      this.world.remove(this.waterGroup)
      this.waterGroup.traverse((o) => {
        const m = o as THREE.Mesh
        if (m.geometry && m.geometry !== this.terrainMesh?.geometry) m.geometry.dispose()
        const mat = m.material as THREE.MeshBasicMaterial | undefined
        mat?.map?.dispose()
        mat?.dispose?.()
      })
      this.waterGroup = null
    }
    if (this.waterPin) {
      this.markersGroup.remove(this.waterPin.mesh)
      this.waterPin.mesh.traverse((o) => {
        const m = o as THREE.Mesh
        m.geometry?.dispose?.()
        ;(m.material as THREE.Material | undefined)?.dispose?.()
      })
      this.waterPin = null
    }
    this.waterDash = null
  }

  // ---------- hover ----------

  private onPointerMove = (e: PointerEvent): void => {
    const r = this.renderer.domElement.getBoundingClientRect()
    this.pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
    this.ray.setFromCamera(this.pointer, this.camera)
    const hit = this.ray.intersectObjects(this.pickables.filter((o) => o.visible), false)[0]
    const info = hit?.object.userData.info as PointFeature | undefined
    this.onHover(info ? { title: info.title, lines: info.lines, x: e.clientX - r.left, y: e.clientY - r.top } : null)
  }

  private onPointerLeave = (): void => this.onHover(null)

  dispose(): void {
    this.disposed = true
    cancelAnimationFrame(this.raf)
    this.ro.disconnect()
    const dom = this.renderer.domElement
    dom.removeEventListener('pointermove', this.onPointerMove)
    dom.removeEventListener('pointerleave', this.onPointerLeave)
    dom.removeEventListener('pointerdown', this.onPointerDown)
    dom.removeEventListener('pointerup', this.onPointerUp)
    this.clearWater()
    this.setDrape(null)
    this.controls.dispose()
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh
      m.geometry?.dispose?.()
      const mat = m.material as THREE.Material | THREE.Material[] | undefined
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose())
      else mat?.dispose?.()
    })
    this.textures.forEach((x) => x.dispose())
    this.maskTex?.dispose()
    this.renderer.dispose()
    dom.remove()
    this.labels.domElement.remove()
  }
}

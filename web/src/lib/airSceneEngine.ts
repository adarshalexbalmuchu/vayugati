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
import { pickFree, type ViewBox } from './viewInset'
import { isPhone, screenSharpness, startAerial, wholeAreaSide } from './airSceneAerial'
import { SquareObjects, type SquareIndex } from './airSceneSquares'
import { SharpGround } from './airSceneDetail'

export type LonLat = [number, number]

export interface PointFeature {
  lng: number
  lat: number
  title: string
  lines: string[]
  kind?: string
  color?: string
  /** a tested well's values, drawn as a chart in its card */
  well?: Record<string, unknown>
}

export interface EngineData {
  grid: TerrainGrid
  monitors: PointFeature[]
  mines: PointFeature[]
  /** wells tested for fluoride and nitrate, each with the colour of its class */
  wells?: PointFeature[]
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
  imagery: {
    bbox: [number, number, number, number]
    no2: boolean
    load: (year: string, maxSide: number, no2Year?: string | null) => Promise<TexImageSource>
    overNo2: (base: HTMLCanvasElement, year: string) => Promise<TexImageSource>
  }
  /** towns to name on the ground (Census 2011 towns), biggest first is not required */
  places: { lng: number; lat: number; name: string; pop: number }[]
  /** what the area is called, for the note on the slab */
  name: string
}

/** Where a district's buildings and trees are: its list of squares, and the folder they are in. */
export interface ObjectSquares { index: SquareIndex; base: string }

export interface Hover {
  well?: Record<string, unknown>
  title: string
  lines: string[]
  x: number
  y: number
}

/** the most a marker's head may take on screen, as a radius */
const MARKER_PIXELS = 9
const WELL_RADIUS = 500

export type LayerKey = 'wind' | 'mines' | 'wells' | 'monitors' | 'lines' | 'leases' | 'places'

/** What "Follow water" draws: the start, the downstream path, stretches of very flat ground on it, and the catchment as a picture of the whole box (north at the top). */
export interface WaterDraw {
  start: LonLat
  path: LonLat[]
  flat: LonLat[][]
  overlay: HTMLCanvasElement | null
}

/**
 * How many times faster than the wind the smoke can drift, for the visitor to choose. The wind's own speed is hardly seen to move across
 * an area many kilometres wide, so the view starts on the faster one.
 */
export const WIND_SPEEDS = [1, 100]
export const DEFAULT_WIND_SPEED = 100
/** How many times taller the ground is drawn than it is, until the visitor moves the "Hills" slider: enough to read the relief. */
export const DEFAULT_EXAGGERATION = 1.5
/** areas wider than this get no shadows while buildings and trees are shown */
const SHADOWS_UP_TO_M = 8000
const PAN_SPEED = 1.1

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
  private wells: Marker[] = []
  private markerAt = new THREE.Vector3()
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
  private exag = DEFAULT_EXAGGERATION
  private sun!: THREE.DirectionalLight
  private sky!: THREE.HemisphereLight
  /** the sharp aerial picture, once loaded: the ground wears it, and so do the roofs */
  private aerial: { canvas: HTMLCanvasElement; texture: THREE.Texture; done: Promise<void> } | null = null
  private aerialLoading: Promise<{ canvas: HTMLCanvasElement; texture: THREE.Texture; done: Promise<void> } | null> | null = null
  /** buildings and trees: outside `world`, so the vertical stretch moves their ground but never stretches the things themselves */
  private objects: SquareObjects | null = null
  /**
   * With buildings and trees on screen a frame is costly, so one is drawn only when something has changed: the camera, an animation, or a
   * call that changes the scene (which asks for a short run of frames). What is drawn is the same whether the view moves or not.
   */
  private drawUntil = 0
  /** Something changed: at least one picture is owed, however late the next frame comes. */
  private mustDraw = true
  /** finer ground pictures where the view has been (see airSceneDetail.ts) */
  private sharp: SharpGround | null = null
  private groundMode = ''
  /** the fine Esri squares are wanted (the Esri picture, with nothing laid on it) */
  private fineGround = false
  private lastEye = new THREE.Vector3()
  private lastTurn = new THREE.Quaternion()
  /** monitor pins are drawn smaller where there are buildings, so they do not tower over the houses */
  private pinScale = 1
  private windOn = true
  private windSpeed = DEFAULT_WIND_SPEED
  private raf = 0
  private last = performance.now()
  private ray = new THREE.Raycaster()
  /** "Follow water": what is drawn (inside the scaled world), its moving dashes, and the pin that marks the start (drawn outside the scaled world, like the markers) */
  private waterGroup: THREE.Group | null = null
  /** the platform's data layers, drawn as one picture over the ground (see lib/airSceneDrape.ts) */
  private drape: THREE.Mesh | null = null
  private waterDash: THREE.CanvasTexture | null = null
  private waterPin: { mesh: THREE.Group; x: number; z: number; r: number } | null = null
  private regionGroup: THREE.Group | null = null
  private regionPins: { mesh: THREE.Group; x: number; z: number; r: number }[] = []
  private pickCb: ((p: { lng: number; lat: number }) => void) | null = null
  private pressed: { x: number; y: number; t: number } | null = null
  private pointer = new THREE.Vector2()
  private reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  private ro: ResizeObserver
  private disposed = false
  /** Parts of the view nothing lies over (pixels), the opening camera pose, and how the picture is at present set into the free part:
   *  `at` is the point of the plain picture (as a share of the view) shown in the middle of the free part, `scale` how much it is shrunk. */
  private clear: ViewBox[] = []
  private homeEye = new THREE.Vector3()
  private homeTurn = new THREE.Quaternion()
  private inset = { at: { x: 0.5, y: 0.5 }, scale: 1 }

  constructor(private container: HTMLElement, private data: EngineData, private onHover: (h: Hover | null) => void) {
    const { grid } = data
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    this.renderer.setPixelRatio(screenSharpness(2))
    this.renderer.setClearColor(0x000000, 0) // the page draws the sky behind it
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    container.appendChild(this.renderer.domElement)
    this.renderer.domElement.style.display = 'block'

    this.labels = new CSS2DRenderer()
    this.labels.domElement.style.position = 'absolute'
    this.labels.domElement.style.inset = '0'
    this.labels.domElement.style.pointerEvents = 'none'
    // its own stacking level: the renderer gives each name a z-index by distance, and those must not climb over the cards drawn on top of the 3D view
    this.labels.domElement.style.zIndex = '0'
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
    this.controls.panSpeed = PAN_SPEED
    this.controls.keyPanSpeed = 14
    // arrow keys move the map once the map has been clicked (the canvas, not the page, so typing in the command box never moves it)
    this.renderer.domElement.tabIndex = 0
    this.renderer.domElement.style.outline = 'none'
    this.controls.listenToKeyEvents(this.renderer.domElement)

    // Light from the north-west, about 30 degrees above the horizon: the usual way a relief map is lit, so ridges read as ridges.
    this.sky = new THREE.HemisphereLight('#bcd0ff', '#1b2433', 0.5)
    this.scene.add(this.sky)
    const sun = new THREE.DirectionalLight('#fff1da', 2.6)
    this.sun = sun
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
    note.element.classList.add('slab-note') // inside the platform it is shown in a corner instead (pages/AirScenePage.tsx)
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
    // tested wells: a short pin with a white rim, so that a dark red head still shows on a dark picture
    const wellGeo = new THREE.SphereGeometry(WELL_RADIUS * s, 16, 12)
    const stemGeo = new THREE.CylinderGeometry(80 * s, 80 * s, 1100 * s, 8)
    const rim = new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.BackSide })
    for (const m of this.data.wells ?? []) {
      if (!this.inside(m.lng, m.lat)) continue
      const { x, z } = toScene(g.meta, m.lng, m.lat)
      const head = new THREE.Mesh(wellGeo, new THREE.MeshBasicMaterial({ color: m.color }))
      const edge = new THREE.Mesh(wellGeo, rim)
      edge.scale.setScalar(1.22)
      const stem = new THREE.Mesh(stemGeo, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.7 }))
      stem.position.y = -(550 + WELL_RADIUS) * s
      head.add(edge, stem)
      head.userData.info = m
      this.markersGroup.add(head)
      this.pickables.push(head)
      this.wells.push({ mesh: head, x, z, halfH: (1100 + WELL_RADIUS) * s, info: m })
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

  /** The biggest towns inside the area, named on the ground. Up to this many are made; the ones that would lie on a bigger town's name are
   *  left out at every frame (thinTownLabels), so zooming in names more of them. */
  private buildTowns(g: TerrainGrid): void {
    this.scene.add(this.townsGroup)
    const inside = this.data.places.filter((p) => this.inside(p.lng, p.lat)).sort((a, b) => b.pop - a.pop)
    const placed: { x: number; z: number }[] = []
    const most = typeof window !== 'undefined' && window.innerWidth < 768 ? 45 : 120
    for (const p of inside) {
      if (placed.length >= most) break
      const { x, z } = toScene(g.meta, p.lng, p.lat)
      // two points of the same place (a town and its ward) are one name
      if (placed.some((q) => Math.hypot(q.x - x, q.z - z) < 300 * this.markerScale)) continue
      placed.push({ x, z })
      const el = document.createElement('div')
      el.textContent = p.name
      el.style.cssText = `font:${p.pop > 250000 ? 700 : p.pop > 20000 ? 600 : 500} ${p.pop > 250000 ? 13 : p.pop > 20000 ? 11 : 10}px/1.1 system-ui,sans-serif;color:#fff;text-shadow:0 0 3px #000,0 0 6px #000,0 1px 2px #000;white-space:nowrap;letter-spacing:.02em`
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
    this.touch()
    this.hour = h
  }

  /** 'aerial' = the Esri picture; a year such as '2025' = the Landsat picture of that year; 'colours' = ground coloured by height. no2Year adds that year's satellite NO2 picture on top of a photo. */
  async setGround(mode: string, no2Year: string | null = null): Promise<void> {
    this.touch(1500)
    const wasClose = this.close
    this.groundMode = mode
    if (mode === 'aerial' && !this.sharp && !this.disposed) {
      this.sharp = new SharpGround(this.world, this.data.grid, (x, z) => this.insideXZ(x, z), this.renderer.capabilities.getMaxAnisotropy(), () => this.touch())
    }
    // NO2 is drawn on the whole-area picture, which the fine squares would hide
    this.fineGround = mode === 'aerial' && !no2Year
    this.sharp?.setVisible(this.fineGround)
    if (wasClose !== this.close || this.objects == null) this.setNavigation()
    // the aerial picture is already bright; the satellite pictures are dark and are lifted
    this.imageMat.color.setScalar(mode === 'aerial' ? 1.45 : 1.55)
    if (mode === 'aerial') {
      const a = await this.loadAerialPicture()
      if (this.disposed || !a) return
      // the NO2 picture is drawn over the finished aerial picture; without NO2 the picture is shown at once and sharpens
      if (no2Year) await a.done
      const tex = no2Year ? await this.groundTexture(`aerial|no2-${no2Year}`, () => this.data.imagery.overNo2(a.canvas, no2Year)) : a.texture
      if (this.disposed || !tex) return
      this.imageMat.map = tex
      this.imageMat.needsUpdate = true
      this.terrainMesh.material = this.imageMat
      this.touch()
      return
    }
    if (mode === 'colours') {
      this.terrainMesh.material = this.colourMat
      return
    }
    const key = no2Year ? `${mode}|no2-${no2Year}` : mode
    const tex = await this.groundTexture(key, () => this.data.imagery.load(mode, Math.min(4096, this.renderer.capabilities.maxTextureSize), no2Year))
    if (this.disposed || !tex) return
    this.imageMat.map = tex
    this.imageMat.needsUpdate = true
    this.terrainMesh.material = this.imageMat
    this.touch()
  }

  /** A ground picture, made once and kept. null if the view went away while it loaded. */
  private async groundTexture(key: string, make: () => Promise<TexImageSource>): Promise<THREE.Texture | null> {
    const have = this.textures.get(key)
    if (have) return have
    const src = await make()
    if (this.disposed) return null
    const tex = new THREE.Texture(src)
    tex.needsUpdate = true
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy()
    this.textures.set(key, tex)
    return tex
  }

  setExaggeration(v: number): void {
    this.touch()
    // with buildings on screen the view is close to the ground, so it has to move up and down with the ground
    if (this.close && v !== this.exag) {
      const t = this.controls.target
      const shift = heightAt(this.data.grid, t.x, t.z) * (v - this.exag)
      t.y += shift
      this.camera.position.y += shift
    }
    this.exag = v
    this.world.scale.y = v
    this.placeMarkers()
    this.placeObjects()
  }

  // ---------- buildings and trees ----------

  /** The whole-area aerial picture: a coarse one is there within a moment and it sharpens as tiles arrive (`done` settles when it is complete). */
  private loadAerialPicture(): Promise<{ canvas: HTMLCanvasElement; texture: THREE.Texture; done: Promise<void> } | null> {
    if (this.aerial) return Promise.resolve(this.aerial)
    if (this.aerialLoading) return this.aerialLoading
    const refresh = () => {
      const t = this.aerial?.texture
      if (!t || this.disposed) return
      t.needsUpdate = true
      this.touch()
    }
    this.aerialLoading = (async () => {
      const { canvas, done } = await startAerial(this.data.imagery.bbox, wholeAreaSide(this.renderer.capabilities.maxTextureSize), refresh, !isPhone())
      if (this.disposed) return null
      const texture = new THREE.CanvasTexture(canvas)
      texture.colorSpace = THREE.SRGBColorSpace
      texture.anisotropy = this.renderer.capabilities.getMaxAnisotropy()
      this.textures.set('aerial', texture)
      this.aerial = { canvas, texture, done }
      void done.then(refresh)
      return this.aerial
    })()
    this.aerialLoading.catch(() => { this.aerialLoading = null }) // a failed load can be tried again
    return this.aerialLoading
  }

  /** Show (or take away) buildings and trees. They load in squares around the point looked at, once the view is close. */
  setObjects(o: ObjectSquares | null): void {
    const had = this.objects != null
    this.clearObjects()
    if (this.disposed) return
    if (o) {
      this.objects = new SquareObjects(this.scene, this.data.grid, o.index, o.base, (lon, lat) => this.inside(lon, lat), () => {
        this.renderer.shadowMap.needsUpdate = true
        this.touch()
      })
    }
    if (had !== (o != null)) this.dressScene(o != null)
    this.placeObjects()
    this.touch()
  }

  /** Camera and light: close among houses, or over the whole relief. */
  private dressScene(close: boolean): void {
    const g = this.data.grid
    const reach = Math.max(g.widthM, g.depthM)
    // over a large area a shadow map is far too coarse to hold a house or a tree, so none are drawn there
    const shadows = !close || reach <= SHADOWS_UP_TO_M
    this.renderer.setPixelRatio(screenSharpness(close ? 1.25 : 2))
    this.resize()
    // among houses, softer and brighter light than the relief map's: here it is walls and crowns that are seen
    this.sky.color.set(close ? '#dbe7ff' : '#bcd0ff')
    this.sky.groundColor.set(close ? '#8a7f6d' : '#1b2433')
    this.sky.intensity = close ? 1.8 : 0.5
    this.sun.intensity = close ? 2.4 : 2.6
    // from the south-west, high, as the afternoon sun is here: the walls one looks at are lit (the relief map's north-west light is not real)
    if (close) this.sun.position.set(-0.45 * reach, 0.62 * reach, 0.55 * reach)
    else this.sun.position.set(-0.55 * reach, 0.42 * reach, -0.55 * reach)
    this.sun.castShadow = shadows
    this.sun.shadow.normalBias = close ? 1.2 : 40
    this.sun.shadow.bias = close ? -0.0002 : -0.0004
    this.sun.shadow.radius = close ? 3 : 1
    this.sun.shadow.mapSize.set(close ? 2048 : 4096, close ? 2048 : 4096)
    this.sun.shadow.map?.dispose()
    this.sun.shadow.map = null
    // nothing that casts a shadow moves, so among houses the shadows are drawn once, not every frame
    this.renderer.shadowMap.autoUpdate = !close
    this.renderer.shadowMap.needsUpdate = true
    this.setNavigation()
    // a small circle is shown from the start with its houses; over a district the view stays where the person has taken it
    if (reach <= SHADOWS_UP_TO_M) this.resetView()
  }

  setObjectsVisible(kind: 'buildings' | 'trees', on: boolean): void {
    this.objects?.setVisible(kind, on)
    this.renderer.shadowMap.needsUpdate = true
    this.touch()
  }

  private placeObjects(): void {
    this.objects?.place(this.exag)
    this.renderer.shadowMap.needsUpdate = true
  }

  private clearObjects(): void {
    this.objects?.dispose()
    this.objects = null
  }

  /** Whether the view is meant to come right down to the ground: with buildings, or with the aerial picture. */
  private get close(): boolean {
    return this.objects != null || this.groundMode === 'aerial'
  }

  private setNavigation(): void {
    const close = this.close
    const reach = Math.max(this.data.grid.widthM, this.data.grid.depthM)
    this.controls.minDistance = close ? 200 : 2500 // closer than this the aerial picture (about 0.5 m at its finest) only smears
    this.controls.screenSpacePanning = !close // close to the ground, dragging slides along it, never up into the air
    this.controls.zoomSpeed = close ? 1.5 : 0.8 // a long way from the whole area down to a street
    this.camera.far = close ? Math.max(400000, 8 * reach) : 400000
    if (!close) {
      this.camera.near = 300
      this.pinScale = 1
      this.placeMarkers()
    }
    this.camera.updateProjectionMatrix()
    if (!this.objects) {
      // The aerial picture carries its own shade and is dark under the relief map's light: brighter fill, and no cast shadows, which are
      // far too coarse to be looked at closely. The sun stays where it is, so slopes still read.
      const aerial = this.groundMode === 'aerial'
      this.sky.intensity = aerial ? 1.4 : 0.5
      this.sun.castShadow = !aerial
      this.renderer.shadowMap.needsUpdate = true
    }
    this.touch()
  }

  /** Ask for frames for a moment: something in the scene has changed. */
  private touch(ms = 600): void {
    this.mustDraw = true
    this.drawUntil = Math.max(this.drawUntil, performance.now() + ms)
  }


  private placeMarkers(): void {
    const g = this.data.grid
    for (const m of this.monitors) {
      m.mesh.scale.setScalar(this.pinScale)
      m.mesh.position.set(m.x, heightAt(g, m.x, m.z) * this.exag + (m.halfH + 420 * this.markerScale) * this.pinScale, m.z)
    }
    for (const m of this.mines) m.mesh.position.set(m.x, heightAt(g, m.x, m.z) * this.exag + m.halfH, m.z)
    for (const m of this.wells) {
      m.mesh.scale.setScalar(this.pinScale)
      m.mesh.position.set(m.x, heightAt(g, m.x, m.z) * this.exag + m.halfH * this.pinScale, m.z)
    }
    for (const t of this.towns) t.label.position.set(t.x, heightAt(g, t.x, t.z) * this.exag + 250, t.z)
    if (this.waterPin) this.waterPin.mesh.position.set(this.waterPin.x, heightAt(g, this.waterPin.x, this.waterPin.z) * this.exag + this.waterPin.r, this.waterPin.z)
    for (const p of this.regionPins) p.mesh.position.set(p.x, heightAt(g, p.x, p.z) * this.exag + p.r, p.z)
  }

  setWindSpeed(times: number): void {
    this.touch()
    this.windSpeed = times
  }

  setVisible(key: LayerKey, on: boolean): void {
    this.touch()
    if (key === 'wind') {
      this.windOn = on
      this.smoke.visible = on
    } else if (key === 'mines') this.mines.forEach((m) => (m.mesh.visible = on))
    else if (key === 'wells') this.wells.forEach((m) => (m.mesh.visible = on))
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
    this.touch()
    const offset = this.camera.position.clone().sub(this.controls.target)
    const len = Math.min(Math.max(offset.length() * factor, this.controls.minDistance), this.controls.maxDistance)
    this.camera.position.copy(this.controls.target).add(offset.setLength(len))
    this.controls.update()
  }

  /** Look straight down (easiest for moving around), keeping the same point and distance. */
  topView(): void {
    this.touch()
    const dist = this.camera.position.distanceTo(this.controls.target)
    this.camera.position.set(this.controls.target.x, this.controls.target.y + dist, this.controls.target.z + 1)
    this.controls.update()
  }

  resetView(): void {
    const g = this.data.grid
    this.touch()
    if (this.objects) {
      const floor = heightAt(g, this.mid.x, this.mid.z) * this.exag
      this.controls.target.set(this.mid.x, floor, this.mid.z)
      this.camera.position.set(this.mid.x - 0.15 * g.widthM, floor + 0.72 * g.widthM, this.mid.z + 1.15 * g.depthM)
      this.arrived()
      return
    }
    this.camera.position.set(this.mid.x - 0.25 * g.widthM, 0.72 * g.widthM, this.mid.z + 1.38 * g.depthM)
    this.controls.target.set(this.mid.x, 1200, this.mid.z + 0.02 * g.depthM)
    // Inside the platform the view is squarer than a whole window: stand further back, so the sides of a wide area stay in it.
    if (this.container.dataset.fit === 'narrow') {
      const back = Math.max(1, 1.45 / (this.container.clientWidth / Math.max(1, this.container.clientHeight)))
      this.camera.position.sub(this.controls.target).multiplyScalar(back).add(this.controls.target)
    }
    this.arrived()
  }

  /** The camera has just been put at its opening pose. */
  private arrived(): void {
    this.controls.update()
    this.homeEye.copy(this.camera.position)
    this.homeTurn.copy(this.camera.quaternion)
    this.frameClear()
  }

  /** Cards lie over parts of the view: show the picture inside one of the free parts given (none: the whole view). The camera is not
   *  moved, so what the visitor set stays as they left it and comes back whole when the cards go. */
  setClearArea(free: ViewBox[]): void {
    this.clear = free
    this.frameClear()
  }

  private frameClear(): void {
    const w = this.container.clientWidth || 1
    const h = this.container.clientHeight || 1
    this.camera.clearViewOffset()
    this.touch()
    if (this.clear.length === 0) {
      this.inset = { at: { x: 0.5, y: 0.5 }, scale: 1 }
      this.controls.panSpeed = PAN_SPEED
      return
    }
    const untouched = this.camera.position.distanceTo(this.homeEye) < 0.02 * this.camera.position.distanceTo(this.controls.target)
      && this.camera.quaternion.angleTo(this.homeTurn) < 0.02
    // from the opening pose the whole area is fitted into the free part; once the visitor has moved, size and middle stay as they were
    const drawn = untouched ? this.outlineOnScreen(w, h) : null
    const { box, scale } = pickFree(this.clear, drawn ? { w: drawn.w, h: drawn.h } : null)
    this.inset = drawn ? { at: { x: drawn.cx / w, y: drawn.cy / h }, scale } : this.inset
    const s = this.inset.scale
    this.camera.setViewOffset(s * w, s * h, s * this.inset.at.x * w - (box.x + box.w / 2), s * this.inset.at.y * h - (box.y + box.h / 2), w, h)
    this.controls.panSpeed = PAN_SPEED / s // a finger's drag still moves the ground as far as the finger went
  }

  /** The box the area's outline takes up in the plain picture (no cards), in pixels. */
  private outlineOnScreen(w: number, h: number): { cx: number; cy: number; w: number; h: number } | null {
    const g = this.data.grid
    this.camera.updateProjectionMatrix()
    this.camera.updateMatrixWorld()
    const p = new THREE.Vector3()
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
    const floor = (this.lo - 90) * this.exag // the foot of the drawn sides (buildSlabWalls)
    for (const rings of this.scenePolygons(g)) {
      for (const pt of rings[0]) {
        for (const height of [heightAt(g, pt.x, pt.z) * this.exag, floor]) {
          p.set(pt.x, height, pt.z).project(this.camera)
          const x = (p.x * 0.5 + 0.5) * w
          const y = (-p.y * 0.5 + 0.5) * h
          x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y)
        }
      }
    }
    return x1 > x0 && y1 > y0 ? { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 } : null
  }

  // ---------- frame loop ----------

  private resize(): void {
    this.touch()
    const w = this.container.clientWidth || 1
    const h = this.container.clientHeight || 1
    this.renderer.setSize(w, h)
    this.labels.setSize(w, h)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.frameClear()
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
    this.raf = requestAnimationFrame(this.frame)
    if (this.close) {
      const moved = this.camera.position.distanceToSquared(this.lastEye) > 1e-4 || this.camera.quaternion.angleTo(this.lastTurn) > 1e-4
      if (moved) {
        this.lastEye.copy(this.camera.position)
        this.lastTurn.copy(this.camera.quaternion)
        this.touch(300)
      }
      const animating = (this.windOn && this.hour != null) || this.waterDash != null
      // a resize clears the picture: if the next frame is slow (longer than the time asked for), it must still be drawn
      if (!animating && !this.mustDraw && now > this.drawUntil) return
      const t = this.controls.target
      const distance = this.camera.position.distanceTo(t)
      this.fitToDistance(distance)
      this.objects?.update(t.x, t.z, distance, this.camera.position)
      if (this.fineGround) this.sharp?.update(t.x, t.z, distance)
    }
    this.mustDraw = false
    this.sizeMarkers()
    this.renderer.render(this.scene, this.camera)
    this.thinTownLabels()
    this.labels.render(this.scene, this.camera)
  }

  private readonly labelPoint = new THREE.Vector3()

  /** Town names that would lie on top of a bigger town's name on the screen are left out for now (the towns are listed biggest first). */
  private thinTownLabels(): void {
    const W = this.renderer.domElement.clientWidth
    const H = this.renderer.domElement.clientHeight
    if (!W || !H) return
    const kept: { x0: number; y0: number; x1: number; y1: number }[] = []
    for (const t of this.towns) {
      const v = this.labelPoint.copy(t.label.position).project(this.camera)
      const x = (v.x * 0.5 + 0.5) * W
      const y = (-v.y * 0.5 + 0.5) * H
      const half = (t.label.element.textContent?.length ?? 6) * 3.6 + 6
      const box = { x0: x - half, y0: y - 18, x1: x + half, y1: y + 2 }
      const hidden = v.z > 1 || kept.some((k) => k.x0 < box.x1 && box.x0 < k.x1 && k.y0 < box.y1 && box.y0 < k.y1)
      t.label.visible = !hidden
      if (!hidden) kept.push(box)
    }
  }

  private monitorsOn = true

  /** A pin or a cube is sized for the whole area; seen from close by it would fill the screen. Each one is held to MARKER_PIXELS. */
  private sizeMarkers(): void {
    const g = this.data.grid
    const height = this.renderer.domElement.clientHeight || 1
    // metres on screen per pixel, for each metre of distance from the camera
    const perMetre = (2 * Math.tan((this.camera.fov * Math.PI) / 360)) / height
    const fit = (m: Marker, usual: number, radius: number) => {
      const most = (MARKER_PIXELS * perMetre * this.camera.position.distanceTo(m.mesh.getWorldPosition(this.markerAt))) / (radius * this.markerScale)
      return Math.min(usual, most)
    }
    const place = (m: Marker, scale: number, lift: number) => {
      if (Math.abs(scale - m.mesh.scale.x) < 0.02 * m.mesh.scale.x) return
      m.mesh.scale.setScalar(scale)
      m.mesh.position.y = heightAt(g, m.x, m.z) * this.exag + lift * scale
    }
    for (const m of this.wells) if (m.mesh.visible) place(m, fit(m, 1, WELL_RADIUS), m.halfH)
    for (const m of this.monitors) if (m.mesh.visible) place(m, fit(m, this.pinScale, 420), m.halfH + 420 * this.markerScale)
    for (const m of this.mines) if (m.mesh.visible) place(m, fit(m, 1, 300), m.halfH)
  }

  /** Close up (buildings or the aerial picture) the view runs from the whole area down to one street: pins and the nearest drawn distance follow. */
  private fitToDistance(distance: number): void {
    // full size from the opening view of the area; smaller as the camera comes down
    const full = this.objects ? 20000 : Math.min(20000, 1.4 * Math.max(this.data.grid.widthM, this.data.grid.depthM))
    const pin = Math.min(1, Math.max(0.13, distance / full))
    if (Math.abs(pin - this.pinScale) > 0.04 * this.pinScale) {
      this.pinScale = pin
      this.placeMarkers()
    }
    // a near limit of a few metres seen from many kilometres makes far surfaces fight each other
    const near = Math.min(300, Math.max(4, distance / 200))
    if (Math.abs(near - this.camera.near) > 0.2 * this.camera.near) {
      this.camera.near = near
      this.camera.updateProjectionMatrix()
    }
  }

  /** Stop the map being moved away until the slab is out of sight: the point looked at stays inside the box. */
  private keepInView(): void {
    const g = this.data.grid
    const t = this.controls.target
    if (this.close) this.pinTargetToGround()
    const x = Math.min(Math.max(t.x, -g.widthM / 2), g.widthM / 2)
    const z = Math.min(Math.max(t.z, -g.depthM / 2), g.depthM / 2)
    if (x === t.x && z === t.z) return
    this.camera.position.x += x - t.x
    this.camera.position.z += z - t.z
    t.x = x
    t.z = z
  }

  /**
   * Zooming and turning happen around the point looked at. Close up, that point must be on the ground, or zooming heads into the air. It is
   * slid along the line of sight to where it meets the ground, so the picture itself does not jump.
   */
  private pinTargetToGround(): void {
    const t = this.controls.target
    const eye = this.camera.position
    const down = t.y - eye.y
    if (down > -1) return // looking level or upwards: leave it
    const floor = heightAt(this.data.grid, t.x, t.z) * this.exag
    if (Math.abs(floor - t.y) < 0.5) return
    const along = (floor - eye.y) / down
    if (along <= 0.05 || along > 20) return
    t.sub(eye).multiplyScalar(along).add(eye)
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
        advance(pt, w, dt * this.windSpeed, g.widthM, g.depthM)
        // the rise is a drawn effect: slowed with the drift, or at the wind's own speed the puffs would go up faster than along
        this.ph[i] += dt * (4 + speed * 2) * Math.min(1, this.windSpeed / 100)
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
    this.touch()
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
    return (2 * d * Math.tan((this.camera.fov * Math.PI) / 360)) / Math.max(1, this.container.clientHeight * this.inset.scale)
  }

  /** While a callback is set, a click (not a drag) on the ground reports where; the cursor becomes a cross. */
  setPicking(cb: ((p: { lng: number; lat: number }) => void) | null): void {
    this.touch()
    this.pickCb = cb
    this.renderer.domElement.style.cursor = cb ? 'crosshair' : ''
  }

  private onPointerDown = (e: PointerEvent): void => {
    this.pressed = { x: e.clientX, y: e.clientY, t: performance.now() }
  }

  private onPointerUp = (e: PointerEvent): void => {
    const d = this.pressed
    this.pressed = null
    if (!d || e.button !== 0) return
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5 || performance.now() - d.t > 600) return
    if (!this.pickCb) {
      if (e.pointerType !== 'mouse') this.onPointerMove(e)
      return
    }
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
    this.touch()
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

  /**
   * The water of the whole area (or, with null, nothing): the path each large incoming river takes through it, in blue, a blue ring where it
   * comes in and an amber ring where a large river leaves. Only what lies inside the area is drawn, like every layer.
   */
  setRegionWater(d: { streams: LonLat[][]; marks: { at: LonLat; kind: 'in' | 'out' }[] } | null): void {
    this.touch()
    this.clearRegionWater()
    if (!d) return
    const g = this.data.grid
    const hw = Math.max(12, Math.max(g.widthM, g.depthM) / 500)
    const group = new THREE.Group()
    const mat = (order: number, colour: string) =>
      new THREE.MeshBasicMaterial({ color: colour, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 - order, polygonOffsetUnits: -4 - order })
    for (const line of d.streams) {
      for (const run of this.insideRuns(line)) {
        for (const [geo, colour, order, rank] of [[this.ribbon(run, hw * 1.7, hw * 0.3, hw * 8), '#ffffff', 2, 0], [this.ribbon(run, hw * 1.0, hw * 0.45, hw * 8), '#1d4ed8', 3, 1]] as const) {
          if (!geo) continue
          const mesh = new THREE.Mesh(geo, mat(rank + 1, colour))
          mesh.renderOrder = order
          group.add(mesh)
        }
      }
    }
    this.world.add(group)
    this.regionGroup = group
    for (const m of d.marks) {
      if (!this.inside(m.at[0], m.at[1])) continue
      const { x, z } = toScene(g.meta, m.at[0], m.at[1])
      const r = hw * 3.4
      const pin = new THREE.Group()
      pin.add(new THREE.Mesh(new THREE.SphereGeometry(r * 1.3, 18, 12), new THREE.MeshBasicMaterial({ color: m.kind === 'in' ? '#1d4ed8' : '#d97706' })))
      pin.add(new THREE.Mesh(new THREE.SphereGeometry(r, 18, 12), new THREE.MeshBasicMaterial({ color: '#ffffff' })))
      this.markersGroup.add(pin)
      this.regionPins.push({ mesh: pin, x, z, r })
    }
    this.placeMarkers()
  }

  private clearRegionWater(): void {
    if (this.regionGroup) {
      this.world.remove(this.regionGroup)
      this.regionGroup.traverse((o) => {
        const m = o as THREE.Mesh
        m.geometry?.dispose?.()
        ;(m.material as THREE.Material | undefined)?.dispose?.()
      })
      this.regionGroup = null
    }
    for (const p of this.regionPins) {
      this.markersGroup.remove(p.mesh)
      p.mesh.traverse((o) => {
        const m = o as THREE.Mesh
        m.geometry?.dispose?.()
        ;(m.material as THREE.Material | undefined)?.dispose?.()
      })
    }
    this.regionPins = []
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
    this.onHover(info ? { title: info.title, lines: info.lines, well: info.well, x: e.clientX - r.left, y: e.clientY - r.top } : null)
  }

  // a finger "leaves" as soon as it is lifted, which must not close what its tap just opened
  private onPointerLeave = (e: PointerEvent): void => { if (e.pointerType !== 'touch') this.onHover(null) }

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
    this.sharp?.dispose()
    this.sharp = null
    this.setDrape(null)
    this.clearObjects()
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

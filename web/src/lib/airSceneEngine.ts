/**
 * "Air today" scene: the three.js drawing code. It only draws data (terrain, mapped features, weather-model wind and mixing
 * height). It does not simulate pollution. See airScene.ts for the tested calculations.
 *
 * Heights: everything inside `world` is in true metres and is stretched together by world.scale.y (the vertical exaggeration).
 * Markers and wind streaks sit outside `world` and are placed at ground * exaggeration, so they stay the same size.
 */
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { CSS2DObject, CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js'
import { advance, heightAt, imageUV, insideBox, toScene, windAtHeight, type Hour, type TerrainGrid } from './airScene'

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
  district: LonLat[][]
  /** approximate mine areas (polygon rings) */
  leases: LonLat[][]
  /** real satellite pictures to drape on the ground: edges [west, south, east, north] and a way to name each year's file */
  imagery: { bbox: [number, number, number, number]; url: (year: string) => string }
}

export interface Hover {
  title: string
  lines: string[]
  x: number
  y: number
}

export type LayerKey = 'wind' | 'lid' | 'mines' | 'monitors' | 'lines' | 'leases'

/** The streaks move about this many times faster than the real wind, so that a day's wind can be watched in seconds. */
export const TIME_SCALE = 400
const PARTICLES = 1200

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
  private airGroup = new THREE.Group()
  private blh: number | null = null
  private labelsShown = true
  private monitors: Marker[] = []
  private mines: Marker[] = []
  private pickables: THREE.Object3D[] = []
  private lid!: THREE.Mesh
  private lidWire!: THREE.Mesh
  private lidGround!: Float32Array
  private lines!: THREE.Group
  private leasesGroup!: THREE.Group
  private terrainMesh!: THREE.Mesh
  private colourMat!: THREE.MeshStandardMaterial
  private imageMat!: THREE.MeshStandardMaterial
  private textures = new Map<string, THREE.Texture>()
  private streaks!: THREE.LineSegments
  private px = new Float32Array(PARTICLES)
  private pz = new Float32Array(PARTICLES)
  private ph = new Float32Array(PARTICLES)
  private hour: Hour | null = null
  private exag = 5
  private windOn = true
  private raf = 0
  private last = performance.now()
  private ray = new THREE.Raycaster()
  private pointer = new THREE.Vector2()
  private reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  private ro: ResizeObserver
  private disposed = false

  constructor(private container: HTMLElement, private data: EngineData, private onHover: (h: Hover | null) => void) {
    const { grid } = data
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    this.renderer.setClearColor('#09111b')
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

    this.scene.add(new THREE.HemisphereLight('#c8d8ff', '#1b2433', 0.7))
    const sun = new THREE.DirectionalLight('#fff1da', 2.1)
    sun.position.set(-36000, 9000, 12000)
    this.scene.add(sun)

    this.scene.add(this.world)
    this.scene.add(this.markersGroup)
    this.scene.add(this.airGroup)
    this.buildTerrain(grid)
    this.buildSlabWalls(grid)
    this.buildLid(grid)
    this.buildLines(grid)
    this.buildMarkers(grid)
    this.buildStreaks(grid)
    this.setExaggeration(this.exag)
    this.resetView()

    this.ro = new ResizeObserver(() => this.resize())
    this.ro.observe(container)
    this.resize()

    const dom = this.renderer.domElement
    dom.addEventListener('pointermove', this.onPointerMove)
    dom.addEventListener('pointerleave', this.onPointerLeave)
    this.raf = requestAnimationFrame(this.frame)
  }

  // ---------- building ----------

  private buildTerrain(g: TerrainGrid): void {
    const { cols, rows } = g.meta
    const pos = new Float32Array(cols * rows * 3)
    const col = new Float32Array(cols * rows * 3)
    const uv = new Float32Array(cols * rows * 2)
    const c = new THREE.Color()
    const m = g.meta
    for (let r = 0; r < rows; r++) {
      for (let k = 0; k < cols; k++) {
        const i = r * cols + k
        const h = g.h[i]
        pos[i * 3] = (k / (cols - 1) - 0.5) * g.widthM
        pos[i * 3 + 1] = h
        pos[i * 3 + 2] = (r / (rows - 1) - 0.5) * g.depthM
        ramp((h - g.meta.minM) / (g.meta.maxM - g.meta.minM), c)
        col[i * 3] = c.r
        col[i * 3 + 1] = c.g
        col[i * 3 + 2] = c.b
        const { u, v } = imageUV(this.data.imagery.bbox, m.west + (k / (cols - 1)) * (m.east - m.west), m.north - (r / (rows - 1)) * (m.north - m.south))
        uv[i * 2] = u
        uv[i * 2 + 1] = v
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
    geo.setIndex(new THREE.BufferAttribute(idx, 1))
    geo.computeVertexNormals()
    this.colourMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 })
    this.imageMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(1.9, 1.9, 1.9), roughness: 1, metalness: 0 })
    this.terrainMesh = new THREE.Mesh(geo, this.colourMat)
    this.world.add(this.terrainMesh)
  }

  private buildSlabWalls(g: TerrainGrid): void {
    const { cols, rows } = g.meta
    const floor = g.meta.minM - 90
    const edges: [number, number][][] = [[], [], [], []]
    for (let k = 0; k < cols; k++) {
      edges[0].push([k, 0])
      edges[1].push([cols - 1 - k, rows - 1])
    }
    for (let r = 0; r < rows; r++) {
      edges[2].push([cols - 1, r])
      edges[3].push([0, rows - 1 - r])
    }
    const pos: number[] = []
    const col: number[] = []
    const idx: number[] = []
    const c = new THREE.Color()
    const bottom = new THREE.Color('#0d1520')
    for (const edge of edges) {
      const base = pos.length / 3
      for (const [k, r] of edge) {
        const h = g.h[r * cols + k]
        const x = (k / (cols - 1) - 0.5) * g.widthM
        const z = (r / (rows - 1) - 0.5) * g.depthM
        ramp((h - g.meta.minM) / (g.meta.maxM - g.meta.minM), c).multiplyScalar(0.7)
        pos.push(x, h, z, x, floor, z)
        col.push(c.r, c.g, c.b, bottom.r, bottom.g, bottom.b)
      }
      for (let i = 0; i < edge.length - 1; i++) {
        const a = base + i * 2
        idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3)
      }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    geo.setIndex(idx)
    geo.computeVertexNormals()
    this.world.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })))
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(g.widthM, g.depthM), new THREE.MeshBasicMaterial({ color: '#0d1520', side: THREE.DoubleSide }))
    plate.rotation.x = -Math.PI / 2
    plate.position.y = floor
    this.world.add(plate)
    const note = this.makeLabel('Sides and floor are only a drawing, not real rock')
    note.position.set(0, g.meta.minM - 40, g.depthM / 2 + 40)
    this.world.add(note)
  }

  private buildLid(g: TerrainGrid): void {
    const step = 8
    const cols = Math.ceil((g.meta.cols - 1) / step) + 1
    const rows = Math.ceil((g.meta.rows - 1) / step) + 1
    this.lidGround = new Float32Array(cols * rows)
    const pos = new Float32Array(cols * rows * 3)
    for (let r = 0; r < rows; r++) {
      for (let k = 0; k < cols; k++) {
        const x = (k / (cols - 1) - 0.5) * g.widthM
        const z = (r / (rows - 1) - 0.5) * g.depthM
        this.lidGround[r * cols + k] = heightAt(g, x, z)
        pos[(r * cols + k) * 3] = x
        pos[(r * cols + k) * 3 + 2] = z
      }
    }
    const idx: number[] = []
    for (let r = 0; r < rows - 1; r++) {
      for (let k = 0; k < cols - 1; k++) {
        const a = r * cols + k
        idx.push(a, a + cols, a + 1, a + 1, a + cols, a + cols + 1)
      }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setIndex(idx)
    this.lid = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#79aaff', transparent: true, opacity: 0.11, side: THREE.DoubleSide, depthWrite: false }))
    this.lidWire = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#9ec3ff', wireframe: true, transparent: true, opacity: 0.035, depthWrite: false }))
    this.lid.visible = false
    this.lidWire.visible = false
    this.lid.renderOrder = 2
    this.lidWire.renderOrder = 2
    this.airGroup.add(this.lid, this.lidWire)
  }

  private lineSet(g: TerrainGrid, lines: LonLat[][], colour: string, opacity: number, offsetM: number): THREE.LineSegments {
    const pts: number[] = []
    for (const line of lines) {
      for (let i = 0; i < line.length - 1; i++) {
        const [lo0, la0] = line[i]
        const [lo1, la1] = line[i + 1]
        if (!insideBox(g.meta, lo0, la0) || !insideBox(g.meta, lo1, la1)) continue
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
    this.lines.add(this.lineSet(g, this.data.district, '#ffffff', 0.55, 16))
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
    const pinGeo = new THREE.CylinderGeometry(110, 110, 1800, 10)
    const headGeo = new THREE.SphereGeometry(420, 16, 12)
    for (const m of this.data.monitors) {
      const { x, z } = toScene(g.meta, m.lng, m.lat)
      const colour = m.kind === 'continuous' ? '#3ee6c5' : '#ffd166'
      const head = new THREE.Mesh(headGeo, new THREE.MeshBasicMaterial({ color: colour }))
      const pin = new THREE.Mesh(pinGeo, new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.8 }))
      pin.position.y = -900 - 420
      head.add(pin)
      const label = this.makeLabel(shortMonitorName(m.title))
      label.position.set(0, 700, 0)
      head.add(label)
      this.markersGroup.add(head)
      this.pickables.push(head)
      head.userData.info = m
      this.monitors.push({ mesh: head, x, z, halfH: 1800, info: m, label })
    }
    const mineGeo = new THREE.BoxGeometry(420, 420, 420)
    for (const m of this.data.mines) {
      if (!insideBox(g.meta, m.lng, m.lat)) continue
      const { x, z } = toScene(g.meta, m.lng, m.lat)
      const mesh = new THREE.Mesh(mineGeo, new THREE.MeshBasicMaterial({ color: '#ff8a3d' }))
      this.markersGroup.add(mesh)
      this.pickables.push(mesh)
      mesh.userData.info = m
      this.mines.push({ mesh, x, z, halfH: 210, info: m })
    }
  }

  private buildStreaks(g: TerrainGrid): void {
    for (let i = 0; i < PARTICLES; i++) {
      this.px[i] = (Math.random() - 0.5) * g.widthM
      this.pz[i] = (Math.random() - 0.5) * g.depthM
      this.ph[i] = 15 + Math.pow(Math.random(), 1.6) * 260
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PARTICLES * 6), 3))
    const col = new Float32Array(PARTICLES * 6)
    for (let i = 0; i < PARTICLES; i++) col.set([0.42, 0.58, 0.7, 0, 0, 0], i * 6)
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
    this.streaks = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))
    this.streaks.frustumCulled = false
    this.streaks.renderOrder = 3
    this.scene.add(this.streaks)
  }

  // ---------- public controls ----------

  setHour(h: Hour | null): void {
    this.hour = h
    this.blh = h?.blh ?? null
    this.lid.visible = this.lidOn && this.blh != null
    this.lidWire.visible = this.lid.visible
    this.updateLid()
  }

  /** The mixing layer is a height above the ground. The hills are stretched, the air above them is not: lid = stretched ground + true height. */
  private updateLid(): void {
    if (this.blh == null) return
    const p = this.lid.geometry.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) p.setY(i, this.lidGround[i] * this.exag + this.blh)
    p.needsUpdate = true
  }

  private lidOn = true

  /** 'colours' = ground coloured by height; a year such as '2025' = the Landsat picture of that year draped on the ground. */
  async setGround(mode: string): Promise<void> {
    if (mode === 'colours') {
      this.terrainMesh.material = this.colourMat
      return
    }
    let tex = this.textures.get(mode)
    if (!tex) {
      tex = await new THREE.TextureLoader().loadAsync(this.data.imagery.url(mode))
      tex.colorSpace = THREE.SRGBColorSpace
      tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy()
      this.textures.set(mode, tex)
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
    this.updateLid()
  }

  private placeMarkers(): void {
    const g = this.data.grid
    for (const m of this.monitors) m.mesh.position.set(m.x, heightAt(g, m.x, m.z) * this.exag + m.halfH + 420, m.z)
    for (const m of this.mines) m.mesh.position.set(m.x, heightAt(g, m.x, m.z) * this.exag + m.halfH, m.z)
  }

  setVisible(key: LayerKey, on: boolean): void {
    if (key === 'wind') {
      this.windOn = on
      this.streaks.visible = on
    } else if (key === 'lid') {
      this.lidOn = on
      this.setHour(this.hour)
    } else if (key === 'mines') this.mines.forEach((m) => (m.mesh.visible = on))
    else if (key === 'monitors') {
      this.monitorsOn = on
      this.monitors.forEach((m) => { m.mesh.visible = on; if (m.label) m.label.visible = on && this.labelsShown })
    }
    else if (key === 'lines') this.lines.visible = on
    else if (key === 'leases') this.leasesGroup.visible = on
  }

  resetView(): void {
    const g = this.data.grid
    this.camera.position.set(-0.25 * g.widthM, 0.72 * g.widthM, 1.38 * g.depthM)
    this.controls.target.set(0, 1200, 0.02 * g.depthM)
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
    if (this.windOn && this.hour) this.stepStreaks(this.reduced ? 0 : dt)
    this.controls.update()
    this.updateLabels()
    this.renderer.render(this.scene, this.camera)
    this.labels.render(this.scene, this.camera)
    this.raf = requestAnimationFrame(this.frame)
  }

  private monitorsOn = true

  private updateLabels(): void {
    const near = this.camera.position.distanceTo(this.controls.target) < 36000
    if (near === this.labelsShown) return
    this.labelsShown = near
    for (const m of this.monitors) if (m.label) m.label.visible = near && this.monitorsOn
  }

  private stepStreaks(dt: number): void {
    const g = this.data.grid
    const h = this.hour
    if (!h) return
    const p = this.streaks.geometry.getAttribute('position') as THREE.BufferAttribute
    const a = p.array as Float32Array
    const pt = { x: 0, z: 0 }
    for (let i = 0; i < PARTICLES; i++) {
      pt.x = this.px[i]
      pt.z = this.pz[i]
      const v = windAtHeight(h, this.ph[i])
      if (dt > 0) advance(pt, v, dt * TIME_SCALE, g.widthM, g.depthM)
      this.px[i] = pt.x
      this.pz[i] = pt.z
      const speed = Math.hypot(v.x, v.z)
      const len = Math.min(Math.max(speed * 480, 250), 4000)
      const ux = speed > 1e-6 ? v.x / speed : 0
      const uz = speed > 1e-6 ? v.z / speed : 0
      const y = (heightAt(g, pt.x, pt.z) + this.ph[i]) * this.exag
      a[i * 6] = pt.x
      a[i * 6 + 1] = y
      a[i * 6 + 2] = pt.z
      a[i * 6 + 3] = pt.x - ux * len
      a[i * 6 + 4] = y
      a[i * 6 + 5] = pt.z - uz * len
    }
    p.needsUpdate = true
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
    this.controls.dispose()
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh
      m.geometry?.dispose?.()
      const mat = m.material as THREE.Material | THREE.Material[] | undefined
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose())
      else mat?.dispose?.()
    })
    this.textures.forEach((x) => x.dispose())
    this.renderer.dispose()
    dom.remove()
    this.labels.domElement.remove()
  }
}

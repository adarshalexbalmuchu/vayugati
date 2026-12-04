import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

// The node on the public website: a picture to turn round, nothing more. public/site/unit.json holds only its outer
// surfaces and is written by experiments/station/build.py (millimetres, z up, front towards -y).

type Part = { group: string; color: [number, number, number]; p: string; t: string }

// where each part flies in from, in metres (x right, y up, z towards the viewer), and when it starts, in seconds
const ENTRY: Record<string, { from: [number, number, number]; at: number }> = {
  frame: { from: [0, 0, -0.5], at: 0 },
  sensor: { from: [-0.75, 0, 0.35], at: 0.35 },
  power: { from: [0.75, 0, 0.35], at: 0.5 },
  batt2: { from: [0, -0.65, 0.25], at: 0.75 },
  band2: { from: [0, -0.65, -0.25], at: 0.75 },
  arms: { from: [0, 0.35, -0.35], at: 1 },
  lever: { from: [0, 0.85, 0], at: 1.25 },
  panel150: { from: [0, 0.85, 0], at: 1.25 },
  amb: { from: [0.65, 0, 0], at: 1.55 },
  cable: { from: [0.65, 0, 0], at: 1.55 },
}
const FLIGHT = 1.1
const SETTLED = 1.55 + FLIGHT

const CENTRE = new THREE.Vector3(0.02, 3.27, 0.28)
const HALF_WIDTH = 0.86
const HALF_HEIGHT = 0.62
const START = { az: -0.55, el: 0.12 }

const decode = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer

function material([r, g, b]: Part['color'], group: string) {
  const colour = new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace)
  const cells = group.startsWith('panel') && b > r * 2
  const grey = Math.max(r, g, b) - Math.min(r, g, b) < 0.1
  const metal = grey && r > 0.3 && r < 0.84
  return new THREE.MeshStandardMaterial({
    color: colour,
    roughness: cells ? 0.16 : metal ? 0.46 : 0.62,
    metalness: cells ? 0.45 : metal ? 0.55 : 0.05,
    flatShading: true,
    side: THREE.DoubleSide,
  })
}

export type UnitScene = {
  setTurning: (on: boolean) => void
  zoom: (by: number) => void
  reset: () => void
  dispose: () => void
}

export async function createUnitScene(host: HTMLElement, signal: AbortSignal): Promise<UnitScene> {
  const response = await fetch('/site/unit.json', { signal })
  if (!response.ok) throw new Error(`unit.json: ${response.status}`)
  const parts = (await response.json()) as Part[]
  signal.throwIfAborted()

  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.92
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap

  const scene = new THREE.Scene()
  const pmrem = new THREE.PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  const environment = pmrem.fromScene(room, 0.04)
  scene.environment = environment.texture
  scene.environmentIntensity = 0.45

  const sun = new THREE.DirectionalLight(0xfff1dc, 2.6)
  sun.position.set(-2.2, 7, 3.4)
  sun.target.position.copy(CENTRE)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -1.4, right: 1.4, top: 1.4, bottom: -1.4, near: 1, far: 9 })
  sun.shadow.bias = -0.0004
  sun.shadow.normalBias = 0.008
  scene.add(sun, sun.target, new THREE.HemisphereLight(0xdff4ff, 0x8a7a66, 0.7))

  const groups = new Map<string, THREE.Group>()
  const materials: THREE.Material[] = []
  const geometries: THREE.BufferGeometry[] = []
  const outline = new THREE.LineBasicMaterial({ color: 0x223038, transparent: true, opacity: 0.28 })
  materials.push(outline)
  for (const part of parts) {
    const mm = new Float32Array(decode(part.p))
    const metres = new Float32Array(mm.length)
    for (let i = 0; i < mm.length; i += 3) metres.set([mm[i] / 1000, mm[i + 2] / 1000, -mm[i + 1] / 1000], i)
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(metres, 3))
    geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(decode(part.t)), 1))
    geometry.computeVertexNormals()
    const surface = material(part.color, part.group)
    const mesh = new THREE.Mesh(geometry, surface)
    mesh.castShadow = true
    mesh.receiveShadow = true
    let group = groups.get(part.group)
    if (!group) {
      group = new THREE.Group()
      groups.set(part.group, group)
      scene.add(group)
    }
    // fine edges keep pale sheets apart from one another against the pale sky
    const edges = new THREE.EdgesGeometry(geometry, 35)
    group.add(mesh, new THREE.LineSegments(edges, outline))
    geometries.push(geometry, edges)
    materials.push(surface)
  }

  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 60)
  let az = START.az
  let el = START.el
  let scale = 1
  let turning = !still
  let clock = still ? SETTLED : 0
  let sway = 0
  let visible = true
  let frame = 0
  let last = 0
  let drag: { x: number; y: number; id: number } | null = null

  const ease = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3)

  function render() {
    for (const [name, group] of groups) {
      const entry = ENTRY[name]
      if (!entry) continue
      const left = 1 - ease((clock - entry.at) / FLIGHT)
      group.position.set(...entry.from).multiplyScalar(left)
      group.visible = clock >= entry.at
    }
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
    const distance = Math.max(HALF_HEIGHT / tan, HALF_WIDTH / (tan * camera.aspect)) / scale + 0.45
    const a = az + Math.sin(sway) * 0.5
    camera.position
      .set(Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el))
      .multiplyScalar(distance - 0.1)
      .add(CENTRE)
    camera.lookAt(CENTRE)
    renderer.render(scene, camera)
  }

  // frames are only drawn while something is moving and the picture is on screen
  const moving = () => visible && (clock < SETTLED || (turning && !drag))
  function tick(now: number) {
    frame = 0
    const step = last ? Math.min(0.05, (now - last) / 1000) : 0
    last = now
    if (clock < SETTLED) clock += step
    else if (turning && !drag) sway += step * 0.28
    render()
    if (moving()) frame = requestAnimationFrame(tick)
    else last = 0
  }
  const wake = () => {
    if (!frame && visible) frame = requestAnimationFrame(tick)
  }

  const canvas = renderer.domElement
  canvas.style.cssText = 'display:block;width:100%;height:100%;cursor:grab;touch-action:pan-y'
  // the pole runs out of the picture: fade it away instead of cutting it off
  const fade = 'linear-gradient(to bottom, transparent, #000 14%, #000 82%, transparent)'
  canvas.style.maskImage = fade
  canvas.style.setProperty('-webkit-mask-image', fade)
  canvas.tabIndex = 0
  canvas.setAttribute('role', 'img')
  canvas.setAttribute('aria-label', '3D picture of the Vayu Gati node on a pole. Drag or use the arrow keys to turn it.')
  host.appendChild(canvas)

  const turnBy = (dAz: number, dEl: number) => {
    az += dAz
    el = Math.min(1.1, Math.max(-1.1, el + dEl))
    wake()
  }
  const down = (e: PointerEvent) => {
    if (e.button !== 0) return
    // keep the angle on screen when the hand takes over from the slow swing
    az += Math.sin(sway) * 0.5
    sway = 0
    clock = SETTLED
    drag = { x: e.clientX, y: e.clientY, id: e.pointerId }
    canvas.setPointerCapture(e.pointerId)
    canvas.style.cursor = 'grabbing'
  }
  const move = (e: PointerEvent) => {
    if (!drag || drag.id !== e.pointerId) return
    turnBy((drag.x - e.clientX) * 0.008, (e.clientY - drag.y) * 0.006)
    drag = { x: e.clientX, y: e.clientY, id: e.pointerId }
  }
  const up = () => {
    drag = null
    canvas.style.cursor = 'grab'
    wake()
  }
  const key = (e: KeyboardEvent) => {
    const by: Record<string, [number, number]> = { ArrowLeft: [-0.16, 0], ArrowRight: [0.16, 0], ArrowUp: [0, 0.12], ArrowDown: [0, -0.12] }
    if (!by[e.key]) return
    e.preventDefault()
    turnBy(...by[e.key])
  }
  canvas.addEventListener('pointerdown', down)
  canvas.addEventListener('pointermove', move)
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) canvas.addEventListener(n, up)
  canvas.addEventListener('keydown', key)

  const resize = new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = host
    if (!w || !h) return
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    render()
  })
  resize.observe(host)
  const onScreen = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    if (visible) wake()
  })
  onScreen.observe(host)
  wake()

  return {
    setTurning(on) {
      turning = on
      wake()
    },
    zoom(by) {
      scale = Math.min(2.6, Math.max(0.7, scale * by))
      wake()
    },
    reset() {
      az = START.az
      el = START.el
      scale = 1
      sway = 0
      clock = still ? SETTLED : 0
      render()
      wake()
    },
    dispose() {
      cancelAnimationFrame(frame)
      resize.disconnect()
      onScreen.disconnect()
      for (const g of geometries) g.dispose()
      for (const m of materials) m.dispose()
      environment.dispose()
      room.dispose()
      pmrem.dispose()
      renderer.dispose()
      canvas.remove()
    },
  }
}

import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

// The node on the public website: a picture to turn round, nothing more. public/site/unit.json holds only its outer
// surfaces and is written by experiments/station/build.py (millimetres, z up, front towards -y).

type Surface = { group: string; color: [number, number, number]; p: string; t: string }
type Logo = { group: string; logo: { x: [number, number]; y: number; z: [number, number] } }
type Hinge = { group: string; hinge: { y: number; z: number; drawn: number } }
type Wall = { group: string; wall: { y: number } }
type Part = Surface | Logo | Hinge | Wall

// where each part flies in from, in metres (x right, y up, z towards the viewer), and when it starts, in seconds
const ENTRY: Record<string, { from: [number, number, number]; at: number }> = {
  frame: { from: [0, 0, -0.5], at: 0 },
  clamp: { from: [0, 0, -0.5], at: 0 },
  wallkit: { from: [0, 0, -0.5], at: 0 },
  wallkit2: { from: [0, -0.65, -0.25], at: 0.75 },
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
// the second place to look from: under the unit, where it takes in the air
const BELOW = { az: 0, el: -1.13, centre: new THREE.Vector3(0.1, 2.93, 0.19), halfWidth: 0.47, halfHeight: 0.34 }
// these turn about the panel's pivot
const SWINGING = ['panel150', 'lever']

// a plastered brick wall, drawn here and faded at its edges so that it reads as part of a bigger one
const WALL_SIZE = { width: 3.2, height: 2.7 }
function wallTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 1280
  canvas.height = 1080
  const pen = canvas.getContext('2d')!
  const perMetre = canvas.width / WALL_SIZE.width
  pen.fillStyle = '#c9b9a6'
  pen.fillRect(0, 0, canvas.width, canvas.height)
  const course = 0.085 * perMetre
  const brick = 0.24 * perMetre
  for (let row = 0; row * course < canvas.height; row++) {
    for (let x = -(row % 2) * brick * 0.5, i = 0; x < canvas.width; x += brick, i++) {
      const shade = ((row * 37 + i * 61) % 11) - 5
      pen.fillStyle = `rgb(${190 + shade * 2} ${165 + shade * 2} ${143 + shade * 2})`
      pen.fillRect(x + 1.5, row * course + 1.5, brick - 3, course - 3)
    }
  }
  pen.globalCompositeOperation = 'destination-in'
  pen.translate(canvas.width / 2, canvas.height / 2)
  pen.scale(canvas.width / 2, canvas.height / 2)
  const fade = pen.createRadialGradient(0, 0, 0.45, 0, 0, 1)
  fade.addColorStop(0, '#000')
  fade.addColorStop(1, 'transparent')
  pen.fillStyle = fade
  pen.fillRect(-1, -1, 2, 2)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}
// a wall cannot be walked behind
const WALL_TURN = 1.3
const shortWay = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))

const decode = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer

function material([r, g, b]: Surface['color'], group: string) {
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
  setBelow: (on: boolean) => void
  setWall: (on: boolean) => void
  setPanelAngle: (degrees: number) => void
  reset: () => void
  dispose: () => void
}

export async function createUnitScene(host: HTMLElement, signal: AbortSignal): Promise<UnitScene> {
  const response = await fetch('/site/unit.json', { signal })
  if (!response.ok) throw new Error(`unit.json: ${response.status}`)
  const parts = (await response.json()) as Part[]
  signal.throwIfAborted()

  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const logo = await new THREE.TextureLoader().loadAsync('/brand/logo.png')
  signal.throwIfAborted()
  logo.colorSpace = THREE.SRGBColorSpace

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.92
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  logo.anisotropy = renderer.capabilities.getMaxAnisotropy()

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
  // light from under the unit, brought up only while looking from below
  const fill = new THREE.DirectionalLight(0xeef6ff, 0)
  fill.position.set(0.8, -1, 2.4)
  fill.target.position.copy(BELOW.centre)
  scene.add(fill, fill.target)

  const groups = new Map<string, THREE.Group>()
  const materials: THREE.Material[] = []
  const geometries: THREE.BufferGeometry[] = []
  const outline = new THREE.LineBasicMaterial({ color: 0x223038, transparent: true, opacity: 0.28 })
  // the pole has its own, so that it can fade out of the way in the view from below
  const poleOutline = outline.clone()
  const poleSurfaces: THREE.Material[] = [poleOutline]
  materials.push(outline, poleOutline)
  const hinge = parts.find((part): part is Hinge => 'hinge' in part)?.hinge
  if (!hinge) throw new Error('unit.json: no panel hinge')
  const pivot = new THREE.Vector3(0, hinge.z / 1000, -hinge.y / 1000)
  const swings: THREE.Group[] = []
  const holders = new Map<string, THREE.Group>()
  // each part has a group that flies in; the swinging ones hold their meshes on a second group turning about the pivot
  const groupFor = (name: string) => {
    let holder = holders.get(name)
    if (holder) return holder
    const group = new THREE.Group()
    groups.set(name, group)
    scene.add(group)
    holder = group
    if (SWINGING.includes(name)) {
      const swing = new THREE.Group()
      swing.position.copy(pivot)
      holder = new THREE.Group()
      holder.position.copy(pivot).negate()
      swing.add(holder)
      group.add(swing)
      swings.push(swing)
    }
    holders.set(name, holder)
    return holder
  }
  const wallAt = parts.find((part): part is Wall => 'wall' in part)?.wall
  if (!wallAt) throw new Error('unit.json: no wall')
  const bricks = wallTexture()
  bricks.anisotropy = logo.anisotropy
  const plaster = new THREE.MeshStandardMaterial({ map: bricks, transparent: true, opacity: 0, roughness: 0.95, metalness: 0 })
  const slab = new THREE.PlaneGeometry(WALL_SIZE.width, WALL_SIZE.height)
  const wall = new THREE.Mesh(slab, plaster)
  wall.position.set(0.02, 3.25, -wallAt.y / 1000 - 0.001)
  wall.receiveShadow = true
  wall.renderOrder = -1
  wall.visible = false
  scene.add(wall)
  geometries.push(slab)
  materials.push(plaster)

  for (const part of parts) {
    if ('hinge' in part || 'wall' in part) continue
    if ('logo' in part) {
      const { x, y, z } = part.logo
      const plane = new THREE.PlaneGeometry((x[1] - x[0]) / 1000, (z[1] - z[0]) / 1000)
      const print = new THREE.MeshStandardMaterial({ map: logo, transparent: true, alphaTest: 0.02, roughness: 0.7, metalness: 0 })
      const mark = new THREE.Mesh(plane, print)
      mark.position.set((x[0] + x[1]) / 2000, (z[0] + z[1]) / 2000, -y / 1000)
      mark.receiveShadow = true
      groupFor(part.group).add(mark)
      geometries.push(plane)
      materials.push(print)
      continue
    }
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
    // fine edges keep pale sheets apart from one another against the pale sky
    const edges = new THREE.EdgesGeometry(geometry, 35)
    if (part.group === 'pole') {
      surface.transparent = true
      poleSurfaces.push(surface)
    }
    groupFor(part.group).add(mesh, new THREE.LineSegments(edges, part.group === 'pole' ? poleOutline : outline))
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
  let below = false
  let mix = 0 // 0 looking from the front, 1 from below
  let onWall = false
  let walled = 0 // 0 on the pole, 1 on the wall
  let glide: { az: number; el: number } | null = null
  const centre = new THREE.Vector3()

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
    const halfHeight = THREE.MathUtils.lerp(HALF_HEIGHT, BELOW.halfHeight, mix)
    const halfWidth = THREE.MathUtils.lerp(HALF_WIDTH, BELOW.halfWidth, mix)
    const distance = Math.max(halfHeight / tan, halfWidth / (tan * camera.aspect)) / scale + 0.45
    centre.copy(CENTRE).lerp(BELOW.centre, mix)
    fill.intensity = 1.7 * mix
    const gone = Math.max(mix, walled)
    const pole = groups.get('pole')
    if (pole) pole.visible = gone < 0.97
    poleSurfaces.forEach((m, i) => (m.opacity = (i ? 1 : 0.28) * (1 - gone)))
    // pole clamps on the pole, spacer brackets on the wall
    for (const [names, shown] of [[['clamp', 'band2'], walled < 0.5], [['wallkit', 'wallkit2'], walled >= 0.5]] as const)
      for (const name of names) {
        const group = groups.get(name)
        if (group) group.visible &&= shown
      }
    wall.visible = walled > 0.01
    plaster.opacity = walled
    const a = az + Math.sin(sway) * 0.5
    camera.position
      .set(Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el))
      .multiplyScalar(distance - 0.1)
      .add(centre)
    camera.lookAt(centre)
    renderer.render(scene, camera)
  }

  // frames are only drawn while something is moving and the picture is on screen
  const swinging = () => turning && !drag && !below
  const moving = () => visible && (clock < SETTLED || glide !== null || mix !== Number(below) || walled !== Number(onWall) || swinging())
  function approach(k: number) {
    mix += (Number(below) - mix) * k
    if (Math.abs(Number(below) - mix) < 0.002) mix = Number(below)
    walled += (Number(onWall) - walled) * k
    if (Math.abs(Number(onWall) - walled) < 0.002) walled = Number(onWall)
    if (!glide) return
    az += (glide.az - az) * k
    el += (glide.el - el) * k
    if (Math.abs(glide.az - az) + Math.abs(glide.el - el) < 0.004) {
      az = glide.az
      el = glide.el
      glide = null
    }
  }
  function tick(now: number) {
    frame = 0
    const step = last ? Math.min(0.05, (now - last) / 1000) : 0
    last = now
    approach(1 - Math.exp(-step * 5))
    if (clock < SETTLED) clock += step
    else if (swinging()) sway += step * 0.28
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
    glide = null
    az += dAz
    if (onWall) az = Math.min(WALL_TURN, Math.max(-WALL_TURN, shortWay(az)))
    el = Math.min(1.1, Math.max(-1.2, el + dEl))
    wake()
  }
  // keep the angle on screen when something else takes over from the slow swing
  const holdStill = () => {
    az += Math.sin(sway) * 0.5
    sway = 0
    clock = SETTLED
  }
  const down = (e: PointerEvent) => {
    if (e.button !== 0) return
    // a press should not focus the picture: the focus ring is for people arriving by keyboard
    e.preventDefault()
    holdStill()
    glide = null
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
    setBelow(on) {
      holdStill()
      below = on
      scale = 1
      const goal = on ? BELOW : START
      // go the short way round, however many turns the visitor has made
      az = goal.az + Math.atan2(Math.sin(az - goal.az), Math.cos(az - goal.az))
      glide = { az: goal.az, el: goal.el }
      if (still) approach(1)
      render()
      wake()
    },
    setWall(on) {
      holdStill()
      onWall = on
      if (on && Math.abs(shortWay(az)) > WALL_TURN) {
        const goal = below ? BELOW : START
        az = goal.az + shortWay(az - goal.az)
        glide = { az: goal.az, el }
      }
      if (still) approach(1)
      render()
      wake()
    },
    setPanelAngle(degrees) {
      clock = SETTLED
      for (const swing of swings) swing.rotation.x = THREE.MathUtils.degToRad(degrees - hinge.drawn)
      render()
      wake()
    },
    reset() {
      az = START.az
      el = START.el
      scale = 1
      sway = 0
      below = false
      mix = 0
      glide = null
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
      logo.dispose()
      bricks.dispose()
      environment.dispose()
      room.dispose()
      pmrem.dispose()
      renderer.dispose()
      canvas.remove()
    },
  }
}

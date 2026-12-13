/**
 * An aerial picture of the slab's area, put together from Esri World Imagery tiles, the same source the map's satellite
 * layer falls back to. Used on the 3D slab where buildings and trees are shown: the 10 m ground picture is only a blur at that scale.
 */
import { mercatorCanvasSize } from './airScene'

export const AERIAL_CREDIT = 'Aerial picture: Esri, Vantor, Earthstar Geographics, and the GIS User Community'
const TILE = 'https://services.arcgisonline.com/arcgis/rest/services/World_Imagery/MapServer/tile'
const MAX_ZOOM = 18

/** A touch screen with a narrow side: treated as a phone, with less memory for pictures. */
export function isPhone(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches && Math.min(window.screen.width, window.screen.height) < 600
}

/** most ground points drawn on a phone (about half a million triangles) */
export const PHONE_GROUND_POINTS = 300_000
/** how many screen pixels are drawn for each one the page counts: a phone's very fine screen is not worth drawing in full */
export const screenSharpness = (most: number) => Math.min(window.devicePixelRatio || 1, isPhone() ? Math.min(most, 1.5) : most)

/** the widest the whole area's aerial picture is made: smaller on a phone */
export const wholeAreaSide = (maxTexture: number) => Math.min(isPhone() ? 2048 : 4096, maxTexture)

type Box = [number, number, number, number] // west, south, east, north

/** Tile numbers (with fraction) of a point at a zoom, Web Mercator. */
export function tileAt(lon: number, lat: number, z: number): { x: number; y: number } {
  const n = 2 ** z
  return { x: ((lon + 180) / 360) * n, y: ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n }
}

/** The finest zoom at which the box is no wider or taller than maxSide pixels. */
export function aerialZoom(bbox: Box, maxSide: number): number {
  for (let z = MAX_ZOOM; z > 0; z--) {
    const a = tileAt(bbox[0], bbox[3], z)
    const b = tileAt(bbox[2], bbox[1], z)
    if (Math.max(b.x - a.x, b.y - a.y) * 256 <= maxSide) return z
  }
  return 0
}

function loadImage(url: string, tries = 3): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    // asked again after a moment: hundreds are requested at once and some fail. One still missing leaves a dark square.
    img.onerror = () => (tries > 1 ? setTimeout(() => void loadImage(url, tries - 1).then(resolve), 400) : resolve(null))
    img.src = url
  })
}

/** One aerial tile (null if it could not be had). */
export const loadTile = (z: number, x: number, y: number) => loadImage(`${TILE}/${z}/${y}/${x}`)

/** A picture being put together: `canvas` can be shown as soon as `startAerial` returns (a coarse picture of the whole box), and gets sharper
 *  as tiles arrive; `done` settles when every tile has been tried. */
export interface AerialInProgress { canvas: HTMLCanvasElement; done: Promise<void> }

/** The most recent whole-area picture is kept, so opening the same area again does not build it twice (not on a phone: the memory is dear). */
let kept: { key: string; value: AerialInProgress } | null = null

/**
 * The picture over exactly this box (a canvas with the box's Web Mercator proportions), built in two steps so something good-looking is
 * there quickly: first a few big, coarse tiles over the whole box (a handful of requests), then the sharp tiles, each drawn as it arrives
 * (`onTiles` is told, at most every 250 ms, that the canvas has changed). Rejects if no tile at all arrives.
 */
export async function startAerial(bbox: Box, maxSide: number, onTiles?: () => void, keep = false): Promise<AerialInProgress> {
  const key = `${bbox.join(',')}|${maxSide}`
  if (keep && kept?.key === key) return kept.value
  const z = aerialZoom(bbox, maxSide)
  const a = tileAt(bbox[0], bbox[3], z)
  const b = tileAt(bbox[2], bbox[1], z)
  const { w, h } = mercatorCanvasSize(bbox, Math.round(Math.max(b.x - a.x, b.y - a.y) * 256))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('no canvas')
  ctx.fillStyle = '#1b2433'
  ctx.fillRect(0, 0, w, h)

  // pass over one zoom level: every tile of the box drawn into the canvas as it arrives
  let lastTold = 0
  let timer: ReturnType<typeof setTimeout> | null = null
  const told = () => {
    if (!onTiles) return
    const wait = 250 - (Date.now() - lastTold)
    if (wait <= 0) { lastTold = Date.now(); onTiles() } else if (!timer) timer = setTimeout(() => { timer = null; lastTold = Date.now(); onTiles() }, wait)
  }
  const pass = async (zoom: number): Promise<boolean> => {
    const pa = tileAt(bbox[0], bbox[3], zoom)
    const pb = tileAt(bbox[2], bbox[1], zoom)
    const sx = w / (pb.x - pa.x)
    const sy = h / (pb.y - pa.y)
    const jobs: Promise<boolean>[] = []
    for (let x = Math.floor(pa.x); x <= Math.floor(pb.x); x++) {
      for (let y = Math.floor(pa.y); y <= Math.floor(pb.y); y++) {
        jobs.push(loadTile(zoom, x, y).then((img) => {
          if (img) { ctx.drawImage(img, Math.floor((x - pa.x) * sx), Math.floor((y - pa.y) * sy), Math.ceil(sx) + 1, Math.ceil(sy) + 1); told() }
          return img != null
        }))
      }
    }
    return (await Promise.all(jobs)).some(Boolean)
  }

  // coarse first: three zoom levels up is 64 times fewer tiles (about ten for a district)
  const coarse = Math.max(1, z - 3)
  const gotCoarse = coarse < z ? await pass(coarse) : false
  const fine = pass(z)
  if (!gotCoarse && !(await fine)) throw new Error('the aerial picture could not be loaded')
  const value: AerialInProgress = { canvas, done: fine.then(() => { if (timer) { clearTimeout(timer); timer = null } onTiles?.() }) }
  if (keep) kept = { key, value }
  return value
}

/** The whole picture, once every tile has arrived. */
export async function loadAerial(bbox: Box, maxSide: number): Promise<HTMLCanvasElement> {
  const { canvas, done } = await startAerial(bbox, maxSide)
  await done
  return canvas
}

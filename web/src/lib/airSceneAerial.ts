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

/** The picture over exactly this box (a canvas with the box's Web Mercator proportions). Rejects if no tile arrives. */
export async function loadAerial(bbox: Box, maxSide: number): Promise<HTMLCanvasElement> {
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
  const sx = w / (b.x - a.x)
  const sy = h / (b.y - a.y)
  const jobs: Promise<boolean>[] = []
  for (let x = Math.floor(a.x); x <= Math.floor(b.x); x++) {
    for (let y = Math.floor(a.y); y <= Math.floor(b.y); y++) {
      jobs.push(loadTile(z, x, y).then((img) => {
        if (img) ctx.drawImage(img, Math.floor((x - a.x) * sx), Math.floor((y - a.y) * sy), Math.ceil(sx) + 1, Math.ceil(sy) + 1)
        return img != null
      }))
    }
  }
  if (!(await Promise.all(jobs)).some(Boolean)) throw new Error('the aerial picture could not be loaded')
  return canvas
}

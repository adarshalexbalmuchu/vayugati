import { basemapProvider, maptilerKey } from './basemaps'
import { globalTileUrl, terrainTileUrl } from './terrainTiles'

/**
 * The height of the ground at a point, read from the same elevation tiles the 3D terrain is drawn from: our own FABDEM tiles over
 * Jharkhand and its surroundings (trees and buildings taken out, data of 2011–2015), AWS Terrain Tiles elsewhere (lib/terrainTiles.ts).
 * With VITE_BASEMAP_PROVIDER=maptiler, MapTiler Terrain RGB v2 (512 px, height = -10000 + (R*65536 + G*256 + B) * 0.1 m).
 */

const Z = 12 // about 35 m per pixel at Jharkhand's latitude with 256 px tiles
const tiles = new Map<string, Promise<ImageData | null>>()

/** MapTiler Terrain RGB when that provider is chosen and a key is accepted; otherwise the free tiles (Terrarium, 256 px, no quota),
 *  with the global tile to fall back on if ours cannot be loaded. */
function source(): { size: number; url: (x: number, y: number) => string; fallback?: (x: number, y: number) => string; decode: (r: number, g: number, b: number) => number } {
  const key = basemapProvider() === 'maptiler' ? maptilerKey() : null
  if (key) return { size: 512, url: (x, y) => `https://api.maptiler.com/tiles/terrain-rgb-v2/${Z}/${x}/${y}?key=${key}`, decode: (r, g, b) => -10000 + (r * 65536 + g * 256 + b) * 0.1 }
  return { size: 256, url: (x, y) => terrainTileUrl(Z, x, y), fallback: (x, y) => globalTileUrl(Z, x, y), decode: (r, g, b) => r * 256 + g + b / 256 - 32768 }
}

function loadTile(x: number, y: number): Promise<ImageData | null> {
  const { size: SIZE, url, fallback } = source()
  const id = `${SIZE}/${x}/${y}`
  let p = tiles.get(id)
  if (!p) {
    p = new Promise<ImageData | null>((resolve) => {
      const img = new Image()
      img.crossOrigin = 'anonymous'
      img.onload = () => {
        try {
          const c = document.createElement('canvas')
          c.width = SIZE
          c.height = SIZE
          const ctx = c.getContext('2d', { willReadFrequently: true })
          if (!ctx) return resolve(null)
          ctx.drawImage(img, 0, 0, SIZE, SIZE)
          resolve(ctx.getImageData(0, 0, SIZE, SIZE))
        } catch {
          resolve(null)
        }
      }
      const second = fallback && fallback(x, y) !== url(x, y) ? fallback(x, y) : null
      let retried = false
      img.onerror = () => {
        if (!second || retried) return resolve(null)
        retried = true
        img.src = second
      }
      img.src = url(x, y)
    })
    tiles.set(id, p)
    p.then((d) => { if (!d) tiles.delete(id) })
  }
  return p
}

/** Metres above sea level, rounded; null on error. */
export async function elevationAt(lng: number, lat: number): Promise<number | null> {
  const { size: SIZE, decode } = source()
  const n = 2 ** Z
  const fx = ((lng + 180) / 360) * n
  const rad = (lat * Math.PI) / 180
  const fy = ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n
  const tx = Math.floor(fx)
  const ty = Math.floor(fy)
  const data = await loadTile(tx, ty)
  if (!data) return null
  const px = Math.min(SIZE - 1, Math.floor((fx - tx) * SIZE))
  const py = Math.min(SIZE - 1, Math.floor((fy - ty) * SIZE))
  const i = (py * SIZE + px) * 4
  const h = decode(data.data[i], data.data[i + 1], data.data[i + 2])
  return Number.isFinite(h) ? Math.round(h) : null
}

/**
 * The ground picture for "Air today": real Landsat pictures (public domain), joined into one picture that covers the chosen area.
 * Every picture is a Web Mercator crop with known edges, so it is drawn on a canvas at the place its edges say.
 * The state-wide pictures (about 90 m a pixel) go underneath; where a finer close-up exists (the coalfield areas, about 30 m a pixel) it goes on top.
 */
import { bboxOverlaps, mercatorCanvasSize, tilePlacement } from './airScene'

type BBox = [number, number, number, number]

export interface LandsatIndex {
  base: { name: string; bbox: BBox }[]
  areas: Record<string, { label: string; bbox: BBox }>
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error(`could not load ${url}`))
    img.src = url
  })
}

const covers = (outer: BBox, inner: BBox): boolean => outer[0] <= inner[0] && outer[1] <= inner[1] && outer[2] >= inner[2] && outer[3] >= inner[3]

/** Which pictures cover bbox, bottom first. If one close-up covers the whole area, that alone. */
export function sourcesFor(bbox: BBox, idx: LandsatIndex, pack: string, year: string): { url: string; bbox: BBox }[] {
  const whole = Object.entries(idx.areas).find(([, a]) => covers(a.bbox, bbox))
  if (whole) return [{ url: `${pack}landsat/${whole[0]}_${year}.jpg`, bbox: whole[1].bbox }]
  return [
    ...idx.base.filter((t) => bboxOverlaps(t.bbox, bbox)).map((t) => ({ url: `${pack}landsat/${t.name}_${year}.jpg`, bbox: t.bbox })),
    ...Object.entries(idx.areas)
      .filter(([, a]) => bboxOverlaps(a.bbox, bbox))
      .map(([k, a]) => ({ url: `${pack}landsat/${k}_${year}.jpg`, bbox: a.bbox })),
  ]
}

/** The pieces of a district's Sentinel-2 picture (10 m, 2025 dry season), from sentinel2/index.json. */
export interface SharpPiece {
  url: string
  bbox: BBox
}

export function imageryFor(bbox: BBox, idx: LandsatIndex, pack: string, sharp: SharpPiece[] | null = null) {
  return {
    bbox,
    sharp: sharp != null && sharp.length > 0,
    load: async (year: string, maxSide: number): Promise<TexImageSource> => {
      // 'sharp' is the Sentinel-2 picture; every year (and any area without a sharp picture) is Landsat
      const srcs = year === 'sharp' && sharp && sharp.length > 0 ? sharp : sourcesFor(bbox, idx, pack, year === 'sharp' ? '2025' : year)
      const imgs = await Promise.all(srcs.map((s) => loadImage(s.url)))
      const { w, h } = mercatorCanvasSize(bbox, maxSide)
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('no canvas')
      ctx.fillStyle = '#1b2433'
      ctx.fillRect(0, 0, w, h)
      // a little more contrast and colour, so the pictures read at a distance (a display choice, the same for every year; it removes nothing)
      if ('filter' in ctx) ctx.filter = 'contrast(1.14) saturate(1.2) brightness(1.06)'
      imgs.forEach((img, i) => {
        const p = tilePlacement(bbox, srcs[i].bbox, w, h)
        // a pixel of overlap, so that neighbouring pictures leave no hairline between them
        ctx.drawImage(img, Math.floor(p.x), Math.floor(p.y), Math.ceil(p.w) + 1, Math.ceil(p.h) + 1)
      })
      return canvas
    },
  }
}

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
    img.crossOrigin = 'anonymous' // the pictures may come from the storage bucket; a canvas with a picture from elsewhere cannot go into WebGL without it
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

/** Satellite NO2 (Sentinel-5P TROPOMI, yearly mean, about 5 km): the pieces from no2.json, one picture per piece per year in city-packs/jharkhand/no2/. */
export interface No2Index {
  years: { key: string; note?: string }[]
  pieces: { name: string; bbox: BBox }[]
  source: string
}

/** The NO2 pictures of one year that touch bbox. */
export function no2Sources(bbox: BBox, idx: No2Index, pack: string, year: string): { url: string; bbox: BBox }[] {
  return idx.pieces.filter((p) => bboxOverlaps(p.bbox, bbox)).map((p) => ({ url: `${pack}no2/${p.name}_${year}.png`, bbox: p.bbox }))
}

/** How much of the NO2 picture is added to the ground picture (the picture is added with "screen", so black, the lowest values, adds nothing). */
export const NO2_STRENGTH = 0.9

export function imageryFor(bbox: BBox, idx: LandsatIndex, pack: string, no2: No2Index | null = null) {
  const loadNo2 = async (year: string | null) => {
    const srcs = no2 && year ? no2Sources(bbox, no2, pack, year) : []
    return { srcs, imgs: await Promise.all(srcs.map((s) => loadImage(s.url))) }
  }
  // the NO2 picture goes on last, not sharpened or smoothed: its squares are the satellite's own pixels (about 5 km)
  const addNo2 = (ctx: CanvasRenderingContext2D, w: number, h: number, over: Awaited<ReturnType<typeof loadNo2>>) => {
    if (over.imgs.length === 0) return
    if ('filter' in ctx) ctx.filter = 'none'
    ctx.imageSmoothingEnabled = false
    ctx.globalCompositeOperation = 'screen'
    ctx.globalAlpha = NO2_STRENGTH
    over.imgs.forEach((img, i) => {
      const p = tilePlacement(bbox, over.srcs[i].bbox, w, h)
      ctx.drawImage(img, Math.floor(p.x), Math.floor(p.y), Math.ceil(p.w) + 1, Math.ceil(p.h) + 1)
    })
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
  }
  const blank = (w: number, h: number) => {
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('no canvas')
    return { canvas, ctx }
  }
  return {
    bbox,
    no2: no2 != null,
    /** The Landsat picture of a year. */
    load: async (year: string, maxSide: number, no2Year: string | null = null): Promise<TexImageSource> => {
      const srcs = sourcesFor(bbox, idx, pack, year)
      const [imgs, over] = await Promise.all([Promise.all(srcs.map((s) => loadImage(s.url))), loadNo2(no2Year)])
      const { w, h } = mercatorCanvasSize(bbox, maxSide)
      const { canvas, ctx } = blank(w, h)
      ctx.fillStyle = '#1b2433'
      ctx.fillRect(0, 0, w, h)
      // a little more contrast and colour, so the pictures read at a distance (a display choice, the same for every year; it removes nothing)
      if ('filter' in ctx) ctx.filter = 'contrast(1.14) saturate(1.2) brightness(1.06)'
      imgs.forEach((img, i) => {
        const p = tilePlacement(bbox, srcs[i].bbox, w, h)
        // a pixel of overlap, so that neighbouring pictures leave no hairline between them
        ctx.drawImage(img, Math.floor(p.x), Math.floor(p.y), Math.ceil(p.w) + 1, Math.ceil(p.h) + 1)
      })
      addNo2(ctx, w, h, over)
      return canvas
    },
    /** A year's NO2 laid on a picture of exactly this box (the Esri one), darkened so that the colours can be read. */
    overNo2: async (base: HTMLCanvasElement, year: string): Promise<TexImageSource> => {
      const over = await loadNo2(year)
      const { canvas, ctx } = blank(base.width, base.height)
      if ('filter' in ctx) ctx.filter = 'brightness(0.65) saturate(0.7)'
      ctx.drawImage(base, 0, 0)
      addNo2(ctx, base.width, base.height, over)
      return canvas
    },
  }
}

import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { followDownstream, lngLatOf, type HydroGrid } from './hydro'

const base = 'public/city-packs/jharkhand/water'
const un = (f: string) => { const b = readFileSync(`${base}/${f}`); return new Uint8Array(b[0] === 0x1f && b[1] === 0x8b ? gunzipSync(b) : b) }
/**
 * A second check of the India-WRIS sub-basin outlines against the flow grid's own divides (15 Dec 2026). Water from a cell should stay in its
 * sub-basin, or pass from the Gandak and others area into the lower Ganga (the main stem they join). Of 25,446 cells sampled across the state,
 * 632 made that step and 32 (0.13 %) crossed between other outlines, all within a cell or two of an outline edge. Skipped without the grid files.
 */
describe.skipIf(!existsSync(`${base}/hydro.json`))('India-WRIS sub-basin outlines against the flow divides', () => {
it('keep the water of a cell in its sub-basin, apart from the tributaries joining the Ganga', () => {
  const g: HydroGrid = { meta: JSON.parse(readFileSync(`${base}/hydro.json`, 'utf8')), dir: un('flowdir.bin'), acc: un('flowacc.bin') }
  const fc = JSON.parse(readFileSync('public/city-packs/jharkhand/basins.geojson', 'utf8'))
  type P = { name: string; rings: number[][][]; bb: number[] }
  const polys: P[] = []
  for (const f of fc.features) {
    const geoms = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
    for (const rings of geoms) {
      let b = [999, 999, -999, -999]
      for (const [x, y] of rings[0]) b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)]
      polys.push({ name: f.properties.sub_basin, rings, bb: b })
    }
  }
  const inRing = (ring: number[][], x: number, y: number) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c } return c }
  const at = (x: number, y: number): string | null => {
    for (const p of polys) {
      if (x < p.bb[0] || x > p.bb[2] || y < p.bb[1] || y > p.bb[3]) continue
      if (inRing(p.rings[0], x, y) && !p.rings.slice(1).some((h) => inRing(h, x, y))) return p.name
    }
    return null
  }
  const cross = new Map<string, number>()
  let starts = 0, crossed = 0
  const STEP = 30
  for (let r = 0; r < g.meta.nrow; r += STEP) for (let c = 0; c < g.meta.ncol; c += STEP) {
    const [x, y] = lngLatOf(g, r, c)
    const a = at(x, y)
    if (!a) continue
    starts++
    const d = followDownstream(g, r, c, 4000)
    let cur = a, did = false
    for (let i = 10; i < d.cells.length; i += 10) {
      const [px, py] = lngLatOf(g, d.cells[i].r, d.cells[i].c)
      const b = at(px, py)
      if (b && b !== cur) { const k = `${cur} -> ${b}`; cross.set(k, (cross.get(k) ?? 0) + 1); cur = b; did = true }
    }
    if (did) crossed++
  }
  const sideways = [...cross].filter(([k]) => k !== 'Gandak and others -> Bhagirathi and others (Ganga Lower)').reduce((a, [, v]) => a + v, 0)
  expect(starts).toBeGreaterThan(8000)
  expect(sideways / starts).toBeLessThan(0.005)
  expect((cross.get('Gandak and others -> Bhagirathi and others (Ganga Lower)') ?? 0) / starts).toBeGreaterThan(0.01)
}, 600000)
})

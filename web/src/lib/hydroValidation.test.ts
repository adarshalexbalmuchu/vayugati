import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { accKm2, cellOf, followDownstream, snapToStream, upstreamOf, type HydroGrid } from './hydro'

/**
 * The real flow grid against catchment areas published for large dams (checked 14 Dec 2026). The published figures are from secondary sources
 * (Key Biodiversity Areas factsheet 18117 for Tilaiya and Konar, from a 1993 reference; Wikipedia for Maithon, Panchet and Tenughat), so the bands
 * are wide: they catch a broken grid or a broken upstream search, not a few per cent. Skipped when the grid files are not in the checkout.
 */
const base = 'public/city-packs/jharkhand/water'
const have = existsSync(`${base}/hydro.json`)
const un = (f: string) => { const b = readFileSync(`${base}/${f}`); return new Uint8Array(b[0] === 0x1f && b[1] === 0x8b ? gunzipSync(b) : b) }

describe.skipIf(!have)('flow grid against published dam catchments', () => {
  const g: HydroGrid = have ? { meta: JSON.parse(readFileSync(`${base}/hydro.json`, 'utf8')), dir: un('flowdir.bin'), acc: un('flowacc.bin') } : (null as never)
  const area = (lng: number, lat: number) => {
    const c = cellOf(g, lng, lat)!
    const s = snapToStream(g, c.r, c.c, 25)
    return upstreamOf(g, s.r, s.c)
  }
  // [name, lng, lat, lowest, highest] km2; model results on 14 Dec 2026 in the comment
  const cases: [string, number, number, number, number][] = [
    ['Tilaiya (about 984)', 85.52139, 24.32444, 850, 1100], // 936
    ['Konar (about 992)', 85.76139, 23.92917, 900, 1100], // 997
    ['Maithon (about 6,000 to 6,300)', 86.81194, 23.78528, 5800, 6600], // 6,272
    ['Tenughat (about 4,480)', 85.83611, 23.72528, 4100, 4800], // 4,475
  ]
  for (const [name, x, y, lo, hi] of cases) {
    it(name, () => {
      const u = area(x, y)
      expect(u.touchesEdge).toBe(false)
      expect(u.areaKm2).toBeGreaterThan(lo)
      expect(u.areaKm2).toBeLessThan(hi)
    })
  }
  it('the Damodar below Tenughat reaches about 10,961 km2 (Panchet) and then stops in the reservoir', () => {
    const c = cellOf(g, 85.83611, 23.72528)!
    const s = snapToStream(g, c.r, c.c, 25)
    const d = followDownstream(g, s.r, s.c)
    const last = d.cells[d.cells.length - 1]
    expect(d.end).toBe('sink') // the model does not route water through a dam
    expect(accKm2(g, last.r, last.c)).toBeGreaterThan(10000)
    expect(accKm2(g, last.r, last.c)).toBeLessThan(11500)
  })
})

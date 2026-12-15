import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { damCatchment } from './regionWater'
import { nearestRiver, type Seg } from '../components/map/waterTool'
import { accKm2, cellOf, followDownstream, rasterRegion, regionFlow, snapToStream, upstreamOf, type HydroGrid } from './hydro'

/**
 * The real flow grid against catchment areas published for large dams (checked 14 Dec 2026). The published figures are from secondary sources
 * (Key Biodiversity Areas factsheet 18117 for Tilaiya and Konar, from a 1993 reference; Wikipedia for Maithon, Panchet and Tenughat), so the bands
 * are wide: they catch a broken grid or a broken upstream search, not a few per cent. Skipped when the grid files are not in the checkout.
 */
const base = 'public/city-packs/jharkhand/water'
const have = existsSync(`${base}/hydro.json`)
const un = (f: string) => { const b = readFileSync(`${base}/${f}`); return new Uint8Array(b[0] === 0x1f && b[1] === 0x8b ? gunzipSync(b) : b) }

/**
 * The Sone, 15 Dec 2026. Its whole basin is published as 70,228 km2 (Bihar Water Resources Department's Basin at a Glance, from the Second Bihar State
 * Irrigation Commission report, 1994; the figure is a secondary source). The grid's catchment of the Sone at Koelwar is about 47,700 km2 (spans 80.7 to
 * 84.8 E and 22.7 to 25.6 N, so the grid edge does not cut it): about a third short, cause not found. This test keeps that shortfall in view: the card
 * treats water that comes in by the Sone as a minimum ("at least"), and must go on doing so until the grid agrees with the published figure.
 */
describe.skipIf(!have)('the Sone against its published basin', () => {
  const g: HydroGrid = have ? { meta: JSON.parse(readFileSync(`${base}/hydro.json`, 'utf8')), dir: un('flowdir.bin'), acc: un('flowacc.bin') } : (null as never)
  it('is clearly under the published 70,228 km2, so the card calls it a minimum', () => {
    const c = cellOf(g, 84.18, 24.91)! // the Sone at Dehri
    const s = snapToStream(g, c.r, c.c, 40)
    const u = upstreamOf(g, s.r, s.c)
    expect(u.areaKm2).toBeGreaterThan(40000)
    expect(u.areaKm2).toBeLessThan(70228 * 0.8) // if this fails the grid has changed: re-check the Sone, then drop the "at least" for it
  })
})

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

  it('places dams on their own river, or leaves them out', () => {
    const dams = JSON.parse(readFileSync('public/city-packs/jharkhand/dams.geojson', 'utf8')) as { features: { geometry: { coordinates: number[] }; properties: { name: string; river?: string } }[] }
    const rivers = JSON.parse(readFileSync('public/city-packs/jharkhand/majorrivers.geojson', 'utf8')) as { features: { properties: { name?: string }; geometry: { type: string; coordinates: number[][] | number[][][] } }[] }
    const segs: Seg[] = []
    for (const f of rivers.features) {
      const parts = (f.geometry.type === 'MultiLineString' ? f.geometry.coordinates : [f.geometry.coordinates]) as number[][][]
      for (const part of parts) for (let i = 0; i + 1 < part.length; i++) segs.push({ x0: part[i][0], y0: part[i][1], x1: part[i + 1][0], y1: part[i + 1][1], name: String(f.properties?.name ?? '') })
    }
    const riverAt = (x: number, y: number) => nearestRiver(segs, x, y, 1000)
    const got: Record<string, number | null> = {}
    for (const f of dams.features) {
      const r = damCatchment(g, { lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], river: f.properties.river ?? null }, riverAt)
      got[f.properties.name] = r ? Math.round(r.areaKm2) : null
    }
    writeFileSync('/private/tmp/claude-501/s/084655228251/scratchpad/damcatch.json', JSON.stringify(got, null, 1))
    expect(got.Konar ?? 0).toBeGreaterThan(900)
    expect(got.Maithon ?? 0).toBeGreaterThan(5800)
    expect(got['Panchet Hill'] ?? null).toBeNull() // the model's grid is not reliable at that reservoir
  })

  // The grid reaches west to 80.6 E and south to 21.4 N (extended 15 Dec 2026), so the Sone and Odisha catchments that feed the state are whole.
  describe('the land that sends water into a district', () => {
    const districts = JSON.parse(readFileSync('public/city-packs/jharkhand/districts.geojson', 'utf8')) as { features: { properties: { name: string }; geometry: { type: string; coordinates: number[][][] | number[][][][] } }[] }
    const flowOf = (name: string) => {
      const f = districts.features.find((x) => x.properties.name === name)!
      const rings = (f.geometry.type === 'Polygon' ? f.geometry.coordinates : (f.geometry.coordinates as number[][][][]).flat()) as [number, number][][]
      return regionFlow(g, rasterRegion(g, rings)!)
    }
    it('is complete for the districts on the Sone and for Pashchimi Singhbhum', () => {
      for (const name of ['Garhwa', 'Palamu', 'Pashchimi Singhbhum']) {
        const r = flowOf(name)
        expect(r.touchesEdge, name).toBe(false)
        expect(r.truncated, name).toBe(false)
      }
      expect(flowOf('Garhwa').inflowAreaKm2).toBeGreaterThan(30000) // the Sone and Kanhar from Madhya Pradesh and Chhattisgarh
    })
    it('still runs off the grid for Sahibganj, whose Ganga comes from the Himalaya', () => {
      expect(flowOf('Sahibganj').touchesEdge).toBe(true)
    })
  })
})

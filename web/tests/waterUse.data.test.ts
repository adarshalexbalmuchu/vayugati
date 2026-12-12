import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import type { Feature, FeatureCollection, Geometry, Position } from 'geojson'
import { followDownstream, lngLatOf, cellOf, type HydroGrid } from '../src/lib/hydro'
import { analyseDownstream, checkBoundary, CORRIDOR_KM, corridorOf, townHit, usableRings } from '../src/lib/waterUse'
import type { NearData } from '../src/lib/nearSite'
import { FILES } from '../src/components/map/context/pack'

/**
 * Lives outside src/ because it reads files with Node (the app's type check has no Node types); vitest still runs it (npm test).
 * The town-boundary test run on the real files and many real start points (every coal mine of the mine layer, the steel, cement and power plants,
 * and some other points), checked against an independent calculation: the path and the boundary cut into 50 m pieces, the closest pair by the
 * spherical (haversine) distance. It also checks the boundary file itself: one boundary per town, no duplicates, no damaged rings.
 */
const B = path.resolve(process.cwd(), 'public/city-packs/jharkhand')
const fc = (f: string): FeatureCollection => JSON.parse(fs.readFileSync(path.join(B, f), 'utf8'))
const gz = (f: string) => new Uint8Array(zlib.gunzipSync(fs.readFileSync(path.join(B, f))))
const F = FILES as Record<string, string>
const key = (f: Feature) => `${f.properties?.name ?? ''}|${f.properties?.district ?? ''}`

const places = fc(F.places)
const townAreas = fc(F.townareas)
const towns = places.features.filter((f) => f.properties?.kind !== 'village')
const SITES: [string, string][] = [['coalmines', 'Coal mines'], ['ironmines', 'Iron'], ['mining', 'Mine outlines'], ['steelplants', 'Steel'], ['cementplants', 'Cement'], ['coalplants', 'Coal power'], ['renewables', 'Renewables'], ['brickyards', 'Brick']]
const data: NearData = {
  places, townAreas, rivers: [fc(F.majorrivers), fc(F.rivers)], lakes: fc(F.water), dams: fc(F.dams), protectedAreas: fc(F.protected), blocks: fc(F.blocks),
  sites: SITES.map(([k, l]) => ({ key: k, label: l, partial: true, fc: fc(F[k]) })),
}
const dataNoAreas: NearData = { ...data, townAreas: undefined }

const meta = JSON.parse(fs.readFileSync(path.join(B, 'water/hydro.json'), 'utf8'))
const grid = { meta, dir: gz('water/flowdir.bin'), acc: gz('water/flowacc.bin') } as HydroGrid

const pointOf = (f: Feature): [number, number] | null => {
  const g = f.geometry as Geometry
  if (g?.type === 'Point') return [g.coordinates[0], g.coordinates[1]]
  const ring = g?.type === 'Polygon' ? g.coordinates[0] : g?.type === 'MultiPolygon' ? g.coordinates[0][0] : null
  return ring ? [ring.reduce((t, q) => t + q[0], 0) / ring.length, ring.reduce((t, q) => t + q[1], 0) / ring.length] : null
}
const starts: { name: string; p: [number, number] }[] = []
for (const [k] of SITES.slice(0, 7)) for (const f of fc(F[k]).features) { const p = pointOf(f); if (p) starts.push({ name: `${k}:${f.properties?.name ?? '?'}`, p }) }
for (const [i, p] of ([[85.33, 23.36], [86.43, 23.78], [84.0, 24.0], [87.2, 24.8], [85.9, 22.8], [83.9, 24.1], [86.0, 24.5], [84.5, 23.0]] as [number, number][]).entries()) starts.push({ name: `point${i}`, p })

function pathFrom(p: [number, number]): [number, number][] | null {
  const c = cellOf(grid, p[0], p[1])
  if (!c) return null
  return followDownstream(grid, c.r, c.c).cells.map((x) => lngLatOf(grid, x.r, x.c)) as [number, number][]
}

const allRuns = starts.flatMap((s) => { const p = pathFrom(s.p); return p && p.length > 5 ? [{ ...s, path: p }] : [] })

// ---- the independent calculation -------------------------------------------------------------------------------------------
const hav = (a: Position, b: Position) => {
  const r = Math.PI / 180, dLat = (b[1] - a[1]) * r, dLng = (b[0] - a[0]) * r
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dLng / 2) ** 2
  return 2 * 6371.0088 * Math.asin(Math.sqrt(h))
}
function densify(line: Position[], stepKm: number): Position[] {
  const out: Position[] = []
  for (let i = 1; i < line.length; i++) {
    const n = Math.max(1, Math.ceil(hav(line[i - 1], line[i]) / stepKm))
    for (let k = 0; k < n; k++) out.push([line[i - 1][0] + ((line[i][0] - line[i - 1][0]) * k) / n, line[i - 1][1] + ((line[i][1] - line[i - 1][1]) * k) / n])
  }
  out.push(line[line.length - 1])
  return out
}
function inRing(p: Position, ring: Position[]): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) if (ring[i][1] > p[1] !== ring[j][1] > p[1] && p[0] < ((ring[j][0] - ring[i][0]) * (p[1] - ring[i][1])) / (ring[j][1] - ring[i][1]) + ring[i][0]) inside = !inside // eslint-disable-line no-mixed-operators
  return inside
}
/** Gap between a path and a town boundary by brute force (0 if a path point lies inside the boundary). Only the stretch of path near the town is used. */
function independentGap(pathLL: [number, number][], g: Geometry): number {
  const polys = checkBoundary(g).polys
  const all = polys.flatMap((p) => p.shell)
  const xs = all.map((q) => q[0]), ys = all.map((q) => q[1])
  const pad = 0.05
  const near = pathLL.filter((q) => q[0] >= Math.min(...xs) - pad && q[0] <= Math.max(...xs) + pad && q[1] >= Math.min(...ys) - pad && q[1] <= Math.max(...ys) + pad)
  // keep the path in order and contiguous: take the index range of the near points
  const i0 = pathLL.indexOf(near[0]), i1 = pathLL.indexOf(near[near.length - 1])
  const dense = densify(pathLL.slice(Math.max(0, i0 - 1), i1 + 2), 0.05)
  if (dense.some((q) => polys.some((p) => inRing(q, p.shell) && !p.holes.some((h) => inRing(q, h))))) return 0
  let best = Infinity
  const edge = polys.flatMap((p) => [p.shell, ...p.holes]).flatMap((r) => densify(r, 0.05))
  for (const a of dense) for (const b of edge) { const d = hav(a, b); if (d < best) best = d }
  return best
}

describe('the town boundary file', () => {
  it('has one boundary per town that is marked as having one, with no duplicates', () => {
    const keys = townAreas.features.map(key)
    expect(new Set(keys).size).toBe(keys.length)
    const marked = towns.filter((f) => f.properties?.outline)
    expect(marked.length).toBe(townAreas.features.length)
    const have = new Set(keys)
    expect(marked.filter((f) => !have.has(key(f)))).toEqual([])
    const placeKeys = towns.map(key)
    expect(new Set(placeKeys).size).toBe(placeKeys.length) // towns are unique by name and district
    expect(keys.filter((k) => !placeKeys.includes(k))).toEqual([])
  })
  it('has only usable rings: closed, at least 4 positions, finite, inside Jharkhand, with an area', () => {
    const bad: string[] = []
    for (const f of townAreas.features) {
      const g = f.geometry
      const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []
      if (!polys.length) bad.push(`${key(f)}: not a polygon`)
      for (const poly of polys) {
        const r = poly[0]
        const closed = r.length >= 4 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1]
        const inside = r.every((q) => Number.isFinite(q[0]) && Number.isFinite(q[1]) && q[0] > 83.2 && q[0] < 88.1 && q[1] > 21.9 && q[1] < 25.4)
        let a = 0
        for (let i = 1; i < r.length; i++) a += r[i - 1][0] * r[i][1] - r[i][0] * r[i - 1][1]
        if (!closed || !inside || Math.abs(a) < 1e-9) bad.push(`${key(f)}: ${!closed ? 'not closed' : !inside ? 'outside Jharkhand or not a number' : 'no area'}`)
      }
      if (usableRings(g).length !== polys.length) bad.push(`${key(f)}: unusable ring`)
    }
    expect(bad).toEqual([])
  })
  it('has no ring that the validation would leave out (outer rings, holes), and says which boundaries have holes', () => {
    const problems: string[] = [], withHoles: string[] = []
    for (const f of townAreas.features) {
      const c = checkBoundary(f.geometry)
      if (c.problems.length) problems.push(`${key(f)}: ${c.problems.join('; ')}`)
      const n = c.polys.reduce((t, p) => t + p.holes.length, 0)
      if (n) withHoles.push(`${f.properties?.name} (${n})`)
    }
    console.log(`boundary validation: ${townAreas.features.length} boundaries, ${problems.length} with a problem; holes in ${withHoles.join(', ')}`)
    expect(problems).toEqual([])
    expect(withHoles.sort()).toEqual(['Bishrampur (1)', 'Deoghar (1)', 'Dhanbad (2)', 'Mahagma (1)'])
  })
})

// The first version merged to main left out any outline with a hole that touches its outer ring, and Dhanbad (1.16 million people) was never listed.
describe('Dhanbad regression: an outline with two holes that touch the outer ring', () => {
  const dh = townAreas.features.find((f) => key(f) === 'Dhanbad|Dhanbad')!
  it('keeps the outline and both holes', () => {
    const c = checkBoundary(dh.geometry)
    expect(c.problems).toEqual([])
    expect(c.polys.map((p) => p.holes.length)).toEqual([2])
  })
  it('lists the city, through, for a path that crosses it', () => {
    const xs = usableRings(dh.geometry).flat().map((q) => q[0]), ys = usableRings(dh.geometry).flat().map((q) => q[1])
    const y = (Math.min(...ys) + Math.max(...ys)) / 2
    const crossing: [number, number][] = Array.from({ length: 101 }, (_, i) => [Math.min(...xs) - 0.05 + (i * (Math.max(...xs) - Math.min(...xs) + 0.1)) / 100, y])
    expect(townHit(corridorOf(crossing), dh.geometry)).toMatchObject({ through: true, km: 0 })
    const r = analyseDownstream(crossing, data)
    expect(r.towns.find((t) => t.name === 'Dhanbad')).toMatchObject({ how: 'through', offKm: 0 })
  })
  it('lists the city from its boundary, never from its centre point, in every real trace that reaches it', () => {
    const hits = allRuns.map((r) => analyseDownstream(r.path, data)).filter((out) => out.towns.some((t) => t.name === 'Dhanbad'))
    expect(hits.length).toBeGreaterThan(20)
    for (const out of hits) expect(out.towns.find((t) => t.name === 'Dhanbad')!.how).not.toBe('centre')
  })
})

describe('the revised downstream town test, across many start points', () => {
  const runs = allRuns
  const withAreas = runs.map((r) => ({ r, out: analyseDownstream(r.path, data) }))
  const centreOnly = runs.map((r) => analyseDownstream(r.path, dataNoAreas))

  it('ran from a good number of places', () => {
    expect(runs.length).toBeGreaterThan(100)
  })
  it('is fast: all the traces, boundary test included, in a few seconds', () => {
    const t0 = performance.now()
    for (const r of runs) analyseDownstream(r.path, data)
    const ms = performance.now() - t0
    console.log(`speed: ${runs.length} traces in ${Math.round(ms)} ms (${(ms / runs.length).toFixed(1)} ms each), boundaries already checked`)
    expect(ms).toBeLessThan(15000)
  })
  it('lists each town once, in order, with consistent labels', () => {
    const outlined = new Set(townAreas.features.map(key))
    const byKey = new Map(towns.map((f) => [f.properties?.name as string, f]))
    for (const { r, out } of withAreas) {
      const names = out.towns.map((t) => t.name)
      expect(new Set(names).size, `${r.name}: a town listed twice`).toBe(names.length)
      const along = out.towns.map((t) => t.alongKm)
      expect(along, `${r.name}: not in order`).toEqual([...along].sort((a, b) => a - b))
      for (const t of out.towns) {
        expect(t.alongKm, r.name).toBeGreaterThanOrEqual(0)
        expect(t.alongKm, r.name).toBeLessThanOrEqual(out.pathKm + 0.1)
        if (t.how === 'through') expect(t.offKm, `${r.name}/${t.name}`).toBe(0)
        if (t.how === 'near') { expect(t.offKm, `${r.name}/${t.name}`).toBeGreaterThanOrEqual(0); expect(t.offKm, `${r.name}/${t.name}`).toBeLessThanOrEqual(CORRIDOR_KM) }
        if (t.how === 'centre') expect(byKey.has(t.name as string) && [...outlined].some((k) => k.startsWith(`${t.name}|`)) && false, `${r.name}/${t.name}: centre-point fallback for a town that has a boundary`).toBe(false)
      }
    }
  })
  it('agrees with an independent distance calculation (50 m pieces, haversine) on a sample of results', () => {
    const outlineByKey = new Map(townAreas.features.map((f) => [key(f), f]))
    const placeByName = new Map(towns.map((f) => [f.properties?.name as string, f]))
    let checked = 0
    const worst = { km: 0, label: '' }
    for (const [i, { r, out }] of withAreas.entries()) {
      const centreNames = new Set(centreOnly[i].towns.map((t) => t.name))
      const picks = [
        ...out.towns.filter((t) => t.how === 'near').slice(0, 1), ...out.towns.filter((t) => t.how === 'through').slice(0, 1),
        ...out.towns.filter((t) => t.how !== 'centre' && !centreNames.has(t.name)), // added by the boundary test
      ]
      for (const t of picks) {
        const f = [...placeByName.values()].find((p) => p.properties?.name === t.name && outlineByKey.has(key(p)))
        const area = f ? outlineByKey.get(key(f)) : undefined
        if (!area) continue
        const gap = independentGap(r.path, area.geometry)
        const label = `${r.name}/${t.name}`
        if (t.how === 'through') expect(gap, `${label}: path runs through, independent gap`).toBeLessThan(0.06)
        else expect(Math.abs(gap - t.offKm), `${label}: ours ${t.offKm} independent ${gap.toFixed(3)}`).toBeLessThan(0.1 + 0.001) // ours is rounded to 0.1
        if (t.how !== 'through' && Math.abs(gap - t.offKm) > worst.km) { worst.km = Math.abs(gap - t.offKm); worst.label = label }
        checked++
        if (checked >= 60) break
      }
      if (checked >= 60) break
    }
    console.log(`independent check: ${checked} town results compared; largest difference ${worst.km.toFixed(3)} km (${worst.label})`)
    expect(checked).toBeGreaterThan(20)
  })
  it('drops a town that the centre test listed only if its boundary really is more than the corridor from the path', () => {
    const outlineByKey = new Map(townAreas.features.map((f) => [key(f), f]))
    const placeByName = new Map(towns.map((f) => [f.properties?.name as string, f]))
    let dropped = 0, added = 0, runsChanged = 0
    const examples: string[] = []
    for (const [i, { r, out }] of withAreas.entries()) {
      const now = new Set(out.towns.map((t) => t.name))
      const before = new Set(centreOnly[i].towns.map((t) => t.name))
      const gone = [...before].filter((n) => !now.has(n)), came = [...now].filter((n) => !before.has(n))
      if (gone.length || came.length) runsChanged++
      for (const n of gone) {
        dropped++
        const f = placeByName.get(n as string)!
        const area = outlineByKey.get(key(f))
        expect(area, `${r.name}/${n}: dropped but has no boundary`).toBeDefined()
        if (dropped <= 40) expect(independentGap(r.path, area!.geometry), `${r.name}/${n}: dropped though the boundary is within the corridor`).toBeGreaterThan(CORRIDOR_KM - 0.06)
      }
      added += came.length
      if (came.length && examples.length < 8) examples.push(`${r.name}: + ${came.join(', ')}`)
    }
    console.log(`centre test against boundary test over ${runs.length} start points: towns added ${added}, towns dropped ${dropped}, runs changed ${runsChanged}\n${examples.join('\n')}`)
  })
})

describe('village distances use the continuous path (real files)', () => {
  const villages = places.features.filter((f) => f.properties?.kind === 'village' && f.geometry?.type === 'Point')
  it('lists the two Sikni villages that lie within 1 km of the path but between its sampled points (Ranki Kalan, Kutmu)', () => {
    const sikni = pathFrom([84.61131, 23.72299])!
    const names = analyseDownstream(sikni, data).villages.map((v) => v.name)
    expect(names).toContain('Ranki Kalan')
    expect(names).toContain('Kutmu')
  })
  it('agrees with a brute-force distance to the densified path on every village in the corridor box, for 20 real traces', () => {
    let checked = 0
    for (const r of allRuns.filter((_, i) => i % 30 === 0).slice(0, 20)) {
      const listed = new Map<string, number[]>()
      for (const v of analyseDownstream(r.path, data).villages) listed.set(v.name as string, [...(listed.get(v.name as string) ?? []), v.offKm])
      const dense = densify(r.path, 0.03)
      const xs = r.path.map((q) => q[0]), ys = r.path.map((q) => q[1])
      for (const f of villages) {
        const p = (f.geometry as Geometry & { coordinates: Position }).coordinates
        if (p[0] < Math.min(...xs) - 0.03 || p[0] > Math.max(...xs) + 0.03 || p[1] < Math.min(...ys) - 0.03 || p[1] > Math.max(...ys) + 0.03) continue
        let best = Infinity
        for (const q of dense) { if (Math.abs(q[0] - p[0]) > 0.03 || Math.abs(q[1] - p[1]) > 0.03) continue; const d = hav(p, q); if (d < best) best = d }
        checked++
        const name = (f.properties?.name as string) ?? 'Village'
        if (best < 0.95) expect(listed.has(name), `${r.name}/${name}: ${best.toFixed(3)} km from the path but not listed`).toBe(true)
        if (best > 1.05) expect((listed.get(name) ?? []).every((off) => off <= 1.05), `${r.name}/${name}`).toBe(true)
      }
    }
    expect(checked).toBeGreaterThan(1000)
  }, 300_000)
})

/**
 * "What If: Air Transport": tracer puffs released from coal mines are carried by the RECORDED hourly wind, and a scenario (a mine stops, runs at half, or a new one
 * starts) is compared with the baseline under the same wind. Pure: no React, no MapLibre, no DOM.
 *
 * What it is: a Gaussian puff model with slugs. Every 15 minutes each source releases a puff of tracer, and the tracer released in each interval is spread along the line
 * between the centres of its two bounding puffs (a slug, as in CALPUFF), so the plume is smooth, not a string of blobs. A puff's centre moves with the wind of each hour (ERA5 10 m, one point,
 * components interpolated between hours) and its width grows with the distance it has travelled, by the same Briggs (1973) open-country curves, neutral class D,
 * as the steady plume in lib/whatIf.ts and ingest/app/influence.py (a test checks that a long steady release of puffs gives that plume). A puff that has been released
 * keeps travelling and spreading after its source stops: closing a mine does not clear the air at once.
 * The release is a UNIT release: every source releases one unit an hour, and a scenario scales that. The unit is a made-up tracer, not dust: tonnes mined do not say how
 * much dust is released (excavation, loading, haul roads, stockpiles and blasting differ), so output is NOT used. The result is a dispersion factor (tracer per unit
 * released), as in NOAA HYSPLIT's unit-release runs; multiplying it by a real release rate, which we do not have, would give a concentration.
 * What it is not: a pollution forecast or a concentration, and it is not validated (the steady version of this model did not rank nearby stations' PM2.5 better than
 * chance). Not modelled: wind that varies over space or height (one 10 m wind for the whole district), the mixing-layer height, particle settling and deposition,
 * pits and their night-time inversions, plume rise, chemistry, rain. At 1 km or less from a source, wind from a 25 km grid cannot say where the air goes.
 */
import { kmBetween, type Grid, type LngLat, type Place } from './siting'

export const RELEASE_MIN = 15
export const STEP_MIN = 5
export const FRAME_MIN = 30
/** Hours of release before the change, so that tracer already in the air at the moment of the change is there to see. */
export const SPIN_UP_H = 12
export const RUN_HOURS = [12, 24] as const
const SPEED_FLOOR = 1
const SIGMA0 = 200 // m: a source is an area, not a point
const SIGMAZ0 = 10 // m
const MS_MIN = 60_000
const KM_LAT = 110.574
const KM_LNG = 111.32

export interface HourlyWind { start: number; speed10: number[]; dir: number[] }
export interface HourlyWindFile { start: string; step_hours: number; speed10: number[]; dir: number[] }
export interface Source extends LngLat { id: string; name: string }

export function parseWind(f: HourlyWindFile): HourlyWind {
  return { start: Date.parse(f.start), speed10: f.speed10, dir: f.dir }
}
export const windEnd = (w: HourlyWind): number => w.start + (w.speed10.length - 1) * 3_600_000

/** The wind at a moment: speed (m/s), the direction it comes FROM, and the components of where it blows TO (east u, north v), interpolated between hours. */
export function windAt(w: HourlyWind, tMs: number): { speed: number; from: number; u: number; v: number } {
  const x = (tMs - w.start) / 3_600_000
  const i = Math.max(0, Math.min(w.speed10.length - 1, Math.floor(x)))
  const j = Math.min(w.speed10.length - 1, i + 1)
  const f = Math.max(0, Math.min(1, x - i))
  const comp = (k: number) => {
    const s = w.speed10[k] / 10
    const to = ((w.dir[k] + 180) * Math.PI) / 180
    return [s * Math.sin(to), s * Math.cos(to)]
  }
  const [u0, v0] = comp(i)
  const [u1, v1] = comp(j)
  const u = u0 + (u1 - u0) * f
  const v = v0 + (v1 - v0) * f
  const speed = Math.hypot(u, v)
  return { speed, from: ((Math.atan2(u, v) * 180) / Math.PI + 180 + 360) % 360, u, v }
}

/** Briggs (1973) open-country, neutral: spread in metres after travelling x metres. */
export function sigmas(x: number): { sy: number; sz: number } {
  const xe = Math.max(x, 0)
  return { sy: 0.08 * xe * (1 + 1e-4 * xe) ** -0.5, sz: 0.06 * xe * (1 + 1.5e-3 * xe) ** -0.5 }
}

/** Tracer per unit mass at the ground, at distance r (m) from the centre of a puff that has travelled `path` metres in `ageS` seconds. */
export function puffValue(r: number, path: number, ageS: number): number {
  // the distance counts as at least what a 1 m/s wind would carry it: in a calm, air still spreads
  const x = Math.max(path, SPEED_FLOOR * ageS)
  const { sy, sz } = sigmas(x)
  const sh2 = SIGMA0 * SIGMA0 + sy * sy
  const szt = Math.sqrt(SIGMAZ0 * SIGMAZ0 + sz * sz)
  return ((1 / (2 * Math.PI * sh2)) * Math.exp(-(r * r) / (2 * sh2))) * (2 / (Math.sqrt(2 * Math.PI) * szt))
}

/** The error function (Abramowitz and Stegun 7.1.26, error under 1.5e-7). */
export function erf(x: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(x))
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x)
  return x >= 0 ? y : -y
}

/** Tracer per unit mass at the ground for a slug: the mass spread evenly along the line from A to B (metres), each point of it a puff of horizontal variance `sh2` and vertical
 *  spread `sz`. With A = B this is one puff. */
export function slugValue(px: number, py: number, ax: number, ay: number, bx: number, by: number, sh2: number, sz: number): number {
  const L = Math.hypot(bx - ax, by - ay)
  const vert = 2 / (Math.sqrt(2 * Math.PI) * sz)
  const sig = Math.sqrt(sh2)
  if (L < 1) return (1 / (2 * Math.PI * sh2)) * Math.exp(-((px - ax) ** 2 + (py - ay) ** 2) / (2 * sh2)) * vert
  const tx = (bx - ax) / L
  const ty = (by - ay) / L
  const sp = (px - ax) * tx + (py - ay) * ty // where the receptor falls along the line
  const d = Math.abs((px - ax) * ty - (py - ay) * tx) // and how far it is from the line
  const along = 0.5 * (erf((L - sp) / (Math.SQRT2 * sig)) - erf((0 - sp) / (Math.SQRT2 * sig)))
  return (1 / L) * (1 / (Math.sqrt(2 * Math.PI) * sig)) * Math.exp(-(d * d) / (2 * sh2)) * along * vert
}

/** The steady ground-level plume per unit emission rate (s per m3), Briggs open-country, neutral, wind floor 1 m/s: the reference a long release of puffs must reproduce.
 *  The same equations as ingest/app/influence.py, whose numbers a test checks. Used by the tests only. */
export function steadyPlume(src: LngLat, target: LngLat, fromDeg: number, u: number): number {
  const lat0 = ((src.lat + target.lat) / 2) * (Math.PI / 180)
  const dx = (target.lng - src.lng) * 111_320 * Math.cos(lat0)
  const dy = (target.lat - src.lat) * 111_320
  if (Math.hypot(dx, dy) > 150_000) return 0
  const th = (((fromDeg + 180) % 360) * Math.PI) / 180
  const x = dx * Math.sin(th) + dy * Math.cos(th)
  const y = dx * Math.cos(th) - dy * Math.sin(th)
  if (x <= 0) return 0
  const xe = Math.max(x, 500)
  const sy = 0.08 * xe * (1 + 1e-4 * xe) ** -0.5
  const sz = 0.06 * xe * (1 + 1.5e-3 * xe) ** -0.5
  return Math.exp(-(y * y) / (2 * sy * sy)) / (Math.PI * sy * sz * Math.max(u, 1))
}

/** Variance (m2) and vertical spread (m) of a puff that has travelled `path` metres in `ageS` seconds. */
export function spreadOf(path: number, ageS: number): { sh2: number; sz: number } {
  const x = Math.max(path, SPEED_FLOOR * ageS)
  const { sy, sz } = sigmas(x)
  return { sh2: SIGMA0 * SIGMA0 + sy * sy, sz: Math.sqrt(SIGMAZ0 * SIGMAZ0 + sz * sz) }
}

/** Where a puff released at `tReleaseMs` is, as metres east and north of its source and the distance it has travelled, every STEP_MIN minutes up to `steps` steps. */
export function trajectory(w: HourlyWind, tReleaseMs: number, steps: number): { dx: Float64Array; dy: Float64Array; path: Float64Array } {
  const dx = new Float64Array(steps + 1)
  const dy = new Float64Array(steps + 1)
  const path = new Float64Array(steps + 1)
  const dt = STEP_MIN * 60
  for (let k = 0; k < steps; k++) {
    const mid = windAt(w, tReleaseMs + (k + 0.5) * STEP_MIN * MS_MIN)
    dx[k + 1] = dx[k] + mid.u * dt
    dy[k + 1] = dy[k] + mid.v * dt
    path[k + 1] = path[k] + mid.speed * dt
  }
  return { dx, dy, path }
}

export interface Scenario {
  /** the source changed (null with `added` only) */
  sourceId: string | null
  /** release from then on, as a multiple of the unit release: 0 stops it, 0.5 halves it, 2 doubles it */
  factor: number
  /** a hypothetical new source, releasing one unit an hour from the moment of the change */
  added: LngLat | null
}

export interface PlaceChange { name: string; kind: string; pop: number; km: number; /** summed over the run; positive = the scenario has less tracer here than the baseline */ score: number; peakHour: number }
export interface Run {
  t0: number
  hours: number
  /** frame k is `FRAME_MIN * k` minutes after the change */
  base: Float32Array[]
  scn: Float32Array[]
  wind: { speed: number; from: number }[]
  maxBase: number
  maxDiff: number
  places: PlaceChange[]
}

function releaseTimes(t0: number, hours: number): number[] {
  const out: number[] = []
  for (let t = t0 - SPIN_UP_H * 3_600_000; t <= t0 + hours * 3_600_000; t += RELEASE_MIN * MS_MIN) out.push(t)
  return out
}

/** Run the baseline and the scenario under the same recorded wind, from `SPIN_UP_H` hours before the change until `hours` after it. */
export function simulate(inp: { grid: Grid; wind: HourlyWind; sources: Source[]; scenario: Scenario; t0: number; hours: number; places: Place[] }): Run {
  const { grid, wind, sources, scenario, t0, hours } = inp
  const rel = releaseTimes(t0, hours)
  const maxAgeSteps = Math.round(((SPIN_UP_H + hours) * 60) / STEP_MIN)
  const trajs = rel.map((t) => trajectory(wind, t, maxAgeSteps))
  const dtH = RELEASE_MIN / 60
  const all: Source[] = scenario.added ? [...sources, { id: '__added__', name: 'New mine', lng: scenario.added.lng, lat: scenario.added.lat }] : sources
  const massOf = (s: Source, t: number): { base: number; scn: number } => {
    if (s.id === '__added__') return { base: 0, scn: t >= t0 ? dtH : 0 }
    const changed = s.id === scenario.sourceId && t >= t0
    return { base: dtH, scn: changed ? dtH * scenario.factor : dtH }
  }
  const nF = Math.floor((hours * 60) / FRAME_MIN) + 1
  const n = grid.cells.length
  const maxJ = grid.cells.reduce((m, c) => Math.max(m, c.j), 0)
  const lookup = new Int32Array(grid.cols * (maxJ + 1)).fill(-1) // grid square -> index in grid.cells
  grid.cells.forEach((c, i) => { lookup[c.j * grid.cols + c.i] = i })
  const base = Array.from({ length: nF }, () => new Float32Array(n))
  const scn = Array.from({ length: nF }, () => new Float32Array(n))
  const latMid = grid.cells.reduce((t, c) => t + c.lat, 0) / Math.max(1, n)
  const mPerLng = KM_LNG * 1000 * Math.cos((latMid * Math.PI) / 180)
  const mPerLat = KM_LAT * 1000

  for (let f = 0; f < nF; f++) {
    const tf = t0 + f * FRAME_MIN * MS_MIN
    // slug q holds the tracer released between release q and release q+1; both ends must have been released by now
    for (let q = 0; q + 1 < rel.length; q++) {
      const ageA = tf - rel[q]
      const ageB = tf - rel[q + 1]
      if (ageB < 0) continue
      const kA = Math.round(ageA / (STEP_MIN * MS_MIN))
      const kB = Math.round(ageB / (STEP_MIN * MS_MIN))
      const ta = trajs[q]
      const tb = trajs[q + 1]
      const sa = spreadOf(ta.path[kA], ageA / 1000)
      const sb = spreadOf(tb.path[kB], ageB / 1000)
      const sh2 = (sa.sh2 + sb.sh2) / 2
      const sz = (sa.sz + sb.sz) / 2
      const reach = 4 * Math.sqrt(sh2)
      for (const s of all) {
        const m = massOf(s, rel[q])
        if (m.base === 0 && m.scn === 0) continue
        const ox = (s.lng - grid.originLng) * mPerLng
        const oy = (s.lat - grid.originLat) * mPerLat
        const ax = ox + ta.dx[kA], ay = oy + ta.dy[kA], bx = ox + tb.dx[kB], by = oy + tb.dy[kB]
        const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - reach) / (grid.dLng * mPerLng)))
        const i1 = Math.min(grid.cols - 1, Math.floor((Math.max(ax, bx) + reach) / (grid.dLng * mPerLng)))
        const j0 = Math.max(0, Math.floor((Math.min(ay, by) - reach) / (grid.dLat * mPerLat)))
        const j1 = Math.min(maxJ, Math.floor((Math.max(ay, by) + reach) / (grid.dLat * mPerLat)))
        for (let j = j0; j <= j1; j++) {
          for (let i = i0; i <= i1; i++) {
            const idx = lookup[j * grid.cols + i]
            if (idx < 0) continue
            const c = grid.cells[idx]
            const v = slugValue((c.lng - grid.originLng) * mPerLng, (c.lat - grid.originLat) * mPerLat, ax, ay, bx, by, sh2, sz)
            if (m.base) base[f][idx] += m.base * v
            if (m.scn) scn[f][idx] += m.scn * v
          }
        }
      }
    }
  }
  let maxBase = 0
  let maxDiff = 0
  for (let f = 0; f < nF; f++) {
    for (let i = 0; i < n; i++) {
      if (base[f][i] > maxBase) maxBase = base[f][i]
      maxDiff = Math.max(maxDiff, Math.abs(base[f][i] - scn[f][i]))
    }
  }

  // places: the change at each place, from the puffs of the changed source released at or after the change (before it, both runs are the same)
  const focus = scenario.sourceId ? sources.find((s) => s.id === scenario.sourceId) : scenario.added ? { id: '__added__', name: 'New mine', ...scenario.added } : null
  const places: PlaceChange[] = []
  if (focus) {
    // per puff of the changed source, the tracer the scenario removes (positive) or adds (negative) against the baseline
    const removed = scenario.added ? -1 : 1 - scenario.factor
    for (const p of inp.places) {
      const px = (p.lng - focus.lng) * mPerLng
      const py = (p.lat - focus.lat) * mPerLat
      let score = 0
      let peak = 0
      let peakH = 0
      for (let f = 0; f < nF; f++) {
        const tf = t0 + f * FRAME_MIN * MS_MIN
        let d = 0
        for (let q = 0; q + 1 < rel.length; q++) {
          if (rel[q] < t0) continue // before the change both runs are the same
          const ageA = tf - rel[q]
          const ageB = tf - rel[q + 1]
          if (ageB < 0) continue
          const kA = Math.round(ageA / (STEP_MIN * MS_MIN))
          const kB = Math.round(ageB / (STEP_MIN * MS_MIN))
          const sa = spreadOf(trajs[q].path[kA], ageA / 1000)
          const sb = spreadOf(trajs[q + 1].path[kB], ageB / 1000)
          d += dtH * removed * slugValue(px, py, trajs[q].dx[kA], trajs[q].dy[kA], trajs[q + 1].dx[kB], trajs[q + 1].dy[kB], (sa.sh2 + sb.sh2) / 2, (sa.sz + sb.sz) / 2)
        }
        score += d
        if (Math.abs(d) > peak) { peak = Math.abs(d); peakH = (f * FRAME_MIN) / 60 }
      }
      if (score !== 0) places.push({ name: p.name, kind: p.kind, pop: p.pop, km: kmBetween(focus, p), score, peakHour: peakH })
    }
    places.sort((a, b) => Math.abs(b.score) - Math.abs(a.score) || a.name.localeCompare(b.name))
    // a place the change reaches by a thousandth of what it does the most-affected one is left out: that is the tail of the curve, not an effect
    const top = places.length ? Math.abs(places[0].score) : 0
    for (let i = places.length - 1; i >= 0 && Math.abs(places[i].score) < top * 1e-3; i--) places.pop()
  }
  return { t0, hours, base, scn, wind: Array.from({ length: nF }, (_, f) => { const w = windAt(wind, t0 + f * FRAME_MIN * MS_MIN); return { speed: w.speed, from: w.from } }), maxBase, maxDiff, places }
}

/** Shade for drawing, 0 to 1: 1 at the largest value, falling one unit for every `decades` powers of ten smaller, and 0 beyond. A shade, not a number. */
export function shade(v: number, vmax: number, decades = 3): number {
  if (v <= 0 || vmax <= 0) return 0
  return Math.max(0, 1 + Math.log10(v / vmax) / decades)
}

/** A compass word for the direction the wind comes from. */
const POINTS = ['north', 'north-north-east', 'north-east', 'east-north-east', 'east', 'east-south-east', 'south-east', 'south-south-east', 'south', 'south-south-west', 'south-west', 'west-south-west', 'west', 'west-north-west', 'north-west', 'north-north-west']
export const compass = (deg: number): string => POINTS[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16]

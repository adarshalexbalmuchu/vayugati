/**
 * "Air today" scene: pure helpers (no three.js, no DOM), so they can be tested.
 *
 * Scene axes: x = east, y = up, z = south (three.js convention), in metres, centred on the middle of the box.
 * Everything drawn here is data or a plain geometric consequence of data. Nothing is a pollution model.
 */

export interface TerrainMeta {
  west: number
  south: number
  east: number
  north: number
  cols: number
  rows: number
  minM: number
  maxM: number
  /** about how many metres apart the height points are (the Dhanbad-Jharia belt file does not state it: about 60) */
  cellM?: number
}

export interface TerrainGrid {
  meta: TerrainMeta
  /** metres above sea level, row 0 = north edge, length cols * rows */
  h: Float32Array
  widthM: number
  depthM: number
}

const M_PER_DEG_LAT = 110574

export function metresPerDegLon(lat: number): number {
  return 111320 * Math.cos((lat * Math.PI) / 180)
}

/** Box size in metres, measured at the box's middle latitude. */
export function boxSizeM(m: TerrainMeta): { widthM: number; depthM: number } {
  const midLat = (m.south + m.north) / 2
  return { widthM: (m.east - m.west) * metresPerDegLon(midLat), depthM: (m.north - m.south) * M_PER_DEG_LAT }
}

/** Decode the Int16 (decimetres) height file written by ingest/scripts/jharkhand/air_scene_terrain.py. */
export function decodeTerrain(buf: ArrayBuffer, meta: TerrainMeta): TerrainGrid {
  const n = meta.cols * meta.rows
  const raw = new Int16Array(buf)
  if (raw.length !== n) throw new Error(`terrain file has ${raw.length} cells, expected ${n}`)
  const h = new Float32Array(n)
  for (let i = 0; i < n; i++) h[i] = raw[i] / 10
  const { widthM, depthM } = boxSizeM(meta)
  return { meta, h, widthM, depthM }
}

/**
 * The same ground with fewer points, at most about maxPoints of them: every point kept is one of the originals (nothing is averaged, so pits
 * keep their depth where a point falls in them), and the box is unchanged. Used on phones, which cannot draw millions of triangles briskly.
 */
export function thinGrid(g: TerrainGrid, maxPoints: number): TerrainGrid {
  const { cols, rows } = g.meta
  if (cols * rows <= maxPoints) return g
  const step = Math.ceil(Math.sqrt((cols * rows) / maxPoints))
  const nc = Math.round((cols - 1) / step) + 1
  const nr = Math.round((rows - 1) / step) + 1
  const h = new Float32Array(nc * nr)
  for (let r = 0; r < nr; r++) {
    const from = Math.round((r * (rows - 1)) / (nr - 1)) * cols
    for (let c = 0; c < nc; c++) h[r * nc + c] = g.h[from + Math.round((c * (cols - 1)) / (nc - 1))]
  }
  const cellM = g.meta.cellM == null ? undefined : Math.round((g.meta.cellM * (cols - 1)) / (nc - 1))
  return { ...g, meta: { ...g.meta, cols: nc, rows: nr, cellM }, h }
}

/** lon/lat to scene x, z (metres from the box centre; z grows southwards). */
export function toScene(meta: TerrainMeta, lon: number, lat: number): { x: number; z: number } {
  const { widthM, depthM } = boxSizeM(meta)
  const fx = (lon - meta.west) / (meta.east - meta.west)
  const fy = (meta.north - lat) / (meta.north - meta.south)
  return { x: (fx - 0.5) * widthM, z: (fy - 0.5) * depthM }
}

function mercatorY(latDeg: number): number {
  const r = (latDeg * Math.PI) / 180
  return Math.log(Math.tan(Math.PI / 4 + r / 2))
}

/**
 * Where a longitude/latitude falls on a picture whose pixels are Web Mercator and whose edges are bbox = [west, south, east, north]
 * (the Landsat close-ups). u runs west to east, v south (0) to north (1), the way three.js reads a texture.
 */
export function imageUV(bbox: [number, number, number, number], lon: number, lat: number): { u: number; v: number } {
  const [w, s, e, n] = bbox
  return { u: (lon - w) / (e - w), v: (mercatorY(lat) - mercatorY(s)) / (mercatorY(n) - mercatorY(s)) }
}

export function insideBox(meta: TerrainMeta, lon: number, lat: number): boolean {
  return lon >= meta.west && lon <= meta.east && lat >= meta.south && lat <= meta.north
}

/** Ground height in metres at scene x, z by bilinear interpolation; outside the box it returns the nearest edge value. */
export function heightAt(g: TerrainGrid, x: number, z: number): number {
  const { cols, rows } = g.meta
  const fx = Math.min(Math.max(x / g.widthM + 0.5, 0), 1) * (cols - 1)
  const fy = Math.min(Math.max(z / g.depthM + 0.5, 0), 1) * (rows - 1)
  const x0 = Math.floor(fx)
  const y0 = Math.floor(fy)
  const x1 = Math.min(x0 + 1, cols - 1)
  const y1 = Math.min(y0 + 1, rows - 1)
  const tx = fx - x0
  const ty = fy - y0
  const a = g.h[y0 * cols + x0]
  const b = g.h[y0 * cols + x1]
  const c = g.h[y1 * cols + x0]
  const d = g.h[y1 * cols + x1]
  return a * (1 - tx) * (1 - ty) + b * tx * (1 - ty) + c * (1 - tx) * ty + d * tx * ty
}

/**
 * Height of the ground as it is DRAWN: each grid cell is two flat triangles (split from its south-west to its north-east corner), which on
 * hills differs from heightAt's smooth value by a metre or more. Things only metres high have to stand on this one.
 */
export function surfaceAt(g: TerrainGrid, x: number, z: number): number {
  const { cols, rows } = g.meta
  const fx = Math.min(Math.max(x / g.widthM + 0.5, 0), 1) * (cols - 1)
  const fy = Math.min(Math.max(z / g.depthM + 0.5, 0), 1) * (rows - 1)
  const x0 = Math.min(Math.floor(fx), cols - 2)
  const y0 = Math.min(Math.floor(fy), rows - 2)
  const tx = fx - x0
  const ty = fy - y0
  const a = g.h[y0 * cols + x0]
  const b = g.h[y0 * cols + x0 + 1]
  const c = g.h[(y0 + 1) * cols + x0]
  const d = g.h[(y0 + 1) * cols + x0 + 1]
  return tx + ty <= 1 ? a + (b - a) * tx + (c - a) * ty : d + (c - d) * (1 - tx) + (b - d) * (1 - ty)
}

/**
 * Meteorological wind (speed, direction it blows FROM in degrees clockwise from north) to a scene vector in m/s:
 * x east, z south. Wind from the north (0 degrees) blows towards the south, so z is positive.
 */
export function windVector(speed: number, fromDeg: number): { x: number; z: number } {
  const r = (fromDeg * Math.PI) / 180
  return { x: -speed * Math.sin(r), z: speed * Math.cos(r) }
}

export interface HourWind {
  speed10: number
  dir10: number
  speed100: number
  dir100: number
}

/** The model gives wind at 10 m and 100 m. Between them the vector is blended; above and below the nearer one is used. */
export function windAtHeight(w: HourWind, aboveGroundM: number): { x: number; z: number } {
  const a = windVector(w.speed10, w.dir10)
  const b = windVector(w.speed100, w.dir100)
  const t = Math.min(Math.max((aboveGroundM - 10) / 90, 0), 1)
  return { x: a.x * (1 - t) + b.x * t, z: a.z * (1 - t) + b.z * t }
}

/** Advance a point by a wind vector for dt seconds; points leaving the box re-enter on the opposite side. */
export function advance(p: { x: number; z: number }, v: { x: number; z: number }, dt: number, widthM: number, depthM: number): void {
  p.x += v.x * dt
  p.z += v.z * dt
  const hw = widthM / 2
  const hd = depthM / 2
  if (p.x > hw) p.x -= widthM
  else if (p.x < -hw) p.x += widthM
  if (p.z > hd) p.z -= depthM
  else if (p.z < -hd) p.z += depthM
}

const POINTS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW']

export function compassName(deg: number): string {
  const i = Math.round((((deg % 360) + 360) % 360) / 22.5) % 16
  return POINTS[i]
}

export interface Hour extends HourWind {
  time: string // local time, "2026-11-24T06:00"
  blh: number | null // boundary layer (mixing) height above ground, metres
  temp: number | null
}

interface OpenMeteoHourly {
  time: string[]
  wind_speed_10m: (number | null)[]
  wind_direction_10m: (number | null)[]
  wind_speed_100m: (number | null)[]
  wind_direction_100m: (number | null)[]
  boundary_layer_height: (number | null)[]
  temperature_2m: (number | null)[]
}

/** Turn an Open-Meteo "hourly" block into hours, dropping any hour whose wind is missing. */
export function parseHourly(h: OpenMeteoHourly): Hour[] {
  const out: Hour[] = []
  for (let i = 0; i < h.time.length; i++) {
    const s10 = h.wind_speed_10m[i]
    const d10 = h.wind_direction_10m[i]
    const s100 = h.wind_speed_100m[i]
    const d100 = h.wind_direction_100m[i]
    if (s10 == null || d10 == null || s100 == null || d100 == null) continue
    out.push({ time: h.time[i], speed10: s10, dir10: d10, speed100: s100, dir100: d100, blh: h.boundary_layer_height[i] ?? null, temp: h.temperature_2m[i] ?? null })
  }
  return out
}

/** Index of the hour that starts at or just before "now" in India time; nowLocal is "2026-11-24T06:40". */
export function nowIndex(hours: Hour[], nowLocal: string): number {
  const key = nowLocal.slice(0, 13)
  let best = 0
  for (let i = 0; i < hours.length; i++) if (hours[i].time.slice(0, 13) <= key) best = i
  return best
}

/** "Mon 6 am" style label from a local time string, without time-zone arithmetic. */
export function hourLabel(time: string): string {
  const d = new Date(`${time}:00Z`) // read the digits as if UTC, so the clock shows the local time as written
  const day = d.toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' })
  const h = d.getUTCHours()
  const ampm = h >= 12 ? 'pm' : 'am'
  return `${day} ${h % 12 === 0 ? 12 : h % 12} ${ampm}`
}

// ---------- cutting the ground to a district's outline ----------

export type Ring = [number, number][] // [lon, lat] points

/** The scene (x east, z south, metres from the box centre) back to lon/lat. */
export function fromScene(meta: TerrainMeta, x: number, z: number): { lon: number; lat: number } {
  const { widthM, depthM } = boxSizeM(meta)
  return {
    lon: meta.west + (x / widthM + 0.5) * (meta.east - meta.west),
    lat: meta.north - (z / depthM + 0.5) * (meta.north - meta.south),
  }
}

export interface Mask {
  w: number
  h: number
  /** 255 inside the outline, 0 outside; row 0 is the north edge, and the picture spans the whole box */
  data: Uint8Array
}

/**
 * Fill an outline (or several, with holes) into a picture the same shape as the box. Even-odd rule: a ring inside a ring is a hole,
 * and separate rings (a district in two parts) are both filled. A pixel is inside when its centre is.
 */
export function rasterMask(rings: Ring[], meta: TerrainMeta, maxDim = 1600): Mask {
  const { widthM, depthM } = boxSizeM(meta)
  const big = Math.max(widthM, depthM)
  const w = Math.max(2, Math.round((maxDim * widthM) / big))
  const h = Math.max(2, Math.round((maxDim * depthM) / big))
  const data = new Uint8Array(w * h)
  const dLon = (meta.east - meta.west) / w
  const dLat = (meta.north - meta.south) / h
  const crossings: number[][] = Array.from({ length: h }, () => [])
  for (const ring of rings) {
    for (let i = 0; i < ring.length - 1; i++) {
      const [x0, y0] = ring[i]
      const [x1, y1] = ring[i + 1]
      if (y0 === y1) continue
      const ymin = Math.min(y0, y1)
      const ymax = Math.max(y0, y1)
      // rows whose centre latitude lies in [ymin, ymax)
      const j0 = Math.max(0, Math.floor((meta.north - ymax) / dLat - 0.5) + 1)
      const j1 = Math.min(h - 1, Math.floor((meta.north - ymin) / dLat - 0.5))
      for (let j = j0; j <= j1; j++) {
        const lat = meta.north - (j + 0.5) * dLat
        crossings[j].push(x0 + ((lat - y0) / (y1 - y0)) * (x1 - x0))
      }
    }
  }
  for (let j = 0; j < h; j++) {
    const xs = crossings[j].sort((a, b) => a - b)
    for (let c = 0; c + 1 < xs.length; c += 2) {
      const i0 = Math.max(0, Math.ceil((xs[c] - meta.west) / dLon - 0.5))
      const i1 = Math.min(w - 1, Math.ceil((xs[c + 1] - meta.west) / dLon - 0.5) - 1)
      for (let i = i0; i <= i1; i++) data[j * w + i] = 255
    }
  }
  return { w, h, data }
}

export function maskAt(m: Mask, meta: TerrainMeta, lon: number, lat: number): boolean {
  const i = Math.floor(((lon - meta.west) / (meta.east - meta.west)) * m.w)
  const j = Math.floor(((meta.north - lat) / (meta.north - meta.south)) * m.h)
  if (i < 0 || j < 0 || i >= m.w || j >= m.h) return false
  return m.data[j * m.w + i] !== 0
}

export function maskFraction(m: Mask): number {
  let n = 0
  for (let i = 0; i < m.data.length; i++) if (m.data[i]) n++
  return n / m.data.length
}

/** Lowest and highest ground inside the outline (the part of the box outside it is not drawn, so it should not set the colours). */
export function heightRange(g: TerrainGrid, m: Mask): { min: number; max: number } {
  const { cols, rows, west, east, north, south } = g.meta
  let lo = Infinity
  let hi = -Infinity
  for (let r = 0; r < rows; r++) {
    const lat = north - (r / (rows - 1)) * (north - south)
    for (let k = 0; k < cols; k++) {
      if (!maskAt(m, g.meta, west + (k / (cols - 1)) * (east - west), lat)) continue
      const v = g.h[r * cols + k]
      if (v < lo) lo = v
      if (v > hi) hi = v
    }
  }
  return lo <= hi ? { min: lo, max: hi } : { min: g.meta.minM, max: g.meta.maxM }
}

/** Add points so that no two neighbours along a closed outline are further apart than maxStep metres. */
export function densifyRing(pts: { x: number; z: number }[], maxStep: number): { x: number; z: number }[] {
  const out: { x: number; z: number }[] = []
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i]
    const b = pts[i + 1]
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / maxStep))
    for (let s = 0; s < n; s++) out.push({ x: a.x + ((b.x - a.x) * s) / n, z: a.z + ((b.z - a.z) * s) / n })
  }
  out.push(pts[pts.length - 1])
  return out
}

// ---------- building one ground picture from several Web Mercator pictures ----------

/** Pixel size of a picture covering bbox [west, south, east, north] in Web Mercator, with its longer side = maxDim. */
export function mercatorCanvasSize(bbox: [number, number, number, number], maxDim: number): { w: number; h: number } {
  const [w, s, e, n] = bbox
  const across = ((e - w) * Math.PI) / 180
  const up = mercatorY(n) - mercatorY(s)
  return across >= up ? { w: maxDim, h: Math.max(1, Math.round((maxDim * up) / across)) } : { w: Math.max(1, Math.round((maxDim * across) / up)), h: maxDim }
}

/** Where a picture with edges tile = [west, south, east, north] lands on a canvas (cw x ch) that covers bbox. Both in Web Mercator. */
export function tilePlacement(
  bbox: [number, number, number, number],
  tile: [number, number, number, number],
  cw: number,
  ch: number,
): { x: number; y: number; w: number; h: number } {
  const [w, s, e, n] = bbox
  const [tw, ts, te, tn] = tile
  const top = mercatorY(n)
  const span = top - mercatorY(s)
  return {
    x: ((tw - w) / (e - w)) * cw,
    y: ((top - mercatorY(tn)) / span) * ch,
    w: ((te - tw) / (e - w)) * cw,
    h: ((mercatorY(tn) - mercatorY(ts)) / span) * ch,
  }
}

export function bboxOverlaps(a: [number, number, number, number], b: [number, number, number, number]): boolean {
  return a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]
}

/** The middle of the filled part, as a fraction across (0 = west, 1 = east) and down (0 = north, 1 = south) the box. null if nothing is filled. */
export function maskCentroid(m: Mask): { fx: number; fy: number } | null {
  let n = 0
  let sx = 0
  let sy = 0
  for (let j = 0; j < m.h; j++) {
    for (let i = 0; i < m.w; i++) {
      if (!m.data[j * m.w + i]) continue
      n++
      sx += i + 0.5
      sy += j + 0.5
    }
  }
  return n === 0 ? null : { fx: sx / n / m.w, fy: sy / n / m.h }
}

/** "Pashchimi Singhbhum" -> "pashchimi-singhbhum": the name of a district's height file (the same rule as the preparation script). */
export function districtSlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}

// ---------- a circle on the map as an area ----------

export const CIRCLE_MIN_KM = 2
export const CIRCLE_MAX_KM = 30

/** The ring of a circle of radius km around lat/lon, as lon/lat points (closed, `steps` corners), measured on the ground. */
export function circleRing(lat: number, lon: number, km: number, steps = 180): Ring {
  const out: Ring = []
  const mLat = 110574
  const mLon = metresPerDegLon(lat)
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * 2 * Math.PI
    out.push([lon + (km * 1000 * Math.sin(a)) / mLon, lat + (km * 1000 * Math.cos(a)) / mLat])
  }
  out.push(out[0])
  return out
}

/** A circle from the page address (?lat=&lon=&km=), or null if it is not a sensible one. Radius is kept between CIRCLE_MIN_KM and CIRCLE_MAX_KM. */
export function parseCircle(get: (k: string) => string | null): { lat: number; lon: number; km: number } | null {
  const num = (k: string): number => {
    const v = get(k)
    return v == null || v.trim() === '' ? NaN : Number(v)
  }
  const lat = num('lat')
  const lon = num('lon')
  const km = num('km')
  if (![lat, lon, km].every(Number.isFinite) || Math.abs(lat) > 85 || Math.abs(lon) > 180) return null
  return { lat, lon, km: Math.min(CIRCLE_MAX_KM, Math.max(CIRCLE_MIN_KM, km)) }
}

/** The nearest town or city of a list to a point, with its distance in km (straight line). */
export function nearestPlace<T extends { lng: number; lat: number }>(places: T[], lat: number, lon: number): { place: T; km: number } | null {
  let best: { place: T; km: number } | null = null
  for (const p of places) {
    const dx = (p.lng - lon) * metresPerDegLon(lat)
    const dy = (p.lat - lat) * 110574
    const km = Math.hypot(dx, dy) / 1000
    if (!best || km < best.km) best = { place: p, km }
  }
  return best
}

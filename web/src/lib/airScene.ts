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

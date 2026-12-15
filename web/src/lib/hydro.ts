/**
 * Follow water over Jharkhand: from any point, where its water comes from (the upstream catchment) and where it goes (the
 * downstream path). Pure functions over a grid of D8 flow directions; the grid is built offline from FABDEM bare-earth
 * elevation by ingest/scripts/jharkhand/hydrology.py (see docs/JHARKHAND_3D_PLAN.md for the method and the check against
 * India-WRIS). A terrain-based estimate: it does not know dams, canals, pumping or drains, and drainage that comes from
 * outside the grid is cut at its edge.
 */

export interface HydroMeta {
  west: number
  north: number
  cellDeg: number
  ncol: number
  nrow: number
  snapKm2: number
  source: string
  /** Very flat ground: the land falls under flatDropM metres over about flatKm km of flow (direction less certain). */
  flatDropM?: number
  flatKm?: number
}

export interface HydroGrid {
  meta: HydroMeta
  /** 1 E, 2 SE, 3 S, 4 SW, 5 W, 6 NW, 7 N, 8 NE; 0 no outflow. Row 0 is the north edge. */
  dir: Uint8Array
  /** log2-scaled drainage cells * 10 for cells draining at least snapKm2; 0 elsewhere. */
  acc: Uint8Array
  /** 1 on very flat ground (see HydroMeta.flatDropM), one byte per cell; absent if the file did not load. */
  flat?: Uint8Array
}

// direction index -> [row step, column step]; row grows southwards
const DR = [0, 0, 1, 1, 1, 0, -1, -1, -1]
const DC = [0, 1, 1, 0, -1, -1, -1, 0, 1]
// the direction a neighbour must flow in to drain into us, for each neighbour offset (we look at it from the neighbour)
const OPPOSITE = [0, 5, 6, 7, 8, 1, 2, 3, 4]

const KM_PER_DEG = 111.32

/** Whether a cell is on very flat ground, where the direction of flow is less certain than the elevation model's error allows. */
export function isFlat(g: HydroGrid, r: number, c: number): boolean {
  return g.flat != null && g.flat[r * g.meta.ncol + c] === 1
}

export function cellOf(g: HydroGrid, lng: number, lat: number): { r: number; c: number } | null {
  const c = Math.floor((lng - g.meta.west) / g.meta.cellDeg)
  const r = Math.floor((g.meta.north - lat) / g.meta.cellDeg)
  return r >= 0 && r < g.meta.nrow && c >= 0 && c < g.meta.ncol ? { r, c } : null
}

export function lngLatOf(g: HydroGrid, r: number, c: number): [number, number] {
  return [g.meta.west + (c + 0.5) * g.meta.cellDeg, g.meta.north - (r + 0.5) * g.meta.cellDeg]
}

/** Area of one cell in km2 at row r. */
export function cellAreaKm2(g: HydroGrid, r: number): number {
  const lat = g.meta.north - (r + 0.5) * g.meta.cellDeg
  return g.meta.cellDeg * 110.54 * (g.meta.cellDeg * KM_PER_DEG * Math.cos((lat * Math.PI) / 180))
}

/** Drainage area (km2) of a cell from its stored byte, or 0 when it is below the stored threshold. */
export function accKm2(g: HydroGrid, r: number, c: number): number {
  const b = g.acc[r * g.meta.ncol + c]
  return b === 0 ? 0 : 2 ** (b / 10) * cellAreaKm2(g, r)
}

/** Move a click onto the stream next to it (the cell with the largest drainage within `radius` cells), if there is one. With `allowed`,
 *  only cells it accepts are chosen (a trace must not start across the state edge from where it was asked for). */
export function snapToStream(g: HydroGrid, r: number, c: number, radius = 6, allowed?: (r: number, c: number) => boolean): { r: number; c: number; snapped: boolean } {
  let best = allowed && !allowed(r, c) ? -1 : g.acc[r * g.meta.ncol + c]
  let br = r
  let bc = c
  for (let dr = -radius; dr <= radius; dr++) {
    for (let dc = -radius; dc <= radius; dc++) {
      const rr = r + dr
      const cc = c + dc
      if (rr < 0 || rr >= g.meta.nrow || cc < 0 || cc >= g.meta.ncol || dr * dr + dc * dc > radius * radius) continue
      const v = g.acc[rr * g.meta.ncol + cc]
      if (v > best && (!allowed || allowed(rr, cc))) {
        best = v
        br = rr
        bc = cc
      }
    }
  }
  return { r: br, c: bc, snapped: br !== r || bc !== c }
}

export interface Downstream {
  /** Cells from the start to where the water leaves the grid, stops, or `maxSteps`. */
  cells: { r: number; c: number }[]
  lengthKm: number
  /** Why it ended: the grid edge, no outflow (a sink or flat), or the step limit. */
  end: 'edge' | 'sink' | 'limit'
}

export function followDownstream(g: HydroGrid, r: number, c: number, maxSteps = 200000): Downstream {
  const cells: { r: number; c: number }[] = [{ r, c }]
  let lengthKm = 0
  let end: Downstream['end'] = 'limit'
  const seen = new Set<number>([r * g.meta.ncol + c])
  for (let i = 0; i < maxSteps; i++) {
    const d = g.dir[r * g.meta.ncol + c]
    if (d === 0) {
      end = 'sink'
      break
    }
    const nr = r + DR[d]
    const nc = c + DC[d]
    if (nr < 0 || nr >= g.meta.nrow || nc < 0 || nc >= g.meta.ncol) {
      end = 'edge'
      break
    }
    const key = nr * g.meta.ncol + nc
    if (seen.has(key)) {
      end = 'sink' // a loop: should not happen after depression filling
      break
    }
    seen.add(key)
    const lat = g.meta.north - (r + 0.5) * g.meta.cellDeg
    const dy = DR[d] * g.meta.cellDeg * 110.54
    const dx = DC[d] * g.meta.cellDeg * KM_PER_DEG * Math.cos((lat * Math.PI) / 180)
    lengthKm += Math.hypot(dx, dy)
    r = nr
    c = nc
    cells.push({ r, c })
  }
  return { cells, lengthKm, end }
}

/**
 * From a cell, up the main stem: at each step to the neighbour that drains into the cell and carries the most water, until none carries at least
 * `minKm2` (the stream threshold) or `maxSteps` is reached. Returns the cells from the start up to the head of the stream (so it reads against the flow).
 */
export function followUpstream(g: HydroGrid, r: number, c: number, minKm2 = 10, maxSteps = 8000): { cells: { r: number; c: number }[]; lengthKm: number } {
  const { nrow, ncol } = g.meta
  const cells: { r: number; c: number }[] = [{ r, c }]
  let lengthKm = 0
  for (let i = 0; i < maxSteps; i++) {
    let best = -1, br = 0, bc = 0
    for (let d = 1; d <= 8; d++) {
      const nr = r - DR[d], nc = c - DC[d]
      if (nr < 0 || nr >= nrow || nc < 0 || nc >= ncol || g.dir[nr * ncol + nc] !== d) continue
      const a = accKm2(g, nr, nc)
      if (a > best) { best = a; br = nr; bc = nc }
    }
    if (best < minKm2) break
    const lat = g.meta.north - (r + 0.5) * g.meta.cellDeg
    lengthKm += Math.hypot((br - r) * g.meta.cellDeg * 110.54, (bc - c) * g.meta.cellDeg * KM_PER_DEG * Math.cos((lat * Math.PI) / 180))
    r = br
    c = bc
    cells.push({ r, c })
  }
  return { cells, lengthKm }
}

export interface Upstream {
  /** 1 for every cell that drains through the start cell, inside the box `bounds` (rows r0..r1, columns c0..c1). */
  mask: Uint8Array
  bounds: { r0: number; r1: number; c0: number; c1: number }
  cells: number
  areaKm2: number
  /** True when the catchment reaches the edge of the grid: the real catchment is larger than counted. */
  touchesEdge: boolean
  /** True when the step limit stopped the search. */
  truncated: boolean
}

/** Every cell whose water passes through (r, c): walk uphill over the neighbours that flow into the cell. */
export function upstreamOf(g: HydroGrid, r: number, c: number, maxCells = 15_000_000): Upstream {
  const { nrow, ncol } = g.meta
  const visited = new Uint8Array(nrow * ncol)
  let stack = new Uint32Array(1 << 16)
  let top = 0
  const push = (idx: number) => {
    if (top === stack.length) {
      const bigger = new Uint32Array(stack.length * 2)
      bigger.set(stack)
      stack = bigger
    }
    stack[top++] = idx
  }
  const start = r * ncol + c
  visited[start] = 1
  push(start)
  let cells = 0
  let area = 0
  let touchesEdge = false
  let r0 = r, r1 = r, c0 = c, c1 = c
  const rowArea = new Float64Array(nrow)
  for (let i = 0; i < nrow; i++) rowArea[i] = cellAreaKm2(g, i)
  while (top > 0 && cells < maxCells) {
    const idx = stack[--top]
    const cr = (idx / ncol) | 0
    const cc = idx - cr * ncol
    cells++
    area += rowArea[cr]
    if (cr < r0) r0 = cr
    if (cr > r1) r1 = cr
    if (cc < c0) c0 = cc
    if (cc > c1) c1 = cc
    if (cr === 0 || cc === 0 || cr === nrow - 1 || cc === ncol - 1) touchesEdge = true
    for (let d = 1; d <= 8; d++) {
      const nr = cr + DR[d]
      const nc = cc + DC[d]
      if (nr < 0 || nr >= nrow || nc < 0 || nc >= ncol) continue
      const nidx = nr * ncol + nc
      // the neighbour at offset d drains into us if it flows the opposite way
      if (visited[nidx] === 0 && g.dir[nidx] === OPPOSITE[d]) {
        visited[nidx] = 1
        push(nidx)
      }
    }
  }
  const w = c1 - c0 + 1
  const h = r1 - r0 + 1
  const mask = new Uint8Array(w * h)
  for (let rr = r0; rr <= r1; rr++) {
    const rowBase = rr * ncol
    for (let cc = c0; cc <= c1; cc++) if (visited[rowBase + cc]) mask[(rr - r0) * w + (cc - c0)] = 1
  }
  return { mask, bounds: { r0, r1, c0, c1 }, cells, areaKm2: area, touchesEdge, truncated: top > 0 }
}

// ---- a region: where water comes in and where it leaves ---------------------------------------------------------------

/** One stream crossing the edge of a region: the cell just outside (coming in) or just inside (going out), with the land that drains to it. */
export interface Crossing {
  r: number
  c: number
  lng: number
  lat: number
  /** Drainage area at the crossing, km2, from the stored flow accumulation (0 when below the stored threshold). */
  areaKm2: number
}

export interface RegionFlow {
  /** 1 for every cell outside the region whose water ends up inside it, in the box `bounds` (as for `Upstream`). */
  mask: Uint8Array
  bounds: { r0: number; r1: number; c0: number; c1: number }
  /** Land outside the region that sends water in, km2, inside the mapped grid. */
  inflowAreaKm2: number
  /** The inflow land reaches the edge of the grid, or the search was cut short: the real area is larger. */
  touchesEdge: boolean
  truncated: boolean
  /** Streams of at least `minKm2` crossing in, largest first; crossings within `mergeCells` of a larger one are merged into it. */
  entries: Crossing[]
  /** Streams of at least `minKm2` leaving the region, largest first. */
  exits: Crossing[]
}

/** Is the point on a cell marked in a mask over `bounds` (as returned by `regionFlow` and `rasterRegion`)? */
export function maskContains(g: HydroGrid, m: { mask: Uint8Array; bounds: { r0: number; r1: number; c0: number; c1: number } }, lng: number, lat: number): boolean {
  const q = cellOf(g, lng, lat)
  if (!q || q.r < m.bounds.r0 || q.r > m.bounds.r1 || q.c < m.bounds.c0 || q.c > m.bounds.c1) return false
  return m.mask[(q.r - m.bounds.r0) * (m.bounds.c1 - m.bounds.c0 + 1) + (q.c - m.bounds.c0)] === 1
}

/** The [lng, lat] of every `step`th cell (in rows and columns) of a mask: a light sample of a region for tests that are slow per point. */
export function sampleMask(g: HydroGrid, m: { mask: Uint8Array; bounds: { r0: number; r1: number; c0: number; c1: number } }, step: number): [number, number][] {
  const w = m.bounds.c1 - m.bounds.c0 + 1
  const out: [number, number][] = []
  for (let r = m.bounds.r0; r <= m.bounds.r1; r += step) {
    for (let c = m.bounds.c0; c <= m.bounds.c1; c += step) if (m.mask[(r - m.bounds.r0) * w + (c - m.bounds.c0)] === 1) out.push(lngLatOf(g, r, c))
  }
  return out
}

/** Cells whose centre lies inside the rings (even-odd rule), as a mask over the box `bounds`. Rings are [lng, lat] lists. */
export function rasterRegion(g: HydroGrid, rings: [number, number][][]): { mask: Uint8Array; bounds: { r0: number; r1: number; c0: number; c1: number } } | null {
  const { west, north, cellDeg, ncol, nrow } = g.meta
  let minLng = Infinity, maxLng = -Infinity, minLat = Infinity, maxLat = -Infinity
  for (const ring of rings) for (const [x, y] of ring) {
    if (x < minLng) minLng = x
    if (x > maxLng) maxLng = x
    if (y < minLat) minLat = y
    if (y > maxLat) maxLat = y
  }
  if (!Number.isFinite(minLng)) return null
  const c0 = Math.max(0, Math.floor((minLng - west) / cellDeg))
  const c1 = Math.min(ncol - 1, Math.floor((maxLng - west) / cellDeg))
  const r0 = Math.max(0, Math.floor((north - maxLat) / cellDeg))
  const r1 = Math.min(nrow - 1, Math.floor((north - minLat) / cellDeg))
  if (c1 < c0 || r1 < r0) return null
  const w = c1 - c0 + 1
  const mask = new Uint8Array(w * (r1 - r0 + 1))
  const xs: number[] = []
  for (let r = r0; r <= r1; r++) {
    const lat = north - (r + 0.5) * cellDeg
    xs.length = 0
    for (const ring of rings) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [x1, y1] = ring[j]
        const [x2, y2] = ring[i]
        if ((y1 > lat) !== (y2 > lat)) xs.push(x1 + ((lat - y1) / (y2 - y1)) * (x2 - x1))
      }
    }
    xs.sort((a, b) => a - b)
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const from = Math.max(c0, Math.ceil((xs[k] - west) / cellDeg - 0.5))
      const to = Math.min(c1, Math.floor((xs[k + 1] - west) / cellDeg - 0.5))
      for (let c = from; c <= to; c++) mask[(r - r0) * w + (c - c0)] = 1
    }
  }
  return { mask, bounds: { r0, r1, c0, c1 } }
}

/**
 * Where the water of a region comes from and where it leaves, over the same flow grid as `upstreamOf`. The region is given as a mask over
 * `bounds` (see `rasterRegion`). Inflow land is every cell outside the region whose water reaches it: start from the outside cells that
 * flow into the region and walk uphill. Water that leaves and comes back counts once, as inside.
 */
export function regionFlow(g: HydroGrid, region: { mask: Uint8Array; bounds: { r0: number; r1: number; c0: number; c1: number } }, o: { minKm2?: number; mergeCells?: number; maxCells?: number } = {}): RegionFlow {
  const { nrow, ncol } = g.meta
  const minKm2 = o.minKm2 ?? 10
  const mergeCells = o.mergeCells ?? 6
  const maxCells = o.maxCells ?? 15_000_000
  const { r0: br0, r1: br1, c0: bc0, c1: bc1 } = region.bounds
  const bw = bc1 - bc0 + 1
  const inside = (r: number, c: number) => r >= br0 && r <= br1 && c >= bc0 && c <= bc1 && region.mask[(r - br0) * bw + (c - bc0)] === 1

  const visited = new Uint8Array(nrow * ncol)
  let stack = new Uint32Array(1 << 16)
  let top = 0
  const push = (idx: number) => {
    if (top === stack.length) {
      const bigger = new Uint32Array(stack.length * 2)
      bigger.set(stack)
      stack = bigger
    }
    stack[top++] = idx
  }
  const entriesRaw: Crossing[] = []
  const exitsRaw: Crossing[] = []
  const cross = (r: number, c: number): Crossing => {
    const [lng, lat] = lngLatOf(g, r, c)
    return { r, c, lng, lat, areaKm2: accKm2(g, r, c) }
  }
  // seeds: outside cells that flow into the region; and exits: inside cells that flow out of it
  for (let r = br0; r <= br1; r++) {
    for (let c = bc0; c <= bc1; c++) {
      if (!inside(r, c)) continue
      const d = g.dir[r * ncol + c]
      if (d !== 0) {
        const nr = r + DR[d]
        const nc = c + DC[d]
        if (nr < 0 || nr >= nrow || nc < 0 || nc >= ncol || !inside(nr, nc)) {
          const x = cross(r, c)
          if (x.areaKm2 >= minKm2) exitsRaw.push(x)
        }
      }
      for (let k = 1; k <= 8; k++) {
        const nr = r + DR[k]
        const nc = c + DC[k]
        if (nr < 0 || nr >= nrow || nc < 0 || nc >= ncol || inside(nr, nc)) continue
        const nidx = nr * ncol + nc
        if (g.dir[nidx] === OPPOSITE[k] && visited[nidx] === 0) {
          visited[nidx] = 1
          push(nidx)
          const x = cross(nr, nc)
          if (x.areaKm2 >= minKm2) entriesRaw.push(x)
        }
      }
    }
  }
  const rowArea = new Float64Array(nrow)
  for (let i = 0; i < nrow; i++) rowArea[i] = cellAreaKm2(g, i)
  let cells = 0
  let area = 0
  let touchesEdge = false
  let r0 = nrow, r1 = -1, c0 = ncol, c1 = -1
  while (top > 0 && cells < maxCells) {
    const idx = stack[--top]
    const cr = (idx / ncol) | 0
    const cc = idx - cr * ncol
    cells++
    area += rowArea[cr]
    if (cr < r0) r0 = cr
    if (cr > r1) r1 = cr
    if (cc < c0) c0 = cc
    if (cc > c1) c1 = cc
    if (cr === 0 || cc === 0 || cr === nrow - 1 || cc === ncol - 1) touchesEdge = true
    for (let d = 1; d <= 8; d++) {
      const nr = cr + DR[d]
      const nc = cc + DC[d]
      if (nr < 0 || nr >= nrow || nc < 0 || nc >= ncol) continue
      const nidx = nr * ncol + nc
      if (visited[nidx] === 0 && g.dir[nidx] === OPPOSITE[d] && !inside(nr, nc)) {
        visited[nidx] = 1
        push(nidx)
      }
    }
  }
  const merge = (list: Crossing[]): Crossing[] => {
    const out: Crossing[] = []
    for (const x of [...list].sort((a, b) => b.areaKm2 - a.areaKm2)) {
      if (!out.some((y) => Math.abs(y.r - x.r) <= mergeCells && Math.abs(y.c - x.c) <= mergeCells)) out.push(x)
    }
    return out
  }
  if (cells === 0) {
    return { mask: new Uint8Array(0), bounds: { r0: 0, r1: -1, c0: 0, c1: -1 }, inflowAreaKm2: 0, touchesEdge: false, truncated: false, entries: [], exits: merge(exitsRaw) }
  }
  const w = c1 - c0 + 1
  const h = r1 - r0 + 1
  const mask = new Uint8Array(w * h)
  for (let rr = r0; rr <= r1; rr++) {
    const base = rr * ncol
    for (let cc = c0; cc <= c1; cc++) if (visited[base + cc]) mask[(rr - r0) * w + (cc - c0)] = 1
  }
  return { mask, bounds: { r0, r1, c0, c1 }, inflowAreaKm2: area, touchesEdge, truncated: top > 0, entries: merge(entriesRaw), exits: merge(exitsRaw) }
}

// ---- loading -------------------------------------------------------------------------------------------------------

// Progress of the first download (about 10 MB), for a "Loading terrain data: 40%" message on a slow connection.
type ProgressFn = (fraction: number) => void
const progressListeners = new Set<ProgressFn>()
export function onHydroProgress(fn: ProgressFn): () => void {
  progressListeners.add(fn)
  return () => progressListeners.delete(fn)
}
const bytes = { loaded: 0, total: 0 }
const report = () => { if (bytes.total > 0) progressListeners.forEach((f) => f(Math.min(1, bytes.loaded / bytes.total))) }

async function readAll(res: Response): Promise<Uint8Array<ArrayBuffer>> {
  if (!res.ok) throw new Error(`${res.url}: HTTP ${res.status}`)
  bytes.total += Number(res.headers.get('content-length') ?? 0)
  if (!res.body) return new Uint8Array(await res.arrayBuffer())
  const reader = res.body.getReader()
  const parts: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    parts.push(value)
    size += value.length
    bytes.loaded += value.length
    report()
  }
  const out = new Uint8Array(new ArrayBuffer(size))
  let at = 0
  for (const p of parts) { out.set(p, at); at += p.length }
  return out
}

/** Our files are gzip bytes in a plain .bin file. If a server or a dev proxy already decoded one, it is used as it is. */
async function gunzip(res: Response): Promise<Uint8Array> {
  const raw = await readAll(res)
  if (!(raw[0] === 0x1f && raw[1] === 0x8b)) return raw
  const out = await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  return new Uint8Array(out)
}

const gridCache = new Map<string, Promise<HydroGrid>>()

/** Fetch the flow grid (about 10 MB, once per session). */
export function loadHydro(base: string): Promise<HydroGrid> {
  let p = gridCache.get(base)
  if (!p) {
    p = (async () => {
      const [meta, dir, acc] = await Promise.all([
        fetch(`${base}/water/hydro.json`).then((r) => {
          if (!r.ok) throw new Error(`hydro.json: HTTP ${r.status}`)
          return r.json() as Promise<HydroMeta>
        }),
        fetch(`${base}/water/flowdir.bin`).then(gunzip),
        fetch(`${base}/water/flowacc.bin`).then(gunzip),
      ])
      // optional: without it the answer just has no flat-ground note
      const flat = await fetch(`${base}/water/flowflat.bin`).then(gunzip).catch(() => undefined)
      if (dir.length !== meta.nrow * meta.ncol || acc.length !== dir.length) throw new Error('hydro grid size does not match its description')
      return { meta, dir, acc, flat: flat && flat.length === dir.length ? flat : undefined }
    })()
    p.catch(() => gridCache.delete(base))
    gridCache.set(base, p)
  }
  return p
}

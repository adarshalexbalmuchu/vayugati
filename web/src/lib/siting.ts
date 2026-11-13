/**
 * "Plan monitors": a shortlist of 1 km zones to survey for our own low-cost nodes. Pure: no React, no MapLibre, no DOM.
 *
 * How other networks set theirs up (read 13 Nov 2026), and what is taken from each:
 *  - Breathe London (UK; EDF, Imperial College, Google, CERC; pilot technical report 2018-2020 and the Blueprint guide). Its siting criteria: cover the whole
 *    area; fill gaps in the existing regulatory network; prioritise sensitive places such as primary schools and medical facilities; mix traffic environments and
 *    site types; keep a few pods ("gold pods", three first) for calibrating the rest by periodic co-location with reference monitors; check power and permissions.
 *    "You don't need hundreds of monitors to get started ... prioritise sensitive and suspect areas, like schools and hospitals near industrial facilities."
 *    -> roles here: calibration beside the reference stations, gap-filling where people are not covered, and source-side sites near sensitive places.
 *  - Beijing (Municipal Environmental Monitoring Center, 2015 network of 1,500 PM2.5 sensors; conference slides 2018). Layout principles: even coverage, high density in
 *    key areas, dynamic calibration against the standard stations, elastic layout; one sensor per 3 x 3 km grid cell in the plains (8 x 8 km in the mountains).
 *    -> a 3 km grid: nodes at least 3 km apart; a place is "covered" by a node or monitor within half that width (1.5 km).
 *  - Downwind placement: CPCB 2003 guideline 4.1(iii) ("monitoring stations should be located in areas that are downwind from the sources") and IS 5182 (Part 14) 8.1.4
 *    (upwind and downwind of a source); the split between industrial-side and residential stations follows the WHO table in CPCB Table 4.2 (6 of 10 and 3 of 5 on the industrial side).
 * Not used: any regulatory station count or representation radius, and any dispersion model (the one tried did not rank nearby stations better than chance).
 * Wind enters only as direction: how often, in the chosen season, the wind blows from an operating coal mine or plant toward a square. No concentration is implied.
 * No sum of people is shown (a sum of whole places would read as the number of people near a zone); each Census place keeps its own count.
 */
export interface LngLat { lng: number; lat: number }
export interface NamedPoint extends LngLat { name: string; /** A monitor beyond the open district's border: counted for coverage only, never drawn or listed. */ outside?: boolean }
export interface Place extends LngLat { name: string; kind: string; pop: number }
export interface Sensitive extends LngLat { kind: string; name: string }

/** Beijing's plain-area grid (BJMEMC 2018): one node per 3 x 3 km, so nodes are at least this far apart. */
export const GRID_KM = 3
/** Half the grid width: a place is covered when a node or monitor is this close. */
export const HALF_GRID_KM = GRID_KM / 2
/** One square of the candidate grid. */
export const CELL_KM = 1
/** How far a source's air is counted as reaching a square: one grid width. */
export const SOURCE_REACH_KM = GRID_KM
/** CPCB 2003 Table 4.2 (WHO 1977): of 10 stations, 6 on the city-centre or industrial side and 4 residential; of 5, 3 and 2. */
export const SOURCE_SHARE = 0.6
export const NODE_COUNTS = [2, 6, 12] as const
export const SEASONS = ['year', 'winter', 'pre_monsoon', 'monsoon', 'post_monsoon'] as const
export type Season = (typeof SEASONS)[number]
export const SEASON_LABEL: Record<Season, string> = { year: 'Whole year', winter: 'Winter (Dec\u2013Feb)', pre_monsoon: 'Pre-monsoon (Mar\u2013May)', monsoon: 'Monsoon (Jun\u2013Sep)', post_monsoon: 'Post-monsoon (Oct\u2013Nov)' }

/** Wind direction frequencies (wind_rose_belt.json): share of all hours the wind blew FROM each `bin_deg` bin, per season; bin k is centred on k x bin_deg. */
export interface WindRose { bin_deg: number; rose: Record<Season, number[]> }

const KM_LAT = 110.574
const KM_LNG = 111.32

export function kmBetween(a: LngLat, b: LngLat): number {
  const dx = (b.lng - a.lng) * KM_LNG * Math.cos(((a.lat + b.lat) / 2) * (Math.PI / 180))
  const dy = (b.lat - a.lat) * KM_LAT
  return Math.hypot(dx, dy)
}

/** Compass bearing, degrees clockwise from north, from a to b. */
export function bearing(a: LngLat, b: LngLat): number {
  const dx = (b.lng - a.lng) * KM_LNG * Math.cos(((a.lat + b.lat) / 2) * (Math.PI / 180))
  const dy = (b.lat - a.lat) * KM_LAT
  return ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360
}

/** Share of all hours the wind blows from `source` toward `target`: the rose bins within half a 22.5-degree compass point of the direction the wind must come from. */
export function downwindShare(rose: WindRose, season: Season, source: LngLat, target: LngLat): number {
  const r = rose.rose[season]
  if (!r) return 0
  const from = (bearing(source, target) + 180) % 360 // the wind must come from the far side of the source
  let s = 0
  for (let k = 0; k < r.length; k++) {
    const d = Math.abs(((k * rose.bin_deg - from + 540) % 360) - 180)
    if (d <= 11.25) s += r[k]
  }
  return s
}

// ---- the 1 km squares ----------------------------------------------------------------------------------------------------------------

export interface Cell extends LngLat {
  id: number
  /** column and row in the grid */
  i: number
  j: number
  /** the centre is inside a lake or reservoir */
  water: boolean
  /** the centre is inside a mine or quarry outline */
  mine: boolean
  /** a trunk, primary or secondary road passes through the square */
  road: boolean
}

export interface Grid { cells: Cell[]; dLng: number; dLat: number; originLng: number; originLat: number; cols: number }
type Ring = number[][]
type Poly = { type: 'Polygon'; coordinates: Ring[] } | { type: 'MultiPolygon'; coordinates: Ring[][] }

function inRing(x: number, y: number, ring: Ring): boolean {
  let inside = false
  for (let a = 0, b = ring.length - 1; a < ring.length; b = a++) {
    const [xa, ya] = ring[a]
    const [xb, yb] = ring[b]
    if (ya > y !== yb > y && x < ((xb - xa) * (y - ya)) / (yb - ya) + xa) inside = !inside
  }
  return inside
}
function inPolygon(x: number, y: number, rings: Ring[]): boolean {
  if (!rings.length || !inRing(x, y, rings[0])) return false
  for (let h = 1; h < rings.length; h++) if (inRing(x, y, rings[h])) return false
  return true
}
export function inGeometry(x: number, y: number, g: Poly): boolean {
  return g.type === 'Polygon' ? inPolygon(x, y, g.coordinates) : g.coordinates.some((p) => inPolygon(x, y, p))
}
function bboxOfPoly(g: Poly): [number, number, number, number] {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity
  const rings = g.type === 'Polygon' ? [g.coordinates[0]] : g.coordinates.map((p) => p[0])
  for (const r of rings) for (const [x, y] of r) { if (x < w) w = x; if (x > e) e = x; if (y < s) s = y; if (y > n) n = y }
  return [w, s, e, n]
}

/** The squares whose centres lie inside `area`. `shift` (0 to 1 of a square, east and north) moves the grid origin, to test that the result does not depend on where it starts. */
export function makeGrid(area: Poly, shift: { x: number; y: number } = { x: 0, y: 0 }): Grid {
  const [w, s, e, n] = bboxOfPoly(area)
  const latMid = (s + n) / 2
  const dLat = CELL_KM / KM_LAT
  const dLng = CELL_KM / (KM_LNG * Math.cos((latMid * Math.PI) / 180))
  const originLng = w - dLng * (1 - shift.x)
  const originLat = s - dLat * (1 - shift.y)
  const cols = Math.ceil((e - originLng) / dLng) + 1
  const rows = Math.ceil((n - originLat) / dLat) + 1
  const cells: Cell[] = []
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const lng = originLng + (i + 0.5) * dLng
      const lat = originLat + (j + 0.5) * dLat
      if (inGeometry(lng, lat, area)) cells.push({ id: cells.length, i, j, lng, lat, water: false, mine: false, road: false })
    }
  }
  return { cells, dLng, dLat, originLng, originLat, cols }
}

/** Mark squares: centre inside water or a mine outline, and squares a major road runs through (the line is sampled every 250 m). */
export function markGrid(grid: Grid, layers: { water: Poly[]; mine: Poly[]; roads: number[][][] }): void {
  const byKey = new Map<number, Cell>()
  for (const c of grid.cells) byKey.set(c.j * grid.cols + c.i, c)
  const boxes = (ps: Poly[]) => ps.map((g) => ({ g, b: bboxOfPoly(g) }))
  const hit = (bs: ReturnType<typeof boxes>, x: number, y: number) => bs.some(({ g, b }) => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3] && inGeometry(x, y, g))
  const wb = boxes(layers.water)
  const mb = boxes(layers.mine)
  for (const c of grid.cells) {
    c.water = hit(wb, c.lng, c.lat)
    c.mine = hit(mb, c.lng, c.lat)
  }
  const mark = (x: number, y: number) => {
    const i = Math.floor((x - grid.originLng) / grid.dLng)
    const j = Math.floor((y - grid.originLat) / grid.dLat)
    const c = byKey.get(j * grid.cols + i)
    if (c) c.road = true
  }
  for (const line of layers.roads) {
    for (let k = 1; k < line.length; k++) {
      const [x0, y0] = line[k - 1]
      const [x1, y1] = line[k]
      const len = kmBetween({ lng: x0, lat: y0 }, { lng: x1, lat: y1 })
      const steps = Math.max(1, Math.ceil(len / 0.25))
      for (let t = 0; t <= steps; t++) mark(x0 + ((x1 - x0) * t) / steps, y0 + ((y1 - y0) * t) / steps)
    }
  }
}

// ---- the plan ------------------------------------------------------------------------------------------------------------------------------

export type Role = 'calibration' | 'exposure' | 'source'
export const ROLE_LABEL: Record<Role, string> = { calibration: 'Calibration', exposure: 'Fills a gap', source: 'Source side' }

export interface Covered { name: string; kind: string; pop: number; km: number }
export interface Upwind { name: string; km: number; share: number }
export interface NearSensitive { kind: string; name: string; km: number }
export interface Zone {
  rank: number
  role: Role
  cell: Cell
  /** calibration: the reference station this node sits beside */
  station?: string
  /** places that no monitor or earlier node was within half a grid width of, and that lie within it of this zone: biggest first */
  covers: Covered[]
  nearestPlace: { name: string; km: number } | null
  /** operating coal mines or plants within one grid width, with how often the wind blows from each toward this square (share of all hours), most often first */
  upwind: Upwind[]
  /** schools, colleges and hospitals within half a grid width, nearest first */
  sensitive: NearSensitive[]
  /** nearest monitor we hold, before any node is added */
  monitor: { name: string; km: number; outside?: boolean } | null
}

function nearestOf<T extends LngLat & { name: string }>(c: LngLat, pts: T[]): { name: string; km: number; outside?: boolean } | null {
  let best: { name: string; km: number; outside?: boolean } | null = null
  for (const p of pts) {
    const km = kmBetween(c, p)
    if (!best || km < best.km) best = (p as NamedPoint).outside ? { name: p.name, km, outside: true } : { name: p.name, km }
  }
  return best
}

export interface PlanInput {
  cells: Cell[]
  places: Place[]
  /** every monitor we hold, in the district and just across its border */
  monitors: NamedPoint[]
  /** the reference-grade continuous stations (national feed) inside the district: where calibration nodes go */
  references: NamedPoint[]
  /** operating coal mines and coal power plants */
  sources: NamedPoint[]
  sensitive: Sensitive[]
  wind: WindRose | null
}

/**
 * Place `n` nodes, in three roles taken from other networks (see the header):
 *  1. calibration: one beside each reference station (Breathe London's "gold pods"; Beijing calibrates against standard stations), while nodes last;
 *  2. the rest split 60:40 between the source side and gap-filling (the WHO split in CPCB Table 4.2), alternating gap, source, gap, ...;
 *  3. gap-filling: the square from which a node would newly cover the most people (the places' own Census counts), where covered means within half a grid
 *     width of a monitor or an earlier node;
 *  4. source side: the square on which operating coal mines and plants within one grid width are most often upwind in the chosen season (the wind rose),
 *     preferring squares with a school, college or hospital within half a grid width; if none qualifies, squares with a place nearby.
 * Nodes are at least one grid width apart and at least half a grid width from a monitor we hold. Squares in a lake or a mine outline are skipped.
 * Ties go to the square nearest the people it covers, then one no major road crosses, then the lower id. Stops early when no square qualifies.
 */
export function design(inp: PlanInput, o: { n: number; season: Season }): Zone[] {
  const { cells, monitors, sources, sensitive, wind } = inp
  const ps = inp.places.filter((p) => p.pop > 0)
  const eligible = cells.filter((c) => !c.water && !c.mine)
  const covered = ps.map((p) => monitors.some((m) => kmBetween(p, m) <= HALF_GRID_KM))
  const placed: Cell[] = []
  const zones: Zone[] = []

  const spaced = (c: Cell) => placed.every((q) => kmBetween(c, q) >= GRID_KM) && monitors.every((m) => kmBetween(c, m) >= HALF_GRID_KM)
  const placesNear = (c: Cell) => {
    const out: number[] = []
    for (let k = 0; k < ps.length; k++) if (Math.abs(ps[k].lat - c.lat) <= HALF_GRID_KM / KM_LAT + 1e-9 && kmBetween(c, ps[k]) <= HALF_GRID_KM) out.push(k)
    return out
  }
  const near = new Map<number, number[]>(eligible.map((c) => [c.id, placesNear(c)]))
  const upwindOf = (c: Cell): Upwind[] =>
    !wind ? [] : sources.map((s) => ({ name: s.name, km: kmBetween(s, c), share: 0 })).map((u, i) => ({ ...u, share: u.km >= 0.5 && u.km <= SOURCE_REACH_KM ? downwindShare(wind, o.season, sources[i], c) : 0 })).filter((u) => u.share > 0 && u.km >= 0.5 && u.km <= SOURCE_REACH_KM).sort((a, b) => b.share - a.share)
  const sensitiveOf = (c: Cell): NearSensitive[] => sensitive.map((s) => ({ kind: s.kind, name: s.name, km: kmBetween(c, s) })).filter((s) => s.km <= HALF_GRID_KM).sort((a, b) => a.km - b.km)
  const upwindScore = new Map<number, number>()
  const sens = new Map<number, number>()
  for (const c of eligible) {
    upwindScore.set(c.id, upwindOf(c).reduce((t, u) => t + u.share, 0))
    sens.set(c.id, sensitiveOf(c).length)
  }

  const add = (c: Cell, role: Role, station?: string) => {
    const ks = (near.get(c.id) ?? placesNear(c)).filter((k) => !covered[k])
    const covers: Covered[] = ks.map((k) => ({ name: ps[k].name, kind: ps[k].kind, pop: ps[k].pop, km: kmBetween(c, ps[k]) })).sort((a, b) => b.pop - a.pop || a.name.localeCompare(b.name))
    for (const k of (near.get(c.id) ?? placesNear(c))) covered[k] = true
    placed.push(c)
    const np = nearestOf(c, inp.places)
    zones.push({ rank: zones.length + 1, role, cell: c, station, covers, nearestPlace: np ? { name: np.name, km: np.km } : null, upwind: upwindOf(c).slice(0, 3), sensitive: sensitiveOf(c).slice(0, 3), monitor: nearestOf(c, monitors) })
  }

  // 1. calibration: beside each reference station
  for (const ref of inp.references) {
    if (zones.length >= o.n) break
    let best: Cell | null = null
    let bd = Infinity
    for (const c of eligible) {
      const d = kmBetween(c, ref)
      if (d < bd) { bd = d; best = c }
    }
    if (best) add(best, 'calibration', ref.name)
  }

  const remaining = o.n - zones.length
  const wantSource = Math.round(remaining * SOURCE_SHARE)
  const wantGap = remaining - wantSource
  let doneSource = 0
  let doneGap = 0

  const pickGap = (): Cell | null => {
    let best: Cell | null = null
    let bestGain = 0
    let bestSpread = Infinity
    for (const c of eligible) {
      if (!spaced(c)) continue
      let gain = 0
      let spread = 0
      for (const k of near.get(c.id) ?? []) if (!covered[k]) { gain += ps[k].pop; spread += ps[k].pop * kmBetween(c, ps[k]) }
      if (gain === 0) continue
      const better = !best || gain > bestGain || (gain === bestGain && (spread < bestSpread - 1e-9 || (Math.abs(spread - bestSpread) <= 1e-9 && best.road && !c.road)))
      if (better) { best = c; bestGain = gain; bestSpread = spread }
    }
    return best
  }
  const pickSource = (): Cell | null => {
    const pick = (needSensitive: boolean): Cell | null => {
      let best: Cell | null = null
      let bestScore = 0
      for (const c of eligible) {
        const sc = upwindScore.get(c.id) ?? 0
        if (sc <= 0 || !spaced(c)) continue
        if (needSensitive ? (sens.get(c.id) ?? 0) === 0 : (near.get(c.id) ?? []).length === 0) continue
        if (!best || sc > bestScore || (sc === bestScore && best.road && !c.road)) { best = c; bestScore = sc }
      }
      return best
    }
    return pick(true) ?? pick(false)
  }

  // 2. alternate gap, source, gap, ...; a role with nothing left gives its turn to the other
  let turn: Role = 'exposure'
  let stuck = 0
  while (zones.length < o.n && stuck < 2) {
    const wantMore = turn === 'exposure' ? doneGap < wantGap : doneSource < wantSource
    const c = wantMore ? (turn === 'exposure' ? pickGap() : pickSource()) : null
    if (c) {
      add(c, turn)
      if (turn === 'exposure') doneGap++
      else doneSource++
      stuck = 0
    } else stuck++
    turn = turn === 'exposure' ? 'source' : 'exposure'
  }
  return zones
}

/** Corners of a square, for drawing. */
export function squareOf(c: Cell, g: { dLng: number; dLat: number }): number[][] {
  const w = c.lng - g.dLng / 2, e = c.lng + g.dLng / 2, s = c.lat - g.dLat / 2, n = c.lat + g.dLat / 2
  return [[w, s], [e, s], [e, n], [w, n], [w, s]]
}

// ---- the site checklist --------------------------------------------------------------------------------------------------------------------

export interface CheckItem { text: string; ref: string }
export interface CheckGroup { title: string; items: CheckItem[] }

const IS = 'IS 5182 (Part 14): 2000'
const CPCB = 'CPCB guideline 2003'
const BL = 'Breathe London pilot report'
const pct = (share: number) => (share >= 0.1 ? `about ${Math.round(share * 100)}%` : share >= 0.01 ? `about ${Math.round(share * 100)}%` : 'under 1%')
const kmText = (v: number) => v.toLocaleString('en-IN', { maximumFractionDigits: 1 })

/** Why a zone is on the list, and what to check on the ground. */
export function checklist(z: Zone, season: Season = 'year'): CheckGroup[] {
  const why: CheckItem[] = []
  if (z.role === 'calibration') why.push({ text: `Mount it beside the reference station ${z.station ?? ''} and keep it there for the calibration period; the other nodes are corrected against it.`, ref: `${BL}: three "gold pods" kept for calibrating the rest by co-location; Beijing calibrates its 1,500 sensors against standard stations` })
  if (z.role === 'exposure') why.push({ text: 'Fills a gap: places here are not within 1.5 km of any monitor we hold or of an earlier node.', ref: `${BL}: fill gaps in the existing network; Beijing: even coverage, one sensor per 3 km grid cell` })
  if (z.role === 'source') why.push({ text: `Source side: operating coal sites lie within 3 km and the wind (${SEASON_LABEL[season].toLowerCase()}) blows from them toward this square.`, ref: `CPCB 2003 4.1(iii): stations downwind of the sources; ${IS} 8.1.4` })
  for (const u of z.upwind) why.push({ text: `${u.name}, about ${kmText(u.km)} km away: the wind carries air from it to this square ${pct(u.share)} of hours (${SEASON_LABEL[season].toLowerCase()}).`, ref: 'ERA5 wind direction (one point for the district) and the Global Energy Monitor coal layers; direction only, no concentration' })
  for (const s of z.sensitive) why.push({ text: `${s.name || `An unnamed ${s.kind}`} (${s.kind}), about ${kmText(s.km)} km away.`, ref: `${BL}: prioritise sensitive places such as schools and medical facilities; ${IS} 8.1.1; OpenStreetMap, partial` })
  if (z.cell.road) why.push({ text: 'A trunk, primary or secondary road runs through this square: choose a spot well clear of it.', ref: 'from the road layer (OpenStreetMap)' })
  if (z.monitor) why.push({ text: `Nearest monitor we hold: ${z.monitor.name}, about ${kmText(z.monitor.km)} km${z.monitor.outside ? ' (over the border)' : ''}.`, ref: 'from the monitor register and the national feed' })
  return [
    { title: 'Why here', items: why },
    {
      title: 'The spot itself',
      items: [
        { text: 'Open on all sides: not in a corner, under or above a balcony, or in a confined space; air flow free from at least three of four sides.', ref: `${IS} 9.2.1; ${CPCB} 4.2.2` },
        { text: 'Where people breathe, at about 3 m (3 ± 0.5 m is the standard’s height); not on a tall roof or in a hidden alcove.', ref: `${IS} 8.1.1, Table 1; ${BL}` },
        { text: 'More than 100 m from any street with more than 500 vehicles a day, unless the aim is the road; at least 200 m from unpaved roads (dust).', ref: `${IS} Table 1, 9.2.3; ${CPCB} Table 4.3` },
        { text: 'Away from chimneys (25 m or more), absorbing surfaces (1 m), trees (more than 20 m) and obstructions (none above 30° from the horizon).', ref: `${IS} 9.1, 9.4.6; ${CPCB} 4.2.2, Table 4.4 notes` },
        { text: 'Power (mains, or enough sun for solar), the owner’s permission, and the node’s weight and height written down for the host. Low-cost nodes can go where reference stations cannot; Breathe London found the effect of imperfect micro-siting minimal at the three sites it tested.', ref: `${BL}: siting logistics, microscale siting` },
        { text: 'No rebuilding or change of land use foreseen nearby (a new mine, road or housing), so the site stays representative.', ref: `${IS} 9.1; ${CPCB} 4.2.2` },
        ...(z.role === 'source' ? [{ text: 'To tell the source apart, add a node on its upwind side too; ask the operator for stack heights (a station should be no closer than ten effective stack heights unless that stack is the aim).', ref: `${IS} 8.1.4, 9.4.5` }] : []),
      ],
    },
    {
      title: 'Before fixing it',
      items: [{ text: 'Check that one spot speaks for the square: measure at one or more temporary spots in it at the same time. Actual sampling is essential to test any estimate.', ref: `${IS} 9.1, 9.5; ${CPCB} 4.2.2` }],
    },
  ]
}

// ---- the file ----------------------------------------------------------------------------------------------------------------------------

const csvCell = (v: string | number | null) => {
  const s = v == null ? '' : String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** The shortlist as a CSV with the checklist under it, so the file can be taken to the field and read without the page. */
export function toCsv(zones: Zone[], scope: string, season: Season, stamp: string): string {
  const out: string[] = [
    `# Zones to survey for new low-cost air monitors, ${scope}. ${stamp}`,
    '# Each zone is a 1 km square (centre given), not a location. Roles and spacing follow Breathe London (calibration beside reference stations, fill gaps, sensitive places near sources) and Beijing (one node per 3 km grid cell, even coverage, calibration against standard stations).',
    `# Wind: share of all hours the wind blows from the source to the square, ${SEASON_LABEL[season].toLowerCase()}, ERA5 at one point. Direction only; not a pollution model.`,
    ['zone', 'role', 'centre_lat', 'centre_lng', 'nearest_place', 'places_newly_covered', 'coal_sites_upwind', 'schools_hospitals_nearby', 'nearest_monitor_km', 'major_road_in_square'].join(','),
  ]
  for (const z of zones) {
    out.push([z.rank, ROLE_LABEL[z.role] + (z.station ? ` (beside ${z.station})` : ''), z.cell.lat.toFixed(5), z.cell.lng.toFixed(5), z.nearestPlace?.name ?? '',
      z.covers.slice(0, 6).map((c) => `${c.name} (${c.pop})`).join('; '), z.upwind.map((u) => `${u.name} ${kmText(u.km)} km ${pct(u.share)}`).join('; '),
      z.sensitive.map((s) => `${s.name || s.kind} (${s.kind}, ${kmText(s.km)} km)`).join('; '), z.monitor ? z.monitor.km.toFixed(1) : '', z.cell.road ? 'yes' : 'no'].map(csvCell).join(','))
  }
  out.push('', '# Checklist for each zone')
  const seen = new Set<string>()
  for (const z of zones) {
    for (const g of checklist(z, season)) {
      if (g.title === 'Why here') continue
      for (const it of g.items) {
        if (seen.has(it.text)) continue
        seen.add(it.text)
        out.push(`# ${it.text} (${it.ref})`.replace(/\n/g, ' '))
      }
    }
  }
  return out.join('\n') + '\n'
}

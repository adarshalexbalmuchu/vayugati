/**
 * "3D slab" (/air-scene, inside the platform's login). A 3D slab of any Jharkhand district (or the Dhanbad-Jharia
 * belt), cut to its real outline, with map layers (rivers, roads, mines, monitors, towns) and a satellite picture on it, and a water-flow trace.
 * It shows published data and a terrain-based water estimate; it is not a simulation.
 */
import { createPortal } from 'react-dom'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { districtSlug, CIRCLE_MAX_KM, CIRCLE_MIN_KM, circleRing, compassName, decodeTerrain, thinGrid, hourLabel, nearestPlace, nowIndex, parseCircle, parseHourly, type Hour, type Ring, type TerrainMeta } from '../lib/airScene'
import { AERIAL_CREDIT, isPhone, PHONE_GROUND_POINTS } from '../lib/airSceneAerial'
import { AirSceneEngine, DEFAULT_EXAGGERATION, DEFAULT_WIND_SPEED, WIND_SPEEDS, type EngineData, type Hover, type LonLat, type ObjectSquares, type PointFeature } from '../lib/airSceneEngine'
import type { ViewBox } from '../lib/viewInset'
import { imageryFor, type LandsatIndex, type No2Index } from '../lib/airSceneImagery'
import { OBJECTS_BASE, SCENE_BASE } from '../lib/airSceneData'
import { assembleGround, circleBox, ringBox, tilesNeeded, type Box, type TileIndex } from '../lib/airSceneTiles'
import { centreOf, parseShape } from '../lib/drawnShape'
import { paintCatchment, traceWater, type WaterTrace } from '../lib/airSceneWater'
import { subscribeRegionWater } from '../lib/slabRegionWater'
import { onHydroProgress } from '../lib/hydro'
import { COMMAND_HELP, describe, parseCommand } from '../lib/airSceneCommands'
import { slabLegend, slabSources, type LegendItem } from '../lib/airSceneLegend'
import { loadLandcover } from '../components/map/context/pack'
import { DRAPE_GROUPS, DRAPE_KEYS, LayerDrape, allOff } from '../lib/airSceneDrape'
import { waterTestColor } from '../lib/contextLayers'
import { waterChart } from '../components/map/context/waterChart'
import { WaterUseSlab } from '../components/map/WaterUseSlab'
import { CONTEXT_LAYER_DEFS, CONTEXT_SWATCH, type CityContextLayerKey, type CityContextVisibility } from '../lib/contextLayers'
import { card, cardStyle, Kicker, ACCENT, MUTED, PanelButton, RULE, WindArrow, INK } from './airScenePanels'

const PACK = '/city-packs/jharkhand/'
const weatherUrl = (lat: number, lon: number): string =>
  `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}` +
  '&hourly=wind_speed_10m,wind_direction_10m,wind_speed_100m,wind_direction_100m,boundary_layer_height,temperature_2m' +
  '&past_days=1&forecast_days=2&timezone=Asia%2FKolkata&wind_speed_unit=ms'

function nowInIndia(): string {
  return new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Kolkata' }).replace(' ', 'T')
}

/** The layers that are on when a slab opens. */
const START_LAYERS: Partial<CityContextVisibility> = { districts: true, majorrivers: true, coalmines: true, airmonitors: true, places: true }
const SCENE = SCENE_BASE // the public storage bucket (see lib/airSceneData.ts)
const OBJECTS = OBJECTS_BASE // buildings and trees: the same place, unless told to read local files
type Geo = { features: { geometry: { type: string; coordinates: unknown }; properties: Record<string, unknown> }[] }

async function getJson<T>(url: string): Promise<T> {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`${url}: ${r.status}`)
  return (await r.json()) as T
}

function lines(g: Geo): LonLat[][] {
  const out: LonLat[][] = []
  for (const f of g.features) {
    const { type, coordinates } = f.geometry
    if (type === 'LineString') out.push(coordinates as LonLat[])
    else if (type === 'MultiLineString') out.push(...(coordinates as LonLat[][]))
    else if (type === 'Polygon') out.push(...(coordinates as LonLat[][]))
    else if (type === 'MultiPolygon') for (const poly of coordinates as LonLat[][][]) out.push(...poly)
  }
  return out
}

function points(g: Geo, describe: (p: Record<string, unknown>) => { title: string; lines: string[] }): PointFeature[] {
  return g.features.map((f) => {
    const [lng, lat] = f.geometry.coordinates as LonLat
    const d = describe(f.properties)
    return { lng, lat, kind: String(f.properties.kind ?? ''), ...d }
  })
}

const s = (v: unknown): string => (v == null || v === '' ? 'not stated' : String(v))

const YEARS = ['2000', '2005', '2010', '2015', '2020', '2025']

interface Shared {
  mon: Geo
  mines: Geo
  rivers: Geo
  roads: Geo
  districts: Geo
  leases: Geo
  landsat: LandsatIndex
  places: Geo
  wells: Geo
  no2: No2Index
}

interface AreaInfo {
  name: string
  slug: string
  /** a round slab around a point (from the address ?lat=&lon=&km=) */
  circle?: { lat: number; lon: number; km: number }
  /** a box or free shape drawn on the map (from ?shape=lon,lat;…) */
  ring?: [number, number][]
}

const BELT = 'belt'
const CIRCLE = 'circle'
/** A district whose buildings and trees have been prepared (objects/index.json). */
interface ObjectArea { name: string; squares: string; bbox: [number, number, number, number] }
/** circles up to this radius show buildings and trees without being asked, all at once */
const OBJECTS_AUTO_KM = 2

async function loadShared(): Promise<Shared> {
  const [mon, mines, rivers, roads, districts, leases, landsat, places, no2, wells] = await Promise.all([
    getJson<Geo>(`${PACK}airmonitors.geojson`),
    getJson<Geo>(`${PACK}coalmines.geojson`),
    getJson<Geo>(`${PACK}majorrivers.geojson`),
    getJson<Geo>(`${PACK}roads.geojson`),
    getJson<Geo>(`${PACK}districts.geojson`),
    getJson<Geo>(`${PACK}coalboundaries.geojson`),
    getJson<LandsatIndex>(`${PACK}landsat.json`),
    getJson<Geo>(`${PACK}places.geojson`),
    getJson<No2Index>(`${PACK}no2.json`),
    getJson<Geo>(`${PACK}waterquality.geojson`).catch((): Geo => ({ features: [] })),
  ])
  return { wells, mon, mines, rivers, roads, districts, leases, landsat, places, no2 }
}

/** The outline of a district by name, as polygons of rings (first ring = edge, others = holes). */
function polygonsOf(sh: Shared, name: string): Ring[][] {
  const f = sh.districts.features.find((x) => x.properties.name === name)
  if (!f) return []
  const { type, coordinates } = f.geometry
  return type === 'Polygon' ? [coordinates as Ring[]] : (coordinates as Ring[][])
}

let tileIndex: Promise<TileIndex> | null = null

/** The ground of a circle or drawn shape: the 30 m tiles under its box, fetched in parallel and joined here (no server). */
async function boxGround(box: Box): Promise<{ meta: TerrainMeta; bin: ArrayBuffer }> {
  tileIndex ??= getJson<TileIndex>(`${SCENE}tiles30/index.json`)
  const ix = await tileIndex.catch((e: unknown) => {
    tileIndex = null
    throw e
  })
  const names = tilesNeeded(ix, box)
  const have = new Set(ix.tiles)
  if (names.some((n) => !have.has(n))) throw new Error('There is no ground data for that place; pick a point in or near Jharkhand.')
  const got = await Promise.all(
    names.map(async (n) => {
      const r = await fetch(`${SCENE}tiles30/${n}.bin`)
      if (!r.ok) throw new Error(`${SCENE}tiles30/${n}.bin: ${r.status}`)
      return [n, new Int16Array(await r.arrayBuffer())] as const
    }),
  )
  return assembleGround(ix, new Map(got), box)
}

async function loadArea(sh: Shared, area: AreaInfo): Promise<EngineData> {
  const c = area.circle
  const drawn = area.ring
  const base = area.slug === BELT ? `${SCENE}terrain` : `${SCENE}districts/${area.slug}`
  const loaded = c || drawn
    ? await boxGround(c ? circleBox(c.lat, c.lon, c.km) : ringBox(drawn!))
    : await Promise.all([
        getJson<TerrainMeta>(`${base}.json`),
        fetch(`${base}.bin`).then((r) => {
          if (!r.ok) throw new Error(`${base}.bin: ${r.status}`)
          return r.arrayBuffer()
        }),
      ]).then(([meta, bin]) => ({ meta, bin }))
  const { meta, bin } = loaded
  const full = decodeTerrain(bin, meta)
  const grid = isPhone() ? thinGrid(full, PHONE_GROUND_POINTS) : full
  const ring: Ring | null = c ? circleRing(c.lat, c.lon, c.km) : drawn ? [...drawn, drawn[0]] : null
  const middle = c ? { lat: c.lat, lon: c.lon } : drawn ? centreOf(drawn) : null
  const polygons = ring ? [[ring]] : area.slug === BELT ? null : polygonsOf(sh, area.name)
  const outline = ring ? [ring] : lines({ features: sh.districts.features.filter((f) => f.properties.name === (area.slug === BELT ? 'Dhanbad' : area.name)) })
  const box: [number, number, number, number] = [meta.west, meta.south, meta.east, meta.north]
  const towns = sh.places.features
    .filter((f) => f.properties.kind === 'city' || f.properties.kind === 'town')
    .map((f) => ({ lng: (f.geometry.coordinates as LonLat)[0], lat: (f.geometry.coordinates as LonLat)[1], name: String(f.properties.name) }))
  const town = middle ? nearestPlace(towns, middle.lat, middle.lon) : null
  const name = middle ? `${c ? `${c.km} km circle` : 'Drawn area'}${town ? ` near ${town.place.name}` : ''}` : area.name
  return {
    grid,
    name,
    monitors: points(sh.mon, (p) => ({
      title: s(p.name),
      lines: [`${p.kind === 'continuous' ? 'Continuous' : 'Manual'} station`, s(p.operator), `Position: tier ${s(p.tier)}`],
    })),
    mines: points({ ...sh.mines, features: sh.mines.features.filter((f) => !f.properties?.has_outline) }, (p) => ({ title: s(p.name), lines: [s(p.status), s(p.owner), `${s(p.mine_type)}, ${s(p.method)}`] })),
    wells: sh.wells.features.map((f) => {
      const [lng, lat] = f.geometry.coordinates as LonLat
      const p = f.properties
      return {
        lng, lat, color: waterTestColor(p.over), title: `${s(p.name)}: well tested 2024`, well: p,
        lines: ['Central Ground Water Board. This well only; not a safety test.'],
      }
    }),
    rivers: lines(sh.rivers),
    roads: lines(sh.roads),
    outline,
    polygons,
    leases: lines(sh.leases),
    // towns and villages: the 3D view names the largest ones it has room for (villages are dots on the ground picture, and had no names)
    places: sh.places.features
      .filter((f) => f.properties.kind === 'city' || f.properties.kind === 'town' || f.properties.kind === 'village')
      .map((f) => {
        const [lng, lat] = f.geometry.coordinates as LonLat
        return { lng, lat, name: String(f.properties.name), pop: Number(f.properties.pop) || 0 }
      }),
    imagery: imageryFor(
      box,
      sh.landsat,
      PACK,
      sh.no2,
    ),
  }
}

/** The same chart as the map's well card, in the 3D view's card. */
function WellChart({ well }: { well: Record<string, unknown> }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { box.current?.replaceChildren(waterChart(well)) }, [well])
  return <div ref={box} className="my-1.5 w-60" />
}

/** The small drawing in front of a legend line. */
function LegendMark({ item: l }: { item: LegendItem }) {
  const box = 'inline-flex h-3 w-4 shrink-0 items-center justify-center'
  if (l.shape === 'none') return <span className={box} />
  if (l.shape === 'ramp') return <span className="inline-block h-2 w-4 shrink-0 rounded-sm" style={{ background: l.color }} />
  if (l.shape === 'line' || l.shape === 'dash') return <span className="inline-block w-4 shrink-0" style={{ borderTop: `2px ${l.shape === 'dash' ? 'dashed' : 'solid'} ${l.color}` }} />
  if (l.shape === 'puff') return <span className="inline-block h-3 w-4 shrink-0 rounded-full" style={{ background: 'radial-gradient(closest-side, #cfd6de, rgba(207,214,222,0.15))' }} />
  if (l.shape === 'ring') return <span className={box}><span className="block h-2 w-2 rounded-full border-[1.5px] bg-white" style={{ borderColor: l.color }} /></span>
  if (l.shape === 'dot' || l.shape === 'pin') return <span className={box}><span className="block h-2 w-2 rounded-full" style={{ background: l.color }} /></span>
  if (l.shape === 'column' || l.shape === 'cube') return <span className={box}><span className="block h-2.5 w-2 rounded-[1px]" style={{ background: l.color }} /></span>
  return <span className={box}><span className="block h-2.5 w-3 rounded-[2px] opacity-85" style={{ background: l.color }} /></span>
}

/** The same view inside the platform (the new desktop layout): the page around it chooses the area and the layers. */
/** Wide screens inside the platform: where the Options, Water and Wind cards go (the platform's right column), and how to say which are wanted. */
export interface SlabSide {
  hosts: Record<'slab-options' | 'slab-water' | 'slab-wind', HTMLElement>
  show: (id: 'slab-options' | 'slab-water' | 'slab-wind', on: boolean) => void
}

export interface SlabEmbed {
  /** set on wide screens: the three cards open in the right column, not over the 3D view */
  side?: SlabSide
  /** "area=…" or "lat=…&lon=…&km=…", as the page's own address would have it */
  query: string
  onQuery: (query: string) => void
  /** back to the map */
  onBack: () => void
  /** the platform's layer switches: the ones this view can draw are drawn */
  layers: CityContextVisibility
  /** told which picture the ground shows (null: no view any more), so the platform's satellite and elevation ticks can say so */
  onGround?: (ground: string | null) => void
  /** the platform asking for another ground picture (a new object each time) */
  groundAsk?: { mode: 'aerial' | 'colours' } | null
}

/** The platform's strip of sources lies over this much of the bottom of a phone's 3D view, with a little to spare. */
const SOURCES_STRIP = 26
const SIDES = 'The sides of the slab are a drawing, not real rock.'

export default function AirScenePage({ embed }: { embed?: SlabEmbed }) {
  const box = useRef<HTMLDivElement>(null)
  const engine = useRef<AirSceneEngine | null>(null)
  const [urlParams, setUrlParams] = useSearchParams()
  const query = embed?.query
  const params = useMemo(() => (query != null ? new URLSearchParams(query) : urlParams), [query, urlParams])
  const setParams = (next: Record<string, string>) => (embed ? embed.onQuery(new URLSearchParams(next).toString()) : setUrlParams(next))
  const [more, setMore] = useState(false) // inside the platform: the rest of the 3D settings
  const heldSideways = () => typeof window !== 'undefined' && window.innerHeight < 500 && window.innerWidth > window.innerHeight * 1.25
  const [sideways, setSideways] = useState(heldSideways)
  useEffect(() => {
    const turned = () => setSideways(heldSideways())
    window.addEventListener('resize', turned)
    return () => window.removeEventListener('resize', turned)
  }, [])
  const inPlatform = embed != null
  useEffect(() => {
    const root = document.documentElement
    if (!(inPlatform && more && sideways) || root.dataset.vgLayout !== 'phone') return
    root.dataset.vgSlabOptions = '1' // the district panel waits, and the view takes its width
    return () => { delete root.dataset.vgSlabOptions }
  }, [inPlatform, more, sideways])
  // A phone's first 3D view: one line on the gestures (they are not written anywhere a finger would look), shown for a few seconds, once.
  const [gestureHint, setGestureHint] = useState(() => {
    if (!embed || !isPhone()) return false
    try { return localStorage.getItem('vg-3d-hint') !== '1' } catch { return true }
  })
  useEffect(() => {
    if (!gestureHint) return
    const t = window.setTimeout(() => { setGestureHint(false); try { localStorage.setItem('vg-3d-hint', '1') } catch { /* nothing to remember it in */ } }, 8000)
    return () => window.clearTimeout(t)
  }, [gestureHint])
  const [shared, setShared] = useState<Shared | null>(null)
  const [areas, setAreas] = useState<AreaInfo[]>([])
  const [data, setData] = useState<EngineData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [exag, setExag] = useState(DEFAULT_EXAGGERATION)
  const [ownLayers, setLayers] = useState<CityContextVisibility>({ ...allOff(), ...START_LAYERS })
  const platformLayers = embed?.layers
  const layers = useMemo(
    () => (platformLayers ? { ...allOff(), ...Object.fromEntries(DRAPE_KEYS.filter((k) => platformLayers[k]).map((k) => [k, true])) } : ownLayers),
    [platformLayers, ownLayers],
  )
  const [draping, setDraping] = useState(false)
  const [drapeNote, setDrapeNote] = useState<string | null>(null)
  const drape = useRef<LayerDrape | null>(null)
  const [command, setCommand] = useState('')
  const [reply, setReply] = useState<string | null>(null)
  const [legendOpen, setLegendOpen] = useState(false)
  const [landcover, setLandcover] = useState<Awaited<ReturnType<typeof loadLandcover>>>(null)
  const [sourcesOpen, setSourcesOpen] = useState(false)
  const [windOn, setWindOn] = useState(false) // "Wind flow": the regional wind as moving streaks (loaded the first time it is switched on)
  const [windSpeed, setWindSpeed] = useState(DEFAULT_WIND_SPEED) // how many times faster than the real wind the smoke drifts
  const [hours, setHours] = useState<Hour[]>([])
  const [idx, setIdx] = useState(0)
  const [weatherError, setWeatherError] = useState<string | null>(null)
  const [hover, setHover] = useState<Hover | null>(null)
  // The Esri picture to begin with, or height colours if the map was showing those.
  const [ground, setGround] = useState(embed?.layers.elevation && !params.get('no2') ? 'colours' : 'aerial')
  const [no2Year, setNo2Year] = useState(params.get('no2') ?? '') // '' = satellite NO2 not drawn
  const [groundNote, setGroundNote] = useState<string | null>(null)
  const [sheet, setSheet] = useState<'layers' | 'slab' | null>(null) // on a narrow screen only one card shows at a time
  const [followOn, setFollowOn] = useState(false) // "Follow water": a click on the ground traces the water from there
  const [waterBusy, setWaterBusy] = useState(false)
  const [waterResult, setWaterResult] = useState<WaterTrace | null>(null)
  // the platform's phone panel steps out of the way while a water or wind card is up (ViewControl.slabTool)
  const toolUp = inPlatform && (followOn || waterResult != null || windOn)
  useEffect(() => {
    if (!toolUp) return
    window.dispatchEvent(new CustomEvent('vg:slab-tool', { detail: true }))
    return () => { window.dispatchEvent(new CustomEvent('vg:slab-tool', { detail: false })) }
  }, [toolUp])
  // a phone with both tools on shows one card at a time: the tool chosen or used last (both pictures stay on the ground)
  const [frontCard, setFrontCard] = useState<'water' | 'wind'>('water')
  // a phone: the card can be put away to look at the terrain and the traced path while the tool stays on
  const [cardsHidden, setCardsHidden] = useState(false)
  const [explain, setExplain] = useState(false) // "Colours and method", under a water answer
  const [seenTools, setSeenTools] = useState({ followOn, windOn, waterResult })
  if (seenTools.followOn !== followOn || seenTools.windOn !== windOn || seenTools.waterResult !== waterResult) {
    setSeenTools({ followOn, windOn, waterResult })
    if (seenTools.windOn !== windOn || seenTools.followOn !== followOn) setCardsHidden(false)
    if (seenTools.waterResult !== waterResult) setExplain(false)
    if (seenTools.windOn !== windOn) setFrontCard(windOn ? 'wind' : 'water')
    else if (seenTools.followOn !== followOn) setFrontCard(followOn ? 'water' : 'wind')
    else if (waterResult) setFrontCard('water')
  }
  const [waterError, setWaterError] = useState<string | null>(null)
  const [hydroPct, setHydroPct] = useState<number | null>(null)

  const areaSlug = params.get('area') ?? 'dhanbad'
  const circ = parseCircle((k) => params.get(k))
  const cLat = circ?.lat
  const cLon = circ?.lon
  const cKm = circ?.km
  const shapeParam = params.get('shape')
  const area = useMemo((): AreaInfo | null => {
    if (areas.length === 0) return null
    if (cLat != null && cLon != null && cKm != null) return { name: 'Circle', slug: CIRCLE, circle: { lat: cLat, lon: cLon, km: cKm } }
    const drawn = parseShape(shapeParam)
    if (drawn) return { name: 'Drawn area', slug: CIRCLE, ring: drawn }
    return areas.find((x) => x.slug === areaSlug) ?? areas.find((x) => x.slug === 'dhanbad') ?? null
  }, [areas, areaSlug, cLat, cLon, cKm, shapeParam])
  const onGround = embed?.onGround
  useEffect(() => {
    onGround?.(ground)
    return () => onGround?.(null)
  }, [onGround, ground])
  // only a new request counts: one already answered must not come back when the view is opened again
  const answered = useRef(embed?.groundAsk)
  useEffect(() => {
    const ask = embed?.groundAsk
    if (!ask || ask === answered.current) return
    answered.current = ask
    setGround(ask.mode)
  }, [embed?.groundAsk])
  const no2Years = shared?.no2.years.map((y) => y.key) ?? []
  const no2On = no2Year !== '' && no2Years.includes(no2Year) && ground !== 'colours' // NO2 is drawn on a photograph only
  const no2Note = shared?.no2.years.find((y) => y.key === no2Year)?.note

  useEffect(() => {
    if (!embed) document.title = '3D slab · DISUM by Vayugati'
    Promise.all([loadShared(), getJson<AreaInfo[]>(`${SCENE}districts/index.json`)])
      .then(([sh, list]) => {
        setShared(sh)
        setAreas([{ name: 'Dhanbad–Jharia belt (detailed box)', slug: BELT }, ...list.map((d) => ({ name: d.name, slug: d.slug }))])
      })
      .catch(() => setError('The 3D ground files are not available right now. The map itself still works.'))
  }, [])

  useEffect(() => {
    if (!shared || !area) return
    let live = true
    setData(null)
    loadArea(shared, area)
      .then((d) => {
        if (live) setData(d)
      })
      .catch((e: unknown) => {
        if (live) setError(`The ground for this area could not be loaded right now.${e instanceof Error ? ` (${e.message})` : ''}`)
      })
    return () => {
      live = false
    }
  }, [shared, area])


  useEffect(() => {
    if (!data || !box.current) return
    try {
      engine.current = new AirSceneEngine(box.current, data, setHover)
    } catch {
      setError('This browser could not start the 3D view (WebGL is needed).')
      return
    }
    return () => {
      engine.current?.dispose()
      engine.current = null
    }
  }, [data])

  // Buildings and trees (trial): only where a district's squares have been prepared (ingest/scripts/jharkhand/slab_objects.py).
  // A small circle shows them from the start; a district or a large circle when asked, so the usual relief view stays as it is.
  const [available, setAvailable] = useState<ObjectSquares | null>(null)
  const [wantObjects, setWantObjects] = useState(false)
  const [showBuildings, setShowBuildings] = useState(true)
  const [showTrees, setShowTrees] = useState(true)
  const objects = wantObjects ? available : null
  const slug = area?.slug
  useEffect(() => {
    setAvailable(null)
    setWantObjects(false)
    if (!slug) return
    let live = true
    getJson<ObjectArea[]>(`${OBJECTS}objects/index.json`)
      .then(async (list) => {
        const hit = list.find((e) => (cLat == null || cLon == null ? e.name === slug : cLon >= e.bbox[0] && cLon <= e.bbox[2] && cLat >= e.bbox[1] && cLat <= e.bbox[3]))
        if (!hit) return
        const index = await getJson<ObjectSquares['index']>(`${OBJECTS}objects/${hit.squares}`)
        if (!live) return
        setAvailable({ index, base: `${OBJECTS}objects/${hit.squares.replace(/index\.json$/, '')}` })
        setWantObjects(cKm != null && cKm <= OBJECTS_AUTO_KM)
      })
      .catch(() => {}) // no prepared data: the slab is as before
    return () => { live = false }
  }, [slug, cLat, cLon, cKm])
  // with them on: true proportions (houses on stretched hills would mislead) and the aerial picture (the 10 m satellite picture
  // is only a blur beside houses); with them off again, what was there before
  const before = useRef<{ exag: number; ground: string } | null>(null)
  const on = objects != null
  useEffect(() => {
    if (on) {
      before.current = { exag, ground }
      setExag(1)
      setGround('aerial')
    } else if (before.current) {
      setExag(before.current.exag)
      setGround(before.current.ground)
      before.current = null
    }
  }, [on]) // eslint-disable-line react-hooks/exhaustive-deps -- only when they are turned on or off
  useEffect(() => {
    engine.current?.setObjects(objects)
  }, [objects, data])
  useEffect(() => {
    engine.current?.setObjectsVisible('buildings', showBuildings)
    engine.current?.setObjectsVisible('trees', showTrees)
  }, [showBuildings, showTrees, objects, data])

  // The slab's own 3D markers follow the matching map layers: mine cubes, monitor pins and town names. Everything else comes from the drape.
  useEffect(() => {
    const e = engine.current
    if (!e) return
    e.setVisible('mines', layers.coalmines)
    e.setVisible('monitors', layers.airmonitors)
    e.setVisible('wells', layers.watertests)
    e.setVisible('places', layers.places)
    e.setVisible('lines', false)
    e.setVisible('leases', false)
  }, [layers, data])
  useEffect(() => onHydroProgress((f) => setHydroPct(f < 1 ? Math.round(f * 100) : null)), [])
  useEffect(() => {
    setWaterResult(null) // a new area is a new engine: nothing of the old trace is drawn any more
    setWaterError(null)
  }, [data])
  /** Trace the water from a point on the ground and show the answer in the water card. */
  const runTrace = (e: AirSceneEngine, lng: number, lat: number) => {
    setFrontCard('water') // the answer to a tap is in the water card
    setCardsHidden(false) // a tap asks a question: its answer is shown
    setWaterError(null)
    setWaterBusy(true)
    traceWater(lng, lat, e.metresPerPixel())
      .then((r) => {
        if ('error' in r) {
          setWaterError(r.error)
          return
        }
        e.setWater({ start: r.start, path: r.path, flat: r.flat, overlay: paintCatchment(r.catchment, e.box()) })
        setWaterResult(r)
      })
      .catch(() => setWaterError('The water flow data could not be loaded.'))
      .finally(() => setWaterBusy(false))
  }
  // Opened from the map's "Where does water from here go?" (?water=1 with the circle's centre): Water is switched on and traced from the middle, once per area
  const autoTraced = useRef('')
  useEffect(() => {
    const e = engine.current
    if (!e || !data || params.get('water') !== '1' || cLat == null || cLon == null) return
    const key = `${cLat},${cLon},${cKm}`
    if (autoTraced.current === key) return
    autoTraced.current = key
    setFollowOn(true)
    runTrace(e, cLon, cLat)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data])
  useEffect(() => {
    const e = engine.current
    if (!e) return
    if (!followOn) {
      e.setPicking(null)
      return
    }
    e.setPicking(({ lng, lat }) => runTrace(e, lng, lat))
    return () => e.setPicking(null)
  }, [followOn, data])
  // The water of the whole district, asked for on the map's water card: shown here too (only for the district this model is of)
  useEffect(() => {
    const e = engine.current
    if (!e || !embed) return
    return subscribeRegionWater((d) => {
      const mine = d != null && query === `area=${districtSlug(d.name)}`
      e.setRegionWater(mine ? d : null)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, query])
  const clearWater = () => {
    engine.current?.setWater(null)
    setWaterResult(null)
    setWaterError(null)
  }
  useEffect(() => engine.current?.setExaggeration(exag), [exag, data])
  useEffect(() => {
    const e = engine.current
    if (!e) return
    let live = true
    e.setGround(ground, no2On ? no2Year : null)
      .then(() => {
        if (live) setGroundNote(null)
      })
      .catch(() => {
        if (!live) return
        setGroundNote('The satellite picture could not be loaded.')
        void e.setGround('colours')
      })
    return () => {
      live = false
    }
  }, [ground, no2On, no2Year, data])

  useEffect(() => {
    if (!layers.landcover || landcover) return
    let live = true
    loadLandcover('/city-packs/jharkhand').then((m) => live && setLandcover(m))
    return () => {
      live = false
    }
  }, [layers.landcover, landcover])
  const toggleLayer = (k: CityContextLayerKey) => setLayers((v) => ({ ...v, [k]: !v[k] }))

  // The platform's data layers: drawn top-down by a hidden copy of the map, then laid over the ground (lib/airSceneDrape.ts).
  useEffect(() => {
    if (!data) return
    const d = new LayerDrape(data.imagery.bbox, '/city-packs/jharkhand')
    drape.current = d
    return () => {
      d.dispose()
      drape.current = null
      engine.current?.setDrape(null)
    }
  }, [data])
  useEffect(() => {
    const d = drape.current
    if (!d || !data) return
    if (!DRAPE_KEYS.some((k) => layers[k])) {
      engine.current?.setDrape(null)
      setDrapeNote(null)
      return
    }
    let live = true
    setDraping(true)
    const t = setTimeout(() => {
      d.render(layers)
        .then((c) => {
          if (!live) return
          engine.current?.setDrape(c)
          setDrapeNote(c ? null : 'The layers could not be drawn.')
        })
        .catch(() => live && setDrapeNote('The layers could not be drawn.'))
        .finally(() => live && setDraping(false))
    }, 250)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [layers, data])

  // Wind flow: the weather is asked for the first time it is switched on (one request for the middle of the area).
  const centre = data ? { lat: (data.grid.meta.south + data.grid.meta.north) / 2, lon: (data.grid.meta.west + data.grid.meta.east) / 2 } : null
  const lat = centre?.lat
  const lon = centre?.lon
  useEffect(() => {
    setHours([])
    setWeatherError(null)
  }, [lat, lon])
  useEffect(() => {
    if (!windOn || hours.length > 0 || lat == null || lon == null) return
    let live = true
    setWeatherError(null)
    getJson<{ hourly: Parameters<typeof parseHourly>[0] }>(weatherUrl(lat, lon))
      .then((w) => {
        if (!live) return
        const hs = parseHourly(w.hourly)
        setHours(hs)
        setIdx(nowIndex(hs, nowInIndia()))
      })
      .catch((e: unknown) => live && setWeatherError(e instanceof Error ? e.message : 'Could not load the weather'))
    return () => {
      live = false
    }
  }, [windOn, hours.length, lat, lon])
  useEffect(() => {
    engine.current?.setVisible('wind', windOn)
    engine.current?.setHour(windOn ? hours[idx] ?? null : null)
  }, [windOn, hours, idx, data])
  useEffect(() => {
    engine.current?.setWindSpeed(windSpeed)
  }, [windSpeed, data])
  const wind = hours[idx]

  /** A new radius for the circle that is open (kept between the smallest and largest allowed; the same centre). */
  const setRadius = (v: number) => {
    const c = area?.circle
    if (!c || !Number.isFinite(v)) return
    const km = Math.min(CIRCLE_MAX_KM, Math.max(CIRCLE_MIN_KM, Math.round(v * 10) / 10))
    if (km === c.km) return
    setError(null)
    setParams({ lat: String(c.lat), lon: String(c.lon), km: String(km) })
  }

  const credits = [...slabSources({ layers, ground: ground, no2Year: no2On ? no2Year : null, windOn, traced: waterResult != null }), ...(objects ? [...objects.index.sources, `${AERIAL_CREDIT}: roof colours`] : [])].join('; ')

  const townList = useMemo(
    () =>
      (shared?.places.features ?? [])
        .filter((f) => f.properties.kind === 'city' || f.properties.kind === 'town')
        .map((f) => ({ name: String(f.properties.name), lng: (f.geometry.coordinates as LonLat)[0], lat: (f.geometry.coordinates as LonLat)[1], pop: Number(f.properties.pop) || 0 })),
    [shared],
  )

  /** The command bar: typed words turned into the same changes the panels make (lib/airSceneCommands.ts; a fixed set of words, it never guesses). */
  const runCommand = (text: string) => {
    if (!text.trim()) return
    const { actions, unknown } = parseCommand(text, { areas, years: YEARS, places: townList, no2Years })
    const notes: string[] = []
    for (const a of actions) {
      if (a.type === 'area') {
        setError(null)
        setParams({ area: a.slug })
      } else if (a.type === 'circle') {
        setError(null)
        setParams({ lat: String(a.lat), lon: String(a.lon), km: String(a.km) })
      } else if (a.type === 'ground') {
        setGround(a.mode)
      } else if (a.type === 'no2') {
        if (a.year && !no2Years.includes(a.year)) notes.push(`No NO₂ picture for ${a.year}`)
        else setNo2Year(a.year ?? '')
      } else if (a.type === 'layer') setLayers((v) => ({ ...v, [a.key]: a.on }))
      else if (a.type === 'layers_off') setLayers(allOff())
      else if (a.type === 'stretch') setExag(a.value)
      else if (a.type === 'wind') setWindOn(a.on)
      else if (a.type === 'follow') setFollowOn(a.on)
      else if (a.type === 'reset') engine.current?.resetView()
    }
    const done = describe(actions)
    const missed = unknown.length ? `I did not understand: ${unknown.map((u) => `“${u}”`).join(', ')}. ${COMMAND_HELP}` : ''
    setReply([done, ...notes, missed].filter(Boolean).join('. ') || COMMAND_HELP)
    setCommand('')
  }

  const onCount = DRAPE_KEYS.filter((k) => layers[k]).length
  const legend = slabLegend({
    layers,
    keys: DRAPE_KEYS,
    landcover: landcover?.classes ?? null,
    ground: ground,
    no2Year: no2On ? no2Year : null,
    windOn,
    traced: waterResult != null,
    timeScale: windSpeed,
  })
  if (objects) {
    legend.push({ title: 'Buildings and trees (estimates)', items: [
      { shape: 'area', color: '#f1ead9', label: 'Building: plain block from its outline and estimated height' },
      { shape: 'area', color: '#8d867b', label: 'Building with no height known (drawn flat)' },
      { shape: 'dot', color: '#2f6b2f', label: 'Tree canopy, 3 m or taller' },
    ] })
  }
  const glass = 'rounded-lg bg-white/70 p-1.5 shadow-[0_6px_6px_rgba(0,0,0,0.2),0_0_20px_rgba(0,0,0,0.1)] backdrop-blur-lg'
  const subHead = 'text-[10px] font-semibold uppercase tracking-widest text-slate-500'

  const narrow = embed != null && typeof document !== 'undefined' && document.documentElement.dataset.vgLayout === 'phone'
  const waterCard = followOn || waterResult != null
  const side = !narrow ? embed?.side : undefined // wide screens: the cards open in the platform's right column
  const twoCards = narrow && waterCard && windOn
  const cardHead = (title: 'Water' | 'Wind') => {
    const name = side ? <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">{title}</p> : <p className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: MUTED }}>{title}</p>
    if (!narrow) return <div className="mb-1">{name}</div>
    // the buttons' 44 px tap areas reach into the card's padding, so the heading takes little more height than the name alone
    const act = 'focus-ring -my-2.5 min-h-11 px-1 text-sm font-semibold text-accent-700'
    return (
      <div className="mb-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-3">
        {name}
        <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-3">
          {twoCards && <button type="button" data-slab-other className={act} onClick={() => setFrontCard(title === 'Water' ? 'wind' : 'water')}>{title === 'Water' ? 'Show wind card' : 'Show water card'}</button>}
          <button type="button" data-slab-hide className={act} onClick={() => setCardsHidden(true)}>Hide card</button>
        </div>
      </div>
    )
  }
  const waterColours = `Blue wash: the part of that area inside this slab (the rest lies outside it). Dark line with moving dashes: the way the water goes downhill.${waterResult && waterResult.flat.length > 0 ? ' Amber: very flat ground, where the direction is less certain.' : ''}`
  const waterMethod = 'A terrain-based estimate (90 m flow grid from FABDEM; river names India-WRIS). It does not know dams, canals or drains, and does not show how much falls or whether it floods.'
  const waterBlock = (
    <>
          {cardHead('Water')}
          {/* inside the platform the toolbar's "Water" button is the switch: the card does not repeat it */}
          {!embed && <PanelButton
            aria-pressed={followOn}
            className={`w-full ${followOn ? '!border-accent-500 !bg-accent-500 !text-white hover:!bg-accent-600' : ''}`}
            onClick={() => setFollowOn(!followOn)}
          >
            {followOn ? 'Click the ground to trace the water' : 'Follow water'}
          </PanelButton>}
          {waterBusy && <p className="mt-1.5 text-[11px]" style={{ color: MUTED }}>{hydroPct != null ? `Loading the flow data (about 10 MB the first time): ${hydroPct}%` : 'Tracing the water…'}</p>}
          {waterError && <p className="mt-1.5 text-[11px] text-red-700">{waterError}</p>}
          {!waterResult && !waterBusy && !waterError && (
            <p className={`mt-1.5  leading-snug ${narrow ? 'text-sm' : 'text-[11px]'}`} style={{ color: MUTED }}>
              {narrow && followOn ? 'Tap the terrain to show where water comes from and flows next.' : followOn ? `${isPhone() ? 'Tap' : 'Click'} a point inside the area: its upstream area is shaded and the path the water takes downhill is drawn.` : `Switch it on, then ${narrow || isPhone() ? 'tap' : 'click'} the ground inside this area.`}
            </p>
          )}
          {waterResult && (
            <div className="mt-2 text-xs leading-snug">
              <p className="font-semibold">{waterResult.nearRiver ? `On the ${waterResult.nearRiver}` : 'Not on a mapped river'}</p>
              {waterResult.areaKm2 < 0.1 ? (
                <p className="mt-1">{narrow ? 'Almost nothing drains here: a ridge or high ground. The line shows where water would run. Tap lower down or beside a stream.' : 'Almost nothing drains into this point: it is on a ridge or high ground. The line shows where water falling here would run. Click lower down, or next to a stream, to see an area.'}</p>
              ) : (
                <p className="mt-1">
                  Water from {waterResult.areaIsLowerBound ? 'at least ' : 'about '}
                  <b>{waterResult.areaKm2 < 1 ? waterResult.areaKm2.toFixed(2) : waterResult.areaKm2 < 10 ? waterResult.areaKm2.toFixed(1) : Math.round(waterResult.areaKm2).toLocaleString('en-IN')} km²</b> reaches this point.
                </p>
              )}
              {waterResult.rivers.length > 0 && <p className="mt-1">Downstream it runs along: {waterResult.rivers.join(', then ')}.</p>}
              {waterResult.areaKm2 >= 0.1 || waterResult.path.length > 2 ? <WaterUseSlab trace={waterResult} polygons={data?.polygons ?? null} base={PACK.replace(/\/$/, '')} /> : null}
              {waterResult.snapped && <p className="mt-1" style={{ color: MUTED }}>Your {narrow || isPhone() ? 'tap' : 'click'} was moved onto the stream next to it.</p>}
              {narrow ? (
                <>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <button type="button" data-slab-explain aria-expanded={explain} className="focus-ring min-h-11 text-left text-sm font-semibold text-accent-700" onClick={() => setExplain(!explain)}>{explain ? '▾' : '▸'} Colours and method</button>
                    <PanelButton className="shrink-0 px-4" onClick={clearWater}>Clear</PanelButton>
                  </div>
                  {explain && <p style={{ color: MUTED }}>{waterColours}</p>}
                  {explain && <p className="mt-1.5" style={{ color: MUTED }}>{waterMethod} {SIDES}</p>}
                </>
              ) : (
                <>
                  <p className="mt-1.5" style={{ color: MUTED }}>{waterColours}</p>
                  <PanelButton className="mt-2 w-full" onClick={clearWater}>Clear</PanelButton>
                </>
              )}
            </div>
          )}
          {!narrow ? (
            <p className="mt-2 text-[10px] leading-snug" style={{ color: MUTED }}>{waterMethod}</p>
          ) : !waterResult && (
            <details className="mt-1">
              <summary className="focus-ring cursor-pointer py-3 text-sm font-semibold text-accent-700">How this works, and what it leaves out</summary>
              <p className="text-xs leading-snug" style={{ color: MUTED }}>{waterMethod} {SIDES}</p>
            </details>
          )}
    </>
  )
  const windNote = `A regional weather model (Open-Meteo): one value for the whole area, not adjusted for the hills. ${windSpeed === 1 ? 'The smoke drifts at the speed of that wind, so across a wide area it hardly seems to move.' : `The smoke drifts about ${windSpeed} times faster than the real wind.`}`
  const windBlock = (
    <>
            {cardHead('Wind')}
            {!embed && <PanelButton
              aria-pressed={windOn}
              className={`w-full ${windOn ? '!border-accent-500 !bg-accent-500 !text-white hover:!bg-accent-600' : ''}`}
              onClick={() => setWindOn(!windOn)}
            >
              {windOn ? 'Wind flow on' : 'Show wind flow'}
            </PanelButton>}
            {windOn && !wind && <p className="mt-1.5 text-[11px]" style={{ color: MUTED }}>{weatherError ? `Weather could not be loaded (${weatherError}).` : 'Loading the weather…'}</p>}
            {windOn && wind && (
              <div className="mt-2">
                <div className="flex items-center gap-3 text-xs leading-snug">
                  <WindArrow from={wind.dir10} size={30} />
                  <div>
                    <p><b className="tabular-nums">{wind.speed10.toFixed(1)} m/s</b> from {compassName(wind.dir10)} <span style={{ color: MUTED }}>near the ground</span></p>
                    <p><b className="tabular-nums">{wind.speed100.toFixed(1)} m/s</b> from {compassName(wind.dir100)} <span style={{ color: MUTED }}>at 100 m</span></p>
                  </div>
                </div>
                <input aria-label="Hour" className="mt-2 block w-full" style={{ accentColor: ACCENT }} type="range" min={0} max={hours.length - 1} value={idx} onChange={(e) => setIdx(Number(e.target.value))} />
                <p className="flex justify-between text-[11px] tabular-nums" style={{ color: MUTED }}>
                  <span>{hourLabel(hours[0].time)}</span>
                  <b style={{ color: INK }}>{hourLabel(wind.time)}</b>
                  <span>{hourLabel(hours[hours.length - 1].time)}</span>
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <span className="text-[11px]" style={{ color: MUTED }}>Smoke speed</span>
                  <div role="group" aria-label="Smoke speed" className="flex flex-1 divide-x divide-slate-300 overflow-hidden rounded-md border border-slate-300">
                    {WIND_SPEEDS.map((times) => (
                      <button
                        key={times}
                        type="button"
                        aria-pressed={windSpeed === times}
                        onClick={() => setWindSpeed(times)}
                        className={`focus-ring flex-1 text-xs font-semibold tabular-nums ${narrow ? 'min-h-11' : 'min-h-8'} ${windSpeed === times ? 'bg-accent-500 text-white' : 'bg-white text-slate-700 hover:bg-slate-50'}`}
                      >
                        {times}×
                      </button>
                    ))}
                  </div>
                </div>
                {narrow ? (
                  <details>
                    <summary className="focus-ring cursor-pointer py-3 text-sm font-semibold text-accent-700">About this wind</summary>
                    <p className="text-xs leading-snug" style={{ color: MUTED }}>{windNote} {SIDES}</p>
                  </details>
                ) : <p className="mt-1.5 text-[10px] leading-snug" style={{ color: MUTED }}>{windNote}</p>}
              </div>
            )}
    </>
  )
  const no2Block = (
    <>
          <label className="mt-2 block text-xs" style={{ color: MUTED }}>
            Satellite NO₂ on the ground
            <select
              aria-label="Satellite NO2"
              className="mt-1 block w-full focus-ring rounded-lg bg-white px-2 py-1.5 text-sm disabled:opacity-50"
              style={{ border: `1px solid ${RULE}`, color: INK }}
              value={no2Year}
              disabled={ground === 'colours'}
              onChange={(e) => setNo2Year(e.target.value)}
            >
              <option value="">Off</option>
              {no2Years.slice().reverse().map((y) => (
                <option key={y} value={y}>{`Yearly mean, ${y}`}</option>
              ))}
            </select>
          </label>
          {ground === 'colours' && <p className="mt-1 text-[11px]" style={{ color: MUTED }}>Choose a satellite picture to draw NO₂ on it.</p>}
          {no2On && (
            <div className="mt-2 text-[11px] leading-snug" style={{ color: MUTED }}>
              <div className="h-2.5 w-full rounded-sm" style={{ background: 'linear-gradient(to right, black, blue, purple, cyan, green, yellow, red)', border: `1px solid ${RULE}` }} />
              <p className="flex justify-between tabular-nums"><span>0</span><span>100</span><span>200 µmol/m²</span></p>
              <p className="mt-1">
                <b style={{ color: INK }}>NO₂ in the whole column of air</b>, a mean over the clear days of {no2Year}, seen from the Sentinel-5P satellite. Its pixels are about 5 km across, so nothing smaller than that can be told apart.
                It is not air at street level and not PM2.5. The colours are drawn over the photograph, so they look a little lighter than the scale; black adds nothing. {no2Note ?? ''}
              </p>
            </div>
          )}
    </>
  )
  const radiusBlock = (
    <>
          {area?.circle ? (
            <div className="mt-2 text-xs" style={{ color: MUTED }}>
              <label className="flex items-center gap-2">
                Radius
                <input
                  key={`n-${area.circle.km}`}
                  aria-label="Circle radius in km"
                  type="number"
                  min={CIRCLE_MIN_KM}
                  max={CIRCLE_MAX_KM}
                  step={0.5}
                  defaultValue={area.circle.km}
                  className="focus-ring w-20 rounded-lg bg-white px-2 py-1 text-sm"
                  style={{ border: `1px solid ${RULE}`, color: INK }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur()
                  }}
                  onBlur={(e) => setRadius(Number(e.currentTarget.value))}
                />
                km
              </label>
              <input
                key={`r-${area.circle.km}`}
                aria-label="Circle radius slider"
                className="mt-1 block w-full"
                style={{ accentColor: ACCENT }}
                type="range"
                min={CIRCLE_MIN_KM}
                max={CIRCLE_MAX_KM}
                step={0.5}
                defaultValue={area.circle.km}
                onPointerUp={(e) => setRadius(Number(e.currentTarget.value))}
                onKeyUp={(e) => setRadius(Number(e.currentTarget.value))}
              />
              <span className="mt-1 block text-[11px]">Any size from {CIRCLE_MIN_KM} to {CIRCLE_MAX_KM} km: type it or move the slider.</span>
            </div>
          ) : (
            embed || area?.ring ? null : <p className="mt-1 text-[11px]" style={{ color: MUTED }}>Cut to its real outline. For a round piece of any size, use the circle tool on the main map.</p>
          )}
    </>
  )
  const objectsBlock = (
    <>
          {available && (
            // near the top, where it is seen without scrolling the panel
            <div className="mt-3 rounded-lg p-2.5" style={{ border: `1px solid ${ACCENT}` }}>
              <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={wantObjects} onChange={(e) => setWantObjects(e.target.checked)} style={{ accentColor: ACCENT }} /> Show buildings and trees (beta)</label>
              {!(cKm != null && cKm <= OBJECTS_AUTO_KM) && <p className="ml-6 text-[11px]" style={{ color: MUTED }}>Zoom in close to see them.</p>}
              {objects && (
                <>
                  <div className="ml-6 mt-1.5 flex gap-4 text-xs">
                    <label className="flex items-center gap-1.5"><input type="checkbox" checked={showBuildings} onChange={(e) => setShowBuildings(e.target.checked)} style={{ accentColor: ACCENT }} /> Buildings</label>
                    <label className="flex items-center gap-1.5"><input type="checkbox" checked={showTrees} onChange={(e) => setShowTrees(e.target.checked)} style={{ accentColor: ACCENT }} /> Tree canopy</label>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-snug" style={{ color: MUTED }}>Computer estimates from satellite pictures, not surveyed. Buildings are plain blocks from each outline and estimated height; roof colour is read from the aerial picture. Trees are plain broadleaf shapes where there is canopy; in thick canopy one wider shape stands for four.</p>
                </>
              )}
            </div>
          )}
    </>
  )
  // on a phone the bar holds only what fits on one line; the height of the hills and "Reset" are under More
  const barButton = 'focus-ring h-8 shrink-0 whitespace-nowrap rounded-md border px-2 text-xs font-semibold'
  const barToggle = (on: boolean) => `${barButton} ${on ? 'border-accent-500 bg-accent-50 text-accent-700' : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'}`
  const panel = 'pointer-events-auto w-72 rounded-lg bg-white/95 p-2.5 text-slate-800 shadow-card ring-1 ring-ink-900/5'
  const hills = (
        <label className="flex shrink-0 items-center gap-1 px-1 font-semibold">
          <span className="w-14 tabular-nums">{`Hills ×${exag}`}</span>
          <input aria-label="Vertical stretch of the terrain" className="w-14" style={{ accentColor: ACCENT }} type="range" min={1} max={8} step={0.5} value={exag} onChange={(e) => setExag(Number(e.target.value))} />
        </label>
  )
  /** Inside the platform: one bar over the view instead of the page's own panels. */
  // a phone held sideways has no height for a card under the bar: the settings stand at the right, the full height of the view, and the
  // district panel waits (index.css, data-vg-slab-options)
  const sideOptions = narrow && more && sideways
  // a phone with the water or wind card up has little height: the Legend button leaves the corner under the card for the row above it, and
  // the card takes what is left (it scrolls inside)
  const cardUp = narrow && (followOn || waterResult != null || windOn)
  // sideways, the card is narrow and may be as tall as the view allows, leaving the ground the space beside it
  const toolPanel = !narrow ? panel : `${sideways ? panel.replace('w-72', 'w-44') : `${panel} max-h-[34svh]`} min-h-0 overflow-y-auto overscroll-contain`
  const optionsBody = (
    <>
            {/* the controls first: a short screen shows only the top of this card, and the long notes can wait */}
            <div className="grid grid-cols-3 gap-1">
              <PanelButton aria-label="Zoom in" title="Zoom in" onClick={() => engine.current?.zoomBy(0.65)}>+</PanelButton>
              <PanelButton aria-label="Zoom out" title="Zoom out" onClick={() => engine.current?.zoomBy(1.55)}>−</PanelButton>
              <PanelButton title="Look straight down" onClick={() => engine.current?.topView()}>Top</PanelButton>
            </div>
            {narrow && <div className="mt-2 flex items-center justify-between gap-2 text-xs">{hills}<PanelButton title="Back to the starting view" onClick={() => engine.current?.resetView()}>Reset</PanelButton></div>}
            <p className="mt-2 text-xs leading-snug" style={{ color: MUTED }}>{narrow || isPhone() ? 'Drag to move · pinch to zoom · two fingers up or down to tilt' : 'Drag to move · scroll to zoom · right-drag, or Ctrl-drag, to turn and tilt'}</p>
{radiusBlock}
            {objectsBlock}
            {no2Block}
            <p className="mt-2 text-[11px] leading-snug" style={{ color: MUTED }}>
              {area?.circle ? `A circle of ${area.circle.km} km radius around the chosen point; not an administrative boundary.` : area?.ring ? 'The outline you drew; not an administrative boundary.' : 'The district edge from the Vayu Gati map layer.'}
              {' '}Ground shape: FABDEM, from radar flown 2011–2015, shown at about {data?.grid.meta.cellM ?? 60} m. Nothing is shown below the ground.
            </p>
    </>
  )
  const optionsHead = (
    <div className="mb-1.5 flex items-center justify-between gap-2">
      <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">Options</p>
      <button type="button" onClick={() => setMore(false)} className="focus-ring rounded px-1.5 py-0.5 text-[11px] font-semibold text-accent-700 hover:bg-accent-50">Close</button>
    </div>
  )
  const bar = (
    <>
    <div className={`pointer-events-none absolute inset-x-8 top-3 z-20 flex flex-col items-start gap-2 ${cardUp ? 'max-h-[calc(100%-2.75rem)]' : 'max-h-[calc(100%-6.5rem)]'}`}>
      <div role="toolbar" aria-label="3D settings" className="pointer-events-auto flex max-w-full shrink-0 items-center gap-1 overflow-x-auto whitespace-nowrap rounded-lg bg-white/95 p-1.5 text-xs text-slate-800 shadow-card ring-1 ring-ink-900/5">
        <select aria-label="Ground picture" className="focus-ring h-8 w-32 min-w-[6rem] shrink rounded-md border border-slate-300 bg-white px-1.5 text-xs font-semibold" value={ground}
          onChange={(e) => setGround(e.target.value)}>
          <option value="aerial">Aerial picture</option>
          {YEARS.slice().reverse().map((y) => <option key={y} value={y}>{`Satellite, ${y}`}</option>)}
          <option value="colours">Colours by height</option>
        </select>
        {!narrow && hills}
        <button type="button" aria-pressed={followOn} className={barToggle(followOn)} title="Follow water: then click the ground to see where it runs" onClick={() => setFollowOn(!followOn)}>Water</button>
        <button type="button" aria-pressed={windOn} className={barToggle(windOn)} onClick={() => setWindOn(!windOn)}>Wind</button>
        {!narrow && <button type="button" title="Back to the starting view" className={barToggle(false)} onClick={() => engine.current?.resetView()}>Reset</button>}
        <button type="button" aria-expanded={more} className={barToggle(more)} onClick={() => { setLegendOpen(false); setMore(!more) }}>Options</button>
      </div>
      <div data-slab-backrow className={`flex max-w-full shrink-0 items-center gap-2 ${cardUp ? 'flex-wrap pr-20' : ''}`}>
        <button type="button" onClick={() => embed?.onBack()} className={`pointer-events-auto shadow-card ${barToggle(false)}`}>← Back to map</button>
        {cardUp && cardsHidden && <button type="button" data-slab-show onClick={() => setCardsHidden(false)} className={`pointer-events-auto shadow-card ${barToggle(false)}`}>{(twoCards ? frontCard === 'wind' : !waterCard) ? 'Show wind card' : 'Show water card'}</button>}
        {(area?.circle || area?.ring) && data && <p className="pointer-events-auto truncate rounded-md bg-white/95 px-2.5 py-1 text-xs font-bold text-slate-800 shadow-card">{data.name}</p>}
      </div>
      {(draping || drapeNote) && <p className="pointer-events-auto rounded-md bg-white/95 px-2.5 py-1 text-[11px] text-slate-700 shadow-card">{drapeNote ?? 'Drawing the layers…'}</p>}
      {groundNote && <p className="pointer-events-auto rounded-md bg-white/95 px-2.5 py-1 text-[11px] text-amber-700 shadow-card">{groundNote}</p>}
      {/* the legend opens over this corner: the cards wait while it is up */}
      <div className={`flex min-h-0 flex-col items-start gap-2 overflow-y-auto ${legendOpen ? 'hidden' : ''}`}>
        {more && !sideOptions && !side && (
          <div className={`${panel} ${narrow ? 'max-h-[40svh] overflow-y-auto overscroll-contain' : ''}`}>{optionsBody}</div>
        )}
        {/* a phone: these cards are capped so the ground they describe stays in view */}
        {!side && !(narrow && cardsHidden) && waterCard && (!twoCards || frontCard === 'water') && <div data-slab-card className={toolPanel}>{waterBlock}</div>}
        {!side && !(narrow && cardsHidden) && windOn && (!twoCards || frontCard === 'wind') && <div data-slab-card className={toolPanel}>{windBlock}</div>}
      </div>
    </div>
    {sideOptions && (
      <div data-slab-options className="absolute bottom-2 right-2 top-2 z-30 w-72 overflow-y-auto overscroll-contain rounded-lg bg-white/95 p-2.5 text-slate-800 shadow-card ring-1 ring-ink-900/5">
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="text-sm font-bold">Options</p>
          <button type="button" onClick={() => setMore(false)} className="focus-ring min-h-11 px-2 text-sm font-semibold text-accent-700">Close</button>
        </div>
        {optionsBody}
      </div>
    )}
    </>
  )

  // wide screens: the cards are in the platform's right column, shown while they are wanted
  useEffect(() => {
    if (!side) return
    side.show('slab-options', more)
    side.show('slab-water', waterCard)
    side.show('slab-wind', windOn)
  }, [side, more, waterCard, windOn])
  useEffect(() => {
    if (!side) return
    return () => { side.show('slab-options', false); side.show('slab-water', false); side.show('slab-wind', false) }
  }, [side])
  const sideCards = side && (
    <>
      {createPortal(<>{optionsHead}{optionsBody}</>, side.hosts['slab-options'])}
      {createPortal(waterBlock, side.hosts['slab-water'])}
      {createPortal(windBlock, side.hosts['slab-wind'])}
    </>
  )

  // a phone: tell the 3D view which parts of it nothing lies over, so the terrain is shown there while a water or wind card is up
  const framed = useRef<{ engine: AirSceneEngine | null; key: string }>({ engine: null, key: '' })
  useEffect(() => {
    const view = box.current
    const page = view?.parentElement
    if (!view || !page || !narrow) return
    const measure = () => {
      const e = engine.current
      if (!e) return
      const v = view.getBoundingClientRect()
      const row = page.querySelector('[data-slab-backrow]')?.getBoundingClientRect()
      const card = page.querySelector('[data-slab-card]')?.getBoundingClientRect()
      let free: ViewBox[] = []
      if (cardUp && row && v.height > 0) {
        const top = row.bottom - v.top + 6
        const bottom = v.height - SOURCES_STRIP
        const part = (x: number, y: number): ViewBox => ({ x, y, w: v.width - x - 8, h: bottom - y })
        const shown = card && card.height > 0 ? card : null
        free = (shown ? [part(8, shown.bottom - v.top + 6), part(shown.right - v.left + 6, top)] : [part(8, top)]).filter((b) => b.w >= 80 && b.h >= 40)
        if (free.length === 0) free = [part(8, top)]
      }
      const key = JSON.stringify(free.map((b) => [b.x, b.y, b.w, b.h].map(Math.round)))
      if (framed.current.engine === e && framed.current.key === key) return
      framed.current = { engine: e, key }
      e.setClearArea(free)
    }
    const watch = new ResizeObserver(measure)
    for (const n of [view, page.querySelector('[data-slab-card]'), page.querySelector('[data-slab-backrow]')]) if (n) watch.observe(n)
    measure()
    return () => watch.disconnect()
  }) // after every change of the page: cards come, go and change height

  return (
    <div
      // with buildings and trees on screen the frosted panels are made solid: blurring what is behind them on every frame costs too much
      data-slab={embed ? 'embedded' : 'page'}
      className={`relative ${embed ? 'h-full w-full select-none' : 'h-screen w-screen'} overflow-hidden bg-[#09111b] text-slate-100 ${objects || isPhone() ? 'slab-solid' : ''}`}
      style={{ background: 'radial-gradient(ellipse at 50% 40%, #1a3a57 0%, #0e2236 40%, #070e18 100%)' }}
    >
      <div ref={box} data-fit={embed ? 'narrow' : undefined} className="absolute inset-0" />

      {/* a phone with water or wind on leaves the ground what room there is: the same words are then under the card's own method */}
      {embed && data && !cardUp && <p className="pointer-events-none absolute bottom-14 right-3 z-10 rounded bg-slate-950/60 px-2 py-1 text-[11px] text-slate-200">Sides are a drawing, not real rock</p>}

      {embed && gestureHint && (
        <p role="note" className="pointer-events-none absolute inset-x-3 bottom-3 z-20 rounded-md bg-white/95 px-3 py-2 text-sm font-medium text-slate-800 shadow-card">
          Drag to move, pinch to zoom, two fingers up or down to tilt.
        </p>
      )}
      {embed ? <>{bar}{sideCards}</> : (
      <>
      <div className="absolute left-3 right-3 top-3 z-20 flex gap-2 min-[900px]:hidden">
        {([['layers', 'Layers'], ['slab', `3D slab`]] as const).map(([k, label]) => (
          <button
            key={k}
            type="button"
            aria-pressed={sheet === k}
            className="focus-ring flex-1 rounded-full px-3 py-2 text-xs font-semibold shadow-card ring-1 ring-ink-900/5"
            style={sheet === k ? { background: ACCENT, color: '#fff' } : { ...cardStyle }}
            onClick={() => setSheet(sheet === k ? null : k)}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Map layers: the same card as on the overview map (groups, counts, defaults / all off). */}
      <div className={`absolute left-3 top-3 z-10 max-h-[calc(100vh-4.5rem)] w-[min(18.5rem,calc(100vw-1.5rem))] overflow-y-auto max-[899px]:top-14 max-[899px]:max-h-[calc(100vh-9rem)] ${sheet === 'layers' ? '' : 'max-[899px]:hidden'} ${glass}`}>
        <details open className="rounded-lg border border-slate-200 bg-white text-xs text-slate-700">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-2.5 py-1.5">
            <span className={subHead}>Map layers</span>
            <span className="text-[11px] font-semibold tabular-nums text-slate-700">{onCount} of {DRAPE_KEYS.length} on</span>
          </summary>
          <div className="border-t border-slate-200">
            <div className="flex items-center justify-end gap-3 px-2.5 py-1 text-[11px]">
              <button type="button" className="focus-ring rounded px-1.5 py-1.5 font-medium text-accent-600 hover:underline" onClick={() => setLayers({ ...allOff(), ...START_LAYERS })}>Defaults</button>
              <button type="button" className="focus-ring rounded px-1.5 py-1.5 font-medium text-accent-600 hover:underline" onClick={() => setLayers(allOff())}>All off</button>
            </div>
            {DRAPE_GROUPS.map((g) => {
              const onKeys = g.keys.filter((k) => layers[k])
              return (
                <details key={g.label} className="group border-t border-slate-100">
                  <summary className="flex cursor-pointer list-none items-center gap-2 px-2.5 py-1.5 hover:bg-slate-50">
                    <span className="text-[9px] text-slate-400 transition-transform group-open:rotate-90">▶</span>
                    <span className="text-xs font-semibold text-slate-800">{g.label}</span>
                    <span className="ml-auto flex items-center gap-0.5">
                      {onKeys.map((k) => <span key={k} className="h-2 w-2 rounded-sm" style={{ background: CONTEXT_SWATCH[k] }} />)}
                    </span>
                    <span className="w-9 text-right text-[10px] tabular-nums text-slate-400">{onKeys.length}/{g.keys.length}</span>
                  </summary>
                  <div className="px-1.5 pb-1.5">
                    {g.keys.map((k) => {
                      const def = CONTEXT_LAYER_DEFS.find((d) => d.key === k)
                      return (
                        <label key={k} title={def?.note} className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-[3px] hover:bg-slate-50">
                          <input type="checkbox" className="h-3.5 w-3.5 shrink-0 accent-accent-500" checked={layers[k]} onChange={() => toggleLayer(k)} />
                          <span className="h-2.5 w-2.5 shrink-0 rounded-sm border border-slate-300" style={{ background: CONTEXT_SWATCH[k] }} />
                          <span className="min-w-0 flex-1 text-[12px] leading-tight text-slate-900">{def?.label ?? k}</span>
                        </label>
                      )
                    })}
                  </div>
                </details>
              )
            })}
          </div>
        </details>
        {draping && <p className="px-2 pb-1 pt-1.5 text-[11px] text-slate-600">Drawing the layers…</p>}
        {drapeNote && <p className="px-2 pb-1 pt-1.5 text-[11px] text-red-700">{drapeNote}</p>}
      </div>

      {/* The command bar, top centre */}
      <form
        className="absolute left-1/2 top-3 z-10 w-[min(26rem,calc(100vw-41rem))] min-w-[16rem] -translate-x-1/2 max-[899px]:hidden"
        onSubmit={(e) => {
          e.preventDefault()
          runCommand(command)
        }}
      >
        <input
          aria-label="Type a command"
          className="w-full rounded-full bg-white/95 px-4 py-2 text-sm text-slate-900 shadow-card outline-none ring-1 ring-ink-900/5 backdrop-blur placeholder:text-slate-400 focus:ring-2 focus:ring-accent-400"
          placeholder="Type a command: show roads and rivers, wind on, circle 10 km around Dhanbad…"
          value={command}
          onChange={(e) => setCommand(e.target.value)}
        />
        {reply && (
          <p className="mt-1.5 rounded-lg bg-white/95 px-3 py-1.5 text-xs text-slate-800 shadow-card ring-1 ring-ink-900/5" role="status">
            {reply}
          </p>
        )}
      </form>

      {/* Right column: what this slab is, then the tools */}
      <div className={`absolute right-3 top-3 z-10 flex max-h-[calc(100vh-4.5rem)] w-[min(19rem,calc(100vw-1.5rem))] flex-col gap-2 overflow-y-auto max-[899px]:top-14 max-[899px]:max-h-[calc(100vh-9rem)] ${sheet === 'slab' ? '' : 'max-[899px]:hidden'}`}>
        <div className={`${card}`} style={cardStyle}>
          <div className="flex items-center justify-between gap-2">
            <Link to={import.meta.env.DEV && window.location.pathname.endsWith('-dev') ? '/command-dev?city=dhanbad' : '/disum?state=jharkhand'} className="text-[11px] font-medium hover:underline" style={{ color: ACCENT }}>
              ← Back to map
            </Link>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">Beta</span>
          </div>
          <div className="mt-3">
            <Kicker>3D slab</Kicker>
            <h1 className="text-xl font-semibold leading-tight">{data ? data.name : area?.name ?? ''}</h1>
            <p className="mt-1.5 text-[13px] leading-snug" style={{ color: MUTED }}>
              A piece of Jharkhand cut out of the ground in 3D, from a satellite height model. Switch on the platform's data layers, trace where water flows downhill, or show the regional wind.
            </p>
          </div>
          {objectsBlock}
          <dl className="mt-3 space-y-1.5 text-xs leading-snug">
            <div>
              <dt className={subHead}>Outline</dt>
              <dd>{area?.circle ? `A circle of ${area.circle.km} km radius around the chosen point; not an administrative boundary, it may cross district edges.` : 'The district edge from the Vayu Gati map layer.'}</dd>
            </div>
            <div>
              <dt className={subHead}>Ground shape</dt>
              <dd>FABDEM, from radar flown 2011–2015: about 30 m grid, shown at about {data?.grid.meta.cellM ?? 60} m. Nothing is shown below the ground.</dd>
            </div>
          </dl>
          <div className="mt-3 border-t pt-3" style={{ borderColor: RULE }}>
            <p className={subHead}>Area</p>
            <div className="mt-1.5">
          <select
            aria-label="Area"
            className="block w-full focus-ring rounded-lg bg-white px-2 py-1.5 text-sm"
            style={{ border: `1px solid ${RULE}`, color: INK }}
            value={area?.slug ?? ''}
            onChange={(e) => {
              if (e.target.value === CIRCLE) return
                        setError(null)
              setParams({ area: e.target.value })
            }}
          >
            {(area?.circle || area?.ring) && <option value={CIRCLE}>{data?.name ?? area.name}</option>}
            {areas.map((a) => (
              <option key={a.slug} value={a.slug}>{a.name}</option>
            ))}
          </select>
{radiusBlock}
                      </div>
          </div>
        </div>

        <div className={`${card}`} style={cardStyle}>
          <p className={subHead}>Ground picture</p>
          <div className="mt-1.5">
          <select
            aria-label="Ground picture"
            className="block w-full focus-ring rounded-lg bg-white px-2 py-1.5 text-sm"
            style={{ border: `1px solid ${RULE}`, color: INK }}
            value={ground}
            onChange={(e) => setGround(e.target.value)}
          >
            <option value="aerial">Aerial picture</option>
            {YEARS.slice().reverse().map((y) => (
              <option key={y} value={y}>{`Satellite, ${y}`}</option>
            ))}
            <option value="colours">Colours by height</option>
          </select>
          {groundNote && <p className="mt-1 text-xs text-amber-700">{groundNote}</p>}
{no2Block}
                    <label className="mt-2 block text-xs" style={{ color: MUTED }}>
            Hills stretched ×{exag}
            <input aria-label="Vertical stretch of the terrain" className="block w-full" style={{ accentColor: ACCENT }} type="range" min={1} max={8} step={0.5} value={exag} onChange={(e) => setExag(Number(e.target.value))} />
          </label>
          </div>
          <div className="mt-3 border-t pt-3" style={{ borderColor: RULE }}>
            <p className={subHead}>Flow</p>
            <div className="mt-1.5">
{waterBlock}
                    <div className="mt-3 border-t pt-2" style={{ borderColor: RULE }}>
{windBlock}
                    </div>
            </div>
          </div>
          <div className="mt-3 border-t pt-3" style={{ borderColor: RULE }}>
            <p className={subHead}>View</p>
            <div className="mt-1.5">
          <div className="grid grid-cols-4 gap-1">
            <PanelButton aria-label="Zoom in" title="Zoom in" className="text-base leading-none" onClick={() => engine.current?.zoomBy(0.65)}>+</PanelButton>
            <PanelButton aria-label="Zoom out" title="Zoom out" className="text-base leading-none" onClick={() => engine.current?.zoomBy(1.55)}>−</PanelButton>
            <PanelButton title="Look straight down" onClick={() => engine.current?.topView()}>Top</PanelButton>
            <PanelButton title="Back to the starting view" onClick={() => engine.current?.resetView()}>Reset</PanelButton>
          </div>
          <p className="mt-2 text-[11px] leading-snug" style={{ color: MUTED }}>
            Drag to move · scroll or pinch to zoom · right-drag, or Ctrl-drag, to turn and tilt · click the map, then arrow keys to move
          </p>
            </div>
          </div>
        </div>
      </div>
      </>
      )}

      {/* Legend: its own panel, closed until opened (bottom left, as on the overview map) */}
      <div data-slab-legend className={`absolute z-20 flex gap-2 ${cardUp
        ? 'pointer-events-none bottom-8 right-3 top-[4.25rem] flex-col items-end'
        : `bottom-14 left-3 flex-col-reverse items-start max-[899px]:bottom-16 ${narrow ? 'pointer-events-none top-2' : ''}`} ${narrow && more ? 'hidden' : ''}`}>
        <button
          type="button"
          aria-expanded={legendOpen}
          className="focus-ring pointer-events-auto flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-slate-300 bg-white/95 px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-md hover:bg-white"
          onClick={() => { if (!legendOpen) setMore(false); setLegendOpen(!legendOpen) }}
        >
          Legend
          <span className={`text-[9px] text-slate-500 transition-transform ${legendOpen ? '' : 'rotate-180'}`}>▼</span>
        </button>
        {legendOpen && (
          <div className="pointer-events-auto flex min-h-0 w-[min(18.5rem,calc(100vw-1.5rem))] flex-col rounded-lg bg-white/95 px-2.5 py-2 text-slate-700 shadow-xl">
            <div className={`min-h-0 space-y-2 overflow-y-auto ${narrow ? '' : 'max-h-[max(9rem,calc(100svh-30rem))]'}`}>
              {legend.map((sec) => (
                <div key={sec.title}>
                  <p className="mb-0.5 text-[10px] font-semibold uppercase tracking-widest text-slate-500">{sec.title}</p>
                  <div className="space-y-[3px]">
                    {sec.items.map((it) => (
                      <p key={it.label} className="flex items-center gap-2 text-[11px] leading-tight">
                        <LegendMark item={it} />
                        <span>{it.label}</span>
                      </p>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Sources, along the bottom edge */}
      <div
        className="absolute inset-x-0 bottom-0 z-10 flex cursor-pointer items-start gap-2 border-t border-slate-200/70 bg-white/85 px-2.5 py-[3px] text-[10px] leading-[14px] text-slate-600 backdrop-blur-sm"
        title="Click to show or hide all of it"
        onClick={() => setSourcesOpen(!sourcesOpen)}
      >
        <span className="shrink-0 text-[9px] font-bold uppercase tracking-widest text-slate-500">Sources</span>
        <span data-slab-credits className={`min-w-0 flex-1 ${sourcesOpen ? '' : embed ? 'line-clamp-1' : 'line-clamp-2'}`}>{credits}</span>
      </div>

      {hover && (
        <div className="pointer-events-none absolute z-20 max-w-xs rounded-lg px-2.5 py-1.5 text-xs shadow-card ring-1 ring-ink-900/5" style={{ ...cardStyle, left: `max(8px, min(${hover.x + 14}px, calc(100% - 250px)))`, top: hover.y + 14 }}>
          <p className="font-semibold">{hover.title}</p>
          {hover.well && <WellChart well={hover.well} />}
          {hover.lines.map((l) => (
            <p key={l} style={{ color: MUTED }}>{l}</p>
          ))}
        </div>
      )}

      {!data && !error && <p className="absolute inset-0 flex items-center justify-center text-slate-300">Loading the terrain…</p>}
      {error && <p className="absolute inset-0 flex items-center justify-center px-6 text-center text-red-300">{error}</p>}
    </div>
  )
}

/**
 * "Air today" (/air-scene, inside the platform's login). A 3D slab of any Jharkhand district (or the Dhanbad-Jharia
 * belt), cut to its real outline, with the regional wind, the mixing height, the air monitors and the coal mines drawn on it.
 * It shows data, it does not simulate pollution.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CIRCLE_MAX_KM, CIRCLE_MIN_KM, circleRing, compassName, decodeTerrain, nearestPlace, parseCircle, hourLabel, nowIndex, parseHourly, type Hour, type Ring, type TerrainMeta } from '../lib/airScene'
import { AirSceneEngine, TIME_SCALE, type EngineData, type Hover, type LayerKey, type LonLat, type PointFeature } from '../lib/airSceneEngine'
import { imageryFor, type LandsatIndex, type No2Index, type SharpPiece } from '../lib/airSceneImagery'
import { COMMAND_HELP, describe, parseCommand } from '../lib/airSceneCommands'
import { SCENE_BASE } from '../lib/airSceneData'
import { assembleGround, circleBox, tilesNeeded, type TileIndex } from '../lib/airSceneTiles'
import { paintCatchment, traceWater, type WaterTrace } from '../lib/airSceneWater'
import { onHydroProgress } from '../lib/hydro'
import { card, cardStyle, DayCurve, Kicker, LegendRow, MUTED, PanelButton, RULE, Section, WindArrow, INK } from './airScenePanels'

const PACK = '/city-packs/jharkhand/'
const SCENE = SCENE_BASE // the public storage bucket (see lib/airSceneData.ts)
const weatherUrl = (lat: number, lon: number): string =>
  `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}` +
  '&hourly=wind_speed_10m,wind_direction_10m,wind_speed_100m,wind_direction_100m,boundary_layer_height,temperature_2m' +
  '&past_days=1&forecast_days=2&timezone=Asia%2FKolkata&wind_speed_unit=ms'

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
  no2: No2Index
  /** Sentinel-2 pictures, by district (only the districts made so far) */
  sharp: Record<string, { bbox: [number, number, number, number]; pieces: { file: string; bbox: [number, number, number, number] }[] }>
}

interface AreaInfo {
  name: string
  slug: string
  /** a round slab around a point (from the address ?lat=&lon=&km=) */
  circle?: { lat: number; lon: number; km: number }
}

const BELT = 'belt'
const CIRCLE = 'circle'

async function loadShared(): Promise<Shared> {
  const [mon, mines, rivers, roads, districts, leases, landsat, places, no2, sharp, sharpLight] = await Promise.all([
    getJson<Geo>(`${PACK}airmonitors.geojson`),
    getJson<Geo>(`${PACK}coalmines.geojson`),
    getJson<Geo>(`${PACK}majorrivers.geojson`),
    getJson<Geo>(`${PACK}roads.geojson`),
    getJson<Geo>(`${PACK}districts.geojson`),
    getJson<Geo>(`${PACK}coalboundaries.geojson`),
    getJson<LandsatIndex>(`${PACK}landsat.json`),
    getJson<Geo>(`${PACK}places.geojson`),
    getJson<No2Index>(`${PACK}no2.json`),
    // two lists, because two Earth Engine runs (sharper key districts, lighter others) write to separate files; none made yet is fine
    getJson<{ districts: Shared['sharp'] }>(`${SCENE}sentinel2/index.json`).catch(() => ({ districts: {} })),
    getJson<{ districts: Shared['sharp'] }>(`${SCENE}sentinel2/index_b.json`).catch(() => ({ districts: {} })),
  ])
  return { mon, mines, rivers, roads, districts, leases, landsat, places, no2, sharp: { ...sharp.districts, ...sharpLight.districts } }
}

/** The outline of a district by name, as polygons of rings (first ring = edge, others = holes). */
function polygonsOf(sh: Shared, name: string): Ring[][] {
  const f = sh.districts.features.find((x) => x.properties.name === name)
  if (!f) return []
  const { type, coordinates } = f.geometry
  return type === 'Polygon' ? [coordinates as Ring[]] : (coordinates as Ring[][])
}

let tileIndex: Promise<TileIndex> | null = null

/** The ground of a circle: the 30 m tiles under its box, fetched in parallel and joined here (no server). */
async function circleGround(c: { lat: number; lon: number; km: number }): Promise<{ meta: TerrainMeta; bin: ArrayBuffer }> {
  tileIndex ??= getJson<TileIndex>(`${SCENE}tiles30/index.json`)
  const ix = await tileIndex.catch((e: unknown) => {
    tileIndex = null
    throw e
  })
  const box = circleBox(c.lat, c.lon, c.km)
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
  const base = area.slug === BELT ? `${SCENE}terrain` : `${SCENE}districts/${area.slug}`
  const loaded = c
    ? await circleGround(c)
    : await Promise.all([
        getJson<TerrainMeta>(`${base}.json`),
        fetch(`${base}.bin`).then((r) => {
          if (!r.ok) throw new Error(`${base}.bin: ${r.status}`)
          return r.arrayBuffer()
        }),
      ]).then(([meta, bin]) => ({ meta, bin }))
  const { meta, bin } = loaded
  const grid = decodeTerrain(bin, meta)
  const ring = c ? circleRing(c.lat, c.lon, c.km) : null
  const polygons = ring ? [[ring]] : area.slug === BELT ? null : polygonsOf(sh, area.name)
  const outline = ring ? [ring] : lines({ features: sh.districts.features.filter((f) => f.properties.name === (area.slug === BELT ? 'Dhanbad' : area.name)) })
  const box: [number, number, number, number] = [meta.west, meta.south, meta.east, meta.north]
  // a sharp (Sentinel-2) picture: the district's own; for a circle, the picture of a district that covers the whole circle box (never a part of it)
  const sharpSlug = c
    ? Object.keys(sh.sharp).find((k) => {
        const b = sh.sharp[k].bbox
        return b[0] <= box[0] && b[1] <= box[1] && b[2] >= box[2] && b[3] >= box[3]
      })
    : area.slug !== BELT
      ? area.slug
      : undefined
  const towns = sh.places.features
    .filter((f) => f.properties.kind === 'city' || f.properties.kind === 'town')
    .map((f) => ({ lng: (f.geometry.coordinates as LonLat)[0], lat: (f.geometry.coordinates as LonLat)[1], name: String(f.properties.name) }))
  const town = c ? nearestPlace(towns, c.lat, c.lon) : null
  const name = c ? `${c.km} km circle${town ? ` near ${town.place.name}` : ''}` : area.name
  return {
    grid,
    name,
    monitors: points(sh.mon, (p) => ({
      title: s(p.name),
      lines: [`${p.kind === 'continuous' ? 'Continuous' : 'Manual'} station`, s(p.operator), `Position: tier ${s(p.tier)}`],
    })),
    mines: points(sh.mines, (p) => ({ title: s(p.name), lines: [s(p.status), s(p.owner), `${s(p.mine_type)}, ${s(p.method)}`] })),
    rivers: lines(sh.rivers),
    roads: lines(sh.roads),
    outline,
    polygons,
    leases: lines(sh.leases),
    places: sh.places.features
      .filter((f) => f.properties.kind === 'city' || f.properties.kind === 'town')
      .map((f) => {
        const [lng, lat] = f.geometry.coordinates as LonLat
        return { lng, lat, name: String(f.properties.name), pop: Number(f.properties.pop) || 0 }
      }),
    imagery: imageryFor(
      box,
      sh.landsat,
      PACK,
      sharpSlug && sh.sharp[sharpSlug] ? sh.sharp[sharpSlug].pieces.map((p): SharpPiece => ({ url: `${SCENE}sentinel2/${p.file}`, bbox: p.bbox })) : null,
      sh.no2,
    ),
  }
}

const TOGGLES: { key: LayerKey; label: string }[] = [
  { key: 'wind', label: 'Wind streaks' },
  { key: 'lid', label: 'Mixing height' },
  { key: 'monitors', label: 'Air monitors' },
  { key: 'mines', label: 'Coal mines' },
  { key: 'lines', label: 'Rivers, roads, district edge' },
  { key: 'leases', label: 'Mine areas (approximate)' },
  { key: 'places', label: 'Town names' },
]

function nowInIndia(): string {
  return new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Kolkata' }).replace(' ', 'T')
}

export default function AirScenePage() {
  const box = useRef<HTMLDivElement>(null)
  const engine = useRef<AirSceneEngine | null>(null)
  const [params, setParams] = useSearchParams()
  const [shared, setShared] = useState<Shared | null>(null)
  const [areas, setAreas] = useState<AreaInfo[]>([])
  const [data, setData] = useState<EngineData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [weatherError, setWeatherError] = useState<string | null>(null)
  const [hours, setHours] = useState<Hour[]>([])
  const [idx, setIdx] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [exag, setExag] = useState(5)
  const [on, setOn] = useState<Record<LayerKey, boolean>>({ wind: true, lid: true, monitors: true, mines: true, lines: true, leases: true, places: true })
  const [hover, setHover] = useState<Hover | null>(null)
  const [ground, setGround] = useState('sharp') // 'sharp' is the Sentinel-2 picture where there is one, otherwise it is read as Landsat 2025
  const [no2Year, setNo2Year] = useState(params.get('no2') ?? '') // '' = satellite NO2 not drawn
  const [groundNote, setGroundNote] = useState<string | null>(null)
  const [command, setCommand] = useState('')
  const [reply, setReply] = useState<string | null>(null)
  const [sheet, setSheet] = useState<'today' | 'layers' | null>(null) // on a narrow screen only one card shows at a time
  const [counts, setCounts] = useState<ReturnType<AirSceneEngine['counts']> | null>(null)
  const [followOn, setFollowOn] = useState(false) // "Follow water": a click on the ground traces the water from there
  const [waterBusy, setWaterBusy] = useState(false)
  const [waterResult, setWaterResult] = useState<WaterTrace | null>(null)
  const [waterError, setWaterError] = useState<string | null>(null)
  const [hydroPct, setHydroPct] = useState<number | null>(null)

  const areaSlug = params.get('area') ?? 'dhanbad'
  const circ = parseCircle((k) => params.get(k))
  const cLat = circ?.lat
  const cLon = circ?.lon
  const cKm = circ?.km
  const area = useMemo((): AreaInfo | null => {
    if (areas.length === 0) return null
    if (cLat != null && cLon != null && cKm != null) return { name: 'Circle', slug: CIRCLE, circle: { lat: cLat, lon: cLon, km: cKm } }
    return areas.find((x) => x.slug === areaSlug) ?? areas.find((x) => x.slug === 'dhanbad') ?? null
  }, [areas, areaSlug, cLat, cLon, cKm])
  const hasSharp = data?.imagery.sharp ?? false
  const shownGround = ground === 'sharp' && !hasSharp ? '2025' : ground
  const no2Years = shared?.no2.years.map((y) => y.key) ?? []
  const no2On = no2Year !== '' && no2Years.includes(no2Year) && shownGround !== 'colours' // NO2 is drawn on a photograph, not on the height colours
  const no2Note = shared?.no2.years.find((y) => y.key === no2Year)?.note
  const onRef = useRef(on)
  onRef.current = on

  useEffect(() => {
    document.title = 'Air today'
    Promise.all([loadShared(), getJson<AreaInfo[]>(`${SCENE}districts/index.json`)])
      .then(([sh, list]) => {
        setShared(sh)
        setAreas([{ name: 'Dhanbad–Jharia belt (detailed box)', slug: BELT }, ...list.map((d) => ({ name: d.name, slug: d.slug }))])
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Could not load the scene data'))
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
        if (live) setError(e instanceof Error ? e.message : 'Could not load the terrain')
      })
    return () => {
      live = false
    }
  }, [shared, area])

  const centre = data ? { lat: (data.grid.meta.south + data.grid.meta.north) / 2, lon: (data.grid.meta.west + data.grid.meta.east) / 2 } : null
  const lat = centre?.lat
  const lon = centre?.lon
  useEffect(() => {
    if (lat == null || lon == null) return
    let live = true
    setWeatherError(null)
    getJson<{ hourly: Parameters<typeof parseHourly>[0] }>(weatherUrl(lat, lon))
      .then((w) => {
        if (!live) return
        const hs = parseHourly(w.hourly)
        setHours(hs)
        setIdx(nowIndex(hs, nowInIndia()))
      })
      .catch((e: unknown) => {
        if (live) setWeatherError(e instanceof Error ? e.message : 'Could not load the weather')
      })
    return () => {
      live = false
    }
  }, [lat, lon])

  useEffect(() => {
    if (!data || !box.current) return
    try {
      engine.current = new AirSceneEngine(box.current, data, setHover)
      setCounts(engine.current.counts())
    } catch {
      setError('This browser could not start the 3D view (WebGL is needed).')
      return
    }
    return () => {
      engine.current?.dispose()
      engine.current = null
    }
  }, [data])

  useEffect(() => {
    for (const t of TOGGLES) engine.current?.setVisible(t.key, onRef.current[t.key])
  }, [data])
  useEffect(() => onHydroProgress((f) => setHydroPct(f < 1 ? Math.round(f * 100) : null)), [])
  useEffect(() => {
    setWaterResult(null) // a new area is a new engine: nothing of the old trace is drawn any more
    setWaterError(null)
  }, [data])
  useEffect(() => {
    const e = engine.current
    if (!e) return
    if (!followOn) {
      e.setPicking(null)
      return
    }
    e.setPicking(({ lng, lat }) => {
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
    })
    return () => e.setPicking(null)
  }, [followOn, data])
  const clearWater = () => {
    engine.current?.setWater(null)
    setWaterResult(null)
    setWaterError(null)
  }
  useEffect(() => engine.current?.setHour(hours[idx] ?? null), [hours, idx, data])
  useEffect(() => engine.current?.setExaggeration(exag), [exag, data])
  useEffect(() => {
    const e = engine.current
    if (!e) return
    let live = true
    e.setGround(shownGround, no2On ? no2Year : null)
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
  }, [shownGround, no2On, no2Year, data])

  useEffect(() => {
    if (!playing || hours.length === 0) return
    const t = setInterval(() => setIdx((i) => (i + 1) % hours.length), 700)
    return () => clearInterval(t)
  }, [playing, hours.length])

  const setLayer = (k: LayerKey, v: boolean) => {
    setOn((o) => ({ ...o, [k]: v }))
    engine.current?.setVisible(k, v)
  }
  const toggle = (k: LayerKey) => setLayer(k, !on[k])

  /** A new radius for the circle that is open (kept between the smallest and largest allowed; the same centre). */
  const setRadius = (v: number) => {
    const c = area?.circle
    if (!c || !Number.isFinite(v)) return
    const km = Math.min(CIRCLE_MAX_KM, Math.max(CIRCLE_MIN_KM, Math.round(v * 10) / 10))
    if (km === c.km) return
    setPlaying(false)
    setError(null)
    setParams({ lat: String(c.lat), lon: String(c.lon), km: String(km) })
  }

  const townList = useMemo(
    () =>
      (shared?.places.features ?? [])
        .filter((f) => f.properties.kind === 'city' || f.properties.kind === 'town')
        .map((f) => ({ name: String(f.properties.name), lng: (f.geometry.coordinates as LonLat)[0], lat: (f.geometry.coordinates as LonLat)[1], pop: Number(f.properties.pop) || 0 })),
    [shared],
  )

  const runCommand = (text: string) => {
    if (!text.trim()) return
    const { actions, unknown } = parseCommand(text, { areas, years: YEARS, places: townList, no2Years })
    const notes: string[] = []
    for (const a of actions) {
      if (a.type === 'area') {
        setPlaying(false)
        setError(null)
        setParams({ area: a.slug })
      } else if (a.type === 'circle') {
        setPlaying(false)
        setError(null)
        setParams({ lat: a.lat.toFixed(3), lon: a.lon.toFixed(3), km: String(a.km) })
      } else if (a.type === 'ground') {
        setGround(a.mode)
        if (a.mode === 'sharp' && !hasSharp) notes.push('There is no sharp picture for this area yet, so it shows Landsat')
      }
      else if (a.type === 'no2') {
        setNo2Year(a.year ?? '')
        if (a.year && ground === 'colours') {
          setGround('sharp')
          notes.push('NO₂ is drawn on a photograph, so the ground is back to the satellite picture')
        }
      } else if (a.type === 'layer') setLayer(a.key, a.on)
      else if (a.type === 'stretch') setExag(a.value)
      else if (a.type === 'play') setPlaying(a.on)
      else engine.current?.resetView()
    }
    const done = describe(actions)
    const missed = unknown.length ? `I did not understand: ${unknown.map((u) => `“${u}”`).join(', ')}. ${COMMAND_HELP}` : ''
    setReply([done, ...notes, missed].filter(Boolean).join('. ') || COMMAND_HELP)
    setCommand('')
  }

  const h = hours[idx]
  const row = (key: LayerKey, label: string, swatch: Parameters<typeof LegendRow>[0]['swatch'], colour: string, extra?: Partial<Parameters<typeof LegendRow>[0]>) => (
    <LegendRow key={key} label={label} checked={on[key]} onChange={() => toggle(key)} swatch={swatch} colour={colour} {...extra} />
  )

  return (
    <div
      className="relative h-screen w-screen overflow-hidden bg-[#09111b] text-slate-100"
      style={{ background: 'radial-gradient(ellipse at 50% 40%, #1a3a57 0%, #0e2236 40%, #070e18 100%)' }}
    >
      <div ref={box} className="absolute inset-0" />

      <div className="absolute left-3 right-3 top-3 z-20 flex gap-2 min-[900px]:hidden">
        {(['today', 'layers'] as const).map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={sheet === k}
            className="flex-1 rounded-full px-3 py-2 text-xs font-semibold shadow-xl"
            style={sheet === k ? { background: INK, color: '#fff' } : { ...cardStyle }}
            onClick={() => setSheet(sheet === k ? null : k)}
          >
            {k === 'today' ? `Air today · ${data ? data.name : ''}` : 'Layers and view'}
          </button>
        ))}
      </div>

      <div className={`absolute z-10 left-3 top-3 max-h-[calc(100vh-1.5rem)] w-[min(21rem,calc(100vw-1.5rem))] overflow-y-auto max-[899px]:top-14 max-[899px]:max-h-[calc(100vh-8rem)] ${sheet === 'today' ? '' : 'max-[899px]:hidden'} ${card}`} style={cardStyle}>
        <div className="flex items-center justify-between gap-2">
          <Link to="/command" className="text-[11px] font-medium hover:underline" style={{ color: '#2f6fd0' }}>
            ← Back to platform
          </Link>
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">Beta</span>
        </div>
        <div className="mt-3">
          <Kicker>Air today</Kicker>
          <h1 className="text-2xl font-semibold leading-tight">{data ? data.name : area?.name ?? ''}</h1>
        </div>

        {h ? (
          <>
            {h.blh != null ? (
              <div className="mt-3">
                <p className="leading-none">
                  <span className="text-5xl font-bold tabular-nums tracking-tight">{Math.round(h.blh)}</span>
                  <span className="ml-1 text-xl font-semibold">m</span>
                </p>
                <p className="mt-1.5 text-[13px] leading-snug">
                  <b>mixing height</b> at {hourLabel(h.time)}: how deep the layer of air is that pollution can spread through.
                  When it is low, as in early mornings, pollution stays close to the ground.
                </p>
                <div className="mt-2">
                  <DayCurve values={hours.map((x) => x.blh)} index={idx} onPick={(i) => { setPlaying(false); setIdx(Math.min(hours.length - 1, Math.max(0, i))) }} />
                  <p className="flex justify-between text-[10px]" style={{ color: MUTED }}>
                    <span>{hourLabel(hours[0].time)}</span>
                    <span>{hourLabel(hours[hours.length - 1].time)}</span>
                  </p>
                </div>
              </div>
            ) : (
              <p className="mt-3 text-[13px]" style={{ color: MUTED }}>The weather model gave no mixing height for this hour.</p>
            )}

            <Section title="Wind">
              <div className="flex items-center gap-3">
                <WindArrow from={h.dir10} />
                <div className="leading-snug">
                  <p><b className="tabular-nums">{h.speed10.toFixed(1)} m/s</b> from {compassName(h.dir10)} <span style={{ color: MUTED }}>near the ground</span></p>
                  <p><b className="tabular-nums">{h.speed100.toFixed(1)} m/s</b> from {compassName(h.dir100)} <span style={{ color: MUTED }}>at 100 m</span></p>
                  {h.temp != null && <p style={{ color: MUTED }}>Temperature <b className="tabular-nums" style={{ color: INK }}>{h.temp.toFixed(0)} °C</b></p>}
                </div>
              </div>
            </Section>
          </>
        ) : (
          <p className="mt-3" style={{ color: MUTED }}>{weatherError ? `Weather could not be loaded (${weatherError}).` : 'Loading the weather…'}</p>
        )}

        <Section title="Area">
          <select
            aria-label="Area"
            className="block w-full rounded-md bg-white px-2 py-1.5 text-sm"
            style={{ border: `1px solid ${RULE}`, color: INK }}
            value={area?.slug ?? ''}
            onChange={(e) => {
              if (e.target.value === CIRCLE) return
              setPlaying(false)
              setError(null)
              setParams({ area: e.target.value })
            }}
          >
            {area?.circle && <option value={CIRCLE}>{data?.name ?? 'Circle'}</option>}
            {areas.map((a) => (
              <option key={a.slug} value={a.slug}>{a.name}</option>
            ))}
          </select>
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
                  className="w-20 rounded-md bg-white px-2 py-1 text-sm"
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
                style={{ accentColor: INK }}
                type="range"
                min={CIRCLE_MIN_KM}
                max={CIRCLE_MAX_KM}
                step={0.5}
                defaultValue={area.circle.km}
                onPointerUp={(e) => setRadius(Number(e.currentTarget.value))}
                onKeyUp={(e) => setRadius(Number(e.currentTarget.value))}
              />
              <span className="mt-1 block text-[11px]">Any size from {CIRCLE_MIN_KM} to {CIRCLE_MAX_KM} km. Type it, or drag and let go. Or type “circle 7.5 km around Ranchi”.</span>
            </div>
          ) : (
            <p className="mt-1 text-[11px]" style={{ color: MUTED }}>Cut to its real outline. Or type “circle 10 km around Dhanbad” for a smaller round piece.</p>
          )}
        </Section>

        <details className="mt-3 pt-3 text-xs leading-snug" style={{ borderTop: `1px solid ${RULE}`, color: MUTED }}>
          <summary className="cursor-pointer text-[13px] font-semibold" style={{ color: INK }}>How real is this?</summary>
          <ul className="mt-1.5 list-disc space-y-1 pl-4">
            <li><b>Outline:</b> {area?.circle ? `a circle of ${area.circle.km} km radius around the chosen point. It is not an administrative boundary, and it may cross district edges.` : 'the district edge from the Vayu Gati map layer. The ground is cut to it, so the edge follows the real boundary.'}</li>
            <li><b>Ground shape:</b> a satellite elevation model (FABDEM, from radar flown 2011–2015), about 30 m grid, shown at about {data?.grid.meta.cellM ?? 60} m. A pit dug or deepened since then is not in it, and steep pit walls are blurred. It cannot show how deep a mine is.</li>
            <li><b>Ground picture:</b> {hasSharp ? 'the sharp picture is Copernicus Sentinel-2 (10 m a pixel, a median of the 2025 dry season, clouds removed); the year pictures below it are ' : ''}real Landsat photographs (a dry-season median for the year chosen), about 90 m a pixel across the state and about 30 m in the coalfield areas (Jharia, Bokaro, Karanpura, Saranda, Rajmahal). The ground shape stays the same when you change the year, so an older or newer picture will not match the hills exactly.</li>
            <li><b>Mine areas:</b> approximate outlines taken from BCCL reports. The orange cubes mark reported mine positions, not pit shapes.</li>
            <li><b>Below the ground:</b> nothing is shown. The sides and floor are only a drawing, not real rock. No coal seams, workings or underground fires are included.</li>
            <li><b>Wind and mixing height:</b> one value for the whole area (taken at its centre) from a weather model, not adjusted for the hills.</li>
          </ul>
        </details>
      </div>

      <form
        className="absolute z-10 left-1/2 top-3 w-[min(26rem,calc(100vw-23rem))] min-w-[16rem] -translate-x-1/2 max-[899px]:hidden"
        onSubmit={(e) => {
          e.preventDefault()
          runCommand(command)
        }}
      >
        <input
          aria-label="Type a command"
          className="w-full rounded-full px-4 py-2 text-sm shadow-xl outline-none backdrop-blur placeholder:text-[#8a93a0] focus:ring-2 focus:ring-[#2f6fd0]"
          style={{ background: 'rgba(251,249,244,0.95)', color: INK, border: `1px solid ${RULE}` }}
          placeholder="Type a command: show Ranchi, satellite 2000, hide wind…"
          value={command}
          onChange={(e) => setCommand(e.target.value)}
        />
        {reply && (
          <p className="mt-1.5 rounded-lg px-3 py-1.5 text-xs shadow-lg" style={{ background: 'rgba(251,249,244,0.95)', color: INK, border: `1px solid ${RULE}` }} role="status">
            {reply}
          </p>
        )}
      </form>

      <div className={`absolute z-10 right-3 top-3 max-h-[calc(100vh-1.5rem)] w-60 overflow-y-auto max-[899px]:top-14 max-[899px]:max-h-[calc(100vh-8rem)] ${sheet === 'layers' ? '' : 'max-[899px]:hidden'} ${card}`} style={cardStyle}>
        <Kicker>On the map</Kicker>
        <div className="mt-1">
          {row('wind', 'Wind streaks', 'line', '#52738f')}
          {row('lid', 'Mixing height', 'sheet', '#79aaff')}
          {row('monitors', 'Air monitors', 'dot', '#2bb89c', {
            count: counts ? counts.continuous + counts.manual : undefined,
            sub: counts
              ? [
                  { swatch: 'dot', colour: '#3ee6c5', label: 'Continuous', count: counts.continuous },
                  { swatch: 'dot', colour: '#e8b020', label: 'Manual', count: counts.manual },
                ]
              : undefined,
          })}
          {row('mines', 'Coal mines', 'square', '#ff8a3d', { count: counts?.mines })}
          {row('leases', 'Mine areas (approximate)', 'outline', '#ff8a3d')}
          {row('lines', 'Rivers, roads, district edge', 'line', '#7a8794')}
          {row('places', 'Town names', 'text', INK, { count: counts?.towns })}
        </div>

        <Section title="Ground picture">
          <select
            aria-label="Ground picture"
            className="block w-full rounded-md bg-white px-2 py-1.5 text-sm"
            style={{ border: `1px solid ${RULE}`, color: INK }}
            value={shownGround}
            onChange={(e) => setGround(e.target.value)}
          >
            {hasSharp && <option value="sharp">Sharp satellite, 2025</option>}
            {YEARS.slice().reverse().map((y) => (
              <option key={y} value={y}>Satellite, {y}{hasSharp && y === '2025' ? ' (Landsat)' : ''}</option>
            ))}
            <option value="colours">Colours by height</option>
          </select>
          {groundNote && <p className="mt-1 text-xs text-amber-700">{groundNote}</p>}
          <label className="mt-2 block text-xs" style={{ color: MUTED }}>
            Satellite NO₂ on the ground
            <select
              aria-label="Satellite NO2"
              className="mt-1 block w-full rounded-md bg-white px-2 py-1.5 text-sm disabled:opacity-50"
              style={{ border: `1px solid ${RULE}`, color: INK }}
              value={no2Year}
              disabled={shownGround === 'colours'}
              onChange={(e) => setNo2Year(e.target.value)}
            >
              <option value="">Off</option>
              {no2Years.slice().reverse().map((y) => (
                <option key={y} value={y}>Yearly mean, {y}</option>
              ))}
            </select>
          </label>
          {shownGround === 'colours' && <p className="mt-1 text-[11px]" style={{ color: MUTED }}>Choose a satellite picture to draw NO₂ on it.</p>}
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
          <label className="mt-2 block text-xs" style={{ color: MUTED }}>
            Hills stretched ×{exag}
            <input aria-label="Vertical stretch of the terrain" className="block w-full" style={{ accentColor: INK }} type="range" min={1} max={8} step={0.5} value={exag} onChange={(e) => setExag(Number(e.target.value))} />
          </label>
        </Section>

        <Section title="Follow water">
          <PanelButton
            aria-pressed={followOn}
            className={`w-full ${followOn ? '!bg-[#0b3c7d] !text-white' : ''}`}
            onClick={() => setFollowOn(!followOn)}
          >
            {followOn ? 'Click the ground to trace the water' : 'Follow water'}
          </PanelButton>
          {waterBusy && <p className="mt-1.5 text-[11px]" style={{ color: MUTED }}>{hydroPct != null ? `Loading the flow data (about 10 MB the first time): ${hydroPct}%` : 'Tracing the water…'}</p>}
          {waterError && <p className="mt-1.5 text-[11px] text-red-700">{waterError}</p>}
          {!waterResult && !waterBusy && !waterError && (
            <p className="mt-1.5 text-[11px] leading-snug" style={{ color: MUTED }}>
              {followOn ? 'Click a point inside the area: its upstream area is shaded and the path the water takes downhill is drawn.' : 'Switch it on, then click the ground inside this area.'}
            </p>
          )}
          {waterResult && (
            <div className="mt-2 text-xs leading-snug">
              <p className="font-semibold">{waterResult.nearRiver ? `On the ${waterResult.nearRiver}` : 'Not on a mapped river'}</p>
              {waterResult.areaKm2 < 0.1 ? (
                <p className="mt-1">Almost nothing drains into this point: it is on a ridge or high ground. The line shows where water falling here would run. Click lower down, or next to a stream, to see an area.</p>
              ) : (
                <p className="mt-1">
                  Water from {waterResult.areaIsLowerBound ? 'at least ' : 'about '}
                  <b>{waterResult.areaKm2 < 1 ? waterResult.areaKm2.toFixed(2) : waterResult.areaKm2 < 10 ? waterResult.areaKm2.toFixed(1) : Math.round(waterResult.areaKm2).toLocaleString('en-IN')} km²</b> reaches this point.
                </p>
              )}
              {waterResult.rivers.length > 0 && <p className="mt-1">Downstream it runs along: {waterResult.rivers.join(', then ')}.</p>}
              {waterResult.snapped && <p className="mt-1" style={{ color: MUTED }}>Your click was moved onto the stream next to it.</p>}
              <p className="mt-1.5" style={{ color: MUTED }}>
                Blue wash: the part of that area inside this slab (the rest lies outside it). Dark line with moving dashes: the way the water goes downhill.
                {waterResult.flat.length > 0 ? ' Amber: very flat ground, where the direction is less certain.' : ''}
              </p>
              <PanelButton className="mt-2 w-full" onClick={clearWater}>Clear</PanelButton>
            </div>
          )}
          <p className="mt-2 text-[10px] leading-snug" style={{ color: MUTED }}>
            A terrain-based estimate from a 90 m flow grid made from FABDEM. It does not know dams, canals, pumping or drains. River names: India-WRIS. It shows where water would run, not how much falls or whether it floods.
          </p>
        </Section>

        <Section title="View">
          <div className="grid grid-cols-4 gap-1">
            <PanelButton aria-label="Zoom in" title="Zoom in" className="text-base leading-none" onClick={() => engine.current?.zoomBy(0.65)}>+</PanelButton>
            <PanelButton aria-label="Zoom out" title="Zoom out" className="text-base leading-none" onClick={() => engine.current?.zoomBy(1.55)}>−</PanelButton>
            <PanelButton title="Look straight down" onClick={() => engine.current?.topView()}>Top</PanelButton>
            <PanelButton title="Back to the starting view" onClick={() => engine.current?.resetView()}>Reset</PanelButton>
          </div>
          <p className="mt-2 text-[11px] leading-snug" style={{ color: MUTED }}>
            Drag to move · scroll or pinch to zoom · right-drag, or Ctrl-drag, to turn and tilt · click the map, then arrow keys to move
          </p>
        </Section>
        <p className="mt-3 pt-3 text-[10px] leading-snug min-[900px]:hidden" style={{ borderTop: `1px solid ${RULE}`, color: MUTED }}>
        Wind and mixing height: one value for the whole area from a regional weather model (Open-Meteo), not adjusted for the hills. The streaks move about {TIME_SCALE} times faster than the real wind.
        Ground shape: FABDEM V1-2, University of Bristol (CC BY-NC-SA 4.0), radar data from 2011–2015. Ground picture: USGS Landsat (public domain), via Google Earth Engine, with contrast and colour raised a little for display. Town names: Census of India 2011.{hasSharp ? ' Sharp ground picture: contains modified Copernicus Sentinel data (2024–25).' : ''}{no2On ? ` Satellite NO₂: contains modified Copernicus Sentinel-5P data (ESA), ${no2Year} mean, via Google Earth Engine.` : ''} Rivers, roads, mine areas, mines and monitors: Vayu Gati map layers, with sources on the main map.
        This is data drawn as a scene. It is not a simulation of pollution.
        </p>
      </div>

      {hours.length > 0 && (
        <div className="absolute z-10 bottom-16 left-1/2 w-[min(34rem,calc(100vw-1.5rem))] -translate-x-1/2 rounded-full px-3 py-2 text-sm shadow-xl backdrop-blur" style={cardStyle}>
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label={playing ? 'Pause' : 'Play the next hours'}
              className="w-16 rounded-full py-1 text-xs font-semibold text-white hover:opacity-90"
              style={{ background: INK }}
              onClick={() => setPlaying(!playing)}
            >
              {playing ? 'Pause' : 'Play'}
            </button>
            <input aria-label="Hour" className="w-full" style={{ accentColor: INK }} type="range" min={0} max={hours.length - 1} value={idx} onChange={(e) => { setPlaying(false); setIdx(Number(e.target.value)) }} />
            <span className="w-24 shrink-0 text-right text-xs font-semibold tabular-nums">{h ? hourLabel(h.time) : ''}</span>
          </div>
        </div>
      )}

      <p className="pointer-events-none absolute bottom-2 left-3 right-3 text-[11px] leading-snug text-slate-300 max-[899px]:hidden">
        Wind and mixing height: one value for the whole area from a regional weather model (Open-Meteo), not adjusted for the hills. The streaks move about {TIME_SCALE} times faster than the real wind.
        Ground shape: FABDEM V1-2, University of Bristol (CC BY-NC-SA 4.0), radar data from 2011–2015. Ground picture: USGS Landsat (public domain), via Google Earth Engine, with contrast and colour raised a little for display. Town names: Census of India 2011.{hasSharp ? ' Sharp ground picture: contains modified Copernicus Sentinel data (2024–25).' : ''}{no2On ? ` Satellite NO₂: contains modified Copernicus Sentinel-5P data (ESA), ${no2Year} mean, via Google Earth Engine.` : ''} Rivers, roads, mine areas, mines and monitors: Vayu Gati map layers, with sources on the main map.
        This is data drawn as a scene. It is not a simulation of pollution.
      </p>

      {hover && (
        <div className="pointer-events-none absolute z-20 max-w-xs rounded-lg px-2.5 py-1.5 text-xs shadow-xl" style={{ ...cardStyle, left: hover.x + 14, top: hover.y + 14 }}>
          <p className="font-semibold">{hover.title}</p>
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

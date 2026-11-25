/**
 * "3D slab" (/air-scene, inside the platform's login). A 3D slab of any Jharkhand district (or the Dhanbad-Jharia
 * belt), cut to its real outline, with map layers (rivers, roads, mines, monitors, towns) and a satellite picture on it, and a water-flow trace.
 * It shows published data and a terrain-based water estimate; it is not a simulation.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CIRCLE_MAX_KM, CIRCLE_MIN_KM, circleRing, compassName, decodeTerrain, hourLabel, nearestPlace, nowIndex, parseCircle, parseHourly, type Hour, type Ring, type TerrainMeta } from '../lib/airScene'
import { AirSceneEngine, TIME_SCALE, type EngineData, type Hover, type LonLat, type PointFeature } from '../lib/airSceneEngine'
import { imageryFor, type LandsatIndex, type No2Index, type SharpPiece } from '../lib/airSceneImagery'
import { SCENE_BASE } from '../lib/airSceneData'
import { assembleGround, circleBox, tilesNeeded, type TileIndex } from '../lib/airSceneTiles'
import { paintCatchment, traceWater, type WaterTrace } from '../lib/airSceneWater'
import { onHydroProgress } from '../lib/hydro'
import { DRAPE_GROUPS, DRAPE_KEYS, LayerDrape, allOff } from '../lib/airSceneDrape'
import { CONTEXT_LAYER_DEFS, CONTEXT_LEGEND, CONTEXT_SWATCH, activeSources, type CityContextLayerKey, type CityContextVisibility } from '../lib/contextLayers'
import { card, cardStyle, Kicker, ACCENT, MUTED, PanelButton, RULE, Section, WindArrow, INK } from './airScenePanels'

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

export default function AirScenePage() {
  const box = useRef<HTMLDivElement>(null)
  const engine = useRef<AirSceneEngine | null>(null)
  const [params, setParams] = useSearchParams()
  const [shared, setShared] = useState<Shared | null>(null)
  const [areas, setAreas] = useState<AreaInfo[]>([])
  const [data, setData] = useState<EngineData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [exag, setExag] = useState(5)
  const [layers, setLayers] = useState<CityContextVisibility>({ ...allOff(), ...START_LAYERS })
  const [draping, setDraping] = useState(false)
  const [drapeNote, setDrapeNote] = useState<string | null>(null)
  const drape = useRef<LayerDrape | null>(null)
  const [windOn, setWindOn] = useState(false) // "Wind flow": the regional wind as moving streaks (loaded the first time it is switched on)
  const [hours, setHours] = useState<Hour[]>([])
  const [idx, setIdx] = useState(0)
  const [weatherError, setWeatherError] = useState<string | null>(null)
  const [hover, setHover] = useState<Hover | null>(null)
  const [ground, setGround] = useState('sharp') // 'sharp' is the Sentinel-2 picture where there is one, otherwise it is read as Landsat 2025
  const [no2Year, setNo2Year] = useState(params.get('no2') ?? '') // '' = satellite NO2 not drawn
  const [groundNote, setGroundNote] = useState<string | null>(null)
  const [sheet, setSheet] = useState<'layers' | null>(null) // on a narrow screen only one card shows at a time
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

  useEffect(() => {
    document.title = '3D slab'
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

  // The slab's own 3D markers follow the matching map layers: mine cubes, monitor pins and town names. Everything else comes from the drape.
  useEffect(() => {
    const e = engine.current
    if (!e) return
    e.setVisible('mines', layers.coalmines)
    e.setVisible('monitors', layers.airmonitors)
    e.setVisible('places', layers.places)
    e.setVisible('lines', false)
    e.setVisible('leases', false)
  }, [layers, data])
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

  const credits =
    `Ground shape: FABDEM V1-2, University of Bristol (CC BY-NC-SA 4.0), radar data from 2011–2015. Ground picture: USGS Landsat (public domain), via Google Earth Engine, with contrast and colour raised a little for display. Town names: Census of India 2011.` +
    `${hasSharp ? ' Sharp ground picture: contains modified Copernicus Sentinel data (2024–25).' : ''}${no2On ? ` Satellite NO₂: contains modified Copernicus Sentinel-5P data (ESA), ${no2Year} mean, via Google Earth Engine.` : ''}` +
    `${windOn ? ' Wind: Open-Meteo regional weather model, one value for the whole area, not adjusted for the hills; the streaks move about ' + TIME_SCALE + ' times faster than the real wind.' : ''}` +
    ` Layers: ${activeSources(layers).join('; ') || 'none on'}. This is published data drawn as a scene.`

  return (
    <div
      className="relative h-screen w-screen overflow-hidden bg-[#09111b] text-slate-100"
      style={{ background: 'radial-gradient(ellipse at 50% 40%, #1a3a57 0%, #0e2236 40%, #070e18 100%)' }}
    >
      <div ref={box} className="absolute inset-0" />

      <div className="absolute left-3 right-3 top-3 z-20 flex gap-2 min-[900px]:hidden">
        {(['layers'] as const).map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={sheet === k}
            className="focus-ring flex-1 rounded-full px-3 py-2 text-xs font-semibold shadow-card ring-1 ring-ink-900/5"
            style={sheet === k ? { background: ACCENT, color: '#fff' } : { ...cardStyle }}
            onClick={() => setSheet(sheet === k ? null : k)}
          >
            {`3D slab · ${data ? data.name : ''}`}
          </button>
        ))}
      </div>

      <div className={`absolute z-10 left-3 top-3 max-h-[calc(100vh-1.5rem)] w-[min(19rem,calc(100vw-1.5rem))] overflow-y-auto max-[899px]:top-14 max-[899px]:max-h-[calc(100vh-8rem)] ${sheet === 'layers' ? '' : 'max-[899px]:hidden'} ${card}`} style={cardStyle}>
        <div className="flex items-center justify-between gap-2">
          <Link to="/command" className="text-[11px] font-medium hover:underline" style={{ color: ACCENT }}>
            ← Back to platform
          </Link>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">Beta</span>
        </div>
        <div className="mt-3">
          <Kicker>3D slab</Kicker>
          <h1 className="text-xl font-semibold leading-tight">{data ? data.name : area?.name ?? ''}</h1>
        </div>

        <Section title="Area">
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
            <p className="mt-1 text-[11px]" style={{ color: MUTED }}>Cut to its real outline. For a round piece of any size, use the circle tool on the main map.</p>
          )}
        </Section>

        <Section title="Data layers">
          <div className="-mx-1">
            {DRAPE_GROUPS.map((g) => {
              const n = g.keys.filter((k) => layers[k]).length
              return (
                <details key={g.label} className="group" open={n > 0 ? true : undefined}>
                  <summary className="flex cursor-pointer list-none items-center gap-2 rounded-md px-1 py-1.5 hover:bg-slate-50">
                    <span className="text-[9px] text-slate-400 transition-transform group-open:rotate-90">▶</span>
                    <span className="flex-1 text-[13px] font-semibold">{g.label}</span>
                    <span className="text-[10px] tabular-nums" style={{ color: MUTED }}>{n}/{g.keys.length}</span>
                  </summary>
                  <div className="pb-1 pl-4">
                    {g.keys.map((k) => {
                      const def = CONTEXT_LAYER_DEFS.find((d) => d.key === k)
                      return (
                        <label key={k} title={def?.note} className="flex cursor-pointer items-center gap-2 rounded-md px-1 py-[3px] hover:bg-slate-50">
                          <input type="checkbox" className="h-3.5 w-3.5 shrink-0" style={{ accentColor: ACCENT }} checked={layers[k]} onChange={() => toggleLayer(k)} />
                          <span className="h-2.5 w-2.5 shrink-0 rounded-sm border border-slate-300" style={{ background: CONTEXT_SWATCH[k] }} />
                          <span className="min-w-0 flex-1 text-[12px] leading-tight">{def?.label ?? k}</span>
                        </label>
                      )
                    })}
                  </div>
                </details>
              )
            })}
          </div>
          {draping && <p className="mt-1.5 text-[11px]" style={{ color: MUTED }}>Drawing the layers…</p>}
          {drapeNote && <p className="mt-1.5 text-[11px] text-red-700">{drapeNote}</p>}
          {DRAPE_KEYS.some((k) => layers[k] && CONTEXT_LEGEND[k].length > 0) && (
            <div className="mt-2 border-t pt-2" style={{ borderColor: RULE }}>
              <Kicker>Legend</Kicker>
              <div className="mt-1 space-y-0.5">
                {DRAPE_KEYS.filter((k) => layers[k]).flatMap((k) => CONTEXT_LEGEND[k].filter((l) => !l.only3D).map((l) => (
                  <p key={`${k}-${l.label}`} className="flex items-center gap-2 text-[11px] leading-tight" style={{ color: MUTED }}>
                    {l.shape === 'ramp' ? (
                      <span className="inline-block h-2 w-4 shrink-0 rounded-sm" style={{ background: l.color }} />
                    ) : l.shape === 'line' || l.shape === 'dash' ? (
                      <span className="inline-block w-4 shrink-0" style={{ borderTop: `2px ${l.shape === 'dash' ? 'dashed' : 'solid'} ${l.color}` }} />
                    ) : (
                      <span className={`inline-block h-2.5 w-2.5 shrink-0 ${l.shape === 'dot' || l.shape === 'ring' ? 'rounded-full' : 'rounded-sm'}`} style={l.shape === 'ring' ? { border: `1.5px solid ${l.color}` } : { background: l.color }} />
                    )}
                    <span>{l.label}</span>
                  </p>
                )))}
              </div>
            </div>
          )}
        </Section>

        <Section title="Ground picture">
          <select
            aria-label="Ground picture"
            className="block w-full focus-ring rounded-lg bg-white px-2 py-1.5 text-sm"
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
              className="mt-1 block w-full focus-ring rounded-lg bg-white px-2 py-1.5 text-sm disabled:opacity-50"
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
            <input aria-label="Vertical stretch of the terrain" className="block w-full" style={{ accentColor: ACCENT }} type="range" min={1} max={8} step={0.5} value={exag} onChange={(e) => setExag(Number(e.target.value))} />
          </label>
        </Section>

        <Section title="Flow">
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide" style={{ color: MUTED }}>Water</p>
          <PanelButton
            aria-pressed={followOn}
            className={`w-full ${followOn ? '!border-accent-500 !bg-accent-500 !text-white hover:!bg-accent-600' : ''}`}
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
            A terrain-based estimate (90 m flow grid from FABDEM; river names India-WRIS). It does not know dams, canals or drains, and does not show how much falls or whether it floods.
          </p>
          <div className="mt-3 border-t pt-2" style={{ borderColor: RULE }}>
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide" style={{ color: MUTED }}>Wind</p>
            <PanelButton
              aria-pressed={windOn}
              className={`w-full ${windOn ? '!border-accent-500 !bg-accent-500 !text-white hover:!bg-accent-600' : ''}`}
              onClick={() => setWindOn(!windOn)}
            >
              {windOn ? 'Wind flow on' : 'Show wind flow'}
            </PanelButton>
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
                <p className="mt-1.5 text-[10px] leading-snug" style={{ color: MUTED }}>A regional weather model (Open-Meteo): one value for the whole area, not adjusted for the hills. The streaks move about {TIME_SCALE} times faster than the real wind.</p>
              </div>
            )}
          </div>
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
        {credits}
        </p>
      </div>

      <p className="pointer-events-none absolute bottom-2 left-[20.5rem] right-3 text-[10px] leading-snug text-slate-300 max-[899px]:hidden">
        {credits}
      </p>

      {hover && (
        <div className="pointer-events-none absolute z-20 max-w-xs rounded-lg px-2.5 py-1.5 text-xs shadow-card ring-1 ring-ink-900/5" style={{ ...cardStyle, left: hover.x + 14, top: hover.y + 14 }}>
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

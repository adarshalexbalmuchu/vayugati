/**
 * "Air today" (development preview, /air-scene, only in the dev server). A 3D slab of any Jharkhand district (or the Dhanbad-Jharia
 * belt), cut to its real outline, with the regional wind, the mixing height, the air monitors and the coal mines drawn on it.
 * It shows data, it does not simulate pollution.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { compassName, decodeTerrain, hourLabel, nowIndex, parseHourly, type Hour, type Ring, type TerrainMeta } from '../lib/airScene'
import { AirSceneEngine, TIME_SCALE, type EngineData, type Hover, type LayerKey, type LonLat, type PointFeature } from '../lib/airSceneEngine'
import { imageryFor, type LandsatIndex, type SharpPiece } from '../lib/airSceneImagery'
import { COMMAND_HELP, describe, parseCommand } from '../lib/airSceneCommands'

const PACK = '/city-packs/jharkhand/'
const SCENE = '/air-scene/'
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
  /** Sentinel-2 pictures, by district (only the districts made so far) */
  sharp: Record<string, { pieces: { file: string; bbox: [number, number, number, number] }[] }>
}

interface AreaInfo {
  name: string
  slug: string
}

const BELT = 'belt'

async function loadShared(): Promise<Shared> {
  const [mon, mines, rivers, roads, districts, leases, landsat, places, sharp, sharpLight] = await Promise.all([
    getJson<Geo>(`${PACK}airmonitors.geojson`),
    getJson<Geo>(`${PACK}coalmines.geojson`),
    getJson<Geo>(`${PACK}majorrivers.geojson`),
    getJson<Geo>(`${PACK}roads.geojson`),
    getJson<Geo>(`${PACK}districts.geojson`),
    getJson<Geo>(`${PACK}coalboundaries.geojson`),
    getJson<LandsatIndex>(`${PACK}landsat.json`),
    getJson<Geo>(`${PACK}places.geojson`),
    // two lists, because two Earth Engine runs (sharper key districts, lighter others) write to separate files; none made yet is fine
    getJson<{ districts: Shared['sharp'] }>(`${SCENE}sentinel2/index.json`).catch(() => ({ districts: {} })),
    getJson<{ districts: Shared['sharp'] }>(`${SCENE}sentinel2/index_b.json`).catch(() => ({ districts: {} })),
  ])
  return { mon, mines, rivers, roads, districts, leases, landsat, places, sharp: { ...sharp.districts, ...sharpLight.districts } }
}

/** The outline of a district by name, as polygons of rings (first ring = edge, others = holes). */
function polygonsOf(sh: Shared, name: string): Ring[][] {
  const f = sh.districts.features.find((x) => x.properties.name === name)
  if (!f) return []
  const { type, coordinates } = f.geometry
  return type === 'Polygon' ? [coordinates as Ring[]] : (coordinates as Ring[][])
}

async function loadArea(sh: Shared, area: AreaInfo): Promise<EngineData> {
  const base = area.slug === BELT ? `${SCENE}terrain` : `${SCENE}districts/${area.slug}`
  const [meta, bin] = await Promise.all([
    getJson<TerrainMeta>(`${base}.json`),
    fetch(`${base}.bin`).then((r) => {
      if (!r.ok) throw new Error(`${base}.bin: ${r.status}`)
      return r.arrayBuffer()
    }),
  ])
  const grid = decodeTerrain(bin, meta)
  const polygons = area.slug === BELT ? null : polygonsOf(sh, area.name)
  const outline = lines({ features: sh.districts.features.filter((f) => f.properties.name === (area.slug === BELT ? 'Dhanbad' : area.name)) })
  return {
    grid,
    name: area.name,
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
      [meta.west, meta.south, meta.east, meta.north],
      sh.landsat,
      PACK,
      area.slug !== BELT && sh.sharp[area.slug]
        ? sh.sharp[area.slug].pieces.map((p): SharpPiece => ({ url: `${SCENE}sentinel2/${p.file}`, bbox: p.bbox }))
        : null,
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
  const [groundNote, setGroundNote] = useState<string | null>(null)
  const [command, setCommand] = useState('')
  const [reply, setReply] = useState<string | null>(null)

  const areaSlug = params.get('area') ?? 'dhanbad'
  const area = useMemo(() => areas.find((x) => x.slug === areaSlug) ?? areas.find((x) => x.slug === 'dhanbad') ?? null, [areas, areaSlug])
  const hasSharp = data?.imagery.sharp ?? false
  const shownGround = ground === 'sharp' && !hasSharp ? '2025' : ground
  const onRef = useRef(on)
  onRef.current = on

  useEffect(() => {
    document.title = 'Air today (preview)'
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
  useEffect(() => engine.current?.setHour(hours[idx] ?? null), [hours, idx, data])
  useEffect(() => engine.current?.setExaggeration(exag), [exag, data])
  useEffect(() => {
    const e = engine.current
    if (!e) return
    let live = true
    e.setGround(shownGround)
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
  }, [shownGround, data])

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

  const runCommand = (text: string) => {
    if (!text.trim()) return
    const { actions, unknown } = parseCommand(text, { areas, years: YEARS })
    const notes: string[] = []
    for (const a of actions) {
      if (a.type === 'area') {
        setPlaying(false)
        setError(null)
        setParams({ area: a.slug })
      } else if (a.type === 'ground') {
        setGround(a.mode)
        if (a.mode === 'sharp' && !hasSharp) notes.push('There is no sharp picture for this area yet, so it shows Landsat')
      }
      else if (a.type === 'layer') setLayer(a.key, a.on)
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
  const panel = 'rounded-lg bg-slate-900/75 p-3 text-sm text-slate-100 shadow-lg backdrop-blur'

  return (
    <div
      className="relative h-screen w-screen overflow-hidden bg-[#09111b] text-slate-100"
      style={{ background: 'radial-gradient(ellipse at 50% 40%, #1a3a57 0%, #0e2236 40%, #070e18 100%)' }}
    >
      <div ref={box} className="absolute inset-0" />

      <div className={`absolute left-3 top-3 w-[min(22rem,calc(100vw-1.5rem))] ${panel}`}>
        <Link to="/command" className="mb-1 inline-block text-[11px] text-sky-300 hover:underline">
          ← Back to platform
        </Link>
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-base font-semibold">Air today · {data ? data.name : area?.name ?? ''}</h1>
          <span className="rounded bg-amber-400/20 px-2 py-0.5 text-[11px] text-amber-200">Preview</span>
        </div>
        <label className="mt-2 block text-xs text-slate-300">
          Area (cut to its real outline)
          <select
            aria-label="Area"
            className="mt-1 block w-full rounded bg-slate-800 px-1 py-1 text-sm text-slate-100"
            value={area?.slug ?? ''}
            onChange={(e) => {
              setPlaying(false)
              setError(null)
              setParams({ area: e.target.value })
            }}
          >
            {areas.map((a) => (
              <option key={a.slug} value={a.slug}>{a.name}</option>
            ))}
          </select>
        </label>
        {h ? (
          <dl className="mt-2 space-y-1">
            <div>
              <dt className="inline text-slate-300">Wind near the ground: </dt>
              <dd className="inline">{h.speed10.toFixed(1)} m/s from {compassName(h.dir10)}</dd>
            </div>
            <div>
              <dt className="inline text-slate-300">Wind at 100 m: </dt>
              <dd className="inline">{h.speed100.toFixed(1)} m/s from {compassName(h.dir100)}</dd>
            </div>
            {h.blh != null && (
              <div>
                <dt className="inline text-slate-300">Mixing height: </dt>
                <dd className="inline font-semibold">{Math.round(h.blh)} m above the ground</dd>
              </div>
            )}
            {h.temp != null && (
              <div>
                <dt className="inline text-slate-300">Temperature: </dt>
                <dd className="inline">{h.temp.toFixed(0)} °C</dd>
              </div>
            )}
          </dl>
        ) : (
          <p className="mt-2 text-slate-300">{weatherError ? `Weather could not be loaded (${weatherError}).` : 'Loading the weather…'}</p>
        )}
        <p className="mt-2 text-xs leading-snug text-slate-300">
          The mixing height is how deep the layer of air is that pollution can spread through. When it is low, as in early mornings, pollution stays close to the ground.
        </p>
        <details className="mt-2 text-xs leading-snug text-slate-300">
          <summary className="cursor-pointer text-slate-100">How real is this?</summary>
          <ul className="mt-1 list-disc space-y-1 pl-4">
            <li><b>Outline:</b> the district edge from the Vayu Gati map layer. The ground is cut to it, so the edge follows the real boundary.</li>
            <li><b>Ground shape:</b> a satellite elevation model (FABDEM, from radar flown 2011–2015), about 30 m grid, shown at about {data?.grid.meta.cellM ?? 60} m. A pit dug or deepened since then is not in it, and steep pit walls are blurred. It cannot show how deep a mine is.</li>
            <li><b>Ground picture:</b> {hasSharp ? 'the sharp picture is Copernicus Sentinel-2 (10 m a pixel, a median of the 2025 dry season, clouds removed); the year pictures below it are ' : ''}real Landsat photographs (a dry-season median for the year chosen), about 90 m a pixel across the state and about 30 m in the coalfield areas (Jharia, Bokaro, Karanpura, Saranda, Rajmahal). The ground shape stays the same when you change the year, so an older or newer picture will not match the hills exactly.</li>
            <li><b>Mine areas:</b> approximate outlines taken from BCCL reports. The orange cubes mark reported mine positions, not pit shapes.</li>
            <li><b>Below the ground:</b> nothing is shown. The sides and floor are only a drawing, not real rock. No coal seams, workings or underground fires are included.</li>
            <li><b>Wind and mixing height:</b> one value for the whole area (taken at its centre) from a weather model, not adjusted for the hills.</li>
          </ul>
        </details>
      </div>

      <form
        className="absolute left-1/2 top-3 w-[min(26rem,calc(100vw-1.5rem))] -translate-x-1/2"
        onSubmit={(e) => {
          e.preventDefault()
          runCommand(command)
        }}
      >
        <input
          aria-label="Type a command"
          className="w-full rounded-lg bg-slate-900/80 px-3 py-2 text-sm text-slate-100 shadow-lg outline-none ring-1 ring-slate-600 backdrop-blur placeholder:text-slate-400 focus:ring-sky-400"
          placeholder="Type a command: show Ranchi, satellite 2000, hide wind…"
          value={command}
          onChange={(e) => setCommand(e.target.value)}
        />
        {reply && <p className="mt-1 rounded bg-slate-900/80 px-2 py-1 text-xs text-slate-200 backdrop-blur" role="status">{reply}</p>}
      </form>

      <div className={`absolute right-3 top-3 w-52 ${panel}`}>
        <label className="mb-2 block text-xs text-slate-300">
          Ground picture
          <select aria-label="Ground picture" className="mt-1 block w-full rounded bg-slate-800 px-1 py-1 text-sm text-slate-100" value={shownGround} onChange={(e) => setGround(e.target.value)}>
            {hasSharp && <option value="sharp">Sharp satellite, 2025</option>}
            {YEARS.slice().reverse().map((y) => (
              <option key={y} value={y}>Satellite, {y}{hasSharp && y === '2025' ? ' (Landsat)' : ''}</option>
            ))}
            <option value="colours">Colours by height</option>
          </select>
        </label>
        {groundNote && <p className="mb-2 text-xs text-amber-200">{groundNote}</p>}
        <p className="mb-1 text-xs uppercase tracking-wide text-slate-300">Show</p>
        {TOGGLES.map((t) => (
          <label key={t.key} className="flex cursor-pointer items-center gap-2 py-0.5">
            <input type="checkbox" checked={on[t.key]} onChange={() => toggle(t.key)} />
            {t.label}
          </label>
        ))}
        <label className="mt-2 block text-xs text-slate-300">
          Hills stretched ×{exag}
          <input aria-label="Vertical stretch of the terrain" className="block w-full" type="range" min={1} max={8} step={0.5} value={exag} onChange={(e) => setExag(Number(e.target.value))} />
        </label>
        <div className="mt-2 grid grid-cols-4 gap-1 text-xs">
          <button type="button" aria-label="Zoom in" title="Zoom in" className="rounded bg-slate-700 py-1 text-base leading-none hover:bg-slate-600" onClick={() => engine.current?.zoomBy(0.65)}>+</button>
          <button type="button" aria-label="Zoom out" title="Zoom out" className="rounded bg-slate-700 py-1 text-base leading-none hover:bg-slate-600" onClick={() => engine.current?.zoomBy(1.55)}>−</button>
          <button type="button" title="Look straight down" className="rounded bg-slate-700 py-1 hover:bg-slate-600" onClick={() => engine.current?.topView()}>Top</button>
          <button type="button" title="Back to the starting view" className="rounded bg-slate-700 py-1 hover:bg-slate-600" onClick={() => engine.current?.resetView()}>Reset</button>
        </div>
        <p className="mt-2 text-[11px] leading-snug text-slate-300">
          Drag to move · scroll or pinch to zoom · right-drag, or Ctrl-drag, to turn and tilt · click the map, then arrow keys to move
        </p>
        <div className="mt-3 space-y-1 text-xs text-slate-300">
          <p><span className="mr-1 inline-block h-2 w-2 rounded-full bg-[#3ee6c5]" />Continuous station</p>
          <p><span className="mr-1 inline-block h-2 w-2 rounded-full bg-[#ffd166]" />Manual station</p>
          <p><span className="mr-1 inline-block h-2 w-2 bg-[#ff8a3d]" />Coal mine</p>
        </div>
      </div>

      {hours.length > 0 && (
        <div className={`absolute bottom-16 left-1/2 w-[min(34rem,calc(100vw-1.5rem))] -translate-x-1/2 ${panel}`}>
          <div className="flex items-center gap-3">
            <button type="button" aria-label={playing ? 'Pause' : 'Play the next hours'} className="rounded bg-slate-700 px-3 py-1 hover:bg-slate-600" onClick={() => setPlaying(!playing)}>
              {playing ? 'Pause' : 'Play'}
            </button>
            <input aria-label="Hour" className="w-full" type="range" min={0} max={hours.length - 1} value={idx} onChange={(e) => { setPlaying(false); setIdx(Number(e.target.value)) }} />
            <span className="w-20 shrink-0 text-right tabular-nums">{h ? hourLabel(h.time) : ''}</span>
          </div>
        </div>
      )}

      <p className="pointer-events-none absolute bottom-2 left-3 right-3 text-[11px] leading-snug text-slate-300">
        Wind and mixing height: one value for the whole area from a regional weather model (Open-Meteo), not adjusted for the hills. The streaks move about {TIME_SCALE} times faster than the real wind.
        Ground shape: FABDEM V1-2, University of Bristol (CC BY-NC-SA 4.0), radar data from 2011–2015. Ground picture: USGS Landsat (public domain), via Google Earth Engine, with contrast and colour raised a little for display. Town names: Census of India 2011.{hasSharp ? ' Sharp ground picture: contains modified Copernicus Sentinel data (2024–25).' : ''} Rivers, roads, mine areas, mines and monitors: Vayu Gati map layers, with sources on the main map.
        This is data drawn as a scene. It is not a simulation of pollution.
      </p>

      {hover && (
        <div className="pointer-events-none absolute z-10 max-w-xs rounded bg-slate-950/90 px-2 py-1.5 text-xs shadow-lg" style={{ left: hover.x + 14, top: hover.y + 14 }}>
          <p className="font-semibold">{hover.title}</p>
          {hover.lines.map((l) => (
            <p key={l} className="text-slate-300">{l}</p>
          ))}
        </div>
      )}

      {!data && !error && <p className="absolute inset-0 flex items-center justify-center text-slate-300">Loading the terrain…</p>}
      {error && <p className="absolute inset-0 flex items-center justify-center px-6 text-center text-red-300">{error}</p>}
    </div>
  )
}

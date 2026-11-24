/**
 * "Air today" (development preview, /air-scene, only in the dev server). A 3D block of the Dhanbad-Jharia belt with the
 * regional wind, the mixing height, the air monitors and the coal mines drawn on it. It shows data, it does not simulate pollution.
 */
import { useEffect, useRef, useState } from 'react'
import { compassName, decodeTerrain, hourLabel, nowIndex, parseHourly, type Hour, type TerrainGrid, type TerrainMeta } from '../lib/airScene'
import { AirSceneEngine, TIME_SCALE, type EngineData, type Hover, type LayerKey, type LonLat, type PointFeature } from '../lib/airSceneEngine'

const PACK = '/city-packs/jharkhand/'
const SCENE = '/air-scene/'
const WEATHER =
  'https://api.open-meteo.com/v1/forecast?latitude=23.76&longitude=86.42' +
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

async function loadData(): Promise<EngineData> {
  const [meta, bin, mon, mines, rivers, roads, districts, leases, landsat] = await Promise.all([
    getJson<TerrainMeta>(`${SCENE}terrain.json`),
    fetch(`${SCENE}terrain.bin`).then((r) => {
      if (!r.ok) throw new Error(`terrain.bin: ${r.status}`)
      return r.arrayBuffer()
    }),
    getJson<Geo>(`${PACK}airmonitors.geojson`),
    getJson<Geo>(`${PACK}coalmines.geojson`),
    getJson<Geo>(`${PACK}majorrivers.geojson`),
    getJson<Geo>(`${PACK}roads.geojson`),
    getJson<Geo>(`${PACK}districts.geojson`),
    getJson<Geo>(`${PACK}coalboundaries.geojson`),
    getJson<{ areas: { jharia: { bbox: [number, number, number, number] } } }>(`${PACK}landsat.json`),
  ])
  const grid: TerrainGrid = decodeTerrain(bin, meta)
  return {
    grid,
    monitors: points(mon, (p) => ({
      title: s(p.name),
      lines: [`${p.kind === 'continuous' ? 'Continuous' : 'Manual'} station`, s(p.operator), `Position: tier ${s(p.tier)}`],
    })),
    mines: points(mines, (p) => ({ title: s(p.name), lines: [s(p.status), s(p.owner), `${s(p.mine_type)}, ${s(p.method)}`] })),
    rivers: lines(rivers),
    roads: lines(roads),
    district: lines({ features: districts.features.filter((f) => f.properties.name === 'Dhanbad') }),
    leases: lines(leases),
    imagery: { bbox: landsat.areas.jharia.bbox, url: (year) => `${PACK}landsat/jharia_${year}.jpg` },
  }
}

const TOGGLES: { key: LayerKey; label: string }[] = [
  { key: 'wind', label: 'Wind streaks' },
  { key: 'lid', label: 'Mixing height' },
  { key: 'monitors', label: 'Air monitors' },
  { key: 'mines', label: 'Coal mines' },
  { key: 'lines', label: 'Rivers, roads, district edge' },
  { key: 'leases', label: 'Mine areas (approximate)' },
]

function nowInIndia(): string {
  return new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Kolkata' }).replace(' ', 'T')
}

export default function AirScenePage() {
  const box = useRef<HTMLDivElement>(null)
  const engine = useRef<AirSceneEngine | null>(null)
  const [data, setData] = useState<EngineData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [weatherError, setWeatherError] = useState<string | null>(null)
  const [hours, setHours] = useState<Hour[]>([])
  const [idx, setIdx] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [exag, setExag] = useState(5)
  const [on, setOn] = useState<Record<LayerKey, boolean>>({ wind: true, lid: true, monitors: true, mines: true, lines: true, leases: true })
  const [hover, setHover] = useState<Hover | null>(null)
  const [ground, setGround] = useState('2025')
  const [groundNote, setGroundNote] = useState<string | null>(null)

  useEffect(() => {
    document.title = 'Air today (preview)'
    loadData().then(setData).catch((e: unknown) => setError(e instanceof Error ? e.message : 'Could not load the scene data'))
    getJson<{ hourly: Parameters<typeof parseHourly>[0] }>(WEATHER)
      .then((w) => {
        const hs = parseHourly(w.hourly)
        setHours(hs)
        setIdx(nowIndex(hs, nowInIndia()))
      })
      .catch((e: unknown) => setWeatherError(e instanceof Error ? e.message : 'Could not load the weather'))
  }, [])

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

  useEffect(() => engine.current?.setHour(hours[idx] ?? null), [hours, idx, data])
  useEffect(() => engine.current?.setExaggeration(exag), [exag, data])
  useEffect(() => {
    const e = engine.current
    if (!e) return
    let live = true
    e.setGround(ground)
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
  }, [ground, data])

  useEffect(() => {
    if (!playing || hours.length === 0) return
    const t = setInterval(() => setIdx((i) => (i + 1) % hours.length), 700)
    return () => clearInterval(t)
  }, [playing, hours.length])

  const toggle = (k: LayerKey) => {
    const v = !on[k]
    setOn({ ...on, [k]: v })
    engine.current?.setVisible(k, v)
  }

  const h = hours[idx]
  const panel = 'rounded-lg bg-slate-900/75 p-3 text-sm text-slate-100 shadow-lg backdrop-blur'

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#09111b] text-slate-100">
      <div ref={box} className="absolute inset-0" />

      <div className={`absolute left-3 top-3 w-[min(22rem,calc(100vw-1.5rem))] ${panel}`}>
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-base font-semibold">Air today · Dhanbad–Jharia</h1>
          <span className="rounded bg-amber-400/20 px-2 py-0.5 text-[11px] text-amber-200">Preview</span>
        </div>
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
            <li><b>Ground shape:</b> a satellite elevation model (FABDEM, from radar flown 2011–2015), about 30 m grid, shown at about 60 m. A pit dug or deepened since then is not in it, and steep pit walls are blurred. It cannot show how deep a mine is.</li>
            <li><b>Ground picture:</b> real Landsat photographs (a dry-season median for the year chosen). The ground shape stays the same when you change the year, so an older or newer picture will not match the hills exactly.</li>
            <li><b>Mine areas:</b> approximate outlines taken from BCCL reports. The orange cubes mark reported mine positions, not pit shapes.</li>
            <li><b>Below the ground:</b> nothing is shown. The sides and floor are only a drawing, not real rock. No coal seams, workings or underground fires are included.</li>
            <li><b>Wind and mixing height:</b> one value for the whole box from a weather model, not adjusted for the hills.</li>
          </ul>
        </details>
      </div>

      <div className={`absolute right-3 top-3 w-52 ${panel}`}>
        <label className="mb-2 block text-xs text-slate-300">
          Ground picture
          <select aria-label="Ground picture" className="mt-1 block w-full rounded bg-slate-800 px-1 py-1 text-sm text-slate-100" value={ground} onChange={(e) => setGround(e.target.value)}>
            {YEARS.slice().reverse().map((y) => (
              <option key={y} value={y}>Satellite, {y}</option>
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
        <button type="button" className="mt-2 w-full rounded bg-slate-700 px-2 py-1 text-xs hover:bg-slate-600" onClick={() => engine.current?.resetView()}>
          Reset view
        </button>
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
        Wind and mixing height: one value for the whole box from a regional weather model (Open-Meteo), not adjusted for the hills. The streaks move about {TIME_SCALE} times faster than the real wind.
        Ground shape: FABDEM V1-2, University of Bristol (CC BY-NC-SA 4.0), radar data from 2011–2015. Ground picture: USGS Landsat (public domain), via Google Earth Engine. Rivers, roads, mine areas, mines and monitors: Vayu Gati map layers, with sources on the main map.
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

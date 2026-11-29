/**
 * A small drawn map for the geography pages: district outlines with one district, river or dam picked out. Drawn from the platform's own
 * outline files as plain SVG, so it needs no map library, tiles or key, and is light on a phone.
 */
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'

interface Feature { properties: { name: string; basin?: string }; geometry: { type: string; coordinates: unknown } }
interface Shapes { districts: Feature[]; rivers: Feature[] }

const PACK = '/city-packs/jharkhand'
let shapes: Promise<Shapes> | null = null
function loadShapes(): Promise<Shapes> {
  const get = (f: string) => fetch(`${PACK}/${f}`).then((r) => r.json() as Promise<{ features: Feature[] }>).then((g) => g.features)
  shapes ??= Promise.all([get('districts.geojson'), get('majorrivers.geojson')]).then(([districts, rivers]) => ({ districts, rivers }))
  shapes.catch(() => { shapes = null })
  return shapes
}

type Pt = [number, number]
// degrees to flat drawing units at the state's latitude, north up
const project = ([lon, lat]: Pt): Pt => [lon * Math.cos((23.5 * Math.PI) / 180) * 100, -lat * 100]

/** The parts of any line or area, each a list of points. */
function parts(coords: unknown): Pt[][] {
  const c = coords as unknown[]
  if (typeof (c[0] as unknown[])?.[0] === 'number') return [c as Pt[]]
  return c.flatMap(parts)
}
const path = (f: Feature, close: boolean) => parts(f.geometry.coordinates).map((p) => `M${p.map((q) => project(q).map((v) => v.toFixed(1)).join(' ')).join('L')}${close ? 'Z' : ''}`).join('')

function bounds(features: Feature[], points: Pt[]): [number, number, number, number] {
  const all = [...features.flatMap((f) => parts(f.geometry.coordinates).flat()), ...points].map(project)
  const xs = all.map((p) => p[0])
  const ys = all.map((p) => p[1])
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
}

export interface MapDam { lon: number; lat: number; name: string; to: string }

export default function SketchMap({ district, rivers = [], basin, dams = [], close = false, label }: {
  /** the district to pick out */
  district?: string | null
  /** frame that district instead of the whole state */
  close?: boolean
  /** river lines to draw boldly: name, and the district telling two same-named rivers apart */
  rivers?: { name: string; districts: string[] }[]
  /** draw every river of this basin boldly */
  basin?: string
  dams?: MapDam[]
  label: string
}) {
  const [data, setData] = useState<Shapes | null>(null)
  const [failed, setFailed] = useState(false)
  const navigate = useNavigate()
  useEffect(() => {
    let live = true
    loadShapes().then((s) => live && setData(s)).catch(() => live && setFailed(true))
    return () => { live = false }
  }, [])
  if (failed) return <p className="text-sm text-slate-500">The map drawing could not be loaded.</p>
  if (!data) return <div className="aspect-[4/3] w-full animate-pulse rounded-xl bg-slate-100" />

  // of two rivers with one name, the line drawn is the one running nearest the page's districts: its parts are matched by name and place
  const named = (name: string) => data.rivers.filter((f) => f.properties.name === name)
  const bold: Feature[] = basin
    ? data.rivers.filter((f) => f.properties.basin === basin)
    : rivers.flatMap((r) => {
        const all = named(r.name)
        if (all.length < 2) return all
        const home = data.districts.find((d) => d.properties.name === r.districts[0])
        if (!home) return all
        const [x0, y0, x1, y1] = bounds([home], [])
        const inside = (f: Feature) => parts(f.geometry.coordinates).flat().map(project).filter(([x, y]) => x >= x0 && x <= x1 && y >= y0 && y <= y1).length
        return [all.reduce((best, f) => (inside(f) > inside(best) ? f : best))]
      })
  const picked = district ? data.districts.filter((d) => d.properties.name === district) : []
  const whole = bounds(data.districts, [])
  const frame = close && picked.length ? bounds(picked, []) : whole
  const pad = (frame[2] - frame[0]) * 0.04
  const box = [frame[0] - pad, frame[1] - pad, frame[2] - frame[0] + 2 * pad, frame[3] - frame[1] + 2 * pad]
  const unit = box[2] / 100

  return (
    <svg viewBox={box.join(' ')} role="img" aria-label={label} className="block w-full rounded-xl border border-slate-200 bg-white" style={{ maxHeight: '60vh' }}>
      {data.districts.map((d) => (
        <path key={d.properties.name} d={path(d, true)} fill={d.properties.name === district ? '#DBEAFE' : '#F8FAFC'} stroke="#CBD5E1" strokeWidth={unit * 0.18}
          className="cursor-pointer hover:fill-sky-100" onClick={() => navigate(`/geography/district/${d.properties.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`)}>
          <title>{d.properties.name} district</title>
        </path>
      ))}
      {data.rivers.map((f, i) => <path key={i} d={path(f, false)} fill="none" stroke="#93C5FD" strokeWidth={unit * 0.25} pointerEvents="none" />)}
      {bold.map((f, i) => (
        <path key={i} d={path(f, false)} fill="none" stroke="#0F6CBD" strokeWidth={unit * 0.75} strokeLinecap="round" strokeLinejoin="round">
          <title>{f.properties.name}</title>
        </path>
      ))}
      {dams.map((d) => {
        const [x, y] = project([d.lon, d.lat])
        return (
          <a key={d.to} href={d.to} onClick={(e) => { e.preventDefault(); navigate(d.to) }} aria-label={`${d.name} dam`}>
            <rect x={x - unit * 0.9} y={y - unit * 0.9} width={unit * 1.8} height={unit * 1.8} rx={unit * 0.35} fill="#0f172a" stroke="#fff" strokeWidth={unit * 0.35} />
            <title>{d.name} dam</title>
          </a>
        )
      })}
    </svg>
  )
}

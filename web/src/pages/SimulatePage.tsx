import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { Geometry } from 'geojson'
import * as maplibregl from '../lib/maplibre'
import 'maplibre-gl/dist/maplibre-gl.css'
import CityContextLayers, { CONTEXT_PACKS } from '../components/map/CityContextLayers'
import { WhatIf } from '../components/map/context/whatIfCard'
import { CONTEXT_LAYER_DEFS, type CityContextVisibility } from '../lib/contextLayers'
import { FALLBACK_STYLE, isBasemapAvailable, prepareStyle, resolveStyleUrl } from '../lib/basemaps'
import { useCity } from '../lib/city'

/**
 * The What If page: a map-first workspace for one simulation, "Air Transport". A fixed-width scenario panel on the left (what to change, in which weather, and the Run button),
 * the map filling the rest with the view switch and legend on it and a playback bar along its bottom, and a short places strip under the map. No tables, alerts or other
 * cards. The model and its limits are in lib/transport.ts and in the "Method and limits" panel. On a small screen the scenario panel is a drawer.
 */
interface Ready { geometry: Geometry; inDistrict: (p: { lng: number; lat: number }) => boolean; scope: string }

export function SimulateWorkspace({ center, zoom, cityCode, onMap }: { center: [number, number]; zoom: number; cityCode: string | null; onMap?: (m: maplibregl.Map) => void }) {
  const [el, setEl] = useState<HTMLDivElement | null>(null)
  const [map, setMap] = useState<maplibregl.Map | null>(null)
  const [foot, setFoot] = useState<HTMLElement | null>(null)
  const [ready, setReady] = useState<Ready | null>(null)
  const [controls, setControls] = useState<HTMLElement | null>(null)
  const [switcher, setSwitcher] = useState<HTMLElement | null>(null)
  const [bar, setBar] = useState<HTMLElement | null>(null)
  const [results, setResults] = useState<HTMLElement | null>(null)
  const [method, setMethod] = useState<HTMLElement | null>(null)
  const [drawer, setDrawer] = useState(false)
  const [methodOpen, setMethodOpen] = useState(false)
  // Only what a mine simulation needs on the map: the outlines, the towns and villages (so places can be named) and the coal mines.
  const visible = useMemo(() => {
    const v = Object.fromEntries(CONTEXT_LAYER_DEFS.map((d) => [d.key, false])) as unknown as CityContextVisibility
    for (const k of ['districts', 'places', 'coalmines'] as const) (v as unknown as Record<string, boolean>)[k] = true
    return v
  }, [])
  const simulate = useMemo(() => ({ onReady: setReady }), [])

  useEffect(() => {
    if (!el) return
    const m = new maplibregl.Map({
      container: el,
      refreshExpiredTiles: false,
      style: isBasemapAvailable('terrain') ? resolveStyleUrl('terrain') : FALLBACK_STYLE,
      transformStyle: prepareStyle,
      center,
      zoom,
      attributionControl: false,
      pitchWithRotate: true,
      dragRotate: false,
    })
    m.on('error', (e) => console.warn('[SimulatePage]', e.error ?? e))
    m.on('load', () => { setMap(m); onMap?.(m) })
    // the map keeps its size when the places strip opens or the drawer closes
    const ro = new ResizeObserver(() => m.resize())
    ro.observe(el)
    return () => {
      ro.disconnect()
      setMap(null)
      m.remove()
    }
  }, [el, center, zoom, onMap])

  const base = cityCode ? CONTEXT_PACKS[cityCode]?.base : undefined
  useEffect(() => {
    if (!map || !ready || !base || !controls || !switcher || !bar || !results || !method) return
    const w = new WhatIf(map, base, ready.geometry, ready.inDistrict, ready.scope, { controls, switcher, bar, results, method })
    return () => w.destroy()
  }, [map, ready, base, controls, switcher, bar, results, method])

  return (
    <div className="flex h-screen w-screen flex-col bg-slate-50 text-slate-800">
      <header className="shrink-0 border-b border-slate-200 bg-white px-3 py-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Link to="/command" className="focus-ring rounded-md border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50">
            {'←'} Overview
          </Link>
          <div className="min-w-0">
            <h1 className="text-sm font-bold leading-tight text-slate-900">What If: Air Transport</h1>
            <p className="text-[11px] leading-tight text-slate-500">Explore how a change at a coal mine alters modelled tracer transport</p>
          </div>
          <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900" title="A prototype of a tracer-transport model. It has not been checked against measurements and does not predict changes in actual pollution or in what people breathe.">Prototype · unvalidated</span>
          <div className="ml-auto flex items-center gap-2">
            <button type="button" onClick={() => setDrawer((d) => !d)} aria-expanded={drawer} className="focus-ring rounded-md border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 md:hidden">
              Scenario setup
            </button>
            <button type="button" onClick={() => setMethodOpen((o) => !o)} aria-expanded={methodOpen} className="focus-ring rounded-md border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50">
              Method and limits {methodOpen ? '▴' : '▾'}
            </button>
          </div>
        </div>
        <div ref={setMethod} className={methodOpen ? 'mt-2 max-h-[40vh] overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-3' : 'hidden'} />
      </header>
      <div className="relative flex min-h-0 flex-1 flex-col md:flex-row">
        <aside className={`border-slate-200 bg-white p-3 ${drawer ? 'absolute inset-x-0 top-0 z-30 max-h-[80%] overflow-y-auto border-b shadow-xl' : 'hidden'} md:static md:block md:max-h-none md:w-[320px] md:shrink-0 md:overflow-y-auto md:border-b-0 md:border-r md:shadow-none`}>
          <div ref={setControls} />
        </aside>
        <main className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="relative min-h-[300px] flex-1">
            <div ref={setEl} className="h-full w-full" />
            <CityContextLayers map={map} cityCode={cityCode} visible={visible} showViewControl footer={foot} simulate={simulate} />
            <div className="absolute left-2 top-2 z-10 max-w-[calc(100%-1rem)] space-y-1.5 rounded-lg border border-slate-200 bg-white/95 p-2 shadow-md empty:hidden" ref={setSwitcher} />
            <div className="absolute inset-x-2 bottom-2 z-10 flex items-center gap-2.5 rounded-lg border border-slate-200 bg-white/95 p-2 shadow-md empty:hidden" ref={setBar} />
          </div>
          <div ref={setResults} className="shrink-0 max-h-[30vh] overflow-y-auto border-t border-slate-200 bg-white px-3 py-2 empty:hidden" />
        </main>
      </div>
      <div ref={setFoot} className="shrink-0" />
    </div>
  )
}

export default function SimulatePage() {
  const { cityCode, map: city } = useCity()
  return <SimulateWorkspace center={city.center} zoom={city.defaultZoom} cityCode={cityCode} />
}

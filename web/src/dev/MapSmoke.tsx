/**
 * Development only: the Jharkhand map on its own page (no login), with handles on `window` for scripts/map-smoke.mjs.
 * Not imported by the app and not part of the production build.
 */
import { BrowserRouter } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import * as maplibregl from '../lib/maplibre'
import 'maplibre-gl/dist/maplibre-gl.css'
import '../index.css'
import CityContextLayers from '../components/map/CityContextLayers'
import { LAYERS } from '../components/map/context/ids'
import { CONTEXT_LAYER_DEFS, DEFAULT_CONTEXT_VISIBLE, type CityContextVisibility } from '../lib/contextLayers'
import { prepareStyle, resolveStyleUrl } from '../lib/basemaps'

const errors: string[] = []
const w = window as unknown as Record<string, unknown>
w.__errs = errors
window.addEventListener('error', (e) => errors.push(`window: ${e.message}`))
window.addEventListener('unhandledrejection', (e) => errors.push(`rejection: ${String(e.reason)}`))
const originalError = console.error
console.error = (...a: unknown[]) => {
  errors.push(`console.error: ${a.map(String).join(' ').slice(0, 200)}`)
  originalError(...a)
}

function Smoke() {
  const [map, setMap] = useState<maplibregl.Map | null>(null)
  const [side, setSide] = useState<HTMLElement | null>(null)
  const [foot, setFoot] = useState<HTMLElement | null>(null)
  const [el, setEl] = useState<HTMLDivElement | null>(null)
  const [vis, setVis] = useState<CityContextVisibility>({ ...DEFAULT_CONTEXT_VISIBLE })
  useEffect(() => {
    if (!el) return
    const m = new maplibregl.Map({ container: el, style: resolveStyleUrl('terrain'), transformStyle: prepareStyle, center: [85.3, 23.6], zoom: 7, fadeDuration: 0, attributionControl: false, pitchWithRotate: true, dragRotate: false })
    m.on('error', (e) => errors.push(`map error: ${String(e.error?.message).slice(0, 160)}`))
    m.on('load', () => setMap(m))
    w.__map = m
    w.__keys = CONTEXT_LAYER_DEFS.map((d) => d.key)
    w.__layerIds = LAYERS
    w.__setVis = (p: Partial<CityContextVisibility>) => setVis((v) => ({ ...v, ...p }))
  }, [el])
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', width: '100%' }}>
      <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
        <div style={{ position: 'relative', flex: 1, minWidth: 0, height: '100%' }}>
          <div ref={setEl} style={{ height: '100%', width: '100%' }} />
          <CityContextLayers map={map} cityCode="dhanbad" visible={vis} onVisibleChange={(p) => setVis((v) => ({ ...v, ...p }))} showViewControl sidePanel={side} footer={foot} />
        </div>
        <aside ref={setSide} className="hidden h-full w-0 shrink-0 overflow-hidden border-l border-slate-200 bg-white transition-[width] duration-200 md:block" />
      </div>
      <div ref={setFoot} className="shrink-0" />
    </div>
  )
}

// the map layers use the router (a circle drag opens the slab page), so the test page needs one too
createRoot(document.getElementById('root')!).render(<BrowserRouter><Smoke /></BrowserRouter>)

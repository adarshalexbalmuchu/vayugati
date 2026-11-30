/**
 * "Learn more": the map on one side, what is known about the thing picked on the other (below it on a phone). The map stays live: it frames
 * and highlights the thing, and names in the text open in place and move the map with them.
 */
import { useEffect, useRef, useState } from 'react'
import * as maplibregl from '../../lib/maplibre'
import { GeoNav, HeaderControls, Story } from './content'
import { highlightFor, loadGeography, type Geography, type Shapes } from '../../lib/geography'
import type { LearnSubject } from '../../lib/learnBus'
import { isRecordKind, loadRecords, recordBounds, recordItems } from '../../lib/records'
import { framePadding } from '../map/context/phoneSheet'

const SOURCE = 'learn-src'
/** not named ctx-: these sit above the district cover and are only on screen while the panel is open */
export const LEARN_LAYERS = ['learn-area', 'learn-edge', 'learn-casing', 'learn-line', 'learn-dams'] as const
const EMPTY: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] }

let shapes: Promise<Shapes> | null = null
function loadShapes(base: string): Promise<Shapes> {
  const get = (f: string) => fetch(`${base}/${f}.geojson`).then((r) => r.json() as Promise<GeoJSON.FeatureCollection>)
  shapes ??= Promise.all([get('districts'), get('majorrivers'), get('basins')]).then(([districts, rivers, basins]) => ({ districts, rivers, basins }))
  shapes.catch(() => { shapes = null })
  return shapes
}

function addLayers(map: maplibregl.Map): void {
  if (!map.getSource(SOURCE)) map.addSource(SOURCE, { type: 'geojson', data: EMPTY })
  const add = (layer: maplibregl.LayerSpecification) => { if (!map.getLayer(layer.id)) map.addLayer(layer) }
  const is = (part: string): maplibregl.FilterSpecification => ['==', ['get', 'part'], part]
  add({ id: 'learn-area', type: 'fill', source: SOURCE, filter: is('area'), paint: { 'fill-color': '#0F6CBD', 'fill-opacity': 0.12 } })
  add({ id: 'learn-edge', type: 'line', source: SOURCE, filter: is('area'), paint: { 'line-color': '#0F6CBD', 'line-width': 2.5 } })
  add({ id: 'learn-casing', type: 'line', source: SOURCE, filter: is('line'), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 8 } })
  add({ id: 'learn-line', type: 'line', source: SOURCE, filter: is('line'), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#0F6CBD', 'line-width': 4.5 } })
  add({ id: 'learn-dams', type: 'circle', source: SOURCE, filter: is('dam'), paint: { 'circle-radius': 7, 'circle-color': '#0f172a', 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2.5 } })
}

function removeLayers(map: maplibregl.Map): void {
  try {
    for (const id of LEARN_LAYERS) if (map.getLayer(id)) map.removeLayer(id)
    if (map.getSource(SOURCE)) map.removeSource(SOURCE)
  } catch { /* the map is being torn down */ }
}

const isWide = (map: maplibregl.Map) => map.getContainer().clientWidth >= 768
const panelWidth = (containerWidth: number) => Math.min(460, Math.round(containerWidth * 0.46))
/** the other panels are put away first; the map then widens, and the view is framed once it has */
const SETTLE_MS = 380

export default function LearnPanel({ map, base, subject, canGoBack, onNavigate, onBack, onClose, inColumn = false }: {
  map: maplibregl.Map
  /** where the area's data files are */
  base: string
  subject: LearnSubject
  canGoBack: boolean
  onNavigate: (subject: LearnSubject) => void
  onBack: () => void
  onClose: () => void
  /** The new desktop layout: it sits in the right column, not over the map. */
  inColumn?: boolean
}) {
  const [g, setG] = useState<Geography | null>(null)
  const [failed, setFailed] = useState(false)
  const [tall, setTall] = useState(false)
  useEffect(() => {
    let live = true
    loadGeography(base).then((d) => live && setG(d)).catch(() => live && setFailed(true))
    return () => { live = false }
  }, [base])

  useEffect(() => () => removeLayers(map), [map])
  useEffect(() => {
    if (!g) return
    let live = true
    let data: GeoJSON.FeatureCollection = EMPTY
    const draw = () => {
      try {
        addLayers(map)
        ;(map.getSource(SOURCE) as maplibregl.GeoJSONSource).setData(data)
      } catch { map.once('idle', () => { if (live) draw() }) } // the background map is still loading
    }
    // a switch of background map drops every layer: put ours back
    const again = () => { if (live && !map.getSource(SOURCE)) draw() }
    map.on('styledata', again)
    const picture = async () => {
      if (!isRecordKind(subject.kind)) return highlightFor(subject, g, await loadShapes(base))
      const records = await loadRecords(base, subject.kind)
      const item = recordItems(subject.kind, records.file, () => null).find((x) => x.slug === subject.slug)
      return {
        data: {
          type: 'FeatureCollection' as const,
          features: (item?.features ?? []).map((f): GeoJSON.Feature => ({ type: 'Feature', geometry: f.geometry, properties: { part: f.geometry.type.includes('Polygon') ? 'area' : f.geometry.type.includes('Line') ? 'line' : 'dam' } })),
        },
        bounds: item ? recordBounds(item) : null,
      }
    }
    void Promise.all([picture(), new Promise((r) => setTimeout(r, SETTLE_MS))]).then(([found]) => {
      if (!live) return
      data = found.data
      draw()
      if (!found.bounds) return
      map.resize()
      const c = map.getContainer()
      const padding = framePadding(c.clientHeight) ?? (inColumn ? 50 : isWide(map)
        ? { top: 50, bottom: 50, left: 50, right: panelWidth(c.clientWidth) + 40 }
        : { top: 30, bottom: Math.round(c.clientHeight * 0.6) + 20, left: 24, right: 24 })
      map.fitBounds(found.bounds, { padding, pitch: 0, bearing: 0, duration: 1100, maxZoom: 11.5 })
    })
    return () => {
      live = false
      map.off('styledata', again)
    }
  }, [map, base, subject, g, inColumn])

  // in the column the column itself scrolls: a new subject starts at its top
  const panel = useRef<HTMLElement>(null)
  useEffect(() => { if (inColumn) panel.current?.closest('[data-side-details]')?.scrollTo(0, 0) }, [inColumn, subject])

  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose])

  const wide = isWide(map)
  // the same round buttons as the map's district panel
  const round = 'focus-ring flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-slate-300 bg-white text-base leading-none text-slate-700 hover:bg-slate-50'
  const controls = {
    noSources: inColumn, // the new layout lists sources in its header
    leading: canGoBack ? <button type="button" onClick={onBack} aria-label="Back" title="Back" className={round}>‹</button> : undefined,
    trailing: <button type="button" onClick={onClose} aria-label="Close" title="Close (back to the map)" className={round}>×</button>,
  }
  const body = (
    <>
      {!g && (
        <div className="flex items-start justify-between gap-3 p-4">
          <p className="text-[13px] text-slate-500">{failed ? 'This could not be loaded just now.' : 'Loading…'}</p>
          {controls.trailing}
        </div>
      )}
      {g && (
        <GeoNav.Provider value={onNavigate}>
          <HeaderControls.Provider value={controls}><Story g={g} subject={subject} /></HeaderControls.Provider>
        </GeoNav.Provider>
      )}
    </>
  )
  if (inColumn) return <section ref={panel} data-learn-panel aria-label="Learn more" key={`${subject.kind}/${subject.slug}`} className="bg-white">{body}</section>
  return (
    <section
      data-learn-panel
      aria-label="Learn more"
      className={`absolute z-40 flex flex-col bg-white ${wide ? 'bottom-0 right-0 top-0 border-l border-slate-200' : 'bottom-0 left-0 right-0 rounded-t-2xl border-t border-slate-200 shadow-card-lg'}`}
      style={wide ? { width: 'min(460px, 46%)' } : { height: tall ? '92%' : '60%' }}
    >
      {!wide && (
        <button type="button" onClick={() => setTall((t) => !t)} aria-label={tall ? 'Show more map' : 'Read in full'} className="focus-ring flex h-5 shrink-0 items-center justify-center">
          <span className="h-1 w-10 rounded-full bg-slate-300" />
        </button>
      )}
      {/* a new subject starts at the top */}
      <div key={`${subject.kind}/${subject.slug}`} data-learn-scroll className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {body}
      </div>
    </section>
  )
}

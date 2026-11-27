/**
 * The Jharkhand map: the layers, the layers card, the district views (2D and 3D), the profile, the water tool and the
 * assistant. For Jharkhand the pack covers the whole state: outlines; ESA land cover; NASA night lights; satellite
 * imagery and relief; protected areas, rivers, basins, canals, dams and ground water (India-WRIS); Census 2011 towns and
 * villages; blocks and assembly constituencies; railways, roads, power lines; coal mines and plants (Global Energy
 * Monitor), checked power plants, satellite heat detections; peaks, waterfalls, earthquake zones and aquifers. The list and
 * its notes live in lib/contextLayers.ts. Context only: these are mapped features, not measurements.
 *
 * This file is the React component only; it adds MapLibre sources and layers to `map` and re-adds them after every
 * setStyle() (which wipes custom layers). The rest is in ./context/:
 *   pack.ts        the data files and their loaders          ids.ts       source, layer and mask ids, what is clickable
 *   layers.ts      add and remove every layer, basemap rules  terrain.ts   DEM, satellite, relief, sky, light 3D
 *   popups.ts      the click popups                           profiles.ts  district facts file and number formats
 *   profilePanel.ts the district profile card                  geo.ts       point-in-polygon, bounds, masks
 *   ViewControl.ts the card, legend, sources strip, 3D, water, chat dock (a MapLibre control)
 *   dom.ts         glass panels and small icons
 * Water tool: ./waterTool.ts (with lib/hydro.ts); columns: lib/columns.ts.
 */
import { applyLayerStack } from './context/stack'
import { defaultStack } from '../../lib/layerStack'
import { useCallback, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import type { FeatureCollection } from 'geojson'
import { CompareDistricts } from './CompareDistricts'
import { useNavigate } from 'react-router-dom'
import * as maplibregl from '../../lib/maplibre'
import { elevationAt } from '../../lib/elevation'
import { clearWaterOverlay, followWater } from './waterTool'
import { CONTEXT_LAYER_DEFS, normalizeBaseImages } from '../../lib/contextLayers'
import type { CityContextLayerKey, CityContextVisibility } from '../../lib/contextLayers'
import { useState } from 'react'
import MapAssistant from './MapAssistant'
import type { ProfilesDoc as FactsDoc } from '../../lib/jhFacts'
import { CONTEXT_PACKS, type LandcoverMeta, type PackData, loadLandcover, loadPack } from './context/pack'
import { ViewControl } from './context/ViewControl'
import { DistrictMarks, attachDistrictNameTip } from './context/districtMarks'
import { alive, basinAt, districtAt, polygonAt } from './context/geo'
import { setCircleHint } from './context/circleSlabHint'
import { announceCircleSlab, announceCircleSlabReady, onCircleSlabToggle, onOpenSlab, openSlab } from '../../lib/circleSlabBus'
import { CLICKABLE, COLUMN_POPUP, DISTRICT_CLICK_MAX_ZOOM, LAYERS, SRC, SRC_KEYS } from './context/ids'
import { addAll, addColumns, addLazyLayers, removeAll, syncBasemap } from './context/layers'
import { applyOnDemand } from './context/terrain'
import { basemapProvider, maptilerKey } from '../../lib/basemaps'
import { NEAR_SITE_LAYERS, addNearButton, attachStationCheck, attachVillageDetails, attachWaterBodyBlock, popupNode, sitesOf } from './context/popups'
import { REACH_MOUSE, REACH_TOUCH, pickFeature, townDrawn } from './context/pickFeature'
import { siteCenter } from '../../lib/nearSite'
import { loadProfiles } from './context/profiles'
export { CONTEXT_PACKS, hasContextPack } from './context/pack'

export default function CityContextLayers({
  map,
  cityCode,
  visible: visibleProp,
  onVisibleChange,
  showViewControl = false,
  sidePanel = null,
  footer = null,
}: {
  map: maplibregl.Map | null
  cityCode: string | null
  /** Which layers are on. Controlled by the page when `onVisibleChange` is given
   *  (the Map page's Layers menu); otherwise this is only the starting state and
   *  the on-map layer control keeps its own. */
  visible: CityContextVisibility
  onVisibleChange?: (patch: Partial<CityContextVisibility>) => void
  /** Add the layers card, the district picker (3D view and profile) and the legend. */
  showViewControl?: boolean
  /** A column beside the map for the assistant (wide screens). Without it the assistant opens in the floating dock. */
  sidePanel?: HTMLElement | null
  /** A strip under the map and the side column for the sources, across the full width. Without it the strip sits on the map. */
  footer?: HTMLElement | null
}) {
  const navigate = useNavigate()
  // links and the circle drag ask for the 3D slab through a window event; it opens in this same tab
  // (on the development-only "-dev" pages the slab stays on its own no-login page)
  useEffect(() => onOpenSlab((href) => navigate(import.meta.env.DEV && window.location.pathname.endsWith('-dev') ? href.replace('/air-scene', '/air-scene-dev') : href)), [navigate])
  const [local, setLocal] = useState<CityContextVisibility>(visibleProp)
  const visible = onVisibleChange ? visibleProp : local
  const change = (raw: Partial<CityContextVisibility>) => {
    // Satellite, land cover and night lights cover each other: switching one on switches the others off.
    const patch = normalizeBaseImages(raw, visibleRef.current)
    if (onVisibleChange) onVisibleChange(patch)
    else setLocal((v) => ({ ...v, ...patch }))
  }
  const changeRef = useRef(change)
  changeRef.current = change
  const visibleRef = useRef(visible)
  visibleRef.current = visible
  const pack = cityCode ? CONTEXT_PACKS[cityCode] : undefined
  const controlRef = useRef<ViewControl | null>(null)
  const marksRef = useRef<DistrictMarks | null>(null)
  /** Order and opacity of the layers: the viewer's (kept by the control) once it exists, else the default. */
  const restack = (m: maplibregl.Map, v: CityContextVisibility) =>
    controlRef.current ? controlRef.current.applyStack(v) : applyLayerStack(m, defaultStack(), v)
  const traceWaterRef = useRef<((lng: number, lat: number, radiusCells?: number) => void) | null>(null)
  // The "Ask the map" assistant (React, portalled into the map container). Actions run through the same
  // controls the viewer uses: the layer switches and the district picker.
  const [chatOpen, setChatOpen] = useState(false)
  const [chatSlot, setChatSlot] = useState<HTMLElement | null>(null)
  const [resultsSlot, setResultsSlot] = useState<HTMLElement | null>(null)
  const [compareOpen, setCompareOpen] = useState(false)
  const [compareSlot, setCompareSlot] = useState<HTMLElement | null>(null)
  const [openDistrict, setOpenDistrict] = useState<string | null>(null)
  const [districtShapes, setDistrictShapes] = useState<FeatureCollection | null>(null)
  /** while comparing, the pointer's district label adds the figure */
  const tipValuesRef = useRef<((district: string) => string | null) | null>(null)
  const setTipValues = useCallback((f: ((district: string) => string | null) | null) => { tipValuesRef.current = f }, [])

  useEffect(() => {
    if (!alive(map) || !pack) return
    let cancelled = false
    let data: PackData | null = null
    let landcover: LandcoverMeta | null = null
    // A basemap switch rebuilds the style and wipes our layers. isStyleLoaded()
    // is false while the new basemap's tiles load, so do not wait for it:
    // try now, and retry on every idle until the layers are in.
    const ensure = () => {
      if (cancelled || !data || !alive(map) || map.getSource(SRC.state)) return
      try {
        addAll(map, data, visibleRef.current, landcover, pack.base)
        applyOnDemand(map, visibleRef.current)
        restack(map, visibleRef.current)
        void addLazyLayers(map, pack.base, () => visibleRef.current).then((a) => a && restack(map, visibleRef.current))
        controlRef.current?.afterLayersAdded()
        void addColumns(map, pack.base).then(() => controlRef.current?.syncColumns()).catch((err) => console.warn('[CityContextLayers] columns', err))
      } catch {
        try { removeAll(map) } catch { /* partial add: start clean next time */ }
        map.once('idle', ensure)
      }
    }
    const popup = new maplibregl.Popup({ closeButton: true, maxWidth: '260px', className: 'ctx-popup', focusAfterOpen: false })
    /** What a click shows: a card in the side column on a wide screen (with a ring on the map), a popup on a phone. */
    const showInfo = (lngLat: maplibregl.LngLat, content: HTMLElement) => {
      if (controlRef.current?.showInfo(lngLat, content)) {
        popup.remove()
        return
      }
      popup.setLngLat(lngLat).setDOMContent(content).addTo(map)
    }
    const clickable = () =>
      CLICKABLE.filter((id) => map.getLayer(id) && (id !== 'ctx-districts-fill' || map.getZoom() < DISTRICT_CLICK_MAX_ZOOM))
    /** The thing a click at this screen point means: dots and lines need not be hit exactly (see context/pickFeature.ts). */
    const reach = window.matchMedia('(pointer: coarse)').matches ? REACH_TOUCH : REACH_MOUSE
    const pick = (at: { x: number; y: number }) => {
      const open = controlRef.current?.selectedName
      const zoom = map.getZoom()
      return pickFeature(map, at, clickable(), reach, (f) => {
        if (f.layer.id === 'ctx-places-town' && !townDrawn(f.properties?.pop, zoom)) return false
        // with a district open, a dot just outside it is hidden under the cover and must not be picked
        if (!open || f.geometry.type !== 'Point') return true
        const [lng, lat] = f.geometry.coordinates as [number, number]
        return districtAt(data?.districts, lng, lat) === open
      })
    }
    const showElevation = (at: maplibregl.LngLat, extra?: HTMLElement) => {
      const el = extra ?? document.createElement('div')
      if (!extra) el.className = 'min-w-[150px] py-2 pl-3 pr-8 text-xs text-slate-700'
      const row = document.createElement('div')
      row.className = `${extra ? 'mt-2 border-t border-slate-200/80 pt-2' : ''}${extra?.dataset.variant === 'card' ? ' px-4 pb-3' : ''} flex items-baseline justify-between gap-4`
      const lab = document.createElement('span')
      lab.className = 'text-[11px] text-slate-500'
      lab.textContent = 'Surface elevation'
      const val = document.createElement('span')
      val.className = 'text-base font-semibold tabular-nums leading-none text-slate-900'
      val.textContent = '…'
      row.append(lab, val)
      el.appendChild(row)
      if (!extra) {
        const src = document.createElement('p')
        src.className = 'mt-1 text-[10px] leading-none text-slate-400'
        src.textContent = basemapProvider() === 'maptiler' && maptilerKey() ? 'MapTiler terrain, about 30 m grid; includes tree tops' : 'AWS Terrain Tiles (SRTM and others), about 30 m grid; includes tree tops'
        el.appendChild(src)
      }
      showInfo(at, el)
      elevationAt(at.lng, at.lat).then((h) => {
        val.textContent = h == null ? 'Not available' : `${h.toLocaleString('en-IN')} m`
      })
    }
    /** Trace the water from a point and show the answer on the water card. */
    const traceWater = (lng: number, lat: number, radiusCells?: number) => {
      const ctrl = controlRef.current
      if (!ctrl) return
      ctrl.setWaterStatus('Tracing the water (the first time this loads about 10 MB of terrain data)…')
      const look = {
        inState: (x: number, y: number) => polygonAt(data?.state, x, y) != null,
        district: (x: number, y: number) => districtAt(data?.districts, x, y),
        basin: (x: number, y: number) => basinAt(data?.basins, x, y),
      }
      followWater(map, pack.base, lng, lat, look, radiusCells)
        .then((r) => ('error' in r ? ctrl.showWaterError(r.error) : ctrl.showWater(r)))
        .catch((err) => { console.warn('[CityContextLayers] water', err); ctrl.showWaterError('The flow data could not be loaded.') })
    }
    traceWaterRef.current = traceWater
    const onClick = (e: maplibregl.MapMouseEvent) => {
      // Following water (started by the assistant) is on: the click traces water instead of opening a popup.
      if (controlRef.current?.waterActive) {
        traceWater(e.lngLat.lng, e.lngLat.lat)
        return
      }
      const inDistrict = controlRef.current?.selectedName != null
      // With a district open, the rest of the state is covered: a click there does nothing.
      if (inDistrict && districtAt(data?.districts, e.lngLat.lng, e.lngLat.lat) !== controlRef.current?.selectedName) return
      const in3D = controlRef.current?.is3D === true
      const picked = pick(e.point)
      const f = picked?.feature
      if (!picked || !f || (inDistrict && picked.id === 'ctx-districts-fill')) {
        // On bare ground in 3D, or with the elevation colours on, a click gives the height there.
        if (in3D || visibleRef.current.elevation) showElevation(e.lngLat)
        return
      }
      if (picked.id === 'ctx-districts-fill' && controlRef.current) {
        controlRef.current.selectDistrict(String(f.properties?.name))
        return
      }
      // a dot can be picked from a little way off, so facts about "where it is" come from the dot, not from where the click landed
      const spot = f.geometry.type === 'Point' ? maplibregl.LngLat.convert(f.geometry.coordinates as [number, number]) : e.lngLat
      const node = popupNode(f.properties ?? {}, COLUMN_POPUP[picked.id] ?? picked.id, districtAt(data?.districts, spot.lng, spot.lat), basinAt(data?.basins, spot.lng, spot.lat), controlRef.current?.usesColumn() ? 'card' : 'popup')
      if (picked.id === 'ctx-places-village') attachVillageDetails(node, pack.base)
      if (picked.id === 'ctx-waterbodies') attachWaterBodyBlock(node, pack.base)
      if (picked.id === 'ctx-airmonitors') attachStationCheck(node, pack.base)
      const siteKind = NEAR_SITE_LAYERS[COLUMN_POPUP[picked.id] ?? picked.id]
      const at = siteKind && f.geometry ? siteCenter(f.geometry) : null
      if (siteKind && at) {
        const only = sitesOf(f.properties ?? {})
        const own = only.length === 1 ? only[0].name : f.properties?.name
        const name = typeof own === 'string' && own ? own : null
        addNearButton(node, () => {
          popup.remove()
          controlRef.current?.hideInfo()
          controlRef.current?.showNear({ name, layerKey: siteKind.key, layerLabel: siteKind.label, lng: at.lng, lat: at.lat }, () => {
            const open = controlRef.current?.selectedName
            return open ? (p) => districtAt(data?.districts, p.lng, p.lat) === open : undefined
          })
        })
      }
      if (in3D) showElevation(spot, node)
      else showInfo(spot, node)
    }
    let hovering = false
    const onMove = (e: maplibregl.MapMouseEvent) => {
      if (controlRef.current?.waterActive) return
      const hit = pick(e.point) != null
      // Only touch the cursor when hovering our features, so other layers' cursors are left alone.
      if (hit) map.getCanvas().style.cursor = 'pointer'
      else if (map.getCanvas().style.cursor === 'pointer' && hovering) map.getCanvas().style.cursor = ''
      hovering = hit
    }
    Promise.all([loadPack(pack.base), loadLandcover(pack.base)])
      .then(([d, lc]) => {
        data = d
        landcover = lc
        ensure()
      })
      .catch((err) => console.warn('[CityContextLayers]', err))
    // Free movement for the 3D views: rotate, tilt up to 80°, keyboard.
    const prevMaxPitch = map.getMaxPitch()
    const prevRotate = map.dragRotate.isEnabled()
    map.setMaxPitch(80)
    map.dragRotate.enable()
    map.touchZoomRotate.enableRotation()
    map.touchPitch.enable()
    map.keyboard.enable()
    // Per-layer loading state, shown next to each checkbox.
    const onSourceData = (e: maplibregl.MapSourceDataEvent) => {
      if (e.sourceId && SRC_KEYS[e.sourceId] && e.sourceDataType !== 'metadata' && map.isSourceLoaded(e.sourceId)) {
        controlRef.current?.setSourceState(e.sourceId, 'ok')
      }
    }
    const onMapError = (e: { sourceId?: string; error?: { message?: string } }) => {
      if (e.sourceId && SRC_KEYS[e.sourceId]) {
        console.warn('[CityContextLayers] could not load', e.sourceId, e.error?.message)
        controlRef.current?.setSourceState(e.sourceId, 'failed')
      }
    }
    map.on('sourcedata', onSourceData)
    map.on('error', onMapError)
    map.on('style.load', ensure)
    map.on('styledata', ensure)
    map.on('click', onClick)
    map.on('mousemove', onMove)
    // which district is which: answers mark their districts, and the pointer shows the name under it
    const marks = new DistrictMarks(map, () => data?.districts, pack.regionBounds, (name) => controlRef.current?.selectDistrict(name))
    marksRef.current = marks
    const detachTip = attachDistrictNameTip(map, () => data?.districts, () => controlRef.current?.selectedName != null || controlRef.current?.waterActive === true || controlRef.current?.circlePicking === true, (name) => tipValuesRef.current?.(name) ?? null)
    return () => {
      detachTip()
      marks.clear()
      marksRef.current = null
      cancelled = true
      map.off('style.load', ensure)
      map.off('styledata', ensure)
      map.off('sourcedata', onSourceData)
      map.off('error', onMapError)
      map.off('click', onClick)
      map.off('mousemove', onMove)
      popup.remove()
      try {
        map.setMaxPitch(prevMaxPitch)
        if (!prevRotate) map.dragRotate.disable()
        removeAll(map)
      } catch {
        // the map may already be removed on unmount
      }
    }
  }, [map, pack])

  useEffect(() => {
    if (!alive(map) || !pack || !showViewControl) return
    const ctrl = new ViewControl(pack, () => visibleRef.current, (patch) => changeRef.current(patch))
    map.addControl(ctrl, 'top-left')
    // Compass and tilt indicator: drag to tilt/turn, click to reset north. It only matters once the map is tilted or
    // turned (the district 3D view), so it is hidden while the map is flat and north is up.
    const nav = new maplibregl.NavigationControl({ showZoom: false, showCompass: true, visualizePitch: true })
    map.addControl(nav, 'bottom-right')
    // Circle slab: the header's circle button starts and stops picking a centre; the note and Esc live here with the map
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && ctrl.circlePicking) ctrl.stopCirclePick()
    }
    ctrl.onCirclePick = (on) => {
      setCircleHint(map.getContainer(), on)
      announceCircleSlab(on)
    }
    let packData: PackData | null = null // the layer data, for the circle tool (the map's own copy is in the effect above)
    ctrl.circleHooks = {
      inState: (x, y) => polygonAt(packData?.state, x, y) != null,
      // a plain click: the card for that point, with the radius box
      onPoint: (lng, lat) => {
        ctrl.stopCirclePick()
        ctrl.hideInfo()
        ctrl.showNear({ name: null, layerKey: 'point', layerLabel: 'A point you chose on the map', lng, lat }, () => {
          const open = controlRef.current?.selectedName
          return open ? (p) => districtAt(packData?.districts, p.lng, p.lat) === open : undefined
        })
      },
      // a drag: the slab of that circle opens straight away, in this same tab (Back to platform returns to the map)
      onCircle: (lng, lat, km) => {
        ctrl.stopCirclePick()
        openSlab(`/air-scene?lat=${lat.toFixed(4)}&lon=${lng.toFixed(4)}&km=${km}`)
      },
    }
    const stopCircleListen = onCircleSlabToggle(() => (ctrl.circlePicking ? ctrl.stopCirclePick() : ctrl.startCirclePick()))
    document.addEventListener('keydown', onEsc)
    announceCircleSlabReady(true)
    const compass = map.getContainer().querySelector('.maplibregl-ctrl-compass')?.parentElement ?? null
    const syncCompass = () => {
      const shown = map.getPitch() > 1 || Math.abs(map.getBearing()) > 1
      if (compass) compass.style.display = shown ? '' : 'none'
      // the Ask the map button steps aside for the compass (it shares the bottom-right corner)
      map.getContainer().classList.toggle('has-compass', shown)
    }
    syncCompass()
    map.on('pitch', syncCompass)
    map.on('rotate', syncCompass)
    controlRef.current = ctrl
    ctrl.onSelect = (name) => { if (name) marksRef.current?.clear(); setOpenDistrict(name) }
    ctrl.onCompare = () => setCompareOpen((was) => !was)
    setCompareSlot(ctrl.compareSlot)
    ctrl.waterClear = () => { if (alive(map)) clearWaterOverlay(map) }
    ctrl.waterTrace = (lng, lat, r) => traceWaterRef.current?.(lng, lat, r)
    setChatSlot(ctrl.chatSlot)
    setResultsSlot(ctrl.resultsSlot)
    if (map.getSource(SRC.state)) ctrl.afterLayersAdded()
    loadPack(pack.base)
      .then((d) => {
        packData = d
        ctrl.setPackData(d)
        setDistrictShapes(d.districts)
      })
      .catch(() => {})
    return () => {
      controlRef.current = null
      setChatSlot(null)
      setResultsSlot(null)
      setCompareSlot(null)
      try {
        map.off('pitch', syncCompass)
        map.off('rotate', syncCompass)
        map.removeControl(nav)
        stopCircleListen()
        announceCircleSlabReady(false)
        document.removeEventListener('keydown', onEsc)
        if (ctrl.circlePicking) ctrl.stopCirclePick()
        map.removeControl(ctrl)
      } catch {
        // map already removed
      }
    }
  }, [map, pack, showViewControl])

  useEffect(() => {
    if (!alive(map) || !pack) return
    for (const [key, ids] of Object.entries(LAYERS)) {
      for (const id of ids) {
        if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', visible[key as CityContextLayerKey] ? 'visible' : 'none')
      }
    }
    if (map.getSource(SRC.state)) {
      applyOnDemand(map, visible)
      restack(map, visible)
      // the first switch-on of a heavy layer adds it now
      void addLazyLayers(map, pack.base, () => visibleRef.current).then((a) => a && restack(map, visibleRef.current))
      // Basemap features are hidden only while ours of the same kind are shown.
      syncBasemap(map, visible)
    }
    controlRef.current?.refreshLegend()
    controlRef.current?.setVisible(visible)
  }, [map, pack, visible])

  // "Compare districts": opening it clears the assistant's marks, so the map shows one thing at a time
  useEffect(() => {
    if (compareOpen) marksRef.current?.clear()
    controlRef.current?.showCompare(compareOpen)
  }, [compareOpen, compareSlot, sidePanel])
  useEffect(() => { controlRef.current?.setFooter(footer); controlRef.current?.setSidePanel(sidePanel); controlRef.current?.setChatOpen(chatOpen) }, [map, pack, chatOpen, sidePanel, footer])
  // The map follows its container when the side column opens or closes.
  useEffect(() => {
    if (!alive(map) || typeof ResizeObserver === 'undefined') return
    let raf = 0
    const ro = new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { if (alive(map)) map.resize() }) })
    ro.observe(map.getContainer())
    return () => { cancelAnimationFrame(raf); ro.disconnect() }
  }, [map])
  const [factsDoc, setFactsDoc] = useState<FactsDoc | null>(null)
  useEffect(() => {
    if (!pack || !showViewControl) return
    let live = true
    loadProfiles(pack.base).then((d) => { if (live) setFactsDoc(d as unknown as FactsDoc | null) })
    return () => { live = false }
  }, [pack, showViewControl])
  if (!alive(map) || !pack || !showViewControl) return null
  return (
    <>
    {compareOpen && compareSlot && factsDoc && createPortal(
      <CompareDistricts map={map} doc={factsDoc} districts={districtShapes} selected={openDistrict}
        onPick={(name) => controlRef.current?.selectDistrict(name)} onClose={() => setCompareOpen(false)} onValues={setTipValues} stateBounds={pack.regionBounds} />,
      compareSlot,
    )}
    <MapAssistant
      container={map.getContainer()}
      slot={chatSlot}
      docked={sidePanel != null && typeof window !== 'undefined' && window.innerWidth >= 768}
      resultsSlot={resultsSlot}
      open={chatOpen}
      onOpenChange={setChatOpen}
      layers={CONTEXT_LAYER_DEFS.map((d) => ({ key: d.key, label: d.label, note: d.note }))}
      profiles={factsDoc}
      handlers={{
        setLayers: (patch) => changeRef.current(patch as Partial<CityContextVisibility>),
        goDistrict: (name) => controlRef.current?.selectDistrict(name, true, true),
        goPlace: (lng, lat, _name, zoom = 11.5) => {
          controlRef.current?.selectDistrict(null, false)
          map.flyTo({ center: [lng, lat], zoom, pitch: 0, bearing: 0, duration: 1400 })
        },
        getState: () => ({
          layers_on: Object.entries(visibleRef.current).filter(([, on]) => on).map(([k]) => k),
          district: controlRef.current?.selectedName ?? null,
          zoom: map.getZoom(),
          view3d: controlRef.current?.is3D === true,
        }),
        onResults: (has) => controlRef.current?.showResults(has),
        markDistricts: (list, places) => {
          if (list?.length || places?.length) setCompareOpen(false)
          // an open district covers the rest of the state: go back to the whole state before marking several
          if (list?.length && controlRef.current?.selectedName) controlRef.current.selectDistrict(null)
          marksRef.current?.show(list, places)
        },
        hoverDistrict: (name) => marksRef.current?.emphasise(name),
        followWater: (lng, lat) => controlRef.current?.startWater(lng, lat),
        styleLayers: (items, reset) => controlRef.current?.styleLayers(items, reset) ?? [],
        zoom: (direction) => (direction === 'in' ? map.zoomIn({ duration: 600 }) : map.zoomOut({ duration: 600 })),
      }}
    />
    </>
  )
}
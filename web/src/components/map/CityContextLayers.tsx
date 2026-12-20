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
import { parseCircle } from '../../lib/airScene'
import { recordSubject } from '../../lib/records'
import { parseShape, shapeText } from '../../lib/drawnShape'
import { currentHighlight, onHighlight, setHighlight, type Highlight } from '../../lib/mapHighlight'
import { clearHighlight, drawHighlight, highlightFeatures } from './context/highlight'
import { applyLayerStack } from './context/stack'
import { defaultStack } from '../../lib/layerStack'
import { useCallback, useEffect, useRef, useMemo } from 'react'
import { createPortal } from 'react-dom'
import type { FeatureCollection } from 'geojson'
import { CompareDistricts } from './CompareDistricts'
import { useNavigate } from 'react-router-dom'
import * as maplibregl from '../../lib/maplibre'
import { elevationAt } from '../../lib/elevation'
import { clearWaterOverlay, followRegionWater, followWater } from './waterTool'
import { publishRegionWater } from '../../lib/slabRegionWater'
import { CONTEXT_LAYER_DEFS, normalizeBaseImages, onlyHere } from '../../lib/contextLayers'
import type { CityContextLayerKey, CityContextVisibility } from '../../lib/contextLayers'
import { useState } from 'react'
import MapAssistant from './MapAssistant'
import { IS_INDIA, MAP_STATE, STATES, openState } from '../../lib/mapState'
import { framePadding, justTappedHandle } from './context/phoneSheet'
import LearnPanel from '../geography/LearnPanel'
import SlabStage from './SlabStage'
import type { SlabSide } from '../../pages/AirScenePage'
import { DRAPE_KEYS } from '../../lib/airSceneDrape'
import { GeoNav } from '../geography/content'
import DistrictSheet from './DistrictSheet'
import type { ProfileSlots } from './context/profilePanel'
import { loadGeography, subjectFor, type Geography } from '../../lib/geography'
import { districtSlug } from '../../lib/airScene'
import { onOpenLearn, type LearnSubject } from '../../lib/learnBus'
import type { ProfilesDoc as FactsDoc } from '../../lib/jhFacts'
import { CONTEXT_PACKS, type LandcoverMeta, type PackData, loadLandcover, loadPack } from './context/pack'
import { ViewControl } from './context/ViewControl'
import { DistrictMarks, attachDistrictNameTip } from './context/districtMarks'
import { alive, basinAt, bboxOf, districtAt, polygonAt } from './context/geo'
import { setCircleHint } from './context/circleSlabHint'
import { RecenterControl } from './context/RecenterControl'
import { setMapCoords } from '../../lib/mapCoords'
import { announceCircleSlab, announceCircleSlabReady, onCircleSlabToggle, onOpenSlab, openSlab } from '../../lib/circleSlabBus'
import { attachRiverHistory } from './context/riverChart'
import { CLICKABLE, COLUMN_POPUP, DISTRICT_CLICK_MAX_ZOOM, LAYERS, SRC, SRC_KEYS } from './context/ids'
import { addAll, addColumns, addLazyLayers, removeAll, syncBasemap } from './context/layers'
import { applyOnDemand } from './context/terrain'
import { basemapProvider, maptilerKey } from '../../lib/basemaps'
import { addPlaceReportButton, openPlaceReport } from './context/placeReport'
import { NEAR_SITE_LAYERS, addNearButton, attachCasteTribe, attachStationCheck, attachVillageDetails, attachWaterBodyBlock, popupNode, sitesOf } from './context/popups'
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
  leftPanel = null,
  phoneBar = null,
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
  /** The new desktop layout: a panel left of the map for the area and the layers; the tools then go to the page header. */
  leftPanel?: HTMLElement | null
  /** The phone layout: the bar under the map for its four buttons. */
  phoneBar?: HTMLElement | null
}) {
  const navigate = useNavigate()
  // links and the circle drag ask for the 3D slab through a window event; it opens in this same tab
  // (on the development-only "-dev" pages the slab stays on its own no-login page)
  // (the new layout opens it in the map's place instead)
  const openModelRef = useRef<(query: string) => void>(() => {})
  useEffect(() => onOpenSlab((href) => {
    if (columnRef.current) openModelRef.current(href.split('?')[1] ?? '')
    else navigate(import.meta.env.DEV && window.location.pathname.endsWith('-dev') ? href.replace('/air-scene', '/air-scene-dev') : href)
  }), [navigate])
  const [local, setLocal] = useState<CityContextVisibility>(visibleProp)
  const chosen = onVisibleChange ? visibleProp : local
  const visible = useMemo(() => onlyHere(chosen), [chosen])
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
  const traceRegionWaterRef = useRef<((name: string, rings: [number, number][][]) => void) | null>(null)
  const traceWaterRef = useRef<((lng: number, lat: number, radiusCells?: number) => void) | null>(null)
  /** Opens the details card of the site at a position by sending the click the map would get there (the assistant's "open this site's card"). */
  const openCardRef = useRef<((lng: number, lat: number) => void) | null>(null)
  // The "Ask the map" assistant (React, portalled into the map container). Actions run through the same
  // controls the viewer uses: the layer switches and the district picker.
  const [chatOpen, setChatOpen] = useState(false)
  const [chatSlot, setChatSlot] = useState<HTMLElement | null>(null)
  const [resultsSlot, setResultsSlot] = useState<HTMLElement | null>(null)
  const [compareOpen, setCompareOpen] = useState(false)
  const [compareSlot, setCompareSlot] = useState<HTMLElement | null>(null)
  const [openDistrict, setOpenDistrict] = useState<string | null>(null)
  // "Learn more": the subjects opened one from another; the last is on screen. Empty: the map as usual.
  const [learnTrail, setLearnTrail] = useState<LearnSubject[]>([])
  const learning = learnTrail[learnTrail.length - 1] ?? null
  const learnRef = useRef<((subject: LearnSubject) => void) | null>(null)
  const circleClick = useRef(0)
  const popupRef = useRef<maplibregl.Popup | null>(null)
  // the new desktop layout: the place for a story, the district panel's places, and the geography they are filled from
  const [column, setColumn] = useState<{ story: HTMLElement } | null>(null)
  const [slabSide, setSlabSide] = useState<SlabSide | null>(null)
  const columnRef = useRef(column)
  columnRef.current = column
  const [profileSlots, setProfileSlots] = useState<ProfileSlots | null>(null)
  // new layout: the 3D model in the map's place. `query` is set for a circle; otherwise it is the open district's model.
  const [model, setModel] = useState<{ query: string | null } | null>(null)
  const [geography, setGeography] = useState<Geography | null>(null)
  const shapesRef = useRef<FeatureCollection | null>(null)
  const beforeLearn = useRef<{ center: maplibregl.LngLat; zoom: number; pitch: number; bearing: number; district: string | null } | null>(null)
  const showLearn = useCallback((subject: LearnSubject) => {
    // new layout: a district has one panel, the district's own: open that instead of a second story about it
    if (columnRef.current && subject.kind === 'district') {
      const name = shapesRef.current?.features.map((f) => String(f.properties?.name)).find((n) => districtSlug(n) === subject.slug)
      if (name) {
        beforeLearn.current = null
        setLearnTrail([])
        controlRef.current?.selectDistrict(name)
        return
      }
    }
    setModel(null) // a story is told on the map
    setLearnTrail((t) => {
      const last = t[t.length - 1]
      return last?.kind === subject.kind && last.slug === subject.slug ? t : [...t, subject]
    })
  }, [])
  const closeLearn = useCallback(() => setLearnTrail([]), [])
  const closeModel = useCallback(() => setModel(null), [])
  /** "area=…" opens that district's model; anything else (a circle) is shown as it is. */
  const showModel = useCallback((query: string) => {
    const area = new URLSearchParams(query).get('area')
    const name = area ? shapesRef.current?.features.map((f) => String(f.properties?.name)).find((n) => districtSlug(n) === area) : undefined
    setLearnTrail([])
    if (name) controlRef.current?.selectDistrict(name)
    setModel({ query: name || !query ? null : query })
  }, [])
  openModelRef.current = showModel
  useEffect(() => onOpenLearn(showLearn), [showLearn])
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
    popupRef.current = popup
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
        src.textContent = basemapProvider() === 'maptiler' && maptilerKey() ? 'MapTiler terrain, about 30 m grid; includes tree tops' : 'FABDEM, about 30 m grid: the ground with trees and buildings taken out, as it was in 2011–2015'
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
        inState: (x: number, y: number) => !data?.state || polygonAt(data.state, x, y) != null, // not loaded yet: nothing is ruled out
        district: (x: number, y: number) => districtAt(data?.districts, x, y),
        basin: (x: number, y: number) => basinAt(data?.basins, x, y),
      }
      followWater(map, pack.base, lng, lat, look, radiusCells)
        .then((r) => {
          if ('error' in r) { ctrl.showWaterError(r.error); return }
          const open = ctrl.selectedName
          ctrl.showWater(r, open ? (p) => districtAt(data?.districts, p.lng, p.lat) === open : undefined)
        })
        .catch((err) => { console.warn('[CityContextLayers] water', err); ctrl.showWaterError('The flow data could not be loaded.') })
    }
    traceWaterRef.current = traceWater
    /** Trace the water of an area (a district or a drawn shape) and show the answer on the water card. */
    const traceRegionWater = (name: string, rings: [number, number][][]) => {
      const ctrl = controlRef.current
      if (!ctrl) return
      const look = {
        inState: (x: number, y: number) => !data?.state || polygonAt(data.state, x, y) != null,
        district: (x: number, y: number) => districtAt(data?.districts, x, y),
        basin: (x: number, y: number) => basinAt(data?.basins, x, y),
      }
      followRegionWater(map, pack.base, name, rings, look)
        .then((r) => {
          if ('error' in r) { ctrl.showWaterError(r.error); return }
          ctrl.showRegionWater(r)
          publishRegionWater({ name: r.name, ...r.slab })
        })
        .catch((err) => { console.warn('[CityContextLayers] region water', err); ctrl.showWaterError('The flow data could not be loaded.') })
    }
    traceRegionWaterRef.current = traceRegionWater
    const onClick = (e: maplibregl.MapMouseEvent) => {
      if (Date.now() - circleClick.current < 400) return // the circle tool has just answered this click
      if (justTappedHandle()) return // the panel's handle was just tapped: this click is not for the map
      // Following water (started by the assistant) is on: the click traces water instead of opening a popup.
      if (controlRef.current?.waterActive) {
        traceWater(e.lngLat.lng, e.lngLat.lat)
        return
      }
      const inDistrict = controlRef.current?.selectedName != null
      // With a district open, the rest of the state is covered: a click there does nothing.
      if (inDistrict && districtAt(data?.districts, e.lngLat.lng, e.lngLat.lat) !== controlRef.current?.selectedName) return
      // With "Learn more" open, a tap on a dam, river or district shows its story; nothing else answers.
      if (learnRef.current) {
        const dot = map.getLayer('learn-dams') ? map.queryRenderedFeatures(e.point, { layers: ['learn-dams'] })[0] : undefined
        const hit = pick(e.point)
        const next = dot ? { kind: 'dam' as const, slug: String(dot.properties?.slug) } : hit ? subjectFor(hit.id, hit.feature.properties?.name, hit.feature.properties?.district) ?? recordSubject(COLUMN_POPUP[hit.id] ?? hit.id, hit.feature.properties ?? {}) : null
        if (next) { popup.remove(); learnRef.current(next) }
        return
      }
      const in3D = controlRef.current?.is3D === true
      const picked = pick(e.point)
      const f = picked?.feature
      // a town's area shows only for the town just pressed
      if (picked?.id === 'ctx-places-town') setHighlight({ kind: 'town', district: String(f?.properties?.district), town: String(f?.properties?.name) })
      else if (currentHighlight()?.kind === 'town') setHighlight(null)
      if (!picked || !f || (inDistrict && picked.id === 'ctx-districts-fill')) {
        // On bare ground in 3D, or with the elevation colours on, a click gives the height there.
        if (in3D || visibleRef.current.elevation) showElevation(e.lngLat)
        return
      }
      if (picked.id === 'ctx-districts-fill' && IS_INDIA) {
        const name = String(f.properties?.name)
        const state = STATES.find((s) => s.name === name)
        if (state) { openState(state.slug); return }
        const note = document.createElement('div')
        note.className = 'py-2 pl-3 pr-8 text-xs text-slate-700'
        note.textContent = `${name}: layers are not added yet.`
        popup.setLngLat(e.lngLat).setDOMContent(note).addTo(map)
        return
      }
      if (picked.id === 'ctx-districts-fill' && controlRef.current) {
        controlRef.current.selectDistrict(String(f.properties?.name))
        return
      }
      // a dot can be picked from a little way off, so facts about "where it is" come from the dot, not from where the click landed
      const spot = f.geometry.type === 'Point' ? maplibregl.LngLat.convert(f.geometry.coordinates as [number, number]) : e.lngLat
      const node = popupNode(f.properties ?? {}, COLUMN_POPUP[picked.id] ?? picked.id, districtAt(data?.districts, spot.lng, spot.lat), basinAt(data?.basins, spot.lng, spot.lat), controlRef.current?.usesColumn() ? 'card' : 'popup')
      if (picked.id === 'ctx-places-village' && MAP_STATE.full) attachVillageDetails(node, pack.base)
      if (MAP_STATE.full && (picked.id === 'ctx-places-village' || picked.id === 'ctx-places-town')) attachCasteTribe(node, pack.base)
      if (MAP_STATE.full && (picked.id === 'ctx-places-village' || picked.id === 'ctx-places-town')) {
        const props = f.properties ?? {}
        const district = typeof props.district === 'string' ? props.district : districtAt(data?.districts, spot.lng, spot.lat)
        addPlaceReportButton(node, () => {
          popup.remove()
          void openPlaceReport(pack.base, { kind: props.kind === 'village' ? 'village' : props.kind === 'city' ? 'city' : 'town', name: String(props.name ?? ''), district, props }, { lng: spot.lng, lat: spot.lat })
        })
      }
      if (picked.id === 'ctx-waterbodies') attachWaterBodyBlock(node, pack.base)
      if (picked.id === 'ctx-airmonitors') attachStationCheck(node, pack.base)
      if (picked.id === 'ctx-riverquality') attachRiverHistory(node, pack.base)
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
    // The assistant opens a site's card: after the map has flown there and drawn it, the real click handler is run on the site's own position,
    // so the card is exactly the one a viewer gets by clicking, with the same figures and sources. It tries for about three seconds
    // (the layer was only just switched on) and then gives up quietly: the map is already at the site with its layer on.
    openCardRef.current = (lng, lat) => {
      let tries = 0
      const attempt = () => {
        if (map.isMoving() || !map.loaded()) {
          if (++tries < 12) window.setTimeout(attempt, 300)
          return
        }
        const point = map.project([lng, lat])
        if (!pick(point)) {
          if (++tries < 12) window.setTimeout(attempt, 300)
          return
        }
        onClick({ point, lngLat: new maplibregl.LngLat(lng, lat), originalEvent: new MouseEvent('click') } as unknown as maplibregl.MapMouseEvent)
        window.setTimeout(() => controlRef.current?.showDetailsTab(), 150) // the card is in the Details tab; the chat's tab may be in front
      }
      window.setTimeout(attempt, 600)
    }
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
      openCardRef.current = null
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
    // a way back when the map has been dragged away: the whole state, or the open district, framed again
    const recentre = new RecenterControl(() => controlRef.current?.recenter())
    map.addControl(recentre, 'bottom-right')
    // it shows once the visitor moves the map away (a drag or a zoom they made), and goes when a place or the full view has framed it again
    // One button for both uses (it replaces the separate compass and tilt indicator): it shows when the visitor has dragged, zoomed, turned or tilted the map,
    // and a click frames the place again, north up. The tilt of the 3D button is kept (recenter in ViewControl).
    let movedAway = false
    const paintRecentre = () => {
      recentre.setShown(movedAway)
      map.getContainer().classList.toggle('has-compass', movedAway) // the Ask the map button steps aside for it (it shares the bottom-right corner)
    }
    const away = (e: { originalEvent?: unknown }) => { if (e.originalEvent) { movedAway = true; paintRecentre() } }
    const framed = (e: { originalEvent?: unknown }) => { if (!e.originalEvent) { movedAway = false; paintRecentre() } }
    for (const ev of ['dragstart', 'zoomstart', 'rotatestart', 'pitchstart'] as const) map.on(ev, away)
    const needle = () => recentre.setView(map.getBearing())
    needle()
    map.on('rotate', needle)
    map.on('moveend', framed)
    // latitude and longitude for the header: under the pointer while it is over the map, the middle of the map otherwise
    const centreCoords = () => { const c = map.getCenter(); setMapCoords({ lat: c.lat, lng: c.lng, at: 'centre' }) }
    const pointerCoords = (e: maplibregl.MapMouseEvent) => setMapCoords({ lat: e.lngLat.lat, lng: e.lngLat.lng, at: 'pointer' })
    centreCoords()
    map.on('mousemove', pointerCoords)
    map.getCanvas().addEventListener('mouseleave', centreCoords)
    map.on('moveend', centreCoords)
    // a point typed into the header: fly there and mark it (one mark at a time; Esc or a new point clears it)
    let mark: maplibregl.Marker | null = null
    const onGoto = (e: Event) => {
      const d = (e as CustomEvent<{ lat: number; lng: number }>).detail
      mark?.remove()
      const el = document.createElement('div')
      el.setAttribute('data-goto-mark', '')
      el.title = `${d.lat.toFixed(4)}, ${d.lng.toFixed(4)}`
      el.style.cssText = 'width:18px;height:18px;border-radius:9px;background:#B91C1C;border:3px solid #fff;box-shadow:0 0 0 1.5px #B91C1C,0 2px 6px rgba(0,0,0,.35)'
      mark = new maplibregl.Marker({ element: el }).setLngLat([d.lng, d.lat]).addTo(map)
      map.flyTo({ center: [d.lng, d.lat], zoom: Math.max(map.getZoom(), 11), duration: 1200 })
    }
    const clearMark = (e: KeyboardEvent) => { if (e.key === 'Escape' && mark) { mark.remove(); mark = null } }
    window.addEventListener('vg:goto', onGoto)
    window.addEventListener('keydown', clearMark)
    // Circle slab: the header's circle button starts and stops picking a centre; the note and Esc live here with the map
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && ctrl.circlePicking) ctrl.stopCirclePick()
      if (e.key === 'Escape' && ctrl.pointPicking) ctrl.stopPointPick()
    }
    ctrl.onCirclePick = (on) => {
      setCircleHint(map.getContainer(), on, ctrl.drawShape, () => ctrl.stopCirclePick(), { undo: () => ctrl.polygonUndo(), finish: () => ctrl.polygonFinish() })
      announceCircleSlab(on)
    }
    let packData: PackData | null = null // the layer data, for the circle tool (the map's own copy is in the effect above)
    ctrl.waterSlabHook = (lng, lat, km) => openSlab(`/air-scene?lat=${lat.toFixed(4)}&lon=${lng.toFixed(4)}&km=${km}&water=1`)
    ctrl.circleHooks = {
      inState: (x, y) => polygonAt(packData?.state, x, y) != null,
      // a plain click with a drawing tool: nothing opens (the facts around a point have their own button), and the map's popups stay shut for it
      onClick: () => { circleClick.current = Date.now() },
      // a drag: the slab of that circle opens straight away, in this same tab (Back to map returns to it)
      onCircle: (lng, lat, km) => {
        ctrl.stopCirclePick()
        openSlab(`/air-scene?lat=${lat.toFixed(4)}&lon=${lng.toFixed(4)}&km=${km}`)
      },
      onShape: (ring) => {
        ctrl.stopCirclePick()
        openSlab(`/air-scene?shape=${shapeText(ring)}`)
      },
    }
    // "Around a point": the card for the place clicked, with the radius box (its own tool, never started by the drawing tools)
    ctrl.pointHooks = {
      inState: (x, y) => polygonAt(packData?.state, x, y) != null,
      onPoint: (lng, lat) => {
        circleClick.current = Date.now()
        ctrl.stopPointPick()
        ctrl.hideInfo()
        ctrl.showNear({ name: null, layerKey: 'point', layerLabel: 'A point you chose on the map', lng, lat }, () => {
          const open = controlRef.current?.selectedName
          return open ? (p) => districtAt(packData?.districts, p.lng, p.lat) === open : undefined
        })
      },
    }
    const stopCircleListen = onCircleSlabToggle(() => (ctrl.circlePicking ? ctrl.stopCirclePick() : ctrl.startCirclePick()))
    document.addEventListener('keydown', onEsc)
    announceCircleSlabReady(true)
    controlRef.current = ctrl
    ctrl.onSelect = (name) => {
      if (name) marksRef.current?.clear()
      setOpenDistrict(name)
      // new layout: picking a district puts a river or dam's story away
      if (name && columnRef.current && beforeLearn.current) { beforeLearn.current = null; setLearnTrail([]) }
      if (name) setModel((m) => (m ? { query: null } : m))
      // new layout: the district's page has its own standing charts, so the all-districts comparison is put away
      if (name && columnRef.current) setCompareOpen(false)
    }
    ctrl.onModel = (on) => {
      if (!on) { setModel(null); return }
      setLearnTrail([])
      setCompareOpen(false)
      setModel((m) => m ?? { query: null })
    }
    ctrl.onCompare = () => {
      setModel(null) // districts are compared on the map
      if (columnRef.current) setLearnTrail([])
      setCompareOpen((was) => !was)
    }
    setCompareSlot(ctrl.compareSlot)
    ctrl.waterClear = () => { if (alive(map)) clearWaterOverlay(map) }
    ctrl.waterTrace = (lng, lat, r) => traceWaterRef.current?.(lng, lat, r)
    ctrl.regionWaterTrace = (name, rings) => traceRegionWaterRef.current?.(name, rings)
    setChatSlot(ctrl.chatSlot)
    setResultsSlot(ctrl.resultsSlot)
    if (map.getSource(SRC.state)) ctrl.afterLayersAdded()
    loadPack(pack.base)
      .then((d) => {
        packData = d
        ctrl.setPackData(d)
        setDistrictShapes(d.districts)
        shapesRef.current = d.districts
      })
      .catch(() => {})
    return () => {
      controlRef.current = null
      setChatSlot(null)
      setResultsSlot(null)
      setCompareSlot(null)
      setColumn(null)
      setProfileSlots(null)
      setModel(null)
      try {
        for (const ev of ['dragstart', 'zoomstart', 'rotatestart', 'pitchstart'] as const) map.off(ev, away)
        map.off('rotate', needle)
        map.off('moveend', framed)
        map.off('mousemove', pointerCoords)
        map.off('moveend', centreCoords)
        map.getCanvas().removeEventListener('mouseleave', centreCoords)
        setMapCoords(null)
        window.removeEventListener('vg:goto', onGoto)
        window.removeEventListener('keydown', clearMark)
        mark?.remove()
        map.removeControl(recentre)
        stopCircleListen()
        announceCircleSlabReady(false)
        document.removeEventListener('keydown', onEsc)
        if (ctrl.circlePicking) ctrl.stopCirclePick()
        ctrl.stopPointPick()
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

  // While the story is open the other panels are put away; closing brings them, and the view, back.
  useEffect(() => {
    const control = controlRef.current
    learnRef.current = learning ? showLearn : null
    if (!alive(map) || !control) return
    // new layout: the story goes in the right column and the other panels stay
    const inColumn = columnRef.current != null
    if (inColumn) control.showStory(learning != null)
    else map.getContainer().toggleAttribute('data-learning', learning != null)
    if (learning) popupRef.current?.remove()
    if (learning && !beforeLearn.current) {
      beforeLearn.current = { center: map.getCenter(), zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing(), district: control.selectedName }
      control.hideInfo()
      if (!inColumn) control.setPanelsHidden(true)
    }
    if (learning) {
      // an open district hides the rest of the state: leave it, unless it is what is being read about
      const open = control.selectedName
      if (open && !(learning.kind === 'district' && learning.slug === districtSlug(open))) control.selectDistrict(null, false)
    } else if (beforeLearn.current) {
      const was = beforeLearn.current
      beforeLearn.current = null
      if (!inColumn) control.setPanelsHidden(false)
      if (was.district && control.selectedName !== was.district) control.selectDistrict(was.district)
      // once the panels are back: the map changing width part-way through would stop the move and leave it off-centre
      else window.setTimeout(() => { if (alive(map)) map.easeTo({ center: was.center, zoom: was.zoom, pitch: was.pitch, bearing: was.bearing, duration: 900 }) }, 300)
    }
  }, [map, learning, showLearn])

  // "Compare districts": opening it clears the assistant's marks, so the map shows one thing at a time
  useEffect(() => {
    if (compareOpen) marksRef.current?.clear()
    controlRef.current?.showCompare(compareOpen)
  }, [compareOpen, compareSlot, sidePanel])
  // The 3D view's Options, Water and Wind cards open in the right column (wide screens), not over the 3D view.
  const slabOpen = column != null && model != null
  useEffect(() => {
    const ctrl = controlRef.current
    if (!slabOpen || !ctrl) { setSlabSide(null); return }
    const hosts = { 'slab-options': ctrl.slabHost('slab-options'), 'slab-water': ctrl.slabHost('slab-water'), 'slab-wind': ctrl.slabHost('slab-wind') }
    if (!hosts['slab-options'] || !hosts['slab-water'] || !hosts['slab-wind']) { setSlabSide(null); return }
    setSlabSide({ hosts: hosts as SlabSide['hosts'], show: (id, on) => ctrl.showSlabCard(id, on) })
    return () => { ctrl.dropSlabHosts(); setSlabSide(null) }
  }, [slabOpen, sidePanel])
  useEffect(() => { controlRef.current?.setFooter(footer); controlRef.current?.setSidePanel(sidePanel); controlRef.current?.setChatOpen(chatOpen) }, [map, pack, chatOpen, sidePanel, footer])
  const modelOn = model != null
  useEffect(() => { controlRef.current?.setModel(modelOn ? new Set(DRAPE_KEYS) : null) }, [modelOn])
  // the satellite and elevation ticks and the 3D view's ground picture, kept in step both ways (lib/slabGround.ts)
  const [slabGround, setSlabGround] = useState<string | null>(null)
  const [groundAsk, setGroundAsk] = useState<{ mode: 'aerial' | 'colours' } | null>(null)
  // a request belongs to the view it was made for: it is dropped when the 3D view closes
  if (!modelOn && groundAsk) setGroundAsk(null)
  useEffect(() => {
    const control = controlRef.current
    if (!control) return
    control.onModelGround = (mode) => setGroundAsk({ mode })
    control.setModelGround(modelOn ? slabGround : null)
  }, [modelOn, slabGround])
  // a circle or drawn shape in 3D has its own list on the right (a district's 3D view keeps the district's page)
  const areaQuery = model?.query ?? null
  useEffect(() => {
    const params = new URLSearchParams(areaQuery ?? '')
    controlRef.current?.showArea(areaQuery ? parseCircle((k) => params.get(k)) : null, parseShape(params.get('shape')))
  }, [areaQuery])
  // after the side column is set: the new layout moves the controls out of the map
  useEffect(() => {
    const header = document.querySelector<HTMLElement>('[data-vg-header-tools]')
    const control = controlRef.current
    if (!leftPanel || !sidePanel || !header || !control) return
    control.onProfileSlots = setProfileSlots
    control.onAsk = setChatOpen
    const made = control.useDockedLayout(leftPanel, header)
    if (made) setColumn(made)
  }, [map, pack, leftPanel, sidePanel])
  useEffect(() => {
    const control = controlRef.current
    if (!phoneBar || !control) return
    control.onProfileSlots = setProfileSlots
    control.onAsk = setChatOpen
    control.onStoryBack = () => setLearnTrail((t) => t.slice(0, -1))
    const made = control.usePhoneLayout(phoneBar)
    if (made) setColumn(made)
  }, [map, pack, phoneBar])
  useEffect(() => {
    if (!column || !pack || !MAP_STATE.full) return
    let live = true
    loadGeography(pack.base).then((g) => { if (live) setGeography(g) }).catch((err) => console.warn('[CityContextLayers] geography', err))
    return () => { live = false }
  }, [column, pack])
  // The map follows its container when the side column opens or closes.
  useEffect(() => {
    if (!alive(map) || typeof ResizeObserver === 'undefined') return
    let raf = 0
    const ro = new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { if (alive(map)) map.resize() }) })
    ro.observe(map.getContainer())
    return () => { cancelAnimationFrame(raf); ro.disconnect() }
  }, [map])
  // what a chart on the district's page picks out; drawn again when the basemap is rebuilt
  useEffect(() => {
    if (!alive(map) || !pack) return
    let latest = 0
    let data: Awaited<ReturnType<typeof highlightFeatures>> | null = null
    const show = (h: Highlight | null) => {
      const seq = ++latest
      data = null
      clearHighlight(map)
      if (!h) return
      setModel(null) // it is shown on the map
      controlRef.current?.reveal()
      highlightFeatures(pack.base, h)
        .then((found) => {
          if (seq !== latest || !alive(map)) return
          data = found
          drawHighlight(map, found)
          // a works is small at the scale of a district: come in on it
          if (h.kind === 'unit' && found.features.length) {
            const boxes = found.features.map((f) => bboxOf(f.geometry))
            map.fitBounds([[Math.min(...boxes.map((b) => b[0])), Math.min(...boxes.map((b) => b[1]))], [Math.max(...boxes.map((b) => b[2])), Math.max(...boxes.map((b) => b[3]))]], { padding: 80, maxZoom: 15, duration: 700 })
          }
        })
        .catch((err) => console.warn('[CityContextLayers] highlight', err))
    }
    const redraw = () => { if (data && alive(map) && !map.getSource('ctx-highlight')) map.once('idle', () => { if (data && alive(map)) drawHighlight(map, data) }) }
    show(currentHighlight())
    const stop = onHighlight(show)
    map.on('style.load', redraw)
    return () => { latest += 1; stop(); if (alive(map)) { map.off('style.load', redraw); clearHighlight(map) } }
  }, [map, pack])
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
    {learning && createPortal(
      <LearnPanel map={map} base={pack.base} subject={learning} canGoBack={learnTrail.length > 1 || (column != null && beforeLearn.current?.district != null)} onNavigate={showLearn}
        onBack={() => setLearnTrail((t) => t.slice(0, -1))} onClose={closeLearn} inColumn={column != null} />,
      column ? column.story : map.getContainer(),
    )}
    {column && model && map.getContainer().parentElement && createPortal(
      <SlabStage side={slabSide} query={model.query ?? (openDistrict ? `area=${districtSlug(openDistrict)}` : null)} onQuery={showModel} onBack={closeModel} layers={visible} onGround={setSlabGround} groundAsk={groundAsk}
        districts={districtShapes?.features.map((f) => String(f.properties?.name ?? '')).filter(Boolean).sort()} onPick={(name) => controlRef.current?.selectDistrict(name)} />,
      map.getContainer().parentElement!,
    )}
    {profileSlots && createPortal(
      <GeoNav.Provider value={showLearn}>
        <DistrictSheet g={geography} name={profileSlots.name} base={pack.base} onClose={() => controlRef.current?.selectDistrict(null)}
          onBackToCompare={() => { controlRef.current?.selectDistrict(null); setCompareOpen(true) }} />
      </GeoNav.Provider>,
      profileSlots.sheet,
    )}
    {compareOpen && compareSlot && factsDoc && createPortal(
      <CompareDistricts map={map} doc={factsDoc} districts={districtShapes} selected={openDistrict}
        onPick={(name) => controlRef.current?.selectDistrict(name)} onClose={() => setCompareOpen(false)} onValues={setTipValues} stateBounds={pack.regionBounds} />,
      compareSlot,
    )}
    {MAP_STATE.full && <MapAssistant
      container={map.getContainer()}
      slot={chatSlot}
      docked={phoneBar != null || (sidePanel != null && typeof window !== 'undefined' && window.innerWidth >= 768)}
      resultsSlot={resultsSlot}
      open={chatOpen}
      onOpenChange={setChatOpen}
      launcher
      phone={phoneBar != null}
      layers={CONTEXT_LAYER_DEFS.map((d) => ({ key: d.key, label: d.label, note: d.note }))}
      profiles={factsDoc}
      handlers={{
        setLayers: (patch) => { controlRef.current?.userChose(patch as Partial<CityContextVisibility>); changeRef.current(patch as Partial<CityContextVisibility>) },
        goDistrict: (name) => controlRef.current?.selectDistrict(name, true, true),
        openCard: (lng, lat) => {
          setModel(null) // the answer is on the map
          controlRef.current?.selectDistrict(null, false)
          map.flyTo({ center: [lng, lat], zoom: 13, pitch: 0, bearing: 0, duration: 1400, padding: framePadding(map.getContainer().clientHeight) ?? undefined })
          openCardRef.current?.(lng, lat)
        },
        goPlace: (lng, lat, _name, zoom = 11.5) => {
          setModel(null) // the answer is on the map
          controlRef.current?.selectDistrict(null, false)
          map.flyTo({ center: [lng, lat], zoom, pitch: 0, bearing: 0, duration: 1400, padding: framePadding(map.getContainer().clientHeight) ?? undefined })
        },
        getState: () => ({
          layers_on: Object.entries(visibleRef.current).filter(([, on]) => on).map(([k]) => k),
          district: controlRef.current?.selectedName ?? null,
          zoom: map.getZoom(),
          view3d: controlRef.current?.is3D === true,
        }),
        onResults: (has) => controlRef.current?.showResults(has),
        markDistricts: (list, places) => {
          if (list?.length || places?.length) { setCompareOpen(false); setModel(null) }
          // an open district covers the rest of the state: go back to the whole state before marking several
          if (list?.length && controlRef.current?.selectedName) controlRef.current.selectDistrict(null)
          marksRef.current?.show(list, places)
        },
        hoverDistrict: (name) => marksRef.current?.emphasise(name),
        followWater: (lng, lat) => { setModel(null); controlRef.current?.startWater(lng, lat) },
        styleLayers: (items, reset) => controlRef.current?.styleLayers(items, reset) ?? [],
        revealMap: () => controlRef.current?.revealMap(),
        growChat: () => controlRef.current?.growChat(),
        zoom: (direction) => { setModel(null); if (direction === 'in') map.zoomIn({ duration: 600 }); else map.zoomOut({ duration: 600 }) },
      }}
    />}
    </>
  )
}
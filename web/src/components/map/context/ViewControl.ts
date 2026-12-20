import { linkToSlab, onCircleSlabState } from '../../../lib/circleSlabBus'
import { isSlabGroundKey, slabGroundAfter, slabGroundTicks } from '../../../lib/slabGround'
import { CONTACT_EMAIL } from '../../../lib/contact'
import { exportMenu, type ExportItem } from './exportMenu'
import { layerCard } from './layerCard'
import { closeReport, showReport } from './report'
import { captureMap } from './capture'
import type { Pt, Shape } from '../../../lib/drawnShape'
import { composePicture, trimTo, type KeyEntry } from '../../../lib/mapPicture'
import { currentHighlight, setHighlight } from '../../../lib/mapHighlight'
import { circleRing, districtSlug } from '../../../lib/airScene'
import { loadHydro, onHydroProgress } from '../../../lib/hydro'
import { applyLayerStack } from './stack'
import { STORAGE_KEY, defaultStack, dragInStack, isDefaultStack, moveInStack, placeEnd, placeRelative, sanitizeStack, withOpacity, type LayerStack } from '../../../lib/layerStack'
import { analyse, type LngLat, type NearResult, inShape, type NearData } from '../../../lib/nearSite'
import { TimeBar } from './timeBar'
import { loadForestData, setForestHidden, setForestTime, setForestView } from './timeLayer'
import { SatCompare } from './satCompare'
import { YearBar } from './yearBar'
import { SideColumn } from './sideColumn'
import { PhoneSheet, framePadding, sheetCover, sheetCoverSide, type SheetSize } from './phoneSheet'
import { BackGuard } from './phoneBack'
import { YEAR_TOPICS, YEAR_VIEW_KEYS, type YearTopic, type YearViewKey } from './yearTopics'
import { addYearScene, loadYearTopic, removeYearScene, setYearPicture, type YearData } from './yearScene'
import { loadLandsat, picOptions, showPic } from './landsat'
import { clearNearCircle, drawNearCircle, loadNearData, renderNearCard, renderShapeCard, type NearSite } from './nearSite'
import { analyseDownstream, analyseUpstream } from '../../../lib/waterUse'
import { downstreamSummary, renderDownstream, renderUpstream } from './waterUseCard'
import { ASPECT_NAMES, groundAt, groundWords, SLOPE_RANGES, type Ground } from '../../../lib/terrainAt'
import { NODE_COUNTS, type Season, type Zone } from '../../../lib/siting'
import { PLAN_MONITORS_ON } from '../../../lib/planMonitors'
import { clearSiting, computePlan, drawSiting, loadSitingData, renderSitingCard, type SitingData } from './sitingCard'
import { renderProfilePanel, type ProfileSlots, type ProfileTab } from './profilePanel'
import { sourcesMenu } from './sourcesMenu'
import { downloadDistrictCsv } from '../../../lib/areaFigures'
import { storedLang } from '../../../lib/i18n/translate'
import { placeTownLabels, type Town } from './edgeLabels'
import { reportSections } from '../../../lib/reportModel'
import { groundWaterColor, loadGeography } from '../../../lib/geography'
import { ELEVATION_COLORS, elevationRangeOf, type ElevationRanges } from '../../../lib/elevationScale'
import * as maplibregl from '../../../lib/maplibre'
import type { Feature } from 'geojson'
import { basemapProvider, maptilerKey } from '../../../lib/basemaps'
import { setSelectedDistrict } from '../../../lib/jhSelection'
import { computeRegionWater, type RegionWaterResult, type WaterResult } from '../waterTool'
import { regionWaterFacts, waterRows, type RegionWaterFacts } from '../../../lib/regionWaterReport'
import { renderRegionWater } from './regionWaterCard'
import { publishRegionWater } from '../../../lib/slabRegionWater'
import { loadRegionBundle } from './regionWaterData'
import { CONTEXT_GROUPS, CONTEXT_LAYER_DEFS, CONTEXT_LEGEND, CONTEXT_SWATCH, BASE_IMAGES, DEFAULT_CONTEXT_VISIBLE, DISTRICT_PROFILE_SOURCES, activeSources, normalizeBaseImages, labelParts, type LegendSymbol, TOWN_AREA_COLOR, LAYERS_HERE } from '../../../lib/contextLayers'
import { IS_INDIA, INDIA, MAP_STATE, STATES, openState, hasFile } from '../../../lib/mapState'
import type { CityContextLayerKey, CityContextVisibility } from '../../../lib/contextLayers'
import { type ContextPack, EMPTY_FC, FILES, type LandcoverMeta, type PackData, loadLandcover } from './pack'
import { type ProfilesDoc, loadProfiles , loadElevationRanges } from './profiles'
import { attachCircleDrag, attachPointPick, type CircleDragHooks } from './circleDrag'
import { attachPolygonDraw, type PolygonDraw } from './polygonDraw'
import { DEM_LIGHT_SOURCE, DEM_SOURCE, EXAGGERATION_3D, MAPVIEW_DEM_SOURCE, SKY, applyOnDemand, demSourceSpec, lowEndDevice , setElevationRange, updateElevationColors } from './terrain'
import { COLUMN_DEFS, DISTRICT_SELECTED, MASK_DISTRICT, SRC_KEYS, columnLayerIds } from './ids'
import { chevronIcon, glassify } from './dom'
import { groundwaterAt } from './groundwater'
import { alive, bboxOf, districtAt, labelFont, maskOutside, polygonAt } from './geo'

function loadStack(): LayerStack {
  try {
    return sanitizeStack(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'))
  } catch {
    return defaultStack()
  }
}

function saveStack(s: LayerStack): void {
  try {
    if (isDefaultStack(s)) localStorage.removeItem(STORAGE_KEY)
    else localStorage.setItem(STORAGE_KEY, JSON.stringify(s))
  } catch {
    // storage blocked: the order still works for this visit
  }
}

/** Jharkhand / city buttons, a district picker that shows the chosen
 *  district in 3D (terrain, relief shading and satellite imagery, the rest
 *  of the state dimmed), and a day-by-day player for the satellite heat
 *  detections. Plain DOM so it can live inside MapLibre's control corners. */
interface YearView { topic: YearTopic; data: YearData; bar: YearBar; compare: SatCompare; right: string }

/** The left panel of the new desktop layout. */
const LEFT_WIDTH = '272px'

/** Other words people search the layers by. The layer's description is not searched (it quotes other datasets, so "forest" would find the
 *  population layer, whose note names the Forest Survey); names the source acronyms stand in for are listed here instead. */
const SEARCH_WORDS: Partial<Record<CityContextLayerKey, string>> = {
  forestloss: 'forest trees tree woods deforestation', protected: 'forest park sanctuary wildlife', landcover: 'forest crops trees built-up esa worldcover',
  terrainslope: 'steep slope gradient hill flat terrain fao', terrainaspect: 'aspect facing direction slope compass north south east west sun', terrainwetness: 'topographic wetness index twi twi wet damp hollow valley water collects d-infinity beven kirkby', waterbodies: 'tank pond lake census', surfacewater: 'lake river flood jrc', waterchange: 'lake river flood jrc', majorrivers: 'river', water: 'river lake stream',
  groundwater: 'water well cgwb borewell', watertests: 'water well fluoride nitrate cgwb', riverquality: 'water river quality ph bod oxygen pollution cwc', healthcentres: 'health hospital phc chc sub-centre clinic doctor', healthcounts: 'health hospital phc chc sub-centre clinic doctor', aquifers: 'water rock cgwb', monitors: 'water station',
  waterflow: 'follow water downhill drain catchment upstream', lightschange: 'viirs light electricity', nightlights: 'viirs light electricity', builtchange: 'ghsl houses buildings urban', burnchange: 'modis fire burn',
  no2change: 'sentinel air pollution nitrogen', rainchange: 'chirps monsoon rainfall', services: 'pmgsy shop market bank fuel bus', localgov: 'pmgsy panchayat block office',
  coalmines: 'mine mines coal gem', ironmines: 'mine mines iron gem', mining: 'mine mines quarry', steelplants: 'steel factory industry gem', cementplants: 'cement factory industry gem', planunits: 'clean air plan works factory industry hec usha martin tata trf jamshedpur ranchi',
  coalplants: 'power electricity coal gem', renewables: 'solar hydro power gem', brickyards: 'brick kiln', airmonitors: 'air pollution monitor dhanbad jharia ranchi jamshedpur adityapur bistupur golmuri', population: 'people census density',
}

export type SlabCardId = 'slab-options' | 'slab-water' | 'slab-wind'

export class ViewControl implements maplibregl.IControl {
  private el: HTMLDivElement | null = null
  private map: maplibregl.Map | null = null
  private districts: Feature[] = []
  private selected: string | null = null
  private select: HTMLSelectElement | null = null
  private on3D = false
  private prevTerrain: maplibregl.TerrainSpecification | null = null
  private prevSky: maplibregl.SkySpecification | undefined = undefined
  private panel3D: HTMLDivElement | null = null
  private profileBox: HTMLDivElement | null = null
  private dock: HTMLDivElement | null = null
  private dockTabs: HTMLDivElement | null = null
  private dockBtns: Partial<Record<'district' | 'ask' | 'site', HTMLButtonElement>> = {}
  private dockTab: 'district' | 'ask' | 'site' = 'district'
  private chatOpen = false
  /** Where the chat panel renders (React portal). */
  chatSlot: HTMLDivElement | null = null
  /** A column beside the map the chat opens into on wide screens (instead of the floating dock). */
  private side: HTMLElement | null = null
  /** The column to the right of the map that holds every card with text in it (wide screens), and what each card's floating home is. */
  private col: SideColumn | null = null
  private docked = new Map<string, { node: HTMLElement; home: HTMLElement }>()
  private infoCard: HTMLDivElement | null = null
  private infoMarker: maplibregl.Marker | null = null
  private onWinResize = () => this.reflow()
  /** The "Close panels" button at the top right of the map, and whether the panels are closed (the map is then clean). */
  private panelsBtn: HTMLButtonElement | null = null
  private panelsHidden = false
  /** The new desktop layout: the left panel the controls moved into, and everything that must go when the map does. */
  private left: HTMLElement | null = null
  private moved: HTMLElement[] = []
  private closeExport: (() => void) | null = null
  private btn2D: HTMLButtonElement | null = null
  private storySlot: HTMLDivElement | null = null
  /** New layout: each side panel's own tab, and whether it is closed. */
  private shut = { left: false, right: false }
  private tabs: Partial<Record<'left' | 'right', HTMLButtonElement>> = {}
  private closeSources: (() => void) | null = null
  /** Phone layout: the pull-up panel, its bottom bar and its two own pages. */
  private phone: PhoneSheet | null = null
  /** How much of the map the phone's panel covered when the view was last settled (see settleUnderSheet). */
  private sheetCovered = { h: 0, w: 0 }
  private phoneBar: Partial<Record<'area' | 'layers' | 'compare' | 'ask', HTMLButtonElement>> = {}
  private pages: Partial<Record<'area' | 'layers', HTMLElement>> = {}
  private phoneFront: string | null = null
  /** Phone layout: ask the page to open or close the assistant. */
  onAsk: ((open: boolean) => void) | null = null
  /** Phone layout: step back in a river or dam's story. */
  onStoryBack: (() => void) | null = null
  /** Phone layout: the phone's Back button closes what is open (context/phoneBack.ts). */
  private back: BackGuard | null = null
  /** whether the right column has anything to show */
  private hasRight = false
  /** New layout: the 3D model is shown in the map's place; the layers it can draw (the others are greyed). */
  private btnModel: HTMLButtonElement | null = null
  private modelKeys: ReadonlySet<string> | null = null
  /** the ground picture the 3D view is showing, once it says; and how its two ticks ask for another */
  private modelGround: string | null = null
  onModelGround: ((mode: 'aerial' | 'colours') => void) | null = null
  onModel: ((on: boolean) => void) | null = null
  /** New layout: told where the district panel wants its water and descriptions (null: no district panel). */
  onProfileSlots: ((slots: ProfileSlots | null) => void) | null = null
  private stopCircleState: (() => void) | null = null
  private toolbar: HTMLDivElement | null = null
  private tab: ProfileTab = 'overview'
  private lcLegend: HTMLDivElement | null = null
  private lcMeta: LandcoverMeta | null = null
  private profiles: ProfilesDoc | null = null
  private exaggeration = EXAGGERATION_3D
  /** "Follow water": while on, a click on the map traces the water from that point instead of opening a popup. */
  private waterOn = false
  /** Height ranges for the elevation colours (state and districts), and the range now shown. */
  private elevRanges: ElevationRanges | null = null
  private elevRange: [number, number] = [50, 780]
  private waterPanel: HTMLDivElement | null = null
  /** The "What is near this site?" card (a tab of the dock) and the site it is about. */
  private nearPanel: HTMLDivElement | null = null
  private askBtn: HTMLButtonElement | null = null
  private openCard: { key: CityContextLayerKey; card: HTMLElement; button: HTMLButtonElement } | null = null
  private circleBox: HTMLDivElement | null = null
  private circleSeq = 0
  /** "Plan monitors" (Dhanbad only, where the register of monitors exists): the button, the card and its state. */
  private sitingBtn: HTMLButtonElement | null = null
  private slabLink: HTMLAnchorElement | null = null
  private stateSelect: HTMLSelectElement | null = null
  private pickingCircle = false
  /** What a click or a drag does while the circle tool is on (set by the component that owns the map) and the way to switch the drag off. */
  circleHooks: CircleDragHooks | null = null
  private circleDetach: (() => void) | null = null
  /** the polygon being drawn point by point, so the note on the map can undo a corner or close it */
  private polygon: PolygonDraw | null = null
  /** "Around a point": its own tool, apart from the drawing tools. `pointHooks` says what a click on the map does (set by the component that owns the map). */
  /** "Where does water from here go?": opens the 3D slab around the point with Water on (set by the component that owns the map). */
  waterSlabHook: ((lng: number, lat: number, km: number) => void) | null = null
  pointHooks: { inState: (lng: number, lat: number) => boolean; onPoint: (lng: number, lat: number) => void } | null = null
  private pickingPoint = false
  private pointDetach: (() => void) | null = null
  private pointPainters: (() => void)[] = []
  /** told whenever picking a circle centre starts or stops (the icon in the map's control stack follows it) */
  onCirclePick: ((on: boolean) => void) | null = null
  private sitingBox: HTMLDivElement | null = null
  private siting: { n: number; season: Season; data: SitingData | null; zones: Zone[]; openRank: number | null; seq: number; fitted: string } | null = null
  /** The time slider bar of the tree cover loss time-lapse (present while that layer is on). */
  private timeBar: TimeBar | null = null
  private timeLoading = false
  private compare: SatCompare | null = null
  /** Layers put aside while a comparison is open, and who asked (the comparison of satellite pictures or of surface water). */
  private suspended: CityContextLayerKey[] = []
  private suspendOwners = new Set<string>()
  /** The tree-loss view, or its picture comparison, switched the mines on itself: they are off again when it ends, unless the visitor chose. */
  private minesAdded = false
  private minesAddedByPictures = false
  /** Under the open comparison card: what it put away. */
  private awayNote: HTMLParagraphElement | null = null
  /** The open "compare two years" view (surface water, night lights, built-up area): its topic, data, card, look-alike map and the year on the main map. */
  private yearView: YearView | null = null
  /** Puts the open year view (time-lapse, before and after) away: what the phone's Back button does first. */
  private yearClose: (() => void) | null = null
  /** Takes the first-visit hint away (set while it is showing). */
  private hintDone: (() => void) | null = null
  private yearLoading = false
  private timeAutoplayed = false
  private nearFitWatch: ResizeObserver | null = null
  private near: { site: NearSite; radiusKm: number; scopeFor: () => ((p: LngLat) => boolean) | undefined; seq: number } | null = null
  private waterWrap: HTMLDivElement | null = null
  /** Removes the water overlays from the map (set by the component that owns the map). */
  waterClear: (() => void) | null = null
  /** Set by the map component: trace the water of an area (rings of [lng, lat]) and call back with the answer. */
  regionWaterTrace: ((name: string, rings: [number, number][][]) => void) | null = null
  /** Told when a district is opened or closed (the component that owns the map clears its district marks). */
  onSelect: ((name: string | null) => void) | null = null
  /** Traces the water at a point (set by the component that owns the map; the optional number is the snap radius in cells). */
  waterTrace: ((lng: number, lat: number, radiusCells?: number) => void) | null = null
  /** The whole state in 3D (the 3D button), with or without a district open. */
  private stateMode = false
  /** Light 3D (coarser elevation, no sky) for slow computers. */
  private light = lowEndDevice()
  private btn3D: HTMLButtonElement | null = null
  /** Whether the district view shows satellite imagery (remembered between districts). */
  private satellite = true
  private satBox: HTMLInputElement | null = null
  /** What entering 3D changed in the layer switches, to put back on leaving. */
  private from3D: { applied: Partial<CityContextVisibility>; before: Partial<CityContextVisibility> } | null = null

  constructor(
    private pack: ContextPack,
    /** The layer toggles, so leaving 3D keeps satellite/relief the viewer switched on. */
    private wanted: () => CityContextVisibility,
    /** Change layers from the control's own checkboxes. */
    private onChange: (patch: Partial<CityContextVisibility>) => void,
  ) {}

  private layerInputs: Partial<Record<CityContextLayerKey, HTMLInputElement>> = {}
  private layerNotes: Partial<Record<CityContextLayerKey, HTMLSpanElement>> = {}
  private srcState = new Map<string, 'loading' | 'ok' | 'failed'>()
  private layerCount: HTMLSpanElement | null = null
  /** The viewer's layer order and opacity (kept in the browser). */
  private stack: LayerStack = loadStack()
  private stackList: HTMLDivElement | null = null
  private stackBase: HTMLDivElement | null = null
  private stackPanel: HTMLDivElement | null = null
  private stackBtn: HTMLButtonElement | null = null
  private toggleCount: HTMLSpanElement | null = null
  private groupUi: { keys: CityContextLayerKey[]; count: HTMLSpanElement; dots: HTMLSpanElement }[] = []
  private layersDetails: HTMLDetailsElement | null = null
  private legendList: HTMLDivElement | null = null
  /** Puts the legend away; true when it was open. */
  private legendClose: (() => boolean) | null = null
  private legendOpen = false
  /** Phone: the list of the layers that are on, at the head of the Layers page, and what it was last drawn for. */
  private activeList: HTMLDivElement | null = null
  /** Phone: how many layers are on, written on the Layers button. */
  private barCount: HTMLSpanElement | null = null
  private activeDrawn = ''
  private activeSummary: HTMLButtonElement | null = null
  private searchBox: HTMLInputElement | null = null
  private quickRow: HTMLElement | null = null
  private showActiveInSearch = false
  private recent: CityContextLayerKey[] = []
  private onOpenArea = () => { if (this.phone && this.col?.frontId !== 'area') this.pressBar('area') }
  private onSheetHalf = () => { this.phone?.setSize('half'); this.chosePanelHeight() }
  private onSheetFull = () => { this.phone?.setSize('full'); this.chosePanelHeight() }
  /** While a water or wind card is up in 3D the panel is put down to its lowest; this remembers where it was. */
  private toolPanel: { before: SheetSize; ours: boolean } | null = null
  private toolTimer = 0
  private onSlabTool = (e: Event) => {
    window.clearTimeout(this.toolTimer)
    if (!this.phone) return
    if ((e as CustomEvent<boolean>).detail) {
      if (this.toolPanel) return // from one tool to the other: leave the panel as it is
      this.toolPanel = { before: this.phone.current, ours: true }
      this.phone.setSize('peek')
      return
    }
    // a moment's grace, so that closing one tool to open the other does not raise the panel in between
    this.toolTimer = window.setTimeout(() => {
      const was = this.toolPanel
      this.toolPanel = null
      // put back only what we put down: not a height the visitor chose, or that another page has since taken
      if (was?.ours && this.phone && this.phone.current === 'peek') this.phone.setSize(was.before)
    }, 350)
  }
  private chosePanelHeight(): void {
    if (this.toolPanel) this.toolPanel.ours = false
  }
  private legendLabel: HTMLSpanElement | null = null
  private legendWrap: HTMLElement | null = null
  private sourceBar: HTMLDivElement | null = null
  private sourceList: HTMLSpanElement | null = null
  private onCredits: (() => void) | null = null
  private barObserver: ResizeObserver | null = null
  private resultsWrap: HTMLDetailsElement | null = null
  /** Where the assistant's answers (rankings, facts, overview) render, in the left card under the layers. */
  resultsSlot: HTMLDivElement | null = null
  /** "Compare districts": the card's holder (React draws into it) and what the button does. */
  compareSlot: HTMLDivElement | null = null
  onCompare: (() => void) | null = null

  /** Record a source's loading state and update the note next to the layers it feeds. */
  setSourceState(sourceId: string, state: 'loading' | 'ok' | 'failed') {
    this.srcState.set(sourceId, state)
    for (const key of SRC_KEYS[sourceId] ?? []) this.updateNote(key)
  }

  private updateNote(key: CityContextLayerKey) {
    const note = this.layerNotes[key]
    if (!note) return
    if (this.suspended.includes(key)) {
      note.textContent = 'hidden for now'
      note.className = 'shrink-0 text-[10px] font-semibold text-slate-600'
      return
    }
    if (this.modelKeys && !this.modelKeys.has(key) && !(isSlabGroundKey(key) && this.modelGround != null)) {
      note.textContent = key === 'relief' ? 'as 3D shape' : 'not in 3D' // in 3D the relief is the ground itself
      note.className = 'shrink-0 text-[10px] text-slate-400'
      return
    }
    const ids = Object.entries(SRC_KEYS).filter(([, ks]) => ks.includes(key)).map(([id]) => id)
    const states = ids.map((id) => this.srcState.get(id))
    const on = this.wanted()[key]
    if (states.includes('failed')) {
      note.textContent = 'could not load'
      note.className = 'shrink-0 text-[10px] font-semibold text-red-700'
    } else if (on && states.some((x) => x !== 'ok')) {
      note.textContent = 'loading…'
      note.className = 'shrink-0 text-[10px] text-slate-400'
    } else note.textContent = ''
  }

  /** Sync the checkboxes with the current visibility. */
  setVisible(v: CityContextVisibility) {
    for (const [k, input] of Object.entries(this.layerInputs)) input.checked = v[k as CityContextLayerKey]
    this.loadLandcoverPicture(v)
    this.renderActive(v)
    this.paintAwayNote()
    this.paintGroundTicks()
    if (this.satBox) this.satBox.checked = v.satellite
    if (this.on3D && this.selected) this.satellite = v.satellite
    this.renderLegend(v)
    this.renderSources(v)
    this.syncColumns()
    this.renderStack()
    // The Water flow layer switch starts and stops following water.
    if (v.waterflow && !this.waterOn) this.startWater(null, null)
    else if (!v.waterflow && this.waterOn) this.stopWater()
    for (const k of Object.keys(this.layerNotes)) this.updateNote(k as CityContextLayerKey)
    void this.syncTimeBar(v.forestloss)
    void this.syncYearView(v)
    this.timeBar?.syncMines()
    this.compare?.setMines(v.mining)
    this.compare?.setOutlines(v.districts)
    const nOn = Object.values(v).filter(Boolean).length
    if (this.barCount) this.barCount.textContent = nOn ? ` · ${nOn}` : ''
    if (this.layerCount) this.layerCount.textContent = this.left ? `${nOn} on` : `${nOn} of ${LAYERS_HERE} on`
    if (this.toggleCount) this.toggleCount.textContent = String(nOn)
    // Each group's header shows what is on inside it (colour chips and a count), so a closed group still tells you.
    for (const g of this.groupUi) {
      const on = g.keys.filter((k) => v[k])
      // always shown (0/8 for a group with nothing on), so the number of layers in a closed group is visible
      g.count.textContent = this.left ? (on.length ? String(on.length) : '') : `${on.length}/${g.keys.length}`
      g.count.classList.toggle('text-slate-500', on.length > 0)
      g.count.classList.toggle('text-slate-400', on.length === 0)
      g.dots.replaceChildren(...on.slice(0, 6).map((k) => {
        const d = document.createElement('span')
        d.className = 'inline-block h-2 w-2 rounded-sm border border-slate-300'
        d.style.background = CONTEXT_SWATCH[k]
        return d
      }))
    }
  }

  /** The layer control: themed groups that open one by one (closed ones still show what is on), with defaults / all off. */
  /** One layer's card at a time, under its row. */
  private toggleLayerCard(key: CityContextLayerKey, line: HTMLElement, button: HTMLButtonElement): void {
    const was = this.openCard
    this.openCard?.card.remove()
    this.openCard?.button.setAttribute('aria-expanded', 'false')
    this.openCard = null
    if (was?.key === key) return
    const colourKey = key === 'elevation' ? [this.elevationLegend()]
      : key === 'landcover' ? (this.lcMeta?.classes ?? []).map((c) => this.keyRow({ shape: 'area', color: c.color, label: c.label }))
        : CONTEXT_LEGEND[key].filter((x) => !x.only3D || this.on3D).map((x) => this.keyRow(x))
    const card = layerCard(key, {
      colourKey,
      on: this.wanted()[key],
      opacity: this.stack.opacity[key] ?? 1,
      onOpacity: (v) => this.changeStack(withOpacity(this.stack, key, v)),
    })
    line.after(card)
    button.setAttribute('aria-expanded', 'true')
    this.openCard = { key, card, button }
    if (this.phone) {
      this.phone.setSize('full') // its key, source and slider need the room
      line.style.scrollMarginTop = '2.5rem' // clear of the page's title, which stays at the top
      window.setTimeout(() => line.scrollIntoView({ block: 'start', behavior: 'smooth' }), 60)
    }
  }

  private buildLayerControl(): HTMLElement {
    const wrap = document.createElement('details')
    wrap.open = true
    wrap.setAttribute('data-layers', '1')
    this.layersDetails = wrap
    wrap.className = 'rounded-lg border border-slate-200 bg-white'
    const sum = document.createElement('summary')
    sum.className = 'flex cursor-pointer list-none items-center justify-between gap-2 px-2.5 py-1.5'
    const st = document.createElement('span')
    st.className = 'text-[10px] font-semibold uppercase tracking-widest text-slate-500'
    st.textContent = 'Map layers'
    const count = document.createElement('span')
    count.className = 'text-[11px] font-semibold tabular-nums text-accent-700'
    this.layerCount = count
    sum.append(st, count)
    wrap.appendChild(sum)
    const inner = document.createElement('div')
    inner.className = 'border-t border-slate-200'
    const quick = document.createElement('div')
    quick.className = 'flex items-center justify-end gap-3 px-2.5 py-1 text-[11px]'
    const qbtn = (label: string, patch: () => Partial<CityContextVisibility>) => {
      const b = document.createElement('button')
      b.type = 'button'
      b.textContent = label
      b.className = 'focus-ring rounded px-1.5 py-1.5 font-medium text-accent-600 hover:underline'
      b.addEventListener('click', () => this.userChange(patch()))
      quick.appendChild(b)
    }
    const all = (on: boolean) => Object.fromEntries(CONTEXT_LAYER_DEFS.map((d) => [d.key, on])) as CityContextVisibility
    qbtn('Defaults', () => ({ ...DEFAULT_CONTEXT_VISIBLE }))
    qbtn('All off', () => all(false))
    inner.appendChild(quick)
    // Search: the list has about 46 layers in ten groups; typing a word shows only the layers whose name, note or key has it.
    const search = document.createElement('input')
    search.type = 'search'
    search.placeholder = 'Search layers: forest, mines, rain…'
    search.setAttribute('aria-label', 'Search the layers')
    search.autocomplete = 'off'
    search.className = 'focus-ring mx-2.5 mb-1.5 h-11 w-[calc(100%-1.25rem)] rounded-md border border-slate-300 bg-white px-2.5 text-base text-slate-900 placeholder:text-slate-500 sm:h-8 sm:text-sm'
    const noMatch = document.createElement('p')
    noMatch.className = 'hidden px-2.5 pb-2 text-sm text-slate-600'
    noMatch.textContent = 'No layer has that word. Try a shorter one.'
    inner.append(search, noMatch)
    const found: { sec: HTMLDetailsElement; wasOpen: boolean; rows: { line: HTMLElement; own: string; group: string }[] }[] = []
    this.groupUi = []
    const defs = new Map(CONTEXT_LAYER_DEFS.map((d) => [d.key as CityContextLayerKey, d]))
    for (const g of CONTEXT_GROUPS) {
      const sec = document.createElement('details')
      sec.className = 'group border-t border-slate-100'
      const gs = document.createElement('summary')
      gs.className = 'flex cursor-pointer list-none items-center gap-2 px-2.5 py-1.5 hover:bg-slate-50'
      const chev = document.createElement('span')
      chev.className = 'text-[9px] text-slate-400 transition-transform group-open:rotate-90'
      chev.textContent = '▶'
      const gl = document.createElement('span')
      gl.className = 'text-xs font-semibold text-slate-800'
      gl.textContent = g.label
      const dots = document.createElement('span')
      dots.className = 'ml-auto flex items-center gap-0.5'
      const gcount = document.createElement('span')
      gcount.className = 'w-9 text-right text-[10px] tabular-nums text-slate-400'
      gs.append(chev, gl, dots, gcount)
      sec.appendChild(gs)
      this.groupUi.push({ keys: [...g.keys], count: gcount, dots })
      const rowsHere: { line: HTMLElement; own: string; group: string }[] = []
      found.push({ sec, wasOpen: sec.open, rows: rowsHere })
      const list = document.createElement('div')
      list.className = 'px-1.5 pb-1.5'
      for (const key of g.keys) {
        const d = defs.get(key)!
        const row = document.createElement('label')
        row.className = 'flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-md px-1.5 py-[3px] hover:bg-slate-50'
        row.title = d.note
        const input = document.createElement('input')
        input.type = 'checkbox'
        input.className = 'h-3.5 w-3.5 shrink-0 accent-accent-500'
        input.addEventListener('change', () => {
          // in 3D the two ground ticks switch the 3D view's picture and leave the flat map as it was
          if (this.modelKeys && isSlabGroundKey(key)) this.onModelGround?.(slabGroundAfter(key, input.checked))
          else this.userChange({ [key]: input.checked })
        })
        this.layerInputs[key] = input
        const sw = document.createElement('span')
        sw.className = 'h-2.5 w-2.5 shrink-0 rounded-sm border border-slate-300'
        sw.style.background = CONTEXT_SWATCH[key]
        const tx = document.createElement('span')
        tx.className = 'min-w-0 flex-1 text-[12px] leading-tight text-slate-900'
        tx.textContent = d.label
        const note = document.createElement('span')
        note.className = 'shrink-0 text-[10px]'
        this.layerNotes[key] = note
        row.append(input, sw, tx, note)
        // Water flow is a tool, not a layer: it has no row in any list (the 3D view and the assistant start it); the switch is kept only to hold its state
        if (key === 'waterflow') continue
        const line = document.createElement('div')
        line.className = 'flex items-center gap-1'
        line.setAttribute('data-layer-row', key)
        const about = document.createElement('button')
        about.type = 'button'
        about.className = 'focus-ring group/about flex h-6 w-6 shrink-0 items-center justify-center rounded-md'
        // the round mark keeps its size; the button around it is what is pressed (larger on a phone)
        const mark = document.createElement('span')
        mark.className = 'block h-[18px] w-[18px] rounded-full border border-slate-300 text-center text-[11px] font-semibold italic leading-4 text-slate-500 group-hover/about:border-accent-500 group-hover/about:text-accent-700'
        mark.textContent = 'i'
        about.appendChild(mark)
        about.setAttribute('aria-label', `About ${d.label}: colours, source, date, opacity`)
        about.setAttribute('aria-expanded', 'false')
        about.setAttribute('data-layer-about', key)
        about.addEventListener('click', () => this.toggleLayerCard(key, line, about))
        line.append(row, about)
        list.appendChild(line)
        rowsHere.push({ line, own: `${d.label} ${key} ${SEARCH_WORDS[key] ?? ''}`.toLowerCase(), group: g.label.toLowerCase() })
      }
      sec.appendChild(list)
      inner.appendChild(sec)
    }
    let searching = false
    search.addEventListener('input', () => {
      const words = search.value.toLowerCase().split(/\s+/).filter(Boolean)
      if (!words.length) {
        // back to the list as it was
        for (const f of found) { f.sec.style.display = ''; f.sec.open = f.wasOpen; for (const r of f.rows) r.line.style.display = '' }
        noMatch.classList.add('hidden')
        searching = false
        return
      }
      if (!searching) { searching = true; for (const f of found) f.wasOpen = f.sec.open }
      // a word is matched at the start of a word ("rain" is not in "terrain"); a layer's own name and words come first, and the group's
      // name is only looked at when no layer matches by itself
      const starts = words.map((w) => new RegExp(`(^|[^a-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`))
      const has = (text: string) => starts.every((re) => re.test(text))
      // the words on the row as it reads now are searched too: a row may be renamed after the list is built ("Follow water")
      const own = (r: { line: HTMLElement; own: string }) => `${r.own} ${r.line.textContent?.toLowerCase() ?? ''}`
      const byOwn = found.some((f) => f.rows.some((r) => has(own(r))))
      let any = false
      for (const f of found) {
        let here = 0
        for (const r of f.rows) {
          const hit = has(byOwn ? own(r) : `${own(r)} ${r.group}`)
          r.line.style.display = hit ? '' : 'none'
          if (hit) here++
        }
        f.sec.style.display = here ? '' : 'none'
        f.sec.open = here > 0
        if (here) any = true
      }
      noMatch.classList.toggle('hidden', any)
    })
    wrap.appendChild(inner)
    this.setVisible(this.wanted())
    return wrap
  }

  onAdd(map: maplibregl.Map) {
    window.addEventListener('vg:export', this.onExportAsked)
    window.addEventListener('vg:district-water', this.onDistrictWater)
    this.map = map
    // One column: the layers card, with the legend box under it.
    const root = document.createElement('div')
    root.className = 'maplibregl-ctrl flex w-[min(320px,calc(100vw-32px))] flex-col gap-2 text-xs text-slate-700'
    const el = document.createElement('div')
    el.className = 'relative w-full overflow-hidden rounded-lg'
    root.appendChild(el)

    // Header: title and collapse toggle (collapsed on small screens, where the card would cover the map).
    const head = document.createElement('div')
    head.className = 'flex items-center gap-2 px-2.5 py-2'
    // The district picker is the card's heading: it reads "Whole Jharkhand" or the district's name, and opens the list.
    const select = document.createElement('select')
    // The ring shows for the keyboard only, not after a mouse click.
    select.className = 'h-7 min-w-0 flex-1 cursor-pointer rounded-md border border-slate-300 bg-white px-2 text-sm font-semibold text-slate-900 outline-none hover:bg-slate-50 focus-visible:border-accent-500 focus-visible:ring-2 focus-visible:ring-accent-500/30'
    select.title = 'Show one district (every layer then shows inside it only)'
    select.setAttribute('aria-label', 'Show one district (every layer then shows inside it only)')
    select.addEventListener('change', () => this.selectDistrict(select.value || null))
    this.select = select
    this.fillSelect()
    // The state is chosen first, then the district.
    const stateSelect = document.createElement('select')
    stateSelect.className = select.className
    stateSelect.title = 'Choose the state'
    stateSelect.setAttribute('aria-label', 'Choose the state')
    stateSelect.setAttribute('data-state-picker', '1')
    for (const s of [{ ...INDIA, name: IS_INDIA ? 'Choose a state' : 'All of India', full: true }, ...STATES]) {
      const o = document.createElement('option')
      o.value = s.slug
      o.textContent = s.name
      stateSelect.appendChild(o)
    }
    stateSelect.value = MAP_STATE.slug
    stateSelect.addEventListener('change', () => openState(stateSelect.value))
    this.stateSelect = stateSelect
    const pickers = document.createElement('div')
    pickers.className = 'flex min-w-0 flex-1 flex-col gap-1'
    pickers.append(stateSelect, select)
    if (IS_INDIA) select.style.display = 'none' // there are no districts until a state is chosen
    const toggle = document.createElement('button')
    toggle.type = 'button'
    // The button says what it opens: a layers symbol and how many layers are on, then the arrow.
    toggle.className = 'focus-ring flex h-7 shrink-0 items-center gap-1 rounded-md border border-slate-300 px-1.5 text-slate-600 hover:bg-slate-50'
    const NS = 'http://www.w3.org/2000/svg'
    const layersIcon = document.createElementNS(NS, 'svg')
    layersIcon.setAttribute('viewBox', '0 0 24 24')
    layersIcon.setAttribute('aria-hidden', 'true')
    layersIcon.setAttribute('class', 'h-3.5 w-3.5 shrink-0')
    for (const d of ['M13 13.74a2 2 0 0 1-2 0L2.5 8.87a1 1 0 0 1 0-1.74L11 2.26a2 2 0 0 1 2 0l8.5 4.87a1 1 0 0 1 0 1.74z',
      'm20 14.285 1.5.845a1 1 0 0 1 0 1.74L13 21.74a2 2 0 0 1-2 0l-8.5-4.87a1 1 0 0 1 0-1.74l1.5-.845']) {
      const path = document.createElementNS(NS, 'path')
      path.setAttribute('d', d)
      path.setAttribute('fill', 'none')
      path.setAttribute('stroke', 'currentColor')
      path.setAttribute('stroke-width', '2')
      path.setAttribute('stroke-linecap', 'round')
      path.setAttribute('stroke-linejoin', 'round')
      layersIcon.appendChild(path)
    }
    const toggleCount = document.createElement('span')
    toggleCount.className = 'min-w-[1ch] text-[11px] font-semibold tabular-nums text-slate-700'
    this.toggleCount = toggleCount
    const toggleIcon = chevronIcon('h-3.5 w-3.5 transition-transform')
    toggle.append(layersIcon, toggleCount, toggleIcon)
    const body = document.createElement('div')
    body.className = 'max-h-[max(14rem,calc(100svh-24rem))] space-y-2 overflow-y-auto border-t border-slate-200 px-2.5 py-2.5'
    const setOpen = (open: boolean) => {
      body.style.display = open ? '' : 'none'
      // The arrow points up while the card is open (click to close) and down while it is closed (click to open).
      toggleIcon.style.transform = open ? 'rotate(180deg)' : ''
      toggle.title = open ? 'Close the layers panel' : 'Open the layers panel'
      toggle.setAttribute('aria-label', toggle.title)
      toggle.setAttribute('aria-expanded', String(open))
    }
    toggle.addEventListener('click', () => setOpen(body.style.display === 'none'))
    // The 3D button: the whole state tilted over terrain; off returns to the flat map.
    const btn3D = document.createElement('button')
    btn3D.type = 'button'
    btn3D.textContent = '3D'
    btn3D.addEventListener('click', () => this.toggleState3D())
    this.btn3D = btn3D
    this.sync3DButton()
    // The Order and opacity button: opens the panel beside this card.
    const stackBtn = document.createElement('button')
    stackBtn.type = 'button'
    stackBtn.setAttribute('aria-label', 'Order and opacity of the layers')
    stackBtn.setAttribute('aria-pressed', 'false')
    stackBtn.className = 'focus-ring relative flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-slate-300 text-slate-600 hover:bg-slate-50'
    stackBtn.innerHTML = '<svg viewBox="0 0 24 24" class="h-3.5 w-3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4v16"/><path d="m3 8 4-4 4 4"/><path d="M17 20V4"/><path d="m13 16 4 4 4-4"/></svg>'
    stackBtn.addEventListener('click', () => this.toggleStackPanel())
    this.stackBtn = stackBtn
    if (MAP_STATE.full) head.append(pickers, btn3D, stackBtn, toggle)
    else head.append(pickers, stackBtn, toggle)
    el.append(head, body)
    this.buildStackPanel(map)
    setOpen(typeof window === 'undefined' || window.innerWidth >= 640)

    const cmp = document.createElement('button')
    cmp.type = 'button'
    cmp.textContent = 'Compare districts'
    cmp.title = 'One figure for all 24 districts, ranked and shaded on the map'
    cmp.setAttribute('data-compare-button', '1')
    cmp.className = 'focus-ring w-full rounded-lg border border-accent-500 bg-accent-500 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-accent-600'
    cmp.addEventListener('click', () => this.onCompare?.())
    if (MAP_STATE.full) body.appendChild(cmp)
    const holder = document.createElement('div')
    holder.style.display = 'none'
    this.compareSlot = holder

    // Plan monitors: shown only while Dhanbad is open (the register of monitors covers the Dhanbad-Jharia belt).
    const sb = document.createElement('button')
    sb.type = 'button'
    sb.textContent = 'Plan monitors'
    sb.title = 'Where a new air monitor would fill a gap, from published facts'
    sb.className = 'focus-ring w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50'
    sb.style.display = 'none'
    sb.addEventListener('click', () => (this.siting ? this.closeSiting() : this.openSiting()))
    this.sitingBtn = sb
    body.appendChild(sb)

    // 3D slab of the open district ("3D slab")
    {
      const slab = document.createElement('a')
      linkToSlab(slab)
      slab.textContent = 'View as 3D slab'
      slab.title = 'The open district cut out of the ground in 3D, with map layers and water flow'
      slab.className = 'focus-ring block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-center text-xs font-semibold text-slate-700 hover:bg-slate-50'
      slab.style.display = 'none'
      this.slabLink = slab
      if (MAP_STATE.full) body.appendChild(slab)

    }
    const layerControl = this.buildLayerControl()
    if (IS_INDIA) {
      // layers belong to a state: say so in place of the list
      for (const child of Array.from(layerControl.children)) (child as HTMLElement).style.display = 'none'
      const note = document.createElement('p')
      note.className = 'px-2.5 py-3 text-sm leading-snug text-slate-600'
      note.textContent = `Choose a state to see its layers. Added so far: ${STATES.map((s) => s.name).join(' and ')}.`
      layerControl.appendChild(note)
      if (this.layerCount) this.layerCount.style.display = 'none'
      stackBtn.style.display = 'none'
    }
    body.appendChild(layerControl)

    // Assistant answers: a drop-down section under the layers. The layers fold away when an answer arrives.
    const rw = document.createElement('details')
    rw.open = true
    rw.className = 'rounded-lg border border-slate-200 bg-white'
    rw.style.display = 'none'
    const rsum = document.createElement('summary')
    rsum.className = 'flex cursor-pointer list-none items-center justify-between gap-2 px-2.5 py-2'
    const rst = document.createElement('span')
    rst.className = 'text-[10px] font-semibold uppercase tracking-widest text-slate-500'
    rst.textContent = 'Answers from the assistant'
    rsum.appendChild(rst)
    const rslot = document.createElement('div')
    rslot.className = 'border-t border-slate-200 p-2.5'
    rw.append(rsum, rslot)
    body.appendChild(rw)
    this.docked.set('answers', { node: rw, home: body })
    this.resultsWrap = rw
    this.resultsSlot = rslot

    // One dock for the district profile and the chat (tabs), so they never overlap. A bottom sheet on phones.
    const dock = document.createElement('div')
    dock.className = 'absolute bottom-[calc(var(--src-bar-h,0px)+7.5rem)] left-2 right-2 z-10 flex max-h-[60svh] flex-col overflow-hidden rounded-lg text-xs text-slate-700 md:bottom-auto md:left-auto md:right-16 md:top-3 md:max-h-[calc(100%-7.5rem)] md:w-[320px]'
    dock.style.display = 'none'
    dock.setAttribute('data-vg-dock', '1')
    const dockTabs = document.createElement('div')
    dockTabs.className = 'flex gap-1 border-b border-slate-200 bg-slate-50/60 p-1.5'
    dockTabs.style.display = 'none'
    for (const k of ['district', 'ask', 'site'] as const) {
      const b = document.createElement('button')
      b.type = 'button'
      b.addEventListener('click', () => { this.dockTab = k; this.syncDock() })
      dockTabs.appendChild(b)
      this.dockBtns[k] = b
    }
    const profile = document.createElement('div')
    profile.className = 'min-h-0 flex-1 overflow-y-auto p-2.5'
    const chatSlot = document.createElement('div')
    chatSlot.className = 'min-h-0 flex-1'
    const nearBox = document.createElement('div')
    nearBox.className = 'min-h-0 flex-1 overflow-y-auto p-2.5'
    nearBox.style.display = 'none'
    nearBox.setAttribute('data-near-card', '1')
    this.nearPanel = nearBox
    dock.append(dockTabs, profile, chatSlot, nearBox)
    map.getContainer().appendChild(dock)
    this.docked.set('district', { node: profile, home: dock })
    this.docked.set('near', { node: nearBox, home: dock })
    // On a phone the dock is a sheet over the other panels: nearly opaque, so they do not show through.
    glassify(dock, { tint: typeof window !== 'undefined' && window.innerWidth < 768 ? 0.97 : 0.78 })
    this.dock = dock
    this.dockTabs = dockTabs
    this.profileBox = profile
    this.chatSlot = chatSlot
    // Bottom toolbar: the 3D controls (height scale, satellite).
    const toolbar = document.createElement('div')
    toolbar.className = 'absolute bottom-8 left-2 right-16 z-10 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 rounded-lg px-3 py-2 text-xs text-slate-700 md:left-1/2 md:right-auto md:-translate-x-1/2'
    toolbar.style.display = 'none'
    toolbar.setAttribute('data-vg-toolbar', '1')
    map.getContainer().appendChild(toolbar)
    glassify(toolbar, { tint: 0.78, distort: true })
    this.toolbar = toolbar
    // Follow water: no button. The assistant starts it ("where does the water from Bokaro go?"); the card for the answer
    // sits at the top of the map and has its own close button.
    const water = document.createElement('div')
    // Top centre of the map; on a phone, just under the layers card and the legend bar, across the width (the bottom is taken by the district and chat sheets).
    water.setAttribute('data-vg-water', '1')
    water.className = 'absolute left-1/2 top-2 z-10 flex -translate-x-1/2 flex-col items-center gap-1.5 max-sm:left-2 max-sm:right-2 max-sm:top-[6.5rem] max-sm:translate-x-0 max-sm:items-stretch'
    const wpanel = document.createElement('div')
    wpanel.className = 'max-h-[45svh] max-sm:max-h-[34svh] w-[min(300px,calc(100vw-2rem))] overflow-y-auto rounded-lg border border-slate-200 bg-white/95 px-3 py-2 text-xs text-slate-700 shadow-md backdrop-blur-sm'
    wpanel.style.display = 'none'
    wpanel.setAttribute('role', 'status')
    wpanel.setAttribute('aria-live', 'polite')
    water.append(wpanel)
    map.getContainer().appendChild(water)
    this.dockable('flow', wpanel, water)
    this.waterPanel = wpanel
    this.waterWrap = water
    // on a phone the district sheet below would meet the water answer: it takes less height while the answer is showing
    new MutationObserver(() => {
      const both = wpanel.style.display !== 'none' && window.innerWidth < 768
      if (this.dock) this.dock.style.maxHeight = both ? '30svh' : ''
    }).observe(wpanel, { attributes: true, attributeFilter: ['style'] })
    if (!IS_INDIA) loadElevationRanges(this.pack.base).then((d) => {
      this.elevRanges = d
      this.syncElevation()
    })
    if (MAP_STATE.full) loadProfiles(this.pack.base).then((d) => {
      this.profiles = d
      this.renderProfile()
    })

    // 3D view controls (only with a district open)
    const panel = document.createElement('div')
    panel.className = 'flex flex-wrap items-center gap-x-4 gap-y-1'
    panel.style.display = 'none'
    panel.title = 'Contours every 10–100 m with heights. Click the ground for its elevation. Right-drag or Ctrl-drag to tilt and turn.'
    const ph = document.createElement('p')
    ph.className = 'text-[10px] font-semibold uppercase tracking-widest text-slate-500'
    ph.textContent = '3D'
    const hRow = document.createElement('label')
    hRow.className = 'flex items-center gap-2'
    const hText = document.createElement('span')
    hText.className = 'w-[72px] shrink-0 font-semibold tabular-nums text-slate-900'
    hText.textContent = `Heights ×${this.exaggeration}`
    const slider = document.createElement('input')
    slider.type = 'range'
    slider.min = '1'
    slider.max = '6'
    slider.step = '0.5'
    slider.value = String(this.exaggeration)
    slider.className = 'w-28 accent-accent-500'
    slider.setAttribute('aria-label', 'Height exaggeration')
    slider.addEventListener('input', () => {
      this.exaggeration = Number(slider.value)
      hText.textContent = `Heights ×${this.exaggeration}`
      const t = map.getTerrain()
      if (this.on3D && t) map.setTerrain({ ...t, exaggeration: this.exaggeration })
    })
    hRow.append(hText, slider)
    const satRow = document.createElement('label')
    satRow.className = 'flex cursor-pointer items-center gap-2'
    const satText = document.createElement('span')
    satText.className = 'font-medium text-slate-700'
    satText.textContent = 'Satellite imagery'
    const sat = document.createElement('input')
    sat.type = 'checkbox'
    sat.checked = this.satellite
    sat.className = 'h-4 w-4 accent-accent-500'
    // The same switch as "Satellite imagery" in the layer card: one state, shown in both places.
    sat.addEventListener('change', () => this.userChange({ satellite: sat.checked }))
    this.satBox = sat
    satRow.append(satText, sat)
    // Light 3D for slow computers: coarser terrain, no hillshade or contour lines, standard pixel density.
    const lightRow = document.createElement('label')
    lightRow.className = 'flex cursor-pointer items-center gap-2'
    lightRow.title = 'Faster on slow computers: coarser terrain, no hillshade or contour lines, standard pixel density'
    const lightText = document.createElement('span')
    lightText.className = 'font-medium text-slate-700'
    lightText.textContent = 'Light'
    const lightBox = document.createElement('input')
    lightBox.type = 'checkbox'
    lightBox.checked = this.light
    lightBox.className = 'h-4 w-4 accent-accent-500'
    lightBox.addEventListener('change', () => this.setLight(lightBox.checked))
    lightRow.append(lightText, lightBox)
    panel.append(ph, hRow, satRow, lightRow)
    toolbar.appendChild(panel)
    this.panel3D = panel

    // Legend: what the symbols of the layers that are on mean (the land-cover key appears here too).
    // A small "Legend" button at the bottom of the map, closed until it is clicked; the panel then opens upward from it.
    const legend = document.createElement('div')
    legend.className = 'absolute bottom-[calc(var(--src-bar-h,0px)+0.5rem)] left-3 z-30 flex flex-col-reverse items-start gap-2 text-slate-700'
    legend.setAttribute('data-legend', '1')
    this.legendWrap = legend
    const lbtn = document.createElement('button')
    lbtn.type = 'button'
    lbtn.className = 'focus-ring flex items-center gap-1.5 rounded-full border border-slate-300 bg-white/95 px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-md hover:bg-white'
    lbtn.setAttribute('aria-expanded', 'false')
    lbtn.setAttribute('aria-controls', 'vg-legend-panel')
    lbtn.title = 'Show or hide the legend'
    const lst = document.createElement('span')
    lst.textContent = 'Legend'
    this.legendLabel = lst
    // the arrow points up while the panel is closed (it opens upward) and down while it is open
    const lchev = chevronIcon('h-3 w-3 shrink-0 text-slate-500 transition-transform rotate-180')
    lbtn.append(lst, lchev)
    const lpanel = document.createElement('div')
    lpanel.id = 'vg-legend-panel'
    lpanel.className = 'relative w-[min(300px,calc(100vw-1.5rem))] rounded-lg px-2.5 py-2'
    lpanel.style.display = 'none'
    const lbody = document.createElement('div')
    lbody.className = 'max-h-[min(50svh,22rem)] space-y-1.5 overflow-y-auto'
    this.legendList = document.createElement('div')
    this.legendList.className = 'space-y-[3px]'
    const lc = document.createElement('div')
    lc.style.display = 'none'
    lbody.append(this.legendList, lc)
    lpanel.appendChild(lbody)
    const showLegend = (open: boolean) => {
      this.legendOpen = open
      this.back?.set(this.somethingOpen()) // the phone's Back button closes the legend while it is open
      lpanel.style.display = open ? '' : 'none'
      lbtn.setAttribute('aria-expanded', String(open))
      lchev.classList.toggle('rotate-180', !open)
    }
    lbtn.addEventListener('click', () => showLegend(lpanel.style.display === 'none'))
    // on a phone the open legend can fill the map: a tap on the map puts it away, and so does Back
    this.legendClose = () => { if (lpanel.style.display !== 'none') { showLegend(false); return true } return false }
    map.on('click', () => { if (window.innerWidth < 768) this.legendClose?.() })
    // column-reverse: the button (first) stays at the bottom, the panel (second) is above it
    legend.append(lbtn, lpanel)
    map.getContainer().appendChild(legend)
    this.buildPanelsButton(map)
    glassify(lpanel, { tint: 0.88 })
    this.lcLegend = lc
    // Sources strip along the bottom edge: one line, the sources of the layers that are on. The map's own controls
    // and the floating buttons sit above it.
    const bar = document.createElement('div')
    bar.className = 'absolute inset-x-0 bottom-0 z-10 flex items-start gap-2 border-t border-slate-200/70 bg-white/85 px-2.5 py-[3px] text-[10px] leading-[14px] text-slate-600 max-sm:text-xs max-sm:leading-4 backdrop-blur-sm'
    const bl = document.createElement('span')
    bl.className = 'shrink-0 text-[9px] font-bold uppercase tracking-widest text-slate-500 max-sm:text-[11px]'
    bl.textContent = 'Sources'
    const list = document.createElement('span')
    // On a phone the strip shows two lines; a tap shows all of it.
    list.className = 'min-w-0 flex-1 max-sm:line-clamp-2'
    bar.addEventListener('click', () => { if (!this.phone) list.classList.toggle('max-sm:line-clamp-2') }) // a phone opens a card instead
    bar.append(bl, list)
    map.getContainer().appendChild(bar)
    this.sourceBar = bar
    this.sourceList = list
    // The strip wraps to a second line on narrow screens, so the controls and buttons above it follow its height.
    this.barObserver = new ResizeObserver(() => {
      const h = bar.offsetHeight
      const c = map.getContainer()
      c.style.setProperty('--src-bar-h', `${h}px`)
      for (const q of ['.maplibregl-ctrl-bottom-right', '.maplibregl-ctrl-bottom-left']) {
        const n = c.querySelector<HTMLElement>(q)
        if (n) n.style.bottom = `${h}px`
      }
      toolbar.style.bottom = `${h + (window.innerWidth < 768 ? 112 : 8)}px` // on a phone it sits above the Ask the map button
    })
    this.barObserver.observe(bar)
    this.renderSources(this.wanted())
    // Tile sources report their credit when they load, and a basemap switch changes it.
    let credTimer = 0
    this.onCredits = () => { window.clearTimeout(credTimer); credTimer = window.setTimeout(() => this.renderSources(this.wanted()), 400) }
    map.on('sourcedata', this.onCredits)
    this.renderLegend(this.wanted())
    loadLandcover(this.pack.base).then((m) => {
      this.lcMeta = m
      this.refreshLegend()
    })

    map.on('styledata', this.reapply)
    map.on('style.load', this.onStyleLoad)
    glassify(el, { tint: 0.78 })
    this.el = root
    return root
  }

  private opened = false
  /** Called once our layers are in: open on the whole state, once. */
  afterLayersAdded() {
    const map = this.map
    if (this.opened || !alive(map) || this.selected) return
    this.opened = true
    map.resize()
    const [w, s, e, n] = this.pack.regionBounds
    map.fitBounds([[w, s], [e, n]], { padding: this.clear(30), duration: 0, pitch: 0, bearing: 0, maxZoom: 8 })
  }

  private slabHosts = new Map<SlabCardId, HTMLDivElement>()
  private stateShape: PackData['state'] | undefined

  /** The 3D view's Options, Water and Wind cards live in the right column like every other card: this is the place for one of them (null on a phone,
   *  where the 3D view keeps its own cards). It stays hidden until the 3D view says it is wanted (`showSlabCard`). */
  slabHost(id: SlabCardId): HTMLElement | null {
    if (!this.useCol() || !this.col) return null
    let h = this.slabHosts.get(id)
    if (!h) {
      h = document.createElement('div')
      h.className = 'p-2.5 text-xs text-slate-700'
      h.style.display = 'none'
      h.setAttribute('data-slab-side', id)
      this.slabHosts.set(id, h)
    }
    this.col.put(id, h)
    return h
  }

  showSlabCard(id: SlabCardId, show: boolean): void {
    const h = this.slabHosts.get(id)
    if (!h) return
    h.style.display = show ? '' : 'none'
    if (show) { if (this.panelsHidden) this.setPanelsHidden(false); this.setShut('right', false); this.col?.showDetails() }
  }

  /** The 3D view is closed: its cards leave the column. */
  dropSlabHosts(): void {
    for (const [id, h] of this.slabHosts) this.col?.drop(id, h)
    this.slabHosts.clear()
  }

  /** Show or hide the "Compare districts" card: in the side column on a wide screen, as a sheet over the map's lower part on a phone. */
  showCompare(show: boolean) {
    const slot = this.compareSlot
    const map = this.map
    if (!slot || !alive(map)) return
    slot.style.display = show ? '' : 'none'
    if (show && this.left) this.hideInfo()
    if (this.useCol()) {
      slot.className = ''
      this.col?.put('compare', slot)
      if (show) this.col?.front('compare')
      if (show) { if (this.panelsHidden) this.setPanelsHidden(false); this.setShut('right', false); this.col?.showDetails() }
      // it can land below the district card: bring it into view once React has drawn it
      if (show && this.left) window.setTimeout(() => slot.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 150)
      return
    }
    slot.className = 'absolute inset-x-2 bottom-[calc(var(--src-bar-h,0px)+0.5rem)] z-30 max-h-[55%] overflow-y-auto rounded-xl shadow-card-lg'
    // on a phone the layers list and this sheet together would hide the whole map
    if (this.layersDetails) this.layersDetails.open = !show
    this.col?.drop('compare', slot)
    if (slot.parentElement !== map.getContainer()) map.getContainer().appendChild(slot)
  }

  /** Show the answers section (and fold the layers away), or hide it (and reopen the layers). */
  /** Bring the Details tab of the side column to the front (the assistant has just opened a site's card while its own tab was showing). */
  showDetailsTab() {
    this.col?.showDetails()
  }

  showResults(show: boolean) {
    if (!this.resultsWrap) return
    this.resultsWrap.style.display = show ? '' : 'none'
    if (show && this.left) this.hideInfo()
    if (this.useCol()) {
      // In the column the answers are a card of their own; the layers stay as they are.
      if (show) { if (this.panelsHidden) this.setPanelsHidden(false); this.setShut('right', false); this.resultsWrap.open = true; this.col?.front('answers'); this.col?.showDetails() }
      return
    }
    if (show) {
      this.resultsWrap.open = true
      if (this.layersDetails) this.layersDetails.open = false
    } else if (this.layersDetails) this.layersDetails.open = true
  }

  /** Open or close the chat in the dock. */
  setChatOpen(open: boolean) {
    this.chatOpen = open
    if (open && this.panelsHidden) this.setPanelsHidden(false) // the round button in the corner brings the panels back
    if (open) this.setShut('right', false)
    if (open && this.selected && !this.sideChat()) this.dockTab = 'ask'
    this.col?.setChatOpen(open)
    this.paintAsk()
    this.syncDock()
  }

  /** The district page's own export buttons. */
  /** The district page's button: where the district's water comes from. */
  private readonly onDistrictWater = () => { this.startDistrictWater() }

  private readonly onExportAsked = (e: Event) => {
    const what = (e as CustomEvent<'picture' | 'report' | 'csv'>).detail
    if (what === 'picture') void this.savePicture()
    else if (what === 'report') void this.openReport()
  }

  private paintAsk(): void {
    const b = this.askBtn
    if (!b) return
    b.setAttribute('aria-pressed', String(this.chatOpen))
    b.className = `focus-ring inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-md border px-3 text-xs font-semibold ${this.chatOpen ? 'border-accent-500 bg-accent-500 text-white hover:bg-accent-600' : 'border-accent-500 bg-white text-accent-700 hover:bg-accent-50'}`
  }

  /** What can be taken away from what is on screen. */
  private exportItems(): ExportItem[] {
    const name = this.selected
    const items: ExportItem[] = [{
      id: 'picture', label: 'Map picture',
      note: this.modelKeys ? 'The flat map (not the 3D view) as a PNG, with its key and sources' : 'What is on the map, as a PNG with its key and sources',
      run: () => void this.savePicture(),
    }]
    if (name && this.profiles) {
      items.push(
        { id: 'report', label: `${name} report`, note: 'The map and the district’s figures, to print or save as PDF', run: () => void this.openReport() },
        { id: 'csv', label: `${name} figures`, note: 'A spreadsheet (CSV), each figure with its source', run: () => { const doc = this.profiles; if (doc) void this.districtWaterFacts(name).catch(() => null).then((w) => downloadDistrictCsv(name, doc, undefined, w ? waterRows(w) : [])) } },
      )
    }
    return items
  }

  private today(): string {
    return new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })
  }

  /** The key to what is drawn now, for the picture. */
  private keyEntries(): KeyEntry[] {
    const v = this.wanted()
    const key: KeyEntry[] = []
    for (const def of CONTEXT_LAYER_DEFS) {
      const k = def.key as CityContextLayerKey
      if (!v[k]) continue
      if (k === 'elevation') {
        key.push({ shape: 'ramp', color: `linear-gradient(90deg, ${ELEVATION_COLORS.join(', ')})`, label: `Height above sea level, ${this.elevRange[0]} to ${this.elevRange[1]} m` })
      } else if (k === 'landcover') {
        for (const c of this.lcMeta?.classes ?? []) key.push({ shape: 'area', color: c.color, label: c.label })
      } else key.push(...CONTEXT_LEGEND[k].filter((x) => !x.only3D || this.on3D))
    }
    const hl = currentHighlight()
    if (hl && hl.district === this.selected) {
      key.push(hl.kind === 'unit'
        ? { shape: 'area', color: '#5C4B8A', label: `${hl.name} (outline from OpenStreetMap)` }
        : hl.kind === 'town'
        ? { shape: 'area', color: TOWN_AREA_COLOR, label: hl.town }
        : { shape: 'area', color: hl.kind === 'class' ? groundWaterColor(hl.category) : '#0F172A', label: hl.kind === 'class' ? `Ground water ${hl.category} blocks (CGWB, 2025)` : `${hl.block} block` })
    }
    return key
  }

  /** The map (and the left side of a before and after, where one is on) as a picture with title, key and sources. */
  private async picture(titled = true): Promise<HTMLCanvasElement> {
    const map = this.map
    if (!alive(map)) throw new Error('There is no map')
    const shot = await captureMap(map)
    const sides = (this.yearView?.compare ?? this.compare)?.parts
    let title = this.selected ? `${this.selected} district, ${MAP_STATE.name}` : MAP_STATE.name
    if (sides?.clone) {
      const left = await captureMap(sides.clone)
      const g = shot.getContext('2d')
      const at = Math.round(shot.width * sides.frac)
      if (g && at > 0) {
        g.drawImage(left, 0, 0, at * (left.width / shot.width), left.height, 0, 0, at, shot.height)
        g.fillStyle = '#FFFFFF'
        g.fillRect(at - 2, 0, 4, shot.height)
      }
      title += sides.frac >= 0.999 ? `: ${sides.left}` : sides.frac <= 0.001 ? `: ${sides.right}` : `: ${sides.left} (left) and ${sides.right} (right)`
    }
    // trim to the open district (or the state): the rest is blank, and a phone's map runs on under its panel
    const ratio = shot.width / Math.max(map.getContainer().clientWidth, 1)
    const open = this.selected ? this.districts.find((d) => d.properties?.name === this.selected) : undefined
    const [w, s, e, n] = open ? bboxOf(open.geometry) : this.pack.regionBounds
    const corners = ([[w, s], [w, n], [e, s], [e, n]] as [number, number][]).map((c) => map.project(c))
    const xs = corners.map((c) => c.x * ratio)
    const ys = corners.map((c) => c.y * ratio)
    const part = trimTo({ x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) }, shot.width, shot.height, 28 * ratio)
    const trimmed = document.createElement('canvas')
    trimmed.width = part.w
    trimmed.height = part.h
    trimmed.getContext('2d')?.drawImage(shot, part.x, part.y, part.w, part.h, 0, 0, part.w, part.h)
    return composePicture({
      map: trimmed,
      cssWidth: part.w / ratio,
      title: titled ? title : '', // inside the report the page already says it
      subtitle: titled ? `Vayu Gati · made ${this.today()}` : '',
      key: this.keyEntries(),
      // the header's weather is not in the picture, so it is not credited there
      sources: (this.sourceList?.textContent ?? '').split('·').map((x) => x.trim()).filter((x) => x && !x.startsWith('Header weather')).join(' · '),
    })
  }

  async savePicture(): Promise<void> {
    try {
      const canvas = await this.picture()
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'))
      if (!blob) throw new Error('The picture could not be written')
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `${[this.selected ?? MAP_STATE.slug, 'map', new Date().toISOString().slice(0, 10)].join(' ').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    } catch (err) {
      console.warn('[export] picture', err)
      window.alert('The map picture could not be made. Try again once the map has finished drawing.')
    }
  }

  /** The facts for the report's water page: the same trace as the card, without drawing it. Null when the flow data cannot be read. */
  private async districtWaterFacts(name: string): Promise<RegionWaterFacts | null> {
    const geom = this.selectedGeometry()
    if (!geom) return null
    const rings = (geom.type === 'Polygon' ? geom.coordinates : geom.type === 'MultiPolygon' ? geom.coordinates.flat() : []) as [number, number][][]
    const state = this.stateShape
    const r = await computeRegionWater(this.pack.base, name, rings, (x, y) => !state || polygonAt(state, x, y) != null)
    if ('error' in r) return null
    const b = await loadRegionBundle(this.pack.base, r)
    return regionWaterFacts(r, b.data, b.canals, b.extras)
  }

  async openReport(): Promise<void> {
    const name = this.selected
    const doc = this.profiles
    if (!name || !doc) return
    const [g, picture, wells] = await Promise.all([
      loadGeography(this.pack.base).catch(() => null),
      this.picture(false).then((c) => c.toDataURL('image/png')).catch((err) => { console.warn('[export] report picture', err); return null }),
      fetch(`${this.pack.base}/${FILES.watertests}`).then((r) => (r.ok ? r.json() : null))
        .then((d: { features?: { properties: Record<string, unknown> }[] } | null) => d?.features?.map((f) => f.properties) ?? []).catch(() => []),
    ])
    const water = await this.districtWaterFacts(name).catch((err) => { console.warn('[export] report water', err); return null })
    showReport({ district: name, picture, lang: storedLang(), sections: (say) => reportSections(name, doc, g, wells, say, water), onClose: () => this.back?.set(this.somethingOpen()) })
    this.back?.set(true)
  }

  /** The circle or drawn shape shown in 3D: what the map's layers hold inside it, in the right column; null puts it away. */
  showArea(circle: { lat: number; lon: number; km: number } | null, ring: Pt[] | null): void {
    const col = this.col
    const seq = ++this.circleSeq
    if (!col) return
    if (!circle && !ring) {
      col.drop('slab')
      return
    }
    const box = (this.circleBox ??= document.createElement('div'))
    box.className = 'p-2.5 text-xs text-slate-700'
    box.style.display = ''
    box.setAttribute('data-circle-card', '1')
    const close = () => { box.style.display = 'none' }
    let render: (data: NearData | null) => void
    let ground: Ground | null = null
    if (circle) {
      const site: NearSite = { name: null, layerKey: 'circle', layerLabel: `${circle.km} km around the middle of the circle`, lng: circle.lon, lat: circle.lat }
      render = (data) => renderNearCard(box, {
        site, radiusKm: circle.km, scopeName: null, circle: true, onRadius: () => {}, onClose: close, ground,
        result: data ? analyse(data, { center: { lng: circle.lon, lat: circle.lat }, radiusKm: circle.km }) : null,
      })
    } else render = (data) => renderShapeCard(box, data ? inShape(data, ring!) : null, close)
    render(null)
    col.put('slab', box)
    col.front('slab')
    const shapeRings: [number, number][][] = circle ? [circleRing(circle.lat, circle.lon, circle.km, 90) as [number, number][]] : [ring!.map((p) => [p[0], p[1]] as [number, number])]
    const shapeName = circle ? `The ${circle.km} km circle` : 'The drawn area'
    void Promise.all([loadNearData(this.pack.base), circle ? groundAt(this.pack.base, circle.lon, circle.lat) : Promise.resolve(null)]).then(([data, g]) => {
      if (seq !== this.circleSeq) return
      ground = g
      render(data)
      box.append(this.regionWaterButton(() => this.startRegionWater(shapeName, shapeRings)))
    })
  }

  /** True when the chat lives in the side column (wide screens with a side column), not in the floating dock. */
  private sideChat(): boolean {
    return this.phone != null || (this.side != null && typeof window !== 'undefined' && window.innerWidth >= 768)
  }

  /** Give the map a column beside it (or take it away). The map narrows to make room. */
  setSidePanel(side: HTMLElement | null) {
    if (this.phone) return // the phone's panel is the column; it was made by usePhoneLayout
    if (side !== this.side) {
      // the old column is about to be emptied: cards go back to where they float, then are placed again below
      for (const c of this.docked.values()) if (c.node.isConnected && c.node.parentElement !== c.home && !c.home.contains(c.node)) c.home.appendChild(c.node)
      this.col?.destroy()
      this.col = side ? new SideColumn(side, () => { if (alive(this.map)) this.map.resize() }) : null
      if (side) {
        window.addEventListener('resize', this.onWinResize)
        this.col?.setChatOpen(this.chatOpen)
      } else window.removeEventListener('resize', this.onWinResize)
    }
    this.side = side
    this.reflow()
    this.syncDock()
  }

  /** What a click on the map shows. On a wide screen it is a card in the column and a ring marks the spot on the map; returns false when there is no column
   *  (a phone), so the caller shows its popup. */
  showInfo(lngLat: { lng: number; lat: number }, content: HTMLElement): boolean {
    const map = this.map
    if (!this.useCol() || !alive(map)) return false
    if (!this.infoCard) {
      const card = document.createElement('div')
      card.setAttribute('data-info-card', '1')
      card.className = 'text-xs text-slate-700'
      this.infoCard = card
    }
    const card = this.infoCard
    // A themed card (see popups.ts) brings its own title and close button; any other content (the height of bare ground) gets a small header with one.
    let close = content.querySelector<HTMLElement>('[data-info-close]')
    if (close) {
      card.replaceChildren(content)
    } else {
      const head = document.createElement('div')
      head.className = 'flex items-center justify-between gap-2 border-b border-slate-200 px-3 py-1.5'
      const cap = document.createElement('span')
      cap.className = 'text-[10px] font-semibold uppercase tracking-widest text-slate-500'
      cap.textContent = 'Selected on the map'
      const x = document.createElement('button')
      x.type = 'button'
      x.className = 'focus-ring flex h-6 w-6 items-center justify-center rounded-md text-base leading-none text-slate-500 hover:bg-slate-100'
      x.textContent = '\u00D7'
      x.setAttribute('aria-label', 'Close')
      x.setAttribute('data-info-close', '1')
      head.append(cap, x)
      content.classList.add('px-3', 'py-2')
      card.replaceChildren(head, content)
      close = x
    }
    close.addEventListener('click', () => this.hideInfo())
    card.style.display = ''
    if (this.panelsHidden) this.setPanelsHidden(false) // a click on the map brings its answer; the panels come back
    this.setShut('right', false)
    this.dockable('info', card, map.getContainer())
    if (this.left) {
      // new layout: one thing at a time; a district's page waits behind it
      if (this.selected) {
        const back = document.createElement('button')
        back.type = 'button'
        back.className = 'focus-ring block w-full border-b border-slate-200 px-3 py-2 text-left text-xs font-semibold text-accent-600 hover:bg-slate-50'
        back.textContent = `\u2039 Back to ${this.selected}`
        back.addEventListener('click', () => this.hideInfo())
        card.prepend(back)
      }
    }
    this.col?.front('info')
    this.col?.showDetails()
    if (this.phone) {
      window.setTimeout(() => {
        if (!alive(this.map)) return
        const box = this.map.getContainer()
        const tall = box.clientHeight - sheetCover()
        const wide = box.clientWidth - sheetCoverSide()
        const at = this.map.project([lngLat.lng, lngLat.lat])
        if (at.y > tall - 30 || at.x > wide - 30) this.map.panBy([at.x > wide - 30 ? at.x - wide / 2 : 0, at.y > tall - 30 ? at.y - tall / 2 : 0], { duration: 300 })
      }, 60)
    }
    this.infoMarker?.remove()
    const ring = document.createElement('div')
    ring.className = 'pointer-events-none h-4 w-4 rounded-full border-2 border-white bg-accent-500/40 shadow'
    this.infoMarker = new maplibregl.Marker({ element: ring }).setLngLat([lngLat.lng, lngLat.lat]).addTo(map)
    return true
  }

  hideInfo(): void {
    if (this.infoMarker && currentHighlight()?.kind === 'town') setHighlight(null) // a town's area goes with its card
    this.infoMarker?.remove()
    this.infoMarker = null
    if (this.infoCard) this.infoCard.style.display = 'none'
  }

  /** Close every panel at once (the layers card, the legend, the 3D bar, the floating cards and the right-hand column), or bring them back. */
  setPanelsHidden(on: boolean): void {
    const map = this.map
    if (!alive(map)) return
    this.panelsHidden = on
    map.getContainer().toggleAttribute('data-panels-hidden', on)
    this.col?.setHidden(on)
    if (this.left) this.left.style.width = on || this.shut.left ? '0px' : LEFT_WIDTH
    this.paintTabs()
    const b = this.panelsBtn
    if (b) {
      b.textContent = on ? (this.left ? 'Show' : 'Show panels') : this.left ? 'Hide' : 'Close panels'
      b.setAttribute('aria-pressed', String(on))
    }
  }

  private buildPanelsButton(map: maplibregl.Map): void {
    const b = document.createElement('button')
    b.type = 'button'
    b.setAttribute('data-panels-btn', '1')
    b.className = 'focus-ring absolute right-3 top-3 z-30 rounded-full border border-slate-300 bg-white/95 px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-md hover:bg-white'
    b.title = 'Close all panels to see only the map; click again to bring them back'
    b.textContent = 'Close panels'
    b.setAttribute('aria-pressed', 'false')
    b.addEventListener('click', () => this.setPanelsHidden(!this.panelsHidden))
    map.getContainer().appendChild(b)
    this.panelsBtn = b
  }

  /** The new desktop layout: the area choice and the layers go into a panel left of the map and the tools into the page header; the
   *  right column opens only when there is something to read. The controls themselves are the same ones, moved. Returns the place for a river or dam's
   *  story (right column), or null if there is nothing to do. */
  useDockedLayout(left: HTMLElement, header: HTMLElement): { story: HTMLElement } | null {
    const map = this.map
    if (!alive(map) || this.left || !this.el) return null
    this.left = left
    document.documentElement.dataset.vgLayout = 'new'
    const make = (tag: string, cls: string, text?: string) => {
      const n = document.createElement(tag)
      n.className = cls
      if (text != null) n.textContent = text
      return n
    }
    const button = (cls: string, text: string, title: string) => {
      const b = make('button', cls, text) as HTMLButtonElement
      b.type = 'button'
      b.title = title
      return b
    }
    // the platform's blue, with a short rule beside it
    const heading = (text: string) => make('p', 'border-l-[3px] border-accent-500 pl-2 text-[11px] font-bold uppercase leading-none tracking-widest text-accent-700', text)
    const tool = 'focus-ring inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50'
    const wide = 'focus-ring w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50'
    const cmp = this.el.querySelector<HTMLButtonElement>('[data-compare-button]')

    const inner = make('div', 'flex h-full min-h-0 flex-col text-xs text-slate-700')
    inner.style.width = LEFT_WIDTH
    const area = make('div', 'shrink-0 space-y-2 border-b border-slate-200 p-3')
    const layers = make('div', 'min-h-0 flex-1 space-y-2 overflow-y-auto p-3')
    area.appendChild(heading('Area'))
    if (this.stateSelect) {
      this.stateSelect.className = 'h-9 w-full cursor-pointer rounded-md border border-slate-300 bg-white px-2 text-sm font-semibold text-slate-900 outline-none hover:bg-slate-50 focus-visible:border-accent-500 focus-visible:ring-2 focus-visible:ring-accent-500/30'
      area.appendChild(this.stateSelect)
    }
    if (this.select) {
      this.select.className = 'h-9 w-full cursor-pointer rounded-md border border-slate-300 bg-white px-2 text-sm font-semibold text-slate-900 outline-none hover:bg-slate-50 focus-visible:border-accent-500 focus-visible:ring-2 focus-visible:ring-accent-500/30'
      area.appendChild(this.select)
    }
    const draw = !MAP_STATE.full ? [] : this.drawButtons('focus-ring rounded-md border bg-white px-1 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50',
      'text-[11px] leading-snug text-slate-500', 'Click')
    area.append(...draw)
    if (this.sitingBtn) {
      const show = this.sitingBtn.style.display
      this.sitingBtn.className = wide
      this.sitingBtn.textContent = 'Plan monitors'
      this.sitingBtn.style.display = show
      area.appendChild(this.sitingBtn)
    }

    const lh = make('div', 'flex items-center justify-between gap-2')
    const right = make('div', 'flex items-center gap-2')
    if (this.layerCount) right.appendChild(this.layerCount)
    if (this.stackBtn) right.appendChild(this.stackBtn)
    lh.append(heading('Layers'), right)
    layers.appendChild(lh)
    if (this.layersDetails) {
      this.layersDetails.open = true
      layers.appendChild(this.layersDetails)
      const summary = this.layersDetails.querySelector<HTMLElement>('summary')
      if (summary) summary.style.display = 'none' // the heading above says it
    }
    inner.append(area, layers)
    left.replaceChildren(inner)
    left.style.width = LEFT_WIDTH

    // header: how the map is seen | what can be done | take the figures away
    const group = (...nodes: HTMLElement[]) => {
      const g = make('div', 'flex items-center gap-1.5')
      g.append(...nodes)
      return g
    }
    const view = make('div', 'inline-flex gap-0.5 rounded-md bg-slate-100 p-0.5')
    view.setAttribute('role', 'group')
    view.setAttribute('aria-label', 'Map view')
    const flat = button('', '2D', 'The map seen from above')
    flat.addEventListener('click', () => { this.onModel?.(false); if (this.on3D) this.toggleState3D() })
    const tilted = button('', 'Tilt', 'Tilt the map over the terrain')
    tilted.addEventListener('click', () => { this.onModel?.(false); if (!this.on3D) this.toggleState3D() })
    const model = button('', '3D', 'The district or circle cut out of the ground in 3D, with map layers and water flow')
    model.addEventListener('click', () => this.onModel?.(true))
    view.append(flat, tilted, model)
    this.btnModel = model
    this.btn2D = flat
    this.btn3D = tilted
    const tools: HTMLElement[] = []
    if (cmp) {
      cmp.className = tool
      cmp.textContent = 'Compare'
      cmp.title = 'Compare the 24 districts'
      tools.push(cmp)
    }
    // the assistant is asked from the round button in the map's bottom-right corner (MapAssistant), not from here
    const get = button(tool, 'Export', 'Take away a map picture, a district report or the figures')
    get.setAttribute('data-export-button', '1')
    this.closeExport = exportMenu(get, () => this.exportItems())
    const sources = button(tool, 'Sources', 'Where everything on screen comes from')
    this.closeSources = sourcesMenu(sources, {
      base: this.pack.base,
      profiles: () => this.profiles,
      district: () => this.selected,
      // the 3D view carries its own credits; otherwise they are the strip's
      onScreen: () => {
        const slab = document.querySelector('[data-slab="embedded"] [data-slab-credits]')?.textContent
        return (slab ? slab.split('; ') : (this.sourceList?.textContent ?? '').split(' · ')).filter(Boolean)
      },
    }, {
      // the list is a page in the right-hand column, like the district and compare pages
      show: (card) => {
        if (this.panelsHidden) this.setPanelsHidden(false)
        this.setShut('right', false)
        this.dockable('sources', card, map.getContainer())
        this.col?.front('sources')
        this.col?.showDetails()
      },
      hide: (card) => {
        this.docked.delete('sources')
        this.col?.drop('sources', card)
        card.remove()
      },
    })
    // where everything on screen comes from: at the foot of the left panel
    const small = 'focus-ring h-7 w-full rounded-md border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-800 hover:bg-slate-50'
    const foot = make('div', 'grid shrink-0 grid-cols-2 gap-1.5 border-t border-slate-200 px-3 py-2')
    sources.className = small
    // feedback goes by email (the address on the Contact page); the map's page address is put in so the view can be found again
    const feedback = make('a', small + ' inline-flex items-center justify-center') as HTMLAnchorElement
    feedback.textContent = 'Feedback'
    feedback.title = 'Send a suggestion or report a problem by email'
    feedback.setAttribute('data-feedback', '1')
    feedback.href = '#'
    feedback.addEventListener('click', (e) => {
      e.preventDefault()
      const body = 'What I would like to say (a suggestion, something that looks wrong, a question):\n\n\n\nThe map page I was on:\n' + window.location.href + '\n'
      window.location.href = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('DISUM feedback')}&body=${encodeURIComponent(body)}`
    })
    foot.append(sources, feedback)
    inner.appendChild(foot)
    // the guided look around the map (components/map/MapTour.tsx) opens again from here
    const guide = button(tool, 'Guide', 'A brief walkthrough of the map')
    guide.setAttribute('data-guide-button', '1')
    guide.addEventListener('click', () => window.dispatchEvent(new CustomEvent('vg:tour')))
    const end: HTMLElement[] = []
    if (this.panelsBtn) {
      this.panelsBtn.className = 'focus-ring inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-md px-2 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-800'
      this.panelsBtn.textContent = 'Hide'
      this.panelsBtn.title = 'Hide the side panels to see only the map'
      end.push(this.panelsBtn)
    }
    const divider = () => make('span', 'h-5 w-px shrink-0 bg-slate-200')
    const row = MAP_STATE.full ? [view, divider(), group(...tools), group(get, guide), divider(), group(...end)] : [group(...end)]
    header.replaceChildren(...row)
    // a tab on each panel's inner edge; it stays on the map's edge when the panel is closed (above the 3D view too)
    const stage = map.getContainer().parentElement
    const tab = (side: 'left' | 'right') => {
      const b = button(`focus-ring absolute top-24 z-[45] flex h-14 w-5 items-center justify-center border border-slate-300 bg-white text-base leading-none text-slate-600 shadow-md hover:bg-slate-50 ${side === 'left' ? 'left-0 rounded-r-md border-l-0' : 'right-0 rounded-l-md border-r-0'}`, '', '')
      b.setAttribute('data-panel-tab', side)
      b.addEventListener('click', () => this.setShut(side, !this.shut[side]))
      stage?.appendChild(b)
      this.tabs[side] = b
      return b
    }
    this.moved = [inner, ...row, tab('left'), tab('right')]
    this.paintTabs()
    this.el.style.display = 'none' // what was the floating card is now empty
    const barName = this.panel3D?.querySelector('p')
    if (barName) barName.textContent = 'Tilt' // "3D" now names the cut-out view

    this.storySlot = document.createElement('div')
    this.col?.setWidth('360px')
    this.col?.setSingle()
    if (this.col) {
      this.col.onContent = (has) => { this.hasRight = has; this.paintTabs() }
    }
    // the credits on one line; a click shows them all
    const credits = this.sourceList
    if (credits) {
      credits.classList.add('line-clamp-1')
      credits.parentElement?.addEventListener('click', () => credits.classList.toggle('line-clamp-1'))
      if (credits.parentElement) credits.parentElement.title = 'Click to show or hide all the sources'
    }
    this.setVisible(this.wanted())
    this.sync3DButton()
    this.renderProfile()
    // the map is now narrower: frame the whole state again once the panels are in
    window.setTimeout(() => {
      if (!alive(this.map) || this.selected || this.stateMode) return
      this.map.resize()
      const [w, s, e, n] = this.pack.regionBounds
      this.map.fitBounds([[w, s], [e, n]], { padding: 30, duration: 0, maxZoom: 8 })
    }, 350)
    return { story: this.storySlot }
  }

  /** New layout: close or open one side panel; the map takes the room. */
  setShut(side: 'left' | 'right', shut: boolean): void {
    if (!this.left || this.shut[side] === shut) return
    this.shut[side] = shut
    if (side === 'left') this.left.style.width = shut || this.panelsHidden ? '0px' : LEFT_WIDTH
    else this.col?.setShut(shut)
    this.paintTabs()
  }

  private paintTabs(): void {
    for (const side of ['left', 'right'] as const) {
      const b = this.tabs[side]
      if (!b) continue
      const shut = this.shut[side]
      // no tab for a panel with nothing in it, or while everything is hidden
      b.style.display = this.panelsHidden || (side === 'right' && !this.hasRight) ? 'none' : ''
      b.textContent = (side === 'left') === shut ? '\u203A' : '\u2039'
      b.title = `${shut ? 'Open' : 'Close'} the ${side} panel`
      b.setAttribute('aria-label', b.title)
      b.setAttribute('aria-expanded', String(!shut))
    }
  }

  /** New layout: the picture the 3D view's ground is showing; null when there is no 3D view to ask. */
  setModelGround(ground: string | null): void {
    this.modelGround = ground
    this.paintModelRows()
  }

  private paintGroundTicks(): void {
    if (!this.modelKeys || this.modelGround == null) return
    for (const [key, on] of Object.entries(slabGroundTicks(this.modelGround))) {
      const input = this.layerInputs[key as CityContextLayerKey]
      if (input) input.checked = on
    }
  }

  /** Grey the switches the 3D view cannot use, and tick the ground picture it is showing. */
  private paintModelRows(): void {
    for (const [key, input] of Object.entries(this.layerInputs)) {
      const off = this.modelKeys != null && !this.modelKeys.has(key) && !(isSlabGroundKey(key) && this.modelGround != null)
      input.disabled = off
      if (input.parentElement) input.parentElement.style.opacity = off ? '0.5' : ''
      // back on the flat map the ticks are the map's own again
      if (isSlabGroundKey(key) && (this.modelKeys == null || this.modelGround == null)) input.checked = this.wanted()[key]
      this.updateNote(key as CityContextLayerKey)
    }
    this.paintGroundTicks()
  }

  /** New layout: say whether the 3D model is on screen, and which layers it can draw: the other switches are greyed while it is. */
  setModel(drawable: ReadonlySet<string> | null): void {
    this.modelKeys = drawable
    if (drawable == null) this.modelGround = null
    if (this.phone) document.documentElement.toggleAttribute('data-vg-model', drawable != null) // the 3D view has its own way back
    if (this.phone && drawable) {
      for (const id of ['area', 'layers'] as const) this.col?.drop(id)
      this.phone.setSize('peek')
    }
    // the 3D view carries its own sources: the map's strip would only stack a second one under it
    if (this.sourceBar) this.sourceBar.style.display = drawable ? 'none' : ''
    this.paintModelRows()
    this.sync3DButton()
    this.back?.set(this.somethingOpen())
  }

  /** New layout: a river or dam's story takes the right column on its own; false gives the column back. */
  showStory(show: boolean): void {
    const slot = this.storySlot
    if (!slot || !this.col) return
    if (show) {
      if (this.panelsHidden) this.setPanelsHidden(false)
      this.setShut('right', false)
      slot.style.display = ''
      this.col.put('story', slot)
      this.col.front('story')
      this.col.showDetails()
    } else {
      this.col.drop('story', slot)
    }
  }

  /** Something was just drawn on the map: a phone panel at full height steps down so that it can be seen. */
  reveal(): void {
    if (this.phone?.current === 'full') this.phone.setSize('half')
  }

  /** Padding for a framing that was written for cards floating over the map: in the desktop and phone layouts nothing floats over
   *  it, except the phone's panel. */
  private frame(floating: number | maplibregl.PaddingOptions): number | maplibregl.PaddingOptions {
    return this.left ? this.clear({ top: 40, bottom: 60, left: 40, right: 40 }) : floating
  }

  /** Padding that keeps what is framed clear of the phone's panel; elsewhere the padding asked for. */
  private clear(desktop: number | maplibregl.PaddingOptions): number | maplibregl.PaddingOptions {
    const map = this.map
    return (this.phone && map ? framePadding(map.getContainer().clientHeight) : null) ?? desktop
  }

  /** The phone layout: the map fills the screen, one panel pulls up over it, and four labelled buttons sit under it. The controls are the
   *  same ones, moved into pages of the panel. Returns the place for a river or dam's story, or null if there is nothing to do. */
  usePhoneLayout(bar: HTMLElement): { story: HTMLElement } | null {
    const map = this.map
    if (!alive(map) || this.left || !this.el) return null
    const stage = map.getContainer().parentElement
    if (!stage) return null
    document.documentElement.dataset.vgLayout = 'phone'
    const make = (tag: string, cls: string, text?: string) => {
      const n = document.createElement(tag)
      n.className = cls
      if (text != null) n.textContent = text
      return n
    }
    const button = (cls: string, text: string, label?: string) => {
      const b = make('button', cls, text) as HTMLButtonElement
      b.type = 'button'
      if (label) b.setAttribute('aria-label', label)
      return b
    }
    const wide = 'focus-ring h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800'
    const page = (id: 'area' | 'layers', title: string, extra?: HTMLElement) => {
      const box = make('div', 'text-sm text-slate-700')
      // the title and Close stay put while a long page (a layer's key, say) scrolls under them
      const head = make('div', 'sticky -top-2.5 z-10 -mx-2.5 flex items-center gap-3 border-b border-slate-200 bg-white px-2.5')
      head.setAttribute('data-page-head', id)
      const close = button('focus-ring -mr-2 flex h-11 w-11 items-center justify-center text-2xl leading-none text-slate-500', '×', `Close ${title.toLowerCase()}`)
      close.addEventListener('click', () => this.dropPage(id))
      head.append(make('h2', 'text-lg font-bold text-slate-900', title), ...(extra ? [extra] : []), make('span', 'flex-1'), close)
      box.appendChild(head)
      this.pages[id] = box
      return box
    }

    const area = page('area', 'Area')
    this.left = area // from here on the controls are "docked": one page at a time, the district as a page of its own
    const areaBody = make('div', 'space-y-2')
    if (!IS_INDIA) areaBody.appendChild(this.placeFinder())
    if (this.stateSelect) {
      this.stateSelect.className = 'h-11 w-full rounded-md border border-slate-300 bg-white px-2 text-base font-semibold text-slate-900'
      areaBody.appendChild(this.stateSelect)
    }
    if (this.select) {
      this.select.className = 'h-11 w-full rounded-md border border-slate-300 bg-white px-2 text-base font-semibold text-slate-900'
      areaBody.appendChild(this.select)
    }
    if (MAP_STATE.full) areaBody.append(...this.drawButtons('focus-ring h-11 rounded-md border bg-white px-1 text-sm font-semibold text-slate-800',
      'text-xs leading-snug text-slate-500', 'Tap', () => this.phone?.setSize('peek'))) // the map is what is drawn on
    if (this.sitingBtn) {
      const show = this.sitingBtn.style.display
      this.sitingBtn.className = wide
      this.sitingBtn.textContent = 'Plan monitors'
      this.sitingBtn.style.display = show
      areaBody.appendChild(this.sitingBtn)
    }
    const picture = button(wide, 'Save map picture')
    picture.setAttribute('data-save-picture', '1')
    picture.addEventListener('click', () => void this.savePicture())
    areaBody.appendChild(picture)
    area.appendChild(areaBody)

    const layers = page('layers', 'Layers', this.layerCount ?? undefined)
    if (this.layersDetails) {
      this.layersDetails.open = true
      layers.appendChild(this.layersDetails)
      const summary = this.layersDetails.querySelector<HTMLElement>('summary')
      if (summary) summary.style.display = 'none'
      this.arrangeLayersForPhone(this.layersDetails)
      window.addEventListener('vg:open-area', this.onOpenArea)
      window.addEventListener('vg:sheet-half', this.onSheetHalf)
      window.addEventListener('vg:sheet-full', this.onSheetFull)
      window.addEventListener('vg:slab-tool', this.onSlabTool)
    }

    // 2D | 3D, on the map
    const view = make('div', 'absolute right-2 top-2 z-[45] inline-flex gap-0.5 rounded-lg border border-slate-300 bg-white p-0.5 shadow-md')
    view.setAttribute('role', 'group')
    view.setAttribute('aria-label', 'Map view')
    view.setAttribute('data-phone-view', '1')
    const flat = button('', '2D')
    flat.addEventListener('click', () => this.onModel?.(false))
    const model = button('', '3D')
    model.addEventListener('click', () => this.onModel?.(true))
    view.append(flat, model)
    if (MAP_STATE.full) stage.appendChild(view)
    this.btn2D = flat
    this.btnModel = model
    this.btn3D = button('', 'Tilt') // not offered here (two fingers tilt the map), but the shared code paints it

    this.phone = new PhoneSheet(stage)
    this.phone.onUserSize = () => this.chosePanelHeight()
    this.phone.onChange = () => {
      this.settleUnderSheet()
      // the cards are measured again at the new height (see PhoneSheet.setSize)
      requestAnimationFrame(() => { if (this.phone && this.col) this.phone.setContent(this.col.contentHeight()) })
    }
    this.showFirstHint(stage)
    this.col = new SideColumn(this.phone.body, () => {}, true)
    this.side = this.phone.body
    this.col.setSingle()
    this.col.onContent = (has) => this.paintPhone(has)
    this.back = new BackGuard(() => this.closeTop())

    const names = { area: 'Area', layers: 'Layers', compare: 'Compare districts', ask: 'Ask' } as const
    bar.className = `grid shrink-0 ${MAP_STATE.full ? 'grid-cols-4' : 'grid-cols-2'} border-t border-slate-300 bg-white pb-[env(safe-area-inset-bottom)]`
    for (const key of (MAP_STATE.full ? ['area', 'layers', 'compare', 'ask'] as const : ['area', 'layers'] as const)) {
      const b = button('', names[key])
      if (key === 'layers') {
        // the name and the count are separate pieces of text, so that the name is still translated
        b.textContent = ''
        const word = document.createElement('span')
        word.textContent = names.layers
        this.barCount = document.createElement('span')
        this.barCount.setAttribute('data-bar-count', '1')
        b.append(word, this.barCount)
      }
      b.setAttribute('data-bar', key)
      // the sources card, if open, would hide whatever this button opens
      b.addEventListener('click', () => { stage.querySelector('[data-sources-back]')?.remove(); this.pressBar(key) })
      bar.appendChild(b)
      this.phoneBar[key] = b
    }

    this.moved = [view, ...Array.from(bar.children) as HTMLElement[]]
    this.el.style.display = 'none'
    this.panelsBtn?.remove()
    this.panelsBtn = null
    this.storySlot = document.createElement('div')
    const credits = this.sourceList
    if (credits) {
      credits.classList.remove('max-sm:line-clamp-2')
      credits.classList.add('line-clamp-1') // one line; a tap opens the whole list (a card of its own: the strip is too small to hold it)
      const strip = credits.parentElement
      if (strip) {
        strip.setAttribute('role', 'button')
        strip.tabIndex = 0
        strip.setAttribute('aria-haspopup', 'dialog')
        strip.setAttribute('aria-label', 'Show all the sources of the map and its layers')
        const open = () => this.showAllSources(stage, credits)
        strip.addEventListener('click', open)
        strip.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open() } })
      }
    }
    this.setVisible(this.wanted())
    window.setTimeout(() => this.announcePlace(), 600) // once the header is listening
    this.sync3DButton()
    this.renderProfile()
    window.addEventListener('resize', this.onWinResize)
    this.reflow() // the cards that are waiting (district page, water answer, near this site) go into the panel
    window.setTimeout(() => {
      if (!alive(this.map) || this.selected) return
      this.map.resize()
      const [w, s, e, n] = this.pack.regionBounds
      this.map.fitBounds([[w, s], [e, n]], { padding: this.clear(14), duration: 0, maxZoom: 8 })
    }, 350)
    return { story: this.storySlot }
  }

  /** The phone's panel came, went or changed height: keep what is in view out from under it. A view that shows the whole state (or the
   *  whole open district) is fitted again into the space that is left; a view the visitor has zoomed in on is only moved the same way
   *  the free space moved. Nothing is done while the map is already moving (another framing is under way and used the panel's size). */
  private settleUnderSheet(): void {
    const map = this.map
    if (!alive(map) || !this.phone || this.modelKeys) return
    const h = sheetCover()
    const w = sheetCoverSide()
    const dh = h - this.sheetCovered.h
    const dw = w - this.sheetCovered.w
    this.sheetCovered = { h, w }
    if ((!dh && !dw) || map.isMoving()) return
    map.resize() // a turned phone: the panel moves before the map has taken its new shape, and the framing needs the new one
    const geometry = this.selectedGeometry()
    const [bw, bs, be, bn] = geometry ? bboxOf(geometry) : this.pack.regionBounds
    const padding = framePadding(map.getContainer().clientHeight)
    const fitted = padding ? map.cameraForBounds([[bw, bs], [be, bn]], { padding, maxZoom: geometry ? 11 : 8 }) : undefined
    if (fitted && fitted.zoom != null && fitted.center && Math.abs(map.getZoom() - fitted.zoom) <= 1.2) {
      map.easeTo({ center: fitted.center, zoom: fitted.zoom, pitch: 0, bearing: 0, duration: 400 })
    } else {
      map.panBy([dw / 2, dh / 2], { duration: 400 })
    }
  }

  /** A box to find a town or a district by name (the usual other spellings of the districts work too). */
  private placeFinder(): HTMLElement {
    const ALT: Record<string, string> = {
      palamau: 'palamu', koderma: 'kodarma', seraikela: 'saraikela-kharsawan', saraikela: 'saraikela-kharsawan', kharsawan: 'saraikela-kharsawan',
      'west singhbhum': 'pashchimi singhbhum', 'paschim singhbhum': 'pashchimi singhbhum', 'pashchim singhbhum': 'pashchimi singhbhum',
      'east singhbhum': 'purbi singhbhum', 'purba singhbhum': 'purbi singhbhum', sahebganj: 'sahibganj', pakaur: 'pakur', hazaribag: 'hazaribagh',
    }
    const box = document.createElement('div')
    const input = document.createElement('input')
    input.type = 'search'
    input.placeholder = 'Find a town or district'
    input.autocomplete = 'off'
    input.setAttribute('aria-label', 'Find a town or district')
    input.className = 'focus-ring h-11 w-full rounded-md border border-slate-300 bg-white px-2.5 text-base text-slate-900 placeholder:text-slate-500'
    const list = document.createElement('ul')
    list.className = 'mt-1 divide-y divide-slate-100 border-t border-slate-200'
    box.append(input, list)
    const row = (title: string, kind: string, go: () => void) => {
      const li = document.createElement('li')
      const b = document.createElement('button')
      b.type = 'button'
      b.className = 'focus-ring flex min-h-11 w-full items-baseline justify-between gap-3 text-left text-sm'
      const a = document.createElement('span')
      a.className = 'font-semibold text-slate-900'
      a.textContent = title
      const k = document.createElement('span')
      k.className = 'text-xs text-slate-500'
      k.textContent = kind
      b.append(a, k)
      b.addEventListener('click', () => { go(); input.value = ''; list.replaceChildren() })
      li.appendChild(b)
      list.appendChild(li)
    }
    input.addEventListener('input', () => {
      list.replaceChildren()
      const q = input.value.trim().toLowerCase().replace(/\s+/g, ' ')
      if (q.length < 2) return
      const alt = Object.entries(ALT).filter(([k]) => k.startsWith(q) || q.startsWith(k)).map(([, v]) => v)
      const names = this.districts.map((d) => String(d.properties?.name))
      const districts = names.filter((n) => n.toLowerCase().includes(q) || alt.includes(n.toLowerCase())).slice(0, 4)
      const towns = (this.towns ?? []).filter((t) => t.name.toLowerCase().includes(q))
        .sort((a, b) => Number(b.name.toLowerCase().startsWith(q)) - Number(a.name.toLowerCase().startsWith(q)) || b.pop - a.pop).slice(0, 6)
      for (const n of districts) row(n, 'district', () => { this.selectDistrict(n); this.col?.drop('area') })
      for (const t of towns) {
        row(t.name, t.city ? 'city' : 'town', () => {
          const map = this.map
          if (!alive(map)) return
          this.selectDistrict(null, false)
          this.col?.drop('area')
          map.flyTo({ center: t.at, zoom: 11.5, pitch: 0, bearing: 0, duration: 1200, padding: framePadding(map.getContainer().clientHeight) ?? undefined })
        })
      }
      if (!list.childElementCount) {
        const none = document.createElement('li')
        none.className = 'py-2 text-sm text-slate-600'
        none.textContent = 'Nothing by that name. Try a shorter spelling.'
        list.appendChild(none)
      }
    })
    return box
  }

  /** The phone's Layers page, arranged around what is being looked at: search first, then the layers that are on, then the whole list;
   *  one surface with thin rules (no box inside the panel); each layer's subject first and its source under it in smaller type. */
  private arrangeLayersForPhone(wrap: HTMLElement): void {
    wrap.className = ''
    const search = wrap.querySelector<HTMLInputElement>('input[type=search]')
    const inner = search?.parentElement
    if (!search || !inner) return
    inner.className = ''
    search.classList.remove('mx-2.5', 'w-[calc(100%-1.25rem)]')
    search.classList.add('w-full', 'mb-2')
    const noMatch = search.nextElementSibling
    this.activeList = document.createElement('div')
    this.activeList.setAttribute('data-active-layers', '1')
    const quick = inner.firstElementChild as HTMLElement // Defaults, All off
    inner.insertBefore(search, quick)
    if (noMatch) inner.insertBefore(noMatch, quick)
    inner.insertBefore(this.activeList, quick)
    // while searching, what is on the map shrinks to one line, so the matches come straight under the box
    const summary = document.createElement('button')
    summary.type = 'button'
    summary.setAttribute('data-active-summary', '1')
    summary.className = 'focus-ring flex min-h-11 w-full items-center border-b border-slate-200 text-left text-sm font-semibold text-accent-700'
    summary.addEventListener('click', () => { this.showActiveInSearch = !this.showActiveInSearch; this.paintSearching() })
    inner.insertBefore(summary, this.activeList)
    this.activeSummary = summary
    this.searchBox = search
    search.addEventListener('input', () => { this.showActiveInSearch = false; this.paintSearching() })
    quick.className = 'mt-3 flex items-center justify-between gap-3 border-b border-slate-300 text-sm'
    const all = document.createElement('h3')
    all.className = 'flex-1 text-sm font-bold text-slate-900'
    all.textContent = 'All layers'
    quick.prepend(all)
    for (const [key, input] of Object.entries(this.layerInputs)) {
      const text = input.parentElement?.querySelector<HTMLElement>('span.flex-1')
      if (!text) continue
      const def = CONTEXT_LAYER_DEFS.find((d) => d.key === key)
      const parts = labelParts(key === 'waterflow' ? text.textContent ?? '' : def?.label ?? text.textContent ?? '')
      text.textContent = ''
      const name = document.createElement('span')
      name.className = 'block text-sm text-slate-900'
      name.textContent = parts.name
      text.appendChild(name)
      if (parts.detail) {
        const detail = document.createElement('span')
        detail.className = 'block text-xs text-slate-500'
        detail.textContent = parts.detail
        text.appendChild(detail)
      }
    }
    this.quickRow = quick
    this.activeDrawn = ''
    this.renderActive(this.wanted())
    this.paintSearching()
  }

  /** The Layers page while a word is being searched for: matches first; the layers on the map behind one line. */
  private paintSearching(): void {
    const summary = this.activeSummary
    const list = this.activeList
    if (!summary || !list) return
    const searching = (this.searchBox?.value.trim() ?? '') !== ''
    const on = Object.values(this.wanted()).filter(Boolean).length
    summary.style.display = searching ? '' : 'none'
    summary.textContent = this.showActiveInSearch ? 'Hide the layers on the map' : `Show the ${on} on the map`
    summary.setAttribute('aria-expanded', String(this.showActiveInSearch))
    list.style.display = searching && !this.showActiveInSearch ? 'none' : ''
    if (this.quickRow) this.quickRow.style.display = searching ? 'none' : ''
  }

  /** The layers that are on, the one switched on last first (the Layers page and the header read them in this order). */
  private newestFirst(v: CityContextVisibility): CityContextLayerKey[] {
    const on = CONTEXT_LAYER_DEFS.map((d) => d.key as CityContextLayerKey).filter((k) => v[k])
    this.recent = [...on.filter((k) => !this.recent.includes(k)), ...this.recent.filter((k) => on.includes(k))]
    return this.recent
  }

  /** The layers that are on, each with its settings and a way to take it off. */
  private renderActive(v: CityContextVisibility): void {
    const box = this.activeList
    if (!box) return
    this.paintSearching()
    const on = this.newestFirst(v).map((k) => CONTEXT_LAYER_DEFS.find((d) => d.key === k)!)
    const drawn = `${on.map((d) => d.key).join()}|${this.suspended.join()}`
    if (drawn === this.activeDrawn) return // redrawing would close an open settings card
    this.activeDrawn = drawn
    if (this.openCard && box.contains(this.openCard.card)) this.openCard = null
    box.replaceChildren()
    const head = document.createElement('h3')
    head.className = 'border-b border-slate-300 pb-1 text-sm font-bold text-slate-900'
    head.textContent = on.length ? 'On the map' : 'Nothing is switched on'
    box.appendChild(head)
    for (const d of on) {
      const key = d.key as CityContextLayerKey
      const parts = labelParts(d.label)
      const line = document.createElement('div')
      line.className = 'flex min-h-11 items-center gap-2 border-b border-slate-100'
      line.setAttribute('data-active-row', key)
      const sw = document.createElement('span')
      sw.className = 'h-3 w-3 shrink-0 rounded-sm border border-slate-300'
      sw.style.background = CONTEXT_SWATCH[key]
      const text = document.createElement('span')
      text.className = 'min-w-0 flex-1 py-1'
      const name = document.createElement('span')
      name.className = 'block text-sm font-semibold leading-tight text-slate-900'
      name.textContent = parts.name
      text.appendChild(name)
      if (parts.detail) {
        const detail = document.createElement('span')
        detail.className = 'block text-xs leading-tight text-slate-500'
        detail.textContent = parts.detail
        text.appendChild(detail)
      }
      const set = document.createElement('button')
      set.type = 'button'
      set.className = 'focus-ring min-h-11 shrink-0 px-2 text-sm font-semibold text-accent-700'
      set.textContent = 'Key'
      set.setAttribute('aria-label', `${d.label}: colours, source, date, opacity`)
      set.setAttribute('aria-expanded', 'false')
      set.addEventListener('click', () => this.toggleLayerCard(key, line, set))
      const off = document.createElement('button')
      off.type = 'button'
      off.className = 'focus-ring min-h-11 shrink-0 px-2 text-sm font-semibold text-slate-600'
      off.textContent = 'Off'
      off.setAttribute('aria-label', `Switch off ${d.label}`)
      off.addEventListener('click', () => this.userChange({ [key]: false }))
      line.append(sw, text, set, off)
      box.appendChild(line)
    }
    this.renderPutAway(box)
  }

  /** The layers a comparison put away: they come back when it closes, unless the visitor leaves one off. */
  private renderPutAway(box: HTMLElement): void {
    if (!this.suspended.length) return
    const head = document.createElement('h3')
    head.className = 'mt-3 border-b border-slate-300 pb-1 text-sm font-bold text-slate-900'
    head.textContent = 'Temporarily hidden during comparison'
    const why = document.createElement('p')
    why.className = 'py-1 text-xs text-slate-600'
    why.textContent = 'These come back when you close the comparison.'
    box.append(head, why)
    for (const key of this.suspended) {
      const parts = labelParts(CONTEXT_LAYER_DEFS.find((d) => d.key === key)?.label ?? key)
      const line = document.createElement('div')
      line.className = 'flex min-h-11 items-center gap-2 border-b border-slate-100'
      line.setAttribute('data-away-row', key)
      const name = document.createElement('span')
      name.className = 'min-w-0 flex-1 text-sm text-slate-700'
      name.textContent = parts.name
      const leave = document.createElement('button')
      leave.type = 'button'
      leave.className = 'focus-ring min-h-11 shrink-0 px-2 text-sm font-semibold text-slate-600'
      leave.textContent = 'Leave off'
      leave.setAttribute('aria-label', `Do not bring back ${parts.name}`)
      leave.addEventListener('click', () => {
        this.userChose({ [key]: false })
        this.setVisible(this.wanted())
      })
      line.append(name, leave)
      box.appendChild(line)
    }
  }

  /** Tell the phone header which place is open (the whole state, or a district). */
  private announcePlace(): void {
    // told on every screen size: the phone header shows the place, and the page's tab title follows it (pages/CommandView.tsx)
    window.dispatchEvent(new CustomEvent('vg:place', { detail: { district: this.selected, region: this.pack.regionLabel } }))
  }

  /** The whole sources list as a card over the map (phone): one credit to a line, with a button to close it. */
  private showAllSources(stage: HTMLElement, credits: HTMLElement): void {
    const old = stage.querySelector('[data-sources-back]')
    if (old) { old.remove(); return }
    // a dimmed backdrop, so the list is clearly on top of whatever is open; a tap outside closes it
    const back = document.createElement('div')
    back.setAttribute('data-sources-back', '1')
    back.className = 'absolute inset-0 z-[48] bg-slate-900/40'
    back.addEventListener('click', (e) => { if (e.target === back) back.remove() })
    const card = document.createElement('div')
    card.setAttribute('data-sources-card', '1')
    card.setAttribute('role', 'dialog')
    card.setAttribute('aria-label', 'Sources')
    card.className = 'absolute inset-x-2 bottom-2 flex max-h-[70%] flex-col rounded-lg border border-slate-300 bg-white shadow-lg'
    const head = document.createElement('div')
    head.className = 'flex items-center justify-between border-b border-slate-200 px-3'
    const title = document.createElement('p')
    title.className = 'text-sm font-bold text-slate-900'
    title.textContent = 'Sources'
    const close = document.createElement('button')
    close.type = 'button'
    close.className = 'focus-ring min-h-11 px-2 text-sm font-semibold text-accent-700'
    close.textContent = 'Close'
    close.addEventListener('click', () => back.remove())
    head.append(title, close)
    const list = document.createElement('ul')
    list.className = 'min-h-0 flex-1 space-y-1.5 overflow-y-auto px-3 py-2 text-sm leading-snug text-slate-800'
    for (const t of (credits.textContent ?? '').split('·').map((x) => x.trim()).filter(Boolean)) {
      const li = document.createElement('li')
      li.textContent = t
      list.appendChild(li)
    }
    // where to tell us when a figure or a place looks wrong (the website's Contact page, in a tab of its own so the map stays as it is)
    const report = document.createElement('p')
    report.className = 'border-t border-slate-200 px-3 text-sm text-slate-700'
    const link = document.createElement('a')
    link.href = '/contact'
    link.target = '_blank'
    link.rel = 'noopener'
    link.className = 'focus-ring inline-flex min-h-11 items-center font-semibold text-accent-700 underline underline-offset-2'
    link.textContent = 'Report a problem'
    report.append('Something looks wrong? ', link)
    // the guided look around, again (phone: the header has no Guide button)
    const tour = document.createElement('button')
    tour.type = 'button'
    tour.className = 'focus-ring min-h-11 border-t border-slate-200 px-3 text-left text-sm font-semibold text-accent-700'
    tour.textContent = 'View the walkthrough again'
    tour.addEventListener('click', () => { back.remove(); window.dispatchEvent(new CustomEvent('vg:tour')) })
    card.append(head, list, report, tour)
    back.appendChild(card)
    stage.appendChild(back)
    close.focus()
  }

  /** A first visit: one plain line on what to do, until the visitor does something (it is not shown again). */
  private showFirstHint(stage: HTMLElement): void {
    const map = this.map
    try { if (localStorage.getItem('vg-first-hint') === '1') return } catch { /* storage is off: show it each time */ }
    if (!alive(map)) return
    const note = document.createElement('p')
    note.setAttribute('data-first-hint', '1')
    note.className = 'pointer-events-none absolute inset-x-3 bottom-3 z-[44] rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 shadow-md'
    note.textContent = IS_INDIA ? 'Tap a shaded state on the map to open its layers.' : 'Tap a town or a district on the map, or use the buttons below.'
    stage.appendChild(note)
    const timer = window.setTimeout(() => this.hintDone?.(), 15000)
    this.hintDone = () => {
      this.hintDone = null
      window.clearTimeout(timer)
      note.remove()
      if (alive(map)) { map.off('click', onTouch); map.off('dragstart', onTouch); map.off('zoomstart', onTouch) }
      try { localStorage.setItem('vg-first-hint', '1') } catch { /* nothing to remember it in */ }
    }
    // only the visitor's own touches count: the map zooms by itself when it starts
    const onTouch = (e?: { originalEvent?: unknown }) => { if (!e?.originalEvent) return; this.hintDone?.() }
    map.on('click', onTouch)
    map.on('dragstart', onTouch)
    map.on('zoomstart', onTouch)
  }

  /** Put a page of the phone panel away. Leaving Area also ends a drawing tool that was started from it (the map would stay in drawing mode). */
  private dropPage(id: string): void {
    if (id === 'area' && this.pickingCircle) this.stopCirclePick()
    if (id === 'area' && this.pickingPoint) this.stopPointPick()
    this.col?.drop(id)
  }

  /** On a phone: give a conversation (or the keyboard) the whole height. */
  growChat(): void {
    if (this.phone && this.col?.chatShowing && this.phone.current === 'half') this.phone.setSize('full')
  }

  /** On a phone: step a full-height chat down to half, so what an answer did to the map can be seen. */
  revealMap(): void {
    if (this.phone && this.col?.chatShowing && this.phone.current === 'full') this.phone.setSize('half')
  }

  /** One of the four buttons: open its page, or put it away if it is the one showing. */
  private pressBar(key: 'area' | 'layers' | 'compare' | 'ask'): void {
    this.hintDone?.()
    const col = this.col
    if (!col || !this.phone) return
    const asking = col.chatShowing
    if (key === 'ask') {
      this.onAsk?.(!asking)
      if (!asking) this.phone.setSize('half') // the assistant raises it as the conversation grows
      return
    }
    if (asking) this.onAsk?.(false)
    if (this.modelKeys) this.onModel?.(false) // these are about the map
    const compareOn = this.compareSlot != null && this.compareSlot.style.display !== 'none'
    if (key === 'compare') {
      for (const id of ['area', 'layers'] as const) this.dropPage(id)
      if (!compareOn || col.frontId === 'compare' || asking) this.onCompare?.()
      else col.front('compare')
      return
    }
    const node = this.pages[key]
    if (!node) return
    if (col.frontId === key && !asking) {
      this.dropPage(key)
      return
    }
    this.hideInfo()
    col.put(key, node)
    col.front(key)
    this.phone.setSize('half')
  }

  /** Whether there is something over the map for the phone's Back button to close. */
  private somethingOpen(): boolean {
    return this.modelKeys != null || this.yearView != null || this.timeBar != null || (this.phone != null && this.legendOpen) || (this.col != null && (this.col.chatShowing || this.col.frontId != null))
  }

  /** The phone's Back button: one step back, the topmost thing first. */
  private closeTop(): void {
    const col = this.col
    if (!col || !this.phone) return
    const front = col.frontId
    if (closeReport()) { /* the report was on top */ }
    else if (this.legendClose?.()) { /* the legend was open over the map */ }
    else if (this.yearView && this.yearClose) this.yearClose()
    else if (this.timeBar) this.onChange({ forestloss: false }) // the tree cover loss time-lapse
    else if (this.modelKeys) this.onModel?.(false)
    else if (col.chatShowing) this.onAsk?.(false)
    else if (this.phone.current === 'full') this.phone.setSize('half')
    else if (front === 'story') this.onStoryBack?.()
    else if (front === 'info') this.hideInfo()
    else if (front === 'area' || front === 'layers') this.dropPage(front)
    else if (front === 'compare') this.onCompare?.()
    else if (front === 'near') this.closeNear()
    else if (front === 'siting') this.closeSiting()
    else if (front === 'order') this.toggleStackPanel(false)
    else if (front === 'answers') this.showResults(false)
    else if (front === 'district') this.selectDistrict(null)
    window.setTimeout(() => this.back?.set(this.somethingOpen()), 150) // once the screen has settled
  }

  /** Open or put away the panel, set its height for a newly opened page, and mark the button that is on. */
  private paintPhone(has: boolean): void {
    const sheet = this.phone
    const col = this.col
    if (!sheet || !col) return
    sheet.setOpen(has)
    // a short page (a tapped place, the water prompt, Area) gets a panel its own size, once it is drawn
    requestAnimationFrame(() => sheet.setContent(col.contentHeight()))
    this.back?.set(this.somethingOpen())
    const front = col.chatShowing ? 'ask' : col.frontId
    if (front !== this.phoneFront) {
      this.phoneFront = front
      if (front === 'ask') sheet.setSize('half')
      else if (front != null && !this.modelKeys) sheet.setSize('half')
    }
    for (const [key, b] of Object.entries(this.phoneBar)) {
      const on = front === key
      b.className = `focus-ring h-[52px] border-t-2 px-1 text-[13px] leading-tight font-semibold ${on ? 'border-accent-500 text-accent-700' : 'border-transparent text-slate-700'}`
      b.setAttribute('aria-pressed', String(on))
    }
  }

  /** Whether clicks are shown as cards in the column (true on a wide screen with a column), so the caller can build the card version of the content. */
  usesColumn(): boolean {
    return this.useCol()
  }

  /** True when the cards go in the column (a wide screen with a column), false when they float over the map as before (phones). */
  private useCol(): boolean {
    return this.col != null && typeof window !== 'undefined' && (this.phone != null || window.innerWidth >= 768)
  }

  /** A card that prints text: in the column on a wide screen, floating at its own place otherwise. `home` is where it floats. */
  private dockable(id: string, node: HTMLElement, home: HTMLElement) {
    this.docked.set(id, { node, home })
    this.placeCard(id, node, home)
  }

  private placeCard(id: string, node: HTMLElement, home: HTMLElement) {
    if (this.useCol()) {
      this.col?.put(id, node)
    } else {
      this.col?.drop(id, node)
      if (node.parentElement !== home) home.appendChild(node)
    }
  }

  /** The screen crossed the width where the column is used: put every card where it belongs. */
  private reflow() {
    for (const [id, c] of [...this.docked]) {
      // a card that has been removed (its bar was closed or its view ended) is forgotten: it must never be put back
      if (!c.node.isConnected) { this.docked.delete(id); this.col?.drop(id); continue }
      this.placeCard(id, c.node, c.home)
    }
    this.syncDock()
  }

  /** The dock shows the district profile and/or the chat; tabs appear only when both exist. */
  private syncDock() {
    const dock = this.dock
    if (!dock) return
    const hasD = !!this.selected && MAP_STATE.full // other states have no district page
    const side = this.sideChat()
    const hasC = this.chatOpen && !side
    const hasS = this.near != null
    if (this.useCol()) {
      // Wide screen: the profile and the near-site card are cards in the column, not tabs in a floating dock.
      dock.style.display = 'none'
      if (this.profileBox) this.profileBox.style.display = hasD ? '' : 'none'
      if (this.nearPanel) this.nearPanel.style.display = hasS ? '' : 'none'
      if (this.dockTabs) this.dockTabs.style.display = 'none'
      if (this.chatSlot && this.col && this.chatSlot.parentElement !== this.col.chatPane) this.col.chatPane.appendChild(this.chatSlot)
      if (this.chatSlot) { this.chatSlot.className = 'h-full text-xs text-slate-700'; this.chatSlot.style.display = '' }
      this.col?.setChatOpen(this.chatOpen)
      return
    }
    dock.style.display = hasD || hasC || hasS ? '' : 'none'
    this.syncSide(side)
    const avail = (['district', 'ask', 'site'] as const).filter((k) => (k === 'district' ? hasD : k === 'ask' ? hasC : hasS))
    const tab = avail.includes(this.dockTab) ? this.dockTab : (avail[0] ?? 'district')
    if (this.profileBox) this.profileBox.style.display = hasD && tab === 'district' ? '' : 'none'
    if (this.chatSlot && !side) this.chatSlot.style.display = hasC && tab === 'ask' ? '' : 'none'
    if (this.nearPanel) this.nearPanel.style.display = hasS && tab === 'site' ? '' : 'none'
    if (this.dockTabs) this.dockTabs.style.display = avail.length > 1 ? '' : 'none'
    const labels = { district: this.selected ?? 'District', ask: 'Ask the map', site: 'Near this site' }
    for (const k of ['district', 'ask', 'site'] as const) {
      const b = this.dockBtns[k]
      if (!b) continue
      b.style.display = (k === 'district' ? hasD : k === 'ask' ? hasC : hasS) ? '' : 'none'
      b.textContent = labels[k]
      b.className = `min-w-0 flex-1 truncate rounded-lg px-2 py-1.5 text-xs font-semibold transition ${tab === k ? 'bg-accent-500 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50'}`
    }
  }

  /** Put the sources strip in a footer under the whole row (map and side column), or back on the map. */
  setFooter(footer: HTMLElement | null) {
    const bar = this.sourceBar
    const map = this.map
    if (!bar || !alive(map)) return
    const c = map.getContainer()
    if (footer) {
      if (bar.parentElement !== footer) footer.appendChild(bar)
      bar.className = 'flex w-full items-start gap-2 border-t border-slate-200/70 bg-white px-2.5 py-[3px] text-[10px] leading-[14px] text-slate-600 max-sm:text-xs max-sm:leading-4'
      this.barObserver?.disconnect()
      // The map ends above the strip, so nothing on the map needs to clear it.
      c.style.setProperty('--src-bar-h', '0px')
      for (const q of ['.maplibregl-ctrl-bottom-right', '.maplibregl-ctrl-bottom-left']) {
        const n = c.querySelector<HTMLElement>(q)
        if (n) n.style.bottom = ''
      }
      if (this.toolbar) this.toolbar.style.bottom = typeof window !== 'undefined' && window.innerWidth < 768 ? '7rem' : '0.75rem'
    } else if (bar.parentElement !== c) {
      c.appendChild(bar)
      bar.className = 'absolute inset-x-0 bottom-0 z-10 flex items-start gap-2 border-t border-slate-200/70 bg-white/85 px-2.5 py-[3px] text-[10px] leading-[14px] text-slate-600 max-sm:text-xs max-sm:leading-4 backdrop-blur-sm'
      this.barObserver?.observe(bar)
    }
  }

  /** Move the chat between the dock and the side column, and open or close the column. */
  private syncSide(side: boolean) {
    const slot = this.chatSlot
    const col = this.side
    if (!slot || !this.dock) return
    // (a wide screen with a column is handled in syncDock; this is the floating dock of a phone)
    void side
    void col
    if (slot.parentElement !== this.dock) this.dock.appendChild(slot)
    slot.className = 'flex min-h-0 flex-1 flex-col'
  }

  get waterActive() {
    return this.waterOn
  }

  /** Follow water: with a point, fly there and trace it; with none, the next click on the map is traced. Started by the
   *  assistant (there is no button). */
  startWater(lng: number | null, lat: number | null) {
    const map = this.map
    if (!alive(map)) return
    this.waterOn = true
    this.syncMask()
    map.getCanvas().style.cursor = 'crosshair'
    // The layer switch in the layers card follows the tool (the assistant can start it too).
    if (!this.wanted().waterflow) this.onChange({ waterflow: true })
    // Start the 10 MB flow data download now, so the answer does not wait for it.
    void loadHydro(this.pack.base).catch(() => { /* reported when a point is traced */ })
    // On a slow connection the first answer waits for the download: say how far it is.
    const stop = onHydroProgress((f) => {
      if (this.waterPanel && !this.waterPanel.querySelector('dl, [data-answer]') && f < 1) {
        this.setWaterStatus(`Loading the terrain flow data for the first time: ${Math.round(f * 100)}%`)
        // the status replaces the panel, and with it the district button: put it back
        if (lng == null && this.selected) this.waterPanel.appendChild(this.regionWaterButton(() => this.startDistrictWater()))
      }
      if (f >= 1) stop()
    })
    if (lng != null && lat != null) {
      this.setWaterStatus('Tracing the water (the first time this loads about 10 MB of terrain data)…')
      map.flyTo({ center: [lng, lat], zoom: Math.max(map.getZoom(), 9.5), duration: 1200 })
      map.once('moveend', () => this.waterTrace?.(lng, lat, 14))
    } else {
      this.setWaterStatus('Tap a point on the map. You will see the area whose water reaches it, and the path the water takes from it.')
      if (this.selected && this.waterPanel) this.waterPanel.appendChild(this.regionWaterButton(() => this.startDistrictWater()))
      // a phone: the panel must leave the map free to tap (a chat that asked for this is stepped down to half)
      if (this.phone) this.phone.setSize(this.col?.chatShowing ? 'half' : 'peek')
    }
  }

  /** Stop following water and remove its overlays. */
  stopWater() {
    this.waterOn = false
    this.syncMask()
    if (this.wanted().waterflow) this.onChange({ waterflow: false })
    this.clearWater()
    const map = this.map
    if (alive(map)) map.getCanvas().style.cursor = ''
  }

  /** The button that asks where an area's water comes from. */
  private regionWaterButton(go: () => void): HTMLElement {
    const wrap = document.createElement('div')
    wrap.className = 'mt-2 border-t border-slate-200/80 pt-2'
    const b = document.createElement('button')
    b.type = 'button'
    b.setAttribute('data-region-water', '')
    b.className = 'focus-ring w-full rounded-md border border-slate-300 bg-white px-2 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50'
    b.textContent = 'Where does this area\u2019s water come from?'
    b.addEventListener('click', go)
    wrap.appendChild(b)
    return wrap
  }

  /** The water of an area: the streams that bring it in and take it out, with dams, canals and what lies on the land above. */
  startRegionWater(name: string, rings: [number, number][][]) {
    const map = this.map
    if (!alive(map)) return
    this.waterOn = true
    this.syncMask()
    if (!this.wanted().waterflow) this.onChange({ waterflow: true })
    this.setWaterStatus(`Tracing where the water of ${name} comes from (the first time this loads about 10 MB of terrain data)…`)
    this.regionWaterTrace?.(name, rings)
  }

  /** The open district's water, from the water card's button. */
  startDistrictWater() {
    const g = this.selectedGeometry()
    if (!g || !this.selected) return
    const rings = g.type === 'Polygon' ? g.coordinates : g.type === 'MultiPolygon' ? g.coordinates.flat() : []
    this.startRegionWater(this.selected, rings as [number, number][][])
  }

  /** The answer for an area. */
  showRegionWater(r: RegionWaterResult) {
    const panel = this.waterPanel
    if (!panel) return
    this.col?.showDetails()
    requestAnimationFrame(() => {
      const box = panel.closest<HTMLElement>('[data-side-details]')
      if (box) box.scrollTop += panel.getBoundingClientRect().top - box.getBoundingClientRect().top - 10
    })
    panel.replaceChildren()
    panel.classList.add('relative')
    panel.appendChild(this.waterClose())
    const body = document.createElement('div')
    panel.appendChild(body)
    body.append(Object.assign(document.createElement('p'), { className: 'text-xs text-slate-500', textContent: 'Reading the dams, canals and places…' }))
    void loadRegionBundle(this.pack.base, r).then((bundle) => {
      if (!body.isConnected) return
      body.replaceChildren()
      renderRegionWater(body, r, bundle)
    }).catch((err) => {
      console.warn('[ViewControl] region water', err)
      if (body.isConnected) body.replaceChildren(Object.assign(document.createElement('p'), { className: 'text-xs text-slate-600', textContent: 'The dams, canals and places could not be read.' }))
    })
  }

  /** A close button for the water card (the card is the only control: there is no Follow water button). */
  private waterClose(): HTMLButtonElement {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'focus-ring absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700'
    b.setAttribute('aria-label', 'Close the water trace')
    b.title = 'Close the water trace'
    b.textContent = '×'
    b.style.fontSize = '16px'
    b.style.lineHeight = '1'
    b.addEventListener('click', () => this.stopWater())
    return b
  }

  /** Show the time slider bar while the tree cover loss layer is on, and take it away when it is off. Starts playing once, the first time. */
  private async syncTimeBar(on: boolean) {
    const map = this.map
    if (!on) {
      this.timeBar?.destroy()
      this.timeBar = null
      this.setTimeMode('loss', 0)
      if (this.minesAdded) {
        this.minesAdded = false
        this.onChange({ mining: false })
      }
      return
    }
    if (this.timeBar || this.timeLoading || !alive(map)) return
    const other = YEAR_VIEW_KEYS.filter((k) => this.wanted()[k])
    if (other.length) this.onChange(Object.fromEntries(other.map((k) => [k, false]))) // one time view at a time
    this.timeLoading = true
    try {
      const data = await loadForestData(this.pack.base)
      await loadLandsat(this.pack.base) // the 2001-onward pictures, when they are built; the comparison falls back to Sentinel-2 without them
      if (!alive(map) || !this.wanted().forestloss || this.timeBar) return
      const bar = new TimeBar({
        meta: data.meta, scope: () => this.selected, places: this.forestPlaces(data.meta),
        onTime: (t) => setForestTime(this.map, t),
        onMode: (mode, t, right) => this.setTimeMode(mode, t, right),
        pics: picOptions(),
        onFold: (folded) => this.phone?.setSize(folded ? 'peek' : 'half'),
        onCompareYears: (l, r) => { this.compare?.setYears(l, r); showPic(this.map, r) },
        onView: (v) => setForestView(this.map, v),
        minesOn: () => this.wanted().mining,
        toggleMines: () => this.userChange({ mining: !this.wanted().mining }),
        onClose: () => this.onChange({ forestloss: false }),
        onPlaying: (on) => this.compare?.setPlaying(on),
      })
      this.dockable('view', bar.root, map.getContainer())
      this.timeBar = bar
      setForestView(map, 'all')
      // the mines are the point of looking at tree cover loss, so they are on from the start (the bar's button hides them)
      if (!this.wanted().mining) {
        this.minesAdded = true
        this.onChange({ mining: true })
      }
      if (!this.timeAutoplayed && !TimeBar.reducedMotion) {
        this.timeAutoplayed = true
        bar.play()
      }
    } catch (err) {
      console.warn('[time bar]', err)
    } finally {
      this.timeLoading = false
    }
  }

  /** The "compare two years" views (surface water, night lights, built-up area): the card, the main map's right-hand picture and the look-alike map's left-hand picture. One at a time. */
  private async syncYearView(v: Record<string, boolean>) {
    const map = this.map
    const cur = this.yearView?.topic.key ?? null
    // the view just switched on wins over the one already open
    const want = YEAR_VIEW_KEYS.find((k) => v[k] && k !== cur) ?? (cur && v[cur] ? cur : null)
    if (!want) {
      this.teardownYear()
      return
    }
    const stale = YEAR_VIEW_KEYS.filter((k) => k !== want && v[k])
    if (stale.length) this.onChange(Object.fromEntries(stale.map((k) => [k, false])))
    if (cur === want || this.yearLoading || !alive(map)) return
    if (cur) this.teardownYear()
    if (this.wanted().forestloss) this.onChange({ forestloss: false }) // one time view at a time
    this.yearLoading = true
    try {
      const topic = YEAR_TOPICS[want as YearViewKey]
      const data = await loadYearTopic(this.pack.base, topic)
      if (!data || !alive(map) || !this.wanted()[want as YearViewKey] || this.yearView) return
      data.set.folder = topic.folder // the brightened set is off each time the card opens
      this.suspendOverlays('year', [])
      const base = this.pack.base
      const first = data.set.years[0].key
      const last = data.set.years[data.set.years.length - 1].key
      let leftYear = first
      addYearScene(map, base, topic, data, last)
      const compare = new SatCompare(map, {
        base, scope: () => this.selectedGeometry(), left: first, right: last, mines: false, outlines: this.wanted().districts,
        custom: {
          addLeft: (clone) => addYearScene(clone, base, topic, data, leftYear, labelFont(map)), update: (clone, l) => setYearPicture(clone, base, topic, data, l),
          label: (k) => k, labels: { left: first, right: last }, glyphs: map.getStyle()?.glyphs as string | undefined,
        },
      })
      const fly = (lng: number, lat: number, zoom: number) => () => map.flyTo({ center: [lng, lat], zoom, duration: 1800, pitch: 0, bearing: 0 })
      const view: YearView = { topic, data, compare, right: last, bar: null as unknown as YearBar }
      view.bar = new YearBar({
        topic, years: data.set.years,
        onYears: (l, r) => {
          leftYear = l
          compare.setYears(l, r)
          if (r !== view.right) {
            view.right = r
            setYearPicture(map, base, topic, data, r)
          }
        },
        onClose: () => this.onChange({ [want]: false }),
        onPlaying: (on) => compare.setPlaying(on),
        onBrighten: (on) => {
          data.set.folder = on && topic.brighten ? topic.brighten.folder : topic.folder
          setYearPicture(map, base, topic, data, view.right)
          compare.redraw()
        },
        onFold: (folded) => this.phone?.setSize(folded ? 'peek' : 'half'), // a folded card leaves the panel nearly empty: bring it down
        places: [
          { label: 'Whole state', note: '', go: () => { if (this.selected) this.selectDistrict(null, false); const [w, s, e, n] = this.pack.regionBounds; map.fitBounds([[w, s], [e, n]], { padding: this.frame({ top: 40, bottom: 260, left: 360, right: 40 }), duration: 1600, pitch: 0, bearing: 0, maxZoom: 8 }) } },
          ...topic.places.map((p) => ({ label: p.label, note: p.note, go: fly(p.lng, p.lat, p.zoom) })),
        ],
      })
      this.yearView = view
      this.yearClose = () => this.onChange({ [want]: false })
      this.awayNote = document.createElement('p')
      this.awayNote.className = 'border-t border-slate-200 pt-3 text-[11px] leading-snug text-slate-500'
      view.bar.root.appendChild(this.awayNote)
      this.paintAwayNote()
      this.dockable('view', view.bar.root, map.getContainer())
    } catch (err) {
      console.warn('[year view]', err)
    } finally {
      this.yearLoading = false
    }
  }

  private teardownYear() {
    const y = this.yearView
    if (!y) return
    this.yearView = null
    this.yearClose = null
    this.awayNote = null
    y.bar.destroy()
    y.compare.destroy()
    removeYearScene(this.map, y.topic)
    this.restoreOverlays('year')
  }

  /** Show the loss map or the comparison of two satellite pictures (never both). */
  private setTimeMode(mode: 'loss' | 'compare', _t: number, rightPic = '') {
    const map = this.map
    if (!alive(map)) return
    setForestHidden(map, mode !== 'loss')
    showPic(map, mode === 'compare' ? rightPic : null)
    if (mode === 'compare') {
      this.suspendOverlays('forest', ['mining'])
      if (!this.wanted().mining) {
        this.minesAddedByPictures = true
        this.onChange({ mining: true })
      }
      if (!this.compare) this.compare = new SatCompare(map, { base: this.pack.base, scope: () => this.selectedGeometry(), left: rightPic, right: rightPic, mines: true, outlines: this.wanted().districts })
    } else {
      this.compare?.destroy()
      this.compare = null
      this.restoreOverlays('forest')
      if (this.minesAddedByPictures) {
        this.minesAddedByPictures = false
        this.onChange({ mining: false })
      }
    }
  }

  /** While two pictures are compared, every other layer is put aside (the left side is a plain second map, so a layer left on would show on the right
   *  side only). They come back, checked as before, when the last comparison ends. `keep` lists layers that stay (the mines, for satellite pictures); the district outlines always stay, as both sides draw them. */
  private suspendOverlays(owner: string, keep: CityContextLayerKey[]) {
    this.suspendOwners.add(owner)
    const v = this.wanted()
    const exempt = new Set<string>(['forestloss', 'districts', ...YEAR_VIEW_KEYS, ...keep]) // the outlines stay: they are drawn on both sides
    const add = (Object.keys(v) as CityContextLayerKey[]).filter((k) => v[k] && !exempt.has(k) && !this.suspended.includes(k))
    this.suspended.push(...add)
    if (add.length) this.onChange(Object.fromEntries(add.map((k) => [k, false])))
  }

  private restoreOverlays(owner: string) {
    this.suspendOwners.delete(owner)
    if (this.suspendOwners.size) return
    const keys = this.suspended
    this.suspended = []
    if (keys.length) this.onChange(Object.fromEntries(keys.map((k) => [k, true])))
  }

  /** A change the visitor made (a tick, "Off", "All off", a request to the assistant). It stands: closing a comparison must not undo it. */
  userChose(patch: Partial<CityContextVisibility>): void {
    this.suspended = this.suspended.filter((k) => !(k in patch))
    if ('mining' in patch) {
      this.minesAdded = false
      this.minesAddedByPictures = false
    }
  }

  private userChange(patch: Partial<CityContextVisibility>): void {
    this.userChose(patch)
    this.onChange(patch)
  }

  /** The comparison card says what it put away (kept up to date: the visitor may take some of it back, or leave it off). */
  private paintAwayNote(): void {
    const note = this.awayNote
    if (!note) return
    const names = this.suspended.map((k) => CONTEXT_LAYER_DEFS.find((d) => d.key === k)?.label ?? k)
    note.style.display = names.length ? '' : 'none'
    note.textContent = `Temporarily hidden during comparison: ${names.join(', ')}. They come back when you close it.`
  }

  /** The open district's outline, or null for the whole state. */
  private selectedGeometry() {
    return this.selected ? this.districts.find((d) => d.properties?.name === this.selected)?.geometry ?? null : null
  }

  /** Where to look: the whole state, then the two districts with most of the loss (fitted without opening them, so every layer stays on). */
  private forestPlaces(meta: { districts: Record<string, { loss_km2: number[] }> }): { label: string; note: string; go: () => void }[] {
    const top = Object.entries(meta.districts).map(([name, d]) => [name, d.loss_km2.reduce((a, b) => a + b, 0)] as const).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([n]) => n)
    const fit = (name: string | null) => () => {
      const map = this.map
      if (!alive(map)) return
      if (!name && this.selected) this.selectDistrict(null, false) // "Whole state" also leaves an open district
      const f = name ? this.districts.find((d) => d.properties?.name === name) : undefined
      const [w, s, e, n] = f ? bboxOf(f.geometry) : this.pack.regionBounds
      const wide = map.getContainer().clientWidth >= 768
      map.fitBounds([[w, s], [e, n]], {
        padding: this.frame(wide ? { top: 40, bottom: 190, left: 360, right: 360 } : { top: 60, bottom: 230, left: 20, right: 20 }),
        pitch: 0, bearing: 0, duration: 1800, maxZoom: f ? 10 : 8,
      })
    }
    const note = (n: string) => n === 'Pashchimi Singhbhum'
      ? 'The Saranda iron ore belt (Gua, Kiriburu, Noamundi). Press \u201CShow mines\u201D to put the mines on the map beside the loss.'
      : n === 'Godda' ? 'The Rajmahal hills in the north-east. Press \u201CShow mines\u201D to put mines on the map beside the loss.'
        : 'One of the districts with the most loss. Press \u201CShow mines\u201D to put mines on the map beside it.'
    return [{ label: 'Whole state', note: '', go: fit(null) }, ...top.map((n) => ({ label: n === 'Pashchimi Singhbhum' ? 'West Singhbhum' : n === 'Purbi Singhbhum' ? 'East Singhbhum' : n, note: note(n), go: fit(n) }))]
  }

  /** Circle slab (development preview): the next click on the map picks the centre of a round piece of ground. */
  get circlePicking() {
    return this.pickingCircle
  }

  /** "Draw an area": one button per shape, and a line saying what to do. */
  private drawButtons(base: string, hintClass: string, tap: 'Click' | 'Tap', onStart?: () => void): HTMLElement[] {
    const title = document.createElement('p')
    title.className = 'text-[11px] font-semibold text-slate-500'
    title.textContent = 'Draw an area'
    const row = document.createElement('div')
    row.className = 'grid grid-cols-3 gap-1.5'
    row.setAttribute('role', 'group')
    row.setAttribute('aria-label', 'Draw an area')
    const hint = document.createElement('p')
    hint.className = hintClass
    const how: Record<Shape, string> = {
      circle: 'Drag from the middle outwards: the circle opens in 3D with what is inside it.',
      box: 'Drag from corner to corner: the box opens in 3D with what is inside it.',
      free: `${tap} each corner, then the first one again (or double-${tap.toLowerCase()}) to close it: it opens in 3D with what is inside it.`,
    }
    const made = (['circle', 'box', 'free'] as const).map((shape) => {
      const b = document.createElement('button')
      b.type = 'button'
      b.textContent = { circle: 'Circle', box: 'Box', free: 'Polygon' }[shape]
      b.setAttribute('aria-label', { circle: 'Draw a circle', box: 'Draw a box', free: 'Draw a polygon point by point' }[shape])
      b.setAttribute('data-draw', shape)
      b.addEventListener('click', () => {
        if (this.pickingCircle && this.drawShape === shape) this.stopCirclePick()
        else {
          this.startCirclePick(shape)
          onStart?.()
        }
      })
      row.appendChild(b)
      return [shape, b] as const
    })
    const paint = (on: boolean) => {
      for (const [shape, b] of made) {
        const picked = on && shape === this.drawShape
        b.className = `${base} ${picked ? 'border-accent-500 ring-2 ring-accent-500/30' : 'border-slate-300'}`
        b.setAttribute('aria-pressed', String(picked))
      }
      hint.textContent = how[this.drawShape]
      hint.style.display = on ? '' : 'none'
    }
    paint(false)
    this.stopCircleState = onCircleSlabState(paint)
    // "Around a point" is its own tool: it is never started by, or mixed with, the drawing tools above
    const point = document.createElement('button')
    point.type = 'button'
    point.textContent = 'Around a point'
    point.setAttribute('data-point-tool', '')
    point.setAttribute('aria-label', 'Around a point: facts about the place you click')
    point.addEventListener('click', () => {
      if (this.pickingPoint) this.stopPointPick()
      else {
        this.startPointPick()
        onStart?.()
      }
    })
    const pointHint = document.createElement('p')
    pointHint.className = hintClass
    pointHint.textContent = `${tap} anywhere on the map for what is around that point.`
    const paintPoint = () => {
      point.className = `${base} w-full ${this.pickingPoint ? 'border-accent-500 ring-2 ring-accent-500/30' : 'border-slate-300'}`
      point.setAttribute('aria-pressed', String(this.pickingPoint))
      pointHint.style.display = this.pickingPoint ? '' : 'none'
    }
    paintPoint()
    this.pointPainters.push(paintPoint)
    return [title, row, hint, point, pointHint]
  }

  /** Which shape the drawing tool draws. */
  drawShape: Shape = 'circle'

  startCirclePick(shape: Shape = this.drawShape) {
    this.stopPointPick()
    this.drawShape = shape
    const map = this.map
    if (!alive(map)) return
    if (this.modelKeys) this.onModel?.(false) // the circle is drawn on the map
    this.pickingCircle = true
    map.getCanvas().style.cursor = 'crosshair'
    this.circleDetach?.()
    const hooks = this.circleHooks
    if (!hooks) this.circleDetach = null
    else if (shape === 'free') {
      // the polygon is clicked out corner by corner (the map still pans), not dragged
      const poly = attachPolygonDraw(map, hooks)
      this.polygon = poly
      this.circleDetach = () => { poly.detach(); this.polygon = null }
    } else this.circleDetach = attachCircleDrag(map, hooks, shape)
    this.onCirclePick?.(true)
  }

  /** The note on the map: take the last corner of the polygon away, or close it. */
  polygonUndo() { this.polygon?.undo() }
  polygonFinish() { this.polygon?.finish() }

  stopCirclePick() {
    this.pickingCircle = false
    this.circleDetach?.()
    this.circleDetach = null
    const map = this.map
    if (alive(map)) map.getCanvas().style.cursor = ''
    this.onCirclePick?.(false)
  }

  get pointPicking() {
    return this.pickingPoint
  }

  /** "Around a point": the next plain click on the map opens the card for that place. */
  startPointPick() {
    const map = this.map
    if (!alive(map) || !this.pointHooks) return
    if (this.pickingCircle) this.stopCirclePick()
    if (this.modelKeys) this.onModel?.(false) // the point is picked on the flat map
    this.pointDetach?.()
    this.pickingPoint = true
    map.getCanvas().style.cursor = 'crosshair'
    this.pointDetach = attachPointPick(map, this.pointHooks)
    for (const p of this.pointPainters) p()
  }

  stopPointPick() {
    if (!this.pickingPoint && !this.pointDetach) return
    this.pickingPoint = false
    this.pointDetach?.()
    this.pointDetach = null
    const map = this.map
    if (alive(map)) map.getCanvas().style.cursor = ''
    for (const p of this.pointPainters) p()
  }

  /** "What is near this site?": open the card for a clicked mine, plant or yard (the radius starts at 5 km). `scopeFor` says, at the time of each
   *  reading, whether only the open district may be used. */
  showNear(site: NearSite, scopeFor: () => ((p: LngLat) => boolean) | undefined) {
    this.near = { site, radiusKm: 5, scopeFor, seq: 0 }
    this.dockTab = 'site'
    if (this.left) { this.hideInfo(); this.col?.front('near') }
    void this.refreshNear()
  }

  closeNear() {
    const had = this.near != null
    this.near = null
    this.nearFitWatch?.disconnect()
    this.nearFitWatch = null
    this.nearPanel?.replaceChildren()
    clearNearCircle(this.map)
    if (had) this.syncDock()
  }

  /** Move the view so the whole circle sits in the middle of the space the map has, clear of the layers card and the dock (a phone: above the
   *  bottom sheet). Opening the card changes how wide the map is, so the framing is done again once the map has taken its new size: a
   *  framing made for the old size leaves the circle off to one side and cut off. */
  private fitNear() {
    const st = this.near
    const map = this.map
    if (!st || !alive(map)) return
    const { lng, lat } = st.site
    const dLat = st.radiusKm / 110.574
    const dLng = st.radiusKm / (Math.cos((lat * Math.PI) / 180) * 111.32)
    const frame = (duration: number) => {
      const wide = typeof window !== 'undefined' && window.innerWidth >= 768
      const h = map.getContainer().clientHeight
      map.fitBounds([[lng - dLng, lat - dLat], [lng + dLng, lat + dLat]], {
        padding: this.frame(wide ? { top: 40, bottom: 60, left: 350, right: 400 } : { top: 70, bottom: Math.round(h * 0.6), left: 20, right: 20 }),
        maxZoom: 14, duration,
      })
    }
    map.resize() // the layout may already have changed: frame for the size the map has now
    frame(700)
    this.nearFitWatch?.disconnect()
    if (typeof ResizeObserver === 'undefined') return
    const box = map.getContainer()
    let last = `${box.clientWidth}x${box.clientHeight}`
    const watch = new ResizeObserver(() => {
      const now = `${box.clientWidth}x${box.clientHeight}`
      if (now === last || !this.near || !alive(map)) return
      last = now
      map.resize()
      frame(250)
    })
    watch.observe(box)
    this.nearFitWatch = watch
    window.setTimeout(() => { if (this.nearFitWatch === watch) { watch.disconnect(); this.nearFitWatch = null } }, 2500)
  }

  private async refreshNear() {
    const st = this.near
    const box = this.nearPanel
    const map = this.map
    if (!st || !box || !alive(map)) return
    const seq = ++st.seq
    const center = { lng: st.site.lng, lat: st.site.lat }
    drawNearCircle(map, st.site, st.radiusKm)
    this.syncDock()
    this.fitNear()
    const draw = (result: NearResult | null, ground: Ground | null = null) =>
      renderNearCard(box, {
        site: st.site, radiusKm: st.radiusKm, result, ground, scopeName: this.selected,
        onWater: () => this.waterSlabHook?.(st.site.lng, st.site.lat, Math.max(5, st.radiusKm)),
        onRadius: (km) => { st.radiusKm = km; void this.refreshNear() }, onClose: () => this.closeNear(),
      })
    draw(null)
    const [data, ground] = await Promise.all([loadNearData(this.pack.base), groundAt(this.pack.base, center.lng, center.lat)])
    if (this.near !== st || seq !== st.seq) return
    draw(analyse(data, { center, radiusKm: st.radiusKm, self: { key: st.site.layerKey, name: st.site.name }, inScope: st.scopeFor() }), ground)
  }

  /** The siting card is offered for Dhanbad only: that is where the register of monitors (and so "far from a monitor") is known. */
  private syncSitingButton() {
    if (this.sitingBtn) this.sitingBtn.style.display = PLAN_MONITORS_ON && this.selected === 'Dhanbad' ? '' : 'none'
    if (this.slabLink) {
      this.slabLink.style.display = this.selected ? '' : 'none'
      if (this.selected) this.slabLink.href = `/air-scene?area=${districtSlug(this.selected)}`
    }
  }

  private inOpenDistrict(): (p: { lng: number; lat: number }) => boolean {
    const open = this.selected
    const fc = { type: 'FeatureCollection' as const, features: this.districts }
    return (p) => !open || districtAt(fc, p.lng, p.lat) === open
  }

  private openSiting() {
    const geom = this.selectedGeometry()
    if (!this.selected || !geom || !alive(this.map)) return
    if (!this.sitingBox) {
      const box = document.createElement('div')
      box.className = 'rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-700'
      box.setAttribute('data-siting-card', '1')
      this.sitingBox = box
    }
    const st = { n: NODE_COUNTS[2] as number, season: 'year' as Season, data: null as SitingData | null, zones: [] as Zone[], openRank: null as number | null, seq: 0, fitted: '' }
    this.siting = st
    const body = this.sitingBtn?.parentElement
    if (body) this.dockable('siting', this.sitingBox, body)
    this.renderSiting()
    const scope = this.selected
    const seq = ++st.seq
    void loadSitingData(this.pack.base, geom, this.inOpenDistrict()).then((data) => {
      if (this.siting !== st || seq !== st.seq || this.selected !== scope) return
      st.data = data
      st.zones = computePlan(data, st.n, st.season)
      this.renderSiting()
    })
  }

  private renderSiting() {
    const st = this.siting
    const box = this.sitingBox
    const map = this.map
    if (!st || !box || !alive(map) || !this.selected) return
    if (this.sitingBtn) this.sitingBtn.setAttribute('aria-pressed', 'true')
    const replan = () => {
      if (st.data) st.zones = computePlan(st.data, st.n, st.season)
      st.openRank = null
      this.renderSiting()
    }
    renderSitingCard(box, {
      scopeName: this.selected, data: st.data, zones: st.zones, n: st.n, season: st.season, openRank: st.openRank,
      onSeason: (sn) => { st.season = sn; replan() },
      onCount: (n) => { st.n = n; replan() },
      onZone: (z) => {
        if ((z?.rank ?? null) === st.openRank) return
        st.openRank = z?.rank ?? null
        this.renderSiting()
        if (z && alive(this.map)) this.map.flyTo({ center: [z.cell.lng, z.cell.lat], zoom: Math.max(this.map.getZoom(), 12.5), duration: 700 })
      },
      onClose: () => this.closeSiting(),
    })
    if (st.data) {
      drawSiting(map, st.zones, st.data.grid, st.openRank)
      // Move the view to the zones when the list changes (not on every redraw), clear of the layers card and the column.
      const key = `${st.season}-${st.n}`
      if (st.zones.length && st.fitted !== key) {
        st.fitted = key
        const wide = typeof window !== 'undefined' && window.innerWidth >= 768
        const h = map.getContainer().clientHeight
        const r = 1.5 // half the grid width, km
        const dLat = r / 110.574
        const w = st.zones.map((z) => z.cell.lng)
        const l = st.zones.map((z) => z.cell.lat)
        const dLng = r / (111.32 * Math.cos((l[0] * Math.PI) / 180))
        map.fitBounds([[Math.min(...w) - dLng, Math.min(...l) - dLat], [Math.max(...w) + dLng, Math.max(...l) + dLat]], {
          padding: this.frame(wide ? { top: 50, bottom: 60, left: 350, right: 60 } : { top: 70, bottom: Math.round(h * 0.55), left: 30, right: 30 }),
          maxZoom: 12, duration: 700,
        })
      }
    }
  }

  closeSiting() {
    const had = this.siting != null
    this.siting = null
    this.sitingBtn?.setAttribute('aria-pressed', 'false')
    if (this.sitingBox) {
      this.col?.drop('siting', this.sitingBox)
      this.docked.delete('siting')
      this.sitingBox.remove()
    }
    clearSiting(this.map)
    void had
  }

  setWaterStatus(text: string) {
    if (!this.waterPanel) return
    this.waterPanel.style.display = ''
    this.waterPanel.classList.add('relative')
    const t = document.createElement('p')
    t.className = 'pr-5'
    t.textContent = text
    this.waterPanel.replaceChildren(t, this.waterClose())
  }

  showWaterError(text: string) {
    this.setWaterStatus(text)
  }

  clearWater() {
    publishRegionWater(null)
    this.waterClear?.()
    if (this.waterPanel) this.waterPanel.style.display = 'none'
    this.renderSources(this.wanted())
  }

  /** The answer for the clicked point, in plain words with its caveats. */
  showWater(r: WaterResult, scope?: (p: LngLat) => boolean) {
    const panel = this.waterPanel
    if (!panel) return
    // the answer is a card in the side column: bring it forward, even when the chat tab is open (it started the trace)
    this.col?.showDetails()
    // it can sit below earlier answers: scroll the column (only the column) to it once it is filled
    requestAnimationFrame(() => {
      const box = panel.closest<HTMLElement>('[data-side-details]')
      if (box) box.scrollTop += panel.getBoundingClientRect().top - box.getBoundingClientRect().top - 10
    })
    panel.replaceChildren()
    panel.classList.add('relative')
    panel.appendChild(this.waterClose())
    const fmt = (n: number) => (n >= 100 ? Math.round(n).toLocaleString('en-IN') : n >= 10 ? n.toFixed(0) : n.toFixed(1))
    const head = document.createElement('p')
    head.className = 'mb-1 pr-12 text-[10px] font-semibold uppercase tracking-widest text-slate-500 max-sm:flex max-sm:min-h-10 max-sm:items-center'
    head.textContent = 'Surface flow from this point'
    panel.appendChild(head)
    const gist = document.createElement('p')
    gist.className = 'mb-1.5 text-xs leading-snug text-slate-700'
    panel.appendChild(gist)
    const row = (k: string, v: string) => {
      const d = document.createElement('div')
      d.className = 'flex items-baseline justify-between gap-3 py-0.5'
      const a = document.createElement('span')
      a.className = 'shrink-0 text-slate-500'
      a.textContent = k
      const b = document.createElement('span')
      b.className = 'text-right font-medium text-slate-900'
      b.textContent = v
      d.append(a, b)
      panel.appendChild(d)
    }
    row('Land draining to this point', `${r.areaIsLowerBound ? 'at least ' : ''}${fmt(r.areaKm2)} km² of land`)
    const ending: Record<WaterResult['end'], string> = {
      // a point at the very edge: say so rather than print a bare zero
      'leaves-state': r.pathKm < 0.1 ? 'out of Jharkhand at once: this point is at the state\u2019s edge' : `${fmt(r.pathKm)} km, then it leaves Jharkhand`,
      sink: `${fmt(r.pathKm)} km, to a low point with no outlet in the data`,
      edge: `${fmt(r.pathKm)} km, to the edge of the mapped area`,
      limit: `${fmt(r.pathKm)} km (path cut short)`,
    }
    row('Surface water then flows', ending[r.end])
    row('River here', r.nearRiver ?? 'no major river (a stream or hillside)')
    if (r.rivers.length) row('Rivers on its way', r.rivers.join(' → '))
    else row('Rivers on its way', 'none of the major rivers')
    if (r.basin) row('River basin', r.basin)
    if (r.district) row('District', r.district)
    if (r.flatKm != null && r.flatDropM != null && r.flatSpanKm != null) {
      row('Very flat ground on the path', r.flatKm < 0.5 ? 'none' : `${fmt(r.flatKm)} km of ${fmt(r.pathKm)} km (amber dashes)`)
      if (r.flatKm >= 0.5) {
        const f = document.createElement('p')
        f.className = 'mt-0.5 text-[10px] leading-snug text-slate-500'
        f.textContent = `Where the land falls less than ${r.flatDropM} m in about ${fmt(r.flatSpanKm)} km, the direction is a guess: that is within the elevation model\u2019s own error. The path there follows the mapped river, and the catchment can be off near it.`
        panel.appendChild(f)
      }
    }
    if (r.snapped) {
      const n = document.createElement('p')
      n.className = 'mt-1 text-[10px] text-slate-400'
      n.textContent = `Your ${this.phone ? 'tap' : 'click'} was moved to the stream beside it.`
      panel.appendChild(n)
    }
    // What the water passes downstream and what drains in from upstream: the use of the trace, read from the platform's own layers when they have loaded
    const use = document.createElement('div')
    use.className = 'mt-1.5 border-t border-slate-200/80 pt-1.5'
    panel.appendChild(use)
    void loadNearData(this.pack.base).then((data) => {
      if (!use.isConnected) return
      const down = analyseDownstream(r.path, data, scope)
      gist.textContent = downstreamSummary(ending[r.end], down)
      renderDownstream(use, down)
      const up = document.createElement('div')
      up.className = 'mt-2 border-t border-slate-200/80 pt-1.5'
      use.appendChild(up)
      renderUpstream(up, analyseUpstream(r.inCatchment, data, { areaKm2: r.areaKm2, lowerBound: r.areaIsLowerBound }, scope))
    })
    // The ground at the point (height, steepness, which way it falls), read when it has loaded
    const land = document.createElement('div')
    land.className = 'mt-1.5 border-t border-slate-200/80 pt-1.5'
    panel.appendChild(land)
    void groundAt(this.pack.base, r.lng, r.lat).then((g) => {
      if (!g || !land.isConnected) return
      const w = groundWords(g)
      const h = document.createElement('p')
      h.className = 'mb-0.5 text-[10px] font-semibold uppercase tracking-widest text-slate-500'
      h.textContent = 'The ground at this point'
      land.appendChild(h)
      const landRow = (k: string, val: string) => {
        const d = document.createElement('div')
        d.className = 'flex items-baseline justify-between gap-3 py-0.5'
        const a = document.createElement('span')
        a.className = 'shrink-0 text-slate-500'
        a.textContent = k
        const b = document.createElement('span')
        b.className = 'text-right font-medium text-slate-900'
        b.textContent = val
        d.append(a, b)
        land.appendChild(d)
      }
      if (g.heightM != null) landRow('Height above sea level', w.height)
      if (g.slope != null) landRow('Steepness', `${w.steep} (${SLOPE_RANGES[g.slope]})`)
      if (g.aspect != null) landRow('Falls towards', ASPECT_NAMES[g.aspect])
      else if (g.slope != null) landRow('Falls towards', 'no clear direction: nearly level')
      const n = document.createElement('p')
      n.className = 'mt-0.5 text-[10px] leading-snug text-slate-400'
      n.textContent = 'From the FABDEM elevation model, about 90 m: an estimate. Steepness classes: FAO (2006).'
      land.appendChild(n)
    })
    // Ground water is not part of the flow estimate: show what the CGWB data says here, apart from it, when it has loaded.
    const gw = document.createElement('div')
    gw.className = 'mt-1.5 border-t border-slate-200/80 pt-1.5'
    panel.appendChild(gw)
    void groundwaterAt(this.pack.base, r.lng, r.lat).then((g) => {
      if (!g || !gw.isConnected) return
      const h = document.createElement('p')
      h.className = 'mb-0.5 text-[10px] font-semibold uppercase tracking-widest text-slate-500'
      h.textContent = 'Ground water here (not in the flow above)'
      gw.appendChild(h)
      const gwRow = (k: string, val: string) => {
        const d = document.createElement('div')
        d.className = 'flex items-baseline justify-between gap-3 py-0.5'
        const a = document.createElement('span')
        a.className = 'shrink-0 text-slate-500'
        a.textContent = k
        const b = document.createElement('span')
        b.className = 'text-right font-medium text-slate-900'
        b.textContent = val
        d.append(a, b)
        gw.appendChild(d)
      }
      if (g.gwClass) gwRow('Block status (CGWB 2025)', g.gwClass + (g.stagePct != null ? `, ${g.stagePct.toFixed(0)}% of the yearly recharge drawn` : ''))
      if (g.aquifer) gwRow('Main aquifer rock', g.aquifer)
    })
    const note = document.createElement('p')
    note.className = 'mt-1.5 border-t border-slate-200/80 pt-1.5 text-[10px] leading-snug text-slate-500'
    note.textContent = 'Surface flow only: where rain running over the ground gathers and goes, from terrain (90 m). It does not show ground water (the springs and seepage that feed streams between the rains) and it cannot tell where a river\u2019s water really begins. Checked against the published catchment areas of four large dams (within 5%). It does not know dams, canals, drains or pumping, and can go wrong at reservoirs and on flat plains' +
      (r.areaIsLowerBound ? '; the catchment also continues beyond the mapped area' : '') + '. Elevation: FABDEM (University of Bristol, CC BY-NC-SA 4.0). River names and basins: India-WRIS.'
    // the method is kept one tap away: the answer is read first
    const how = document.createElement('details')
    how.className = 'mt-1.5 border-t border-slate-200/80 pt-1'
    const howSummary = document.createElement('summary')
    howSummary.className = 'focus-ring flex min-h-11 cursor-pointer items-center text-xs font-semibold text-accent-700'
    howSummary.textContent = 'How this is worked out, and what it leaves out'
    how.append(howSummary, note)
    panel.appendChild(how)
    panel.style.display = ''
    if (this.phone && this.phone.current === 'peek') this.phone.setSize('half') // the answer is read in the panel
    this.renderSources(this.wanted())
  }

  /** Apply the viewer's order and opacity to the map (called whenever layers are added or switched). */
  applyStack(visible?: CityContextVisibility) {
    const map = this.map
    if (alive(map)) applyLayerStack(map, this.stack, visible ?? this.wanted())
  }

  /** Restyle layers from the assistant: opacity and/or place in the order. Returns a plain sentence for each change made. */
  styleLayers(items: { layer: string; opacity?: number | null; move?: 'top' | 'bottom' | 'up' | 'down' | 'above' | 'below' | null; relative_to?: string | null }[], reset = false): string[] {
    const label = (k: string) => CONTEXT_LAYER_DEFS.find((d) => d.key === k)?.label ?? k
    if (reset) {
      this.changeStack(defaultStack())
      return ['Order and opacity back to the default']
    }
    const isBase = (k: string) => (BASE_IMAGES as readonly string[]).includes(k)
    const done: string[] = []
    let next = this.stack
    const on = (k: CityContextLayerKey) => this.wanted()[k]
    for (const it of items) {
      const key = it.layer as CityContextLayerKey
      if (typeof it.opacity === 'number') {
        const pct = Math.max(10, Math.min(100, Math.round(it.opacity)))
        next = withOpacity(next, key, pct / 100)
        done.push(`${label(key)} at ${pct}% opacity`)
      }
      if (it.move) {
        if (isBase(key)) {
          done.push(`${label(key)} is a base picture and always stays at the bottom`)
          continue
        }
        const ref = it.relative_to as CityContextLayerKey | null | undefined
        let order = next.order
        if (it.move === 'top' || it.move === 'bottom') order = placeEnd(order, key, it.move)
        else if (it.move === 'up' || it.move === 'down') order = moveInStack(order, key, it.move, (k) => on(k) || k === key)
        else if (ref && !isBase(ref)) order = placeRelative(order, key, ref, it.move)
        else {
          done.push(`${label(key)} could not be placed against ${ref ? label(ref) : 'that layer'}`)
          continue
        }
        next = { order, opacity: next.opacity }
        done.push(it.move === 'top' ? `${label(key)} moved to the top`
          : it.move === 'bottom' ? `${label(key)} moved to the bottom`
          : it.move === 'up' ? `${label(key)} moved up`
          : it.move === 'down' ? `${label(key)} moved down`
          : `${label(key)} placed ${it.move} ${label(ref ?? '')}`)
      }
    }
    this.changeStack(next)
    return done
  }

  private changeStack(next: LayerStack) {
    this.stack = next
    saveStack(next)
    this.applyStack()
    this.renderStack()
  }

  /** The Order and opacity panel: a separate panel beside the layers card, opened from the button in the card's header. */
  private buildStackPanel(map: maplibregl.Map): void {
    const panel = document.createElement('div')
    panel.setAttribute('data-stack', '1')
    panel.setAttribute('role', 'dialog')
    panel.setAttribute('aria-label', 'Layer order and opacity')
    // Beside the layers card on a wide screen; a sheet under the card on a narrow one.
    panel.className = 'absolute z-20 flex max-h-[calc(100%-1.5rem)] flex-col overflow-hidden rounded-lg text-xs text-slate-700 max-lg:inset-x-2 max-lg:top-[4.6rem] lg:left-[342px] lg:top-[10px] lg:w-[280px]'
    panel.style.display = 'none'
    const head = document.createElement('div')
    head.className = 'flex items-center gap-2 border-b border-slate-200 px-3 py-2'
    const title = document.createElement('div')
    title.className = 'min-w-0 flex-1'
    const t1 = document.createElement('p')
    t1.className = 'text-sm font-bold leading-none text-slate-900'
    t1.textContent = 'Order and opacity'
    const t2 = document.createElement('p')
    t2.className = 'mt-0.5 text-[10px] text-slate-500'
    t2.textContent = 'Drag a layer up or down. Top of the list = top of the map.'
    title.append(t1, t2)
    const close = document.createElement('button')
    close.type = 'button'
    close.className = 'focus-ring flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100'
    close.setAttribute('aria-label', 'Close order and opacity')
    close.textContent = '×'
    close.style.fontSize = '18px'
    close.addEventListener('click', () => this.toggleStackPanel(false))
    head.append(title, close)
    const body = document.createElement('div')
    body.className = 'min-h-0 flex-1 space-y-1.5 overflow-y-auto px-2.5 py-2'
    const list = document.createElement('div')
    list.className = 'space-y-1'
    const base = document.createElement('div')
    base.className = 'space-y-1'
    this.stackList = list
    this.stackBase = base
    this.wireDrag(list)
    const foot = document.createElement('div')
    foot.className = 'flex items-center justify-between gap-2 border-t border-slate-200 px-3 py-1.5'
    const note = document.createElement('span')
    note.className = 'text-[10px] leading-tight text-slate-400'
    note.textContent = 'Names always stay on top.'
    const reset = document.createElement('button')
    reset.type = 'button'
    reset.className = 'focus-ring shrink-0 rounded px-1.5 py-1.5 text-[11px] font-medium text-accent-600 hover:underline'
    reset.textContent = 'Reset'
    reset.title = 'Reset order and opacity'
    reset.addEventListener('click', () => this.changeStack(defaultStack()))
    foot.append(note, reset)
    body.append(list, base)
    panel.append(head, body, foot)
    map.getContainer().appendChild(panel)
    glassify(panel, { tint: 0.92 })
    this.dockable('order', panel, map.getContainer())
    this.stackPanel = panel
    this.renderStack()
  }

  toggleStackPanel(open?: boolean) {
    const panel = this.stackPanel
    if (!panel) return
    const on = open ?? panel.style.display === 'none'
    panel.style.display = on ? '' : 'none'
    if (this.stackBtn) {
      this.stackBtn.setAttribute('aria-pressed', String(on))
      this.stackBtn.className = `focus-ring relative flex h-7 w-7 shrink-0 items-center justify-center rounded-md border transition ${on ? 'border-accent-500 bg-accent-500 text-white hover:bg-accent-600' : 'border-slate-300 text-slate-600 hover:bg-slate-50'}`
    }
    if (on) this.renderStack()
  }

  /** Drag to reorder: grab the grip of a row and move it; the others make room; letting go commits. Pointer events, so it works
   *  with a mouse, a finger and a pen. The arrows stay for the keyboard. */
  private wireDrag(list: HTMLDivElement) {
    let drag: { row: HTMLElement; key: CityContextLayerKey } | null = null
    const rows = () => [...list.children].filter((c): c is HTMLElement => c instanceof HTMLElement && !!c.dataset.stackKey)
    list.addEventListener('pointerdown', (e) => {
      const grip = (e.target as HTMLElement).closest<HTMLElement>('[data-grip]')
      const row = grip?.closest<HTMLElement>('[data-stack-key]')
      if (!grip || !row || e.button > 0) return
      drag = { row, key: row.dataset.stackKey as CityContextLayerKey }
      list.setPointerCapture(e.pointerId)
      row.classList.add('ring-2', 'ring-accent-500/40', 'shadow-md')
      row.style.opacity = '0.95'
      e.preventDefault()
    })
    list.addEventListener('pointermove', (e) => {
      if (!drag) return
      // near the top or bottom edge of the panel's scrolling area, scroll it, so a long list can be dragged across
      const area = list.parentElement
      if (area) {
        const b = area.getBoundingClientRect()
        if (e.clientY < b.top + 28) area.scrollTop -= 14
        else if (e.clientY > b.bottom - 28) area.scrollTop += 14
      }
      const others = rows().filter((r) => r !== drag!.row)
      const at = others.filter((r) => {
        const b = r.getBoundingClientRect()
        return b.top + b.height / 2 < e.clientY
      }).length
      const now = rows().indexOf(drag.row)
      if (at !== now) list.insertBefore(drag.row, others[at] ?? null)
    })
    const end = (e: PointerEvent, commit: boolean) => {
      if (!drag) return
      const { row, key } = drag
      drag = null
      row.classList.remove('ring-2', 'ring-accent-500/40', 'shadow-md')
      row.style.opacity = ''
      try { list.releasePointerCapture(e.pointerId) } catch { /* already released */ }
      if (commit) {
        const to = rows().indexOf(row)
        this.changeStack({ order: dragInStack(this.stack.order, key, to, (k) => this.wanted()[k]), opacity: this.stack.opacity })
      } else this.renderStack()
    }
    list.addEventListener('pointerup', (e) => end(e, true))
    list.addEventListener('pointercancel', (e) => end(e, false))
  }

  private renderStack() {
    const list = this.stackList
    const baseList = this.stackBase
    if (!list || !baseList) return
    const v = this.wanted()
    const defs = new Map(CONTEXT_LAYER_DEFS.map((d) => [d.key as CityContextLayerKey, d]))
    const row = (key: CityContextLayerKey, movable: boolean) => {
      const label = defs.get(key)?.label ?? key
      const r = document.createElement('div')
      r.className = 'rounded-md border border-slate-100 bg-white px-1.5 py-1'
      r.dataset.stackKey = key
      const top = document.createElement('div')
      top.className = 'flex items-center gap-1.5'
      if (movable) {
        // the grip: press and drag
        const grip = document.createElement('span')
        grip.dataset.grip = '1'
        grip.className = 'flex h-6 w-4 shrink-0 cursor-grab touch-none items-center justify-center text-slate-400 hover:text-slate-600 active:cursor-grabbing'
        grip.title = 'Drag to move'
        grip.setAttribute('aria-hidden', 'true')
        grip.innerHTML = '<svg viewBox="0 0 8 14" class="h-3.5 w-2" fill="currentColor"><circle cx="2" cy="2" r="1.2"/><circle cx="6" cy="2" r="1.2"/><circle cx="2" cy="7" r="1.2"/><circle cx="6" cy="7" r="1.2"/><circle cx="2" cy="12" r="1.2"/><circle cx="6" cy="12" r="1.2"/></svg>'
        top.appendChild(grip)
      }
      const sw = document.createElement('span')
      sw.className = 'h-2.5 w-2.5 shrink-0 rounded-sm border border-slate-300'
      sw.style.background = CONTEXT_SWATCH[key]
      const name = document.createElement('span')
      name.className = 'min-w-0 flex-1 truncate text-[12px] text-slate-900'
      name.textContent = label
      name.title = label
      top.append(sw, name)
      if (movable) {
        const arrow = (dir: 'up' | 'down') => {
          const b = document.createElement('button')
          b.type = 'button'
          b.className = 'focus-ring flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50'
          b.setAttribute('aria-label', `Move ${label} ${dir === 'up' ? 'up, towards the top' : 'down, towards the bottom'}`)
          b.title = dir === 'up' ? 'Move up (draw on top of more)' : 'Move down (draw under more)'
          b.dataset.dir = dir
          b.appendChild(chevronIcon(`h-3 w-3 ${dir === 'up' ? 'rotate-180' : ''}`))
          b.addEventListener('click', () => this.changeStack({ order: moveInStack(this.stack.order, key, dir, (k) => this.wanted()[k]), opacity: this.stack.opacity }))
          return b
        }
        top.append(arrow('up'), arrow('down'))
      } else {
        const tag = document.createElement('span')
        tag.className = 'shrink-0 text-[9px] uppercase tracking-wider text-slate-400'
        tag.textContent = 'base'
        tag.title = 'Base picture: always at the bottom'
        top.appendChild(tag)
      }
      const line = document.createElement('div')
      line.className = 'mt-0.5 flex items-center gap-2'
      const slider = document.createElement('input')
      slider.type = 'range'
      slider.min = '10'
      slider.max = '100'
      slider.step = '5'
      slider.value = String(Math.round((this.stack.opacity[key] ?? 1) * 100))
      slider.className = 'h-4 min-w-0 flex-1 accent-accent-500'
      slider.setAttribute('aria-label', `Opacity of ${label}`)
      const pct = document.createElement('span')
      pct.className = 'w-9 shrink-0 text-right text-[10px] tabular-nums text-slate-600'
      pct.textContent = `${slider.value}%`
      // while dragging the slider, update the map and the number without rebuilding the list (which would drop the slider)
      slider.addEventListener('input', () => {
        pct.textContent = `${slider.value}%`
        this.stack = withOpacity(this.stack, key, Number(slider.value) / 100)
        this.applyStack()
      })
      slider.addEventListener('change', () => saveStack(this.stack))
      line.append(slider, pct)
      r.append(top, line)
      return r
    }
    const movable: HTMLElement[] = []
    // top of the map first
    for (const k of [...this.stack.order].reverse()) if (v[k]) movable.push(row(k, true))
    const base: HTMLElement[] = []
    for (const k of BASE_IMAGES) if (v[k]) base.push(row(k, false))
    list.replaceChildren(...movable)
    baseList.replaceChildren(...base)
    if (!movable.length && !base.length) {
      const none = document.createElement('p')
      none.className = 'py-2 text-center text-[11px] text-slate-400'
      none.textContent = 'Switch layers on to arrange them.'
      list.appendChild(none)
    }
    if (this.stackBtn) {
      const n = movable.length + base.length
      this.stackBtn.title = `Order and opacity of the layers (${n} on)`
    }
  }

  /** The elevation colours stretch across the open district's own height range, or the whole state's. */
  private syncElevation() {
    const r = this.elevRanges
    if (!r) return
    const entry = (this.selected ? r.districts[this.selected] : null) ?? r.state
    this.elevRange = elevationRangeOf(entry)
    setElevationRange(this.elevRange[0], this.elevRange[1])
    if (alive(this.map)) updateElevationColors(this.map)
    this.renderLegend(this.wanted())
  }

  /** The colour scale for the legend: the bar and the heights it spans for the view you are in. */
  private elevationLegend(): HTMLElement {
    const [lo, hi] = this.elevRange
    const box = document.createElement('div')
    box.className = 'space-y-0.5'
    const t = document.createElement('p')
    t.className = 'text-[9px] font-medium text-slate-700 max-sm:text-xs'
    t.textContent = `Height above sea level: ${this.selected ?? `whole ${MAP_STATE.name}`}`
    const bar = document.createElement('div')
    bar.className = 'h-2 w-full rounded-[2px]'
    bar.style.background = `linear-gradient(90deg, ${ELEVATION_COLORS.join(', ')})`
    const nums = document.createElement('div')
    nums.className = 'flex justify-between text-[9px] tabular-nums text-slate-600 max-sm:text-[11px]'
    for (const v of [lo, Math.round((lo + hi) / 2 / 10) * 10, hi]) {
      const x = document.createElement('span')
      x.textContent = `${v} m`
      nums.appendChild(x)
    }
    const note = document.createElement('p')
    note.className = 'text-[8px] leading-tight text-slate-500 max-sm:text-[11px]'
    note.textContent = 'Height of the ground; the colours stretch across this area.'
    box.append(t, bar, nums, note)
    return box
  }

  /** Columns show only in 3D, and only for layers that are on. */
  syncColumns() {
    const map = this.map
    if (!alive(map)) return
    const w = this.wanted()
    for (const d of COLUMN_DEFS) {
      for (const id of columnLayerIds(d.kind)) {
        if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', this.on3D && w[d.key] ? 'visible' : 'none')
      }
    }
  }

  /** Show the bottom toolbar only while it has something to show. */
  private syncToolbar() {
    const t = this.toolbar
    if (!t) return
    const any = [this.panel3D].some((n) => n && n.style.display !== 'none')
    t.style.display = any ? '' : 'none'
  }

  onRemove() {
    window.removeEventListener('vg:export', this.onExportAsked)
    window.removeEventListener('vg:district-water', this.onDistrictWater)
    window.removeEventListener('vg:open-area', this.onOpenArea)
    window.removeEventListener('vg:sheet-half', this.onSheetHalf)
    window.removeEventListener('vg:sheet-full', this.onSheetFull)
    window.removeEventListener('vg:slab-tool', this.onSlabTool)
    window.clearTimeout(this.toolTimer)
    this.closeExport?.()
    closeReport()
    setSelectedDistrict(null)
    window.removeEventListener('resize', this.onWinResize)
    this.panelsBtn?.remove()
    this.panelsBtn = null
    this.stopCircleState?.()
    this.stopPointPick()
    this.pointPainters = []
    this.back?.destroy()
    this.back = null
    if (this.phone) {
      this.col?.destroy()
      this.col = null
      this.phone.destroy()
      this.phone = null
      this.phoneBar = {}
      this.pages = {}
      document.documentElement.removeAttribute('data-vg-model')
    }
    if (this.left) delete document.documentElement.dataset.vgLayout
    this.closeSources?.()
    for (const n of this.moved) n.remove()
    this.moved = []
    this.tabs = {}
    this.shut = { left: false, right: false }
    if (this.left) this.left.style.width = '0px'
    this.left = null
    this.hideInfo()
    this.col?.destroy()
    this.col = null
    this.dock?.remove()
    this.toolbar?.remove()
    this.sourceBar?.remove()
    this.legendWrap?.remove() // left on the map, it sat under the next control's legend as a second box
    this.legendWrap = null
    this.waterWrap?.remove()
    this.stackPanel?.remove()
    this.barObserver?.disconnect()
    this.map?.getContainer().style.removeProperty('--src-bar-h')
    if (this.onCredits) this.map?.off('sourcedata', this.onCredits)
    for (const c of ['.maplibregl-ctrl-bottom-right', '.maplibregl-ctrl-bottom-left']) {
      const n = this.map?.getContainer().querySelector<HTMLElement>(c)
      if (n) n.style.bottom = ''
    }
    this.closeNear()
    this.closeSiting()
    this.timeBar?.destroy()
    this.timeBar = null
    this.compare?.destroy()
    this.compare = null
    this.teardownYear()
    this.map?.off('styledata', this.reapply)
    this.map?.off('style.load', this.onStyleLoad)
    if (this.on3D) this.leave3D()
    this.el?.remove()
    this.el = null
    this.map = null
  }

  /** The legend: one line per symbol of each layer that is on, grouped by layer. */
  /** One line of a colour key: the mark and what it means. */
  private keyRow(s: LegendSymbol): HTMLElement {
    const row = document.createElement('div')
    row.className = 'flex items-center gap-1.5 text-[9px] font-medium text-slate-700 max-sm:text-xs'
    const sw = document.createElement('span')
    sw.className = 'flex h-2.5 w-4 shrink-0 items-center justify-center'
    const mark = document.createElement('span')
    if (s.shape === 'area') {
      mark.className = 'block h-2.5 w-3 rounded-[2px] opacity-85'
      mark.style.background = s.color
    } else if (s.shape === 'line') {
      mark.className = 'block h-[2px] w-4 rounded-full'
      mark.style.background = s.color
    } else if (s.shape === 'dash') {
      mark.className = 'block h-0 w-4 border-t-2 border-dashed'
      mark.style.borderColor = s.color
    } else if (s.shape === 'ring') {
      mark.className = 'block h-2 w-2 rounded-full border-[1.5px] bg-white'
      mark.style.borderColor = s.color
    } else if (s.shape === 'column') {
      mark.className = 'block h-2.5 w-1.5 rounded-[1px]'
      mark.style.background = s.color
    } else if (s.shape === 'ramp') {
      mark.className = 'block h-2 w-4 rounded-[2px]'
      mark.style.background = s.color
    } else {
      mark.className = 'block h-2 w-2 rounded-full'
      mark.style.background = s.color
    }
    sw.appendChild(mark)
    const tx = document.createElement('span')
    tx.textContent = s.label
    row.append(sw, tx)
    return row
  }

  /** The layers explained in the legend, newest first (a layer switched on now goes to the top, where it is seen). */
  private legendKeys: CityContextLayerKey[] = []

  private renderLegend(v: CityContextVisibility) {
    const box = this.legendList
    if (!box) return
    box.replaceChildren()
    const on = CONTEXT_LAYER_DEFS.map((d) => d.key as CityContextLayerKey).filter((k) => v[k] && k !== 'landcover') // land cover has its own box
    const added = on.filter((k) => !this.legendKeys.includes(k))
    this.legendKeys = [...added, ...this.legendKeys.filter((k) => on.includes(k))]
    for (const key of this.legendKeys) {
      const def = CONTEXT_LAYER_DEFS.find((d) => d.key === key)
      if (!def) continue
      if (key === 'elevation') {
        box.appendChild(this.elevationLegend())
        continue
      }
      // the layer's name over its key, so each key can be told from the next (and a layer can be found in a long legend)
      const head = document.createElement('p')
      head.className = 'pt-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500 max-sm:text-[11px]'
      head.textContent = def.label.replace(/\s*\(.*\)\s*$/, '')
      box.appendChild(head)
      const symbols = CONTEXT_LEGEND[key].filter((x) => !x.only3D || this.on3D)
      if (!symbols.length) {
        const none = document.createElement('p')
        none.className = 'text-[9px] text-slate-600 max-sm:text-xs'
        none.textContent = 'A picture: there is no colour key.'
        box.appendChild(none)
        continue
      }
      for (const s of symbols) box.appendChild(this.keyRow(s))
    }
    // the button says how many layers are explained; a new layer is shown from the top of the list
    if (this.legendLabel) this.legendLabel.textContent = this.legendKeys.length ? `Legend (${this.legendKeys.length})` : 'Legend'
    if (added.length && this.legendKeys.length > added.length) box.parentElement?.scrollTo({ top: 0 })
    // nothing to explain: hide the box
    if (this.legendWrap) this.legendWrap.style.display = this.legendKeys.length || v.landcover ? '' : 'none'
  }

  /** The credits the map's own tile sources ask for (basemap, satellite, night lights, terrain), read from the sources of
   *  the layers that are drawn, as MapLibre's attribution control does. Falls back to the known basemap credit until the
   *  tile sources have loaded. */
  private mapCredits(): string[] {
    const map = this.map
    const out = new Set<string>()
    if (alive(map)) {
      for (const l of map.getStyle()?.layers ?? []) {
        const src = (l as { source?: string }).source
        if (!src || (l.layout as { visibility?: string } | undefined)?.visibility === 'none') continue
        const a = (map.getSource(src) as { attribution?: string } | undefined)?.attribution
        if (a) {
          // The credit is HTML (links, &copy;): keep the text only.
          out.add((new DOMParser().parseFromString(a, 'text/html').body.textContent ?? '').replace(/\s+/g, ' ').trim())
        }
      }
    }
    if (!out.size) out.add(basemapProvider() === 'free' || (basemapProvider() === 'smart' && !maptilerKey()) ? '© OpenFreeMap © OpenMapTiles Data from OpenStreetMap' : maptilerKey() ? '© MapTiler © OpenStreetMap contributors' : '© Esri, HERE, Garmin, © OpenStreetMap contributors')
    return [...out]
  }

  /** The sources strip: the map's own credits, then who the data of each layer that is on comes from. */
  private renderSources(v: CityContextVisibility) {
    const list = this.sourceList
    if (!list) return
    const credits = this.mapCredits()
    const have = credits.join(' ').toLowerCase()
    const names = [...activeSources(v), ...(this.selected && MAP_STATE.full ? DISTRICT_PROFILE_SOURCES : [])]
      // a source already named in a map credit (e.g. © MapTiler, OpenStreetMap contributors) is not repeated
      .filter((n, i, all) => all.indexOf(n) === i && !have.includes(n.replace(/^© /, '').replace(/ \(.*\)$/, '').toLowerCase()))
    // The header's temperature and humidity: Open-Meteo estimates, and airport reports in the districts that have one.
    const all = [...credits, 'MapLibre', ...names, ...(IS_INDIA ? [] : ['Header weather: Open-Meteo.com (CC BY 4.0); airport reports from aviationweather.gov (NOAA)'])]
    list.textContent = all.join('  ·  ')
    list.title = all.join(', ')
  }

  /** The land-cover picture is about 1 MB: it is fetched the first time that layer is switched on. */
  private loadLandcoverPicture(v: CityContextVisibility) {
    const map = this.map
    if (!v.landcover || !this.lcMeta || !alive(map)) return
    const src = map.getSource('ctx-landcover') as (maplibregl.ImageSource & { url?: string }) | undefined
    const url = `${this.pack.base}/landcover_2021.png`
    if (!src || typeof src.updateImage !== 'function' || src.url === url) return
    src.updateImage({ url, coordinates: this.lcMeta.coordinates })
  }

  /** Land-cover colour key, shown while that layer is on. */
  refreshLegend() {
    const box = this.lcLegend
    if (!box) return
    const on = this.wanted().landcover && this.lcMeta != null
    box.style.display = on ? '' : 'none'
    box.className = 'border-t border-slate-200 pt-1.5'
    if (!on || box.childElementCount) return
    const t = document.createElement('p')
    t.className = 'mb-1 text-[8px] font-bold uppercase tracking-widest text-slate-500 max-sm:text-[11px]'
    t.textContent = 'Land cover estimate (ESA, 2021)'
    box.appendChild(t)
    const grid = document.createElement('div')
    grid.className = 'grid grid-cols-1 gap-y-[3px]'
    for (const c of this.lcMeta!.classes) {
      const r = document.createElement('div')
      r.className = 'flex items-center gap-1.5 text-[9px] font-medium text-slate-700 max-sm:text-xs'
      const sw = document.createElement('span')
      sw.className = 'inline-block h-2.5 w-3 shrink-0 rounded-[2px]'
      sw.style.background = c.color
      const tx = document.createElement('span')
      tx.textContent = c.label
      r.append(sw, tx)
      grid.appendChild(r)
    }
    box.appendChild(grid)
  }

  get is3D() {
    return this.on3D
  }

  get selectedName(): string | null {
    return this.selected
  }

  /** Called once the pack is loaded. */
  setPackData(data: PackData) {
    this.stateShape = data.state
    this.districts = [...data.districts.features].sort((a, b) =>
      String(a.properties?.name).localeCompare(String(b.properties?.name)))
    this.fillSelect()
  }

  private fillSelect() {
    const sel = this.select
    if (!sel) return
    sel.replaceChildren()
    const all = document.createElement('option')
    all.value = ''
    all.textContent = `Whole ${this.pack.regionLabel}`
    sel.appendChild(all)
    for (const f of this.districts) {
      const o = document.createElement('option')
      o.value = String(f.properties?.name)
      o.textContent = String(f.properties?.name)
      sel.appendChild(o)
    }
    sel.value = this.selected ?? ''
  }

  /** Back to the framing a choice of place gives: the open district, or the whole state, in the space the panels leave free. The 3D tilt is kept
   *  when the 3D button is on; a circle card that is open is framed instead. */
  recenter(): void {
    const map = this.map
    if (!alive(map)) return
    map.resize()
    if (this.near) {
      this.fitNear()
      return
    }
    const f = this.selected ? this.districts.find((d) => d.properties?.name === this.selected) : undefined
    if (f) {
      if (this.stateMode) this.goToBounds(bboxOf(f.geometry))
      else this.fitDistrictFlat(bboxOf(f.geometry))
    } else if (this.stateMode) {
      this.goToState()
    } else {
      const [w, s, e, n] = this.pack.regionBounds
      map.fitBounds([[w, s], [e, n]], { padding: this.clear(30), pitch: 0, bearing: 0, duration: 1000 })
    }
  }

  /** Show one district alone, with every layer inside it (flat, or tilted when the 3D button is on); null: the whole state. */
  selectDistrict(name: string | null, fly = true, fromChat = false) {
    const map = this.map
    if (!alive(map)) return
    const f = name ? this.districts.find((d) => d.properties?.name === name) : undefined
    if ((f ? name : null) !== this.selected) this.hideInfo() // what was clicked may be outside it
    this.selected = f ? name : null
    this.announcePlace()
    if (this.selected) this.setShut('right', false) // its figures are there
    this.onSelect?.(this.selected)
    this.closeNear() // its readings were for the old scope
    this.closeSiting()
    this.timeBar?.syncScope()
    this.compare?.setScope()
    this.yearView?.compare.setScope()
    setSelectedDistrict(this.selected)
    this.syncSitingButton()
    if (this.select) this.select.value = this.selected ?? ''
    // Picking a district shows its profile; the chat keeps its tab when it was the chat that moved the map.
    if (this.selected) this.dockTab = fromChat && this.chatOpen ? 'ask' : 'district'
    this.applySelection()
    this.renderProfile()
    this.renderSources(this.wanted())
    this.syncElevation()
    this.syncDock()
    if (this.selected && this.left) this.col?.front('district')
    if (this.selected && this.phone) {
      for (const id of ['area', 'layers'] as const) this.col?.drop(id)
      if (fromChat) this.phone.setSize('half') // the map the assistant moved should be seen
    }
    const move = () => {
      if (f) {
        // A district opens flat, with every layer as it is for the whole state, unless the 3D button is on.
        if (this.stateMode) {
          if (!this.on3D) this.enter3D()
          else this.districtLook(true)
          this.goToBounds(bboxOf(f.geometry))
        } else {
          if (this.on3D) this.leave3D()
          this.fitDistrictFlat(bboxOf(f.geometry))
        }
      } else if (this.stateMode) {
        // The 3D button is on: the whole state stays tilted.
        if (!this.on3D) this.enter3D()
        else this.districtLook(false)
        if (fly) this.goToState()
      } else {
        if (this.on3D) this.leave3D()
        if (fly) {
          const [w, s, e, n] = this.pack.regionBounds
          map.fitBounds([[w, s], [e, n]], { padding: this.clear(30), pitch: 0, bearing: 0, duration: 1000 })
        }
      }
    }
    if (!this.left) {
      move()
      return
    }
    // new layout: the side columns open or close with the choice; frame it once the map has its new width
    const chosen = this.selected
    window.setTimeout(() => {
      if (!alive(this.map) || this.selected !== chosen) return
      this.map.resize()
      move()
    }, 260)
  }

  /** The selected district's facts, each with its source; NA where no
   *  verified government figure exists. */
  private renderProfile() {
    const box = this.profileBox
    if (!box) return
    if (this.left) box.dataset.sheet = '1'
    if (!this.selected || !MAP_STATE.full) {
      box.replaceChildren()
      this.onProfileSlots?.(null)
      return
    }
    const slots = renderProfilePanel(box, {
      name: this.selected,
      doc: this.profiles,
      getTab: () => this.tab,
      setTab: (k) => { this.tab = k },
      onBack: () => this.selectDistrict(null),
      docked: this.left != null,
    })
    this.onProfileSlots?.(slots)
  }

  /** Fly to a district in 3D, fitted into the area the panels leave free, and
   *  check on arrival that the camera really is over it (anything else that
   *  moves the camera mid-flight would otherwise leave the view elsewhere). */
  private goToBounds([w, s, e, n]: [number, number, number, number]) {
    const map = this.map
    if (!alive(map)) return
    const c = map.getContainer()
    const wide = c.clientWidth >= 768
    const padding = this.left
      ? this.clear({ top: 40, bottom: 110, left: 40, right: 40 }) // the panels are beside the map, not on it
      : wide
      ? { top: 40, bottom: 110, left: 360, right: 360 } // left: layers card; right: docked profile panel + map buttons
      : { top: 60, bottom: Math.round(c.clientHeight * 0.55) + 20, left: 30, right: 30 } // bottom sheet
    const opts = { padding, pitch: 62, bearing: -25, maxZoom: 11.5 }
    const bounds: maplibregl.LngLatBoundsLike = [[w, s], [e, n]]
    map.fitBounds(bounds, { ...opts, duration: 1600 })
    map.once('moveend', () => {
      if (!alive(this.map) || !this.selected) return
      const ctr = this.map.getCenter()
      const mx = (e - w) * 0.35, my = (n - s) * 0.35
      const over = ctr.lng > w - mx && ctr.lng < e + mx && ctr.lat > s - my && ctr.lat < n + my
      if (!over) this.map.fitBounds(bounds, { ...opts, duration: 0 })
    })
  }

  /** Mask and outline for the selected district. */
  private applySelection() {
    const map = this.map
    if (!alive(map) || !map.getLayer(DISTRICT_SELECTED)) return
    const f = this.selected ? this.districts.find((d) => d.properties?.name === this.selected) : undefined
    map.setFilter(DISTRICT_SELECTED, ['==', ['get', 'name'], this.selected ?? ''])
    ;(map.getSource(MASK_DISTRICT) as maplibregl.GeoJSONSource | undefined)?.setData(f ? maskOutside(f.geometry) : EMPTY_FC)
    this.syncMask()
    this.watchTownLabels(map)
    this.placeTownLabels()
  }

  private towns: Town[] | null = null
  private labelledMap: maplibregl.Map | null = null

  /** Town names are placed again whenever the view has moved (see edgeLabels.ts). */
  private watchTownLabels(map: maplibregl.Map) {
    if (this.labelledMap === map) return
    this.labelledMap = map
    map.on('moveend', () => this.placeTownLabels())
    if (!hasFile('places')) return
    void fetch(`${this.pack.base}/${FILES.places}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { features?: { geometry: { coordinates: [number, number] }; properties: { kind: string; name: string; pop?: number } }[] } | null) => {
        this.towns = d?.features?.filter((x) => x.properties.kind !== 'village').map((x) => ({ name: x.properties.name, pop: x.properties.pop ?? 0, city: x.properties.kind === 'city', at: x.geometry.coordinates })) ?? null
        this.placeTownLabels()
      })
      .catch(() => {}) // without the list the names stay below their dots
  }

  private placeTownLabels() {
    const map = this.map
    if (!alive(map) || !this.towns) return
    const f = this.selected ? this.districts.find((d) => d.properties?.name === this.selected) : undefined
    placeTownLabels(map, this.towns, f?.geometry ?? null)
  }

  /** With a district open, everything outside it is covered: every layer shows inside that district only. While water is
   *  being followed the cover is lighter, because the water runs out of the district and the viewer needs to see where. */
  private syncMask() {
    const map = this.map
    if (alive(map) && map.getLayer(MASK_DISTRICT)) map.setPaintProperty(MASK_DISTRICT, 'fill-opacity', this.waterOn ? 0.55 : 1)
  }

  /** Re-apply the district selection after our
   *  layers are re-created (style reloads). */
  private reapply = () => {
    const map = this.map
    if (!alive(map)) return
    if (map.getLayer(DISTRICT_SELECTED)) {
      const want = JSON.stringify(['==', ['get', 'name'], this.selected ?? ''])
      if (JSON.stringify(map.getFilter(DISTRICT_SELECTED)) !== want) this.applySelection()
    }
  }

  private onStyleLoad = () => {
    // A basemap switch wipes imagery and relief; put 3D back if it was on.
    if (this.on3D) this.apply3D()
    if (this.near && this.map) drawNearCircle(this.map, this.near.site, this.near.radiusKm)
    if (this.timeBar?.currentMode === 'compare' && this.compare) showPic(this.map, this.compare.rightPic)
    if (this.yearView && alive(this.map)) addYearScene(this.map, this.pack.base, this.yearView.topic, this.yearView.data, this.yearView.right)
  }

  /** The 3D button: tilt the map over terrain exactly where it is (same centre and zoom), or level it again in place. */
  private toggleState3D() {
    const map = this.map
    if (this.on3D) {
      this.stateMode = false
      this.leave3D()
      if (alive(map)) map.easeTo({ pitch: 0, bearing: 0, duration: 900 })
    } else {
      this.stateMode = true
      this.enter3D()
      if (alive(map)) map.easeTo({ pitch: 58, duration: 1200 })
    }
    this.sync3DButton()
  }

  /** A district seen from above, in the space the layers card and the profile leave free. */
  private fitDistrictFlat([w, s, e, n]: [number, number, number, number]) {
    const map = this.map
    if (!alive(map)) return
    const wide = map.getContainer().clientWidth >= 768
    const padding = this.left
      ? this.clear({ top: 40, bottom: 60, left: 40, right: 40 })
      : wide
      ? { top: 40, bottom: 60, left: 360, right: 360 }
      : { top: 60, bottom: Math.round(map.getContainer().clientHeight * 0.55) + 20, left: 20, right: 20 }
    map.fitBounds([[w, s], [e, n]], { padding, pitch: 0, bearing: 0, duration: 1200, maxZoom: 11 })
  }

  private sync3DButton() {
    const b = this.btn3D
    if (!b) return
    const on = this.on3D
    if (this.left) {
      const model = this.modelKeys != null
      for (const [btn, active] of [[this.btn2D, !on && !model], [b, on && !model], [this.btnModel, model]] as const) {
        if (!btn) continue
        btn.className = `focus-ring ${this.phone ? 'h-11 min-w-11' : 'h-7'} shrink-0 rounded px-3 text-xs font-semibold transition ${active ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:bg-white/60'}`
        btn.setAttribute('aria-pressed', String(active))
      }
      return
    }
    b.className = `focus-ring h-7 px-2 shrink-0 rounded-md border text-[11px] font-bold transition ${on ? 'border-accent-500 bg-accent-500 text-white hover:bg-accent-600' : 'border-slate-300 text-slate-600 hover:bg-slate-50'}`
    b.title = on ? 'Back to the flat map' : 'Tilt the whole state over terrain (3D)'
    b.setAttribute('aria-pressed', String(on))
  }

  /** Tilt and fit the whole state in the space the panels leave free. */
  private goToState() {
    const map = this.map
    if (!alive(map)) return
    const wide = map.getContainer().clientWidth >= 768
    const [w, s, e, n] = this.pack.regionBounds
    // fitBounds fits the flat footprint, which leaves a tilted state small: zoom in a little more than the fit.
    const cam = map.cameraForBounds([[w, s], [e, n]], {
      padding: this.frame(wide ? { top: 20, bottom: 40, left: 360, right: 20 } : { top: 30, bottom: 110, left: 10, right: 10 }),
    })
    if (cam?.center) {
      map.easeTo({ center: cam.center, zoom: Math.min(8.6, (cam.zoom ?? 6.5) + 0.2), pitch: 58, bearing: -10, duration: 1400 })
    }
  }

  /** Switching between a district and the whole state while in 3D: the district view shows satellite imagery; the whole
   *  state keeps the viewer's own base picture. */
  private districtLook(on: boolean) {
    const f = this.from3D
    if (!f) return
    const w = this.wanted()
    const keys = ['satellite', 'landcover', 'nightlights'] as const
    if (on) {
      const p = normalizeBaseImages({ satellite: this.satellite }, w)
      for (const k of keys) if (!(k in f.before)) f.before[k] = w[k]
      Object.assign(f.applied, p)
      this.onChange(p)
    } else {
      const back: Partial<CityContextVisibility> = {}
      for (const k of keys) {
        if (k in f.applied && w[k] === f.applied[k] && f.before[k] !== f.applied[k]) back[k] = f.before[k]
        delete f.applied[k]
        delete f.before[k]
      }
      if (Object.keys(back).length) this.onChange(back)
    }
  }

  /** Fewer labels while the map is tilted over the whole state: boundary names add little there and crowd the far edge. */
  private applyThinning(flat: boolean) {
    const map = this.map
    if (!alive(map)) return
    const tilted = !flat && map.getPitch() > 25 && map.getZoom() < 9
    for (const [id, shown] of [['ctx-basins-label', 0.9], ['ctx-blocks-label', 1], ['ctx-assembly-label', 1], ['ctx-landmarks-label', 1]] as const) {
      if (map.getLayer(id)) map.setPaintProperty(id, 'text-opacity', tilted ? 0 : shown)
    }
  }

  private onTilt = () => this.applyThinning(false)

  private enter3D() {
    const map = this.map
    if (!map) return
    this.on3D = true
    this.prevTerrain = map.getTerrain()
    this.prevSky = map.getSky()
    // The 3D view shows relief (and, inside a district, satellite imagery): switch them on in the layer card too, so the
    // card tells the truth, and remember what to put back on leaving.
    const w = this.wanted()
    const applied = normalizeBaseImages(this.selected ? { relief: !this.light, satellite: this.satellite } : { relief: !this.light }, w)
    const before: Partial<CityContextVisibility> = {}
    for (const k of Object.keys(applied) as CityContextLayerKey[]) before[k] = w[k]
    this.from3D = { applied, before }
    this.onChange(applied)
    this.apply3D()
    if (this.panel3D) this.panel3D.style.display = ''
    this.syncToolbar()
    this.sync3DButton()
    this.syncColumns()
    this.renderLegend(this.wanted())
    map.on('pitch', this.onTilt)
    map.on('zoom', this.onTilt)
  }

  private apply3D() {
    const map = this.map
    if (!alive(map)) return
    // Light 3D: no hillshade or contour lines (a second elevation source and many lines), and the terrain from coarse tiles.
    applyOnDemand(map, { ...this.wanted(), relief: !this.light })
    applyLayerStack(map, this.stack, this.wanted())
    const source = map.getSource(MAPVIEW_DEM_SOURCE) ? MAPVIEW_DEM_SOURCE : this.light ? DEM_LIGHT_SOURCE : DEM_SOURCE
    // Both terrain sources are kept once added, so switching Light only points the terrain at the other one.
    if (source === DEM_SOURCE && !map.getSource(DEM_SOURCE)) map.addSource(DEM_SOURCE, demSourceSpec(12))
    if (source === DEM_LIGHT_SOURCE && !map.getSource(DEM_LIGHT_SOURCE)) map.addSource(DEM_LIGHT_SOURCE, demSourceSpec(9))
    try {
      map.setSky(SKY)
    } catch {
      // older styles without sky support
    }
    this.applyPixelRatio()
    // setTerrain during an animation can crash MapLibre (maplibre-gl-js#6011,
    // see MapView.tsx): wait for idle, then one more frame.
    map.once('idle', () => requestAnimationFrame(() => {
      if (this.on3D && this.map) this.map.setTerrain({ source, exaggeration: this.exaggeration })
    }))
  }

  /** Light 3D draws at standard pixel density (a sharp screen has four times the pixels to draw); otherwise the screen's own. */
  private applyPixelRatio() {
    const map = this.map
    if (!alive(map)) return
    map.setPixelRatio(this.on3D && this.light ? 1 : window.devicePixelRatio || 1)
  }

  /** The Light checkbox in the 3D bar. */
  private setLight(on: boolean) {
    this.light = on
    if (!this.on3D) return
    // Light switches relief off (and back on); the layers card follows, and leaving 3D puts back the viewer's own choice.
    if (this.from3D) this.from3D.applied.relief = !on
    this.onChange({ relief: !on })
    this.apply3D()
  }

  private leave3D() {
    const map = this.map
    if (!map) return
    this.on3D = false
    map.off('pitch', this.onTilt)
    map.off('zoom', this.onTilt)
    this.applyThinning(true)
    this.applyPixelRatio()
    // Put back the layers entering 3D switched, unless the viewer has since changed them.
    const f = this.from3D
    this.from3D = null
    if (f) {
      const now = this.wanted()
      const back: Partial<CityContextVisibility> = {}
      for (const k of Object.keys(f.applied) as CityContextLayerKey[]) if (now[k] === f.applied[k] && f.before[k] !== f.applied[k]) back[k] = f.before[k]
      if (Object.keys(back).length) this.onChange(back)
    }
    const prev = this.prevTerrain
    const done = () => {
      try {
        map.setTerrain(prev && map.getSource(prev.source) ? prev : null)
        if (this.prevSky) map.setSky(this.prevSky)
        if (!map.getTerrain()) for (const id of [DEM_SOURCE, DEM_LIGHT_SOURCE]) if (map.getSource(id)) map.removeSource(id)
      } catch {
        // map is being removed
      }
    }
    if (map.isMoving()) map.once('idle', () => requestAnimationFrame(done))
    else done()
    if (this.panel3D) this.panel3D.style.display = 'none'
    this.syncToolbar()
    this.sync3DButton()
    this.syncColumns()
    this.renderLegend(this.wanted())
  }
}
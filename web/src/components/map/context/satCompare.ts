import type { Geometry } from 'geojson'
import * as maplibregl from '../../../lib/maplibre'
import { alive, maskOutside } from './geo'
import { mineralColorExpression } from './layers'
import { MASK_COLOR } from './ids'
import { sheetCoverSide } from './phoneSheet'
import { SAT_CREDIT, tilesOf } from './satYears'
import { addLandsat, isLandsat, periodOf, picLabel, picYear, removeLandsat } from './landsat'

/**
 * Two satellite years side by side: the main map shows the later year and a second, look-alike map shows the earlier year over its left part,
 * with a handle you drag across. The second map is clipped with CSS, so dragging moves nothing but the clip (no redraw), and it follows the
 * main map's camera on every move. It is covered outside the state (or the open district) just as the main map is.
 */
export class SatCompare {
  private clone: maplibregl.Map | null = null
  private host: HTMLDivElement
  private inner: HTMLDivElement
  private handle: HTMLDivElement
  private leftTag: HTMLSpanElement
  private rightTag: HTMLSpanElement
  /** Phone layout: tap to see one side, both, or the other, without dragging. */
  private taps: { box: HTMLDivElement; buttons: [number | 'both', HTMLButtonElement][] } | null = null
  /** The line stays in the middle of what can be seen until it is moved: a panel standing at the side makes that narrower. */
  private centred = true
  private watch: MutationObserver | null = null
  private frac = 0.5
  /** Where the line was when a time-lapse started: during Play the moving picture fills the map, and the line comes back where it was. */
  private beforePlay: number | null = null
  private left: string
  private minesOn: boolean
  private outlinesOn: boolean
  private right: string
  private stateGeom: Geometry | null = null
  private sync = () => {
    const m = this.map
    if (this.clone && alive(m)) this.clone.jumpTo({ center: m.getCenter(), zoom: m.getZoom(), bearing: m.getBearing(), pitch: m.getPitch() })
  }
  private resize = () => this.clone?.resize()

  constructor(
    private map: maplibregl.Map,
    private opts: {
      base: string; scope: () => Geometry | null; left: string; right: string; mines: boolean
      /** Whether the state and district outlines are on (they are drawn on this side too, as on the main map). */
      outlines?: boolean
      /** Instead of satellite years: fill the look-alike map with your own picture for the left side (and name both sides in words). */
      custom?: { addLeft: (clone: maplibregl.Map) => void; labels: { left: string; right: string }; glyphs?: string; /** Draw another left picture (a key). */ update?: (clone: maplibregl.Map, left: string) => void; /** The words for a picture's key. */ label?: (key: string) => string }
    },
  ) {
    this.left = opts.left
    this.minesOn = opts.mines
    this.outlinesOn = opts.outlines ?? true
    this.right = opts.right
    const box = map.getContainer()
    const host = document.createElement('div')
    host.className = 'pointer-events-none absolute inset-0 z-[1]' // under the layers card, the legend and the bar: nothing is covered
    host.setAttribute('data-compare', '1')
    // MapLibre gives its container position: relative, so the map gets its own full-size box inside the absolutely placed host
    const inner = document.createElement('div')
    inner.style.width = '100%'
    inner.style.height = '100%'
    host.appendChild(inner)
    this.inner = inner
    this.host = host
    const handle = document.createElement('div')
    handle.className = 'absolute inset-y-0 z-[1] w-8 -translate-x-1/2 cursor-ew-resize touch-none'
    handle.setAttribute('data-compare-handle', '1')
    handle.setAttribute('role', 'slider')
    handle.setAttribute('aria-label', 'Compare the two years: drag to move the dividing line')
    handle.setAttribute('aria-valuemin', '0')
    handle.setAttribute('aria-valuemax', '100')
    handle.tabIndex = 0
    handle.innerHTML = '<div class="pointer-events-none absolute inset-y-0 left-1/2 w-[3px] -translate-x-1/2 bg-white shadow-[0_0_6px_rgba(0,0,0,0.5)]"></div><div style="top: calc((100% - var(--vg-sheet-h, 0px)) / 2)" class="pointer-events-none absolute left-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-slate-900/85 text-white shadow-lg"><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M6 4 2 9l4 5M12 4l4 5-4 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></div>'
    this.handle = handle
    const tag = (cls: string) => {
      const s = document.createElement('span')
      s.className = `pointer-events-none absolute top-3 z-[1] rounded-full bg-slate-900/80 px-2.5 py-1 text-sm font-bold tabular-nums text-white shadow ${cls}`
      return s
    }
    this.leftTag = tag('')
    this.rightTag = tag('')
    box.append(host, handle, this.leftTag, this.rightTag)

    const at = (clientX: number) => {
      const r = box.getBoundingClientRect()
      this.centred = false
      this.setFraction((clientX - r.left) / Math.max(r.width, 1))
    }
    handle.addEventListener('pointerdown', (e) => {
      handle.setPointerCapture(e.pointerId)
      at(e.clientX)
    })
    handle.addEventListener('pointermove', (e) => {
      if (handle.hasPointerCapture(e.pointerId)) at(e.clientX)
    })
    handle.addEventListener('keydown', (e) => {
      const step = e.shiftKey ? 0.1 : 0.03
      this.centred = false
      if (e.key === 'ArrowLeft') this.setFraction(this.frac - step)
      else if (e.key === 'ArrowRight') this.setFraction(this.frac + step)
      else return
      e.preventDefault()
    })
    if (document.documentElement.dataset.vgLayout === 'phone') {
      this.taps = this.makeTaps(box)
      this.watch = new MutationObserver(() => { if (this.centred) this.setFraction(this.middle()) })
      this.watch.observe(document.documentElement, { attributes: true, attributeFilter: ['style'] })
    }
    this.layoutTags()
    this.setFraction(this.middle())
    void this.build()
    map.on('move', this.sync)
    map.on('resize', this.resize)
  }

  private async build(): Promise<void> {
    const { base } = this.opts
    try {
      const r = await fetch(`${base}/state.geojson`)
      if (r.ok) this.stateGeom = ((await r.json()) as { features: { geometry: Geometry }[] }).features[0]?.geometry ?? null
    } catch { /* the cover just stays off */ }
    if (!alive(this.map)) return
    const m = this.map
    this.clone = new maplibregl.Map({
      container: this.inner,
      style: { version: 8, ...(this.opts.custom?.glyphs ? { glyphs: this.opts.custom.glyphs } : {}), sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': MASK_COLOR } }] },
      center: m.getCenter(), zoom: m.getZoom(), bearing: m.getBearing(), pitch: m.getPitch(),
      interactive: false, attributionControl: false, fadeDuration: 0, renderWorldCopies: false,
    })
    this.clone.on('load', () => {
      if (this.opts.custom) this.opts.custom.addLeft(this.clone as maplibregl.Map)
      else {
        this.addYear()
        this.addMines()
      }
      this.setScope()
      this.addOutlines()
      this.sync()
    })
  }

  private addYear(): void {
    const c = this.clone
    if (!alive(c)) return
    if (c.getLayer('sat')) c.removeLayer('sat')
    if (c.getSource('sat')) c.removeSource('sat')
    removeLandsat(c)
    // the pictures go under the mines and the cover, so changing the year never hides the mines
    const before = c.getLayer('mining-fill') ? 'mining-fill' : c.getLayer('cover') ? 'cover' : undefined
    if (isLandsat(this.left)) {
      addLandsat(c, periodOf(this.left), before)
      return
    }
    c.addSource('sat', { type: 'raster', tiles: [tilesOf(picYear(this.left))], tileSize: 256, maxzoom: 13, attribution: SAT_CREDIT })
    c.addLayer({ id: 'sat', type: 'raster', source: 'sat', paint: { 'raster-fade-duration': 0 } }, before)
  }

  /** The mines and quarries outlines, drawn on this side too (the main map has them on its side). */
  private addMines(): void {
    const c = this.clone
    if (!alive(c) || c.getSource('mining')) return
    c.addSource('mining', { type: 'geojson', data: `${this.opts.base}/mining.geojson` })
    const vis = this.minesOn ? 'visible' : 'none'
    const before = c.getLayer('cover') ? 'cover' : undefined
    c.addLayer({ id: 'mining-fill', type: 'fill', source: 'mining', layout: { visibility: vis }, paint: { 'fill-color': mineralColorExpression(), 'fill-opacity': 0.5 } }, before)
    c.addLayer({ id: 'mining-line', type: 'line', source: 'mining', layout: { visibility: vis }, paint: { 'line-color': mineralColorExpression(), 'line-width': 1.1 } }, before)
  }

  /** The district and state outlines, in the same colours and widths as the main map, so both sides can be read against the same lines. They sit on top of the pictures and the cover. */
  private addOutlines(): void {
    const c = this.clone
    if (!alive(c) || c.getSource('outline-districts')) return
    const vis = this.outlinesOn ? 'visible' : 'none'
    c.addSource('outline-districts', { type: 'geojson', data: `${this.opts.base}/districts.geojson` })
    c.addSource('outline-state', { type: 'geojson', data: `${this.opts.base}/state.geojson` })
    c.addLayer({ id: 'outline-districts', type: 'line', source: 'outline-districts', layout: { visibility: vis },
      paint: { 'line-color': '#5B4A3A', 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.6, 10, 1.4], 'line-opacity': 0.8 } })
    c.addLayer({ id: 'outline-state', type: 'line', source: 'outline-state', layout: { visibility: vis },
      paint: { 'line-color': '#2E2219', 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 1.6, 10, 2.6] } })
  }

  setOutlines(on: boolean): void {
    this.outlinesOn = on
    const c = this.clone
    if (!alive(c)) return
    for (const id of ['outline-districts', 'outline-state']) if (c.getLayer(id)) c.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none')
  }

  /** Draw the left picture again (its set of pictures changed). */
  redraw(): void {
    if (this.opts.custom && alive(this.clone)) this.opts.custom.update?.(this.clone, this.left)
  }

  setPlaying(on: boolean): void {
    if (on && this.beforePlay == null) {
      this.beforePlay = this.frac
      this.setFraction(0, true)
      this.handle.style.display = 'none'
    } else if (!on && this.beforePlay != null) {
      const back = this.beforePlay
      this.beforePlay = null
      this.handle.style.display = ''
      this.setFraction(back)
    }
  }

  setMines(on: boolean): void {
    this.minesOn = on
    const c = this.clone
    if (!alive(c)) return
    for (const id of ['mining-fill', 'mining-line']) if (c.getLayer(id)) c.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none')
  }

  /** Cover everything outside the open district (or the state), as the main map does. */
  setScope(): void {
    const c = this.clone
    if (!alive(c)) return
    const g = this.opts.scope() ?? this.stateGeom
    const data = { type: 'FeatureCollection' as const, features: g ? [maskOutside(g)] : [] }
    const src = c.getSource('cover') as maplibregl.GeoJSONSource | undefined
    if (src) src.setData(data)
    else {
      c.addSource('cover', { type: 'geojson', data })
      c.addLayer({ id: 'cover', type: 'fill', source: 'cover', paint: { 'fill-color': MASK_COLOR, 'fill-opacity': 1 } })
    }
  }

  get rightPic(): string {
    return this.right
  }

  /** Change the two years: the left one is drawn by the look-alike map, the right one is the main map's (the caller shows it). */
  setYears(left: string, right: string): void {
    const changed = left !== this.left
    this.left = left
    this.right = right
    this.layoutTags()
    if (changed) {
      if (this.opts.custom) {
        if (alive(this.clone)) this.opts.custom.update?.(this.clone, left)
      } else this.addYear()
    }
  }

  private makeTaps(box: HTMLElement): NonNullable<SatCompare['taps']> {
    const bar = document.createElement('div')
    bar.className = 'absolute z-[2] inline-flex -translate-x-1/2 gap-0.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white p-0.5 shadow-md'
    // clear of the panel, wherever it stands
    bar.style.left = 'calc((100% - var(--vg-sheet-w, 0px)) / 2)'
    bar.style.bottom = 'calc(var(--vg-sheet-h, 0px) + 66px)' // above the Legend button
    bar.setAttribute('role', 'group')
    bar.setAttribute('aria-label', 'Which picture to show')
    bar.setAttribute('data-compare-taps', '1')
    const buttons = ([1, 'both', 0] as const).map((f): [number | 'both', HTMLButtonElement] => {
      const b = document.createElement('button')
      b.type = 'button'
      b.addEventListener('click', () => {
        this.centred = f === 'both'
        this.setFraction(f === 'both' ? this.middle() : f, true)
      })
      bar.appendChild(b)
      return [f, b]
    })
    box.appendChild(bar)
    return { box: bar, buttons }
  }

  /** For a picture of the screen: the look-alike map (the left side), where the line is, and what each side is called. */
  get parts(): { clone: maplibregl.Map | null; frac: number; left: string; right: string } {
    return { clone: this.clone, frac: this.frac, left: this.leftTag.textContent ?? '', right: this.rightTag.textContent ?? '' }
  }

  /** The middle of the part of the map that can be seen, as a share of the map's width. */
  private middle(): number {
    const w = this.map.getContainer().clientWidth
    return w ? (w - sheetCoverSide()) / 2 / w : 0.5
  }

  /** `whole`: a tap button may show one picture alone; dragging stops just short of the edge so the handle stays in reach. */
  private setFraction(f: number, whole = false): void {
    this.frac = whole ? Math.min(1, Math.max(0, f)) : Math.min(0.98, Math.max(0.02, f))
    this.host.style.clipPath = `inset(0 ${(1 - this.frac) * 100}% 0 0)`
    this.handle.style.left = `${Math.min(0.98, Math.max(0.02, this.frac)) * 100}%`
    this.handle.setAttribute('aria-valuenow', String(Math.round(this.frac * 100)))
    this.layoutTags()
  }

  /** The two year labels sit beside the dividing line (not at the screen edges, where the layers card would cover one of them). */
  private layoutTags(): void {
    this.leftTag.textContent = this.opts.custom ? (this.opts.custom.label?.(this.left) ?? this.opts.custom.labels.left) : picLabel(this.left)
    this.rightTag.textContent = this.opts.custom ? (this.opts.custom.label?.(this.right) ?? this.opts.custom.labels.right) : picLabel(this.right)
    for (const [f, b] of this.taps?.buttons ?? []) {
      const on = Math.abs(this.frac - (f === 'both' ? this.middle() : f)) < 0.001
      b.textContent = f === 1 ? this.leftTag.textContent : f === 0 ? this.rightTag.textContent : 'Both'
      b.setAttribute('aria-pressed', String(on))
      b.className = `focus-ring h-10 min-w-[4rem] rounded-md px-3 text-sm font-semibold tabular-nums ${on ? 'bg-accent-500 text-white' : 'text-slate-700'}`
    }
    this.leftTag.style.left = ''
    this.leftTag.style.right = `calc(${(1 - this.frac) * 100}% + 22px)`
    this.leftTag.style.display = this.frac > 0.08 ? '' : 'none'
    this.rightTag.style.right = ''
    this.rightTag.style.left = `calc(${this.frac * 100}% + 22px)`
    this.rightTag.style.display = this.frac < 0.92 ? '' : 'none'
  }

  destroy(): void {
    this.watch?.disconnect()
    this.map.off('move', this.sync)
    this.map.off('resize', this.resize)
    this.clone?.remove()
    this.clone = null
    for (const n of [this.host, this.handle, this.leftTag, this.rightTag]) n.remove()
    this.taps?.box.remove()
  }
}

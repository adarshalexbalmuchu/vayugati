import type { Feature, FeatureCollection, Geometry, Polygon } from 'geojson'
import * as maplibregl from '../../../lib/maplibre'
import { makeGrid, squareOf, type Grid, type LngLat, type Place } from '../../../lib/siting'
import {
  FRAME_MIN, RUN_HOURS, SPIN_UP_H, compass, parseWind, shade, simulate, windEnd,
  type HourlyWind, type HourlyWindFile, type Run, type Scenario, type Source,
} from '../../../lib/transport'
import { alive, labelFont } from './geo'
import { MASK_DISTRICT } from './ids'
import { FILES } from './pack'

/** "What If: Air Transport", the simulation behind the What If page. Tracer released from the district's coal mines is carried by the RECORDED hourly wind; a scenario
 *  (a mine stops, runs at half or double, or a new one starts) is run against the baseline under the same wind. The model is in lib/transport.ts (unit release, Gaussian
 *  puffs and slugs, not validated). This file loads the layers, runs the model, draws it on the map and fills the page's panels: the scenario setup, the view switch and
 *  legend on the map, the playback bar, the places strip under the map, and the method note. The page (pages/SimulatePage.tsx) owns the layout. */

type Poly = { type: 'Polygon'; coordinates: number[][][] } | { type: 'MultiPolygon'; coordinates: number[][][][] }
export type View = 'base' | 'scn' | 'diff'
type Action = 'stop' | 'half' | 'double' | 'new'

/** The page's containers, one per part of the workspace. */
export interface WhatIfUI {
  controls: HTMLElement
  switcher: HTMLElement
  bar: HTMLElement
  results: HTMLElement
  method: HTMLElement
}

const SRC = 'ctx-whatif'
const FILL = 'ctx-whatif-fill'
const PT = 'ctx-whatif-pt'
const LBL = 'ctx-whatif-lbl'
const ORANGE = '#C2410C'
const BLUE = '#1D4ED8'
const FACTOR: Record<Exclude<Action, 'new'>, number> = { stop: 0, half: 0.5, double: 2 }
const ACTION_LABEL: Record<Action, string> = { stop: 'Stop operation', half: 'Run at half', double: 'Run at double', new: 'Start a new mine' }
const VIEW_LABEL: Record<View, string> = { base: 'Baseline', scn: 'After the change', diff: 'Difference' }
const DEFAULT_DATE = '2026-01-15'

interface Data { grid: Grid; places: Place[]; sources: Source[]; wind: HourlyWind | null }

async function getJson<T>(base: string, file: string, empty: T): Promise<T> {
  try {
    const r = await fetch(`${base}/${file}`)
    return r.ok ? ((await r.json()) as T) : empty
  } catch {
    return empty
  }
}

const el = (tag: string, cls: string, text?: string) => {
  const n = document.createElement(tag)
  n.className = cls
  if (text != null) n.textContent = text
  return n
}
const people = (n: number) => n.toLocaleString('en-IN')
const km1 = (v: number) => `about ${v.toLocaleString('en-IN', { maximumFractionDigits: 1 })} km`
const chip = (label: string, on: boolean, click: () => void) => {
  const b = el('button', `focus-ring rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${on ? 'border-accent-500 bg-accent-500 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`, label) as HTMLButtonElement
  b.type = 'button'
  b.setAttribute('aria-pressed', String(on))
  b.addEventListener('click', click)
  return b
}
const field = (label: string) => {
  const w = el('div', 'mt-3')
  w.append(el('p', 'mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500', label))
  return w
}
const SELECT = 'focus-ring w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs'
const ist = (ms: number) => new Date(ms).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })
const hoursText = (h: number) => (Number.isInteger(h) ? `${h}` : h.toFixed(1))

export class WhatIf {
  /** True while the page waits for a click on the map (a spot for a new mine). */
  get isPicking(): boolean { return this.picking }
  private data: Data | null = null
  private sourceId: string | null = null
  private action: Action = 'stop'
  private point: LngLat | null = null
  private date = DEFAULT_DATE
  private hour = 6
  private hours: number = RUN_HOURS[0]
  private view: View = 'diff'
  private frame = 0
  private run: Run | null = null
  /** what the last run was made with, to say when the setup has changed since */
  private ranWith = ''
  private running = false
  private playing = false
  private timer: ReturnType<typeof setInterval> | null = null
  private picking = false
  private resultsOpen = false
  private note = ''
  private dead = false
  private onClick = (e: maplibregl.MapMouseEvent) => this.pick(e)

  constructor(private map: maplibregl.Map, private base: string, private area: Geometry, private inDistrict: (p: LngLat) => boolean, private scope: string, private ui: WhatIfUI) {
    this.renderAll()
    void this.load()
  }

  private async load() {
    const empty = { type: 'FeatureCollection', features: [] } as FeatureCollection
    const [places, mines, wind] = await Promise.all([getJson(this.base, FILES.places, empty), getJson(this.base, FILES.coalmines, empty), getJson<HourlyWindFile | null>(this.base, 'wind_hourly_belt.json', null)])
    if (this.dead) return
    const sources: Source[] = []
    for (const f of mines.features) {
      const p = f.properties ?? {}
      if (p.status !== 'Operating' || f.geometry?.type !== 'Point') continue
      const at = { lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] }
      if (this.inDistrict(at)) sources.push({ id: String(p.id ?? p.name), name: String(p.name ?? 'Coal mine'), ...at })
    }
    sources.sort((a, b) => a.name.localeCompare(b.name))
    const pl: Place[] = places.features.flatMap((f) => {
      const p = f.properties ?? {}
      return f.geometry?.type === 'Point' && typeof p.name === 'string' && typeof p.pop === 'number' && p.pop > 0 && this.inDistrict({ lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] })
        ? [{ name: p.name, kind: String(p.kind ?? ''), pop: p.pop, lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] }] : []
    })
    this.data = { grid: makeGrid(this.area as Poly), places: pl, sources, wind: wind ? parseWind(wind) : null }
    this.sourceId = sources.find((s) => /muraidi/i.test(s.name))?.id ?? sources[0]?.id ?? null
    this.renderAll()
    this.runNow() // the first look: the default scenario, so the map is not empty
  }

  destroy() {
    this.dead = true
    this.stopPlaying()
    this.stopPicking()
    clear(this.map)
    for (const n of Object.values(this.ui)) n.replaceChildren()
  }

  // ---- running the model -------------------------------------------------------------------------------------------------------------

  private t0(): number | null {
    const w = this.data?.wind
    if (!w) return null
    const t = Date.parse(`${this.date}T${String(this.hour).padStart(2, '0')}:00:00+05:30`)
    if (!Number.isFinite(t)) return null
    if (t - SPIN_UP_H * 3_600_000 < w.start || t + this.hours * 3_600_000 > windEnd(w)) return null
    return t
  }

  private scenario(): Scenario | null {
    if (this.action === 'new') return this.point ? { sourceId: null, factor: 1, added: this.point } : null
    return this.sourceId ? { sourceId: this.sourceId, factor: FACTOR[this.action], added: null } : null
  }

  /** The setup as one string, to tell whether the results on the map are for what the panel now shows. */
  private setupKey(): string {
    return [this.action, this.sourceId, this.point ? `${this.point.lng.toFixed(5)},${this.point.lat.toFixed(5)}` : '', this.date, this.hour, this.hours].join('|')
  }
  private get outdated(): boolean { return this.run != null && this.ranWith !== this.setupKey() }
  private get canRun(): boolean { return this.data?.wind != null && this.scenario() != null && this.t0() != null && !this.running }

  /** The Run button: run the baseline and the scenario under the same wind. It takes a second or two, so the panel says so first. */
  private runNow() {
    const d = this.data
    const sc = this.scenario()
    const t0 = this.t0()
    if (!d || !d.wind || !sc || t0 == null || this.running) return
    this.stopPlaying()
    this.running = true
    this.renderAll()
    const key = this.setupKey()
    setTimeout(() => {
      if (this.dead) return
      this.run = simulate({ grid: d.grid, wind: d.wind as HourlyWind, sources: d.sources, scenario: sc, t0, hours: this.hours, places: d.places })
      this.ranWith = key
      this.running = false
      this.frame = 0
      this.view = 'diff'
      this.renderAll()
      this.startPlaying() // it plays once from the moment of the change, and rests on the last hour
    }, 30)
  }

  /** The mine the last run was about (the setup may have moved on since). */
  private ranFocus(): { name: string; lng: number; lat: number } | null {
    const [action, sid, pt] = this.ranWith.split('|')
    const d = this.data
    if (!d) return null
    if (action === 'new') { const [lng, lat] = pt.split(',').map(Number); return Number.isFinite(lng) ? { name: 'New mine', lng, lat } : null }
    return d.sources.find((s) => s.id === sid) ?? null
  }

  // ---- map picking and playing -------------------------------------------------------------------------------------------------------

  private startPicking() {
    this.picking = true
    this.note = ''
    if (alive(this.map)) {
      this.map.getCanvas().style.cursor = 'crosshair'
      this.map.once('click', this.onClick)
    }
    this.renderControls()
  }
  private stopPicking() {
    this.picking = false
    if (alive(this.map)) {
      this.map.off('click', this.onClick)
      this.map.getCanvas().style.cursor = ''
    }
  }
  private pick(e: maplibregl.MapMouseEvent) {
    this.stopPicking()
    const p = { lng: e.lngLat.lng, lat: e.lngLat.lat }
    if (!this.inDistrict(p)) this.note = `That spot is outside ${this.scope} district: only places inside the open district are used.`
    else { this.point = p; this.note = '' }
    this.renderAll()
  }
  private startPlaying() {
    const r = this.run
    if (!r) return
    this.playing = true
    if (this.frame >= r.base.length - 1) this.frame = 0
    this.timer = setInterval(() => {
      if (!this.run) return this.stopPlaying()
      if (this.frame >= this.run.base.length - 1) { this.stopPlaying(); this.renderBar(); return }
      this.frame++
      this.paint()
      this.updateLive()
    }, 350)
    this.renderBar()
  }
  private stopPlaying() {
    this.playing = false
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }

  // ---- drawing on the map ------------------------------------------------------------------------------------------------------------

  private paint() {
    const d = this.data
    const r = this.run
    const f = this.ranFocus()
    if (!d || !r || !f) return clear(this.map)
    const a = r.base[this.frame]
    const b = r.scn[this.frame]
    const cells: { c: { lng: number; lat: number }; v: number; color: string }[] = []
    for (let i = 0; i < d.grid.cells.length; i++) {
      const c = d.grid.cells[i]
      if (this.view === 'diff') {
        // one scale for every frame, the same for gains and losses: the animation does not exaggerate a change by rescaling
        const dv = a[i] - b[i]
        const s = shade(Math.abs(dv), r.maxDiff, 4)
        if (s > 0.02) cells.push({ c, v: s, color: dv > 0 ? BLUE : ORANGE })
      } else {
        const s = shade(this.view === 'base' ? a[i] : b[i], r.maxBase)
        if (s > 0.02) cells.push({ c, v: s, color: ORANGE })
      }
    }
    draw(this.map, d.grid, cells, f)
  }

  /** The slider and its label, without redrawing the bar (so a drag stays smooth). */
  private updateLive() {
    const r = this.run
    if (!r) return
    const slider = this.ui.bar.querySelector<HTMLInputElement>('[data-frame]')
    if (slider) slider.value = String(this.frame)
    const lab = this.ui.bar.querySelector<HTMLElement>('[data-frame-label]')
    const w = r.wind[this.frame]
    if (lab) lab.textContent = `Hour ${hoursText((this.frame * FRAME_MIN) / 60)} of ${r.hours} · ${ist(r.t0 + this.frame * FRAME_MIN * 60_000)} IST · wind from the ${compass(w.from)} at ${w.speed.toFixed(1)} m/s`
  }

  // ---- the page's panels -------------------------------------------------------------------------------------------------------------

  private renderAll() {
    this.renderControls()
    this.renderSwitcher()
    this.renderBar()
    this.renderResults()
    this.renderMethod()
    this.paint()
  }

  /** Scenario setup: what to change, in which weather, and the Run button. */
  private renderControls() {
    const box = this.ui.controls
    box.replaceChildren()
    box.append(el('p', 'text-sm font-semibold text-slate-900', 'Scenario setup'))
    const d = this.data
    if (!d) {
      box.append(el('p', 'mt-3 text-xs text-slate-500', 'Reading the map…'))
      return
    }
    if (!d.wind) {
      box.append(el('p', 'mt-3 text-xs text-slate-600', 'The hourly wind file is missing, so nothing can be run.'))
      return
    }

    const change = field('Change')
    const act = el('select', SELECT) as HTMLSelectElement
    for (const a of ['stop', 'half', 'double', 'new'] as Action[]) {
      const o = document.createElement('option')
      o.value = a
      o.textContent = ACTION_LABEL[a]
      act.append(o)
    }
    act.value = this.action
    act.setAttribute('aria-label', 'Change')
    act.addEventListener('change', () => { this.action = act.value as Action; this.stopPicking(); this.renderAll() })
    change.append(act)

    const where = field(this.action === 'new' ? 'Where' : 'Source')
    if (this.action !== 'new') {
      const sel = el('select', SELECT) as HTMLSelectElement
      for (const m of d.sources) {
        const o = document.createElement('option')
        o.value = m.id
        o.textContent = m.name
        sel.append(o)
      }
      sel.value = this.sourceId ?? ''
      sel.setAttribute('aria-label', 'Mine that changes')
      sel.addEventListener('change', () => { this.sourceId = sel.value; this.renderAll() })
      where.append(sel)
    } else {
      const pickBtn = el('button', `focus-ring w-full rounded-md border px-2 py-1.5 text-xs font-semibold ${this.picking ? 'border-accent-500 bg-accent-50 text-accent-700' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`, this.picking ? 'Click a spot on the map…' : this.point ? 'Move it' : 'Pick a spot on the map') as HTMLButtonElement
      pickBtn.type = 'button'
      pickBtn.addEventListener('click', () => (this.picking ? (this.stopPicking(), this.renderControls()) : this.startPicking()))
      where.append(pickBtn)
      if (this.point) where.append(el('p', 'mt-1 text-[11px] text-slate-500', `${this.point.lat.toFixed(4)} N, ${this.point.lng.toFixed(4)} E`))
      if (this.note) where.append(el('p', 'mt-1 text-[11px] text-red-700', this.note))
    }
    box.append(where, change)

    const weather = field('Weather')
    weather.append(el('p', 'mb-1.5 text-[11px] leading-snug text-slate-500', 'Recorded hourly wind (ERA5), 1 Jan 2025 to 7 Nov 2026. The change happens at:'))
    const when = el('div', 'flex flex-wrap items-center gap-1.5')
    const dateIn = el('input', 'focus-ring rounded-md border border-slate-300 bg-white px-2 py-1 text-xs') as HTMLInputElement
    dateIn.type = 'date'
    dateIn.value = this.date
    dateIn.min = new Date(d.wind.start + 24 * 3_600_000).toISOString().slice(0, 10)
    dateIn.max = new Date(windEnd(d.wind) - 24 * 3_600_000).toISOString().slice(0, 10)
    dateIn.setAttribute('aria-label', 'Day of the change')
    dateIn.addEventListener('change', () => { if (dateIn.value) { this.date = dateIn.value; this.renderAll() } })
    const hourSel = el('select', 'focus-ring rounded-md border border-slate-300 bg-white px-1.5 py-1 text-xs') as HTMLSelectElement
    for (let h = 0; h < 24; h++) {
      const o = document.createElement('option')
      o.value = String(h)
      o.textContent = `${String(h).padStart(2, '0')}:00`
      hourSel.append(o)
    }
    hourSel.value = String(this.hour)
    hourSel.setAttribute('aria-label', 'Hour of the change (IST)')
    hourSel.addEventListener('change', () => { this.hour = Number(hourSel.value); this.renderAll() })
    when.append(dateIn, hourSel, el('span', 'text-[11px] text-slate-500', 'IST'))
    weather.append(when)
    const len = el('div', 'mt-2 flex items-center gap-1')
    len.append(el('span', 'mr-1 text-[11px] text-slate-600', 'Watch for'))
    for (const h of RUN_HOURS) len.append(chip(`${h} hours`, h === this.hours, () => { this.hours = h; this.renderAll() }))
    weather.append(len)
    if (this.t0() == null) weather.append(el('p', 'mt-1 text-[11px] text-red-700', 'That day and length are outside the recorded wind. Pick a day between the dates the box allows.'))
    box.append(weather)

    const run = el('button', `focus-ring mt-4 w-full rounded-lg px-3 py-2 text-sm font-semibold text-white shadow-sm ${this.canRun ? 'bg-accent-500 hover:bg-accent-600' : 'cursor-not-allowed bg-slate-300'}`, this.running ? 'Running…' : 'Run scenario') as HTMLButtonElement
    run.type = 'button'
    run.disabled = !this.canRun
    run.addEventListener('click', () => this.runNow())
    box.append(run)
    const status = el('p', 'mt-1.5 text-[11px] leading-snug text-slate-500')
    if (this.running) status.textContent = 'Running the baseline and the scenario under the same wind…'
    else if (!this.scenario()) status.textContent = this.action === 'new' ? 'Pick a spot on the map first.' : 'No operating mine is mapped in this district.'
    else if (this.outdated) { status.textContent = 'The setup has changed since the last run. Press Run scenario to update the map.'; status.className = 'mt-1.5 text-[11px] font-medium leading-snug text-amber-800' }
    else if (this.run) status.textContent = `Shown: ${ACTION_LABEL[this.action].toLowerCase()} at ${ist(this.run.t0)} IST, watched for ${this.run.hours} hours.`
    box.append(status)
    box.append(el('p', 'mt-4 border-t border-slate-200 pt-2 text-[11px] leading-snug text-slate-500', `Every mine in ${this.scope} releases the same made-up tracer, one unit an hour, in the same recorded wind. Mine output is not used. The run starts ${SPIN_UP_H} hours before the change so tracer already in the air is there to see.`))
  }

  /** On the map, top: Baseline, After the change, Difference; and what the colours mean. */
  private renderSwitcher() {
    const box = this.ui.switcher
    box.replaceChildren()
    const r = this.run
    if (!r) return
    const views = el('div', 'flex flex-wrap items-center gap-1')
    for (const v of ['base', 'scn', 'diff'] as View[]) views.append(chip(VIEW_LABEL[v], v === this.view, () => { this.view = v; this.renderSwitcher(); this.paint() }))
    box.append(views)
    const key = el('div', 'flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-700')
    const sw = (color: string, label: string, ring = false) => {
      const k = el('span', 'flex items-center gap-1')
      const dot = el('span', `inline-block h-2.5 w-2.5 ${ring ? 'rounded-full border-2' : 'rounded-sm'}`, '')
      if (ring) { dot.style.background = '#fff'; dot.style.borderColor = '#7C2D12' } else dot.style.background = color
      k.append(dot, document.createTextNode(label))
      return k
    }
    key.append(sw('', this.ranFocus()?.name ?? 'Source', true))
    if (this.view === 'diff') key.append(sw(BLUE, 'Less modelled tracer'), sw(ORANGE, 'More modelled tracer'))
    else key.append(sw(ORANGE, 'Modelled tracer (darker = more)'))
    box.append(key)
    box.append(el('p', 'text-[10px] leading-snug text-slate-500', this.view === 'diff' ? 'Colour shows the direction of modelled change, not better or worse air. One scale for all hours.' : 'A shade, not a number; one scale for all hours. Squares are 1 km.'))
  }

  /** On the map, bottom: play, the slider, the hour and the recorded wind. */
  private renderBar() {
    const box = this.ui.bar
    box.replaceChildren()
    const r = this.run
    if (!r) return
    const play = el('button', 'focus-ring flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-300 bg-white text-xs text-slate-700 hover:bg-slate-50', this.playing ? '❚❚' : '▶') as HTMLButtonElement
    play.type = 'button'
    play.setAttribute('aria-label', this.playing ? 'Pause' : 'Play')
    play.addEventListener('click', () => (this.playing ? (this.stopPlaying(), this.renderBar()) : this.startPlaying()))
    const mid = el('div', 'min-w-0 flex-1')
    const slider = el('input', 'block w-full') as HTMLInputElement
    slider.type = 'range'
    slider.min = '0'
    slider.max = String(r.base.length - 1)
    slider.value = String(this.frame)
    slider.setAttribute('data-frame', '1')
    slider.setAttribute('aria-label', 'Time after the change')
    slider.addEventListener('input', () => { this.stopPlaying(); this.frame = Number(slider.value); this.paint(); this.updateLive() })
    const lab = el('p', 'mt-0.5 truncate text-[11px] text-slate-600')
    lab.setAttribute('data-frame-label', '1')
    mid.append(slider, lab)
    box.append(play, mid)
    this.updateLive()
  }

  /** Under the map: a short summary of the places the change reaches, and the ranked list when opened. */
  private renderResults() {
    const box = this.ui.results
    box.replaceChildren()
    const r = this.run
    if (!r) return
    const f = this.ranFocus()
    const more = this.ranWith.startsWith('double') || this.ranWith.startsWith('new')
    const head = el('button', 'focus-ring flex w-full items-center justify-between gap-3 text-left') as HTMLButtonElement
    head.type = 'button'
    head.setAttribute('aria-expanded', String(this.resultsOpen))
    const left = el('div', 'min-w-0')
    left.append(el('p', 'text-xs font-semibold text-slate-900', 'Places reached by the scenario change'))
    const top = r.places.slice(0, 3)
    left.append(el('p', 'truncate text-[11px] text-slate-600', r.places.length
      ? `${r.places.length} place${r.places.length > 1 ? 's' : ''} get ${more ? 'more' : 'less'} modelled tracer within ${r.hours} hours. Most: ${top.map((p) => p.name).join(', ')}. This is modelled transport, not measured exposure.`
      : `No place in the district is reached by the change within ${r.hours} hours of this wind.`))
    head.append(left, el('span', 'shrink-0 text-slate-400', this.resultsOpen ? '▴' : '▾'))
    head.addEventListener('click', () => { this.resultsOpen = !this.resultsOpen; this.renderResults() })
    box.append(head)
    if (!this.resultsOpen || !r.places.length) return
    const topScore = Math.abs(r.places[0].score)
    const list = el('ol', 'mt-2 grid gap-x-6 sm:grid-cols-2')
    r.places.slice(0, 10).forEach((p, i) => {
      const li = el('li', 'border-t border-slate-100 py-1.5')
      const row = el('div', 'flex items-baseline gap-2')
      row.append(el('span', 'w-4 shrink-0 text-[11px] text-slate-400', String(i + 1)), el('span', 'min-w-0 flex-1 truncate text-xs font-medium text-slate-800', p.name))
      li.append(row)
      const bar = el('div', 'ml-6 mt-1 h-1.5 w-full max-w-[220px] rounded-full bg-slate-100')
      const fill = el('div', 'h-1.5 rounded-full')
      fill.style.width = `${Math.max(6, Math.round((Math.abs(p.score) / topScore) * 100))}%`
      fill.style.background = p.score > 0 ? BLUE : ORANGE
      bar.append(fill)
      li.append(bar)
      li.append(el('p', 'ml-6 mt-0.5 text-[11px] leading-snug text-slate-500', `${km1(p.km)} from ${f?.name ?? 'the mine'}; the change peaks about ${hoursText(p.peakHour)} h after it. ${p.kind === 'village' ? 'Village' : 'Town'}, ${people(p.pop)} people in the 2011 Census.${p.km < 2 ? ' Very close: the wind data cannot say reliably where the air goes.' : ''}`))
      list.append(li)
    })
    box.append(list)
    box.append(el('p', 'mt-1 text-[11px] leading-snug text-slate-500', 'Bars compare places with each other (the longest is the most-changed place); they are not percentages and not pollution levels.'))
  }

  /** The method and its limits, for the header's "Method and limits" panel. */
  private renderMethod() {
    const box = this.ui.method
    box.replaceChildren()
    const p = (t: string, cls = '') => box.append(el('p', `text-xs leading-relaxed text-slate-700 ${cls}`, t))
    p('This is a prototype of a tracer-transport model. It does not predict changes in actual pollution, in air quality, or in what the people of any place breathe. Every operating coal mine mapped in the district releases one unit of the same made-up tracer an hour. A scenario makes one mine stop, run at half or double from the moment of the change, or adds a new mine. Both runs use the same recorded wind, so only the change differs. A run starts 12 hours before the change, and tracer already released keeps travelling and spreading after a mine stops: it does not vanish.')
    p('Transport: a puff is released from each mine every 15 minutes and carried by the recorded hourly wind (ERA5, 10 m, one point for the whole district, components interpolated between hours). Its width grows with the distance it has travelled by Briggs (1973) open-country curves, neutral air, the same equations as a steady plume (checked against it in a test). The tracer released between two puffs is spread along the line between them, so the plume is smooth.', 'mt-2')
    p('A unit release gives a dispersion factor, not a concentration: it says how a release spreads, not how much is released. NOAA’s HYSPLIT model uses the same idea when a release rate is unknown. Mine output is not used, because tonnes mined do not say how much dust is released (excavation, loading, haul roads, stockpiles and blasting differ). Real dust levels would need a release rate for each activity and a check against measurements; we have neither yet, so no figure here is a pollution level.', 'mt-2')
    p('Not validated: the steady version of this model did not rank nearby stations’ PM2.5 better than chance, and agreement with that earlier version is not independent validation. Not modelled: wind that differs across the district or with height, the depth of the mixing layer, particle settling and deposition, pits and their night-time inversions, plume rise, rain, chemistry, mines outside the district, coal power plants. At about 1 km from a mine, wind from a 25 km grid cannot say where the air goes.', 'mt-2')
  }
}

function draw(map: maplibregl.Map, grid: Grid, cells: { c: { lng: number; lat: number }; v: number; color: string }[], f: { name: string; lng: number; lat: number }): void {
  if (!alive(map)) return
  const features: Feature[] = cells.map(({ c, v, color }) => ({ type: 'Feature', properties: { v, color, kind: 'sq' }, geometry: { type: 'Polygon', coordinates: [squareOf({ id: 0, i: 0, j: 0, lng: c.lng, lat: c.lat, water: false, mine: false, road: false }, grid)] } as Polygon }))
  features.push({ type: 'Feature', properties: { v: 1, color: '#7C2D12', kind: 'pt', name: f.name }, geometry: { type: 'Point', coordinates: [f.lng, f.lat] } })
  const fc: FeatureCollection = { type: 'FeatureCollection', features }
  const src = map.getSource(SRC) as maplibregl.GeoJSONSource | undefined
  if (src) {
    src.setData(fc)
    return
  }
  map.addSource(SRC, { type: 'geojson', data: fc })
  const before = map.getLayer(MASK_DISTRICT) ? MASK_DISTRICT : undefined
  map.addLayer({ id: FILL, type: 'fill', source: SRC, filter: ['==', ['get', 'kind'], 'sq'], paint: { 'fill-color': ['get', 'color'], 'fill-opacity': ['*', 0.75, ['get', 'v']] } }, before)
  map.addLayer({ id: PT, type: 'circle', source: SRC, filter: ['==', ['get', 'kind'], 'pt'], paint: { 'circle-radius': 7, 'circle-color': '#FFFFFF', 'circle-stroke-color': '#7C2D12', 'circle-stroke-width': 3 } }, before)
  const font = labelFont(map)
  if (font) map.addLayer({ id: LBL, type: 'symbol', source: SRC, filter: ['==', ['get', 'kind'], 'pt'], layout: { 'text-field': ['get', 'name'], 'text-font': font, 'text-size': 11, 'text-offset': [0, 1.3], 'text-anchor': 'top' }, paint: { 'text-color': '#7C2D12', 'text-halo-color': '#FFFFFF', 'text-halo-width': 1.5 } }, before)
}

function clear(map: maplibregl.Map | null): void {
  if (!alive(map)) return
  for (const id of [LBL, PT, FILL]) if (map.getLayer(id)) map.removeLayer(id)
  if (map.getSource(SRC)) map.removeSource(SRC)
}



import { plainOwner } from '../../../lib/damOwner'
import { casteTribeRows, casteTribeSlot, loadCasteTribe, parseCasteTribeSlot } from '../../../lib/casteTribe'
import { LAYER_DATES, mineralLabel } from '../../../lib/contextLayers'
import { FULL_DAY_HOURS, POLLUTANT_LABEL, POLLUTANT_ORDER, chartGeometry, dayLabel, dayRuns, dayStates, findStation, fullDays, monthTicks, summaryLine, type DayState, type StationStatusFile } from '../../../lib/stationCheck'
import { NAAQS_24H } from '../../../lib/charts'
import { blockKey, loadWaterBodyBlocks } from './waterBodies'
import { WATER_TEST_NOTE } from '../../../lib/waterTests'
import { waterChart } from './waterChart'
import { historyNames } from './riverChart'
import { subjectFor } from '../../../lib/geography'
import { recordSubject } from '../../../lib/records'
import { learnButton } from '../../../lib/learnBus'
import { MAP_STATE } from '../../../lib/mapState'

/** Outline layers that list the mines or plants on them, and the layer whose card each opens. */
export const OUTLINE_SITE_LAYER: Record<string, string> = {
  'ctx-coaloutlines-fill': 'ctx-coalmines',
  'ctx-coalboundaries-fill': 'ctx-coalmines',
  'ctx-ironoutlines-fill': 'ctx-ironmines',
  'ctx-coalplantoutlines-fill': 'ctx-coalplants',
  'ctx-steelplantoutlines-fill': 'ctx-steelplants',
  'ctx-cementplantoutlines-fill': 'ctx-cementplants',
  'ctx-renewableoutlines-fill': 'ctx-renewables',
}

/** The mines or plants listed on an outline (the map hands a list over as text). */
export function sitesOf(props: Record<string, unknown>): Record<string, unknown>[] {
  const v = props.mines ?? props.plants
  if (Array.isArray(v)) return v as Record<string, unknown>[]
  if (typeof v !== 'string') return []
  try {
    const list: unknown = JSON.parse(v)
    return Array.isArray(list) ? (list as Record<string, unknown>[]) : []
  } catch {
    return []
  }
}

/** The popups of these layers get a "What is near this site?" button. */
export const NEAR_SITE_LAYERS: Record<string, { key: string; label: string }> = {
  'ctx-coalmines': { key: 'coalmines', label: 'Coal mine' },
  'ctx-ironmines': { key: 'ironmines', label: 'Iron ore mine' },
  'ctx-coaloutlines-fill': { key: 'coalmines', label: 'Coal mine' },
  'ctx-ironoutlines-fill': { key: 'ironmines', label: 'Iron ore mine' },
  'ctx-coalplantoutlines-fill': { key: 'coalplants', label: 'Coal power plant' },
  'ctx-steelplantoutlines-fill': { key: 'steelplants', label: 'Steel plant' },
  'ctx-cementplantoutlines-fill': { key: 'cementplants', label: 'Cement plant' },
  'ctx-renewableoutlines-fill': { key: 'renewables', label: 'Solar or hydro plant' },
  'ctx-steelplants': { key: 'steelplants', label: 'Steel plant' },
  'ctx-cementplants': { key: 'cementplants', label: 'Cement plant' },
  'ctx-coalplants': { key: 'coalplants', label: 'Coal power plant' },
  'ctx-renewables': { key: 'renewables', label: 'Solar or hydro plant' },
  'ctx-brickyards': { key: 'brickyards', label: 'Brick yard' },
  'ctx-mining-fill': { key: 'mining', label: 'Mine or quarry outline' },
}

/** Add the "What is near this site?" button to a popup. */
export function addNearButton(node: HTMLElement, onClick: () => void): void {
  const b = document.createElement('button')
  b.type = 'button'
  b.dataset.nearButton = '1'
  b.className = node.dataset.variant === 'card'
    ? 'focus-ring mx-4 mb-3 block w-[calc(100%-2rem)] rounded-lg bg-accent-500 px-3 py-2 text-xs font-semibold text-white shadow-sm hover:bg-accent-600'
    : 'focus-ring mt-2 w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-50'
  b.textContent = 'What is near this site?'
  b.addEventListener('click', onClick)
  node.insertBefore(b, node.lastElementChild) // above the source line
}

export const stationStatusCache = new Map<string, Promise<StationStatusFile | null>>()
/** The feed's hourly readings, day by day, and our checks of them (station_status.json), fetched once, the first time a station in the feed is clicked. */
export function loadStationStatus(base: string): Promise<StationStatusFile | null> {
  let p = stationStatusCache.get(base)
  if (!p) {
    p = fetch(`${base}/station_status.json?v=2`) // v=2: has the hours of each day; an older cached copy does not
      .then((r) => (r.ok && (r.headers.get('content-type') ?? '').includes('json') ? (r.json() as Promise<StationStatusFile>) : null))
      .catch(() => null)
    stationStatusCache.set(base, p)
  }
  return p
}

const DAY_COLOUR: Record<DayState, string> = { full: '#0F6CBD', part: '#A7CBEA', none: '#EEF1F4', marked: '#D97706' }

/** Fill a station's "What it reported" section when the file is in: a strip of days for each pollutant, so the gaps are seen. No verdict on the monitor. */
export function attachStationCheck(node: HTMLElement, base: string) {
  const slot = node.querySelector<HTMLElement>('[data-station-check]')
  const id = Number(slot?.dataset.stationCheck)
  if (!slot || !id) return
  loadStationStatus(base).then((file) => {
    const st = findStation(file, id)
    if (!file || !st) return
    const mk = (tag: string, cls: string, text?: string) => {
      const e = document.createElement(tag)
      e.className = cls
      if (text != null) e.textContent = text
      return e
    }
    const svgEl = (tag: string, attrs: Record<string, string | number>) => {
      const e = document.createElementNS('http://www.w3.org/2000/svg', tag)
      for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v))
      return e
    }
    const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
    const withData = POLLUTANT_ORDER.filter((p) => st.pollutants[p]?.hours)
    if (!withData.length) return
    const lastDays = withData.map((p) => st.pollutants[p].last_day).sort()
    const lastDay = lastDays[lastDays.length - 1] ?? ''
    const n = file.n_days

    const box = mk('div', node.dataset.variant === 'card' ? '' : 'mt-2')
    box.appendChild(mk('p', 'text-[13px] font-semibold leading-tight text-slate-900', 'What it reported'))
    box.appendChild(mk('p', 'mt-0.5 text-[11px] leading-snug text-slate-500', `${dayLabel(file.start_day)} to ${dayLabel(lastDay)}: ${n} days, one thin line each.`))

    const key = mk('div', 'mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-slate-600')
    for (const [state, label] of [['full', `${FULL_DAY_HOURS}+ hours`], ['part', 'fewer'], ['none', 'nothing'], ['marked', 'zero or barely moved']] as [DayState, string][]) {
      const item = mk('span', 'flex items-center gap-1')
      const swatch = mk('span', `h-2 w-2 ${state === 'none' ? 'ring-1 ring-inset ring-slate-300' : ''}`)
      swatch.style.background = DAY_COLOUR[state]
      item.append(swatch, label)
      key.appendChild(item)
    }
    box.appendChild(key)

    const list = mk('div', 'mt-1.5')
    for (const p of withData) {
      const c = st.pollutants[p]
      const d = document.createElement('details')
      d.className = 'group border-t border-slate-100'
      const head = mk('summary', 'focus-ring block cursor-pointer list-none py-1.5 [&::-webkit-details-marker]:hidden')
      const line = mk('span', 'flex items-baseline justify-between gap-2')
      const stopped = c.last_day < lastDay ? ` \u00B7 none after ${dayLabel(c.last_day).replace(/ \d{4}$/, '')}` : ''
      const name = mk('span', 'text-[11px] font-semibold text-slate-900', POLLUTANT_LABEL[p])
      const count = mk('span', 'text-right text-[10px] tabular-nums text-slate-500', `${fullDays(c)} full days${stopped}`)
      line.append(name, count)
      const strip = svgEl('svg', { viewBox: `0 0 ${n} 10`, preserveAspectRatio: 'none', class: 'mt-1 block h-3 w-full', role: 'img', 'aria-label': `${POLLUTANT_LABEL[p]}: ${fullDays(c)} of ${n} days had ${FULL_DAY_HOURS} hours or more of readings`, 'shape-rendering': 'crispEdges' })
      for (const r of dayRuns(dayStates(c))) strip.appendChild(svgEl('rect', { x: r.from, y: 0, width: r.length, height: 10, fill: DAY_COLOUR[r.state] }))
      head.append(line, strip)
      d.appendChild(head)

      const more = mk('div', 'pb-2')
      more.appendChild(mk('p', 'text-[10px] leading-snug text-slate-600', `${cap(summaryLine(c, lastDay))}.`))
      const standard = NAAQS_24H[p]
      const g = chartGeometry(c, 300, 56, 4, standard)
      if (g.path) {
        const fmt = (v: number | null) => (v == null ? '' : v.toLocaleString('en-IN', { maximumFractionDigits: 2 }))
        const svg = svgEl('svg', { viewBox: '0 0 300 56', preserveAspectRatio: 'none', class: 'mt-1.5 block h-14 w-full border-b border-slate-200', role: 'img', 'aria-label': `${POLLUTANT_LABEL[p]} daily average` })
        if (g.standardY != null) svg.appendChild(svgEl('line', { x1: 0, x2: 300, y1: g.standardY, y2: g.standardY, stroke: '#B91C1C', 'stroke-width': 1.2, 'stroke-dasharray': '4 3', 'vector-effect': 'non-scaling-stroke' }))
        svg.appendChild(svgEl('path', { d: g.path, fill: 'none', stroke: '#334155', 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke' }))
        const against = standard == null ? 'There is no national standard for a whole day for this pollutant.' : `Red dashes: the national 24-hour standard, ${standard} ${c.unit}.`
        more.append(svg, mk('p', 'mt-0.5 text-[10px] leading-snug text-slate-500', `Daily average, ${fmt(g.min)} to ${fmt(g.max)} ${c.unit}. Only days with ${FULL_DAY_HOURS} hours or more are drawn. ${against}`))
      }
      d.appendChild(more)
      list.appendChild(d)
    }
    box.appendChild(list)

    const axis = mk('div', 'relative h-3.5 border-t border-slate-100 text-[9px] tabular-nums text-slate-400')
    const ticks = monthTicks(file.start_day, n)
    ticks.forEach((t, i) => {
      const lbl = mk('span', 'absolute top-0.5 whitespace-nowrap', t.label)
      lbl.style.left = `${t.at * 100}%`
      if (i === ticks.length - 1) lbl.style.transform = 'translateX(-100%)'
      axis.appendChild(lbl)
    })
    box.appendChild(axis)

    box.appendChild(mk('p', 'mt-2 text-[11px] leading-snug text-slate-600', 'Tap a pollutant to see its daily levels.'))
    if (file.days_no_station?.length) {
      box.appendChild(mk('p', 'mt-2 text-[11px] leading-snug text-slate-600',
        `A blank does not by itself mean the monitor was off. On ${file.days_no_station.length} of these days, none of the ${file.stations_read} stations we read in and near this coal belt had anything.`))
    }
    box.appendChild(mk('p', 'mt-1 text-[10px] leading-snug text-slate-500', 'Counted by Vayu Gati from the hourly readings the feed published. Not a CPCB finding, and a marked day does not mean the monitor is faulty.'))

    const how = document.createElement('details')
    how.className = 'mt-1'
    how.appendChild(mk('summary', 'focus-ring cursor-pointer text-[10px] font-medium text-accent-600', 'How we mark a day'))
    how.appendChild(mk('p', 'mt-1 text-[10px] leading-snug text-slate-500', `${cap(file.rules.A)}. ${cap(file.rules.B)}. ${cap(file.rules.C)}. These limits are ours; we found no standard that sets them. Days are Indian calendar days.`))
    box.appendChild(how)

    const last = new Date(st.last_reading_utc)
    if (!Number.isNaN(last.getTime())) {
      box.appendChild(mk('p', 'mt-1 text-[10px] leading-snug text-slate-500', `Last reading we hold: ${last.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' })} IST.`))
    }
    slot.appendChild(box)
  })
}

export const KIND_LABEL: Record<string, string> = {
  power_plant: 'Power plant',
  works: 'Large works',
  city: 'City',
  town: 'Town',
  village: 'Village',
  peak: 'Hill peak',
  waterfall: 'Waterfall',
  rail_station: 'Railway station',
  airport: 'Airport or airstrip',
  substation: 'Electricity substation',
  line: 'Power line',
  protected: 'Protected area',
  water: 'Water body',
  river: 'River',
  canal: 'Canal',
  main: 'Railway line',
  siding: 'Railway siding or yard',
}

export interface VillageDetails {
  fields: string[]
  water_sources: string[]
  villages: Record<string, (string | number | null)[]>
}
export const villageDetailsCache = new Map<string, Promise<VillageDetails | null>>()
/** The Census village directory details (land use, water sources, ...), fetched once, the first time a village is clicked. */
export function loadVillageDetails(base: string): Promise<VillageDetails | null> {
  let p = villageDetailsCache.get(base)
  if (!p) {
    p = fetch(`${base}/village_details.json`)
      .then((r) => (r.ok && (r.headers.get('content-type') ?? '').includes('json') ? (r.json() as Promise<VillageDetails>) : null))
      .catch(() => null)
    villageDetailsCache.set(base, p)
  }
  return p
}

/** Fill a village's or town's Scheduled Tribe and Scheduled Caste counts when the file is in; the empty box goes if there are none. */
export function attachCasteTribe(node: HTMLElement, base: string) {
  const slot = node.querySelector<HTMLElement>('[data-caste-tribe]')
  const key = slot ? parseCasteTribeSlot(slot.dataset.casteTribe ?? '') : null
  if (!slot || !key) return
  loadCasteTribe(base).then((doc) => {
    const shown = slot.dataset.population ? Number(slot.dataset.population) : null
    const rows = doc ? casteTribeRows(doc, key, shown) : []
    if (!rows.length) { slot.remove(); return }
    const box = document.createElement('div')
    box.className = 'space-y-0.5'
    for (const [k, v] of rows) {
      const r = document.createElement('div')
      r.className = 'flex items-baseline justify-between gap-3'
      const a = document.createElement('span')
      a.className = 'text-slate-500'
      a.textContent = k
      const b = document.createElement('span')
      b.className = 'text-right font-medium text-slate-900'
      b.textContent = v
      r.append(a, b)
      box.appendChild(r)
    }
    const from = document.createElement('p')
    from.className = 'text-[10px] leading-snug text-slate-400'
    from.textContent = 'These counts: Census of India 2011, Primary Census Abstract.'
    box.appendChild(from)
    slot.appendChild(box)
  })
}

const LAND_USE_COLOUR: Record<string, string> = {
  net_sown_ha: '#C99A2E', forest_ha: '#2F7D3A', fallow_current_ha: '#DCC48E', fallow_other_ha: '#EBDDB9',
  culturable_waste_ha: '#9CA88B', non_agricultural_ha: '#B5564B', barren_ha: '#A8A29E',
}

/** Fill the village popup's details section when the file is in. */
export function attachVillageDetails(node: HTMLElement, base: string) {
  const slot = node.querySelector<HTMLElement>('[data-village-details]')
  const code = slot?.dataset.villageDetails
  if (!slot || !code) return
  loadVillageDetails(base).then((d) => {
    const row = d?.villages[code]
    if (!d || !row) return
    const v = (name: string) => row[d.fields.indexOf(name)]
    const n = (x: unknown, dp = 0) => (x == null || x === '' ? null : Number(x).toLocaleString('en-IN', { maximumFractionDigits: dp }))
    const line = (k: string, val: string) => {
      const r = document.createElement('div')
      r.className = 'flex items-baseline justify-between gap-3'
      const a = document.createElement('span')
      a.className = 'text-slate-500'
      a.textContent = k
      const b = document.createElement('span')
      b.className = 'text-right font-medium text-slate-900'
      b.textContent = val
      r.append(a, b)
      return r
    }
    const head = (t: string) => {
      const h = document.createElement('p')
      h.className = 'mt-2 border-t border-slate-200/80 pt-1.5 text-[10px] font-medium uppercase tracking-wider text-slate-400'
      h.textContent = t
      return h
    }
    const box = document.createElement('div')
    box.className = 'space-y-0.5'
    if (v('gram_panchayat')) box.appendChild(line('Gram panchayat', String(v('gram_panchayat'))))
    if (v('nearest_town')) box.appendChild(line('Nearest town', `${v('nearest_town')}${n(v('nearest_town_km')) ? `, ${n(v('nearest_town_km'))} km` : ''}`))
    if (n(v('male')) && n(v('female'))) box.appendChild(line('Men / women', `${n(v('male'))} / ${n(v('female'))}`))
    const land: [string, string][] = [['Net area sown', 'net_sown_ha'], ['Forest', 'forest_ha'], ['Irrigated', 'irrigated_ha'],
      ['Fallow (current)', 'fallow_current_ha'], ['Fallow (other)', 'fallow_other_ha'], ['Culturable waste', 'culturable_waste_ha'],
      ['Non-agricultural use', 'non_agricultural_ha'], ['Barren, uncultivable', 'barren_ha']]
    // irrigated land is not a use of its own (it is counted among the others), so it is listed but kept out of the bar
    const used = land.filter(([, f]) => Number(v(f)) > 0)
    // no section at all when we have no land figures for the village (left out where they did not add up)
    if (land.some(([, f]) => v(f) != null)) {
      box.appendChild(head('Land use, hectares (Census 2011)'))
      const parts = used.filter(([, f]) => f !== 'irrigated_ha').sort((a, b) => Number(v(b[1])) - Number(v(a[1])))
      if (parts.length) {
        const heading = document.createElement('p')
        heading.className = 'pb-1 text-[12px] font-bold leading-snug text-slate-900'
        heading.textContent = `Largest recorded use here: ${parts[0][0].toLowerCase()}`
        const bar = document.createElement('div')
        bar.className = 'flex h-4 gap-0.5 pb-0'
        bar.dataset.landBar = ''
        bar.setAttribute('role', 'img')
        bar.setAttribute('aria-label', parts.map(([k, f]) => `${k} ${n(v(f))} hectares`).join(', '))
        for (const [k, f] of parts) {
          const seg = document.createElement('span')
          seg.className = 'min-w-px rounded-[2px]'
          seg.style.flexGrow = String(Number(v(f)))
          seg.style.flexBasis = '0'
          seg.style.background = LAND_USE_COLOUR[f]
          seg.title = `${k}: ${n(v(f))} ha`
          bar.appendChild(seg)
        }
        box.append(heading, bar)
        for (const [k, f] of parts) {
          const row = line(k, n(v(f)) ?? '')
          const swatch = document.createElement('span')
          swatch.className = 'mr-1.5 inline-block h-2 w-2 rounded-sm'
          swatch.style.background = LAND_USE_COLOUR[f]
          row.firstElementChild?.prepend(swatch)
          box.appendChild(row)
        }
      } else box.appendChild(line('Recorded', 'none'))
      if (Number(v('irrigated_ha')) > 0) box.appendChild(line('Irrigated (recorded separately)', n(v('irrigated_ha')) ?? ''))
    }
    const mask = Number(v('water_sources_mask'))
    box.appendChild(head('Drinking water sources in the village'))
    if (mask < 0) box.appendChild(line('Recorded', 'no'))
    else {
      const have = d.water_sources.filter((_, i) => (mask >> i) & 1)
      const t = document.createElement('p')
      t.className = 'text-slate-900'
      t.textContent = have.length ? have.join(', ') : 'None of the listed sources'
      box.appendChild(t)
    }
    slot.appendChild(box)
  })
}

/** Fill the water bodies popup with the block's census counts when the counts file is in (the layer has normally loaded it already). */
export function attachWaterBodyBlock(node: HTMLElement, base: string) {
  const slot = node.querySelector<HTMLElement>('[data-waterbody-block]')
  const key = slot?.dataset.waterbodyBlock
  if (!slot || !key) return
  loadWaterBodyBlocks(base).then((d) => {
    const b = d?.blocks[key]
    if (!d || !b) return
    const fmt = (x: number, dp = 0) => x.toLocaleString('en-IN', { maximumFractionDigits: dp })
    const pct = (x: number) => (b.n ? `${Math.round((100 * x) / b.n)}%` : '0%')
    const line = (k: string, v: string, strong = false) => {
      const r = document.createElement('div')
      r.className = 'flex items-baseline justify-between gap-3'
      const a = document.createElement('span')
      a.className = 'text-slate-500'
      a.textContent = k
      const c = document.createElement('span')
      c.className = `text-right ${strong ? 'font-semibold' : 'font-medium'} text-slate-900`
      c.textContent = v
      r.append(a, c)
      return r
    }
    const head = (text: string) => {
      const h = document.createElement('p')
      h.className = 'mt-2 border-t border-slate-200/80 pt-1.5 text-[10px] font-medium uppercase tracking-wider text-slate-400'
      h.textContent = text
      return h
    }
    const box = document.createElement('div')
    box.className = 'mt-1.5 space-y-0.5'
    box.appendChild(line('Water bodies counted', fmt(b.n), true))
    box.appendChild(line('Per 100 km\u00B2', fmt(b.d * 100)))
    box.appendChild(head('By type'))
    d.types.forEach((name, i) => { if (b.t[i]) box.appendChild(line(name, fmt(b.t[i]))) })
    box.appendChild(head('Use and origin'))
    box.appendChild(line('In use', pct(b.u)))
    box.appendChild(line('Natural', pct(b.m)))
    box.appendChild(head('Owned by'))
    d.owners.forEach((name, i) => { if (b.o[i]) box.appendChild(line(name, fmt(b.o[i]))) })
    slot.appendChild(box)
  })
}

export const OSM_SOURCE = `OpenStreetMap, mapped by volunteers (${LAYER_DATES.roads}). May be incomplete or out of date.`

/** The "Learn more" button, where there is more to read about what was picked. */
function learnFor(layerId: string, props: Record<string, unknown>): HTMLButtonElement | null {
  const district = typeof props.district === 'string' ? props.district : null
  const subject = subjectFor(layerId, props.name, district) ?? recordSubject(layerId, props)
  return subject && MAP_STATE.full ? learnButton(subject, subject.kind === 'district' ? `Learn more about ${district}` : 'Learn more') : null
}

const LONG_VALUE = 28

/** The same content as a card for the right-hand column, in the look of the district profile: a bold title with the close button beside it, short rows as tiles, longer ones as a list,
 *  the note as a soft callout, and the source in a small footer. The close button is marked `data-info-close`; the owner wires it. */
function cardNode(
  el: HTMLElement,
  c: { eyebrow: string; title: string; rows: [string, string][]; note: string; source: string; layerId: string; props: Record<string, unknown> },
): HTMLElement {
  const mk = (tag: string, cls: string, text?: string) => {
    const n = document.createElement(tag)
    n.className = cls
    if (text != null) n.textContent = text
    return n
  }
  el.className = 'text-xs text-slate-700'
  el.dataset.variant = 'card'
  const header = mk('div', 'flex items-start justify-between gap-2 px-4 pt-3.5')
  const heads = mk('div', 'min-w-0')
  heads.append(mk('p', 'text-[10px] font-semibold uppercase tracking-widest text-slate-500', c.eyebrow), mk('p', 'mt-0.5 text-base font-bold leading-tight text-slate-900', c.title))
  const close = mk('button', 'focus-ring flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-slate-300 bg-white text-base leading-none text-slate-700 hover:bg-slate-50', '\u00D7') as HTMLButtonElement
  close.type = 'button'
  close.setAttribute('aria-label', 'Close')
  close.title = 'Close'
  close.setAttribute('data-info-close', '1')
  header.append(heads, close)
  const body = mk('div', 'space-y-2.5 px-4 pb-3 pt-2.5')
  const short = c.rows.filter(([, v]) => v.length <= 16)
  const long = c.rows.filter(([, v]) => v.length > 16)
  if (short.length) {
    const grid = mk('div', 'grid grid-cols-2 gap-1')
    for (const [k, v] of short) {
      const t = mk('div', 'rounded-md bg-slate-50 px-2 py-1')
      t.append(mk('p', 'text-[10px] font-medium uppercase tracking-wide text-slate-500', k), mk('p', 'text-[15px] font-bold tabular-nums leading-tight text-slate-900', v))
      grid.appendChild(t)
    }
    body.appendChild(grid)
  }
  if (long.length) {
    const list = mk('dl', 'divide-y divide-slate-100 rounded-md bg-slate-50')
    for (const [k, v] of long) {
      // a long value goes under its label, full width: beside it, it becomes a tall stack of words
      const under = v.length > LONG_VALUE
      const r = mk('div', under ? 'px-2.5 py-1.5' : 'flex items-baseline justify-between gap-3 px-2.5 py-1.5')
      r.append(mk('dt', 'text-slate-500', k), mk('dd', under ? 'font-semibold leading-snug text-slate-900' : 'text-right font-semibold text-slate-900', v))
      list.appendChild(r)
    }
    body.appendChild(list)
  }
  // details that arrive after the click (village land use, water bodies of the block) are put into these slots
  const slotCls = 'rounded-md border border-slate-200 bg-white px-2.5 py-2'
  if (c.layerId === 'ctx-waterbodies') {
    const slot = mk('div', slotCls)
    slot.dataset.waterbodyBlock = blockKey(c.props.district, c.props.name)
    body.appendChild(slot)
  }
  if (c.layerId === 'ctx-riverquality') {
    const slot = mk('div', slotCls)
    slot.dataset.riverHistory = historyNames(c.props)
    body.appendChild(slot)
  }
  if (c.layerId === 'ctx-watertests') {
    const chart = mk('div', slotCls)
    chart.appendChild(waterChart(c.props))
    body.appendChild(chart)
  }
  const people = casteTribeSlot(c.layerId, c.props)
  if (people) {
    const slot = mk('div', slotCls)
    slot.dataset.casteTribe = people
    slot.dataset.population = String(c.props.pop ?? '')
    body.appendChild(slot)
  }
  if (c.layerId === 'ctx-places-village') {
    const slot = mk('div', slotCls)
    slot.dataset.villageDetails = String(c.props.code ?? '')
    body.appendChild(slot)
  }
  if (c.layerId === 'ctx-airmonitors' && c.props.openaq_id) {
    const slot = mk('div', 'border-b border-slate-200 pb-3 empty:hidden')
    slot.dataset.stationCheck = String(c.props.openaq_id)
    body.prepend(slot)
  }
  const learn = learnFor(c.layerId, c.props)
  if (learn) body.appendChild(learn)
  if (c.note) body.appendChild(mk('p', 'whitespace-pre-line rounded-md border-l-2 border-accent-500/60 bg-slate-50 px-2.5 py-2 text-[11px] leading-snug text-slate-600', c.note))
  const foot = mk('div', 'border-t border-slate-200/80 px-4 py-2.5')
  foot.append(mk('p', 'text-[9px] font-bold uppercase tracking-widest text-slate-400', 'Source'), mk('p', 'mt-0.5 text-[10px] leading-snug text-slate-500', c.source))
  el.append(header, body, foot)
  return el
}

/** A map popup in the platform's design: type label, name in the serif face, a few rows, source in the footer. */
export function popupNode(props: Record<string, unknown>, layerId: string, district: string | null, basin: string | null = null, variant: 'popup' | 'card' = 'popup'): HTMLElement {
  // A mine or plant outline: with one site on or beside it, show that site's card; a mine outline with none gets the card of any traced outline.
  const mineLayer = OUTLINE_SITE_LAYER[layerId]
  const mines = mineLayer ? sitesOf(props) : []
  let outline: Record<string, unknown> | null = null
  if (mineLayer && mines.length === 1) {
    outline = props
    props = mines[0]
    layerId = mineLayer
  } else if (mineLayer && mines.length === 0 && layerId !== 'ctx-coalboundaries-fill') {
    layerId = 'ctx-mining-fill'
  }
  const el = document.createElement('div')
  el.className = 'min-w-[180px] max-w-[250px] py-2.5 pl-3 pr-3 text-xs text-slate-700'
  let eyebrow = ''
  let title = ''
  const rows: [string, string][] = []
  let note = ''
  let source = ''
  const kind = KIND_LABEL[String(props.kind)] ?? ''
  if (layerId === 'ctx-brickyards') {
    eyebrow = 'Brick yard (mapped in OpenStreetMap)'
    title = 'Brick yard'
    if (district) rows.push(['District', district])
    if (props.area_ha != null && props.area_ha !== '') rows.push(['Mapped site', `${Number(props.area_ha).toLocaleString('en-IN', { maximumFractionDigits: 1 })} hectares`])
    if (props.clay_pit_300m != null) rows.push(['Clay pit mapped within 300 m', props.clay_pit_300m ? 'Yes' : 'No'])
    note = 'Mapped by volunteers, most likely from satellite pictures of unknown date. A clay pit beside it makes a working yard more likely (both were mapped in OpenStreetMap, so this is a consistency check, not proof). The kiln type (fixed chimney or zigzag), the fuel and whether it works today are not in the data, and many kilns in the state are not mapped.'
    source = 'OpenStreetMap contributors (ODbL), industrial=brickyard.'
  } else if (layerId === 'ctx-claypits-fill') {
    eyebrow = 'Clay pit (mapped in OpenStreetMap)'
    title = 'Clay pit'
    if (district) rows.push(['District', district])
    if (props.area_ha != null && props.area_ha !== '') rows.push(['Mapped area', `${Number(props.area_ha).toLocaleString('en-IN', { maximumFractionDigits: 2 })} hectares`])
    if (props.yard_300m != null) rows.push(['Brick yard mapped within 300 m', props.yard_300m ? 'Yes' : 'No'])
    note = 'Where brick earth was dug, as mapped by volunteers. Clay pits usually sit beside the kilns they feed. Pits are not all mapped and not all are in use.'
    source = 'OpenStreetMap contributors (ODbL), resource=clay.'
  } else if (layerId === 'ctx-dams') {
    eyebrow = 'Large dam'
    title = String(props.name || 'Large dam')
    if (props.river) rows.push(['River', String(props.river)])
    if (district) rows.push(['District', district])
    if (props.height_m != null && props.height_m !== '') rows.push(['Height', `${props.height_m} m`])
    if (props.storage_mcm != null && props.storage_mcm !== '') rows.push(['Reservoir capacity', `${props.storage_mcm} million m³`])
    if (props.year) rows.push(['Completed', String(props.year)])
    if (props.purpose) rows.push(['Used for', String(props.purpose).split(' / ').join(', ')])
    if (props.owner) rows.push(['Managed by', plainOwner(String(props.owner))])
    note = 'Large dams only; smaller dams are not in the register.'
    source = `National Register of Large Dams (Central Water Commission), via India-WRIS${props.nrld ? `; register no. ${props.nrld}` : ''}.`
  } else if (layerId === 'ctx-places-village' || layerId === 'ctx-places-town') {
    const fmt = (v: unknown, d = 0) => (v == null || v === '' ? null : Number(v).toLocaleString('en-IN', { maximumFractionDigits: d }))
    const isVillage = props.kind === 'village'
    eyebrow = isVillage ? 'Village' : `${props.kind === 'city' ? 'City' : 'Town'}${props.status ? ` · ${props.status}` : ''}`
    title = String(props.name || eyebrow)
    const pop = fmt(props.pop)
    if (pop) rows.push(['Population (2011)', pop])
    if (fmt(props.hh)) rows.push(['Households (2011)', fmt(props.hh) ?? ''])
    if (fmt(props.km2, 2)) rows.push(['Area (Census 2011)', `${fmt(props.km2, 2)} km²`])
    if (!isVillage && fmt(props.sex_ratio)) rows.push(['Sex ratio', `${fmt(props.sex_ratio)} females per 1,000 males`])
    if (isVillage && props.block) rows.push(['Block', String(props.block)])
    if (district) rows.push(['District', district])
    source = `Census of India 2011: people and households from the Primary Census Abstract; position and other details from the ${isVillage ? 'village' : 'town'} directory, via India-WRIS. ${props.outline ? 'Town boundary: Survey of India, via India-WRIS.' : 'Point is approximate.'}`
  } else if (layerId === 'ctx-blocks-fill' || layerId === 'ctx-groundwater-fill') {
    eyebrow = 'Block (CD block)'
    title = String(props.name || 'Block')
    if (props.district) rows.push(['District', String(props.district)])
    if (props.gw_class) {
      rows.push(['Ground water', String(props.gw_class).replace('Over Exploited', 'Over-exploited')])
      if (props.gw_stage_pct != null && props.gw_stage_pct !== '') rows.push(['Drawn each year', `${Number(props.gw_stage_pct).toFixed(2)}% of the extractable amount`])
      if (props.gw_net_ham != null && props.gw_net_ham !== '') rows.push(['Extractable a year (CGWB estimate)', `${Number(props.gw_net_ham).toLocaleString('en-IN')} ham`])
      if (props.gw_draft_ham != null && props.gw_draft_ham !== '') rows.push(['Drawn a year (CGWB estimate)', `${Number(props.gw_draft_ham).toLocaleString('en-IN')} ham`])
      note = 'ham = hectare-metre (10,000 m³). Estimates of the CGWB assessment of 2025, from rainfall, water levels and use; local conditions can differ.'
    } else {
      note = 'No ground water assessment is listed for this block.'
    }
    source = 'Block boundary: India-WRIS. Block outline and ground water: Central Ground Water Board, Dynamic Ground Water Resources of India 2025, via India-WRIS.'
  } else if (layerId === 'ctx-healthcounts-fill') {
    eyebrow = 'Government health centres \u00B7 31 March 2025'
    title = String(props.name || 'District')
    // [field, label, listed even when it is none]
    const counts: [string, string, boolean][] = [['sc_rural', 'Sub-centres, rural', true], ['sc_urban', 'Sub-centres, urban', true],
      ['phc_rural', 'Primary health centres, rural', true], ['phc_urban', 'Primary health centres, urban', true],
      ['chc_rural', 'Community health centres, rural', true], ['chc_urban', 'Community health centres, urban', true],
      ['sdh', 'Sub-divisional hospitals', true], ['sdh_college', 'Sub-divisional hospitals working as medical colleges', false],
      ['dh', 'District hospitals', true], ['dh_college', 'District hospitals working as medical colleges', false],
      ['college', 'Standalone medical colleges', false]]
    for (const [key, label, always] of counts) if (always || Number(props[key]) > 0) rows.push([label, Number(props[key]).toLocaleString('en-IN')])
    note = 'Facilities the report counts as functioning. A count says nothing of how well a centre is staffed or equipped, or how far it is to reach.'
    source = 'Ministry of Health and Family Welfare, Health Dynamics of India 2024-25, district table (as on 31 March 2025).'
  } else if (layerId === 'ctx-population') {
    eyebrow = 'District \u00B7 population density'
    title = String(props.name || 'District')
    rows.push(['Population (2011)', Number(props.pop2011).toLocaleString('en-IN')])
    rows.push(['Density (2011)', `${Number(props.density2011).toLocaleString('en-IN', { maximumFractionDigits: 0 })} people per km\u00B2`])
    // Jharkhand's density is worked out on Survey of India areas; Odisha's is the Census's own published figure
    const published = MAP_STATE.slug === 'odisha'
    note = `Census of India 2011, the latest census: today\u2019s population is higher. ${published ? 'Density as published in the Census.' : 'Density is the district total divided by its Survey of India area.'}`
    source = published
      ? 'Census of India 2011, Table A-01 (Registrar General and Census Commissioner).'
      : 'Census of India 2011, Table A-02 (Registrar General and Census Commissioner); area from the Forest Survey of India, State of Forest Report 2023.'
  } else if (layerId === 'ctx-coalmines') {
    const mt = (v: unknown) => (v == null || v === '' ? null : `${Number(v).toLocaleString('en-IN', { maximumFractionDigits: 3 })} million tonnes`)
    eyebrow = `Coal mine · ${props.status ?? ''}${props.status_detail && props.status === 'Closed' ? ` (${props.status_detail})` : ''}`
    title = String(props.name || 'Coal mine')
    rows.push(['Owner', props.owner ? String(props.owner) : 'not listed'])
    if (mt(props.capacity_mtpa)) rows.push(['Capacity', `${mt(props.capacity_mtpa)} a year`])
    if (mt(props.output_mt)) rows.push(['Output', `${mt(props.output_mt)}${props.output_year ? ` (${props.output_year})` : ''}`])
    const how = [props.mine_type, props.method].filter(Boolean).join(', ')
    if (how) rows.push(['Mine type', how])
    if (props.coalfield) rows.push(['Coalfield', String(props.coalfield)])
    if (props.grade) rows.push(['Coal grade', String(props.grade)])
    if (props.opened) rows.push(['Opened', String(props.opened)])
    if (props.workforce) rows.push(['Workforce', Number(props.workforce).toLocaleString('en-IN')])
    if (props.expansion_mtpa) rows.push(['Expansion', `to ${mt(props.expansion_mtpa)} a year${props.expansion_status ? ` (${String(props.expansion_status).toLowerCase()})` : ''}`])
    if (district) rows.push(['District', district])
    note = `Location rated ${String(props.accuracy ?? 'unknown').toLowerCase()} by Global Energy Monitor. Mines of 1 million tonnes a year or more, and some smaller ones; not a complete list.`
    source = `Global Energy Monitor, Global Coal Mine Tracker, August 2026 release (CC BY 4.0); mine ${props.id ?? ''}.`
  } else if (layerId === 'ctx-cementplants') {
    const mt = (v: unknown) => (v == null || v === '' ? null : `${Number(v).toLocaleString('en-IN', { maximumFractionDigits: 2 })} million tonnes`)
    eyebrow = `Cement plant \u00B7 ${props.type === 'integrated' ? 'with kiln' : 'grinding'} \u00B7 ${props.status ?? ''}`
    title = String(props.name || 'Cement plant')
    rows.push(['Owner', props.owner ? String(props.owner) : 'not listed'])
    if (mt(props.cement_mt)) rows.push(['Cement capacity', `${mt(props.cement_mt)} a year`])
    if (mt(props.clinker_mt)) rows.push(['Clinker capacity', `${mt(props.clinker_mt)} a year`])
    if (props.kilns) rows.push(['Kilns', String(props.kilns)])
    if (mt(props.output_mt)) rows.push(['Cement made 2024-25', mt(props.output_mt) ?? ''])
    if (props.opened) rows.push(['Opened', String(props.opened)])
    if (props.place) rows.push(['Place', String(props.place)])
    if (district) rows.push(['District', district])
    note = props.type === 'integrated' ? 'Location rated exact by Global Energy Monitor. This plant burns limestone and fuel in a kiln to make clinker, then grinds it. Capacities, not output or emissions.' : 'Location rated exact by Global Energy Monitor. A grinding plant mixes and grinds clinker made elsewhere; its main air issue is dust. Capacities, not output or emissions.'
    source = `Global Energy Monitor, Global Cement and Concrete Tracker, July 2026 (V1) release (CC BY 4.0); plant ${props.id ?? ''}.`
  } else if (layerId === 'ctx-renewables') {
    eyebrow = `${props.kind === 'hydro' ? 'Hydro' : 'Solar'} plant \u00B7 ${props.status ?? ''}`
    title = String(props.name || 'Power plant')
    if (props.mw != null) rows.push(['Capacity', `${Number(props.mw).toLocaleString('en-IN', { maximumFractionDigits: 1 })} MW`])
    if (props.owner) rows.push(['Owner', String(props.owner)])
    if (props.operator && props.operator !== props.owner) rows.push(['Operator', String(props.operator)])
    if (props.river) rows.push(['River', String(props.river)])
    if (props.opened) rows.push(['Started', String(props.opened)])
    if (district) rows.push(['District', district])
    note = 'Location rated exact by Global Energy Monitor. Utility-scale plants only; projects placed only approximately are not drawn, so the list is incomplete.'
    source = `Global Energy Monitor, Global Integrated Power Tracker, September 2026 release (CC BY 4.0); location ${props.id ?? ''}.`
  } else if (layerId === 'ctx-steelplants') {
    const mt = (v: unknown) => (v == null || v === '' ? null : `${(Number(v) / 1000).toLocaleString('en-IN', { maximumFractionDigits: 2 })} million tonnes`)
    eyebrow = `Steel plant \u00B7 ${props.status ?? ''}`
    title = String(props.name || 'Steel plant')
    rows.push(['Owner', props.owner ? String(props.owner) : 'not listed'])
    if (props.parent) rows.push(['Parent', String(props.parent)])
    if (props.equipment) rows.push([props.status === 'Planned' ? 'Planned equipment' : 'Furnaces', String(props.equipment)])
    const unit = props.status === 'Planned' ? ' planned' : ''
    if (mt(props.crude_steel_ttpa)) rows.push(['Crude steel capacity', `${mt(props.crude_steel_ttpa)} a year${unit}`])
    if (mt(props.iron_ttpa)) rows.push(['Iron capacity', `${mt(props.iron_ttpa)} a year${unit}`])
    if (mt(props.coking_ttpa)) rows.push(['Coke oven capacity', `${mt(props.coking_ttpa)} a year`])
    if (mt(props.sinter_ttpa)) rows.push(['Sinter plant capacity', `${mt(props.sinter_ttpa)} a year`])
    if (mt(props.pellet_ttpa)) rows.push(['Pellet plant capacity', `${mt(props.pellet_ttpa)} a year`])
    if (mt(props.planned_crude_ttpa)) rows.push(['Planned extra steel capacity', `${mt(props.planned_crude_ttpa)} a year`])
    if (props.workforce) rows.push(['Workforce', Number(props.workforce).toLocaleString('en-IN')])
    if (props.opened) rows.push(['Opened', String(props.opened)])
    if (props.place) rows.push(['Place', String(props.place)])
    if (district) rows.push(['District', district])
    note = 'Location rated exact by Global Energy Monitor. Figures are design capacities, not output or emissions; a blank means the tracker has no figure. Coke, sinter and furnaces are the main air pollution sources of a steel works.'
    source = `Global Energy Monitor, Global Iron and Steel Tracker, September 2026 (V1) release (CC BY 4.0); plant ${props.id ?? ''}.`
  } else if (layerId === 'ctx-ironmines') {
    const kt = (v: unknown) => (v == null || v === '' ? null : `${(Number(v) / 1000).toLocaleString('en-IN', { maximumFractionDigits: 2 })} million tonnes`)
    eyebrow = `Iron ore mine \u00B7 ${props.status ?? ''}`
    title = String(props.name || 'Iron ore mine')
    rows.push(['Owner', props.owner ? String(props.owner) : 'not listed'])
    if (props.parent && props.parent !== props.owner) rows.push(['Parent', String(props.parent)])
    if (kt(props.capacity_ttpa)) rows.push(['Design capacity', `${kt(props.capacity_ttpa)} a year`])
    if (kt(props.output_ttpa)) rows.push(['Output', `${kt(props.output_ttpa)}${props.output_year ? ` (${props.output_year})` : ''}`])
    if (kt(props.reserves_kt)) rows.push(['Reserves (proven and probable)', kt(props.reserves_kt) ?? ''])
    if (props.opened) rows.push(['Opened', String(props.opened)])
    if (props.place) rows.push(['Place', String(props.place)])
    if (district) rows.push(['District', district])
    note = 'Location rated exact by Global Energy Monitor. Design capacity is the most the mine is built to produce; actual output can differ. Blank where the tracker has no figure.'
    source = `Global Energy Monitor, Global Iron Ore Mines Tracker, September 2026 (V1) release (CC BY 4.0); asset ${props.id ?? ''}.`
  } else if (layerId === 'ctx-coalplants') {
    const mw = (v: unknown) => (v == null || v === '' ? null : `${Number(v).toLocaleString('en-IN', { maximumFractionDigits: 1 })} MW`)
    eyebrow = `Coal power plant · ${String(props.status ?? '').replace(/^./, (c) => c.toUpperCase())}`
    title = String(props.name || 'Coal power plant')
    rows.push(['Owner', props.owner ? String(props.owner) : 'not listed'])
    if (props.parent) rows.push(['Parent', String(props.parent)])
    if (mw(props.operating_mw)) rows.push(['Operating capacity', mw(props.operating_mw) ?? ''])
    if (mw(props.total_mw) && props.total_mw !== props.operating_mw) rows.push(['All units listed, with retired and planned', mw(props.total_mw) ?? ''])
    if (props.technology) rows.push(['Technology', String(props.technology)])
    if (props.first_start) rows.push(['First unit started', String(props.first_start)])
    const src = [props.coal_source, props.minemouth === 'yes' ? 'mine-mouth plant' : ''].filter(Boolean).join(', ')
    if (src) rows.push(['Coal source', src + (props.coal_type ? ` (${props.coal_type})` : '')])
    if (props.coal_source_notes && props.coal_source_notes !== props.coal_source) rows.push(['Coal source notes', String(props.coal_source_notes)])
    if (props.captive) rows.push(['Captive use', String(props.captive)])
    if (props.location) rows.push(['Location', String(props.location)])
    if (district) rows.push(['District', district])
    if (props.annual_co2_mt != null && props.annual_co2_mt !== '') rows.push(['Annual CO\u2082 (GEM estimate)', `${Number(props.annual_co2_mt).toLocaleString('en-IN', { maximumFractionDigits: 2 })} million tonnes`])
    if (props.capacity_factor != null && props.capacity_factor !== '') rows.push(['Share of capacity used in a year (GEM estimate)', `${Math.round(Number(props.capacity_factor) * 100)}%`])
    note = `${String(props.units ?? '')}${props.units ? '\n' : ''}CO\u2082 and capacity factor are Global Energy Monitor estimates from capacity and a standard heat rate, not measured output. Flue gas controls and stack emissions are not in this tracker.`
    source = `Global Energy Monitor, Global Coal Plant Tracker, July 2026 release (CC BY 4.0); plant ${props.id ?? ''}.`
  } else if (OUTLINE_SITE_LAYER[layerId] && mines.length > 1 && /coal(outlines|boundaries)|ironoutlines/.test(layerId)) {
    const coal = layerId !== 'ctx-ironoutlines-fill'
    eyebrow = coal ? 'Coal workings' : 'Iron ore workings'
    title = `${mines.length} mines placed here`
    for (const m of mines) {
      const size = coal ? (m.capacity_mtpa ? `, ${Number(m.capacity_mtpa).toLocaleString('en-IN')} million tonnes a year` : '') : m.capacity_ttpa ? `, ${(Number(m.capacity_ttpa) / 1000).toLocaleString('en-IN', { maximumFractionDigits: 2 })} million tonnes a year` : ''
      rows.push([String(m.name ?? 'Mine'), `${m.status ?? ''}${size}`])
    }
    if (props.area_km2 != null) rows.push(['Mapped area', `${Number(props.area_km2).toLocaleString('en-IN', { maximumFractionDigits: 2 })} km\u00B2`])
    note = 'Global Energy Monitor places these mines on or beside this outline. It does not say which part of the ground belongs to which mine. Figures are capacities, not output.'
    source = 'Mines: Global Energy Monitor (CC BY 4.0). Outline: Maus et al. 2022 (CC BY-SA 4.0), OpenStreetMap contributors (ODbL) or Global Energy Monitor.'
  } else if (layerId === 'ctx-mining-fill') {
    eyebrow = 'Mine or quarry'
    title = String(props.name || (props.mineral && props.mineral !== 'unknown' ? `${mineralLabel(String(props.mineral))} workings` : 'Mine or quarry'))
    rows.push(['Mineral', props.mineral && props.mineral !== 'unknown' ? `${mineralLabel(String(props.mineral))} (${String(props.mineral_source)})` : 'Not stated in any source'])
    if (props.operator) rows.push(['Operator (OpenStreetMap)', String(props.operator)])
    rows.push(['Mapped area', `${Number(props.area_km2).toLocaleString('en-IN', { maximumFractionDigits: 2 })} km\u00B2`])
    if (props.district) rows.push(['District', String(props.district)])
    rows.push(['Outline from', String(props.seen_in)])
    if (props.coal_mine_nearby) rows.push(['Coal mine within 3 km', String(props.coal_mine_nearby)])
    note = 'The outline shows where ground was disturbed by mining or quarrying when it was mapped (satellite imagery of 2019, or OpenStreetMap volunteers). Whether it is still worked, its lease and its output are not in the data.'
    source = String(props.seen_in).includes('satellite') ? 'Maus et al. 2022 (CC BY-SA 4.0), PANGAEA 10.1594/PANGAEA.942325; mineral and names where stated: OpenStreetMap contributors (ODbL), Global Energy Monitor (CC BY 4.0).' : 'OpenStreetMap contributors (ODbL).'
  } else if (layerId === 'ctx-coalboundaries-fill') {
    eyebrow = 'Coal mine boundary'
    title = String(props.name || 'Coal mine')
    if (props.kind) rows.push(['Mining', String(props.kind)])
    if (props.dated) rows.push(['Source dated', String(props.dated)])
    if (district) rows.push(['District', district])
    note = props.note ? String(props.note) : 'Outline as compiled by Global Energy Monitor.'
    source = 'Global Energy Monitor, Coal Mine Boundaries and Methane Sources v1.0.2 (CC BY 4.0).'
  } else if (layerId === 'ctx-planunitoutlines-fill') {
    // the plan rows standing on this works (the map hands a list over as text)
    let listed: { name?: string; product?: string; address?: string }[] = []
    try { const v: unknown = typeof props.units === 'string' ? JSON.parse(props.units) : props.units; if (Array.isArray(v)) listed = v } catch { /* none */ }
    eyebrow = 'Works listed in a clean-air plan'
    title = String(props.name || 'Works')
    for (const u of listed) rows.push([String(u.name ?? '').replace(/^M\/s\.?\s+/i, ''), String(u.product ?? 'product not stated')])
    if (district) rows.push(['District', district])
    note = 'The plan lists these as industrial units; a listing is not a finding about pollution, and the plan is from 2021. The outline is the area mapped in OpenStreetMap, which may hold more than the units listed.'
    source = `${String(props.plan ?? 'JSPCB clean-air action plan')}. Outline: OpenStreetMap contributors (ODbL).`
  } else if (layerId === 'ctx-seismic-fill') {
    eyebrow = 'Earthquake zone'
    title = `Zone ${props.zone}`
    if (props.intensity) rows.push(['Intensity', String(props.intensity)])
    note = 'Zones run from II (lowest) to V (highest). A regional zoning, not a local hazard assessment.'
    source = 'Seismic zones of India, via India-WRIS.'
  } else if (layerId === 'ctx-aquifers-fill') {
    eyebrow = 'Major aquifer'
    title = String(props.aquifer || 'Aquifer')
    if (props.detail && props.detail !== props.aquifer) rows.push(['Type', String(props.detail)])
    note = 'The main aquifer rock type of the area: a generalised map, not a well-level survey.'
    source = 'Central Ground Water Board aquifer map, via India-WRIS.'
  } else if (layerId.startsWith('ctx-fac-')) {
    eyebrow = String(props.type ?? 'Facility')
    // the names were typed by survey staff: when one is only a generic word ("school", "Education", "phc"), show the type instead
    const typed = String(props.name ?? '').trim()
    const generic = typed.length < 4 || /^(school|education|medical|health|hospital|college|high ?school( general)?|primary school|middle school|phc|chc|bank|bus ?stand|fuel ?station|iti|degree college|higher secondary school)$/i.test(typed)
    title = generic ? String(props.type ?? 'Facility') : typed
    if (props.habitation) rows.push(['Habitation', String(props.habitation)])
    if (props.block) rows.push(['Block', String(props.block)])
    if (district) rows.push(['District', district])
    note = 'One of the facilities surveyed for the rural roads programme: not a complete list of facilities. The position is the survey\u2019s.'
    source = `PMGSY Rural Facilities Dataset, Ministry of Rural Development, surveyed ${props.year ?? '2019 to 2021'}.`
  } else if (layerId === 'ctx-waterbodies') {
    eyebrow = 'Water bodies \u00B7 Census of Water Bodies'
    title = `${props.name ?? 'Block'} block`
    if (props.district) rows.push(['District', String(props.district)])
    note = 'Counted by the census (every water body it found), placed in blocks by position: a few beside a border may sit in the neighbouring block. Census positions are too rough to show single ponds.'
    source = 'First Census of Water Bodies (census year 2018-19), Ministry of Jal Shakti, via data.gov.in. Block outlines: India-WRIS.'
  } else if (layerId === 'ctx-airmonitorareas-fill') {
    eyebrow = 'Air monitors \u00B7 manual'
    title = `${String(props.district ?? '')} district`
    rows.push(['Manual stations', String(props.manual ?? '')])
    if (props.sites) rows.push(['Listed at', String(props.sites)])
    note = 'CPCB names the site but publishes no coordinates, and we found none in another public record, so no point is drawn. Manual stations are sampled and reported later, not live. No monitor in this district is in the national real-time feed.'
    source = 'Central Pollution Control Board: manual station list as on 19 Nov 2024; site names from its monitoring data for 2018.'
  } else if (layerId === 'ctx-airmonitors') {
    eyebrow = `Air monitor · ${props.kind === 'manual' ? 'manual' : 'continuous'}`
    title = String(props.label || props.name || 'Air monitor')
    if (props.operator) rows.push(['Run by', String(props.operator)])
    rows.push(['Type', props.kind === 'manual' ? 'Manual: air is sampled and results are reported later, not live' : 'Continuous: meant to give readings through the day'])
    if (props.site && props.site !== props.label) rows.push(['Site as listed', String(props.site)])
    rows.push(['In the national real-time feed', props.feed === true || props.feed === 'true' ? 'Yes' : 'No'])
    rows.push(['Position', String(props.position_basis ?? '')])
    if (district) rows.push(['District', district])
    note = `${String(props.status ?? '')}\nA point shows where a public record puts a monitor. It does not say the monitor works, or what it measures.`
    if (props.openaq_id) {
      // its readings are drawn on this card, so the type, the feed flag and the note about not knowing what it measures are left out
      rows.splice(0, rows.length, ...rows.filter(([k]) => k !== 'Type' && k !== 'In the national real-time feed'))
      note = ''
    }
    source = `${String(props.source ?? '')}${props.source_date ? `, ${String(props.source_date)}` : ''}.`
  } else if (layerId === 'ctx-watertests') {
    eyebrow = 'Tested well · 2024'
    title = String(props.name || 'Well')
    if (props.well) rows.push(['Well', String(props.well)])
    if (district) rows.push(['District', district])
    // the values are drawn, not listed: waterChart, added below the rows
    note = `${WATER_TEST_NOTE} Limits: permissible limits for drinking water, BIS IS 10500.`
    source = 'Central Ground Water Board, Ground Water Quality Year Book of Jharkhand 2024.'
  } else if (layerId === 'ctx-riverquality') {
    const day = new Date(`${String(props.date)}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
    eyebrow = `River reading · ${day}`
    title = String(props.name || 'Station')
    if (props.basin) rows.push(['River basin', String(props.basin)])
    if (district) rows.push(['District', district])
    const readings: [string, string, string][] = [['do', 'Dissolved oxygen', 'mg/L'], ['bod', 'Biochemical oxygen demand (BOD)', 'mg/L'],
      ['ec', 'Conductivity', 'µS/cm'], ['tds', 'Total dissolved solids', 'mg/L'], ['no3', 'Nitrate-nitrogen', 'mg/L'], ['f', 'Fluoride', 'mg/L']]
    if (props.ph != null) rows.push(['Acidity', `pH ${String(props.ph)}`]) // the card sets its labels in capitals, which would spell it PH
    for (const [key, label, unit] of readings) if (props[key] != null) rows.push([label, `${String(props[key])} ${unit}`])
    note = 'The figures are the latest reading of 2025: one sample on one day. The chart has every reading published for the station, so gaps are times with none. Left out as they cannot be right: pH above 14, oxygen above 30 mg/L, dissolved solids higher than the conductivity.'
    if (props.also) note += `\nAlso at this position:\n${String(props.also)}`
    source = 'Central Water Commission readings, published on data.gov.in by the National Water Informatics Centre.'
  } else if (layerId === 'ctx-healthcentres') {
    eyebrow = `${String(props.kind)} · 2016 directory`
    title = String(props.name || 'Health centre')
    if (props.block) rows.push(['Block', String(props.block)])
    if (district) rows.push(['District', district])
    note = 'As listed on 7 October 2016: it may since have moved, closed or changed level. The position is the one given in the directory.'
    source = 'All India Health Centres Directory (Ministry of Health and Family Welfare), via data.gov.in.'
  } else if (layerId === 'ctx-monitors') {
    const label: Record<string, string> = { groundwater_level: 'Ground water level station', water_quality: 'Water quality station', rainfall: 'Rainfall station', reservoir: 'Reservoir station' }
    eyebrow = label[String(props.kind)] ?? 'Monitoring station'
    title = String(props.name || props.code || 'Station')
    if (props.agency) rows.push(['Agency', String(props.agency)])
    if (props.medium) rows.push(['Water', String(props.medium)])
    if (props.block) rows.push(['Block', String(props.block)])
    if (district) rows.push(['District', district])
    note = 'A site registered in India-WRIS. This is a register of sites, not of working monitors: most publish no open readings.'
    source = 'India-WRIS water information system (agency as listed).'
  } else if (layerId === 'ctx-canals-line') {
    eyebrow = String(props.kind || 'Canal')
    title = String(props.name || 'Canal')
    if (props.project) rows.push(['Project', String(props.project)])
    if (district) rows.push(['District', district])
    source = 'India-WRIS (Central Water Commission), water-resource project canals.'
  } else if (layerId === 'ctx-majorrivers-line') {
    eyebrow = 'Major river'
    title = String(props.name || 'River')
    if (props.basin) rows.push(['River basin', `${props.basin}`])
    if (props.sub_basin) rows.push(['Sub-basin', String(props.sub_basin)])
    source = 'India-WRIS (Central Water Commission, Ministry of Jal Shakti).'
  } else if (layerId === 'ctx-protected-fill' && props.category) {
    eyebrow = `${props.category}${props.tiger_reserve === true || props.tiger_reserve === 'true' ? ' · Tiger reserve' : ''}`
    title = String(props.name)
    if (props.year) rows.push(['Notified', String(props.year)])
    if (props.notified_km2 != null && props.notified_km2 !== '') rows.push(['Notified area', `${Number(props.notified_km2).toLocaleString('en-IN')} km²`])
    if (district) rows.push(['District', district])
    note = 'The outline is approximate and can cover more or less than the notified area.'
    source = 'India-WRIS (Central Water Commission): list of wildlife sanctuaries and national parks.'
  } else {
    eyebrow = kind || 'Mapped feature'
    title = String(props.name || kind || 'Mapped feature')
    if (props.name === undefined || props.name === '') rows.push(['Name', 'not mapped'])
    if (props.kind === 'peak' && props.ele) rows.push(['Height as mapped', `${props.ele} m`])
    if (props.kind === 'line' && props.voltage) rows.push(['Voltage as mapped', `${props.voltage} V`])
    if (district) rows.push(['District', district])
    if (basin && (layerId === 'ctx-rivers-line' || layerId === 'ctx-water-fill')) rows.push(['River basin', basin])
    const polygonLayers = ['ctx-protected-fill', 'ctx-water-fill']
    if (polygonLayers.includes(layerId)) note = 'Outline as drawn by volunteers; approximate.'
    source = OSM_SOURCE
  }
  if (outline && outline.osm) {
    const label = outline.osm_name ? `, labelled there \u201c${String(outline.osm_name)}\u201d` : ''
    rows.push(['Outline shown', `${Number(outline.area_km2).toLocaleString('en-IN', { maximumFractionDigits: 2 })} km\u00B2 of ground mapped in OpenStreetMap${label}`])
    note = `${note}\nThe tracker places this plant on or beside the outline; it does not say all of that ground is the plant.`
    source = `${source} Outline: OpenStreetMap contributors (ODbL).`
  } else if (outline) {
    const traced = outline.area_km2 != null
    rows.push(['Outline shown', traced ? `${Number(outline.area_km2).toLocaleString('en-IN', { maximumFractionDigits: 2 })} km\u00B2 of ground, from ${String(outline.seen_in)}` : 'Mine boundary from Global Energy Monitor'])
    note = `${note}\nThe tracker places this mine on or beside the outline; it does not say the whole outline is this mine.`
    source = traced ? `${source} Outline: ${String(outline.seen_in).includes('satellite') ? 'Maus et al. 2022 (CC BY-SA 4.0), OpenStreetMap contributors (ODbL)' : 'OpenStreetMap contributors (ODbL)'}.` : source
  }
  if (variant === 'card') return cardNode(el, { eyebrow, title, rows, note, source, layerId, props })
  const e = document.createElement('p')
  e.className = 'pr-5 text-[10px] font-medium uppercase tracking-wider text-slate-400'
  e.textContent = eyebrow
  const t = document.createElement('p')
  t.className = 'mt-0.5 pr-5 text-sm font-semibold leading-snug text-slate-900'
  t.textContent = title
  el.append(e, t)
  const learn = learnFor(layerId, props)
  if (learn) {
    learn.classList.add('mt-1.5')
    el.appendChild(learn)
  }
  if (rows.length) {
    const dl = document.createElement('dl')
    dl.className = 'mt-1.5 space-y-0.5'
    for (const [k, v] of rows) {
      const r = document.createElement('div')
      r.className = 'flex items-baseline justify-between gap-3'
      const dt = document.createElement('dt')
      dt.className = 'text-slate-500'
      dt.textContent = k
      const dd = document.createElement('dd')
      dd.className = 'text-right font-medium text-slate-900'
      dd.textContent = v
      r.append(dt, dd)
      dl.appendChild(r)
    }
    el.appendChild(dl)
  }
  if (layerId === 'ctx-waterbodies') {
    const slot = document.createElement('div')
    slot.dataset.waterbodyBlock = blockKey(props.district, props.name)
    el.appendChild(slot)
  }
  if (layerId === 'ctx-riverquality') {
    const slot = document.createElement('div')
    slot.className = 'mt-2'
    slot.dataset.riverHistory = historyNames(props)
    el.appendChild(slot)
  }
  if (layerId === 'ctx-watertests') {
    const chart = document.createElement('div')
    chart.className = 'mt-2'
    chart.appendChild(waterChart(props))
    el.appendChild(chart)
  }
  const people = casteTribeSlot(layerId, props)
  if (people) {
    const slot = document.createElement('div')
    slot.dataset.casteTribe = people
    slot.dataset.population = String(props.pop ?? '')
    el.appendChild(slot)
  }
  if (layerId === 'ctx-places-village') {
    const slot = document.createElement('div')
    slot.dataset.villageDetails = String(props.code ?? '')
    el.appendChild(slot)
  }
  if (layerId === 'ctx-airmonitors' && props.openaq_id) {
    const slot = document.createElement('div')
    slot.dataset.stationCheck = String(props.openaq_id)
    el.appendChild(slot)
  }
  if (note) {
    const n = document.createElement('p')
    n.className = 'mt-1.5 whitespace-pre-line text-[11px] leading-snug text-slate-500'
    n.textContent = note
    el.appendChild(n)
  }
  const f = document.createElement('p')
  f.className = 'mt-2 border-t border-slate-200/80 pt-1.5 text-[10px] leading-snug text-slate-400'
  f.textContent = source
  el.appendChild(f)
  return el
}
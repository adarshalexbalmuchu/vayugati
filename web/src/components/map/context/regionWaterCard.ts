import { analyseDownstream, analyseUpstream } from '../../../lib/waterUse'
import { blockCounts, canalsFor, damsFor, fmtKm2 as fmt, groupCrossings, nearestDam, regionGist, type CrossingGroup } from '../../../lib/regionWater'
import { STATION_KINDS } from '../../../lib/regionMeasures'
import { STATION_LABEL } from '../../../lib/regionMeasureText'
import { WATER_TEST_COLORS } from '../../../lib/contextLayers'
import type { RegionWaterResult } from '../waterTool'
import type { RegionBundle } from './regionWaterData'
import { downstreamSummary, el, km, renderDownstream, renderUpstream } from './waterUseCard'
import { AMBER, NEUTRAL, bars, figures, flowDiagram, fold, notes, section, stack, table, type Band } from './waterViz'

/**
 * The card for "where this area's water comes from", built to be read at a glance: three figures, a drawing of the streams that come in and go out,
 * bars for the dams and canals, one stacked bar for each of ground water and land cover, and charts for what is measured on the land. The long
 * explanations are in one closed note at the end. A terrain-based estimate; says what is mapped, not how much water arrives. Pure DOM: the numbers
 * come from lib/hydro.ts, lib/regionWater.ts and lib/waterUse.ts.
 */

const ENDING: Record<RegionWaterResult['exitPaths'][number]['end'], (len: string) => string> = {
  'leaves-state': (l) => `${l} km, then it leaves Jharkhand`,
  sink: (l) => `${l} km, to a low point with no outlet in the data`,
  edge: (l) => `${l} km, to the edge of the mapped area`,
  limit: (l) => `${l} km (path cut short)`,
}

/** The colours of the ground water legend on the map. */
const GW_COLOUR: Record<string, string> = { safe: '#7CC576', 'semi-critical': '#F2D45C', critical: '#F29B4B', 'over-exploited': '#D9534F', saline: '#8EC9E8', 'not assessed': '#BDBDBD' }
const BANDS = 7

const toBands = (g: CrossingGroup[]): { bands: Band[]; hidden: number } => {
  const named = g.filter((x) => x.river != null)
  const bands: Band[] = named.slice(0, BANDS).map((x) => ({ name: x.river as string, km2: x.maxKm2 }))
  const small = g.find((x) => x.river == null)
  if (small) bands.push({ name: `${small.count} smaller ${small.count === 1 ? 'stream' : 'streams'}`, km2: small.maxKm2, shown: `largest ${fmt(small.maxKm2)} km²` })
  return { bands, hidden: Math.max(0, named.length - BANDS) }
}

const caption = (text: string) => el('p', 'mt-2 text-[11px] font-medium text-slate-700', text)

export function renderRegionWater(into: HTMLElement, r: RegionWaterResult, bundle: RegionBundle): void {
  const { data, canals, extras } = bundle
  const inG = groupCrossings(r.entries)
  const outG = groupCrossings(r.exits)

  // ---- at a glance
  into.append(el('p', 'mb-0.5 pr-12 text-[10px] font-semibold uppercase tracking-widest text-slate-500', 'Where this area’s water comes from'))
  into.append(el('p', 'pr-12 text-base font-semibold leading-snug text-slate-900', r.name))
  if (!inG.length) into.append(el('p', 'mt-1 text-xs leading-snug text-slate-700', regionGist(r.name, r.inflowKm2, r.areaIsLowerBound, r.entries, r.exits)))
  const major = (g: CrossingGroup[]) => g.filter((x) => x.river != null).length
  into.append(figures([
    { value: `${fmt(r.regionKm2)} km²`, label: 'Land in the area' },
    { value: inG.length ? `${r.areaIsLowerBound ? 'at least ' : ''}${fmt(r.inflowKm2)} km²` : 'none', label: 'Land that sends water in' },
    { value: `${major(inG)} in · ${major(outG)} out`, label: 'Major rivers' },
  ]))

  // ---- the streams, drawn
  if (inG.length || outG.length) {
    const sec = section('Where water comes in and goes out', 'Band width is the land drained at the largest crossing of that stream, in km². Blue comes in, amber goes out.')
    const i = toBands(inG), o = toBands(outG)
    sec.append(flowDiagram(i.bands, o.bands, r.name))
    sec.append(el('p', 'mt-1 text-[11px] text-slate-500', 'On the map and in the 3D model, a blue ring is where a river comes in and an amber ring is where a large river leaves.'))
    if (i.hidden || o.hidden) sec.append(el('p', 'text-[11px] text-slate-500', `The ${i.hidden && o.hidden ? 'smaller of the major rivers' : 'smallest of the major rivers'} are left out of the drawing: ${i.hidden ? `${i.hidden} in` : ''}${i.hidden && o.hidden ? ', ' : ''}${o.hidden ? `${o.hidden} out` : ''}.`))
    into.append(sec)
  }

  // ---- large dams
  {
    const dams = damsFor(data.dams, r.inRegion, r.inInflow)
    const sec = section('Large dams')
    if (!dams.length) sec.append(el('p', 'mt-1 text-[11px] text-slate-600', 'No large dam from the National Register of Large Dams stands in the area or on the land above it.'))
    else {
      const max = Math.max(1, ...dams.map((d) => d.storageMcm ?? 0))
      const rows = (where: 'inside' | 'upstream') => dams.filter((d) => d.where === where).sort((a, b) => (b.storageMcm ?? -1) - (a.storageMcm ?? -1)).map((d) => ({
        name: d.name,
        value: d.storageMcm,
        shown: d.storageMcm != null ? `${fmt(d.storageMcm)} million m³` : 'storage not published',
        sub: [d.river ? `on ${d.river}` : null, extras.damCatch.has(d.name) ? `land draining to it about ${fmt(extras.damCatch.get(d.name)!.areaKm2)} km² (modelled)` : null, d.heightM != null ? `${fmt(d.heightM)} m high` : null, d.year ? `built ${d.year}` : null, d.purpose].filter(Boolean).join(', '),
        color: NEUTRAL,
      }))
      for (const [title, where] of [['Large dams in the area', 'inside'], ['Large dams on the land above it', 'upstream']] as const) {
        const list = rows(where)
        if (!list.length) continue
        sec.append(caption(title), bars(list, { max, limit: 5, more: (n) => `and ${n} more` }))
      }
      sec.append(el('p', 'mt-1 text-[10px] text-slate-400', 'Bar: water stored when full.'))
    }
    into.append(sec)
  }

  // ---- canals
  if (canals) {
    const hits = canalsFor(canals, r.inRegion, r.inInflow)
    const projects = new Map<string, { inside: number; upstream: number; kinds: Set<string> }>()
    for (const c of hits) {
      const p = projects.get(c.project || 'Project not named') ?? { inside: 0, upstream: 0, kinds: new Set<string>() }
      p[c.where] += 1
      if (c.kind) p.kinds.add(c.kind)
      projects.set(c.project || 'Project not named', p)
    }
    into.append(fold('Canals mapped in the area or above it', projects.size ? `${projects.size} projects` : null, (body) => {
      if (!projects.size) { body.append(el('p', 'text-[11px] text-slate-600', 'No canal on the India-WRIS map runs in the area or on the land above it.')); return }
      const rows = [...projects.entries()].sort((a, b) => (b[1].inside + b[1].upstream) - (a[1].inside + a[1].upstream)).map(([name, p]) => ({
        name, value: p.inside + p.upstream, shown: `${p.inside ? `${p.inside} in the area` : ''}${p.inside && p.upstream ? ', ' : ''}${p.upstream ? `${p.upstream} on the land above` : ''}`,
        sub: p.kinds.size ? [...p.kinds].join(', ') : undefined, color: NEUTRAL,
      }))
      body.append(bars(rows, { limit: 5, more: (n) => `and ${n} more projects` }))
    }))
  }

  // ---- basins, ground water and land
  {
    const sec = section('Basins, ground water and land', 'Which river basins and ground water blocks the area and the land above it touch, and what covers the land.')
    const lines = (title: string, list: string[]) => { if (!list.length) return; sec.append(caption(title)); list.forEach((b) => sec.append(el('p', 'text-xs leading-snug text-slate-900', b))) }
    lines('River basins of the area', extras.basins.area)
    if (inG.length) lines('River basins of the land above', extras.basins.inflow.filter((b) => !extras.basins.area.includes(b)))
    const blockBar = (title: string, list: typeof extras.blocks.area) => {
      if (!list.length) return
      sec.append(caption(title), stack(blockCounts(list).map((c) => ({ label: c.cls.toLowerCase(), value: c.n, shown: String(c.n), color: GW_COLOUR[c.cls.toLowerCase()] ?? '#BDBDBD' }))))
    }
    blockBar('Ground water blocks the area touches', extras.blocks.area)
    if (inG.length) blockBar('Blocks on the land above', extras.blocks.inflow.filter((b) => !extras.blocks.area.some((x) => x.name === b.name && x.district === b.district)))
    const worst = [...extras.blocks.area, ...extras.blocks.inflow].filter((b) => b.gwClass === 'Over-exploited').filter((b, i, all) => all.findIndex((x) => x.name === b.name && x.district === b.district) === i)
    if (worst.length) sec.append(el('p', 'mt-1 text-[11px] leading-snug text-slate-600', `Rated over-exploited: ${worst.slice(0, 6).map((b) => `${b.name}${b.district ? ` (${b.district})` : ''}`).join(', ')}${worst.length > 6 ? ` and ${worst.length - 6} more` : ''}.`))
    const cover = (title: string, parts: { label: string; color: string; pct: number }[] | null) => {
      if (!parts || !parts.length) return
      sec.append(caption(title), stack(parts.map((p) => ({ label: p.label, value: p.pct, shown: `${p.pct}%`, color: p.color }))))
    }
    cover('Land cover of the area (estimate)', extras.landcover.area)
    if (inG.length) cover('Land cover of the land above (estimate)', extras.landcover.inflow)
    into.append(sec)
  }

  // ---- what is measured on the land
  const ms = extras.measures
  into.append(fold('Measured and reported on this land', null, (body) => {
    body.append(el('p', 'mb-1 text-[11px] leading-snug text-slate-500', 'Counts of published records: monitoring stations, wells tested, the drinking water villages list, and river stretches listed as polluted.'))
    // stations: one table, the area and the land above side by side
    const kinds = STATION_KINDS.filter((k) => ms.area.stations[k] > 0 || (ms.inflow?.stations[k] ?? 0) > 0)
    if (kinds.length) {
      const head = ms.inflow ? ['', 'In the area', 'On the land above'] : ['', 'In the area']
      body.append(caption('Monitoring stations'), table(head, kinds.map((k) => [STATION_LABEL[k], String(ms.area.stations[k]), ...(ms.inflow ? [String(ms.inflow.stations[k])] : [])])))
    }
    const wells = (title: string, m: typeof ms.area | null) => {
      if (!m || m.wells.tested === 0) return
      body.append(caption(title), bars([
        { name: 'Fluoride over the limit (1.5 mg/l)', value: m.wells.overFluoride, shown: `${m.wells.overFluoride} of ${m.wells.tested}`, color: WATER_TEST_COLORS.fluoride },
        { name: 'Nitrate over the limit (45 mg/l)', value: m.wells.overNitrate, shown: `${m.wells.overNitrate} of ${m.wells.tested}`, color: WATER_TEST_COLORS.nitrate },
      ], { max: m.wells.tested }))
    }
    wells('Wells tested in the area (2024)', ms.area)
    wells('Wells tested on the land above (2024)', ms.inflow)
    const vill = (title: string, m: typeof ms.area | null) => {
      if (!m || m.villages.recorded === 0) return
      const rows = extras.villageSources.map((name, i) => ({ name, value: m.villages.counts[i], shown: `${m.villages.counts[i].toLocaleString('en-IN')} of ${m.villages.recorded.toLocaleString('en-IN')}`, color: NEUTRAL })).filter((x) => x.value > 0).sort((a, b) => b.value - a.value)
      body.append(caption(title), bars(rows, { max: m.villages.recorded, limit: 5, more: (n) => `and ${n} more` }))
    }
    vill('Drinking water sources villages list in the area', ms.area)
    vill('Drinking water sources villages list on the land above', ms.inflow)
    const bad = (title: string, list: typeof extras.polluted.area) => {
      if (!list.length) return
      body.append(caption(title), bars(list.map((x) => ({ name: x.river, value: x.bodMax, shown: `${x.bodMax} mg/l · priority ${x.priority}`, sub: x.stretch, color: '#D9534F' })), { max: Math.max(...list.map((x) => x.bodMax), 6), mark: { at: 3, label: 'criterion' } }))
    }
    bad('Rivers of the area with a polluted stretch listed by CPCB', extras.polluted.area)
    bad('Rivers of the land above with a polluted stretch listed by CPCB', extras.polluted.inflow.filter((x) => !extras.polluted.area.some((y) => y.river === x.river)))
    if (extras.polluted.area.length || extras.polluted.inflow.length) body.append(el('p', 'mt-0.5 text-[10px] text-slate-400', 'Dashed line: the 3 mg/l BOD criterion.'))
  }))

  // ---- what lies on the land that sends water in
  if (inG.length) {
    into.append(fold('Upstream: what drains into this area', null, (body) => {
      renderUpstream(body, analyseUpstream(r.inInflow, data, { areaKm2: r.inflowKm2, lowerBound: r.areaIsLowerBound }), 'area', false)
    }))
  }

  // ---- what the water passes on the way out, for the largest streams that leave
  if (r.exitPaths.length) {
    const out = section('Where the water goes from here', `The largest ${r.exitPaths.length === 1 ? 'stream' : `${r.exitPaths.length} streams`} that leave the area, followed downstream (the blue-edged lines on the map).`)
    for (const p of r.exitPaths) {
      const down = analyseDownstream(p.path, data)
      const box = el('div', 'mt-1.5 border-l-2 pl-2')
      box.style.borderColor = AMBER
      box.append(el('p', 'text-xs font-semibold text-slate-900', p.exit.river ?? 'A stream (not one of the major rivers)'))
      const last = p.path[p.path.length - 1]
      const reservoir = p.end === 'sink' && last ? nearestDam(data.dams, last[0], last[1], 5) : null
      const ending = reservoir ? `${km(p.lengthKm)} km, to the ${reservoir} reservoir, where the model stops (it does not follow water through a dam)` : ENDING[p.end](km(p.lengthKm))
      box.append(el('p', 'text-[11px] leading-snug text-slate-600', downstreamSummary(ending, down).replace('Water that falls here runs', 'Its water runs')))
      const det = el('details', 'mt-0.5')
      det.append(el('summary', 'cursor-pointer text-[11px] text-slate-500 underline decoration-slate-300 underline-offset-2', 'Everything mapped along it'))
      const inner = el('div', 'mt-1')
      renderDownstream(inner, down)
      det.append(inner)
      box.append(det)
      out.append(box)
    }
    into.append(out)
  }

  // ---- the fine print, shut
  into.append(notes('How this is worked out, and the sources', [
    'A river that runs along the border crosses it many times; the drawing shows the largest crossing.',
    'Storage, height, year and owner as published in the National Register of Large Dams (CWC). The land draining to a dam is the grid’s estimate, shown only where the dam sits on its own mapped river. The model does not know how a dam is run: what it releases, or holds back, is not shown.',
    ...(canals ? ['India-WRIS canal map, counted by named canal. The model does not route water through canals: it shows where canals are, not where they take water from or put it back.'] : []),
    'Basins: India-WRIS. Blocks and their ratings: Central Ground Water Board, 2025; a block is counted if any part of it lies in the area or on the land above (sampled about every 700 m). Land cover: ESA WorldCover 2021, our count from the map’s land cover picture, an estimate. Ground water is not part of the surface-flow estimate.',
    'These layers cover Jharkhand only, so for the land above they count only its part inside the state. Stations: India-WRIS listing (the number of stations, not how well they report). Wells: Central Ground Water Board, Ground Water Quality Year Book of Jharkhand 2024; a sample of wells against the BIS IS 10500 limits, fluoride 1.5 and nitrate 45 mg/l, counted if any of its tests was over. Villages: Census of India 2011 village directory, counted from the sources each village lists (a village can list several). Polluted stretches: Central Pollution Control Board, September 2025, from the monitoring of 2022 and 2023; BOD over 3 mg/l, priority III worst to V; a river that is not listed was within the limit at the points monitored or was not monitored, and rivers the map does not hold are not checked.',
    ...(r.soneBasin ? ['The Sone’s whole basin is published as 70,228 km² (Bihar Water Resources Department, from a 1994 irrigation commission report). The terrain grid finds clearly less of it, so for water that comes in by the Sone the land counted is a minimum, and the Sone’s share is probably larger than shown.'] : []),
    `A terrain-based estimate from FABDEM (about 90 m), not a measurement. It follows where the land slopes and counts only streams draining 10 km² or more; it does not know about pumping, drains, canals or how dams are run. River names are India-WRIS. ${r.areaIsLowerBound && !r.soneBasin ? 'The land above the area runs off the edge of the mapped box, so the area counted is a minimum. ' : ''}Streams are placed on a 90 m grid, so where they cross the border can be off by a cell or two.`,
  ]))
}

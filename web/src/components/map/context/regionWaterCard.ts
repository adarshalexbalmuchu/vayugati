import { analyseDownstream, analyseUpstream } from '../../../lib/waterUse'
import { blockCounts, canalsFor, damsFor, fmtKm2 as fmt, groupCrossings, nearestDam, regionGist, type CrossingGroup } from '../../../lib/regionWater'
import { STATION_KINDS } from '../../../lib/regionMeasures'
import { stationText, stretchText, villageSourcesText, wellsText } from '../../../lib/regionMeasureText'
import type { RegionWaterResult } from '../waterTool'
import type { RegionBundle } from './regionWaterData'
import { downstreamSummary, el, group, heading, km, people, renderDownstream, renderUpstream } from './waterUseCard'

/**
 * The card for "where this area's water comes from": the streams that bring water in and take it out, the land that sends it,
 * the large dams and canals mapped in and above the area, what lies on that land, and what the water passes on the way out.
 * A terrain-based estimate; says what is mapped, not how much water arrives. Pure DOM: the numbers come from lib/hydro.ts, lib/regionWater.ts and lib/waterUse.ts.
 */

const ENDING: Record<RegionWaterResult['exitPaths'][number]['end'], (len: string) => string> = {
  'leaves-state': (l) => `${l} km, then it leaves Jharkhand`,
  sink: (l) => `${l} km, to a low point with no outlet in the data`,
  edge: (l) => `${l} km, to the edge of the mapped area`,
  limit: (l) => `${l} km (path cut short)`,
}

function row(k: string, v: string): HTMLElement {
  const d = el('div', 'flex items-baseline justify-between gap-3 py-0.5')
  d.append(el('span', 'shrink-0 text-slate-500', k), el('span', 'text-right font-medium text-slate-900', v))
  return d
}

export function renderRegionWater(into: HTMLElement, r: RegionWaterResult, bundle: RegionBundle): void {
  const { data, canals, extras } = bundle
  into.append(el('p', 'mb-1 pr-12 text-[10px] font-semibold uppercase tracking-widest text-slate-500', 'Where this area’s water comes from'))
  const inG = groupCrossings(r.entries)
  const outG = groupCrossings(r.exits)
  const gist = regionGist(r.name, r.inflowKm2, r.areaIsLowerBound, r.entries, r.exits)
  into.append(el('p', 'mb-1.5 text-xs leading-snug text-slate-700', gist))
  into.append(row('Land in the area', `${fmt(r.regionKm2)} km²`))
  into.append(row('Land outside it that sends water in', inG.length ? `${r.areaIsLowerBound ? 'at least ' : ''}${fmt(r.inflowKm2)} km²` : 'none counted'))

  const crossRows = (g: CrossingGroup[], verb: string) => g.map((e) => ({
    name: e.river ?? `${people(e.count)} smaller ${e.count === 1 ? 'stream' : 'streams'}`,
    detail: `${e.river != null && e.count > 1 ? `${e.count > 3 ? 'runs along or across the border in several places' : `crosses the border ${e.count} times`}; ` : ''}${e.river == null ? 'the largest' : 'up to'} about ${fmt(e.maxKm2)} km² drained ${verb}`,
  }))
  const gIn = group('Where water comes in', crossRows(inG, 'where it enters'), (n) => `and ${n} more`)
  if (gIn) into.append(gIn)
  const gOut = group('Where water goes out', crossRows(outG, 'as it leaves'), (n) => `and ${n} more`)
  if (gOut) into.append(gOut)

  // Dams and canals mapped in the area and on the land above it
  const dams = damsFor(data.dams, r.inRegion, r.inInflow)
  const damRows = (where: 'inside' | 'upstream') => dams.filter((d) => d.where === where).map((d) => ({
    name: d.name,
    detail: [d.river ? `on ${d.river}` : null, extras.damCatch.has(d.name) ? `land draining to it about ${fmt(extras.damCatch.get(d.name)!.areaKm2)} km² (modelled)` : null, d.storageMcm != null ? `${fmt(d.storageMcm)} million m³ stored when full` : null, d.heightM != null ? `${fmt(d.heightM)} m high` : null, d.year ? `built ${d.year}` : null, d.purpose, d.owner].filter(Boolean).join(', '),
  }))
  const dIn = group('Large dams in the area', damRows('inside'), (n) => `and ${n} more`)
  const dUp = group('Large dams on the land above it', damRows('upstream'), (n) => `and ${n} more`)
  if (dIn) into.append(dIn)
  if (dUp) into.append(dUp)
  if (!dIn && !dUp) into.append(el('p', 'mt-1.5 text-[11px] text-slate-600', 'No large dam from the National Register of Large Dams stands in the area or on the land above it.'))
  if (dams.length) into.append(el('p', 'mt-0.5 text-[10px] leading-snug text-slate-400', 'Storage, height, year and owner as published in the National Register of Large Dams (CWC). The land draining to a dam is the grid’s estimate, shown only where the dam sits on its own mapped river. The model does not know how a dam is run: what it releases, or holds back, is not shown.'))

  if (canals) {
    const hits = canalsFor(canals, r.inRegion, r.inInflow)
    const projects = new Map<string, { inside: number; upstream: number; kinds: Set<string> }>()
    for (const c of hits) {
      const p = projects.get(c.project || 'Project not named') ?? { inside: 0, upstream: 0, kinds: new Set<string>() }
      p[c.where] += 1
      if (c.kind) p.kinds.add(c.kind)
      projects.set(c.project || 'Project not named', p)
    }
    const g = group('Canals mapped in the area or above it', [...projects.entries()].sort((a, b) => (b[1].inside + b[1].upstream) - (a[1].inside + a[1].upstream)).map(([name, p]) => ({
      name,
      detail: `${p.inside ? `${people(p.inside)} in the area` : ''}${p.inside && p.upstream ? ', ' : ''}${p.upstream ? `${people(p.upstream)} on the land above` : ''}${p.kinds.size ? ` (${[...p.kinds].join(', ')})` : ''}`,
    })), (n) => `and ${n} more projects`)
    if (g) {
      into.append(g)
      into.append(el('p', 'mt-0.5 text-[10px] leading-snug text-slate-400', 'India-WRIS canal map, counted by named canal. The model does not route water through canals: it shows where canals are, not where they take water from or put it back.'))
    } else into.append(el('p', 'mt-1.5 text-[11px] text-slate-600', 'No canal on the India-WRIS map runs in the area or on the land above it.'))
  }

  // River basins, ground water and land cover
  {
    const sec = el('div', 'mt-2 border-t border-slate-200/80 pt-1.5')
    sec.append(heading('Basins, ground water and land', 'Which river basins and ground water blocks the area and the land above it touch, and what covers the land.'))
    const lines = (title: string, list: string[]) => list.length && sec.append(row(title, list.join('; ')))
    lines('River basins of the area', extras.basins.area)
    if (inG.length) lines('River basins of the land above', extras.basins.inflow.filter((b) => !extras.basins.area.includes(b)))
    const blockLine = (title: string, list: typeof extras.blocks.area) => {
      if (!list.length) return
      const counts = blockCounts(list).map((c) => `${c.n} ${c.cls.toLowerCase()}`).join(', ')
      sec.append(row(title, `${list.length} ${list.length === 1 ? 'block' : 'blocks'}: ${counts}`))
    }
    blockLine('Ground water blocks the area touches', extras.blocks.area)
    if (inG.length) blockLine('Blocks on the land above', extras.blocks.inflow.filter((b) => !extras.blocks.area.some((x) => x.name === b.name && x.district === b.district)))
    const worst = [...extras.blocks.area, ...extras.blocks.inflow].filter((b) => b.gwClass === 'Over-exploited').filter((b, i, all) => all.findIndex((x) => x.name === b.name && x.district === b.district) === i)
    if (worst.length) sec.append(el('p', 'mt-0.5 text-[11px] leading-snug text-slate-600', `Rated over-exploited: ${worst.slice(0, 6).map((b) => `${b.name}${b.district ? ` (${b.district})` : ''}`).join(', ')}${worst.length > 6 ? ` and ${worst.length - 6} more` : ''}.`)) 
    const cover = (title: string, parts: { label: string; pct: number }[] | null) => parts && parts.length && sec.append(row(title, parts.slice(0, 4).map((p) => `${p.label} ${p.pct}%`).join(', ')))
    cover('Land cover of the area (estimate)', extras.landcover.area)
    if (inG.length) cover('Land cover of the land above (estimate)', extras.landcover.inflow)
    sec.append(el('p', 'mt-1 text-[10px] leading-snug text-slate-400', 'Basins: India-WRIS. Blocks and their ratings: Central Ground Water Board, 2025; a block is counted if any part of it lies in the area or on the land above (sampled about every 700 m). Land cover: ESA WorldCover 2021, our count from the map’s land cover picture, an estimate. Ground water is not part of the surface-flow estimate.'))
    into.append(sec)
  }

  // What is measured and reported on the land: stations, tested wells, villages' drinking water, polluted river stretches
  {
    const ms = extras.measures
    const sec = el('div', 'mt-2 border-t border-slate-200/80 pt-1.5')
    sec.append(heading('Measured and reported on this land', 'Counts of published records: monitoring stations, wells tested, the drinking water villages list, and river stretches listed as polluted.'))
    const stations = (title: string, m: typeof ms.area | null) => {
      if (!m) return
      const parts = STATION_KINDS.filter((k) => m.stations[k] > 0).map((k) => stationText(k, m.stations[k]))
      sec.append(row(title, parts.length ? parts.join(', ') : 'none listed'))
    }
    stations('Monitoring stations in the area', ms.area)
    stations('Monitoring stations on the land above', ms.inflow)
    const wells = (title: string, m: typeof ms.area | null) => m && m.wells.tested > 0 && sec.append(row(title, wellsText(m.wells)))
    wells('Wells tested in the area (2024)', ms.area)
    wells('Wells tested on the land above (2024)', ms.inflow)
    const vill = (title: string, m: typeof ms.area | null) => m && m.villages.recorded > 0 && sec.append(row(title, villageSourcesText(m.villages, extras.villageSources)))
    vill('Drinking water sources villages list in the area', ms.area)
    vill('Drinking water sources villages list on the land above', ms.inflow)
    const stretches = (title: string, list: typeof extras.polluted.area) => {
      const g = group(title, list.map((x) => ({ name: x.river, detail: stretchText(x) })), (k) => `and ${k} more`)
      if (g) sec.append(g)
    }
    stretches('Rivers of the area with a polluted stretch listed by CPCB', extras.polluted.area)
    stretches('Rivers of the land above with a polluted stretch listed by CPCB', extras.polluted.inflow.filter((x) => !extras.polluted.area.some((y) => y.river === x.river)))
    sec.append(el('p', 'mt-1 text-[10px] leading-snug text-slate-400', 'These layers cover Jharkhand only, so for the land above they count only its part inside the state. Stations: India-WRIS listing (the number of stations, not how well they report). Wells: Central Ground Water Board, Ground Water Quality Year Book of Jharkhand 2024; a sample of wells against the BIS IS 10500 limits, fluoride 1.5 and nitrate 45 mg/l, counted if any of its tests was over. Villages: Census of India 2011 village directory, counted from the sources each village lists (a village can list several). Polluted stretches: Central Pollution Control Board, September 2025, from the monitoring of 2022 and 2023; BOD over 3 mg/l, priority III worst to V; a river that is not listed was within the limit at the points monitored or was not monitored, and rivers the map does not hold are not checked.'))
    into.append(sec)
  }

  // What lies on the land that sends water in
  if (inG.length) {
    const up = el('div', 'mt-2 border-t border-slate-200/80 pt-1.5')
    renderUpstream(up, analyseUpstream(r.inInflow, data, { areaKm2: r.inflowKm2, lowerBound: r.areaIsLowerBound }), 'area')
    into.append(up)
  }

  // What the water passes on the way out, for the largest streams that leave
  if (r.exitPaths.length) {
    const out = el('div', 'mt-2 border-t border-slate-200/80 pt-1.5')
    out.append(heading('Where the water goes from here', `The largest ${r.exitPaths.length === 1 ? 'stream' : `${r.exitPaths.length} streams`} that leave the area, followed downstream (the blue-edged lines on the map).`))
    for (const p of r.exitPaths) {
      const down = analyseDownstream(p.path, data)
      const box = el('div', 'mt-1.5')
      box.append(el('p', 'text-xs font-medium text-slate-900', p.exit.river ?? 'A stream (not one of the major rivers)'))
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

  into.append(el('p', 'mt-2 text-[10px] leading-snug text-slate-400', `A terrain-based estimate from FABDEM (about 90 m), not a measurement. It follows where the land slopes and counts only streams draining 10 km² or more; it does not know about pumping, drains, canals or how dams are run. River names are India-WRIS. ${r.areaIsLowerBound ? 'The land above the area runs off the edge of the mapped box, so the area counted is a minimum. ' : ''}Streams are placed on a 90 m grid, so where they cross the border can be off by a cell or two.`))
}

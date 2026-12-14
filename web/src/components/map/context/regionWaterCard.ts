import { analyseDownstream, analyseUpstream } from '../../../lib/waterUse'
import type { NearData } from '../../../lib/nearSite'
import { canalsFor, damsFor, groupCrossings, nearestDam, type CrossingGroup } from '../../../lib/regionWater'
import type { FeatureCollection } from 'geojson'
import type { RegionWaterResult } from '../waterTool'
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

const fmt = (n: number) => (n >= 100 ? Math.round(n).toLocaleString('en-IN') : n >= 10 ? n.toFixed(0) : n.toFixed(1))

function row(k: string, v: string): HTMLElement {
  const d = el('div', 'flex items-baseline justify-between gap-3 py-0.5')
  d.append(el('span', 'shrink-0 text-slate-500', k), el('span', 'text-right font-medium text-slate-900', v))
  return d
}

export function renderRegionWater(into: HTMLElement, r: RegionWaterResult, data: NearData, canals: FeatureCollection | null): void {
  into.append(el('p', 'mb-1 pr-12 text-[10px] font-semibold uppercase tracking-widest text-slate-500', 'Where this area’s water comes from'))
  const inG = groupCrossings(r.entries)
  const outG = groupCrossings(r.exits)
  const sentence = (g: CrossingGroup[]) => {
    const n = g.filter((x) => x.river != null).map((x) => x.river as string)
    const small = g.find((x) => x.river == null)?.count ?? 0
    return [
      n.length ? `${n.length === 1 ? 'the' : n.length} major ${n.length === 1 ? 'river' : 'rivers'} (${n.slice(0, 4).join(', ')}${n.length > 4 ? ` and ${n.length - 4} more` : ''})` : null,
      small ? `${small} smaller ${small === 1 ? 'stream' : 'streams'}` : null,
    ].filter(Boolean).join(' and ')
  }
  const gist = (inG.length
    ? `${r.name} gets surface water from ${r.areaIsLowerBound ? 'at least ' : 'about '}${fmt(r.inflowKm2)} km² of land outside it, brought in by ${sentence(inG)}.`
    : `In the model no stream of any size enters ${r.name} from outside: the water that reaches it falls on it.`)
    + (outG.length ? ` Water leaves it by ${sentence(outG)}.` : '')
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
    detail: [d.river ? `on ${d.river}` : null, d.storageMcm != null ? `${fmt(d.storageMcm)} million m³ stored when full` : null, d.heightM != null ? `${fmt(d.heightM)} m high` : null, d.year ? `built ${d.year}` : null, d.purpose, d.owner].filter(Boolean).join(', '),
  }))
  const dIn = group('Large dams in the area', damRows('inside'), (n) => `and ${n} more`)
  const dUp = group('Large dams on the land above it', damRows('upstream'), (n) => `and ${n} more`)
  if (dIn) into.append(dIn)
  if (dUp) into.append(dUp)
  if (!dIn && !dUp) into.append(el('p', 'mt-1.5 text-[11px] text-slate-600', 'No large dam from the National Register of Large Dams stands in the area or on the land above it.'))
  if (dams.length) into.append(el('p', 'mt-0.5 text-[10px] leading-snug text-slate-400', 'Figures as published in the National Register of Large Dams (CWC). The model does not know how a dam is run: what it releases, or holds back, is not shown.'))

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

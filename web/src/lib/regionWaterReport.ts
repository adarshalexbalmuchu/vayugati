/**
 * The district report's page on where the district's water comes from: the same facts as the card in the side panel (components/map/context/
 * regionWaterCard.ts), as a table. Pure: the facts are gathered by `regionWaterFacts`, the words are said by `waterSection` in the reader's language.
 */
import type { NearData } from './nearSite'
import { analyseDownstream } from './waterUse'
import type { Say } from './i18n/say'
import type { ReportSection } from './reportModel'
import { blockCounts, canalsFor, damsFor, fmtKm2, groupCrossings, nearestDam, type BlockStatus, type CanalHit, type DamHit, type NamedCrossing } from './regionWater'
import type { FeatureCollection } from 'geojson'
import type { FigureRow } from './areaFigures'
import { STATION_KINDS, type Measures, type StationKind } from './regionMeasures'
import { CPCB_SOURCE, type PollutedStretch } from './riverQuality'

type Parts = { label: string; pct: number }[] | null

/** What the water page needs, as plain data (the shape of the answer and of the extras the platform loads). */
export interface RegionWaterFacts {
  name: string
  regionKm2: number
  inflowKm2: number
  lowerBound: boolean
  entries: NamedCrossing[]
  exits: NamedCrossing[]
  exitPaths: { river: string | null; lengthKm: number; end: 'leaves-state' | 'sink' | 'edge' | 'limit'; reservoir: string | null; towns: string[]; dams: string[] }[]
  dams: (DamHit & { catchKm2: number | null })[]
  canals: CanalHit[]
  basins: { area: string[]; inflow: string[] }
  blocks: { area: BlockStatus[]; inflow: BlockStatus[] }
  landcover: { area: Parts; inflow: Parts }
  measures: { area: Measures; inflow: Measures | null }
  villageSources: string[]
  polluted: { area: PollutedStretch[]; inflow: PollutedStretch[] }
}

interface Source {
  name: string
  regionKm2: number
  inflowKm2: number
  areaIsLowerBound: boolean
  entries: NamedCrossing[]
  exits: NamedCrossing[]
  exitPaths: { exit: NamedCrossing; path: [number, number][]; end: 'leaves-state' | 'sink' | 'edge' | 'limit'; lengthKm: number }[]
  inRegion: (lng: number, lat: number) => boolean
  inInflow: (lng: number, lat: number) => boolean
}

export function regionWaterFacts(
  r: Source, data: NearData, canals: FeatureCollection | null,
  extras: { damCatch: Map<string, { areaKm2: number }>; basins: RegionWaterFacts['basins']; blocks: RegionWaterFacts['blocks']; landcover: RegionWaterFacts['landcover']; measures: RegionWaterFacts['measures']; villageSources: string[]; polluted: RegionWaterFacts['polluted'] },
): RegionWaterFacts {
  return {
    name: r.name, regionKm2: r.regionKm2, inflowKm2: r.inflowKm2, lowerBound: r.areaIsLowerBound, entries: r.entries, exits: r.exits,
    exitPaths: r.exitPaths.map((p) => {
      const down = analyseDownstream(p.path, data)
      const last = p.path[p.path.length - 1]
      return {
        river: p.exit.river, lengthKm: p.lengthKm, end: p.end,
        reservoir: p.end === 'sink' && last ? nearestDam(data.dams, last[0], last[1], 5) : null,
        towns: down.towns.map((t) => t.name ?? 'Town'), dams: down.dams.map((t) => t.name ?? 'Dam'),
      }
    }),
    dams: damsFor(data.dams, r.inRegion, r.inInflow).map((d) => ({ ...d, catchKm2: extras.damCatch.get(d.name)?.areaKm2 ?? null })),
    canals: canals ? canalsFor(canals, r.inRegion, r.inInflow) : [],
    basins: extras.basins, blocks: extras.blocks, landcover: extras.landcover,
    measures: extras.measures, villageSources: extras.villageSources, polluted: extras.polluted,
  }
}

const STATION_SAY: Record<StationKind, string> = { groundwater_level: 'ground water level wells', rainfall: 'rainfall gauges', water_quality: 'water quality stations', reservoir: 'reservoir stations' }

const list = (xs: string[], more: string, max = 6) => (xs.length <= max ? xs.join(', ') : `${xs.slice(0, max).join(', ')} ${more.replace('{n}', String(xs.length - max))}`)

export function waterSection(f: RegionWaterFacts, say: Say): ReportSection {
  const more = say('and {n} more')
  const rows: string[][] = []
  const add = (k: string, v: string | null) => { if (v) rows.push([say(k), v]) }
  const inG = groupCrossings(f.entries)
  const outG = groupCrossings(f.exits)
  const rivers = (g: ReturnType<typeof groupCrossings>) => {
    const named = g.filter((x) => x.river != null).map((x) => x.river as string)
    const small = g.find((x) => x.river == null)?.count ?? 0
    return [named.length ? list(named, more) : null, small ? say('{n} smaller streams', { n: small }) : null].filter(Boolean).join('; ')
  }
  add('Land in the district', `${fmtKm2(f.regionKm2)} km²`)
  add('Land outside it that sends water in', inG.length ? `${f.lowerBound ? say('at least') + ' ' : ''}${fmtKm2(f.inflowKm2)} km²` : say('none counted'))
  add('Rivers and streams that bring water in', rivers(inG))
  add('Rivers and streams that take water out', rivers(outG))
  add('River basins of the district', list(f.basins.area, more))
  add('River basins of the land above', list(f.basins.inflow.filter((b) => !f.basins.area.includes(b)), more))
  const damLine = (d: DamHit & { catchKm2: number | null }) => [
    d.name, d.river ? say('on {river}', { river: d.river }) : null, d.storageMcm != null ? say('{n} million m³ when full', { n: fmtKm2(d.storageMcm) }) : null,
    d.catchKm2 != null ? say('land draining to it about {n} km² (modelled)', { n: fmtKm2(d.catchKm2) }) : null,
  ].filter(Boolean).join(', ')
  add('Large dams in the district', f.dams.filter((d) => d.where === 'inside').map(damLine).join('; ') || say('none'))
  add('Large dams on the land above it', f.dams.filter((d) => d.where === 'upstream').map(damLine).join('; ') || say('none'))
  if (f.canals.length) {
    const projects = [...new Set(f.canals.map((c) => c.project || say('Project not named')))]
    add('Canals mapped in or above the district', say('{n} canals in {p} projects: {names}', { n: f.canals.length, p: projects.length, names: list(projects, more, 5) }))
  }
  const counts = (list_: BlockStatus[]) => blockCounts(list_).map((c) => `${c.n} ${say(c.cls.toLowerCase())}`).join(', ')
  if (f.blocks.area.length) add('Ground water blocks the district touches', `${f.blocks.area.length}: ${counts(f.blocks.area)}`)
  const above = f.blocks.inflow.filter((b) => !f.blocks.area.some((x) => x.name === b.name && x.district === b.district))
  if (above.length) add('Blocks on the land above', `${above.length}: ${counts(above)}`)
  const cover = (p: Parts) => (p ? p.slice(0, 4).map((x) => `${say(x.label)} ${x.pct}%`).join(', ') : null)
  add('Land cover of the land above (estimate)', cover(f.landcover.inflow))
  const stationLine = (m: Measures | null) => (m ? STATION_KINDS.filter((k) => m.stations[k] > 0).map((k) => `${say(STATION_SAY[k])}: ${m.stations[k].toLocaleString('en-IN')}`).join(', ') || say('none listed') : null)
  add('Monitoring stations in the district', stationLine(f.measures.area))
  add('Monitoring stations on the land above', stationLine(f.measures.inflow))
  const wellsLine = (m: Measures | null) => (m && m.wells.tested > 0 ? say('{n} tested: {f} over the fluoride limit, {no3} over the nitrate limit', { n: m.wells.tested, f: m.wells.overFluoride, no3: m.wells.overNitrate }) : null)
  add('Wells tested in the district (2024)', wellsLine(f.measures.area))
  add('Wells tested on the land above (2024)', wellsLine(f.measures.inflow))
  const villLine = (m: Measures | null) => {
    if (!m || m.villages.recorded === 0) return null
    const top = f.villageSources.map((s, i) => ({ s, c: m.villages.counts[i] })).filter((x) => x.c > 0).sort((a, b) => b.c - a.c).slice(0, 4)
    return `${top.map((x) => `${say(x.s)} ${x.c.toLocaleString('en-IN')}`).join(', ')} (${say('of {n} villages with a record', { n: m.villages.recorded.toLocaleString('en-IN') })})`
  }
  add('Drinking water sources villages list in the district', villLine(f.measures.area))
  add('Drinking water sources villages list on the land above', villLine(f.measures.inflow))
  const stretch = (x: PollutedStretch) => `${x.river}: ${say(x.stretch)}; ${say('highest BOD {v} mg/l; priority {p}', { v: x.bodMax, p: x.priority })}`
  add('Rivers of the district with a polluted stretch listed by CPCB', f.polluted.area.map(stretch).join('. '))
  add('Rivers of the land above with a polluted stretch listed by CPCB', f.polluted.inflow.filter((x) => !f.polluted.area.some((y) => y.river === x.river)).map(stretch).join('. '))
  for (const p of f.exitPaths) {
    const end = p.end === 'leaves-state' ? say('then it leaves Jharkhand') : p.end === 'sink' && p.reservoir ? say('to the {dam} reservoir, where the model stops', { dam: p.reservoir }) : p.end === 'sink' ? say('to a low point with no outlet in the data') : say('to the edge of the mapped area')
    const passes = [p.towns.length ? say('towns: {names}', { names: list(p.towns, more, 5) }) : null, p.dams.length ? say('dams: {names}', { names: list(p.dams, more, 3) }) : null].filter(Boolean).join('; ')
    rows.push([say('Followed downstream: {river}', { river: p.river ?? say('a smaller stream') }), `${fmtKm2(p.lengthKm)} km, ${end}${passes ? `. ${say('Within 1 km of its path')}: ${passes}` : ''}`])
  }
  return {
    id: 'water',
    title: say('Where the district’s water comes from'),
    table: { head: [say('Item'), say('What the map shows')], rows },
    notes: [say('The monitoring stations, wells and villages are counted only inside Jharkhand, so for the land above they cover only its part inside the state.'), say('A terrain-based estimate from the FABDEM elevation model (about 90 m), not a measurement. It follows where the land slopes and counts only streams draining 10 km² or more. It does not know about pumping, drains or canals, or how dams are run, and does not follow water through a dam. It shows where water comes from and goes, not how much arrives, and not pollution or flooding. Water from other states is counted only as far as the mapped area reaches.')],
    sources: ['FABDEM V1-2 (University of Bristol, CC BY-NC-SA 4.0): water paths and catchments, a modelled estimate', 'India-WRIS: rivers, basins, canals', 'National Register of Large Dams (CWC): dams as published', 'Central Ground Water Board 2025: block ratings', 'ESA WorldCover 2021, counted by Vayu Gati', 'India-WRIS: monitoring stations as listed', 'Central Ground Water Board, Ground Water Quality Year Book of Jharkhand 2024: wells tested', 'Census of India 2011 village directory, via India-WRIS: drinking water sources, counted by Vayu Gati', CPCB_SOURCE],
  }
}

const FLOW = 'FABDEM V1-2 (University of Bristol, CC BY-NC-SA 4.0): terrain-based estimate, not a measurement'

/** The same facts as rows of the district's figures file (CSV): one row per fact, each with its source. */
export function waterRows(f: RegionWaterFacts): FigureRow[] {
  const rows: FigureRow[] = []
  const add = (item: string, value: string | number | null, unit: string, source: string) => { if (value != null && value !== '') rows.push({ topic: 'Water', item, value, unit, source }) }
  add('Land in the district (counted from the flow grid)', Math.round(f.regionKm2), 'km2', FLOW)
  add(f.lowerBound ? 'Land outside the district that sends water in (at least)' : 'Land outside the district that sends water in', f.entries.length ? Math.round(f.inflowKm2) : 0, 'km2', FLOW)
  for (const g of groupCrossings(f.entries)) add(`Water comes in by ${g.river ?? 'smaller streams'}`, g.river ? Math.round(g.maxKm2) : g.count, g.river ? 'km2 drained at the largest crossing' : 'streams', 'India-WRIS (river names); ' + FLOW)
  for (const g of groupCrossings(f.exits)) add(`Water goes out by ${g.river ?? 'smaller streams'}`, g.river ? Math.round(g.maxKm2) : g.count, g.river ? 'km2 drained at the largest crossing' : 'streams', 'India-WRIS (river names); ' + FLOW)
  for (const b of f.basins.area) add('River basin of the district', b, 'name', 'India-WRIS')
  for (const b of f.basins.inflow.filter((x) => !f.basins.area.includes(x))) add('River basin of the land above', b, 'name', 'India-WRIS')
  for (const d of f.dams) {
    const where = d.where === 'inside' ? 'in the district' : 'on the land above'
    add(`Large dam ${where}: ${d.name}`, d.storageMcm, 'million m3 when full', 'National Register of Large Dams (CWC)')
    add(`Large dam ${where}: ${d.name}, land draining to it`, d.catchKm2 == null ? null : Math.round(d.catchKm2), 'km2 (modelled)', FLOW)
  }
  for (const c of f.canals) add(`Canal ${c.where === 'inside' ? 'in the district' : 'on the land above'}: ${c.name}${c.project ? ` (${c.project})` : ''}`, c.kind || 'canal', 'kind', 'India-WRIS')
  for (const c of blockCounts(f.blocks.area)) add(`Ground water blocks the district touches, rated ${c.cls}`, c.n, 'blocks', 'Central Ground Water Board 2025')
  for (const c of blockCounts(f.blocks.inflow.filter((b) => !f.blocks.area.some((x) => x.name === b.name && x.district === b.district)))) add(`Ground water blocks on the land above, rated ${c.cls}`, c.n, 'blocks', 'Central Ground Water Board 2025')
  for (const p of f.landcover.inflow ?? []) add(`Land cover of the land above: ${p.label}`, p.pct, '% (estimate)', 'ESA WorldCover 2021, counted by Vayu Gati')
  const csvMeasures = (m: Measures | null, where: string) => {
    if (!m) return
    for (const k of STATION_KINDS) add(`Monitoring stations ${where}: ${STATION_SAY[k]}`, m.stations[k], 'stations', 'India-WRIS listing')
    if (m.wells.tested > 0) {
      add(`Wells tested ${where}, 2024`, m.wells.tested, 'wells', 'Central Ground Water Board, Ground Water Quality Year Book of Jharkhand 2024')
      add(`Wells tested ${where}, over the fluoride limit (1.5 mg/l)`, m.wells.overFluoride, 'wells', 'Central Ground Water Board 2024; limit BIS IS 10500')
      add(`Wells tested ${where}, over the nitrate limit (45 mg/l)`, m.wells.overNitrate, 'wells', 'Central Ground Water Board 2024; limit BIS IS 10500')
    }
    if (m.villages.recorded > 0) f.villageSources.forEach((s, i) => add(`Villages ${where} listing this drinking water source: ${s}`, m.villages.counts[i], `villages of ${m.villages.recorded} with a record`, 'Census of India 2011 village directory, via India-WRIS; counted by Vayu Gati'))
  }
  csvMeasures(f.measures.area, 'in the district')
  csvMeasures(f.measures.inflow, 'on the land above')
  for (const x of f.polluted.area) add(`Polluted stretch listed by CPCB, on a river of the district: ${x.river} ${x.stretch}`, x.bodMax, `mg/l highest BOD, priority ${x.priority}`, CPCB_SOURCE)
  for (const x of f.polluted.inflow.filter((y) => !f.polluted.area.some((z) => z.river === y.river))) add(`Polluted stretch listed by CPCB, on a river of the land above: ${x.river} ${x.stretch}`, x.bodMax, `mg/l highest BOD, priority ${x.priority}`, CPCB_SOURCE)
  for (const p of f.exitPaths) add(`Followed downstream: ${p.river ?? 'a smaller stream'}`, Math.round(p.lengthKm * 10) / 10, p.end === 'leaves-state' ? 'km, then it leaves Jharkhand' : p.end === 'sink' ? 'km, to a low point or reservoir where the model stops' : 'km', FLOW)
  return rows
}

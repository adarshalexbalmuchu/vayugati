/**
 * What the district report holds, section by section: published figures laid out as a table and, where the numbers suit one, a chart.
 * 100 squares are offered only where the parts are shares of a whole. Nothing is summed or turned into a share here. Pure (no DOM).
 */
import { waterSection, type RegionWaterFacts } from './regionWaterReport'
import type { ProfilesDoc } from '../components/map/context/profiles'
import { districtCharts, type ChartPart } from './areaFigures'
import { GROUPS_NOTE, GROUPS_SOURCE, groupsOf, type GroupKind } from './communities'
import { groundWaterColor, type Geography } from './geography'
import { english, type Say } from './i18n/say'
import { WATER_TEST_NOTE, waterGauges } from './waterTests'

export type ChartKind = 'bar' | 'squares' | 'wells'
export interface ReportCell { text: string; strong?: boolean; colour?: string; swatch?: string }
export interface ReportSection {
  id: string
  title: string
  /** a few large published figures */
  figures?: { value: string; label: string }[]
  /** the first kind is the one shown until the reader picks another */
  chart?: { kinds: ChartKind[]; parts: ChartPart[]; max?: number; wells?: Record<string, unknown>[]; caption?: string }
  table?: { head: string[]; rows: (string | ReportCell)[][] }
  notes?: string[]
  sources: string[]
}

const number = (v: number) => v.toLocaleString('en-IN', { maximumFractionDigits: 2 })
const BLUE = '#3B82C4'
/** names in a chart; the table has them all */
export const CHART_ROWS = 10

function groupSection(doc: ProfilesDoc, name: string, kind: GroupKind, say: Say): ReportSection | null {
  const list = groupsOf(doc, name, kind)
  if (!list.length) return null
  return {
    id: kind,
    title: say(kind === 'st' ? 'Scheduled Tribes by name, 2011' : 'Scheduled Castes by name, 2011'),
    chart: {
      kinds: ['bar'],
      parts: list.slice(0, CHART_ROWS).map(([label, v]) => ({ label, value: v, shown: number(v), color: BLUE })),
      caption: list.length > CHART_ROWS ? say('The chart shows the {n} largest; the table has all {all}.', { n: CHART_ROWS, all: list.length }) : undefined,
    },
    table: { head: [say(kind === 'st' ? 'Tribe' : 'Caste'), say('People')], rows: list.map(([label, v]) => [label, number(v)]) },
    notes: [say(GROUPS_NOTE)],
    sources: [GROUPS_SOURCE],
  }
}

/** `say` writes the report's own words; names, figures and sources stay as published. */
export function reportSections(name: string, doc: ProfilesDoc, g: Geography | null, wells: Record<string, unknown>[], say: Say = english, water: RegionWaterFacts | null = null): ReportSection[] {
  const p = doc.districts[name]
  if (!p) return []
  const s = doc.sources
  const out: ReportSection[] = []
  const charts = Object.fromEntries(districtCharts(name, doc).map((c) => [c.key, c]))
  const d = g?.districts.find((x) => x.name === name)

  const figures: { value: string; label: string }[] = []
  if (p.population_2011 != null) figures.push({ value: number(p.population_2011), label: say('people (Census 2011)') })
  if (p.area_km2 != null) figures.push({ value: `${number(p.area_km2)} km²`, label: say('area') })
  if (p.forest_pct != null) figures.push({ value: `${p.forest_pct}%`, label: say('forest cover') })
  if (p.st_2011 != null) figures.push({ value: number(p.st_2011), label: say('Scheduled Tribe (2011)') })
  if (p.sc_2011 != null) figures.push({ value: number(p.sc_2011), label: say('Scheduled Caste (2011)') })
  if (figures.length) out.push({ id: 'glance', title: say('At a glance'), figures, sources: [s.population_2011, s.area_km2, s.forest, s.sc_st_2011].filter(Boolean) })

  for (const kind of ['st', 'sc'] as const) {
    const section = groupSection(doc, name, kind, say)
    if (section) out.push(section)
  }

  if (charts.landcover) {
    out.push({
      id: 'landcover',
      title: say('Land cover'),
      chart: { kinds: ['squares', 'bar'], parts: charts.landcover.parts.map((x) => ({ ...x, label: say(x.label) })) },
      table: { head: [say('Kind of land'), say('Share (estimate)')], rows: charts.landcover.parts.map((x) => [{ text: say(x.label), swatch: x.color }, x.shown]) },
      notes: [say('An estimate counted by Vayu Gati from satellite pictures, not an official figure. Its tree cover is a different measure from the official forest cover, so the two do not match.')],
      sources: [s.landcover].filter(Boolean),
    })
  }

  if (charts.forest) {
    out.push({
      id: 'forest',
      title: p.forest_km2 == null ? say('Forest') : say('Forest: {n} km²', { n: number(p.forest_km2) }),
      chart: { kinds: ['bar'], parts: charts.forest.parts.map((x) => ({ ...x, label: say(x.label) })) },
      table: { head: [say('Forest density'), say('Area covered')], rows: charts.forest.parts.map((x) => [{ text: say(x.label), swatch: x.color }, x.shown]) },
      sources: [s.forest].filter(Boolean),
    })
  }

  if (d?.ground_water.length) {
    const blocks = [...d.ground_water].sort((a, b) => (b.stage_pct ?? -1) - (a.stage_pct ?? -1))
    const withFigure = blocks.filter((b) => b.stage_pct != null)
    out.push({
      id: 'groundwater',
      title: say('Ground water drawn each year, by block'),
      chart: withFigure.length ? {
        kinds: ['bar'],
        parts: withFigure.map((b) => ({ label: b.block, value: b.stage_pct as number, shown: `${b.stage_pct}%`, color: groundWaterColor(b.category) })),
        max: Math.max(100, ...withFigure.map((b) => b.stage_pct as number)),
      } : undefined,
      table: {
        head: [say('Block'), say('Share drawn'), say('Rating')],
        rows: blocks.map((b) => [b.block, b.stage_pct == null ? say('not assessed') : `${b.stage_pct}%`, { text: say(b.category ?? 'not assessed'), swatch: groundWaterColor(b.category) }]),
      },
      notes: [say('Share of the ground water that can be taken each year that is drawn out (CGWB estimate). Safe: up to 70%. Semi-critical: over 70 to 90%. Critical: over 90 to 100%. Over-exploited: over 100%.')],
      sources: [g!.sources.ground_water].filter(Boolean),
    })
  }

  const tested = wells.filter((w) => w.district === name).sort((a, b) => String(a.name).localeCompare(String(b.name)))
  if (tested.length) {
    out.push({
      id: 'wells',
      title: say('Drinking water: wells tested for fluoride and nitrate, 2024'),
      chart: { kinds: ['wells'], parts: [], wells: tested },
      table: {
        head: ['Well', 'Fluoride before', 'Fluoride after', 'Nitrate before', 'Nitrate after'].map((h) => say(h)),
        rows: tested.map((w) => [String(w.name), ...waterGauges(w).flatMap((gauge) => gauge.tests.map((t) =>
          t.value == null ? say('not tested') : t.over ? { text: say('{v} (over)', { v: t.value }), strong: true, colour: gauge.colour } : String(t.value)))]),
      },
      notes: [`${say('Milligrams per litre. Permissible limits for drinking water (BIS IS 10500): fluoride 1.5, nitrate 45.')} ${say(WATER_TEST_NOTE)}`],
      sources: ['Central Ground Water Board, Ground Water Quality Year Book of Jharkhand 2024'],
    })
  }

  if (water) out.push(waterSection(water, say))

  const monitors: [string, number | null][] = [
    ['Live (continuous) air monitors', p.monitors_continuous_in_feed], ['Manual air monitors', p.monitors_manual_namp], ['Places listed for new live monitors', p.monitors_planned_jspcb],
  ]
  const known = monitors.filter(([, v]) => v != null)
  if (known.length) {
    out.push({ id: 'air', title: say('Air monitors'), table: { head: [say('Monitors'), say('Number')], rows: known.map(([label, v]) => [say(label), number(v as number)]) }, sources: [s.monitors].filter(Boolean) })
  }

  const plants = p.coal_plants ?? []
  if (plants.length) {
    const sized = plants.filter((x) => x.mw != null)
    out.push({
      id: 'plants',
      title: say('Coal power plants'),
      chart: sized.length > 1 ? { kinds: ['bar'], parts: sized.map((x) => ({ label: x.name, value: x.mw as number, shown: `${number(x.mw as number)} MW`, color: '#B23A48' })) } : undefined,
      table: { head: ['Plant', 'Operating capacity', 'Status', 'Owner'].map((h) => say(h)), rows: plants.map((x) => [x.name, x.mw == null ? say('not stated') : `${number(x.mw)} MW`, x.status ?? say('not stated'), x.owner ?? say('not stated')]) },
      sources: [s.coal_plants].filter(Boolean),
    })
  }

  if (g && d) {
    const rivers = g.rivers.filter((r) => d.rivers.includes(r.slug))
    if (rivers.length) out.push({ id: 'rivers', title: say('Major rivers'), table: { head: [say('River')], rows: rivers.map((r) => [r.label]) }, sources: [g.sources.rivers].filter(Boolean) })
    const dams = g.dams.filter((x) => d.dams.includes(x.slug))
    if (dams.length) out.push({ id: 'dams', title: say('Large dams'), table: { head: [say('Dam'), say('Completed')], rows: dams.map((x) => [x.name, x.year == null ? say('not stated') : String(x.year)]) }, sources: [g.sources.dams].filter(Boolean) })
  }
  return out
}

/**
 * What can be charted and downloaded for a district: only figures whose parts add up to a whole, each with its source. Nothing here is
 * summed or turned into a share by us (land cover shares come already counted in district_profiles.json and are marked as an estimate).
 */
import type { ProfilesDoc } from '../components/map/context/profiles'
import { GROUND_WATER_BANDS, groundWaterColor, loadGeography, type Geography } from './geography'

export interface ChartPart { label: string; value: number; shown: string; color: string }
export interface Chart { key: 'landcover' | 'forest' | 'groundwater'; title: string; note: string; parts: ChartPart[] }

/** ESA WorldCover's own class colours. */
const LAND_COLOURS: Record<string, string> = {
  'Tree cover': '#006400', Shrubland: '#FFBB22', Grassland: '#FFFF4C', Cropland: '#F096FF', 'Built-up': '#FA0000',
  'Bare / sparse vegetation': '#B4B4B4', 'Permanent water': '#0064C8', 'Herbaceous wetland': '#0096A0',
}
const number = (v: number) => v.toLocaleString('en-IN')

export function districtCharts(name: string, doc: ProfilesDoc): Chart[] {
  const p = doc.districts[name]
  if (!p) return []
  const charts: Chart[] = []

  const land = Object.entries(p.landcover_pct ?? {}).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1])
  if (land.length) {
    charts.push({
      key: 'landcover', title: 'Land cover',
      note: 'ESA WorldCover 2021',
      parts: land.map(([label, v]) => ({ label, value: v, shown: `${v}%`, color: LAND_COLOURS[label] ?? '#94A3B8' })),
    })
  }

  const forest: [string, number | null, string][] = [
    ['Very dense', p.forest_very_dense_km2, '#14532D'], ['Moderately dense', p.forest_moderately_dense_km2, '#2F7D3A'], ['Open', p.forest_open_km2, '#86C28B'],
  ]
  if (forest.every(([, v]) => v != null)) {
    charts.push({
      key: 'forest', title: p.forest_km2 == null ? 'Forest' : `Forest · ${number(p.forest_km2)} km²`,
      note: 'ISFR 2023',
      parts: forest.map(([label, v, color]) => ({ label, value: v as number, shown: `${number(v as number)} km²`, color })),
    })
  }

  const blocks = p.groundwater?.blocks
  if (blocks) {
    const order = [...GROUND_WATER_BANDS].reverse().map((b) => b.category as string).concat('Not assessed')
    const parts = order.filter((c) => blocks[c]).map((c) => ({
      label: c, value: blocks[c], shown: `${blocks[c]} ${blocks[c] === 1 ? 'block' : 'blocks'}`, color: groundWaterColor(c),
    }))
    const total = parts.reduce((a, x) => a + x.value, 0)
    if (parts.length) charts.push({ key: 'groundwater', title: `Ground water · ${total} blocks`, note: `CGWB ${p.groundwater?.year ?? 2025}`, parts })
  }
  return charts
}

const cell = (v: string | number) => {
  const s = String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export type Topic = 'District' | 'Forest' | 'Land cover' | 'Air and power' | 'Ground water' | 'Water'

export interface FigureRow { topic: Topic; item: string; value: string | number; unit: string; source: string }

/** One row per figure, each carrying its source. With `topic` (or several), only those rows; with `g`, the district's rivers, dams and blocks too. */
export function districtRows(name: string, doc: ProfilesDoc, g?: Geography | null, topic?: Topic | Topic[]): FigureRow[] {
  const wanted = topic == null ? null : [topic].flat()
  const p = doc.districts[name]
  const rows: FigureRow[] = []
  const add = (about: Topic, item: string, value: string | number | null | undefined, unit: string, source = '') => {
    if (value != null && (!wanted || wanted.includes(about))) rows.push({ topic: about, item, value, unit, source })
  }
  if (p) {
    const s = doc.sources
    add('District', 'Area', p.area_km2, 'km2', s.area_km2)
    add('District', 'Population', p.population_2011, 'people', s.population_2011)
    add('District', 'Scheduled Tribe people', p.st_2011, 'people', s.sc_st_2011)
    add('District', 'Scheduled Caste people', p.sc_2011, 'people', s.sc_st_2011)
    add('Forest', 'Forest cover', p.forest_km2, 'km2', s.forest)
    add('Forest', 'Forest cover share of district', p.forest_pct, '%', s.forest)
    add('Forest', 'Very dense', p.forest_very_dense_km2, 'km2', s.forest)
    add('Forest', 'Moderately dense', p.forest_moderately_dense_km2, 'km2', s.forest)
    add('Forest', 'Open', p.forest_open_km2, 'km2', s.forest)
    for (const [label, v] of Object.entries(p.landcover_pct ?? {})) add('Land cover', label, v, '% (estimate)', s.landcover)
    add('Air and power', 'Live (continuous) air monitors', p.monitors_continuous_in_feed, 'monitors', s.monitors)
    add('Air and power', 'Manual air monitors', p.monitors_manual_namp, 'monitors', s.monitors)
    add('Air and power', 'Places listed for new live monitors', p.monitors_planned_jspcb, 'places', s.monitors)
    for (const x of p.coal_plants ?? []) add('Air and power', `Coal power plant ${x.name}`, x.mw ?? 'capacity not stated', 'MW operating', s.coal_plants)
    for (const [label, v] of Object.entries(p.groundwater?.blocks ?? {})) add('Ground water', `Blocks rated ${label}`, v, 'blocks', s.groundwater)
  }
  const d = g?.districts.find((x) => x.name === name)
  if (g && d) {
    for (const b of d.ground_water) {
      add('Ground water', `${b.block} block, share drawn`, b.stage_pct, '%', g.sources.ground_water)
      add('Ground water', `${b.block} block, rating`, b.category, 'category', g.sources.ground_water)
    }
    for (const r of g.rivers.filter((r) => d.rivers.includes(r.slug))) add('Water', 'River', r.label, 'name', g.sources.rivers)
    for (const x of g.dams.filter((x) => d.dams.includes(x.slug))) add('Water', `Large dam, completed ${x.year ?? 'year not stated'}`, x.name, 'name', g.sources.dams)
  }
  return rows
}

export function districtCsv(name: string, doc: ProfilesDoc, g?: Geography | null, topic?: Topic | Topic[], extra: FigureRow[] = []): string {
  const wanted = topic == null ? null : [topic].flat()
  const rows = [['district', 'topic', 'item', 'value', 'unit', 'source'], ...[...districtRows(name, doc, g, topic), ...extra.filter((r) => !wanted || wanted.includes(r.topic))].map((r) => [name, r.topic, r.item, r.value, r.unit, r.source])]
  return rows.map((r) => r.map(cell).join(',')).join('\r\n')
}

export async function downloadDistrictCsv(name: string, doc: ProfilesDoc, topic?: Topic | Topic[], extra: FigureRow[] = []): Promise<void> {
  const g = await loadGeography().catch(() => null) // without it the rivers, dams and blocks are left out
  // the mark at the start tells spreadsheet programs the file is UTF-8
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['﻿', districtCsv(name, doc, g, topic, extra)], { type: 'text/csv;charset=utf-8' }))
  a.download = `${[name, topic == null ? 'figures' : [topic].flat()[0]].join(' ').toLowerCase().replace(/\W+/g, '-')}.csv`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

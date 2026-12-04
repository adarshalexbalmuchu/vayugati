/**
 * "Compare districts": the figures that can fairly be set side by side across the 24 districts. Pure: no React, no map.
 *
 * Only published figures that cover every district are offered. Our own estimates (built-up land, rain, wind) are not, and neither are
 * counts from lists that are known to be incomplete (mines, plants, brick yards).
 */
import { FIELD_DEFS, areasDiffer, formatValue, type FactField, type ProfilesDoc } from './jhFacts'

/** Each subject has its own colour (light to dark, darker is larger), so that forest does not read as water and rivers stay visible. */
export type Ramp = [low: string, high: string]
const GREEN: Ramp = ['#E3F1DD', '#1B5E20']
const ORANGE: Ramp = ['#FDEBD3', '#A64B00']
const TEAL: Ramp = ['#8FD0C6', '#0B5A52']
const PURPLE: Ramp = ['#ECE5F6', '#4C2889']
/** the shade of a district that has none of something that is counted */
export const SHADE_ZERO = '#E5E7EB'

export const COMPARE_FIELDS: { field: FactField; short: string; ramp: Ramp; none?: string }[] = [
  { field: 'forest_pct', short: 'Forest cover', ramp: GREEN },
  { field: 'groundwater_stage', short: 'Ground water drawn', ramp: ORANGE },
  { field: 'monitors_continuous', short: 'Continuous air monitors (CPCB list)', ramp: TEAL, none: 'have no continuous air monitor in the CPCB feed' },
  { field: 'monitors_manual', short: 'Manual air monitors', ramp: TEAL, none: 'have no manual air monitor' },
  { field: 'population', short: 'Population', ramp: PURPLE },
  { field: 'forest_km2', short: 'Forest area', ramp: GREEN },
]

export interface CompareRow {
  district: string
  value: number | null
  text: string
  /** 1 is first in the chosen order; equal values share a place. Null without a figure. */
  place: number | null
  /** bar length and map shade, 0 to 1 against the largest value */
  share: number
  areaDiffers: boolean
}

export interface Comparison {
  rows: CompareRow[]
  max: number
  /** how many districts have a figure of exactly zero */
  zeros: number
  label: string
  source: string
}

export function compareDistricts(doc: ProfilesDoc, field: FactField, order: 'desc' | 'asc'): Comparison {
  const def = FIELD_DEFS[field]
  const all = Object.entries(doc.districts).map(([district, p]) => {
    const v = def.get(p)
    return { district, value: v == null || Number.isNaN(v) ? null : v, areaDiffers: field === 'forest_pct' && areasDiffer(p) }
  })
  const max = Math.max(0, ...all.map((r) => r.value ?? 0))
  all.sort((a, b) => {
    if (a.value == null || b.value == null) return a.value === b.value ? a.district.localeCompare(b.district) : a.value == null ? 1 : -1
    return (order === 'desc' ? b.value - a.value : a.value - b.value) || a.district.localeCompare(b.district)
  })
  let place = 0
  const rows = all.map((r, i): CompareRow => {
    if (r.value != null && (i === 0 || r.value !== all[i - 1].value)) place = i + 1
    return { ...r, text: formatValue(field, r.value), place: r.value == null ? null : place, share: r.value != null && max > 0 ? r.value / max : 0 }
  })
  return { rows, max, zeros: all.filter((r) => r.value === 0).length, label: def.label, source: def.source }
}

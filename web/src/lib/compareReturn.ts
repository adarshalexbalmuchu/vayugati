/**
 * What the district comparison was showing, so that a district opened from its ranking can open at the part of its page the ranking was about
 * (forest cover: Land), and the visitor can go back to the same ranking.
 */
import type { FactField } from './jhFacts'

export interface CompareState { field: FactField; order: 'desc' | 'asc' }

let last: CompareState | null = null
let opened: { name: string; state: CompareState } | null = null

/** The ranking as it was left (the comparison opens on it again). */
export const rememberCompare = (s: CompareState): void => { last = s }
export const lastCompare = (): CompareState | null => last
/** A district was just opened from the ranking. */
export const openedFromCompare = (name: string, state: CompareState): void => { opened = { name, state } }
/** The ranking this district page was opened from, or null. (Reading it does not use it up: a page may be drawn twice.) */
export const fromCompareFor = (name: string): CompareState | null => (opened?.name === name ? opened.state : null)
/** The way back was taken, or the district was closed. */
export const forgetOpenedFromCompare = (): void => { opened = null }

export type DistrictSection = 'people' | 'air' | 'water' | 'land'

/** The part of a district's page a ranked figure belongs to. */
export function sectionFor(field: FactField): DistrictSection {
  if (field === 'forest_pct' || field === 'forest_km2') return 'land'
  if (field === 'groundwater_stage') return 'water'
  if (field === 'monitors_continuous' || field === 'monitors_manual') return 'air'
  return 'people'
}

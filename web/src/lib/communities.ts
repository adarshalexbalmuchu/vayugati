/**
 * Named Scheduled Tribes and Scheduled Castes by district, from the Census of India 2011 (district_profiles.json, built by
 * ingest/scripts/jharkhand/caste_tribe.py). Names and counts as published; nothing is worked out. Pure.
 */

export type GroupKind = 'st' | 'sc'
export type Group = [name: string, people: number]

export const GROUP_TITLE: Record<GroupKind, string> = { st: 'Scheduled Tribes', sc: 'Scheduled Castes' }
export const GROUPS_SOURCE = 'Census of India 2011, appendices to Tables A-10 (Scheduled Castes) and A-11 (Scheduled Tribes)'
export const GROUPS_NOTE = 'The totals also count people who gave only a general name, such as Adivasi or Harijan, so the named groups add up to less. Groups with nobody counted are not listed.'

export interface GroupsDoc {
  state_groups?: Record<GroupKind, Group[]>
  districts: Record<string, { st_groups?: Group[]; sc_groups?: Group[] }>
}

/** A district's named groups (the whole state's with no district), largest first. */
export function groupsOf(doc: GroupsDoc, district: string | null, kind: GroupKind): Group[] {
  if (district == null) return doc.state_groups?.[kind] ?? []
  return doc.districts[district]?.[`${kind}_groups`] ?? []
}

// "Santhal", "santals", "Oraons": letters only, and the t/th spellings are one
const plain = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '').replace(/th/g, 't')
// "Oraon, Dhangar (Oraon)" answers to each of its parts
const aliases = (name: string) => [name, ...name.split(/[,()]/)].map(plain).filter(Boolean)

/** The published group a typed name means, or null. */
export function findGroup(doc: GroupsDoc, query: string, kind?: GroupKind | null): { kind: GroupKind; name: string } | null {
  const q = plain(query)
  if (!q) return null
  const tries = q.endsWith('s') ? [q, q.slice(0, -1)] : [q]
  for (const k of kind ? [kind] : (['st', 'sc'] as const)) {
    const names = groupsOf(doc, null, k).map(([n]) => n)
    for (const t of tries) {
      const hit = names.find((n) => aliases(n).includes(t))
      if (hit) return { kind: k, name: hit }
    }
  }
  return null
}

/** The districts where a group has most people. */
export function districtsOfGroup(doc: GroupsDoc, kind: GroupKind, name: string, limit = 5): { district: string; people: number }[] {
  return Object.keys(doc.districts)
    .flatMap((district) => {
      const hit = groupsOf(doc, district, kind).find(([n]) => n === name)
      return hit ? [{ district, people: hit[1] }] : []
    })
    .sort((a, b) => b.people - a.people)
    .slice(0, limit)
}

export interface GroupAnswer {
  title: string
  rows: { label: string; value: number; district?: string }[]
  note: string
}

/** What the assistant's communities action shows; a sentence when the Census list has nothing to show. */
export function groupAnswer(doc: GroupsDoc, ask: { kind?: GroupKind | '' | null; district?: string | null; name?: string | null }): GroupAnswer[] | string {
  const district = ask.district || null // the server sends empty for "not given"
  if (ask.name) {
    const found = findGroup(doc, ask.name, ask.kind || null)
    if (!found) return `The Census list for Jharkhand has no Scheduled Tribe or Scheduled Caste called ${ask.name}.`
    const what = found.kind === 'st' ? 'Scheduled Tribe' : 'Scheduled Caste'
    if (district) {
      const hit = groupsOf(doc, district, found.kind).find(([n]) => n === found.name)
      if (!hit) return `The Census counted nobody as ${found.name} (${what}) in ${district}.`
      return [{ title: `${found.name} (${what}) in ${district}, 2011`, rows: [{ label: 'People', value: hit[1], district }], note: '' }]
    }
    const rows = districtsOfGroup(doc, found.kind, found.name).map((r) => ({ label: r.district, value: r.people, district: r.district }))
    return [{ title: `${found.name} (${what}): districts with most people, 2011`, rows, note: '' }]
  }
  const out = (ask.kind ? [ask.kind] : (['st', 'sc'] as const)).map((kind) => ({
    title: `${GROUP_TITLE[kind]} in ${district ?? 'Jharkhand'}, 2011`,
    rows: groupsOf(doc, district, kind).map(([label, value]) => ({ label, value })),
    note: GROUPS_NOTE,
  })).filter((a) => a.rows.length)
  return out.length ? out : 'The Census figures by group have not loaded.'
}

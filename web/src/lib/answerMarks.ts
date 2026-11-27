/**
 * What one answer of the map assistant should show on the map, so that someone who does not know the districts can see where it is talking about.
 * Every action of an answer that names a district or a place adds to the same set, so "compare Ranchi and Dhanbad" marks both.
 * Pure: no React, no map, so it can be tested.
 */
export type AnswerItem =
  /** a ranked list of districts; `opened` when the answer also opens the first one */
  | { type: 'rank'; districts: string[]; opened: boolean }
  /** figures about one district */
  | { type: 'facts'; district: string }
  /** the answer opens a district (its name then shows in the district view itself) */
  | { type: 'open'; district: string }
  /** the answer goes to a town, village or other place */
  | { type: 'place'; name: string; lng: number; lat: number }
  /** the answer shows something else of its own (a water trace, the whole-state summary): earlier marks no longer belong */
  | { type: 'moved' }

export interface Marks {
  districts: { name: string; rank: number | null }[]
  places: { name: string; lng: number; lat: number }[]
}

/** `openDistrict` is the district already open on the map, if any. */
export function answerMarks(items: AnswerItem[], openDistrict: string | null): Marks {
  const places: Marks['places'] = []
  for (const i of items) if (i.type === 'place' && !places.some((p) => p.name === i.name)) places.push({ name: i.name, lng: i.lng, lat: i.lat })

  // an opened district covers the rest of the state, so nothing else is marked on it
  if (items.some((i) => i.type === 'open' || (i.type === 'rank' && i.opened))) return { districts: [], places }

  const districts: Marks['districts'] = []
  const add = (name: string, rank: number | null) => {
    if (!districts.some((d) => d.name === name)) districts.push({ name, rank })
  }
  // numbers come from one ranking only (the first), so two lists do not give two "1"s
  const ranks = items.flatMap((i) => (i.type === 'rank' ? [i.districts] : []))
  ranks.forEach((list, n) => list.forEach((name, k) => add(name, n === 0 ? k + 1 : null)))
  for (const i of items) if (i.type === 'facts') add(i.district, null)

  // figures about the district that is already open need no mark
  if (ranks.length === 0 && districts.length === 1 && districts[0].name === openDistrict) return { districts: [], places }
  return { districts, places }
}

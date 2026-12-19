/**
 * The states the /states page offers. To add one: build its files into web/public/city-packs/<slug>/ (ingest/scripts/states/), with the same
 * names and fields as Odisha's, and add an entry here. A state with `fullMap` has its own richer map and is sent there.
 */
export interface StateEntry {
  slug: string
  name: string
  /** [[west, south], [east, north]] of the state */
  bounds: [[number, number], [number, number]]
  fullMap?: string
}

export const STATES: StateEntry[] = [
  { slug: 'jharkhand', name: 'Jharkhand', bounds: [[83.33, 21.97], [87.98, 25.35]], fullMap: '/disum' },
  { slug: 'odisha', name: 'Odisha', bounds: [[81.35, 17.78], [87.52, 22.58]] },
]

export const stateBase = (slug: string) => `/city-packs/${slug}`

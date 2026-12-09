/**
 * What a chart on the district page asks the map to pick out: the blocks of a ground water class, one block, or a town. One thing at a
 * time; null puts it away. The page and the map are in different parts of the app, so they talk through here (as the 3D slab does).
 */
export type Highlight =
  | { kind: 'class'; district: string; category: string }
  | { kind: 'block'; district: string; block: string }
  | { kind: 'town'; district: string; town: string }
  /** an industrial unit of a city clean-air plan that stands on a mapped outline (lib/cityPlans.ts); `unit` is its row in the plan's table */
  | { kind: 'unit'; district: string; unit: string; name: string }

let current: Highlight | null = null
const listeners = new Set<(h: Highlight | null) => void>()

export const highlightKey = (h: Highlight | null): string =>
  h == null ? '' : `${h.kind}|${h.district}|${h.kind === 'class' ? h.category : h.kind === 'block' ? h.block : h.kind === 'unit' ? h.unit : h.town}`

export function currentHighlight(): Highlight | null {
  return current
}

/** Show `h`; asking again for what is already shown puts it away. */
export function pickHighlight(h: Highlight): void {
  setHighlight(highlightKey(h) === highlightKey(current) ? null : h)
}

export function setHighlight(h: Highlight | null): void {
  if (highlightKey(h) === highlightKey(current)) return
  current = h
  for (const l of listeners) l(h)
}

export function onHighlight(listener: (h: Highlight | null) => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/** Which features of a layer file the highlight means (blocks.geojson or places.geojson properties). */
export function matches(h: Highlight, p: Record<string, unknown>): boolean {
  if (p.district !== h.district) return false
  if (h.kind === 'class') return p.gw_class === h.category
  if (h.kind === 'block') return p.name === h.block
  // unit '*' is every works of the district
  if (h.kind === 'unit') return Array.isArray(p.units) && (h.unit === '*' || p.units.some((u: { n?: unknown }) => String(u.n) === h.unit))
  return p.kind !== 'village' && p.name === h.town
}

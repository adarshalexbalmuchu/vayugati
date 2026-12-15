/**
 * The water of an area, as the 3D slab draws it. The map's water card computes it (`computeRegionWater`); the slab, which sits over the
 * map in its own React tree, picks it up here. Only what lies inside the area can be drawn there (the slab is cut to its outline):
 * the path each large incoming river takes through the area, and a ring where it comes in and where the large rivers leave.
 */
export interface SlabRegionWater {
  /** The area it was worked out for, as the district's name */
  name: string
  streams: [number, number][][]
  marks: { at: [number, number]; kind: 'in' | 'out' }[]
}

let current: SlabRegionWater | null = null
const listeners = new Set<(d: SlabRegionWater | null) => void>()

export function publishRegionWater(d: SlabRegionWater | null): void {
  current = d
  listeners.forEach((f) => f(d))
}

/** Calls `f` now with what is there and again at every change; returns the way to stop. */
export function subscribeRegionWater(f: (d: SlabRegionWater | null) => void): () => void {
  listeners.add(f)
  f(current)
  return () => { listeners.delete(f) }
}

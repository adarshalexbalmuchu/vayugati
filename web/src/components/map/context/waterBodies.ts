import type * as maplibregl from '../../../lib/maplibre'
import { WATERBODY_BREAKS, WATERBODY_COLORS } from '../../../lib/contextLayers'

/** Counts of the First Census of Water Bodies by block (built by ingest/scripts/jharkhand/water_bodies.py). */
export interface BlockCounts {
  n: number
  t: number[]
  u: number
  m: number
  o: number[]
  km2: number
  d: number
}
export interface WaterBodyBlocks {
  types: string[]
  owners: string[]
  blocks: Record<string, BlockCounts>
  counted: number
  source: string
}

/** The join key between a block outline (district and name) and its counts. */
export const blockKey = (district: unknown, name: unknown): string => `${String(district)}|${String(name)}`

/** Colour for a density in water bodies per km2 (the classes are per 100 km2: see WATERBODY_BREAKS). */
export function waterBodyColor(perKm2: number): string {
  const per100 = perKm2 * 100
  let i = 0
  while (i < WATERBODY_BREAKS.length && per100 >= WATERBODY_BREAKS[i]) i++
  return WATERBODY_COLORS[i]
}

/** A `match` on the block's district and name: each block with counts gets its class colour, any other block is left clear. */
export function waterBodyFillExpression(data: WaterBodyBlocks): maplibregl.ExpressionSpecification {
  const pairs: (string)[] = []
  for (const [key, b] of Object.entries(data.blocks)) pairs.push(key, waterBodyColor(b.d))
  return ['match', ['concat', ['get', 'district'], '|', ['get', 'name']], ...pairs, 'rgba(0,0,0,0)'] as unknown as maplibregl.ExpressionSpecification
}

const cache = new Map<string, Promise<WaterBodyBlocks | null>>()
/** The counts file, fetched once. */
export function loadWaterBodyBlocks(base: string): Promise<WaterBodyBlocks | null> {
  let p = cache.get(base)
  if (!p) {
    p = fetch(`${base}/waterbodies_blocks.json`)
      .then((r) => (r.ok && (r.headers.get('content-type') ?? '').includes('json') ? (r.json() as Promise<WaterBodyBlocks>) : null))
      .catch(() => null)
    cache.set(base, p)
  }
  return p
}

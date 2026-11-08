import type { FeatureCollection } from 'geojson'
import { polygonAt } from './geo'

/** What the Central Ground Water Board data says about the ground water at a point: the block's status (CGWB 2020) and the main
 *  aquifer rock (a generalised map). Context for the surface-flow answer, not part of it. */
export interface GroundwaterHere {
  block: string | null
  gwClass: string | null
  stagePct: number | null
  aquifer: string | null
}

const cache = new Map<string, Promise<{ blocks: FeatureCollection | null; aquifers: FeatureCollection | null }>>()

function load(base: string) {
  let p = cache.get(base)
  if (!p) {
    const get = (f: string) => fetch(`${base}/${f}`).then((r) => (r.ok ? (r.json() as Promise<FeatureCollection>) : null)).catch(() => null)
    p = Promise.all([get('blocks.geojson'), get('aquifers.geojson')]).then(([blocks, aquifers]) => ({ blocks, aquifers }))
    cache.set(base, p)
  }
  return p
}

export async function groundwaterAt(base: string, lng: number, lat: number): Promise<GroundwaterHere | null> {
  const { blocks, aquifers } = await load(base)
  const b = polygonAt(blocks ?? undefined, lng, lat)
  const a = polygonAt(aquifers ?? undefined, lng, lat)
  if (!b && !a) return null
  const stage = b && b.gw_stage_pct !== '' && b.gw_stage_pct != null ? Number(b.gw_stage_pct) : null
  return {
    block: b ? `${b.name ?? ''}${b.district ? `, ${b.district}` : ''}` : null,
    gwClass: b && b.gw_class ? String(b.gw_class).replace('Over Exploited', 'Over-exploited') : null,
    stagePct: stage != null && Number.isFinite(stage) ? stage : null,
    aquifer: a ? String(a.aquifer ?? '') || null : null,
  }
}

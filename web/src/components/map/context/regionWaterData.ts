import type { FeatureCollection } from 'geojson'
import { damCatchment, damsFor, basinNames, blockStatuses, type BlockStatus, type DamHit } from '../../../lib/regionWater'
import { landcoverWithin } from '../../../lib/landcoverCount'
import type { NearData } from '../../../lib/nearSite'
import { loadHydro } from '../../../lib/hydro'
import { loadRivers, nearestRiver, type RegionWaterResult } from '../waterTool'
import { loadNearData } from './nearSite'
import { loadLandcover } from './pack'
import { readLandcover } from './placeReport'

/** What the card and the report add to the flow answer: each dam's own catchment, the river basins and ground water blocks the area and the
 *  land above it touch, and what that land is covered with. Everything is read from the layers the platform already holds. */
export interface RegionExtras {
  damCatch: Map<string, { areaKm2: number; lowerBound: boolean }>
  basins: { area: string[]; inflow: string[] }
  blocks: { area: BlockStatus[]; inflow: BlockStatus[] }
  landcover: { area: { label: string; color: string; pct: number }[] | null; inflow: { label: string; color: string; pct: number }[] | null }
}

export interface RegionBundle { data: NearData; canals: FeatureCollection | null; extras: RegionExtras }

const getJson = (base: string, file: string): Promise<FeatureCollection | null> => fetch(`${base}/${file}`).then((x) => (x.ok ? (x.json() as Promise<FeatureCollection>) : null)).catch(() => null)

export async function loadRegionBundle(base: string, r: RegionWaterResult): Promise<RegionBundle> {
  const [data, canals, basins, blocks, grid, segs, meta] = await Promise.all([
    loadNearData(base), getJson(base, 'canals.geojson'), getJson(base, 'basins.geojson'), getJson(base, 'blocks.geojson'),
    loadHydro(base), loadRivers(base), loadLandcover(base).catch(() => null),
  ])
  const hits: DamHit[] = damsFor(data.dams, r.inRegion, r.inInflow)
  const damCatch = new Map<string, { areaKm2: number; lowerBound: boolean }>()
  for (const d of hits) {
    const c = damCatchment(grid, d, (x, y) => nearestRiver(segs, x, y, 1000))
    if (c) damCatch.set(d.name, c)
  }
  let landcover: RegionExtras['landcover'] = { area: null, inflow: null }
  if (meta) {
    const img = await readLandcover(base, `${base}/landcover_2021.png`)
    if (img) {
      const [[west, north], [east], , [, south]] = meta.coordinates
      const box = { west, east, north, south }
      landcover = {
        area: landcoverWithin(img, box, meta.classes, r.inRegion, 2),
        inflow: r.entries.length ? landcoverWithin(img, box, meta.classes, r.inInflow, 2) : null,
      }
    }
  }
  return {
    data, canals,
    extras: {
      damCatch,
      basins: { area: basins ? basinNames(r.samples.area, basins) : [], inflow: basins ? basinNames(r.samples.inflow, basins) : [] },
      blocks: { area: blocks ? blockStatuses(r.samples.area, blocks) : [], inflow: blocks ? blockStatuses(r.samples.inflow, blocks) : [] },
      landcover,
    },
  }
}

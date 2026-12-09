import { useEffect, useRef } from 'react'
import { analyseDownstream, analyseUpstream } from '../../lib/waterUse'
import { catchmentContains, type WaterTrace } from '../../lib/airSceneWater'
import type { Ring } from '../../lib/airScene'
import { downstreamSummary, renderDownstream, renderUpstream } from './context/waterUseCard'

const inRing = (ring: Ring, x: number, y: number): boolean => {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside // eslint-disable-line no-mixed-operators
  }
  return inside
}
/** Inside the area the slab shows (its district, circle or drawn shape): the same rule as the map, where an open district shows nothing outside it. */
const insideArea = (polygons: Ring[][], x: number, y: number) => polygons.some((p) => inRing(p[0], x, y) && !p.slice(1).some((h) => inRing(h, x, y)))

/**
 * What the traced water passes downstream and what drains in from upstream, in the 3D slab's water card: the same one-sentence summary and the
 * same two sections as the map's water card (lib/waterUse.ts, context/waterUseCard.ts), kept to the area the slab shows.
 */
export function WaterUseSlab({ trace, polygons, base }: { trace: WaterTrace; polygons: Ring[][] | null; base: string }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = box.current
    if (!el) return
    let live = true
    el.replaceChildren()
    void import('./context/nearSite')
      .then(({ loadNearData }) => loadNearData(base))
      .then((data) => {
        if (!live) return
        const scope = polygons ? (p: { lng: number; lat: number }) => insideArea(polygons, p.lng, p.lat) : undefined
        // the path is followed only while it is inside the area the slab shows (as the map's card cuts it where it leaves the state)
        let cut = trace.path.length
        if (polygons) for (let i = 1; i < trace.path.length; i++) if (!insideArea(polygons, trace.path[i][0], trace.path[i][1])) { cut = i; break }
        const leaves = cut < trace.path.length
        const down = analyseDownstream(trace.path.slice(0, Math.max(2, cut)), data, scope)
        const gist = document.createElement('p')
        gist.className = 'mt-2 text-xs leading-snug font-medium text-slate-800'
        gist.textContent = downstreamSummary(`about ${down.pathKm.toLocaleString('en-IN', { maximumFractionDigits: 1 })} km${leaves ? ', then it leaves the area shown here' : ''}`, down)
        const sec = document.createElement('div')
        sec.className = 'mt-2 border-t border-slate-200 pt-2'
        renderDownstream(sec, down)
        const upBox = document.createElement('div')
        upBox.className = 'mt-2 border-t border-slate-200 pt-2'
        renderUpstream(upBox, analyseUpstream((lng, lat) => catchmentContains(trace.catchment, lng, lat), data, { areaKm2: trace.areaKm2, lowerBound: trace.areaIsLowerBound }, scope))
        el.replaceChildren(gist, sec, upBox)
      })
      .catch(() => { /* the lists are an extra: the trace itself still shows */ })
    return () => { live = false }
  }, [trace, polygons, base])
  return <div ref={box} data-water-use />
}

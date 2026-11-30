/**
 * New desktop layout: the 3D model in the map's place. The 3D view itself is the one of its own page (pages/AirScenePage.tsx), loaded
 * only when first asked for.
 */
import { Suspense, lazy, useEffect } from 'react'
import type { CityContextVisibility } from '../../lib/contextLayers'

const AirScenePage = lazy(() => import('../../pages/AirScenePage'))

export default function SlabStage({ query, onQuery, onBack, layers, onGround, groundAsk }: {
  /** null: no district is open and no circle drawn */
  query: string | null
  onQuery: (query: string) => void
  onBack: () => void
  layers: CityContextVisibility
  onGround: (ground: string | null) => void
  groundAsk: { mode: 'aerial' | 'colours' } | null
}) {
  useEffect(() => {
    // Escape also goes back (not while typing: there it clears the box)
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !(e.target instanceof HTMLInputElement)) onBack() }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onBack])
  const waiting = <p className="flex h-full items-center justify-center text-sm text-slate-300">Loading the 3D view…</p>
  return (
    <div data-slab-stage className="absolute inset-0 z-40 bg-[#0e2236]">
      {query == null ? (
        <div className="flex h-full flex-col items-center justify-center gap-3 p-6">
          <p className="max-w-xs text-center text-sm leading-relaxed text-slate-200">Pick a district to see its 3D model. For any other piece of land, use “Draw an area”: a circle, a box or a free shape.</p>
          <button type="button" onClick={onBack} className="focus-ring rounded-md bg-white px-3 py-1.5 text-xs font-semibold text-slate-800">← Back to map</button>
        </div>
      ) : (
        <Suspense fallback={waiting}>
          <AirScenePage embed={{ query, onQuery, onBack, layers, onGround, groundAsk }} />
        </Suspense>
      )}
    </div>
  )
}

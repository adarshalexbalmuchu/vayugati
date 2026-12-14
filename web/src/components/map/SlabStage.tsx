/**
 * New desktop layout: the 3D model in the map's place. The 3D view itself is the one of its own page (pages/AirScenePage.tsx), loaded
 * only when first asked for.
 */
import { Suspense, lazy, useEffect } from 'react'
import type { CityContextVisibility } from '../../lib/contextLayers'
import type { SlabSide } from '../../pages/AirScenePage'

const AirScenePage = lazy(() => import('../../pages/AirScenePage'))

export default function SlabStage({ query, onQuery, onBack, layers, onGround, groundAsk, districts, onPick, side }: {
  /** the right column's places for the 3D view's cards (wide screens) */
  side?: SlabSide | null
  /** null: no district is open and no circle drawn */
  query: string | null
  onQuery: (query: string) => void
  onBack: () => void
  layers: CityContextVisibility
  onGround: (ground: string | null) => void
  groundAsk: { mode: 'aerial' | 'colours' } | null
  /** Names of the districts, so the empty screen can offer them instead of sending the visitor away to find one. */
  districts?: string[]
  onPick?: (name: string) => void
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
        <div className="flex h-full flex-col gap-3 overflow-y-auto p-4">
          <p className="text-sm leading-relaxed text-slate-200">Pick a district to see its 3D model. For any other piece of land, go back to the map and use “Draw an area”: a circle, a box or a free shape.</p>
          {districts && onPick && (
            <ul className="grid grid-cols-2 gap-x-4 border-t border-slate-600">
              {districts.map((name) => (
                <li key={name} className="border-b border-slate-600">
                  <button type="button" onClick={() => onPick(name)} className="focus-ring flex h-11 w-full items-center text-left text-base font-semibold text-white hover:underline">{name}</button>
                </li>
              ))}
            </ul>
          )}
          <button type="button" onClick={onBack} className="focus-ring h-11 self-start rounded-md bg-white px-4 text-sm font-semibold text-slate-800">← Back to map</button>
        </div>
      ) : (
        <Suspense fallback={waiting}>
          <AirScenePage embed={{ query, onQuery, onBack, layers, onGround, groundAsk, side: side ?? undefined }} />
        </Suspense>
      )}
    </div>
  )
}

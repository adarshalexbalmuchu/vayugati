import { ScanSearch } from 'lucide-react'
import { useEffect, useState } from 'react'
import { circleSlabReady, onCircleSlabReady, onCircleSlabState, toggleCircleSlab } from '../../lib/circleSlabBus'

/**
 * Header button of the platform: pick a point on the map, then see the round area around it as a 3D slab ("Air today").
 * The map does the picking (lib/circleSlabBus.ts); the button shows only while a map that can do it is on the page (the Jharkhand map).
 */
export default function CircleSlabButton() {
  const [ready, setReady] = useState(circleSlabReady())
  const [on, setOn] = useState(false)
  useEffect(() => {
    setReady(circleSlabReady())
    const a = onCircleSlabReady(setReady)
    const b = onCircleSlabState(setOn)
    return () => {
      a()
      b()
    }
  }, [])
  if (!ready) return null
  return (
    <button
      type="button"
      onClick={toggleCircleSlab}
      aria-pressed={on}
      aria-label="Circle slab"
      title="Circle slab: click a point on the map, then open the round area around it in 3D"
      className={`focus-ring flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg border text-slate-700 shadow-sm backdrop-blur-sm transition ${on ? 'border-blue-700 bg-blue-700 text-white' : 'border-white/60 bg-white/40 hover:bg-white/60'}`}
    >
      <ScanSearch className="h-4 w-4" aria-hidden />
    </button>
  )
}

import { useEffect, useState } from 'react'
import { maptilerKeyChosen, maptilerKeyReady } from './basemaps'

/** False until the map provider's key has been chosen (at most a few seconds on a slow connection; at once after the first time). */
export function useBasemapReady(): boolean {
  const [ready, setReady] = useState(maptilerKeyChosen)
  useEffect(() => {
    let live = true
    if (!ready) void maptilerKeyReady().finally(() => { if (live) setReady(true) })
    return () => { live = false }
  }, [ready])
  return ready
}

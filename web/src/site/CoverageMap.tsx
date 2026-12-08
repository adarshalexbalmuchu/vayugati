/** Which districts have a monitor, from the same figures as the map's district panel. */
import { useEffect, useState } from 'react'
import { MonitorMap, type MonitorCounts } from '../components/charts/district'
import { loadProfiles } from '../components/map/context/profiles'
import { monitorHeading } from '../lib/charts'

export function CoverageMap() {
  const [counts, setCounts] = useState<MonitorCounts | null>(null)
  useEffect(() => {
    let live = true
    void loadProfiles('/city-packs/jharkhand').then((doc) => {
      if (live && doc) setCounts(Object.fromEntries(Object.entries(doc.districts).map(([n, p]) => [n, { live: p.monitors_continuous_in_feed ?? 0, manual: p.monitors_manual_namp ?? 0 }])))
    })
    return () => { live = false }
  }, [])
  if (!counts) return <div className="aspect-[640/505] w-full animate-pulse rounded-lg bg-white/60" />
  const names = Object.keys(counts)
  return (
    <div>
      <p className="mb-4 max-w-md text-xl font-semibold leading-snug">{monitorHeading(null, 0, 0, names.filter((n) => counts[n].live > 0).length, names.length)}</p>
      <MonitorMap counts={counts} district={null} heading={false} />
      <p className="mt-2 text-xs text-slate-500">CPCB real-time feed; CPCB manual station list, 19 November 2024.</p>
    </div>
  )
}

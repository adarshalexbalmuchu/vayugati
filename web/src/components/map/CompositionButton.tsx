/**
 * The phone header's line on what is being looked at: the area, and the layers that are on (with their years where the layer has one).
 * A tap opens the Layers page. The map says what is on through the "vg:composition" event (ViewControl.announceComposition).
 */
import { useEffect, useState } from 'react'

interface Composition { district: string | null; region: string; layers: { name: string; years: string }[]; away?: number }

export default function CompositionButton() {
  const [c, setC] = useState<Composition | null>(null)
  useEffect(() => {
    const listen = (e: Event) => setC((e as CustomEvent<Composition>).detail)
    window.addEventListener('vg:composition', listen)
    return () => window.removeEventListener('vg:composition', listen)
  }, [])
  if (!c || document.documentElement.dataset.vgLayout !== 'phone') return null
  const shown = c.layers.slice(0, 2)
  const more = c.layers.length - shown.length
  return (
    <button type="button" data-composition onClick={() => window.dispatchEvent(new CustomEvent('vg:open-layers'))}
      className="focus-ring block min-h-11 w-full rounded-md border border-slate-300 bg-white/90 px-2 py-0.5 text-left">
      <span className="block truncate text-[13px] font-bold leading-tight text-slate-900">{c.district ?? `Whole ${c.region}`}</span>
      <span className="block truncate text-[11px] leading-tight text-slate-600">
        {(c.away ?? 0) > 0 && <span><span>{`${c.away} hidden for now`}</span> · </span>}
        {shown.length === 0 && <span>No layers on</span>}
        {shown.map((l, i) => (
          <span key={l.name}>{i > 0 && ', '}<span>{l.name}</span>{l.years && <span data-no-translate> {l.years}</span>}</span>
        ))}
        {more > 0 && <span data-no-translate>, +{more}</span>}
      </span>
    </button>
  )
}

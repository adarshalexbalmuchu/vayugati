/**
 * The phone header's place: "Whole Jharkhand" or the open district, and the way to change it (a tap opens the Area page). The map says
 * where it is through the "vg:place" event (ViewControl.announcePlace). Which layers are on is the Layers panel's business.
 */
import { useEffect, useState } from 'react'
import { ChevronDown } from 'lucide-react'

interface Place { district: string | null; region: string }

export default function PlaceButton() {
  const [place, setPlace] = useState<Place | null>(null)
  useEffect(() => {
    const listen = (e: Event) => setPlace((e as CustomEvent<Place>).detail)
    window.addEventListener('vg:place', listen)
    return () => window.removeEventListener('vg:place', listen)
  }, [])
  if (!place || document.documentElement.dataset.vgLayout !== 'phone') return null
  return (
    <button type="button" data-place aria-haspopup="dialog" onClick={() => window.dispatchEvent(new CustomEvent('vg:open-area'))}
      className="focus-ring flex h-11 max-w-full items-center rounded-md text-left">
      {/* what is pressed is 44 px tall; the box drawn is lower on a phone held sideways, where the header is */}
      <span data-place-box className="flex h-11 min-w-0 max-w-full items-center gap-1 rounded-md border border-slate-300 bg-white/90 px-2.5 [@media(max-height:500px)]:h-9">
        <span className="line-clamp-2 min-w-0 text-[15px] font-bold leading-[1.15] text-slate-900">{place.district ?? (place.region === 'India' ? 'Choose a state' : `Whole ${place.region}`)}</span>
        <ChevronDown aria-hidden className="h-4 w-4 shrink-0 text-slate-600" />
      </span>
    </button>
  )
}

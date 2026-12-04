import { useEffect, useMemo, useState } from 'react'
import { framePadding } from './context/phoneSheet'
import type { FeatureCollection } from 'geojson'
import type * as maplibregl from 'maplibre-gl'
import { X } from 'lucide-react'
import { COMPARE_FIELDS, SHADE_ZERO, compareDistricts } from '../../lib/compare'
import type { FactField, ProfilesDoc } from '../../lib/jhFacts'
import { clearShade, pointShade, showShade } from './context/compareShade'
import { lastCompare, openedFromCompare, rememberCompare } from '../../lib/compareReturn'

interface Props {
  map: maplibregl.Map
  doc: ProfilesDoc
  districts: FeatureCollection | null
  /** the open district, or null on the whole-state view */
  selected: string | null
  onPick: (district: string | null) => void
  onClose: () => void
  /** tells the map's pointer label what to add after a district's name */
  onValues: (text: ((district: string) => string | null) | null) => void
  /** the whole state, to bring all of it into view */
  stateBounds: [number, number, number, number]
}

/**
 * One figure for all 24 districts: a ranked bar list here, the same figure shaded on the map. A bar opens its district.
 */
export function CompareDistricts({ map, doc, districts, selected, onPick, onClose, onValues, stateBounds }: Props) {
  const [field, setField] = useState<FactField>(() => lastCompare()?.field ?? COMPARE_FIELDS[0].field)
  const [order, setOrder] = useState<'desc' | 'asc'>(() => lastCompare()?.order ?? 'desc')
  useEffect(() => { rememberCompare({ field, order }) }, [field, order])
  /** A district opened from the ranking is told which ranking it came from. */
  const pick = (name: string | null) => { if (name) openedFromCompare(name, { field, order }); onPick(name) }
  const c = useMemo(() => compareDistricts(doc, field, order), [doc, field, order])
  const chosen = COMPARE_FIELDS.find((f) => f.field === field) ?? COMPARE_FIELDS[0]
  const [low, high] = chosen.ramp
  const open = selected ? c.rows.find((r) => r.district === selected) : undefined

  useEffect(() => {
    if (!districts || selected) {
      clearShade(map)
      return
    }
    return showShade(map, districts, new Map(c.rows.map((r) => [r.district, r.value == null ? null : r.share])), chosen.ramp, chosen.none ? SHADE_ZERO : null)
  }, [map, districts, selected, c, chosen])
  useEffect(() => () => clearShade(map), [map])
  // All 24 districts must be in view, clear of the layers card. Waits for the side column to finish opening.
  useEffect(() => {
    if (selected) return
    const t = setTimeout(() => {
      const box = map.getContainer()
      const card = box.querySelector('details[data-layers]')?.closest('.maplibregl-ctrl')
      const covered = card && box.clientWidth >= 768 ? card.getBoundingClientRect().right - box.getBoundingClientRect().left : 0
      const [w, s, e, n] = stateBounds
      // on a phone this card is a sheet over the lower part of the map, and the control sits at the top
      const sheet = box.querySelector('section[aria-label="Compare districts"]')?.parentElement
      const padding = framePadding(box.clientHeight) ?? (sheet && box.clientWidth < 768
        ? { left: 10, right: 10, top: (card ? card.getBoundingClientRect().bottom - box.getBoundingClientRect().top : 50) + 8, bottom: sheet.clientHeight + 34 }
        : { left: Math.min(covered, box.clientWidth / 2) + 20, right: 20, top: 20, bottom: 40 })
      map.fitBounds([[w, s], [e, n]], { padding, duration: 600, pitch: 0, bearing: 0 })
    }, 350)
    return () => clearTimeout(t)
  }, [map, selected, stateBounds])
  useEffect(() => {
    onValues((name) => c.rows.find((r) => r.district === name)?.text ?? null)
    return () => onValues(null)
  }, [c, onValues])

  const asterisk = c.rows.some((r) => r.areaDiffers)
  return (
    <section aria-label="Compare districts" className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-700 max-sm:rounded-none max-sm:border-0 max-sm:px-0 max-sm:py-1">
      <header className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-900">Compare districts</h2>
        <button type="button" onClick={onClose} aria-label="Close compare" className="focus-ring rounded-full p-1 text-slate-500 hover:bg-slate-100">
          <X className="h-4 w-4" />
        </button>
      </header>

      <label className="block">
        <span className="sr-only">Figure to compare</span>
        <select value={field} onChange={(e) => setField(e.target.value as FactField)}
          className="focus-ring h-11 w-full rounded-md border border-slate-300 bg-white px-2 text-sm font-semibold text-slate-900 sm:h-8">
          {COMPARE_FIELDS.map((f) => <option key={f.field} value={f.field}>{f.short}</option>)}
        </select>
      </label>

      {c.label !== chosen.short && <p className="font-medium leading-snug text-slate-900">{c.label}</p>}
      {chosen.none && c.zeros > 0 && (
        <p className="rounded-md bg-amber-50 px-2 py-1.5 leading-snug text-amber-900">
          <strong className="font-semibold">{c.zeros} of {c.rows.length} districts</strong> {chosen.none}.
        </p>
      )}

      {open ? (
        <div className="space-y-2">
          <p className="leading-snug">
            <strong className="font-semibold text-slate-900">{open.district}: {open.text}</strong>
            {open.place != null && <> · place {open.place} of {c.rows.length}, {order === 'desc' ? 'largest' : 'smallest'} first</>}
          </p>
          <button type="button" onClick={() => onPick(null)} className="focus-ring w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-semibold hover:bg-slate-50">
            Back to all districts
          </button>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
            <span className="flex items-center gap-1.5 whitespace-nowrap">
              Map:
              {chosen.none && <><span className="inline-block h-2 w-3 rounded-sm" style={{ background: SHADE_ZERO }} /> none</>}
              <span className="inline-block h-2 w-12 rounded-sm" style={{ background: `linear-gradient(90deg, ${low}, ${high})` }} /> darker = more
            </span>
            <button type="button" onClick={() => setOrder(order === 'desc' ? 'asc' : 'desc')} className="focus-ring shrink-0 whitespace-nowrap rounded font-semibold text-accent-700 hover:underline">
              {order === 'desc' ? 'Smallest first' : 'Largest first'}
            </button>
          </div>
          <ol onMouseLeave={() => pointShade(map, null)}>
            {c.rows.map((r) => (
              <li key={r.district}>
                <button type="button" onClick={() => pick(r.district)} onMouseEnter={() => pointShade(map, r.district)} onFocus={() => pointShade(map, r.district)}
                  title={`${r.district}: ${r.text}. Open the district`}
                  className="focus-ring group grid w-full grid-cols-[1.4rem_minmax(0,8.6rem)_minmax(0,1fr)_auto] items-center gap-1.5 rounded px-1 py-[3px] text-left hover:bg-slate-100">
                  <span className="text-right text-[10px] tabular-nums text-slate-400">{r.place ?? ''}</span>
                  <span className="truncate">{r.district}{r.areaDiffers ? ' *' : ''}</span>
                  <span className="block h-2">
                    <span className="block h-full rounded-r group-hover:brightness-90" style={{ width: `${r.share * 100}%`, background: high }} />
                  </span>
                  <span className="text-right tabular-nums text-slate-900">{r.text}</span>
                </button>
              </li>
            ))}
          </ol>
        </>
      )}

      {asterisk && <p className="text-[10px] leading-snug text-slate-500">* The forest report measured this share on its own area for the district, which differs from the area shown elsewhere.</p>}
      <p className="border-t border-slate-100 pt-2 text-[10px] leading-snug text-slate-500">Source: {c.source}.</p>
    </section>
  )
}

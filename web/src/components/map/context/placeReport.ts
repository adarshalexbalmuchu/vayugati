/** The "Report for this place" button on a town's or village's card, and what it opens: the same report sheet as a district's. */
import { loadCasteTribe } from '../../../lib/casteTribe'
import { storedLang } from '../../../lib/i18n/translate'
import { analyse } from '../../../lib/nearSite'
import { placeSections, type PlaceInfo } from '../../../lib/placeReport'
import { loadNearData } from './nearSite'
import { loadVillageDetails } from './popups'
import { showReport } from './report'

export const PLACE_REPORT_KM = 5

export function addPlaceReportButton(node: HTMLElement, onClick: () => void): void {
  const b = document.createElement('button')
  b.type = 'button'
  b.dataset.placeReportButton = '1'
  b.className = node.dataset.variant === 'card'
    ? 'focus-ring mx-4 mb-3 block w-[calc(100%-2rem)] rounded-lg border border-accent-500 bg-white px-3 py-2 text-xs font-semibold text-accent-700 hover:bg-accent-50'
    : 'focus-ring mt-2 w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-50'
  b.textContent = 'Report for this place'
  b.addEventListener('click', onClick)
  node.insertBefore(b, node.lastElementChild) // above the source line
}

export async function openPlaceReport(base: string, place: PlaceInfo, at: { lng: number; lat: number }, onClose?: () => void): Promise<void> {
  const [details, caste, data] = await Promise.all([
    place.kind === 'village' ? loadVillageDetails(base) : Promise.resolve(null),
    loadCasteTribe(base),
    loadNearData(base).catch(() => null),
  ])
  const near = data ? analyse(data, { center: at, radiusKm: PLACE_REPORT_KM }) : null
  showReport({
    district: [place.name, place.district].filter(Boolean).join(', '),
    picture: null,
    lang: storedLang(),
    sections: (say) => placeSections(place, details, caste, near, PLACE_REPORT_KM, say),
    onClose,
  })
}

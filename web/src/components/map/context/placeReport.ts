/** The "Report for this place" button on a town's or village's card, and what it opens: the same report sheet as a district's. */
import { loadCasteTribe } from '../../../lib/casteTribe'
import { storedLang } from '../../../lib/i18n/translate'
import { analyse } from '../../../lib/nearSite'
import { landcoverAround } from '../../../lib/landcoverCount'
import { placeSections, type PlaceExtras, type PlaceInfo } from '../../../lib/placeReport'
import { loadNearData } from './nearSite'
import { loadVillageDetails } from './popups'
import { loadProfiles } from './profiles'
import { loadLandcover } from './pack'
import { showReport } from './report'

export const PLACE_REPORT_KM = 5
const WELLS_KM = 25

type At = { lng: number; lat: number }
const flatKm = (a: At, b: At) => Math.hypot((a.lng - b.lng) * Math.cos((a.lat * Math.PI) / 180) * 111.32, (a.lat - b.lat) * 110.574)
const round1 = (km: number) => Math.round(km * 10) / 10

async function getPoints(base: string, file: string): Promise<{ at: At; props: Record<string, unknown> }[]> {
  const r = await fetch(`${base}/${file}`)
  if (!r.ok) throw new Error(`${file}: HTTP ${r.status}`)
  const fc = (await r.json()) as { features: { geometry: { type: string; coordinates: number[] } | null; properties: Record<string, unknown> | null }[] }
  return fc.features.filter((f) => f.geometry?.type === 'Point').map((f) => ({ at: { lng: f.geometry!.coordinates[0], lat: f.geometry!.coordinates[1] }, props: f.properties ?? {} }))
}

/** The land cover picture's pixels, read once (about 38 MB in memory) the first time a report asks for them. */
let landcoverPixels: Promise<ImageData | null> | null = null
export function readLandcover(base: string, url: string): Promise<ImageData | null> {
  landcoverPixels ??= (async () => {
    const res = await fetch(url)
    if (!res.ok) return null
    const bmp = await createImageBitmap(await res.blob())
    const canvas = document.createElement('canvas')
    canvas.width = bmp.width
    canvas.height = bmp.height
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return null
    ctx.drawImage(bmp, 0, 0)
    return ctx.getImageData(0, 0, bmp.width, bmp.height)
  })().catch(() => { landcoverPixels = null; return null })
  void base
  return landcoverPixels
}

async function placeExtras(base: string, place: PlaceInfo, at: At, blockKey: { block: string; district: string } | null): Promise<PlaceExtras> {
  const [meta, wells, stations, manual, wb, profiles] = await Promise.all([
    loadLandcover(base),
    getPoints(base, 'waterquality.geojson').catch(() => null),
    getPoints(base, 'stations.geojson').catch(() => null),
    getPoints(base, 'airmonitors.geojson').catch(() => null),
    fetch(`${base}/waterbodies_blocks.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null) as Promise<{ types: string[]; blocks: Record<string, { n: number; u: number; t: number[] }> } | null>,
    loadProfiles(base),
  ])
  const extras: PlaceExtras = {}
  if (meta) {
    const img = await readLandcover(base, `${base}/landcover_2021.png`)
    const [[west, north], [east], , [, south]] = meta.coordinates
    const parts = img ? landcoverAround(img, { west, east, north, south }, meta.classes, at, PLACE_REPORT_KM) : null
    if (parts) extras.landcover = { km: PLACE_REPORT_KM, parts }
  }
  if (wells) {
    const n = (v: unknown) => (typeof v === 'number' ? v : null)
    extras.wellsKm = WELLS_KM
    extras.wells = wells.map((w) => ({ w, km: flatKm(at, w.at) })).filter((x) => x.km <= WELLS_KM).sort((a, b) => a.km - b.km).slice(0, 6)
      .map(({ w, km }) => ({ name: String(w.props.name ?? 'Well'), km: round1(km), pre_f: n(w.props.pre_f), post_f: n(w.props.post_f), pre_no3: n(w.props.pre_no3), post_no3: n(w.props.post_no3) }))
  }
  if (stations || manual) {
    const all = [
      ...(stations ?? []).map((m) => ({ name: String(m.props.name ?? 'Monitor'), kind: 'continuous' as const, km: flatKm(at, m.at) })),
      ...(manual ?? []).map((m) => ({ name: String(m.props.name ?? 'Monitor'), kind: 'manual' as const, km: flatKm(at, m.at) })),
    ].sort((a, b) => a.km - b.km)
    extras.monitors = all.filter((m) => m.km <= 100).slice(0, 5).map((m) => ({ ...m, km: round1(m.km) }))
  }
  if (wb && blockKey) {
    const row = wb.blocks[`${blockKey.district}|${blockKey.block}`]
    if (row) extras.waterBodies = { block: blockKey.block, n: row.n, u: row.u, types: wb.types, t: row.t }
  }
  const d = place.district && profiles ? profiles.districts[place.district] : null
  if (d && profiles && place.district) extras.district = { name: place.district, profile: d, sources: profiles.sources }
  return extras
}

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
  const block = near?.block ? { block: near.block.name, district: near.block.district } : place.props.block && place.district ? { block: String(place.props.block), district: place.district } : null
  const extras = await placeExtras(base, place, at, block)
  showReport({
    district: [place.name, place.district].filter(Boolean).join(', '),
    picture: null,
    lang: storedLang(),
    sections: (say) => placeSections(place, details, caste, near, PLACE_REPORT_KM, say, extras),
    onClose,
  })
}

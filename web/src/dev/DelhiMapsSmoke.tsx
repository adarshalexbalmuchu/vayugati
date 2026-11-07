/**
 * Development only: the maps of the Delhi pages (MapView, the incident location picker, the Overview map) on their own page
 * with a little made-up data, to check that they start and draw on the MapLibre version in use. Not part of the production
 * build.
 */
import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import 'maplibre-gl/dist/maplibre-gl.css'
import '../index.css'
import MapView from '../components/MapView'
import LocationPickerMap from '../components/incidents/LocationPickerMap'
import OverviewChoroplethMap from '../components/overview/OverviewChoroplethMap'
import { CityProvider } from '../lib/city'
import type { FeatureCollection, Point, Polygon } from 'geojson'

const errors: string[] = []
const w = window as unknown as Record<string, unknown>
w.__errs = errors
window.addEventListener('error', (e) => errors.push(`window: ${e.message} ${String(e.error?.stack).split('\n').slice(0, 6).join(' | ')}`))
window.addEventListener('unhandledrejection', (e) => errors.push(`rejection: ${String(e.reason)}`))
const originalError = console.error
console.error = (...a: unknown[]) => {
  errors.push(`console.error: ${a.map(String).join(' ').slice(0, 200)}`)
  originalError(...a)
}

const square = (lng: number, lat: number, d: number): Polygon => ({ type: 'Polygon', coordinates: [[[lng, lat], [lng + d, lat], [lng + d, lat + d], [lng, lat + d], [lng, lat]]] })
const wards: FeatureCollection<Polygon, { id: number; name: string; wardNumber: number | null; aqi: number | null }> = {
  type: 'FeatureCollection',
  features: [0, 1, 2].map((i) => ({ type: 'Feature' as const, properties: { id: i + 1, name: `Ward ${i + 1}`, wardNumber: i + 1, aqi: 120 + i * 40 }, geometry: square(77.1 + i * 0.05, 28.6, 0.04) })),
}
const incidents: FeatureCollection<Point, never> = { type: 'FeatureCollection', features: [] }

function Page() {
  const [on, setOn] = useState(false)
  useEffect(() => { const t = setTimeout(() => setOn(true), 12000); return () => clearTimeout(t) }, [])
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gridTemplateRows: '1fr 1fr', height: '100%', width: '100%' }}>
      <div style={{ position: 'relative' }} data-test="mapview">
        <MapView
          center={[77.15, 28.62]} zoom={10}
          wardBoundaries={wards as never} showWardBoundaries incidentGeoJSON={incidents as never}
          show3D={on} showWind={on} windGeoJSON={{ type: 'FeatureCollection', features: [{ type: 'Feature', properties: { ward_id: 1, wind_speed: 3, wind_dir: 90 }, geometry: { type: 'Point', coordinates: [77.15, 28.62] } }] } as never}
        />
      </div>
      <div style={{ position: 'relative' }} data-test="picker">
        <LocationPickerMap wardBoundaries={[{ id: 1, name: 'Ward 1', wardNumber: 1, jurisdictionType: 'mcd', geometry: square(77.1, 28.6, 0.04), representativePoint: null } as never]}
          proposedLat={28.62} proposedLng={77.12} onChange={() => {}} onWardResolved={() => {}} />
      </div>
      <div style={{ position: 'relative', gridColumn: '1 / span 2' }} data-test="overview">
        <OverviewChoroplethMap wards={[]} selectedWardId={null} onSelectWard={() => {}} reviewCount={0} openReportCount={0} coverage={null} />
      </div>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(
  <BrowserRouter>
    <CityProvider>
      <Page />
    </CityProvider>
  </BrowserRouter>,
)

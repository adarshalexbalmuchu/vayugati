import { useEffect, useState } from 'react'
import { AqiGauge } from '../components/AqiBadge'
import AppShell from '../components/AppShell'
import ForecastChart from '../components/ForecastChart'
import MapView from '../components/MapView'
import CitizenIncidentCard from '../components/CitizenIncidentCard'
import CitizenVerificationCard from '../components/CitizenVerificationCard'
import MyReports from '../components/citizen/MyReports'
import ReportFlow from '../components/citizen/ReportFlow'
import { ago } from '../lib/citizenReport'
import { Card, Skeleton } from '../components/ui'
import { useAuth } from '../lib/auth'
import { citizenSafeErrorMessage } from '../lib/errors'
import { fetchCitizenIncidentView, linkReportToIncident } from '../lib/incidents'
import {
  classifyReport,
  fetchCurrentWeather,
  fetchForecast,
  fetchLatestReading,
  fetchMyReports,
  insertReport,
  uploadReportPhoto,
  type ForecastPoint,
  type MyReport,
  type Reading,
  type Weather,
} from '../lib/data'

function windDirLabel(deg: number | null): string {
  if (deg === null) return ''
  return ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(deg / 45) % 8]
}

function Chip({ children }: { children: React.ReactNode }) {
  return <span className="rounded-lg bg-ink-50 px-2.5 py-1 text-xs font-medium text-ink-700">{children}</span>
}

/** The incident's status word, for the report's progress line; null when it cannot be read (the report's own status is then used). */
const loadIncidentStatus = (id: number) => fetchCitizenIncidentView(id).then((v) => v?.status ?? null)

export default function CitizenView() {
  const { profile, session } = useAuth()
  const [reading, setReading] = useState<Reading | null>(null)
  const [weather, setWeather] = useState<Weather | null>(null)
  const [forecast, setForecast] = useState<ForecastPoint[]>([])
  const [myReports, setMyReports] = useState<MyReport[]>([])
  const [loading, setLoading] = useState(true)
  const [geoLoading, setGeoLoading] = useState(false)
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null)

  useEffect(() => {
    if (!profile?.wardId || !session) { setLoading(false); return }
    Promise.all([
      fetchLatestReading(profile.wardId),
      fetchCurrentWeather(profile.wardId),
      fetchForecast(profile.wardId),
      fetchMyReports(session.user.id),
    ]).then(([r, w, fc, rpts]) => {
      setReading(r); setWeather(w); setForecast(fc); setMyReports(rpts); setLoading(false)
    })
  }, [profile?.wardId, session])

  const locate = () => {
    setGeoLoading(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => { setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude }); setGeoLoading(false) },
      () => setGeoLoading(false),
      { timeout: 8000 },
    )
  }

  /** Save the report, classify it, and match it to an incident. Only a failure to save is an error: a missed classification or match is recoverable (the team can link it). */
  const sendReport = async ({ text, photo }: { text: string; photo: File | null }): Promise<number> => {
    if (!session) throw new Error('Please sign in again to send a report.')
    if (!profile?.wardId) throw new Error('Your account is not linked to an area yet, so a report cannot be filed. Please ask the team to set it.')
    let photoUrl: string | null = null
    if (photo) {
      try { photoUrl = await uploadReportPhoto(photo, session.user.id) }
      catch { throw new Error('The photo could not be uploaded. Remove it or try again.') }
    }
    let id: number
    try {
      id = await insertReport({ wardId: profile.wardId, reporterId: session.user.id, description: text, lat: coords?.lat ?? null, lng: coords?.lng ?? null, photoUrl })
    } catch (e) {
      throw new Error(citizenSafeErrorMessage(e, 'Could not send your report. It is still here; try again.'))
    }
    // The matching rule reads the classification, so it is awaited; both steps are best effort and the report is already saved.
    await classifyReport({ reportId: id, description: text, wardName: profile.wardName ?? '', photoUrl })
    try { await linkReportToIncident(id) } catch (e) { console.error('Report saved but not linked to an incident:', e) }
    fetchMyReports(session.user.id).then(setMyReports)
    return id
  }

  if (!profile) return null

  const hasAir = loading || reading != null || forecast.length > 0

  return (
    <AppShell subtitle="Report and follow">
      <div className="mx-auto w-full max-w-lg flex-1 space-y-3 overflow-y-auto p-4">
        <ReportFlow placeName={profile.wardName ?? null} coords={coords} locating={geoLoading} onLocate={locate} onSend={sendReport} />

        {/* Targeted verification requests: shown only when safe and relevant */}
        <CitizenVerificationCard />

        <MyReports
          items={myReports.map((r) => ({ id: r.id, description: r.description, status: r.status, created_at: r.created_at, incident_id: r.incident_id, hindi_advisory: r.ai_meta?.hindi_advisory ?? null }))}
          loadIncidentStatus={loadIncidentStatus}
          renderDetails={(it) => (it.incident_id != null ? <CitizenIncidentCard incidentId={it.incident_id} hideStatus /> : null)}
        />

        {/* The air comes after the job. Where there is no reading (most of Jharkhand) the section is not shown, rather than showing empty gauges. */}
        {hasAir && (
          <details open className="group rounded-2xl border border-ink-900/10 bg-white shadow-sm">
            <summary className="focus-ring flex cursor-pointer list-none items-center justify-between px-4 py-3">
              <span className="text-sm font-bold text-ink-900">Air near you today{profile.wardName ? `: ${profile.wardName}` : ''}</span>
              <span className="text-xs text-ink-400">{ago(reading?.ts ?? null)}</span>
            </summary>
            <div className="space-y-4 border-t border-ink-900/5 p-4">
              {loading ? (
                <div className="flex gap-4"><Skeleton className="h-24 w-24" /><div className="flex-1 space-y-2 pt-2"><Skeleton className="h-5 w-24" /><Skeleton className="h-4 w-full" /></div></div>
              ) : (
                <>
                  <AqiGauge aqi={reading?.aqi ?? null} />
                  <div className="flex flex-wrap items-center gap-2">
                    {reading?.pm25 != null && <Chip>PM2.5 {reading.pm25}</Chip>}
                    {reading?.pm10 != null && <Chip>PM10 {reading.pm10}</Chip>}
                    {weather?.temp_c != null && <Chip>Temperature {weather.temp_c.toFixed(0)}°C</Chip>}
                    {weather?.humidity != null && <Chip>Humidity {weather.humidity.toFixed(0)}%</Chip>}
                    {weather?.wind_speed != null && <Chip>Wind {weather.wind_speed.toFixed(0)} km/h {windDirLabel(weather.wind_dir)}</Chip>}
                  </div>
                  {forecast.length > 0 && (
                    <div>
                      <p className="mb-2 text-xs font-semibold text-ink-600">Next 48 hours</p>
                      <ForecastChart points={forecast} />
                    </div>
                  )}
                </>
              )}
            </div>
          </details>
        )}

        <Card className="overflow-hidden">
          <div className="h-56"><MapView /></div>
        </Card>
      </div>
    </AppShell>
  )
}

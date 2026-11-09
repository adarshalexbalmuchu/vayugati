import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import AqiBadge from '../components/AqiBadge'
import ProofSheet from '../components/field/ProofSheet'
import TaskCard from '../components/field/TaskCard'
import AppShell from '../components/AppShell'
import AttributionArrow from '../components/AttributionArrow'
import ForecastChart from '../components/ForecastChart'
import MapView from '../components/MapView'
import { Card, EmptyState, Skeleton } from '../components/ui'
import { useAuth } from '../lib/auth'
import { ago } from '../lib/citizenReport'
import { composeFieldNote, fieldAction } from '../lib/fieldWork'
import { listMissionsForUser } from '../lib/incidents'
import {
  fetchAttribution,
  fetchForecast,
  fetchLatestReading,
  fetchOpenReports,
  fetchWardRollup,
  priorityScore,
  updateReportStatus,
  uploadReportPhoto,
  type Attribution,
  type ForecastPoint,
  type Reading,
  type Report,
  type WardRollup,
} from '../lib/data'

/** The phone's position, or null if it is not given within a few seconds (the note is then saved without a place). */
const currentPosition = (): Promise<{ lat: number; lng: number } | null> =>
  new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null)
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => resolve(null),
      { timeout: 4000, maximumAge: 60_000 },
    )
  })

export default function FieldView() {
  const { profile, session } = useAuth()
  const [missionCount, setMissionCount] = useState<number | null>(null)
  const [reading, setReading] = useState<Reading | null>(null)
  const [forecast, setForecast] = useState<ForecastPoint[]>([])
  const [attribution, setAttribution] = useState<Attribution | null>(null)
  const [reports, setReports] = useState<Report[]>([])
  const [rollup, setRollup] = useState<WardRollup | null>(null)
  const [loading, setLoading] = useState(true)
  const [active, setActive] = useState<Report | null>(null)

  useEffect(() => {
    if (!profile?.wardId) { setLoading(false); return }
    Promise.all([
      fetchLatestReading(profile.wardId),
      fetchForecast(profile.wardId),
      fetchAttribution(profile.wardId),
      fetchOpenReports(profile.wardId),
      fetchWardRollup(profile.wardId),
    ]).then(([r, fc, attr, rpts, rup]) => {
      setReading(r); setForecast(fc); setAttribution(attr); setReports(rpts); setRollup(rup); setLoading(false)
    })
  }, [profile?.wardId])

  // Evidence missions have their own screen; the count here tells the officer work is waiting. Best effort: on failure the banner stays hidden.
  useEffect(() => {
    if (!session) return
    let cancelled = false
    listMissionsForUser(session.user.id)
      .then((ms) => { if (!cancelled) setMissionCount(ms.filter((m) => m.mission.status !== 'completed' && m.mission.status !== 'cancelled').length) })
      .catch(() => { if (!cancelled) setMissionCount(null) })
    return () => { cancelled = true }
  }, [session])

  const peakExcess = forecast.reduce<number | null>(
    (max, p) => (p.local_excess != null && (max == null || p.local_excess > max) ? p.local_excess : max),
    null,
  )
  const ranked = [...reports].map((r) => ({ report: r, score: priorityScore(r, peakExcess) })).sort((a, b) => b.score - a.score)

  /** Send what the officer found or did: the photo first, then the status change with the note, the photo link and the place. Nothing is changed unless all of it goes. */
  const sendProof = async ({ note, photo }: { note: string; photo: File | null }) => {
    if (!active || !session) return
    const action = fieldAction(active.status)
    if (!action) return
    let photoUrl: string | null = null
    if (photo) {
      try { photoUrl = await uploadReportPhoto(photo, session.user.id) }
      catch { throw new Error('The photo could not be uploaded. Try again.') }
    }
    const coords = await currentPosition()
    try {
      await updateReportStatus(active.id, action.next, session.user.id, composeFieldNote({ note, photoUrl, coords }))
    } catch {
      throw new Error('Could not save this. Your note is still here; try again.')
    }
    setReports((prev) => prev.map((r) => (r.id === active.id ? { ...r, status: action.next } : r)))
    setActive(null)
  }

  if (!profile) return null

  const hasAir = loading || reading != null || forecast.length > 0

  return (
    <AppShell subtitle="Field work">
      <div className="mx-auto w-full max-w-2xl flex-1 space-y-3 overflow-y-auto p-4">
        <div>
          <h1 className="text-lg font-bold text-ink-900">Your work</h1>
          <p className="text-xs text-ink-500">{profile.wardName ?? 'No ward assigned'}</p>
        </div>

        {missionCount != null && missionCount > 0 && (
          <Link to="/missions" className="focus-ring block rounded-2xl border border-sky-300 bg-sky-50 px-4 py-3 transition hover:bg-sky-100">
            <span className="block text-sm font-semibold text-ink-900">{missionCount} evidence {missionCount > 1 ? 'tasks are' : 'task is'} waiting for you</span>
            <span className="block text-xs text-ink-600">Each one needs a checklist and photos with their place. Open them.</span>
          </Link>
        )}

        {rollup && (
          <div className="grid grid-cols-2 gap-3">
            <Card className="p-4"><p className="text-2xl font-bold tabular-nums text-ink-900">{rollup.open}</p><p className="text-xs text-ink-500">reports open in your ward</p></Card>
            <Card className="p-4"><p className="text-2xl font-bold tabular-nums text-green-700">{rollup.resolved}</p><p className="text-xs text-ink-500">closed</p></Card>
          </div>
        )}

        <section className="rounded-2xl border border-ink-900/10 bg-white shadow-sm" aria-labelledby="queue-title">
          <div className="border-b border-ink-900/5 px-4 py-3">
            <h2 id="queue-title" className="text-sm font-bold text-ink-900">Reports to handle</h2>
            <p className="text-xs text-ink-500">Most urgent first. Check a report, then mark the work done with a photo.</p>
          </div>
          {loading ? (
            <div className="space-y-3 p-4">{[0, 1].map((i) => <Skeleton key={i} className="h-16 w-full" />)}</div>
          ) : ranked.length === 0 ? (
            <EmptyState>No reports are waiting for you.</EmptyState>
          ) : (
            <ul className="divide-y divide-ink-900/5">
              {ranked.map(({ report: r, score }, i) => (
                <TaskCard key={r.id} item={r} rank={i + 1} score={score} busy={false} onAct={() => setActive(r)} />
              ))}
            </ul>
          )}
        </section>

        {/* The air comes after the work. Where there is no reading the section is not shown. */}
        {hasAir && (
          <details className="group rounded-2xl border border-ink-900/10 bg-white shadow-sm">
            <summary className="focus-ring flex cursor-pointer list-none items-center justify-between px-4 py-3">
              <span className="text-sm font-bold text-ink-900">Air in your ward</span>
              <span className="text-xs text-ink-400">{ago(reading?.ts ?? null)}</span>
            </summary>
            <div className="space-y-4 border-t border-ink-900/5 p-4">
              {loading ? <Skeleton className="h-16 w-16" /> : (
                <div className="flex items-center gap-4">
                  <AqiBadge aqi={reading?.aqi ?? null} />
                  <p className="text-sm text-ink-700">PM2.5 {reading?.pm25 ?? '-'} µg/m³</p>
                </div>
              )}
              {forecast.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-ink-600">Next 48 hours</p>
                  <p className="mb-2 text-xs text-ink-500">The part that comes from your own area is the part you can change.</p>
                  <ForecastChart points={forecast} />
                </div>
              )}
              <AttributionArrow attribution={attribution} />
            </div>
          </details>
        )}

        <Card className="overflow-hidden">
          <div className="h-56"><MapView /></div>
        </Card>
      </div>

      {active && fieldAction(active.status) && (
        <ProofSheet
          action={fieldAction(active.status)!}
          about={active.description ?? '(no description)'}
          suggestion={active.ai_meta?.note_draft ?? null}
          onClose={() => setActive(null)}
          onSend={sendProof}
        />
      )}
    </AppShell>
  )
}

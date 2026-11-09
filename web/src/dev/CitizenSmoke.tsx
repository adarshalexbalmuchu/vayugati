/**
 * Development only: the citizen screens' parts with fixture data, on one page without a login or a database, for scripts/citizen-smoke.mjs.
 * Not imported by the app and not part of the production build.
 */
import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import '../index.css'
import MyReports, { type MyReportItem } from '../components/citizen/MyReports'
import ReportFlow from '../components/citizen/ReportFlow'
import ProofSheet from '../components/field/ProofSheet'
import TaskCard, { type TaskCardItem } from '../components/field/TaskCard'
import { fieldAction } from '../lib/fieldWork'

const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString()
const ITEMS: MyReportItem[] = [
  { id: 101, description: 'Burning: Garbage fire behind the market, smoke since morning', status: 'submitted', created_at: hoursAgo(0.3), incident_id: null },
  { id: 102, description: 'Construction dust: Sand heaps next to the school gate', status: 'verified', created_at: hoursAgo(5), incident_id: 7 },
  { id: 103, description: 'Factory, kiln or mine: Black smoke from the brick kiln near the river', status: 'assigned', created_at: hoursAgo(30), incident_id: 8 },
  { id: 104, description: 'Road dust: Trucks raise dust on the haul road', status: 'acted', created_at: hoursAgo(50), incident_id: 9 },
  { id: 105, description: 'Waste dumped: Dumping beside the canal', status: 'resolved', created_at: hoursAgo(130), incident_id: 10 },
  { id: 106, description: 'Vehicle smoke: A truck idling all night', status: 'rejected', created_at: hoursAgo(200), incident_id: null },
]
const INCIDENT_STATUS: Record<number, string> = { 7: 'evidence_gathering', 8: 'action_dispatched', 9: 'verifying', 10: 'closed' }

const TASKS: (TaskCardItem & { score: number })[] = [
  { id: 201, description: 'Black smoke from the brick kiln near the river', ai_category: 'industrial', photo_url: null, status: 'submitted', created_at: hoursAgo(2), score: 5 },
  { id: 202, description: 'Sand heaps next to the school gate', ai_category: 'construction_dust', photo_url: null, status: 'verified', created_at: hoursAgo(20), score: 3 },
  { id: 203, description: 'Trucks raise dust on the haul road', ai_category: 'road_dust', photo_url: null, status: 'acted', created_at: hoursAgo(40), score: 1 },
]

function Smoke() {
  const [tasks, setTasks] = useState(TASKS)
  const [open, setOpen] = useState<number | null>(null)
  const task = tasks.find((t) => t.id === open) ?? null
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null)
  const [sent, setSent] = useState<string[]>([])
  const w = window as unknown as Record<string, unknown>
  w.__sent = sent
  return (
    <div className="mx-auto max-w-lg space-y-3 bg-ink-50 p-4">
      <ReportFlow
        placeName="Dhanbad"
        coords={coords}
        locating={false}
        onLocate={() => setCoords({ lat: 23.8, lng: 86.4 })}
        onSend={async ({ text }) => {
          await new Promise((r) => setTimeout(r, 150))
          if (text.includes('FAIL')) throw new Error('Could not send your report. It is still here; try again.')
          setSent((s) => [...s, text])
          return 4242
        }}
      />
      <MyReports items={ITEMS} loadIncidentStatus={async (id) => INCIDENT_STATUS[id] ?? null} renderDetails={(it) => <p className="rounded-lg bg-ink-50 p-2 text-xs">Details for {it.id}</p>} />
      <MyReports items={[]} />
      <ul id="field-queue" className="divide-y rounded-2xl bg-white shadow-sm">
        {tasks.map((t, i) => <TaskCard key={t.id} item={t} rank={i + 1} score={t.score} busy={false} onAct={() => setOpen(t.id)} />)}
      </ul>
      {task && fieldAction(task.status) && (
        <ProofSheet
          action={fieldAction(task.status)!}
          about={task.description ?? ''}
          suggestion="Smoke seen from the kiln chimney; owner asked to stop firing."
          onClose={() => setOpen(null)}
          onSend={async ({ note }) => {
            await new Promise((r) => setTimeout(r, 100))
            ;(window as unknown as Record<string, unknown>).__proof = note
            setTasks((ts) => ts.map((x) => (x.id === task.id ? { ...x, status: fieldAction(x.status)!.next } : x)))
            setOpen(null)
          }}
        />
      )}
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<Smoke />)

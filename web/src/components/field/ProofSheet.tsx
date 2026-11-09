import { useState } from 'react'
import { Modal } from '../ui'
import { proofProblems, type FieldAction } from '../../lib/fieldWork'

/**
 * The step where an officer shows what they found or did. It asks the action's question, needs a few words (and a photo for work done), and sends nothing until those are there.
 * The place is taken from the phone when it allows, at the moment of sending, and recorded with the note. It owns only what the officer typed; the sending is the page's.
 */
export interface ProofSheetProps {
  action: FieldAction
  /** One line saying which report this is about. */
  about: string
  /** An AI-drafted note to offer (labelled as a draft): used only if the officer chooses it. */
  suggestion?: string | null
  onClose: () => void
  /** Sends the proof. Throws an Error whose message is safe to show. */
  onSend: (p: { note: string; photo: File | null }) => Promise<void>
}

export default function ProofSheet({ action, about, suggestion, onClose, onSend }: ProofSheetProps) {
  const [note, setNote] = useState('')
  const [photo, setPhoto] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [problems, setProblems] = useState<string[]>([])
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const send = async () => {
    const p = proofProblems(action, { note, hasPhoto: photo != null })
    setProblems(p)
    if (p.length) return
    setSending(true)
    setError(null)
    try {
      await onSend({ note, photo })
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'Could not send. Your note is still here; try again.')
      setSending(false)
    }
  }

  return (
    <Modal title={action.label} onClose={onClose}>
      <p className="line-clamp-2 text-xs text-ink-500">{about}</p>
      <label htmlFor="proof-note" className="mt-3 block text-sm font-semibold text-ink-900">{action.prompt}</label>
      <p className="text-xs text-ink-500">{action.hint}</p>
      <textarea id="proof-note" rows={4} value={note} onChange={(e) => setNote(e.target.value)}
        className="focus-ring mt-2 w-full rounded-xl border border-ink-200 bg-ink-50 px-3 py-2.5 text-sm text-ink-900 outline-none focus:bg-white" />
      {suggestion && note.trim() === '' && (
        <button type="button" onClick={() => setNote(suggestion)} className="focus-ring mt-1 rounded-lg bg-sky-50 px-3 py-1.5 text-left text-xs text-sky-900 hover:bg-sky-100">
          <span className="font-semibold">AI draft, check it before use:</span> {suggestion} <span className="font-semibold underline">Use this</span>
        </button>
      )}
      {preview && <img src={preview} alt="Photo to send" className="mt-3 h-40 w-full rounded-xl object-cover" />}
      <label className="focus-ring mt-3 inline-block cursor-pointer rounded-xl border border-ink-200 px-4 py-2.5 text-sm font-semibold text-ink-800 hover:bg-ink-50">
        {photo ? 'Change photo' : action.needsPhoto ? 'Add a photo (needed)' : 'Add a photo'}
        <input type="file" accept="image/*" capture="environment" className="sr-only"
          onChange={(e) => { const f = e.target.files?.[0] ?? null; setPhoto(f); setPreview(f ? URL.createObjectURL(f) : null) }} />
      </label>
      <p className="mt-1 text-[11px] text-ink-500">Your place is recorded with this note if your phone allows it.</p>
      {problems.length > 0 && <ul role="alert" className="mt-3 space-y-0.5 text-xs font-medium text-red-700">{problems.map((p) => <li key={p}>{p}</li>)}</ul>}
      {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-800">{error}</p>}
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" onClick={onClose} disabled={sending} className="focus-ring rounded-lg px-3 py-2 text-sm font-medium text-ink-600 hover:bg-ink-50">Cancel</button>
        <button type="button" onClick={send} disabled={sending} className="focus-ring rounded-lg bg-brand-600 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60">
          {sending ? 'Sending…' : action.label}
        </button>
      </div>
    </Modal>
  )
}

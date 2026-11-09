import { useEffect, useRef, useState } from 'react'
import { MAX_TEXT, REPORT_CATEGORIES, STRINGS, composeDescription, referenceCode, reportProblems } from '../../lib/citizenReport'

/**
 * Report a problem in three short steps: what, where, photo and send. It owns only what the citizen typed; sending, the location lookup and the photo upload are the page's, passed in.
 * After a successful send it shows a receipt with a reference number and what happens next, so a report never just disappears.
 */
export interface ReportFlowProps {
  /** The place the report will be filed under (ward or district), shown so the citizen knows where it goes. */
  placeName: string | null
  coords: { lat: number; lng: number } | null
  locating: boolean
  onLocate: () => void
  /** Sends the report. Resolves with the new report's number; throws an Error whose message is safe to show. */
  onSend: (draft: { text: string; photo: File | null }) => Promise<number>
}

const STEPS = [STRINGS.stepWhat, STRINGS.stepWhere, STRINGS.stepSend]

export default function ReportFlow({ placeName, coords, locating, onLocate, onSend }: ReportFlowProps) {
  const [open, setOpen] = useState(false)
  const [step, setStep] = useState(0)
  const [category, setCategory] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [photo, setPhoto] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [problems, setProblems] = useState<string[]>([])
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [receipt, setReceipt] = useState<number | null>(null)
  const headRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])
  useEffect(() => { if (open) headRef.current?.focus() }, [step, open, receipt])

  const reset = () => { setStep(0); setCategory(null); setText(''); setPhoto(null); setPreview(null); setProblems([]); setError(null); setReceipt(null); setOpen(false) }

  const next = () => {
    if (step === 0) {
      const p = reportProblems({ category, text, hasLocation: coords != null })
      setProblems(p)
      if (p.length) return
    }
    setStep((s) => Math.min(2, s + 1))
  }

  const send = async () => {
    setSending(true)
    setError(null)
    try {
      const id = await onSend({ text: composeDescription(category, text), photo })
      setReceipt(id)
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'Could not send. Your report is still here; try again.')
    } finally {
      setSending(false)
    }
  }

  if (receipt != null) {
    return (
      <section className="rounded-2xl border border-green-200 bg-green-50 p-5" aria-labelledby="receipt-title">
        <h2 id="receipt-title" ref={headRef} tabIndex={-1} className="text-base font-bold text-green-900 outline-none">{STRINGS.receiptTitle}</h2>
        <p className="mt-1 text-sm text-green-900">Your reference: <span className="font-mono font-bold">{referenceCode(receipt)}</span></p>
        <p className="mt-2 text-sm text-green-900">{STRINGS.receiptNext}</p>
        <button type="button" onClick={reset} className="focus-ring mt-4 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-green-900 shadow-sm ring-1 ring-green-300 hover:bg-green-100">Report another</button>
      </section>
    )
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="focus-ring flex w-full items-center gap-3 rounded-2xl bg-brand-600 px-5 py-4 text-left text-white shadow-sm transition hover:bg-brand-700">
        <span aria-hidden="true" className="flex h-10 w-10 items-center justify-center rounded-full bg-white/20 text-2xl leading-none">+</span>
        <span>
          <span className="block text-base font-bold">{STRINGS.reportTitle}</span>
          <span className="block text-xs text-white/80">{STRINGS.reportLead}</span>
        </span>
      </button>
    )
  }

  return (
    <section className="rounded-2xl border border-ink-900/10 bg-white shadow-sm" aria-labelledby="report-title">
      <div className="flex items-center justify-between border-b border-ink-900/5 px-5 py-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-widest text-ink-400">{STRINGS.reportTitle}{placeName ? ` · ${placeName}` : ''}</p>
          <h2 id="report-title" ref={headRef} tabIndex={-1} className="text-base font-bold text-ink-900 outline-none">{STEPS[step]}</h2>
        </div>
        <button type="button" onClick={reset} className="focus-ring rounded-md px-2 py-1 text-xs text-ink-500 hover:bg-ink-50">Cancel</button>
      </div>
      <ol className="flex gap-1 px-5 pt-3" aria-label="Steps">
        {STEPS.map((s, i) => <li key={s} aria-current={i === step ? 'step' : undefined} className={`h-1 flex-1 rounded-full ${i <= step ? 'bg-brand-600' : 'bg-ink-200'}`} />)}
      </ol>

      <div className="px-5 py-4">
        {step === 0 && (
          <div>
            <div role="radiogroup" aria-label="Kind of problem" className="grid grid-cols-2 gap-2">
              {REPORT_CATEGORIES.map((c) => (
                <button key={c.key} type="button" role="radio" aria-checked={category === c.key} onClick={() => setCategory(c.key)}
                  className={`focus-ring rounded-xl border px-3 py-2 text-left transition ${category === c.key ? 'border-brand-600 bg-brand-50 ring-1 ring-brand-600' : 'border-ink-200 hover:bg-ink-50'}`}>
                  <span className="block text-sm font-semibold text-ink-900">{c.label}</span>
                  <span className="block text-[11px] leading-tight text-ink-500">{c.hint}</span>
                </button>
              ))}
            </div>
            <label htmlFor="report-text" className="mt-4 block text-sm font-semibold text-ink-800">Describe it</label>
            <textarea id="report-text" rows={3} value={text} maxLength={MAX_TEXT + 50} onChange={(e) => setText(e.target.value)}
              placeholder="Where it is and what you see: for example, a garbage fire behind the market, smoke since morning."
              className="focus-ring mt-1 w-full rounded-xl border border-ink-200 bg-ink-50 px-3 py-2.5 text-sm text-ink-900 outline-none focus:bg-white" />
            <p className="mt-1 text-right text-[11px] text-ink-400">{text.trim().length}/{MAX_TEXT}</p>
          </div>
        )}

        {step === 1 && (
          <div>
            <p className="text-sm text-ink-700">{STRINGS.noLocation}</p>
            <button type="button" onClick={onLocate} disabled={locating} className="focus-ring mt-3 rounded-xl border border-ink-200 px-4 py-2.5 text-sm font-semibold text-ink-800 hover:bg-ink-50 disabled:opacity-60">
              {locating ? STRINGS.locating : coords ? STRINGS.locationAdded : STRINGS.useLocation}
            </button>
            {coords && <p className="mt-2 text-xs text-green-800">{STRINGS.locationAdded}.</p>}
            <p className="mt-3 text-[11px] leading-snug text-ink-500">{STRINGS.locationNote}</p>
          </div>
        )}

        {step === 2 && (
          <div>
            <div className="rounded-xl bg-ink-50 px-3 py-2.5 text-xs text-ink-700">
              <p><span className="font-semibold">Problem:</span> {REPORT_CATEGORIES.find((c) => c.key === category)?.label}</p>
              <p className="mt-0.5 line-clamp-3"><span className="font-semibold">You wrote:</span> {text.trim()}</p>
              <p className="mt-0.5"><span className="font-semibold">Location:</span> {coords ? 'added' : 'not added'}</p>
            </div>
            {preview && <img src={preview} alt="Your photo" className="mt-3 h-40 w-full rounded-xl object-cover" />}
            <label className="focus-ring mt-3 inline-block cursor-pointer rounded-xl border border-ink-200 px-4 py-2.5 text-sm font-semibold text-ink-800 hover:bg-ink-50">
              {photo ? STRINGS.changePhoto : STRINGS.addPhoto}
              <input type="file" accept="image/*" capture="environment" className="sr-only"
                onChange={(e) => { const f = e.target.files?.[0] ?? null; setPhoto(f); setPreview(f ? URL.createObjectURL(f) : null) }} />
            </label>
            <p className="mt-1 text-[11px] text-ink-500">A photo is optional, and it helps the team a lot.</p>
          </div>
        )}

        {problems.length > 0 && step === 0 && (
          <ul role="alert" className="mt-3 space-y-0.5 text-xs font-medium text-red-700">{problems.map((p) => <li key={p}>{p}</li>)}</ul>
        )}
        {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-800">{error}</p>}
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-ink-900/5 px-5 py-3">
        <button type="button" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0 || sending} className="focus-ring rounded-lg px-3 py-2 text-sm font-medium text-ink-600 hover:bg-ink-50 disabled:invisible">{STRINGS.back}</button>
        {step < 2 ? (
          <button type="button" onClick={next} className="focus-ring rounded-lg bg-brand-600 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-700">{STRINGS.next}</button>
        ) : (
          <button type="button" onClick={send} disabled={sending} className="focus-ring rounded-lg bg-brand-600 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60">{sending ? STRINGS.sending : STRINGS.send}</button>
        )}
      </div>
    </section>
  )
}

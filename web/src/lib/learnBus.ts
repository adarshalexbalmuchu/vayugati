/**
 * "Learn more": a card on the map (plain DOM) asks for the fuller view of what it is about; the map's React side opens it
 * (components/geography/LearnPanel.tsx).
 */
import type { RecordKind } from './records'

export type LearnKind = 'river' | 'dam' | 'district' | 'basin' | RecordKind
export interface LearnSubject { kind: LearnKind; slug: string }

const OPEN = 'vg:learn'

export function openLearn(subject: LearnSubject): void {
  window.dispatchEvent(new CustomEvent<LearnSubject>(OPEN, { detail: subject }))
}

export function onOpenLearn(cb: (subject: LearnSubject) => void): () => void {
  const h = (e: Event) => cb((e as CustomEvent<LearnSubject>).detail)
  window.addEventListener(OPEN, h)
  return () => window.removeEventListener(OPEN, h)
}

/** The button a card carries. */
export function learnButton(subject: LearnSubject, text = 'Learn more'): HTMLButtonElement {
  const b = document.createElement('button')
  b.type = 'button'
  b.className = 'focus-ring block w-full rounded-md bg-accent-500 px-2.5 py-2 text-center text-xs font-semibold text-white shadow-sm hover:bg-accent-600'
  b.textContent = text
  b.setAttribute('data-learn', `${subject.kind}/${subject.slug}`)
  b.addEventListener('click', () => openLearn(subject))
  return b
}

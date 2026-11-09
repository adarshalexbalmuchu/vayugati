import { describe, expect, it } from 'vitest'
import { categoryWords, composeFieldNote, fieldAction, priorityWords, proofProblems } from './fieldWork'

describe('field officer rules', () => {
  it('lets an officer check a new report and finish work on a checked one, and nothing else', () => {
    expect(fieldAction('submitted')?.next).toBe('verified')
    expect(fieldAction('verified')?.next).toBe('acted')
    expect(fieldAction('assigned')?.next).toBe('acted')
    expect(fieldAction('acted')).toBeNull()
    expect(fieldAction('resolved')).toBeNull()
  })

  it('never offers a one-tap resolve: no action leads to "resolved"', () => {
    for (const s of ['submitted', 'verified', 'assigned', 'acted', 'resolved', 'rejected']) expect(fieldAction(s)?.next).not.toBe('resolved')
  })

  it('needs a note to check, and a note and a photo for work done', () => {
    const check = fieldAction('submitted')!
    const done = fieldAction('verified')!
    expect(proofProblems(check, { note: 'ok', hasPhoto: false })).toHaveLength(1)
    expect(proofProblems(check, { note: 'Fire is out, ash left behind', hasPhoto: false })).toEqual([])
    expect(proofProblems(done, { note: 'Cleared the heap and wet the road', hasPhoto: false })).toEqual(['Add a photo of the place.'])
    expect(proofProblems(done, { note: '', hasPhoto: false })).toHaveLength(2)
    expect(proofProblems(done, { note: 'Cleared the heap and wet the road', hasPhoto: true })).toEqual([])
  })

  it('writes the officer words first, then the photo and the place', () => {
    expect(composeFieldNote({ note: '  Heap cleared  ' })).toBe('Heap cleared')
    expect(composeFieldNote({ note: 'Heap cleared', photoUrl: 'https://x/p.jpg', coords: { lat: 23.123456, lng: 86.1 } }))
      .toBe('Heap cleared\nPhoto: https://x/p.jpg\nPlace: 23.12346, 86.10000')
  })

  it('names categories in plain words', () => {
    expect(categoryWords('open_burning')).toBe('Burning')
    expect(categoryWords(null)).toBe('Not yet sorted')
    expect(categoryWords('something_new')).toBe('Something else')
  })

  it('shows priority as a word', () => {
    expect(priorityWords(5).label).toBe('High')
    expect(priorityWords(3).label).toBe('Medium')
    expect(priorityWords(1).label).toBe('Low')
  })
})

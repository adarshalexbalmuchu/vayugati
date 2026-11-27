import { describe, expect, it } from 'vitest'
import { answerMarks } from './answerMarks'

describe('what an answer shows on the map', () => {
  it('numbers the districts of a ranking', () => {
    expect(answerMarks([{ type: 'rank', districts: ['Latehar', 'Chatra'], opened: false }], null).districts).toEqual([{ name: 'Latehar', rank: 1 }, { name: 'Chatra', rank: 2 }])
  })

  it('marks every district an answer compares, each once', () => {
    const m = answerMarks([{ type: 'facts', district: 'Ranchi' }, { type: 'facts', district: 'Dhanbad' }, { type: 'facts', district: 'Ranchi' }], null)
    expect(m.districts.map((d) => d.name)).toEqual(['Ranchi', 'Dhanbad'])
  })

  it('takes numbers from the first ranking only', () => {
    const m = answerMarks([{ type: 'rank', districts: ['A', 'B'], opened: false }, { type: 'rank', districts: ['B', 'C'], opened: false }], null)
    expect(m.districts).toEqual([{ name: 'A', rank: 1 }, { name: 'B', rank: 2 }, { name: 'C', rank: null }])
  })

  it('names the place an answer goes to', () => {
    const m = answerMarks([{ type: 'place', name: 'Jhumri Tilaiya', lng: 85.5, lat: 24.4 }], null)
    expect(m).toEqual({ districts: [], places: [{ name: 'Jhumri Tilaiya', lng: 85.5, lat: 24.4 }] })
  })

  it('marks no district when the answer opens one', () => {
    expect(answerMarks([{ type: 'open', district: 'Latehar' }, { type: 'facts', district: 'Latehar' }], null).districts).toEqual([])
    expect(answerMarks([{ type: 'rank', districts: ['A'], opened: true }], null).districts).toEqual([])
  })

  it('does not mark the district already open for its own figures, but does mark others', () => {
    expect(answerMarks([{ type: 'facts', district: 'Ranchi' }], 'Ranchi').districts).toEqual([])
    expect(answerMarks([{ type: 'facts', district: 'Dhanbad' }], 'Ranchi').districts).toHaveLength(1)
  })

  it('marks nothing for an answer that shows something else, so old marks are taken away', () => {
    expect(answerMarks([{ type: 'moved' }], null)).toEqual({ districts: [], places: [] })
  })
})

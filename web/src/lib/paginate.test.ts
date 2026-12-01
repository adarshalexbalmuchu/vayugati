import { describe, expect, it } from 'vitest'
import { paginate, type PageItem } from './paginate'

const block = (height: number, more: Partial<PageItem> = {}): PageItem => ({ height, ...more })

describe('filling the report’s pages', () => {
  it('fills a page and goes on to the next, keeping the order', () => {
    expect(paginate([block(40), block(40), block(40), block(40), block(40)], 100)).toEqual([[0, 1], [2, 3], [4]])
  })

  it('never leaves a heading alone at the foot of a page', () => {
    expect(paginate([block(70), block(20, { keepWithNext: true }), block(30)], 100)).toEqual([[0], [1, 2]])
  })

  it('counts a table head on each page the table is on, and a continued line where a section runs over', () => {
    const row = block(20, { group: 't', headHeight: 30, section: 's', contHeight: 15 })
    // first page: 30 + 20 + 20 + 20 = 90; the fourth row would make 110. Second page: 15 + 30 + 20 + 20 = 85
    expect(paginate([row, row, row, row, row], 100)).toEqual([[0, 1, 2], [3, 4]])
    expect(paginate([row, row, row, row, row, row, row], 100)).toEqual([[0, 1, 2], [3, 4], [5, 6]])
  })

  it('gives a block taller than a page a page of its own, and makes no empty pages', () => {
    expect(paginate([block(10), block(300), block(10)], 100)).toEqual([[0], [1], [2]])
    expect(paginate([block(300)], 100)).toEqual([[0]])
    expect(paginate([], 100)).toEqual([])
  })
})

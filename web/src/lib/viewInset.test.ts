import { describe, expect, it } from 'vitest'
import { SMALLEST, pickFree } from './viewInset'

const below = { x: 8, y: 250, w: 344, h: 120 }
const beside = { x: 190, y: 130, w: 160, h: 130 }

describe('which free part of the view shows the area', () => {
  it('takes the part that shows a wide area largest, shrinking it to fit', () => {
    const got = pickFree([beside, below], { w: 340, h: 130 })
    expect(got.box).toBe(below)
    expect(got.scale).toBeCloseTo(120 / 130)
  })

  it('takes the part beside the card for a tall area where under it is flat', () => {
    expect(pickFree([{ ...below, h: 40 }, beside], { w: 150, h: 200 }).box).toBe(beside)
  })

  it('never enlarges, and takes the roomier of two parts that both hold it', () => {
    const got = pickFree([beside, below], { w: 50, h: 50 })
    expect(got).toEqual({ box: below, scale: 1 })
  })

  it('does not shrink without limit', () => {
    expect(pickFree([{ x: 0, y: 0, w: 30, h: 30 }], { w: 340, h: 130 }).scale).toBe(SMALLEST)
  })

  it('with the visitor’s own view takes the largest part and sets no scale', () => {
    expect(pickFree([beside, below], null)).toEqual({ box: below, scale: 1 })
  })
})

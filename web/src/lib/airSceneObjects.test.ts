import { describe, expect, it } from 'vitest'
import { blockKey } from './airSceneObjects'

describe('buildings and trees in blocks', () => {
  it('puts nearby points in one square block and distant ones in another, on both sides of the middle', () => {
    expect(blockKey(10, 20, 350)).toBe(blockKey(300, 340, 350))
    expect(blockKey(10, 20, 350)).not.toBe(blockKey(360, 20, 350))
    expect(blockKey(-10, -20, 350)).toBe('-1_-1')
  })
})

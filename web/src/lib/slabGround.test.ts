import { describe, expect, it } from 'vitest'
import { isSlabGroundKey, slabGroundAfter, slabGroundTicks } from './slabGround'
import { DRAPE_KEYS } from './airSceneDrape'

describe('the two ground ticks in 3D', () => {
  it('are the layers the 3D view does not drape', () => {
    expect(isSlabGroundKey('satellite') && isSlabGroundKey('elevation')).toBe(true)
    expect(isSlabGroundKey('relief')).toBe(false)
    expect(DRAPE_KEYS.some(isSlabGroundKey)).toBe(false)
  })

  it('say what is on screen: a photograph of any year, or the height colours', () => {
    for (const photo of ['aerial', 'sharp', '2025', '2000']) expect(slabGroundTicks(photo)).toEqual({ satellite: true, elevation: false })
    expect(slabGroundTicks('colours')).toEqual({ satellite: false, elevation: true })
  })

  it('switch the picture, and unticking one shows the other', () => {
    expect(slabGroundAfter('elevation', true)).toBe('colours')
    expect(slabGroundAfter('elevation', false)).toBe('aerial')
    expect(slabGroundAfter('satellite', true)).toBe('aerial')
    expect(slabGroundAfter('satellite', false)).toBe('colours')
  })
})

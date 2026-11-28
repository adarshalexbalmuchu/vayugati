import { describe, expect, it } from 'vitest'
import { aerialZoom, tileAt } from './airSceneAerial'

const BOX: [number, number, number, number] = [86.4104, 23.7779, 86.4496, 23.8141] // the 2 km trial circle in Dhanbad

describe('aerial picture for small slabs', () => {
  it('numbers tiles the Web Mercator way', () => {
    expect(tileAt(0, 0, 1)).toEqual({ x: 1, y: 1 })
    expect(tileAt(-180, 0, 3).x).toBe(0)
  })

  it('takes the finest zoom whose picture still fits the graphics card', () => {
    const z = aerialZoom(BOX, 4096)
    const width = (tileAt(BOX[2], BOX[1], z).x - tileAt(BOX[0], BOX[3], z).x) * 256
    expect(width).toBeLessThanOrEqual(4096)
    expect(width * 2).toBeGreaterThan(4096 * 0.9)
    expect(aerialZoom(BOX, 2048)).toBe(z - 1)
  })
})

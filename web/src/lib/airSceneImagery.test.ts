import { describe, expect, it } from 'vitest'
import { no2Sources, sourcesFor, type LandsatIndex, type No2Index } from './airSceneImagery'

const idx: LandsatIndex = {
  base: [
    { name: 'state_r0c0', bbox: [83, 24, 85, 25] },
    { name: 'state_r0c1', bbox: [85, 24, 87, 25] },
    { name: 'state_r1c1', bbox: [85, 22, 87, 24] },
  ],
  areas: { jharia: { label: 'Jharia', bbox: [86.05, 23.55, 86.6, 23.95] } },
}

describe('ground picture sources', () => {
  it('uses a close-up alone when it covers the whole area', () => {
    const s = sourcesFor([86.12, 23.6, 86.6, 23.92], idx, '/p/', '2025')
    expect(s).toEqual([{ url: '/p/landsat/jharia_2025.jpg', bbox: [86.05, 23.55, 86.6, 23.95] }])
  })

  it('joins the state pictures that overlap, then lays a close-up on top', () => {
    const s = sourcesFor([86.1, 23.5, 87, 24.1], idx, '/p/', '2000')
    expect(s.map((x) => x.url)).toEqual(['/p/landsat/state_r0c1_2000.jpg', '/p/landsat/state_r1c1_2000.jpg', '/p/landsat/jharia_2000.jpg'])
  })

  it('leaves out pictures that do not touch the area', () => {
    const s = sourcesFor([83.2, 24.2, 84.5, 24.9], idx, '/p/', '2025')
    expect(s.map((x) => x.url)).toEqual(['/p/landsat/state_r0c0_2025.jpg'])
  })
})

describe('satellite NO2 pictures', () => {
  const no2: No2Index = {
    years: [{ key: '2019' }, { key: '2025' }],
    pieces: [
      { name: 'state_r0c0', bbox: [83, 24, 85, 25] },
      { name: 'state_r0c1', bbox: [85, 24, 87, 25] },
      { name: 'state_r1c1', bbox: [85, 22, 87, 24] },
    ],
    source: 'Sentinel-5P',
  }
  it('takes the pieces of the chosen year that touch the area', () => {
    expect(no2Sources([86.1, 23.5, 87, 24.1], no2, '/p/', '2023').map((s) => s.url)).toEqual(['/p/no2/state_r0c1_2023.png', '/p/no2/state_r1c1_2023.png'])
  })
  it('takes none when the area is outside every piece', () => {
    expect(no2Sources([70, 10, 71, 11], no2, '/p/', '2025')).toEqual([])
  })
})

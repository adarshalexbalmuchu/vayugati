import { readFileSync } from 'node:fs'
import type { Position } from 'geojson'
import { describe, expect, it } from 'vitest'
import { AIRPORTS, FRESH_MS, humidityFrom, measuredFor, type AirportReport } from './airportWeather'

/** Where each airport reports from (latitude, longitude in the service's own records). */
const AT: Record<string, [number, number]> = {
  VERC: [23.314, 85.322], VEDO: [24.446, 86.707], VEJS: [22.813, 86.169],
  VEBS: [20.244, 85.818], VEJH: [21.914, 84.05], VERK: [22.256, 84.816],
}

function inRing(x: number, y: number, ring: Position[]): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x1, y1] = ring[i], [x2, y2] = ring[j]
    if (y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) inside = !inside
  }
  return inside
}

describe('the airport list', () => {
  it('puts each airport in the district its position falls in', () => {
    for (const a of AIRPORTS) {
      const fc = JSON.parse(readFileSync(`public/city-packs/${a.state}/districts.geojson`, 'utf8'))
      const [lat, lon] = AT[a.icao]
      const found = fc.features.find((f: { geometry: { type: string; coordinates: never } }) => {
        const polys: Position[][][] = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
        return polys.some((p) => inRing(lon, lat, p[0]))
      })
      expect(found?.properties.name, a.icao).toBe(a.district)
    }
  })
})

describe('the pass-through', () => {
  it('asks for exactly the listed airports, on the site and on a laptop', () => {
    const ids = `metar?ids=${AIRPORTS.map((a) => a.icao).join(',')}&format=json`
    expect(readFileSync('vercel.json', 'utf8')).toContain(ids)
    expect(readFileSync('vite.config.ts', 'utf8')).toContain(ids)
  })
})

describe('humidityFrom', () => {
  it('is 100% when the air is at its dew point, and lower when it is warmer', () => {
    expect(humidityFrom(20, 20)).toBeCloseTo(100)
    expect(humidityFrom(30, 20)).toBeCloseTo(55, 0)
  })
})

describe('measuredFor', () => {
  const now = Date.UTC(2026, 11, 19, 19, 10)
  const at = (minutesAgo: number) => (now - minutesAgo * 60_000) / 1000
  const reports: AirportReport[] = [
    { icaoId: 'VEBS', obsTime: at(40), temp: 16, dewp: 12 },
    { icaoId: 'VEBS', obsTime: at(10), temp: 15, dewp: 12 },
    { icaoId: 'VERK', obsTime: at(FRESH_MS / 60_000 + 1), temp: 18, dewp: 8 },
  ]

  it('gives the district the latest report of its airport, with the time in India', () => {
    expect(measuredFor(reports, 'odisha', 'Khordha', now)).toMatchObject({ place: 'Bhubaneswar airport', tempC: 15, time: '00:30' })
  })

  it('has nothing for an old report, a district without an airport, or the same name in another state', () => {
    expect(measuredFor(reports, 'odisha', 'Sundargarh', now)).toBeNull()
    expect(measuredFor(reports, 'odisha', 'Angul', now)).toBeNull()
    expect(measuredFor(reports, 'jharkhand', 'Khordha', now)).toBeNull()
  })
})

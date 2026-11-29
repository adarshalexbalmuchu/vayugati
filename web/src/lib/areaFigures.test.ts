import { describe, expect, it } from 'vitest'
import raw from '../../public/city-packs/jharkhand/district_profiles.json?raw'
import { districtCharts, districtCsv } from './areaFigures'
import type { ProfilesDoc } from '../components/map/context/profiles'

const doc = JSON.parse(raw) as ProfilesDoc

describe('district charts and download', () => {
  it('charts only published parts: land cover, forest by density and ground water blocks add up to their own figures', () => {
    for (const [name, p] of Object.entries(doc.districts)) {
      const charts = Object.fromEntries(districtCharts(name, doc).map((c) => [c.key, c]))
      const sum = (key: string) => charts[key].parts.reduce((a, x) => a + x.value, 0)
      if (charts.forest) expect(Math.abs(sum('forest') - (p.forest_km2 as number)), name).toBeLessThan(0.1)
      if (charts.groundwater) expect(sum('groundwater'), name).toBe(Object.values(p.groundwater!.blocks).reduce((a, b) => a + b, 0))
      if (charts.landcover) expect(Math.abs(sum('landcover') - 100), name).toBeLessThan(1)
    }
  })

  it('gives every downloaded row a source, and marks land cover as an estimate', () => {
    for (const name of Object.keys(doc.districts)) {
      const rows = districtCsv(name, doc).split('\r\n')
      expect(rows[0]).toBe('district,topic,item,value,unit,source')
      expect(rows.length, name).toBeGreaterThan(5)
      for (const row of rows.slice(1)) {
        expect(row.endsWith(','), row).toBe(false)
        if (row.includes(',Land cover,')) expect(row).toContain('% (estimate)')
      }
    }
  })

  it('downloads one topic on its own', () => {
    const rows = districtCsv('Dhanbad', doc, null, 'Forest').split('\r\n').slice(1)
    expect(rows.length).toBeGreaterThan(2)
    for (const row of rows) expect(row).toContain(',Forest,')
  })

  it('publishes no rain or wind figures by district: they did not hold up against district figures', () => {
    expect(raw).not.toContain('rain_annual_mm')
    for (const name of Object.keys(doc.districts)) expect(districtCsv(name, doc)).not.toMatch(/,(Rain|Wind),/)
  })

  it('has nothing for a district it does not know', () => {
    expect(districtCharts('Nowhere', doc)).toEqual([])
    expect(districtCsv('Nowhere', doc)).toBe('district,topic,item,value,unit,source')
  })
})

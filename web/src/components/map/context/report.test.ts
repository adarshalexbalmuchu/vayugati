import { describe, expect, it } from 'vitest'
import geographyRaw from '../../../../public/city-packs/jharkhand/geography.json?raw'
import profilesRaw from '../../../../public/city-packs/jharkhand/district_profiles.json?raw'
import wellsRaw from '../../../../public/city-packs/jharkhand/waterquality.geojson?raw'
import type { Geography } from '../../../lib/geography'
import { CHART_ROWS, reportSections } from '../../../lib/reportModel'
import type { ProfilesDoc } from './profiles'

const doc = JSON.parse(profilesRaw) as ProfilesDoc
const geography = JSON.parse(geographyRaw) as Geography
const wells = (JSON.parse(wellsRaw) as { features: { properties: Record<string, unknown> }[] }).features.map((f) => f.properties)

describe('the district report', () => {
  it('has a clean section for each subject the district has figures for', () => {
    const ids = reportSections('Chatra', doc, geography, wells).map((s) => s.id)
    expect(ids).toEqual(expect.arrayContaining(['glance', 'st', 'sc', 'landcover', 'forest', 'groundwater', 'wells', 'air', 'plants', 'rivers']))
  })

  it('offers a pie only where the parts make up a whole', () => {
    for (const name of Object.keys(doc.districts)) {
      for (const s of reportSections(name, doc, geography, wells)) {
        if (s.chart?.kinds.includes('pie')) expect(['landcover', 'forest'], `${name} ${s.id}`).toContain(s.id)
        if (s.table) for (const row of s.table.rows) expect(row, `${name} ${s.id}`).toHaveLength(s.table.head.length)
        expect(s.sources.length, `${name} ${s.id}`).toBeGreaterThan(0)
      }
    }
  })

  it('charts the largest tribes and lists every one in the table', () => {
    const tribes = reportSections('Ranchi', doc, geography, wells).find((s) => s.id === 'st')!
    expect(tribes.chart!.parts).toHaveLength(CHART_ROWS)
    expect(tribes.table!.rows.length).toBe(doc.districts.Ranchi.st_groups!.length)
  })

  it('lists only the district’s own wells and marks what is over the limit', () => {
    const section = reportSections('Chatra', doc, geography, wells).find((s) => s.id === 'wells')!
    expect(section.table!.rows).toHaveLength(wells.filter((w) => w.district === 'Chatra').length)
    expect(JSON.stringify(section.table!.rows)).toContain('(over)')
  })

  it('leaves out what a district does not have', () => {
    expect(reportSections('Nowhere', doc, geography, wells)).toEqual([])
    expect(reportSections('Ranchi', doc, null, []).map((s) => s.id)).not.toContain('wells')
  })
})

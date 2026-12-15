import { describe, expect, it } from 'vitest'
import { CONTEXT_GROUPS, CONTEXT_LAYER_DEFS } from '../contextLayers'
import { DISTRICTS_HI, HI } from './hi'
import { toHindi } from './translate'
import { forestHeading, groundWaterHeading, groupHeading, landHeading, monitorHeading, rankHeading } from '../charts'
import { YEAR_TOPICS } from '../../components/map/context/yearTopics'
import builtRaw from '../../../public/city-packs/jharkhand/built.json?raw'
import burnRaw from '../../../public/city-packs/jharkhand/burn.json?raw'
import lightsRaw from '../../../public/city-packs/jharkhand/lights.json?raw'
import no2Raw from '../../../public/city-packs/jharkhand/no2.json?raw'
import rainRaw from '../../../public/city-packs/jharkhand/rain.json?raw'
import waterRaw from '../../../public/city-packs/jharkhand/water.json?raw'
import floodextentRaw from '../../../public/city-packs/jharkhand/floodextent.json?raw'
import raw from '../../../public/city-packs/jharkhand/district_profiles.json?raw'

describe('the Hindi of the map', () => {
  it('has every layer and every layer group', () => {
    const missing = [...CONTEXT_LAYER_DEFS.map((d) => d.label), ...CONTEXT_GROUPS.map((g) => g.label)].filter((label) => !HI[label])
    expect(missing).toEqual([])
  })

  it('has all 24 districts, as the figures spell them', () => {
    const names = Object.keys((JSON.parse(raw) as { districts: Record<string, unknown> }).districts)
    expect(names).toHaveLength(24)
    expect(names.filter((n) => !DISTRICTS_HI[n])).toEqual([])
  })

  it('is written in Devanagari, apart from names of formats', () => {
    for (const [en, hi] of Object.entries(HI)) if (!['2D', '3D', 'CSV'].includes(en)) expect(/[ऀ-ॿ]/.test(hi), en).toBe(true)
  })

  it('translates numbers and district names inside a phrase, keeps the spaces, and leaves the rest alone', () => {
    expect(toHindi('3 on')).toBe('3 चालू')
    expect(toHindi('Forest · 221.2 km²')).toBe('वन · 221.2 वर्ग किमी')
    expect(toHindi('2nd of 24')).toBe('24 में स्थान 2')
    expect(toHindi('Dhanbad report')).toBe('धनबाद की रिपोर्ट')
    expect(toHindi('District · ')).toBe('ज़िला · ')
    expect(toHindi('Ranchi, 29,14,253')).toBe('राँची, 29,14,253')
    expect(toHindi('Global Energy Monitor')).toBeNull()
    expect(toHindi('Annual report')).toBeNull()
  })
})

describe('the chart headings in Hindi', () => {
  it('are all matched, so none is left half English', () => {
    const headings = [
      landHeading(['Tree cover', 'Cropland'], [34, 31]), groundWaterHeading(['Over Exploited', 'Safe']), groundWaterHeading(['Critical']), groundWaterHeading(['Safe', 'Safe']),
      rankHeading('population', 'Dhanbad', '26,84,487', 2, 24), rankHeading('forest', 'Latehar', '55.5%', 1, 24),
      monitorHeading('Dhanbad', 2, 5, 1, 24), monitorHeading('Ranchi', 0, 1, 1, 24), monitorHeading('Gumla', 0, 0, 1, 24),
      forestHeading([{ label: 'Open', value: 9 }, { label: 'Very dense', value: 1 }]), groupHeading('st', 'Santal', '1,82,173'), 'Largest town here: Dhanbad, 11,62,472 people',
    ]
    for (const h of headings) {
      const hi = toHindi(h)
      expect(hi, h).not.toBeNull()
      expect(hi, h).not.toMatch(/\b(districts|blocks|people|squares|forest|here)\b/)
    }
  })
})

describe('the water card and the ground at a point in Hindi', () => {
  const english = [
    'Downstream: what the water passes', 'Upstream: what drains into this point', 'The ground at this point', 'Height above sea level', 'Steepness', 'Falls towards', 'no clear direction: nearly level',
    'Where does water from here go? What drains into it?', 'north-east', 'about 412 m', 'Strongly sloping (10 to 15 %)', 'Flat to very gently sloping (under 2 %)', 'Very steep (over 60 %)',
    '5 to 10 %, faces north-east', 'Slope under 2 %, no clear direction',
    'at the start', '3.2 km down, 0.4 km off the path, 1,200 people in 2011', '12.5 km down, no one counted in 2011', 'the path runs through it, 4 km down', '6 km down, on Damodar',
    '93.6 km down, boundary 0.4 km off the path, 13,513 people in 2011', '14.8 km down, centre point 0.9 km off the path (no boundary mapped), 26,981 people in 2011',
    'and 3 more further down', 'and 2 more', 'Show fewer', '2 without a name on the map', 'and 1 without a name on the map', 'Unnamed lake or pond',
    'Nothing mapped lies within 1 km of the path.', 'Nothing mapped lies on the land that drains to this point.',
    'Mapped features within 1 km of the modelled surface-water path, ordered by distance downstream.',
    'If something were spilled or let out at this point, the surface water would pass these, within 1 km of its path, in the order it reaches them.',
    'The land inside the blue area sends its water here (and more beyond the mapped area).',
    'The path is about 38.4 km long. Only what is mapped is listed (mines, plants and yards are a partial list). A town is tested by its mapped boundary (which can take in farmland or forest) where it has one, otherwise (and for every village) by its centre point. Population is Census 2011 for the whole settlement, not the corridor. It shows where surface water goes, not how much, and not whether anything reaches the people or places named: it is not a measure of pollution or flooding.',
    'Counted by each place’s centre point inside the blue area. Villages and towns are from Census 2011; mines, plants and yards are what is mapped, a partial list. Being upstream does not mean a place sends anything to this point.',
    'Water that falls here runs 38.4 km, then it leaves Jharkhand. Within 1 km of that path the map shows 2 towns, 5 villages, 1 dam and 3 mines, plants or yards.',
    'Water that falls here runs about 12 km, then it leaves the area shown here. The map shows nothing within 1 km of that path.',
    'Water that falls here runs out of Jharkhand at once: this point is at the state’s edge. Within 1 km of that path the map shows 1 lake or pond.',
    'Dhanbad, Jharia and 2 more', '48 (largest: Barwadih, Kenduadih, Putki)',
    'Height and ground are for the point itself, from the FABDEM elevation model (University of Bristol, 30 m, as it was in 2011 to 2015): an estimate. Steepness classes: FAO Guidelines for soil description (2006).',
    'From the FABDEM elevation model, about 90 m: an estimate. Steepness classes: FAO (2006).',
  ]
  it('leaves no sentence in English', () => {
    for (const e of english) {
      const hi = toHindi(e)
      expect(hi, e).not.toBeNull()
      expect((hi ?? '').replace('FAO Guidelines for soil description', '').replace('University of Bristol', ''), e).not.toMatch(/\b(the|and|of|km down|people|more|from|within)\b/)
    }
  })
  it('turns the list buttons both ways', () => {
    expect(toHindi('Show fewer')).toBe('कम दिखाएँ')
    expect(toHindi('and 85 more further down')).toBe('और 85 अन्य आगे')
  })
  it('keeps the figures', () => {
    expect(toHindi('3.2 km down, 0.4 km off the path, 1,200 people in 2011')).toBe('3.2 किमी आगे, रास्ते से 0.4 किमी दूर, 2011 में 1,200 लोग')
    expect(toHindi('Slope under 2 %, no clear direction')).toBe('ढलान 2 % से कम, कोई साफ़ दिशा नहीं')
    expect(toHindi('5 to 10 %, faces north-east')).toBe('5 से 10 %, उत्तर-पूर्व की ओर')
    expect(toHindi('Water that falls here runs 38.4 km, then it leaves Jharkhand. Within 1 km of that path the map shows 2 towns, 5 villages, 1 dam and 3 mines, plants or yards.'))
      .toBe('यहाँ गिरा पानी 38.4 किमी बहता है, फिर झारखंड से बाहर चला जाता है। उस रास्ते के 1 किमी के भीतर नक्शे में 2 नगर, 5 गाँव, 1 बाँध और 3 खदानें, संयंत्र या भट्ठे हैं।')
  })

  it('has Hindi for every word of the compare-two-years cards', () => {
    const manifests = [builtRaw, burnRaw, lightsRaw, no2Raw, rainRaw, waterRaw, floodextentRaw]
    const english: string[] = []
    for (const t of Object.values(YEAR_TOPICS)) {
      english.push(t.kicker, t.heading, t.explain, t.limits, t.source, t.caution, ...t.key_.map((k) => k[1]), ...t.places.flatMap((p) => [p.label, p.note]))
      if (t.brighten) english.push(t.brighten.label, t.brighten.note)
    }
    for (const text of manifests) {
      const doc = JSON.parse(text) as { years: { note?: string }[] }
      english.push(...doc.years.map((y) => y.note ?? '').filter(Boolean))
    }
    expect(english.filter((t) => toHindi(t) == null)).toEqual([])
  })

  it('says the changing sentences of the tree cover loss card in Hindi', () => {
    expect(toHindi('Jharkhand · 2001\u20132025')).toBe('झारखंड · 2001\u20132025')
    expect(toHindi('Ranchi district · 2001\u20132025')).toBe('राँची ज़िला · 2001\u20132025')
    expect(toHindi('Tree cover lost between 2001 and 2023')).toContain('2001 से 2023')
    expect(toHindi('Up 573 ha from 2022. Click a bar to see another year.')).toContain('573 हेक्टेयर अधिक')
    expect(toHindi('2023: 724 ha')).toBe('2023: 724 हेक्टेयर')
    expect(toHindi('Temporarily hidden during comparison: Major rivers (India-WRIS), Towns and villages (Census 2011). They come back when you close it.')).toContain('तुलना के दौरान')
  })
})

describe('where this area’s water comes from, in Hindi', () => {
  const english = [
    'Where does this area’s water come from?', 'Where does Ranchi’s water come from?', 'Where its water comes from', 'Where this area’s water comes from', 'Land in the area', 'Where water comes in', 'Where water goes out',
    'Ranchi gets surface water from about 4,210 km² of land outside it, brought in by 4 major rivers (Subarnarekha, Damodar, Karo, Koel) and 47 smaller streams. Water leaves it by 4 major rivers (Subarnarekha, Damodar, Koel, Karo) and 60 smaller streams.',
    'Pakur gets surface water from at least 120 km² of land outside it, brought in by the major river (Ganga) and 3 smaller streams.',
    'In the model no stream of any size enters The 5 km circle from outside: the water that reaches it falls on it. Water leaves it by 2 smaller streams.',
    '47 smaller streams', 'runs along or across the border in several places; up to about 3,586 km² drained where it enters', 'the largest about 898 km² drained as it leaves'.replace('the largest about', 'the largest about'),
    'crosses the border 2 times; up to about 515 km² drained as it leaves',
    '3 blocks: 1 over-exploited, 2 safe', 'Rated over-exploited: Angara (Ranchi), Burmu and 2 more.',
    'Tree cover 31.2%, Cropland 40%, Built-up 3.1%', 'Subarnarekha sub-basin, Subarnarekha basin; Damodar sub-basin, Ganga basin',
    'on Barakar, land draining to it about 936 km² (modelled), 376.95 million m³ stored when full, 30.18 m high, built 1953, Hydropower / Water Supply / Flood Control, Damodar Valley Corporation',
    'Its water runs 61.8 km, then it leaves Jharkhand. Within 1 km of that path the map shows 3 towns, 27 villages and 1 dam.',
    'Its water runs 90 km, to the Panchet reservoir, where the model stops (it does not follow water through a dam). The map shows nothing within 1 km of that path.',
    'Upstream: what drains into this area', 'The land inside the blue area sends its water into the area (and more beyond the mapped area).',
    'The largest 3 streams that leave the area, followed downstream (the blue-edged lines on the map).',
    'A terrain-based estimate from FABDEM (about 90 m), not a measurement. It follows where the land slopes and counts only streams draining 10 km² or more; it does not know about pumping, drains, canals or how dams are run. River names are India-WRIS. The land above the area runs off the edge of the mapped box, so the area counted is a minimum. Streams are placed on a 90 m grid, so where they cross the border can be off by a cell or two.',
    'These layers cover Jharkhand only, so for the land above they count only its part inside the state. Stations: India-WRIS listing (the number of stations, not how well they report). Wells: Central Ground Water Board, Ground Water Quality Year Book of Jharkhand 2024; a sample of wells against the BIS IS 10500 limits, fluoride 1.5 and nitrate 45 mg/l, counted if any of its tests was over. Villages: Census of India 2011 village directory, counted from the sources each village lists (a village can list several). Polluted stretches: Central Pollution Control Board, September 2025, from the monitoring of 2022 and 2023; BOD over 3 mg/l, priority III worst to V; a river that is not listed was within the limit at the points monitored or was not monitored, and rivers the map does not hold are not checked.',
    'Measured and reported on this land', 'Monitoring stations in the area', 'Wells tested on the land above (2024)', 'none listed', 'Rivers of the area with a polluted stretch listed by CPCB',
    'ground water level wells: 1,011, rainfall gauges: 158, water quality stations: 12, reservoir stations: 1',
    '150 tested: 12 over the fluoride limit, 3 over the nitrate limit',
    'Hand pump 1,050, Tube well or borehole 800, Tank, pond or lake 120 (of 1,204 villages with a record)',
    'from Hatia Road Bridge, Ranchi, to Ghatisla Bridge; highest BOD 6.1 mg/l; priority IV',
    'at Manoharpur, after it meets the Koina; highest BOD 3.2 mg/l; priority V',
    // the chart-led card
    'Land that sends water in', 'Major rivers', '4 in · 4 out', 'none', 'at least 4,210 km²',
    'Where water comes in and goes out', 'Band width is the land drained at the largest crossing of that stream, in km². Blue comes in, amber goes out.',
    'The smallest of the major rivers are left out of the drawing: 2 in, 1 out.', 'The smaller of the major rivers are left out of the drawing: 2 in.', 'The smallest of the major rivers are left out of the drawing: 3 out.',
    'On the map and in the 3D model, a blue ring is where a river comes in and an amber ring is where a large river leaves.',
    'Large dams', 'No large dam from the National Register of Large Dams stands in the area or on the land above it.',
    'Large dams in the area', 'Large dams on the land above it', '289 million m³', 'storage not published', 'on Surangi', 'largest 898 km²', 'Bar: water stored when full.',
    'Canals mapped in the area or above it', '15 projects', 'No canal on the India-WRIS map runs in the area or on the land above it.',
    '6 in the area', '3 on the land above', '1 in the area, 2 on the land above', 'and 10 more projects', 'and 4 more',
    'Basins, ground water and land', 'Which river basins and ground water blocks the area and the land above it touch, and what covers the land.',
    'River basins of the area', 'River basins of the land above', 'Ground water blocks the area touches', 'Blocks on the land above', 'Land cover of the area (estimate)', 'Land cover of the land above (estimate)',
    'Counts of published records: monitoring stations, wells tested, the drinking water villages list, and river stretches listed as polluted.',
    'Monitoring stations', 'In the area', 'On the land above', 'ground water level wells', 'rainfall gauges',
    'Wells tested in the area (2024)', 'Fluoride over the limit (1.5 mg/l)', 'Nitrate over the limit (45 mg/l)', '7 of 28',
    'Drinking water sources villages list in the area', 'Drinking water sources villages list on the land above', '1,194 of 1,313',
    'Rivers of the land above with a polluted stretch listed by CPCB', '13.4 mg/l · priority I' .replace('I', 'IV'), 'Dashed line: the 3 mg/l BOD criterion.',
    'Where the water goes from here', 'Everything mapped along it', 'A stream (not one of the major rivers)',
    'How this is worked out, and the sources', 'A river that runs along the border crosses it many times; the drawing shows the largest crossing.',
  ]
  it('leaves no sentence in English', () => {
    const names = /Ranchi|Pakur|Subarnarekha|Damodar|Karo|Koel|Ganga|Barakar|Angara|Burmu|Panchet|Valley Corporation|Hydropower|Flood Control|Water Supply|km²|FABDEM|India-WRIS|Tree cover|Cropland|Built-up|Harmu|Hatia Road Bridge|Ghatisla Bridge|Manoharpur|Koina|BOD|mg|Ranchi/g
    for (const e of english) {
      const hi = toHindi(e)
      expect(hi, e).not.toBeNull()
      const rest = (hi ?? '').replace(names, '')
      expect(rest, e).not.toMatch(/\b(the|and|of|km|from|within|water|rivers?|streams?|blocks?|dam|reservoir|wells?|tested|villages?|priority|stations?)\b/)
    }
  })
  it('keeps the figures and the names', () => {
    expect(toHindi('47 smaller streams')).toBe('47 छोटी धाराएँ')
    expect(toHindi('3 blocks: 1 over-exploited, 2 safe')).toBe('3 ब्लॉक: 1 अति-दोहित, 2 सुरक्षित')
    expect(toHindi('Its water runs 61.8 km, then it leaves Jharkhand. Within 1 km of that path the map shows 3 towns, 27 villages and 1 dam.')).toContain('3 नगर, 27 गाँव और 1 बाँध')
  })
})

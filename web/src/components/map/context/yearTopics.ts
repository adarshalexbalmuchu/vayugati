import type { YearSet } from './yearPics'

/**
 * The "compare two years" views that share one engine (yearPics.ts, yearScene.ts, yearBar.ts, ViewControl): each is a layer in the Change over time group, with a manifest of
 * pictures by year made by an Earth Engine script. A topic here is only words, colours and places; no interface code.
 */
export type YearViewKey = 'waterchange' | 'lightschange' | 'builtchange'
export const YEAR_VIEW_KEYS: YearViewKey[] = ['waterchange', 'lightschange', 'builtchange']

export interface YearPlace { label: string; lng: number; lat: number; zoom: number; note: string }

export interface YearTopic {
  key: YearViewKey
  /** Prefix of the layer and source ids of the scene on a map. */
  prefix: string
  manifest: string
  folder: string
  resampling: YearSet['resampling']
  scene: { bg: string; line: string; lineOpacity: number; label: string; halo: string; dams: boolean }
  kicker: string
  heading: string
  explain: string
  limits: string
  source: string
  key_: [string, string][]
  places: YearPlace[]
}

export const YEAR_TOPICS: Record<YearViewKey, YearTopic> = {
  waterchange: {
    key: 'waterchange', prefix: 'ctx-wc-', manifest: 'water.json', folder: 'water', resampling: 'nearest',
    scene: { bg: '#F6F3EC', line: '#8E8A82', lineOpacity: 0.7, label: '#5D5A54', halo: '#F6F3EC', dams: true },
    kicker: 'Surface water: before and after', heading: 'Permanent water in two years',
    explain: 'Drag the line: permanent water in the left year on the left, in the right year on the right. A reservoir or mine pit lake made in between shows only on the right.',
    limits: 'Only permanent water is shown. Seasonal ponds and flooded fields are left out: JRC warns that in India they are easily overstated, and years with fewer satellite looks make them seem to appear. Dam names carry the year each was completed (National Register of Large Dams).',
    source: 'Source: JRC Global Surface Water v1.4 (Pekel et al. 2016), 30 m, shown at about 100 m.',
    key_: [['#1E5AA8', 'permanent water'], ['#BDB8AD', 'no satellite data that year (water there is not known)']],
    places: [
      { label: 'Chandil dam (1992)', lng: 86.02, lat: 22.975, zoom: 10.2, note: 'Chandil dam, completed in 1992 (National Register of Large Dams): its reservoir is not there in 1990 and shows from 2000 on.' },
      { label: 'Panchkhero dam (2014)', lng: 85.85, lat: 24.35, zoom: 11.2, note: 'Panchkhero dam, completed in 2014 (National Register of Large Dams): its reservoir is not there in 2010 and shows from 2015 on.' },
    ],
  },
  lightschange: {
    key: 'lightschange', prefix: 'ctx-lc-', manifest: 'lights.json', folder: 'lights', resampling: 'linear',
    scene: { bg: '#0B1020', line: '#5A6275', lineOpacity: 0.6, label: '#E8E1D0', halo: '#0B1020', dams: false },
    kicker: 'Night lights: before and after', heading: 'Lights at night in two years',
    explain: 'Drag the line: the night sky seen from space in the left year on the left, in the right year on the right. Brighter and whiter is more light.',
    limits: 'Lights seen at night are not industry or pollution: lit towns, plants and mines glow, and so do some gas flares and lit roads. A place getting brighter means more light seen, not necessarily more activity: new kinds of lamps look different to the sensor. 2022 onward is a later version of the product and is left out so the years are alike.',
    source: 'Source: VIIRS annual night-time lights v2.1 (Earth Observation Group, Colorado School of Mines; Elvidge et al. 2021), about 460 m, shown as published on a linear scale from 0 to 60 nW/(cm2 sr), the range of the Earth Engine catalog page.',
    key_: [['#1E2860', 'faint light'], ['#AA692D', 'brighter'], ['#FFFAE4', 'brightest (60 nW/(cm\u00B2 sr) or more)']],
    places: [
      { label: 'Ranchi', lng: 85.33, lat: 23.35, zoom: 9, note: 'Ranchi, the state capital: the lit area spreads out between the two years.' },
      { label: 'Jamshedpur', lng: 86.2, lat: 22.8, zoom: 9, note: 'Jamshedpur and the steel works around it.' },
      { label: 'Dhanbad and Bokaro', lng: 86.2, lat: 23.7, zoom: 8.6, note: 'The Dhanbad and Bokaro coalfields and towns.' },
    ],
  },
  builtchange: {
    key: 'builtchange', prefix: 'ctx-bc-', manifest: 'built.json', folder: 'built', resampling: 'nearest',
    scene: { bg: '#F6F3EC', line: '#8E8A82', lineOpacity: 0.7, label: '#5D5A54', halo: '#F6F3EC', dams: false },
    kicker: 'Built-up area: before and after', heading: 'Built-up area in two years',
    explain: 'Drag the line: where buildings and other built surface were seen in the left year on the left, in the right year on the right. Darker means more of the 100 m square is built.',
    limits: 'A satellite estimate: roads, large roofs and mines can be read as built-up, and small villages under trees can be missed, more in the early years. JRC fills in the years between its source pictures by interpolation, so a year is not a separate observation; the 2025 and 2030 layers of this dataset are extrapolations and are left out.',
    source: 'Source: Global Human Settlement Layer GHS-BUILT-S R2023A (European Commission JRC; Pesaresi et al. 2023), 100 m, shown as published (0 to 8,000 m2 of a 10,000 m2 square).',
    key_: [['#E3CFAE', 'a little built'], ['#9C4A2B', 'more'], ['#4F1F12', 'mostly built']],
    places: [
      { label: 'Ranchi', lng: 85.33, lat: 23.35, zoom: 10, note: 'Ranchi, the state capital.' },
      { label: 'Jamshedpur', lng: 86.2, lat: 22.8, zoom: 10, note: 'Jamshedpur, Adityapur and the steel works.' },
      { label: 'Dhanbad', lng: 86.45, lat: 23.8, zoom: 10, note: 'Dhanbad and the Jharia coalfield towns.' },
    ],
  },
}

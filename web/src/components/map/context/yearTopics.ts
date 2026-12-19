import { MAP_STATE } from '../../../lib/mapState'
import type { YearSet } from './yearPics'

/**
 * The "compare two years" views that share one engine (yearPics.ts, yearScene.ts, yearBar.ts, ViewControl): each is a layer in the Change over time group, with a manifest of
 * pictures by year made by an Earth Engine script. A topic here is only words, colours and places; no interface code.
 */
export type YearViewKey = 'waterchange' | 'lightschange' | 'builtchange' | 'burnchange' | 'no2change' | 'rainchange'
export const YEAR_VIEW_KEYS: YearViewKey[] = ['waterchange', 'lightschange', 'builtchange', 'burnchange', 'no2change', 'rainchange']

/** Layers that are one picture (cut into the same nine pieces), loaded the first time they are switched on. */
export const OVERLAYS = {
  floodextent: { key: 'floodextent' as const, prefix: 'ctx-fl-', manifest: 'floodextent.json', folder: 'floodextent', resampling: 'nearest' as const },
}
export type OverlayKey = keyof typeof OVERLAYS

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
  /** On a phone, what stays in view beside the colours (the rest folds under "How to read this"): the caution that matters most and the
   *  source's short name, both chosen by hand for each view. */
  caution: string
  from: string
  key_: [string, string][]
  places: YearPlace[]
  /** Whether the card offers Play (the right picture stepping through the years). Only where there are many years and the change builds up: night lights. */
  timelapse: boolean
  /** A second set of pictures with a stretch of ours, offered as a switch (night lights: the faint light of small towns and roads). */
  brighten?: { folder: string; label: string; note: string }
}

const JHARKHAND_TOPICS: Record<YearViewKey, YearTopic> = {
  waterchange: {
    key: 'waterchange', prefix: 'ctx-wc-', manifest: 'water.json', folder: 'water', resampling: 'nearest',
    scene: { bg: '#F6F3EC', line: '#8E8A82', lineOpacity: 0.7, label: '#5D5A54', halo: '#F6F3EC', dams: true },
    kicker: 'Surface water: before and after', heading: 'Permanent water in two years',
    explain: 'Drag the line: permanent water in the left year on the left, in the right year on the right. A reservoir or mine pit lake made in between shows only on the right.',
    limits: 'Only permanent water is shown. Seasonal ponds and flooded fields are left out: JRC warns that in India they are easily overstated, and years with fewer satellite looks make them seem to appear. Dam names carry the year each was completed (National Register of Large Dams).',
    source: 'Source: JRC Global Surface Water v1.4 (Pekel et al. 2016), 30 m, shown at about 100 m.',
    caution: 'Only permanent water is shown.', from: 'JRC Global Surface Water v1.4',
    key_: [['#1E5AA8', 'permanent water'], ['#BDB8AD', 'no satellite data that year (water there is not known)']],
    places: [
      { label: 'Chandil dam (1992)', lng: 86.02, lat: 22.975, zoom: 10.2, note: 'Chandil dam, completed in 1992 (National Register of Large Dams): its reservoir is not there in 1990 and shows from 2000 on.' },
      { label: 'Panchkhero dam (2014)', lng: 85.85, lat: 24.35, zoom: 11.2, note: 'Panchkhero dam, completed in 2014 (National Register of Large Dams): its reservoir is not there in 2010 and shows from 2015 on.' },
    ],
    timelapse: false,
  },
  lightschange: {
    key: 'lightschange', prefix: 'ctx-lc-', manifest: 'lights.json', folder: 'lights', resampling: 'linear',
    scene: { bg: '#0B1020', line: '#5A6275', lineOpacity: 0.6, label: '#E8E1D0', halo: '#0B1020', dams: false },
    kicker: 'Night lights: before and after', heading: 'Lights at night in two years',
    explain: 'Drag the line: the night sky seen from space in the left year on the left, in the right year on the right. Brighter and whiter is more light.',
    limits: 'Lights seen at night are not industry or pollution: lit towns, plants and mines glow, and so do some gas flares and lit roads. A place getting brighter means more light seen, not necessarily more activity: new kinds of lamps look different to the sensor. 2022 onward is a later version of the product and is left out so the years are alike.',
    source: 'Source: VIIRS annual night-time lights v2.1 (Earth Observation Group, Colorado School of Mines; Elvidge et al. 2021), about 460 m, shown as published on a linear scale from 0 to 60 nW/(cm2 sr), the range of the Earth Engine catalog page.',
    caution: 'Lights seen at night are not industry or pollution.', from: 'VIIRS night-time lights v2.1 (Earth Observation Group)',
    key_: [['#090D1C', 'dark'], ['#1E2860', 'faint light'], ['#AA692D', 'brighter'], ['#FAC34B', 'bright'], ['#FFFAE4', 'brightest (60 nW/(cm\u00B2 sr) or more)']],
    places: [
      { label: 'Ranchi', lng: 85.33, lat: 23.35, zoom: 9, note: 'Ranchi, the state capital: the lit area spreads out between the two years.' },
      { label: 'Jamshedpur', lng: 86.2, lat: 22.8, zoom: 9, note: 'Jamshedpur and the steel works around it.' },
      { label: 'Dhanbad and Bokaro', lng: 86.2, lat: 23.7, zoom: 8.6, note: 'The Dhanbad and Bokaro coalfields and towns.' },
    ],
    timelapse: true,
    brighten: {
      folder: 'lights_bright', label: 'Brighten dim lights',
      note: 'Makes faint lights easier to see, so small towns and roads show up. Nothing is added or removed. The colours now mean less light than before, so keep the same setting for both years.',
    },
  },
  builtchange: {
    key: 'builtchange', prefix: 'ctx-bc-', manifest: 'built.json', folder: 'built', resampling: 'nearest',
    scene: { bg: '#F6F3EC', line: '#8E8A82', lineOpacity: 0.7, label: '#5D5A54', halo: '#F6F3EC', dams: false },
    kicker: 'Built-up area: before and after', heading: 'Built-up area in two years',
    explain: 'Drag the line: where buildings and other built surface were seen in the left year on the left, in the right year on the right. Darker means more of the 100 m square is built.',
    limits: 'A satellite estimate: roads, large roofs and mines can be read as built-up, and small villages under trees can be missed, more in the early years. JRC fills in the years between its source pictures by interpolation, so a year is not a separate observation; the 2025 and 2030 layers of this dataset are extrapolations and are left out.',
    source: 'Source: Global Human Settlement Layer GHS-BUILT-S R2023A (European Commission JRC; Pesaresi et al. 2023), 100 m, shown as published (0 to 8,000 m2 of a 10,000 m2 square).',
    caution: 'A satellite estimate: roads, large roofs and mines can be read as built-up.', from: 'GHS-BUILT-S R2023A (European Commission JRC)',
    key_: [['#E3CFAE', 'a little built'], ['#C8895A', 'some'], ['#9C4A2B', 'more'], ['#4F1F12', 'mostly built']],
    places: [
      { label: 'Ranchi', lng: 85.33, lat: 23.35, zoom: 10, note: 'Ranchi, the state capital.' },
      { label: 'Jamshedpur', lng: 86.2, lat: 22.8, zoom: 10, note: 'Jamshedpur, Adityapur and the steel works.' },
      { label: 'Dhanbad', lng: 86.45, lat: 23.8, zoom: 10, note: 'Dhanbad and the Jharia coalfield towns.' },
    ],
    timelapse: false,
  },
  burnchange: {
    key: 'burnchange', prefix: 'ctx-bn-', manifest: 'burn.json', folder: 'burn', resampling: 'nearest',
    scene: { bg: '#F6F3EC', line: '#8E8A82', lineOpacity: 0.7, label: '#5D5A54', halo: '#F6F3EC', dams: false },
    kicker: 'Burn scars: before and after', heading: 'Burned area in two years',
    explain: 'Drag the line: the places the satellite saw burn in the left year on the left, in the right year on the right. The colour is the time of year: darker red earlier, brighter red later.',
    limits: 'This is burned area, not active fires: small or short fires, and fires under cloud or smoke, are missed. It does not say what burned (forest floor, grass, farm stubble, a mine or a dump). Each year shows the last burn date of that calendar year.',
    source: 'Source: MODIS MCD64A1 v6.1 monthly burned area (Giglio et al.; NASA LP DAAC), 500 m, drawn with the catalog\u2019s own range (day 30 to 341).',
    caution: 'Burned area, not active fires: small or short fires are missed.', from: 'MODIS MCD64A1 v6.1 (NASA)',
    key_: [['#4E0400', 'burned early in the year'], ['#951003', 'early to middle'], ['#C61503', 'middle to late'], ['#FF1901', 'burned late in the year']],
    places: [
      { label: 'Saranda forest', lng: 85.4, lat: 22.2, zoom: 8.8, note: 'The Saranda forest and the iron ore belt in West Singhbhum.' },
      { label: 'Hazaribagh', lng: 85.37, lat: 23.99, zoom: 9, note: 'Hazaribagh and the hills around it.' },
    ],
    timelapse: false,
  },
  no2change: {
    key: 'no2change', prefix: 'ctx-no-', manifest: 'no2.json', folder: 'no2', resampling: 'linear',
    scene: { bg: '#0B1020', line: '#5A6275', lineOpacity: 0.6, label: '#E8E1D0', halo: '#0B1020', dams: false },
    kicker: 'Air: nitrogen dioxide before and after', heading: 'Nitrogen dioxide in two years',
    explain: 'Drag the line: the yearly average of nitrogen dioxide in the air above each place, left year on the left, right year on the right. Warmer colours (yellow, red) mean more.',
    limits: 'A satellite measure of the whole column of air over each area about 5 km across, not the air at street level, and not PM2.5. Cloudy days have no value, so a yearly average is of the clear days. Hot spots mark where nitrogen dioxide is made (traffic, power plants, steel, coal) and are smeared downwind. Sulphur dioxide from the same satellite is not shown: it did not tell places apart here.',
    source: 'Source: Sentinel-5P TROPOMI (ESA / Copernicus), offline level 3, yearly mean, drawn with the Earth Engine catalog\u2019s own range, 0 to 0.0002 mol/m\u00B2.',
    caution: 'The whole column of air over about 5 km: not street-level air, and not PM2.5.', from: 'Sentinel-5P TROPOMI (ESA / Copernicus)',
    key_: [['#000000', 'almost none'], ['#0000FF', 'low'], ['#800080', 'some'], ['#00FFFF', 'more'], ['#00FF00', 'high'], ['#FFFF00', 'higher'], ['#FF0000', 'highest']],
    places: [
      { label: 'Jamshedpur', lng: 86.2, lat: 22.8, zoom: 8.6, note: 'Jamshedpur and the steel works around it.' },
      { label: 'Dhanbad and Bokaro', lng: 86.2, lat: 23.7, zoom: 8.4, note: 'The Dhanbad and Bokaro coalfields, steel works and power plants.' },
      { label: 'Ranchi', lng: 85.33, lat: 23.35, zoom: 8.8, note: 'Ranchi, the state capital.' },
    ],
    timelapse: false,
  },
  rainchange: {
    key: 'rainchange', prefix: 'ctx-rn-', manifest: 'rain.json', folder: 'rain', resampling: 'linear',
    scene: { bg: '#F6F3EC', line: '#8E8A82', lineOpacity: 0.7, label: '#5D5A54', halo: '#F6F3EC', dams: false },
    kicker: 'Rain: before and after', heading: 'Monsoon rain in two years',
    explain: 'Drag the line: the rain that fell from June to September of the left year on the left, of the right year on the right. Dark blue is the least rain, then green, yellow and red the most.',
    limits: 'Rain estimated from satellites and rain gauges over cells about 5.5 km wide, so hills and small valleys are smoothed. The monsoon is 1 June to 30 September, as the India Meteorological Department counts it. One wet or dry year says little about the climate. It is not a forecast and not a flood or drought declaration. Checked: over the state this data averages 1,085 mm a monsoon for 1981 to 2020 (our count), about 6% above IMD\u2019s 1971 to 2020 normal of 1,022.9 mm (different periods).',
    source: 'Source: CHIRPS (Funk et al. 2015; Climate Hazards Center, UC Santa Barbara), June to September totals, drawn with the Earth Engine catalog\u2019s range for daily rain (1 to 17 mm a day) times the 122 days.',
    caution: 'Estimated over cells about 5.5 km wide. One year says little about the climate.', from: 'CHIRPS (Climate Hazards Center)',
    key_: [['#001137', 'least rain'], ['#0AAB1E', 'some'], ['#E7EB05', 'more'], ['#FF4A2D', 'much'], ['#E90000', 'most']],
    places: [],
    timelapse: false,
  },
}

/** Odisha's pictures are made the same way; what differs is the places offered and the words that quote a figure or a size. */
const ODISHA_CHANGES: Record<YearViewKey, Partial<YearTopic>> = {
  waterchange: { places: [] },
  lightschange: {
    places: [
      { label: 'Bhubaneswar and Cuttack', lng: 85.85, lat: 20.37, zoom: 9, note: 'Bhubaneswar and Cuttack.' },
      { label: 'Angul and Talcher', lng: 85.15, lat: 20.92, zoom: 9, note: 'Angul and the Talcher coalfield.' },
      { label: 'Jharsuguda', lng: 84.03, lat: 21.86, zoom: 9, note: 'Jharsuguda and the works around it.' },
    ],
  },
  builtchange: {
    source: 'Source: Global Human Settlement Layer GHS-BUILT-S R2023A (European Commission JRC; Pesaresi et al. 2023), 100 m, shown at about 150 m (0 to 8,000 m2 of a 10,000 m2 square).',
    places: [
      { label: 'Bhubaneswar and Cuttack', lng: 85.85, lat: 20.37, zoom: 10, note: 'Bhubaneswar and Cuttack.' },
      { label: 'Rourkela', lng: 84.86, lat: 22.23, zoom: 10, note: 'Rourkela and its steel plant.' },
    ],
  },
  burnchange: { places: [] },
  no2change: {
    places: [
      { label: 'Angul and Talcher', lng: 85.15, lat: 20.92, zoom: 8.6, note: 'Angul and the Talcher coalfield, with their power plants.' },
      { label: 'Jharsuguda', lng: 84.03, lat: 21.86, zoom: 8.6, note: 'Jharsuguda and the works around it.' },
    ],
  },
  rainchange: {
    limits: 'Rain estimated from satellites and rain gauges over cells about 5.5 km wide, so hills and small valleys are smoothed. The monsoon is 1 June to 30 September, as the India Meteorological Department counts it. One wet or dry year says little about the climate. It is not a forecast and not a flood or drought declaration.',
  },
}

export const YEAR_TOPICS: Record<YearViewKey, YearTopic> = MAP_STATE.slug === 'odisha'
  ? (Object.fromEntries(YEAR_VIEW_KEYS.map((k) => [k, { ...JHARKHAND_TOPICS[k], ...ODISHA_CHANGES[k] }])) as Record<YearViewKey, YearTopic>)
  : JHARKHAND_TOPICS

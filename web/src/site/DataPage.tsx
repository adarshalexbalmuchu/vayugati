import { Link } from 'react-router-dom'
import { Band, Em, Lead, PageHero, TEXT_LINK } from './ui'

/**
 * The files behind the map that we are allowed to pass on, and where to get the rest (checked 6 Dec 2026).
 * A file is offered only when the terms of every source in it are known and allow it. Files made from Indian government
 * sources are not offered: no reuse terms were found for them (India-WRIS, Census of India, CGWB, PMGSY, Census of Water
 * Bodies). Files that mix a share-alike licence of one kind with another (the mining outlines) are left out too.
 * The drawn pictures (satellite layers, water, lights, rain) are not data files, so their publishers are linked instead.
 */
const BASE = '/city-packs/jharkhand/'

type Entry = [file: string, text: string]

const OSM: Entry[] = [
  ['roads.geojson', 'Trunk, primary and secondary roads.'],
  ['railways.geojson', 'Main railway lines and sidings.'],
  ['transport.geojson', 'Railway stations and airports.'],
  ['power.geojson', 'Power lines and substations.'],
  ['rivers.geojson', 'Rivers and canals.'],
  ['water.geojson', 'Named lakes and reservoirs.'],
  ['landmarks.geojson', 'Peaks and waterfalls.'],
  ['brickyards.geojson', 'Brick yards, as points.'],
  ['brickyardoutlines.geojson', 'Brick yards, as outlines.'],
  ['claypits.geojson', 'Clay pits, as outlines.'],
  ['coalplantoutlines.geojson', 'Outlines of coal power plants.'],
  ['steelplantoutlines.geojson', 'Outlines of steel plants.'],
  ['cementplantoutlines.geojson', 'Outlines of cement plants.'],
  ['renewableoutlines.geojson', 'Outlines of solar plants.'],
  ['city_plans.json', 'What the clean-air plans for Dhanbad, Ranchi and Jamshedpur say: yearly PM10 from PRANA, monitors, places named for each source, and the industrial units in their tables.'],
  ['planunitoutlines.geojson', 'Outlines of the plan-listed works that could be matched to a mapped outline.'],
]

const GEM: Entry[] = [
  ['coalmines.geojson', 'Coal mines, with owner, status and capacity where known.'],
  ['coalboundaries.geojson', 'The mine boundaries Global Energy Monitor has, with a note on where each came from.'],
  ['coalplants.geojson', 'Coal power plants.'],
  ['ironmines.geojson', 'Iron ore mines.'],
  ['steelplants.geojson', 'Steel plants.'],
  ['cementplants.geojson', 'Cement plants.'],
  ['renewables.geojson', 'Solar and hydro power plants.'],
]

type Where = { name: string; text: string; links: [label: string, href: string][] }

const ELSEWHERE: Where[] = [
  {
    name: 'Indian government data',
    text: 'The towns and villages, blocks, constituencies, dams, river basins, canals, protected areas, earthquake zones, aquifers, ground water tests, water bodies and village facilities. We found no terms that let us pass these files on, so please take them from the people who publish them.',
    links: [
      ['India-WRIS', 'https://indiawris.gov.in'],
      ['Census of India', 'https://censusindia.gov.in'],
      ['Central Ground Water Board', 'https://cgwb.gov.in'],
      ['Census of Water Bodies, on data.gov.in', 'https://data.gov.in/catalog/first-census-water-bodies-data'],
      ['PMGSY rural facilities (a public copy of the Ministry’s file)', 'https://github.com/pratapvardhan/rural-facilities-pmgsy'],
      ['Forest Survey of India', 'https://fsi.nic.in'],
    ],
  },
  {
    name: 'Satellite pictures and maps',
    text: 'The layers for land cover, trees lost, water, night lights, built-up land, burn scars, rain, nitrogen dioxide and the yearly pictures are pictures we drew from these datasets, not data files. The originals are free to use with credit.',
    links: [
      ['Satellite imagery (Esri, Vantor, Earthstar Geographics, and the GIS User Community)', 'https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9'],
      ['ESA WorldCover', 'https://esa-worldcover.org/en'],
      ['Tree cover loss (Hansen, Global Forest Watch)', 'https://glad.earthengine.app/view/global-forest-change'],
      ['JRC Global Surface Water', 'https://global-surface-water.appspot.com'],
      ['Global Human Settlement Layer', 'https://human-settlement.emergency.copernicus.eu'],
      ['VIIRS night lights (Earth Observation Group)', 'https://eogdata.mines.edu/products/vnl'],
      ['NASA Black Marble', 'https://blackmarble.gsfc.nasa.gov'],
      ['MODIS burned area (MCD64A1)', 'https://lpdaac.usgs.gov/products/mcd64a1v061/'],
      ['Sentinel-5P (Copernicus)', 'https://dataspace.copernicus.eu'],
      ['CHIRPS rainfall', 'https://chc.ucsb.edu/data/chirps'],
      ['Landsat (USGS)', 'https://www.usgs.gov/landsat-missions/landsat-data-access'],
    ],
  },
  {
    name: 'For non-commercial use only',
    text: 'The ground heights (FABDEM) and the flood map (Global Flood Database) may be used only for non-commercial work, and FABDEM must be shared on under the same terms. They are not offered here.',
    links: [
      ['FABDEM, University of Bristol (Hawker and others, 2022)', 'https://doi.org/10.1088/1748-9326/ac4d4f'],
      ['Global Flood Database', 'https://global-flood-database.cloudtostreet.ai'],
    ],
  },
  {
    name: 'Mining outlines',
    text: 'The mine and quarry outlines join satellite outlines under one share-alike licence (Maus and others, CC BY-SA 4.0) with OpenStreetMap shapes under another (ODbL). The two cannot be combined into one file we could offer, so please take each from its source.',
    links: [
      ['Maus and others, 2022', 'https://doi.pangaea.de/10.1594/PANGAEA.942325'],
      ['OpenStreetMap', 'https://www.openstreetmap.org/copyright'],
    ],
  },
]

function Files({ files }: { files: Entry[] }) {
  return (
    <dl className="mt-8 border-t border-ink-900/25">
      {files.map(([file, text]) => (
        <div key={file} className="grid gap-2 border-b border-ink-900/15 py-4 sm:grid-cols-[18rem_1fr] sm:gap-8">
          <dt>
            <a href={BASE + file} download className={`${TEXT_LINK} inline-flex min-h-11 items-center break-all`}>
              {file}
            </a>
          </dt>
          <dd className="max-w-2xl self-center leading-relaxed text-ink-900/80">{text}</dd>
        </div>
      ))}
    </dl>
  )
}

export default function DataPage() {
  return (
    <>
      <PageHero
        title={
          <>
            The data <Em>behind the map</Em>
          </>
        }
        lead="The files we are allowed to pass on, who made them and on what terms. Please read the terms before you use a file."
      />
      <Band tone="white">
        <h2 className="text-3xl font-semibold tracking-[-0.015em]">From OpenStreetMap</h2>
        <Lead className="mt-4 max-w-2xl">
          Mapped by volunteers, so some things are missing. We cut the files to Jharkhand and kept only the kinds listed. Open Database
          Licence (ODbL 1.0): credit “© OpenStreetMap contributors”, and if you build on these files and share the result, share it under the same
          licence.{' '}
          <a href="https://opendatacommons.org/licenses/odbl/1-0/" className={TEXT_LINK}>
            Read the licence
          </a>
          .
        </Lead>
        <Files files={OSM} />
      </Band>
      <Band tone="cream">
        <h2 className="text-3xl font-semibold tracking-[-0.015em]">From Global Energy Monitor</h2>
        <Lead className="mt-4 max-w-2xl">
          From its coal, iron ore, steel, cement and power trackers, released between July and September 2026. Creative Commons Attribution 4.0:
          credit Global Energy Monitor, and say if you changed anything. We cut the files to Jharkhand.{' '}
          <a href="https://creativecommons.org/licenses/by/4.0/" className={TEXT_LINK}>
            Read the licence
          </a>
          .
        </Lead>
        <Files files={GEM} />
      </Band>
      <Band tone="white">
        <h2 className="text-3xl font-semibold tracking-[-0.015em]">Where to get the rest</h2>
        <Lead className="mt-4 max-w-2xl">Everything else on the map comes from sources we do not pass on as files, for the reasons given.</Lead>
        <dl className="mt-8 border-t border-ink-900/25">
          {ELSEWHERE.map((w) => (
            <div key={w.name} className="grid gap-2 border-b border-ink-900/15 py-5 sm:grid-cols-[14rem_1fr] sm:gap-8">
              <dt className="font-display text-2xl leading-tight">{w.name}</dt>
              <dd className="max-w-2xl leading-relaxed text-ink-900/80">
                <p>{w.text}</p>
                <ul className="mt-3">
                  {w.links.map(([label, href]) => (
                    <li key={href}>
                      <a href={href} className={`${TEXT_LINK} inline-flex min-h-11 items-center`}>
                        {label}
                      </a>
                    </li>
                  ))}
                </ul>
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-10 max-w-2xl text-sm leading-relaxed text-ink-900/70">
          Checked 6 December 2026. Found a mistake, or a licence that has changed? <Link to="/contact" className={TEXT_LINK}>Tell us</Link>.
        </p>
      </Band>
    </>
  )
}

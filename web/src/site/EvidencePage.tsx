import { HundredDots, StationDots } from './charts'
import { SOURCES } from './content'
import { CoverageMap } from './CoverageMap'
import { ScrubText } from './motion'
import { Band, Cite, DataTable, Em, H2, Lead, PageHero, Stat } from './ui'

const SECTIONS = [
  ['burden', 'The burden'],
  ['coverage', 'Coverage'],
  ['quality', 'Data quality'],
  ['plans', 'National plans'],
  ['missing', 'What is missing'],
  ['sources', 'Sources'],
]

export default function EvidencePage() {
  return (
    <>
      <PageHero
        title={
          <>
            Where the air is barely measured, it is hard to <Em>act on</Em>
          </>
        }
        lead="The evidence behind our work, with the sources under each part."
      >
        <nav aria-label="On this page" className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-medium">
          {SECTIONS.map(([id, label]) => (
            <a key={id} href={`#${id}`} className="text-accent-700 underline-offset-4 hover:underline">
              {label}
            </a>
          ))}
        </nav>
      </PageHero>

      <Band tone="white" id="burden">
        <div className="max-w-3xl">
          <H2>
            Polluted air is part of <Em>daily life</Em> in Jharkhand
          </H2>
          <Lead className="mt-5">
            All 1.4 billion Indians live where PM2.5 is above the World Health Organization&rsquo;s guideline. In Jharkhand,
            the cost falls on people with few means to cope.
          </Lead>
        </div>
        <div className="mt-12 grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-4">
          <Stat value="42.1" label="µg/m³ average PM2.5 in Jharkhand in 2023, estimated from satellite data (natural dust and sea salt left out), above India’s standard of 40" />
          <Stat value="3.6 years" label="of life expectancy lost by the average resident, compared with air that meets the WHO guideline: an estimate from a statistical model of health effects" />
          <Stat value="33 towns" label="in the state breached the national PM2.5 standard, by satellite estimates, in every year assessed from 2019 to 2024, leaving out 2020" />
          <Stat value="69%" label="of people lived in homes cooking with wood, dung, crop waste or coal in 2019–21, the highest share of any state" />
        </div>
        <p className="mt-12 max-w-3xl leading-relaxed text-slate-600">
          In the Jharia coalfield, fires underground were first reported in 1916. A 2024–25 survey found surface fire at
          18 places, covering about 1.53 sq km, down from 27 places in 2020–21. Mines, coal-haul roads and homes sit side
          by side, and many families earn their living from the same coal that pollutes their air.
        </p>
        <Cite ids={['epic', 'crea', 'niti', 'mongabay', 'fires']} className="mt-4" />
      </Band>

      <Band tone="cream" id="coverage">
        <div className="max-w-3xl">
          <H2>
            Coverage is <Em>thin</Em> where people need it
          </H2>
          <Lead className="mt-5">
            At the end of 2022 only 12% of India&rsquo;s 4,041 towns and cities had any air-quality monitor, and about 47%
            of Indians lived more than 50 km from one.
          </Lead>
        </div>

        <div className="mt-12 grid items-start gap-x-14 gap-y-12 lg:grid-cols-[3fr_2fr]">
          <CoverageMap />
          <div>
            <p className="mb-4 max-w-sm text-xl font-semibold leading-snug">
              Fewer than 1 in 100 people in Jharkhand lived within 2 km of a real-time monitor
            </p>
            <HundredDots />
            <p className="mt-2 text-xs text-slate-500">At the end of 2022. Each dot is 1 in 100 residents.</p>
          </div>
        </div>

        <div className="mt-10">
          <DataTable
            head={['', 'Jharkhand']}
            rows={[
              ['Population, 2023 (estimate)', '3.9 crore'],
              ['Manual stations (samples collected by hand), November 2024', '10, in 7 places'],
              [
                'Continuous stations in the daily bulletin of 27 October 2026',
                'At least 4 listed, all in Dhanbad district; 1 reported',
              ],
              ['Ranchi in the daily index, 1 September to 8 December 2026', 'Not seen'],
            ]}
            source="Bulletin rows come from our preliminary review."
          />
          <Cite ids={['epic', 'namp', 'bulletin', 'cse']} className="mt-3" />
        </div>
      </Band>

      <Band tone="white" id="quality">
        <div className="max-w-3xl">
          <H2>
            Where monitors exist, data can be <Em>missing or doubtful</Em>
          </H2>
        </div>
        <div className="mt-12 grid gap-x-12 gap-y-10 sm:grid-cols-2">
          <div className="border-t border-ink-900/20 pt-4">
            <p className="text-lg font-semibold leading-snug">290 of 409 real-time stations reported at least three-quarters of their PM2.5 data in 2022</p>
            <div className="mt-4"><StationDots total={409} met={290} label="409 dots for India’s real-time stations; 290 are filled." /></div>
            <p className="mt-2 text-xs text-slate-500">One dot for each station in India. Filled: met the mark.</p>
          </div>
          <div data-reveal className="border-t border-ink-900/20 pt-4">
            <p className="text-lg leading-relaxed">
              A 2024 peer-reviewed study of the government&rsquo;s continuous monitors found, among their typical
              faults, values that repeat unchanged for more than 24 hours.
            </p>
          </div>
        </div>
        <div className="mt-12 max-w-3xl">
          <p className="text-sm font-medium text-slate-500">Jorapokhar, Dhanbad</p>
          <p className="mt-1 text-xl font-semibold leading-snug">
            Our own checks flagged unusually repetitive NO₂ readings at this station.
          </p>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            A flag is a reason to investigate, not proof of a fault. The rules we apply are shown with the readings on the station&rsquo;s card on the map.
          </p>
          <p className="mt-6 leading-relaxed text-slate-600">
            Data can also exist without reaching the public. The Dhanbad Municipal Corporation told the National Green
            Tribunal in 2023 that it had installed 10 continuous monitors in the city. We did not find their readings in
            the national daily index.
          </p>
          <Cite ids={['cse', 'quality', 'own', 'ngt', 'bulletin']} className="mt-4" />
        </div>
      </Band>

      <Band tone="cream" id="plans">
        <div className="max-w-3xl">
          <H2>
            National plans reach <Em>few towns</Em>
          </H2>
          <Lead className="mt-5">
            Satellite estimates show that 1,787 Indian towns breached the national PM2.5 standard in every year
            assessed from 2019 to 2024, leaving out 2020. The National Clean Air Programme covers 67 of them.
          </Lead>
        </div>
        <p className="mt-8 max-w-3xl leading-relaxed text-slate-600">
          From April 2023 to March 2026, ₹147.06 crore was released to Dhanbad under the National Clean Air Programme
          and ₹19.94 crore was used, the government told Parliament in August 2026. Spending alone does not show what
          changed in any neighbourhood; that needs measurement close to where people live.
        </p>
        <Cite ids={['crea', 'loksabha']} className="mt-4" />
        <p className="mt-12 max-w-3xl text-2xl font-semibold leading-snug tracking-tight">
          <ScrubText
            parts={['Where measurement is thin, problems are harder to see, to rank and', { em: 'to fix.' }]}
          />
        </p>
      </Band>

      <Band tone="ink" id="missing">
        <div className="max-w-3xl">
          <H2>
            More stations help, but cannot be <Em>everywhere</Em>
          </H2>
        </div>
        <div className="mt-12">
          <div className="font-display text-5xl leading-none text-sky-300 sm:text-6xl">15</div>
          <p className="mt-3 max-w-md text-sm leading-snug text-cream/70">
            new continuous stations for which the state pollution control board has invited bids (document listed in
            February 2026). No place in Dhanbad district is listed in it, and the Board decides where each station goes.
          </p>
        </div>
        <p className="mt-12 max-w-3xl text-lg leading-relaxed text-cream/80">
          Reference stations need special equipment, calibration, upkeep and trained staff, so they cannot stand every
          few streets. What is missing is a dense, trusted local layer alongside them: enough calibrated
          monitors to show how the air differs between a mine edge, a haul road and a school, checked against
          reference stations, and open to everyone. London, the Netherlands and Beijing already run networks like
          this.
        </p>
        <Cite ids={['tender', 'london', 'rivm', 'beijing']} className="mt-4" />
      </Band>

      <Band tone="white" id="sources">
        <h2 className="text-xl font-semibold">Sources</h2>
        <ul className="mt-6 grid gap-x-10 gap-y-3 text-sm sm:grid-cols-2">
          {SOURCES.map((s) => (
            <li key={s.href}>
              <a
                href={s.href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-slate-600 underline decoration-ink-200 underline-offset-4 hover:text-accent-700"
              >
                {s.label}
              </a>
            </li>
          ))}
        </ul>
      </Band>
    </>
  )
}

import { Link } from 'react-router-dom'
import { CAPABILITIES } from './content'
import { BTN_PRIMARY, Band, Em, H2, Lead, PageHero } from './ui'

export default function PlatformPage() {
  return (
    <>
      <PageHero
        title={
          <>
            DISUM: Jharkhand, on <Em>one public map</Em>
          </>
        }
        lead="DISUM is the public map from Vayu Gati. It gathers published data on the state's air, water, land and people in one place, open to anyone."
      >
        <Link to="/disum" className={BTN_PRIMARY}>
          Open DISUM
        </Link>
      </PageHero>

      <Band tone="white">
        <div className="max-w-3xl">
          <H2>
            Start with a <Em>district</Em>
          </H2>
          <Lead className="mt-5">
            Choose any of the 24 districts: the map shows what lies inside it, and a page beside the map gives the
            district&rsquo;s figures as charts, with their sources.
          </Lead>
        </div>
      </Band>

      <Band tone="cream">
        <div className="grid gap-x-10 gap-y-10 sm:grid-cols-2">
          {CAPABILITIES.map((c) => (
            <div key={c.title} data-reveal className="border-t border-ink-900/20 pt-4">
              <h2 className="text-lg font-semibold">{c.title}</h2>
              <p className="mt-2 leading-relaxed text-slate-600">{c.body}</p>
            </div>
          ))}
        </div>
      </Band>
    </>
  )
}

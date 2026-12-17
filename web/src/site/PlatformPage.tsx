import { Link } from 'react-router-dom'
import { CAPABILITIES, MAP_GROUPS, SDG_TARGETS } from './content'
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

      <Band tone="white" id="layers">
        <div className="max-w-3xl">
          <H2>
            What is <Em>on the map</Em>
          </H2>
          <Lead className="mt-5">
            {MAP_GROUPS.reduce((n, g) => n + g.layers, 0)} layers in {MAP_GROUPS.length} groups, from the state&rsquo;s boundaries to its mines.
          </Lead>
        </div>
        <div className="mt-12 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {MAP_GROUPS.map((g) => (
            <div key={g.title} data-reveal className="border-t border-ink-900/20 pt-4">
              <h3 className="flex items-baseline justify-between gap-3 text-lg font-semibold">
                <span>{g.title}</span>
                <span className="text-sm font-normal text-slate-500">{g.layers} layers</span>
              </h3>
              <p className="mt-2 leading-relaxed text-slate-600">{g.body}</p>
            </div>
          ))}
        </div>
      </Band>

      <Band tone="cream" id="name">
        <div className="grid gap-12 lg:grid-cols-2">
          <div>
            <H2>
              Why the name <Em>DISUM</Em>
            </H2>
            <Lead className="mt-5">
              DISUM stands for Data Intelligence for Spatial Understanding and Mapping. <em>Disum</em> is also a word in Ho,
              a language of Jharkhand: the Living Dictionary of Ho glosses it as &ldquo;world; ethnic area&rdquo;.
            </Lead>
          </div>
          <div>
            <h3 className="text-xl font-semibold">Which public goals it supports</h3>
            <ul className="mt-5 grid gap-5 sm:grid-cols-2">
              {SDG_TARGETS.map((t) => (
                <li key={t.target} className="flex items-start gap-4">
                  <img
                    src={`/site/sdg/sdg-${t.goal}.jpg`}
                    alt={`UN Sustainable Development Goal ${t.goal}: ${t.name}`}
                    width={280}
                    height={280}
                    loading="lazy"
                    className="h-24 w-24 shrink-0 rounded-sm"
                  />
                  <div>
                    <p className="font-display text-2xl leading-none text-accent-700">Target {t.target}</p>
                    <p className="mt-2 text-sm leading-snug text-slate-700">{t.text}</p>
                  </div>
                </li>
              ))}
            </ul>
            <p className="mt-5 text-sm text-slate-500">
              Our reading of the UN Sustainable Development Goal targets. DISUM informs them; it does not deliver them. The
              goal icons belong to the United Nations; this website has not been approved by the United Nations.
            </p>
          </div>
        </div>
      </Band>
    </>
  )
}

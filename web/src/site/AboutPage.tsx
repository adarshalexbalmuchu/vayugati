import { Link } from 'react-router-dom'
import { FOUNDER } from './content'
import { BTN_PRIMARY, Band, Em, H2, Lead, PageHero, TEXT_LINK } from './ui'

export default function AboutPage() {
  return (
    <>
      <PageHero
        title={
          <>
            A small team making <Em>local evidence</Em> easy to find
          </>
        }
        lead="Vayu Gati is a small, independent team in Jharkhand. Our first tool is DISUM, a free public map built from published data."
      />

      <Band tone="white">
        <div className="grid items-start gap-14 lg:grid-cols-2">
          <div>
            <H2>
              Vayu Gati is the aim, <Em>DISUM is the tool</Em>
            </H2>
            <Lead className="mt-5">
              We want people to be able to see the air they breathe and the water they use, and to act on what they see.
              That starts with evidence everyone can open and check.
            </Lead>
          </div>
          <div className="space-y-4 text-lg leading-relaxed text-slate-600">
            <p>
              DISUM gathers published data on Jharkhand&rsquo;s air, water, land, forest, mining and people into one map,
              with the source named beside every figure. You can ask it a question in plain words, compare districts,
              follow a river, look at change over twenty-five years of satellite pictures, or open a district in 3D.
            </p>
            <p>
              Where we estimate something, the map says so. Where the data does not exist, it says that too.
            </p>
            <Link to="/platform" className={TEXT_LINK}>
              See what’s on the map →
            </Link>
          </div>
        </div>
      </Band>

      <Band tone="cream">
        <div className="grid gap-14 lg:grid-cols-[18rem_1fr]">
          <div data-reveal>
            <img
              src="/site/founder.jpg"
              alt={FOUNDER.name}
              width={640}
              height={640}
              loading="lazy"
              className="aspect-square w-full max-w-[18rem] rounded-2xl bg-sky-100 object-cover"
            />
          </div>
          <div>
            <p className="text-sm text-accent-700">{FOUNDER.role}</p>
            <H2 className="mt-2">{FOUNDER.name}</H2>
            <p className="mt-2 text-slate-600">{FOUNDER.credentials}</p>
            <div className="mt-5 max-w-2xl space-y-4">
              {FOUNDER.bio.map((p) => (
                <Lead key={p}>{p}</Lead>
              ))}
            </div>
            <p className="mt-8 text-sm text-slate-500">Principles</p>
            <ul className="mt-3 flex flex-wrap gap-2">
              {FOUNDER.principles.map((p) => (
                <li key={p} className="rounded-full border border-ink-900/15 px-4 py-1.5 text-sm text-slate-700">
                  {p}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Band>

      <Band tone="white" id="next">
        <H2 className="max-w-3xl">
          What we are <Em>looking for</Em>
        </H2>
        <div className="mt-10 grid gap-8 sm:grid-cols-3">
          {[
            ['Research partners', 'Institutions such as IIT Delhi to test and check what DISUM shows.'],
            ['Incubation', 'An incubator to back the project.'],
            ['Grants', 'Bigger grants to complete development and launch.'],
          ].map(([t, b]) => (
            <div key={t} data-reveal className="border-t border-ink-900/20 pt-4">
              <h3 className="font-semibold">{t}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{b}</p>
            </div>
          ))}
        </div>
        <p className="mt-8 max-w-2xl text-slate-700">
          Next: test with users, add the data they ask for, then other states. These are plans, not results. The map stays
          free for everyone.
        </p>
      </Band>

      <Band tone="cream">
        <H2 className="max-w-3xl">
          Use it, <Em>question it</Em>, build on it
        </H2>
        <Lead className="mt-5 max-w-2xl">
          If something on the map looks wrong, tell us. If you work on a place in Jharkhand and want DISUM to hold
          something it does not yet, tell us that too.
        </Lead>
        <div className="mt-10 flex flex-wrap items-center gap-6">
          <Link to="/disum" className={BTN_PRIMARY}>
            Open DISUM
          </Link>
          <Link to="/contact" className={TEXT_LINK}>
            Get in touch →
          </Link>
          <Link to="/evidence" className={TEXT_LINK}>
            Why open evidence matters →
          </Link>
        </div>
      </Band>
    </>
  )
}

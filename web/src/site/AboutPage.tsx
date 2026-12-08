import { Link } from 'react-router-dom'
import { DELIVERABLES, FOUNDER, PHASES, SITUATIONS } from './content'
import { BTN_PRIMARY, Band, Cite, Em, H2, Lead, PageHero, Stat, TEXT_LINK } from './ui'

export default function AboutPage() {
  return (
    <>
      <PageHero
        title={
          <>
            A small team making <Em>local air</Em> visible
          </>
        }
        lead="Vayu Gati is a small, independent team building the tools to close the gap between air-quality information and local action."
      />

      <Band tone="white">
        <div className="grid items-center gap-14 lg:grid-cols-2">
          <div>
            <H2>
              Software cannot help a town <Em>that has no data</Em>
            </H2>
            <Lead className="mt-5">
              We have built a public map of Jharkhand&rsquo;s air, water, land and people from published data. Building our
              software taught us one lesson above all: where there is no monitor, there is nothing for software to work
              with.
            </Lead>
          </div>
          <div className="grid gap-10 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
            <Stat value="2" label="places in Jharkhand in the daily air-quality index, in our review of September–December 2026" />
            <Stat value="47%" label="of Indians lived more than 50 km from an air-quality monitor at the end of 2022" />
            <Stat value="12%" label="of India’s 4,041 towns and cities had any air-quality monitor at the end of 2022" />
            <Cite ids={['bulletin', 'cse']} className="sm:col-span-3 lg:col-span-1 xl:col-span-3" />
          </div>
        </div>
      </Band>

      <Band tone="cream">
        <H2 className="max-w-3xl">
          What people can know about their air depends on <Em>how far they live from a monitor</Em>
        </H2>
        <div className="mt-12 grid gap-x-10 gap-y-10 md:grid-cols-3">
          {SITUATIONS.map((s) => (
            <div key={s.range} data-reveal className="border-t border-ink-900/20 pt-4">
              <h3 className="text-lg font-semibold">{s.range}</h3>
              <p className="mt-1 text-sm text-accent-700">{s.share}</p>
              <p className="mt-3 leading-relaxed text-slate-600">{s.body}</p>
            </div>
          ))}
        </div>
        <Cite ids={['cse']} className="mt-6" />
      </Band>

      <Band tone="ink">
        <H2 className="max-w-3xl">
          We start with <Em>one coalfield</Em>
        </H2>
        <Lead className="mt-5 max-w-2xl">
          Dhanbad–Jharia is a hard place to measure air: mines, haul roads, fires and homes sit side by side, and the few
          government stations report patchily. Our monitors are meant to add to the government&rsquo;s stations, not to
          replace them.
        </Lead>
        <div className="mt-12 grid gap-8 md:grid-cols-2">
          {PHASES.map((p) => (
            <div key={p.label} data-reveal className="rounded-lg border border-cream/15 p-6">
              <p className="text-sm text-sky-200">{p.label}</p>
              <h3 className="mt-2 text-xl font-semibold">{p.title}</h3>
              <p className="mt-3 leading-relaxed opacity-75">{p.body}</p>
            </div>
          ))}
        </div>
        <Link to="/node" className={`${TEXT_LINK} mt-8 !text-sky-300`}>
          See the monitor we are designing →
        </Link>
      </Band>

      <Band tone="white">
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

      <Band tone="cream">
        <H2 className="max-w-3xl">
          What people will be able to <Em>see</Em>
        </H2>
        <ul className="mt-10 grid gap-x-10 gap-y-6 sm:grid-cols-2">
          {DELIVERABLES.map((d) => (
            <li key={d} data-reveal className="border-t border-ink-900/20 pt-4 leading-relaxed text-slate-700">
              {d}
            </li>
          ))}
        </ul>
        <div className="mt-12 flex flex-wrap items-center gap-6">
          <Link to="/contact" className={BTN_PRIMARY}>
            Get in touch
          </Link>
          <Link to="/evidence" className={TEXT_LINK}>
            Read the evidence →
          </Link>
        </div>
      </Band>
    </>
  )
}

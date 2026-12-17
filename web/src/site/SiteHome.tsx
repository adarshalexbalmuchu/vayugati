import { ArrowRight } from 'lucide-react'
import { useRef } from 'react'
import { Link } from 'react-router-dom'
import headerSkyline from '../assets/hero-jharkhand.jpg'
import { CAPABILITIES } from './content'
import { Words, gsap, useGsap } from './motion'
import { BTN_PRIMARY, Band, Container, Em, H2, Lead, TEXT_LINK } from './ui'

// Screenshots of the live map, taken 16 Dec 2026. Each has the words that go with it.
const SHOWS = [
  {
    img: '/site/disum/ask.jpg',
    alt: 'The map after the question “Which district has the most forest?”, with a ranked list of five districts beside it',
    title: 'Ask the map',
    body: 'Type a question in plain words. DISUM answers with published figures, names the source, and shows the districts on the map. The panel can be read in English or Hindi.',
    note: 'Here: forest area by district, Forest Survey of India, ISFR 2023.',
  },
  {
    img: '/site/disum/water.jpg',
    alt: 'A river’s path across Jharkhand on the map, with coal mines, forest and hills around it',
    title: 'Follow the water',
    body: 'Ask where a place’s water goes. The map traces the river’s path and the land that drains to it, an estimate from the shape of the land.',
    note: 'Rivers, mines, forest and hills share one map.',
  },
  {
    img: '/site/disum/compare.jpg',
    alt: 'The same stretch of forest in 2000 and 2025, side by side with a sliding divider',
    title: 'Change you can see',
    body: 'Satellite pictures from 2000 to 2025, five years apart, set side by side over the same ground.',
    note: 'Slide the divider to compare two years.',
  },
  {
    img: '/site/disum/3d.jpg',
    alt: 'Dhanbad district shown in 3D with its towns named',
    title: 'The land in 3D',
    body: 'Open a district, or an area you draw, in 3D, with its hills and water standing up and every mapped site one click from its details.',
    note: 'Here: Dhanbad district.',
  },
]

export default function SiteHome() {
  const rootRef = useRef<HTMLDivElement>(null)

  useGsap(rootRef, (_c, q) => {
    const hero = q('[data-hero]')[0]
    // Hero: headline words rise out of a mask, then the rest settles in.
    gsap
      .timeline({ defaults: { ease: 'power4.out' } })
      .from(q('[data-word]'), { yPercent: 118, duration: 1.2, stagger: 0.07 })
      .from(q('[data-hero-fade]'), { y: 26, opacity: 0, duration: 0.9, stagger: 0.12 }, '-=0.7')
    gsap.to(q('[data-hero-text]'), {
      y: -70,
      opacity: 0.08,
      ease: 'none',
      scrollTrigger: { trigger: hero, start: 'top top', end: '75% top', scrub: true },
    })
    gsap.to(q('[data-hero-skyline]'), {
      yPercent: 35,
      ease: 'none',
      scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true },
    })
  })

  return (
    <div ref={rootRef}>
      <section data-hero className="relative overflow-hidden bg-gradient-to-b from-sky-300 via-sky-200 to-sky-100 text-ink-900">
        <Container className="relative z-10 pb-52 pt-36 sm:pb-64 sm:pt-44">
          <div data-hero-text className="will-change-transform">
            <p data-hero-fade className="mb-5 text-sm font-medium uppercase tracking-[0.14em] text-accent-700">DISUM by Vayugati</p>
            <h1 className="max-w-4xl text-4xl font-semibold leading-[1.08] tracking-[-0.015em] sm:text-6xl">
              <Words text="One public map of" />{' '}
              <Em className="text-accent-700">
                <Words text="Jharkhand." />
              </Em>
            </h1>
            <p data-hero-fade className="mt-4 text-sm text-ink-700">Data Intelligence for Spatial Understanding and Mapping</p>
            <Lead className="mt-6 max-w-2xl">
              <span data-hero-fade className="block">
                DISUM brings published data on the state&rsquo;s air, water, land, forest, mining and people into one place,
                with the source beside every fact. It is free to use and needs nothing installed.
              </span>
            </Lead>
            <div data-hero-fade className="mt-8 flex flex-wrap items-center gap-x-7 gap-y-4">
              <Link to="/disum" className={BTN_PRIMARY}>
                Open DISUM
              </Link>
              <Link to="/platform" className={TEXT_LINK}>
                What’s on the map <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>
          </div>
        </Container>
        <img
          data-hero-skyline
          src={headerSkyline}
          alt=""
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 z-0 h-32 w-full object-cover opacity-90 sm:h-auto [mask-image:linear-gradient(to_bottom,transparent,black_35%)]"
        />
      </section>

      <Band tone="cream" id="winner">
        <div className="grid items-center gap-8 lg:grid-cols-12 lg:gap-12">
          <div className="min-w-0 lg:col-span-6">
            <p className="text-sm font-medium uppercase tracking-[0.14em] text-accent-700">Winner</p>
            <H2 className="mt-3">
              SBI Youth Ideathon <Em>2026</Em>
            </H2>
            <Lead className="mt-5">
              Vayu Gati won the SBI Youth Ideathon 2026. DISUM was presented at the grand finale at IIT Delhi.
            </Lead>
            <div className="mt-8">
              <Link to="/disum" className={BTN_PRIMARY}>
                Open DISUM
              </Link>
            </div>
          </div>
          <div className="min-w-0 lg:col-span-6">
            <img
              src="/site/ideathon-winner.jpg"
              alt="The Winner board of the SBI Youth Ideathon 2026 grand finale, held on stage with the judges"
              width={1600}
              height={1067}
              loading="lazy"
              className="aspect-[3/2] w-full rounded-2xl border border-ink-900/10 bg-sky-100 object-cover shadow-[0_12px_32px_rgba(66,43,28,0.12)]"
            />
          </div>
        </div>
      </Band>

      <Band tone="white" id="see">
        <div className="max-w-3xl">
          <H2>
            Ask it, follow it, <Em>see it</Em>
          </H2>
          <Lead className="mt-5">
            DISUM is made for people who need an answer about a place: a district officer, a researcher, a journalist, a
            student, a resident. Four of the things it does, as they look on the live map.
          </Lead>
        </div>
        <div className="mt-14 space-y-20">
          {SHOWS.map((s, i) => (
            <div key={s.title} data-reveal className="grid items-center gap-8 lg:grid-cols-12 lg:gap-12">
              <div className={`min-w-0 lg:col-span-7 ${i % 2 ? 'lg:order-2' : ''}`}>
                <img
                  src={s.img}
                  alt={s.alt}
                  width={1200}
                  height={800}
                  loading="lazy"
                  className="aspect-[3/2] w-full rounded-2xl border border-ink-900/10 bg-sky-100 object-cover shadow-[0_12px_32px_rgba(66,43,28,0.12)]"
                />
              </div>
              <div className="min-w-0 lg:col-span-5">
                <h3 className="text-2xl font-semibold tracking-tight sm:text-3xl">{s.title}</h3>
                <p className="mt-4 text-lg leading-relaxed text-slate-600">{s.body}</p>
                <p className="mt-3 text-sm text-slate-500">{s.note}</p>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-16">
          <Link to="/disum" className={BTN_PRIMARY}>
            Try it on the map
          </Link>
        </div>
      </Band>

      <Band tone="cream" id="example">
        <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-14">
          <div className="min-w-0 lg:col-span-6">
            <p className="text-sm font-medium uppercase tracking-[0.14em] text-accent-700">A question it can answer today</p>
            <H2 className="mt-3">
              Where does Ranchi&rsquo;s water <Em>come from?</Em>
            </H2>
            <Lead className="mt-5">
              Ask it of any district. The map shows the land that sends water in, the rivers that come in and the rivers that
              leave, and every fact in the answer names its source.
            </Lead>
            <dl className="mt-8 grid gap-6 sm:grid-cols-3">
              <div className="border-t border-ink-900/20 pt-3">
                <dt className="font-display text-4xl leading-none text-accent-700">4 in, 4 out</dt>
                <dd className="mt-2 text-sm leading-snug text-slate-600">major rivers (India-WRIS)</dd>
              </div>
              <div className="border-t border-ink-900/20 pt-3">
                <dt className="font-display text-4xl leading-none text-accent-700">4,210 km²</dt>
                <dd className="mt-2 text-sm leading-snug text-slate-600">of land outside Ranchi sends water in (modelled)</dd>
              </div>
              <div className="border-t border-ink-900/20 pt-3">
                <dt className="font-display text-4xl leading-none text-accent-700">289</dt>
                <dd className="mt-2 text-sm leading-snug text-slate-600">million m³ held by the Getalsud dam (National Register of Large Dams)</dd>
              </div>
            </dl>
            <p className="mt-6 text-xs leading-relaxed text-slate-500">
              Areas and water paths are modelled from the shape of the land (FABDEM), not measured. Rivers: India-WRIS. Dams:
              National Register of Large Dams, Central Water Commission.
            </p>
          </div>
          <div className="min-w-0 lg:col-span-6">
            <img
              src="/site/disum/ranchi-water.jpg"
              alt="Ranchi district outlined on the map, with blue shading for the land that sends water in, a blue ring where a river enters and amber rings where rivers leave"
              width={1000}
              height={974}
              loading="lazy"
              className="w-full rounded-2xl border border-ink-900/10 bg-sky-100 shadow-[0_12px_32px_rgba(66,43,28,0.12)]"
            />
            <p className="mt-3 text-sm text-slate-500">
              Blue shade: land that sends water in. Blue ring: river in. Amber ring: river out.
            </p>
          </div>
        </div>
      </Band>

      <Band tone="white" id="more">
        <H2 className="max-w-3xl">
          Everything on <Em>one map</Em>
        </H2>
        <div className="mt-12 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
          {CAPABILITIES.map((c) => (
            <div key={c.title} data-reveal className="border-t border-ink-900/20 pt-4">
              <h3 className="font-semibold">{c.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{c.body}</p>
            </div>
          ))}
        </div>
      </Band>

      <Band tone="ink" id="why">
        <div className="grid items-start gap-12 lg:grid-cols-12">
          <div className="min-w-0 lg:col-span-6">
            <H2>
              Published data is <Em>hard to find and hard to use</Em>
            </H2>
          </div>
          <div className="min-w-0 lg:col-span-6">
            <p className="text-lg leading-relaxed text-cream/80">
              Information about a place in India sits within separate agencies and departments, and not all of it is
              digitalised. What is online is spread across separate portals, most covering one topic or built for experts,
              so officials, students, journalists and citizens cannot see a place as a whole.
            </p>
            <p className="mt-4 text-lg leading-relaxed text-cream/80">
              DISUM gathers what is published into one map, so a question about a district or a town can be answered in a
              minute.
            </p>
            <p className="mt-4 text-sm text-cream/60">
              Source: Takshashila Institution, State of India&rsquo;s Geospatial Portal (October 2025), pages 6 and 10.
            </p>
          </div>
        </div>
        <div className="mt-14 grid gap-8 sm:grid-cols-3">
          {[
            ['The source is on every fact', 'Each figure names who published it and when.'],
            ['Estimates are called estimates', 'If a number comes from a satellite or a model, the map says so and rounds it.'],
            ['Free for everyone', 'No one is charged to use the map, and the tables are free to download.'],
          ].map(([t, b]) => (
            <div key={t} data-reveal className="border-t border-cream/25 pt-4">
              <h3 className="font-semibold">{t}</h3>
              <p className="mt-2 text-sm leading-relaxed text-cream/70">{b}</p>
            </div>
          ))}
        </div>
      </Band>

      <Band tone="white" id="for">
        <H2 className="max-w-3xl">
          Who it is <Em>for</Em>
        </H2>
        <div className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ['Government officials and planners', 'See what is in a district before deciding where to act.'],
            ['Researchers and students', 'Find published data on a place, with its source, in one spot.'],
            ['Journalists and NGOs', 'Check a fact about a district, a town or a site.'],
            ['Citizens', 'Look up the place where you live.'],
          ].map(([t, b]) => (
            <div key={t} data-reveal className="border-t border-ink-900/20 pt-4">
              <h3 className="font-semibold">{t}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{b}</p>
            </div>
          ))}
        </div>
      </Band>

      <section className="bg-gradient-to-b from-sky-200 to-sky-300 text-ink-900">
        <Container className="py-20 sm:py-24">
          <H2 className="max-w-3xl">
            DISUM is the first tool from <Em>Vayu Gati</Em>
          </H2>
          <Lead className="mt-5 max-w-2xl">
            Vayu Gati is a small, independent team in Jharkhand. Our aim is to give people local evidence they can trust, so
            that the air they breathe and the water they use can be seen, and acted on.
          </Lead>
          <div className="mt-8 flex flex-wrap items-center gap-x-7 gap-y-4">
            <Link to="/disum" className={BTN_PRIMARY}>
              Open DISUM
            </Link>
            <Link to="/about" className={TEXT_LINK}>
              About Vayu Gati <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
        </Container>
      </section>
    </div>
  )
}

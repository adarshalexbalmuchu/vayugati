import Lenis from 'lenis'
import 'lenis/dist/lenis.css'
import { useEffect, useRef } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { LogoWordmark } from '../components/AppShell'
import { GlassFilterDefs, GlassSurface } from '../components/GlassSurface'
import { useAuth } from '../lib/auth'
import { DELHI_ON } from '../lib/delhi'
import { ScrollTrigger, gsap, useGsap } from './motion'
import { SiteFooter } from './SiteFooter'

const NAV = [
  { to: '/', label: 'Home' },
  { to: '/platform', label: 'Platform' },
  { to: '/evidence', label: 'Evidence' },
  { to: '/node', label: 'Node' },
  { to: '/about', label: 'About' },
  { to: '/contact', label: 'Contact' },
]

export default function SiteLayout() {
  const { session } = useAuth()
  const { pathname, hash } = useLocation()
  const rootRef = useRef<HTMLDivElement>(null)
  const lenisRef = useRef<Lenis | null>(null)

  // Smooth, ScrollTrigger-synced scrolling; also removes pin jitter on trackpads.
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const lenis = new Lenis({ lerp: 0.1, anchors: true })
    lenisRef.current = lenis
    lenis.on('scroll', ScrollTrigger.update)
    const tick = (t: number) => lenis.raf(t * 1000)
    gsap.ticker.add(tick)
    gsap.ticker.lagSmoothing(0)
    return () => {
      gsap.ticker.remove(tick)
      lenis.destroy()
      lenisRef.current = null
    }
  }, [])

  useEffect(() => {
    if (!hash) {
      if (lenisRef.current) lenisRef.current.scrollTo(0, { immediate: true })
      else window.scrollTo(0, 0)
    }
    ScrollTrigger.refresh()
    void document.fonts?.ready.then(() => ScrollTrigger.refresh())
    const refresh = () => ScrollTrigger.refresh()
    document.fonts?.addEventListener('loadingdone', refresh)
    window.addEventListener('load', refresh)
    return () => {
      document.fonts?.removeEventListener('loadingdone', refresh)
      window.removeEventListener('load', refresh)
    }
  }, [pathname, hash])

  // Shared scroll behaviour for every public page, driven by data attributes.
  useGsap(
    rootRef,
    (_c, q) => {
      const items = q('[data-reveal]')
      gsap.set(items, { y: 36, opacity: 0 })
      ScrollTrigger.batch(items, {
        start: 'top 90%',
        once: true,
        onEnter: (batch) =>
          gsap.to(batch, { y: 0, opacity: 1, duration: 0.9, ease: 'power3.out', stagger: 0.1, overwrite: true }),
      })

      const restore: Array<() => void> = []
      q('[data-count]').forEach((node) => {
        const el = node as HTMLElement
        const raw = el.dataset.count ?? ''
        const to = parseFloat(raw)
        if (!(to >= 5)) return
        const dec = (raw.split('.')[1] ?? '').length
        const pre = el.dataset.prefix ?? ''
        const suf = el.dataset.suffix ?? ''
        const final = el.textContent
        const obj = { v: 0 }
        el.textContent = pre + (0).toFixed(dec) + suf
        gsap.to(obj, {
          v: to,
          duration: 1.6,
          ease: 'power2.out',
          scrollTrigger: { trigger: el, start: 'top 90%', once: true },
          onUpdate: () => {
            el.textContent = pre + obj.v.toFixed(dec) + suf
          },
        })
        restore.push(() => {
          el.textContent = final
        })
      })

      q('[data-scrub]').forEach((el) => {
        gsap.fromTo(
          el.querySelectorAll('[data-w]'),
          { opacity: 0.14 },
          {
            opacity: 1,
            ease: 'none',
            stagger: 0.12,
            scrollTrigger: { trigger: el, start: 'top 82%', end: 'bottom 52%', scrub: true },
          },
        )
      })

      return () => restore.forEach((fn) => fn())
    },
    [pathname],
  )

  return (
    <div ref={rootRef} className="flex min-h-screen flex-col bg-cream font-site text-ink-900">
      <GlassFilterDefs />

      {/* a phone: two quiet rows, the name and the map above a rule, the pages under it with the current one underlined; wider screens: one bar */}
      <header className="fixed inset-x-0 top-3 z-30 px-3 sm:px-6">
        <div className="mx-auto max-w-6xl rounded-2xl shadow-[0_4px_18px_rgba(15,23,42,0.12)] md:rounded-full md:shadow-[0_6px_6px_rgba(0,0,0,0.2),0_0_20px_rgba(0,0,0,0.1)]">
          <GlassSurface radiusClassName="rounded-2xl md:rounded-full" ambientShadow={false} tint={0.9} className="px-3 pb-1 md:pb-0 md:pl-6 md:pr-2">
            <div className="grid h-14 grid-cols-[auto_1fr_auto] items-center gap-3 md:h-16 md:gap-4">
              <Link to="/" aria-label="Vayu Gati home" className="flex min-h-11 items-center gap-2 md:gap-3">
                <LogoWordmark className="h-8 w-auto md:h-11" />
                <span className="whitespace-nowrap font-display text-[1.35rem] leading-none text-ink-900 md:text-2xl">Vayu Gati</span>
              </Link>
              <nav className="hidden items-center justify-center gap-7 text-sm md:flex" aria-label="Primary">
                {NAV.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      isActive ? 'font-medium text-slate-900' : 'text-slate-700 hover:text-slate-900'
                    }
                  >
                    {item.label}
                  </NavLink>
                ))}
              </nav>
              <Link
                to="/app"
                className="col-start-3 whitespace-nowrap rounded-lg bg-slate-900 px-3.5 py-2.5 text-[13px] font-medium text-white hover:bg-slate-700 md:rounded-full md:px-5 md:text-sm"
              >
                {!DELHI_ON ? 'Open the map' : session ? 'Open app' : 'Sign in'}
              </Link>
            </div>
            <nav
              className="flex items-stretch justify-between gap-1 overflow-x-auto border-t border-slate-900/10 text-xs min-[380px]:text-[13px] md:hidden"
              aria-label="Primary mobile"
            >
              {NAV.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    // the underline is drawn on every link and shown on the current one, so no word shifts when the page changes
                    `inline-flex min-h-11 items-center whitespace-nowrap border-b-2 ${isActive ? 'border-slate-900 font-medium text-slate-900' : 'border-transparent text-slate-600'}`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>
          </GlassSurface>
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <SiteFooter nav={NAV} signedIn={!!session} />
    </div>
  )
}

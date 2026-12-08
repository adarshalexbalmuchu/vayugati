import Lenis from 'lenis'
import 'lenis/dist/lenis.css'
import { useEffect, useRef } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { DELHI_ON } from '../lib/delhi'
import { ScrollTrigger, gsap, useGsap } from './motion'
import { SiteFooter } from './SiteFooter'
import { SiteHeader } from './SiteHeader'

const NAV = [
  { to: '/', label: 'Home' },
  { to: '/platform', label: 'What’s on the map' },
  { to: '/evidence', label: 'Evidence' },
  { to: '/node', label: 'Node' },
  { to: '/about', label: 'About' },
  { to: '/contact', label: 'Contact' },
]

/** The name in the browser tab for each page (the home page keeps the name from index.html). */
const TAB_TITLES: Record<string, string> = {
  '/platform': 'What’s on the map',
  '/evidence': 'Evidence',
  '/node': 'Node',
  '/about': 'About',
  '/contact': 'Contact',
  '/privacy': 'Privacy',
  '/data': 'Data',
}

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
    const name = TAB_TITLES[pathname.replace(/\/+$/, '')]
    const before = document.title
    if (name) document.title = `${name} · Vayu Gati`
    return () => {
      if (name) document.title = before
    }
  }, [pathname])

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
      <SiteHeader nav={NAV} lenis={lenisRef} action={!DELHI_ON ? { short: 'Map', long: 'Open map', full: 'Open the map' } : session ? { short: 'App', long: 'Open app', full: 'Open app' } : { short: 'Sign in', long: 'Sign in', full: 'Sign in' }} />

      <main className="flex-1">
        <Outlet />
      </main>

      <SiteFooter nav={NAV} signedIn={!!session} />
    </div>
  )
}

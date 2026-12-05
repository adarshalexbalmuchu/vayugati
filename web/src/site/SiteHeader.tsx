import { useEffect, useRef, useState, type RefObject } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import type Lenis from 'lenis'
import { LogoWordmark } from '../components/AppShell'

export interface SiteNavItem { to: string; label: string }

// every page in one line needs this much room: below it (phones and upright tablets), the menu
const DESKTOP = '(min-width: 1024px)'
const brandButton = 'inline-flex items-center justify-center whitespace-nowrap rounded-md bg-ink-700 font-medium text-cream transition hover:bg-ink-900'

function Brand({ className = '' }: { className?: string }) {
  return (
    <Link to="/" aria-label="Vayu Gati home" className={`flex min-h-11 items-center gap-2 lg:gap-3 ${className}`}>
      <LogoWordmark className="h-8 w-auto lg:h-11" />
      <span className="whitespace-nowrap font-display text-[1.35rem] leading-none text-ink-900 lg:text-2xl">Vayu Gati</span>
    </Link>
  )
}

/**
 * The website's header. On a phone, one line (the name, the map, "Menu"), clear at the top of a page and cream once scrolled; the menu fills
 * the screen with the pages set large. On wider screens, one bar with every page in it. "Open the map" is in view in all of them.
 *
 * The open menu is an entry in the browser's history, so the phone's Back button closes it, and a page chosen from it takes that entry's
 * place (Back from there goes to the page the menu was opened on).
 */
export function SiteHeader({ nav, action, lenis }: { nav: SiteNavItem[]; action: { short: string; long: string; full: string }; lenis?: RefObject<Lenis | null> }) {
  const location = useLocation()
  const navigate = useNavigate()
  const open = (location.state as { menu?: boolean } | null)?.menu === true
  const [scrolled, setScrolled] = useState(false)
  const opener = useRef<HTMLButtonElement>(null)
  const closer = useRef<HTMLButtonElement>(null)
  const wasOpen = useRef(false)

  const here = { pathname: location.pathname, search: location.search, hash: location.hash }
  const show = () => navigate(here, { state: { menu: true } })
  const close = () => navigate(-1)

  useEffect(() => {
    const read = () => setScrolled(window.scrollY > 8)
    read()
    window.addEventListener('scroll', read, { passive: true })
    return () => window.removeEventListener('scroll', read)
  }, [location.pathname])

  // while the menu is up: the page behind neither scrolls nor takes the keyboard, Escape closes, and a widened window drops the menu
  useEffect(() => {
    if (!open) {
      if (wasOpen.current) opener.current?.focus({ preventScroll: true })
      wasOpen.current = false
      return
    }
    wasOpen.current = true
    const smooth = lenis?.current
    smooth?.stop()
    const root = document.documentElement
    const overflow = root.style.overflow
    root.style.overflow = 'hidden'
    const behind = Array.from(document.querySelectorAll<HTMLElement>('main, footer'))
    behind.forEach((n) => { n.inert = true })
    closer.current?.focus({ preventScroll: true })
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') navigate(-1) }
    const wide = window.matchMedia(DESKTOP)
    const widened = () => { if (wide.matches) navigate(-1) }
    window.addEventListener('keydown', escape)
    wide.addEventListener('change', widened)
    return () => {
      window.removeEventListener('keydown', escape)
      wide.removeEventListener('change', widened)
      behind.forEach((n) => { n.inert = false })
      root.style.overflow = overflow
      smooth?.start()
    }
  }, [open, lenis, navigate])

  return (
    <header className="fixed inset-x-0 top-0 z-30 lg:top-3 lg:px-6">
      {/* phone */}
      <div data-site-bar className={`border-b pt-[env(safe-area-inset-top)] transition-colors lg:hidden ${scrolled ? 'border-ink-700/15 bg-cream/95 shadow-[0_6px_20px_rgba(66,43,28,0.12)] backdrop-blur' : 'border-ink-900/20 bg-transparent'}`}>
        <div className="flex h-16 items-center justify-between gap-2 px-5 max-[359px]:px-3">
          <Brand />
          <div className="flex items-center gap-3 max-[359px]:gap-2">
            <Link to="/app" className={`${brandButton} h-11 px-3.5 text-[13px]`}>
              <span className="max-[359px]:hidden">{action.long}</span>
              <span className="min-[360px]:hidden">{action.short}</span>
            </Link>
            <button ref={opener} type="button" onClick={show} aria-expanded={open} aria-controls="site-menu" className="min-h-11 min-w-11 font-display text-2xl italic leading-none text-ink-900">
              Menu
            </button>
          </div>
        </div>
      </div>

      {/* wider screens */}
      <div className="mx-auto hidden h-16 max-w-6xl grid-cols-[auto_1fr_auto] items-center gap-4 rounded-2xl border border-ink-700/10 bg-cream/95 pl-6 pr-3 shadow-[0_8px_26px_rgba(66,43,28,0.14)] backdrop-blur lg:grid">
        <Brand />
        <nav className="flex items-center justify-center gap-5 text-sm xl:gap-7" aria-label="Primary">
          {nav.map((item) => (
            <NavLink key={item.to} to={item.to} className="group inline-grid min-h-11 items-center justify-items-center">
              {({ isActive }) => (
                <>
                  {/* the room of the larger italic is kept for every page, so no word shifts when the page changes */}
                  <span aria-hidden className="invisible col-start-1 row-start-1 font-display text-xl italic">{item.label}</span>
                  <span className={`col-start-1 row-start-1 ${isActive ? 'font-display text-xl italic text-accent-700' : 'text-ink-700 group-hover:text-ink-900 group-hover:underline group-hover:underline-offset-4'}`}>{item.label}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <Link to="/app" className={`${brandButton} h-10 px-5 text-sm`}>{action.full}</Link>
      </div>

      {open && (
        <div id="site-menu" role="dialog" aria-modal="true" aria-label="Menu" data-lenis-prevent
          className="fixed inset-0 z-50 flex animate-fade-in flex-col overflow-y-auto overscroll-contain bg-cream text-ink-900 motion-reduce:animate-none lg:hidden">
          <div className="sticky top-0 z-10 flex shrink-0 items-center justify-between border-b border-ink-900/20 bg-cream px-5 pt-[env(safe-area-inset-top)] max-[359px]:px-3">
            <span className="flex h-16 items-center gap-2">
              <LogoWordmark className="h-8 w-auto" />
              <span aria-hidden className="font-display text-[1.35rem] leading-none">Vayu Gati</span>
            </span>
            <button ref={closer} type="button" onClick={close} className="min-h-11 min-w-11 font-display text-2xl italic leading-none">Close</button>
          </div>
          {/* a phone held sideways has little height: the pages stand in two columns */}
          <nav aria-label="Pages" className="flex flex-1 flex-col justify-center px-5 py-3 [@media(max-height:560px)]:grid [@media(max-height:560px)]:grid-cols-2 [@media(max-height:560px)]:content-center [@media(max-height:560px)]:gap-x-8">
            {nav.map((item) => (
              <NavLink key={item.to} to={item.to} replace
                // the page the menu was opened on: close it and go to the top
                onClick={() => { if (item.to === location.pathname) window.setTimeout(() => window.scrollTo(0, 0), 0) }}
                className={({ isActive }) => `border-b border-ink-900/15 py-3 font-display text-[2.5rem] leading-none last:border-b-0 [@media(max-height:560px)]:py-2.5 [@media(max-height:560px)]:text-2xl ${isActive ? 'italic text-accent-700' : ''}`}>
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="shrink-0 px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-2">
            <Link to="/app" replace className={`${brandButton} h-12 w-full text-base`}>{action.full}</Link>
          </div>
        </div>
      )}
    </header>
  )
}

import type { ReactNode } from 'react'
import { IS_INDIA, MAP_STATE } from '../lib/mapState'
import { useEffect, useState } from 'react'
import { Droplets, Thermometer } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { roleHome, useAuth } from '../lib/auth'
import { PUBLIC_DASHBOARD } from '../lib/publicDashboard'
import { DELHI_ON } from '../lib/delhi'
import LangToggle from './LangToggle'
import PlaceButton from './map/PlaceButton'
import { useCity } from '../lib/city'
import { fetchCityWeatherNow } from '../lib/data'
import { useSelectedDistrict } from '../lib/jhSelection'
import { formatCoords, goToCoords, parseCoords, useMapCoords } from '../lib/mapCoords'
import { fetchAirportReports, measuredFor } from '../lib/airportWeather'
import { fetchStateWeather, weatherView } from '../lib/jhWeather'
import { initOfflineSync } from '../lib/offlineSync'
import { useAsync } from '../lib/useAsync'
import headerSkyline from '../assets/header-skyline.jpg'
import headerJharkhand from '../assets/header-jharkhand.jpg'
import DegradedDataBanner from './DegradedDataBanner'
import { GlassFilterDefs } from './GlassSurface'
import MobileBottomNav from './MobileNav'
import { OfflineBanner } from './ui'

// ── Brand marks ──────────────────────────────────────────────────────────────
// The real Vayu Gati logo (web/public/brand/logo.png) — the same file used
// in every branding placement (icon rail, top bar, login screen), per the
// explicit "use everywhere the same image" instruction, rather than
// commissioning separate icon/wordmark variants. Background made
// transparent from the original flat-sky-blue export (a mechanical
// background-strip, not a redraw) so it sits cleanly on the white shell.
// The source artwork already contains the full "VAYU GATI" wordmark, so
// LogoWordmark below renders the image alone — no separate text label
// layered next to it, which would just duplicate what's already drawn.
export function LogoMark({ className = 'h-8 w-14' }: { className?: string }) {
  return <img src="/brand/logo.png" alt="Vayu Gati" aria-hidden className={`${className} object-contain`} />
}

/** Full wordmark - for login / brand surfaces only. */
/** Picks the active city. Renders nothing unless city_config has more than
 *  one active city, so a Delhi-only deployment looks exactly as before. */
function CitySwitcher() {
  const { cityCode, cities, setCity } = useCity()
  if (cities.length < 2) return null
  return (
    <label className="flex items-center rounded-lg bg-white/75 px-1.5 py-1 shadow-sm backdrop-blur-sm">
      <span className="sr-only">City</span>
      <select
        value={cityCode}
        onChange={(e) => setCity(e.target.value)}
        className="focus-ring max-w-[10rem] cursor-pointer truncate rounded-md bg-transparent py-0.5 text-xs font-semibold text-slate-700"
      >
        {cities.map((c) => (
          <option key={c.cityCode} value={c.cityCode}>
            {c.map.menuLabel ?? c.map.label}
          </option>
        ))}
      </select>
    </label>
  )
}

/** City temperature and humidity now (median across wards of each ward's
 *  latest MET Norway reading, see fetchCityWeatherNow), re-fetched every
 *  10 min. Renders nothing when weather ingest has nothing from the last
 *  3 h, rather than showing an old value as current. */
/** Latitude and longitude under the pointer on the map (the middle of the map when the pointer is off the map). A click lets the visitor
 *  type a point; the map goes there and marks it. */
function HeaderCoords() {
  const c = useMapCoords()
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState('')
  const [err, setErr] = useState('')
  if (!c) return null
  const shown = formatCoords(c.lat, c.lng)
  const go = () => {
    const r = parseCoords(text)
    if ('error' in r) { setErr(r.error); return }
    goToCoords(r.lat, r.lng)
    setEditing(false); setErr('')
  }
  const box = 'hidden items-center gap-2 rounded-lg bg-white/75 px-2.5 py-1.5 text-xs font-semibold tabular-nums text-slate-700 shadow-sm backdrop-blur-sm md:flex'
  if (editing) {
    return (
      <form className={`${box} relative`} onSubmit={(e) => { e.preventDefault(); go() }}>
        <label htmlFor="vg-coords" className="text-[10px] font-medium text-slate-500">Go to</label>
        <input
          id="vg-coords" autoFocus value={text} onChange={(e) => { setText(e.target.value); setErr('') }}
          onKeyDown={(e) => { if (e.key === 'Escape') { setEditing(false); setErr('') } }}
          onBlur={() => { if (!text.trim()) setEditing(false) }}
          placeholder="23.34, 85.31" inputMode="decimal" autoComplete="off" spellCheck={false} data-no-translate
          aria-invalid={err ? true : undefined}
          className="h-6 w-[10.5rem] rounded border border-slate-300 bg-white px-1.5 text-xs font-semibold text-slate-800 outline-none focus-visible:border-accent-500 focus-visible:ring-2 focus-visible:ring-accent-500/30"
        />
        <button type="submit" className="focus-ring rounded px-1.5 py-0.5 text-[11px] font-semibold text-accent-700 hover:bg-accent-50">Go</button>
        <button type="button" onClick={() => { setEditing(false); setErr('') }} className="focus-ring rounded px-1 py-0.5 text-[11px] font-medium text-slate-500 hover:bg-slate-100" aria-label="Cancel">✕</button>
        {err && <p role="alert" className="absolute left-0 top-full z-10 mt-1 whitespace-nowrap rounded-md bg-white px-2 py-1 text-[11px] font-medium text-red-700 shadow-card-lg ring-1 ring-red-200">{err}</p>}
      </form>
    )
  }
  return (
    <button
      type="button" className={`${box} focus-ring cursor-text hover:bg-white`}
      onClick={() => { setText(`${c.lat.toFixed(4)}, ${c.lng.toFixed(4)}`); setEditing(true) }}
      title={`${c.at === 'pointer' ? 'Latitude and longitude under the pointer' : 'Latitude and longitude of the middle of the map'} (WGS 84). Click to type a point and go there.`}
      aria-label={`${c.at === 'pointer' ? 'Pointer' : 'Map centre'}: ${shown}. Click to type a latitude and longitude.`}
    >
      <span className="text-[10px] font-medium text-slate-500">{c.at === 'pointer' ? 'Pointer' : 'Centre'}</span>
      <span className="min-w-[10.5rem] text-left">{shown}</span>
    </button>
  )
}

function HeaderWeather() {
  const { map: city } = useCity()
  if (city.mapFirst && IS_INDIA) return null // no one figure speaks for the whole country
  return city.mapFirst ? <StateWeather /> : <CityWeather />
}

/** The state on the map: the whole of it (median of its districts), or the district open on the map. A district with an airport shows
 *  the airport's own reading while it is fresh; everywhere else it is an Open-Meteo model estimate, and says so. Re-fetched every 10 minutes. */
function StateWeather() {
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === 'visible') setTick((v) => v + 1) }, 10 * 60_000) // not while the tab is hidden
    return () => clearInterval(t)
  }, [])
  const district = useSelectedDistrict()
  const { data } = useAsync(() => fetchStateWeather(), [tick], { cacheKey: `weather-${MAP_STATE.slug}`, staleAfterMs: 10 * 60_000 })
  const { data: reports } = useAsync(() => fetchAirportReports(), [tick], { cacheKey: 'airport-weather', staleAfterMs: 10 * 60_000 })
  const measured = district && reports ? measuredFor(reports, MAP_STATE.slug, district, Date.now()) : null
  const model = data ? weatherView(data, district) : null
  const v = measured ?? model
  if (!v || (v.tempC == null && v.humidity == null)) return null
  // Open-Meteo gives India time as '2026-11-07T16:00': show it as it is.
  const asOf = data?.asOf ? `${data.asOf.slice(11, 16)} IST` : ''
  const label = [
    v.tempC != null ? `${Math.round(v.tempC)}°C` : null,
    v.humidity != null ? `humidity ${Math.round(v.humidity)}%` : null,
  ].filter(Boolean).join(', ')
  const place = measured ? measured.place : (model?.label ?? '')
  const tag = measured ? measured.time : 'estimate'
  const title = measured
    ? `Measured at ${measured.place} at ${measured.time} IST: ${label}. One point in ${district} district. Airport weather report (NOAA aviationweather.gov); humidity worked out from temperature and dew point.`
    : `${place} now: ${label}. ${model?.medianOf ? `Median of ${model.medianOf} districts` : 'At the district centre'}. Open-Meteo weather model (CC BY 4.0)${asOf ? `, as of ${asOf}` : ''}. A model value, not a thermometer reading.`
  return (
    <div
      className="hidden items-center gap-2.5 rounded-lg bg-white/75 px-2.5 py-1.5 text-xs font-semibold tabular-nums text-slate-700 shadow-sm backdrop-blur-sm md:flex"
      title={title}
      aria-label={`${place} weather, ${measured ? `measured at ${measured.time}` : 'estimate'}: ${label}`}
    >
      <span className="flex items-baseline gap-1 text-[10px] font-medium text-slate-500">
        <span className="max-w-[9rem] truncate">{place}</span>
        <span className="text-slate-400">{tag}</span>
      </span>
      {v.tempC != null && (
        <span className="flex items-center gap-1">
          <Thermometer className="h-3.5 w-3.5 text-orange-500" aria-hidden />
          {Math.round(v.tempC)}°C
        </span>
      )}
      {v.humidity != null && (
        <span className="flex items-center gap-1">
          <Droplets className="h-3.5 w-3.5 text-sky-500" aria-hidden />
          {Math.round(v.humidity)}%
        </span>
      )}
    </div>
  )
}

function CityWeather() {
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setTick((v) => v + 1), 10 * 60_000)
    return () => clearInterval(t)
  }, [])
  const { cityId, map: city } = useCity()
  const { data } = useAsync(() => fetchCityWeatherNow(cityId), [tick, cityId], { cacheKey: 'header-weather', staleAfterMs: 15 * 60_000 })
  if (!data || (data.tempC == null && data.humidity == null)) return null
  const place = city.label
  const asOf = new Date(data.ts).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
  const label = [
    data.tempC != null ? `${Math.round(data.tempC)}°C` : null,
    data.humidity != null ? `humidity ${Math.round(data.humidity)}%` : null,
  ].filter(Boolean).join(', ')
  return (
    <div
      className="hidden items-center gap-2.5 rounded-lg bg-white/75 px-2.5 py-1.5 text-xs font-semibold tabular-nums text-slate-700 shadow-sm backdrop-blur-sm md:flex"
      title={`${place} now: ${label}. Median of ${data.wards} grid cells, MET Norway forecast model (CC BY 4.0), as of ${asOf}. A model value, not a thermometer reading.`}
      aria-label={`${place} weather now: ${label}`}
    >
      {data.tempC != null && (
        <span className="flex items-center gap-1">
          <Thermometer className="h-3.5 w-3.5 text-orange-500" aria-hidden />
          {Math.round(data.tempC)}°C
        </span>
      )}
      {data.humidity != null && (
        <span className="flex items-center gap-1">
          <Droplets className="h-3.5 w-3.5 text-sky-500" aria-hidden />
          {Math.round(data.humidity)}%
        </span>
      )}
    </div>
  )
}

export function LogoWordmark({ className = 'h-16 w-auto' }: { className?: string }) {
  return <img src="/brand/logo.png" alt="Vayu Gati" className={`${className} object-contain`} />
}

const ROLE_LABEL: Record<string, string> = {
  citizen: 'Citizen',
  field_officer: 'Field Officer',
  commander: 'Commander',
  admin: 'Admin',
}

export interface RailItem {
  key: string
  label: string
  icon: string
  /** Path to navigate to. Undefined = not built yet in this phase. */
  to?: string
  comingSoon?: string
}

/** Shared between the desktop rail and the mobile bottom nav, so the two
 *  navigation surfaces can never silently drift out of sync with each other. */
export function railItemsForRole(role: string | undefined, homePath: string, mapFirst = false): RailItem[] {
  const isCommand = role === 'commander' || role === 'admin'
  const isField = role === 'field_officer' || role === 'admin'
  const all: RailItem[] = [
    { key: 'overview', label: 'Overview', icon: '⌂', to: homePath },
    {
      key: 'incidents',
      label: 'Incidents',
      icon: '⚠',
      // Built in Phase 3, for the command roles. Field officers work incidents
      // through their missions rather than the queue.
      to: isCommand ? '/incidents' : undefined,
      comingSoon: isCommand ? undefined : 'The incident queue is a command-centre surface',
    },
    { key: 'map', label: 'Map', icon: '⚲', to: isCommand ? '/map' : undefined },
    {
      key: 'tasks',
      label: 'Tasks',
      icon: '☑',
      to: isField ? '/missions' : isCommand ? '/tasks' : undefined,
    },
    { key: 'citizens', label: 'Citizens', icon: '☺', to: isCommand ? '/citizens' : undefined },
    { key: 'sensors', label: 'Sensors', icon: '◈', to: isCommand ? '/sensors' : undefined },
    { key: 'analytics', label: 'Analytics', icon: '▤', to: isCommand ? '/analytics' : undefined },
    {
      key: 'settings',
      label: 'Settings',
      icon: '⚙',
      // Phase 10: system health + the minimal pilot admin surface.
      to: isCommand ? '/ops' : undefined,
      comingSoon: isCommand ? undefined : 'City Pack settings are a command-centre surface',
    },
  ]
  // A map-first city (Jharkhand) has no ward readings, so the pages built on them (incidents, tasks, citizens, analytics) would be empty there,
  // and "Map" is the Overview itself. Delhi keeps the full menu.
  const hiddenWhenMapFirst = new Set(['incidents', 'map', 'tasks', 'citizens', 'analytics'])
  const shown = mapFirst ? all.filter((i) => !hiddenWhenMapFirst.has(i.key)) : all
  // a visitor with no account has only the map
  return PUBLIC_DASHBOARD && !role ? shown.filter((i) => i.key === 'overview') : shown
}

/** Desktop-only nav panel — light, thin-border, Outlook/Fluent-style. Hidden
 *  below `sm`; MobileBottomNav takes over navigation on narrow viewports.
 *
 *  Click-to-toggle (not hover): hover doesn't have a reliable "off" state on
 *  touch, which left it stuck open and overlapping the header on tablets.
 *  The menu button in TopBar controls `open`; this renders a backdrop (click
 *  to close) plus a panel anchored below the header so it never overlaps the
 *  logo/header row above it. Opens from the right (Sept 2026) to match the
 *  ☰ button's position at the end of the header, next to the account menu. */
function IconRail({
  role,
  homePath,
  open,
  onClose,
}: {
  role: string | undefined
  homePath: string
  open: boolean
  onClose: () => void
}) {
  const navigate = useNavigate()
  const location = useLocation()
  const { map: city } = useCity()
  const items = railItemsForRole(role, homePath, city.mapFirst === true)

  if (!open) return null

  return (
    <>
      {/* Backdrop — click outside the panel to close. Positioned below the
          header (top-16, matching the header's own h-16) rather than
          full-screen, so the header stays usable. */}
      <div data-rail className="fixed inset-0 top-16 z-rail hidden bg-slate-900/10 sm:block" onClick={onClose} aria-hidden />
      <nav
        aria-label="Primary"
        data-rail
        className="fixed right-0 top-16 z-rail hidden w-16 flex-col items-center gap-1 border-l border-t border-slate-200 bg-white py-3 shadow-card-lg sm:flex"
        style={{ height: 'calc(100dvh - 4rem)' }}
      >
        {items.map((item) => {
          const active = !!item.to && location.pathname === item.to
          const disabled = !item.to
          return (
            <button
              key={item.key}
              type="button"
              disabled={disabled}
              title={disabled ? item.comingSoon : item.label}
              aria-current={active ? 'page' : undefined}
              aria-disabled={disabled}
              onClick={() => {
                if (item.to) {
                  navigate(item.to)
                  onClose()
                }
              }}
              className={`focus-ring group relative flex w-12 flex-col items-center gap-0.5 rounded-lg py-1.5 text-[10px] font-medium transition ${
                active
                  ? 'bg-accent-50 text-accent-700'
                  : disabled
                    ? 'cursor-not-allowed text-slate-300'
                    : 'text-slate-500 hover:bg-slate-100 hover:text-accent-600'
              }`}
            >
              {active && (
                <span className="absolute -right-2.5 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-full bg-accent-600" aria-hidden />
              )}
              <span className="text-base leading-none" aria-hidden>
                {item.icon}
              </span>
              <span className="leading-none">{item.label}</span>
              {disabled && <span className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-slate-300" aria-hidden />}
            </button>
          )
        })}
      </nav>
    </>
  )
}

/** Minimal top bar (launch UI pass): no breadcrumb text, no search input (was
 *  a disabled placeholder anyway), no help flyout — just the brand mark,
 *  notifications, and the profile menu. `subtitle` still names the active
 *  page for the browser tab title (accessibility/orientation), it just isn't
 *  rendered as visible breadcrumb text anymore - each page already carries
 *  its own in-page title.
 *
 *  `headerContent`, when passed, REPLACES the "Vayu Gati" brand text with
 *  page-specific content (Overview's own identity block + Refresh button,
 *  merging what used to be a separate row into this one) - opt-in per page,
 *  so every page that doesn't pass it keeps the plain brand text unchanged,
 *  including the mobile-only branding role that text otherwise plays (the
 *  icon rail is desktop-only; a page that opts in accepts trading that for
 *  its own content on mobile too). */
function TopBar({
  subtitle,
  headerContent,
  railOpen,
  onMenuClick,
}: {
  subtitle?: string
  headerContent?: ReactNode
  railOpen: boolean
  onMenuClick: () => void
}) {
  const { profile, signOut } = useAuth()
  const { map: cityMap } = useCity()
  // Each city has its own illustrated strip: Delhi's skyline, or Jharkhand's falls, sal forest and coalfield.
  const headerArt = !cityMap.mapFirst ? headerSkyline : MAP_STATE.full ? headerJharkhand : '' // the strip is a picture of Jharkhand
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    document.title = subtitle ? `${subtitle} · DISUM by Vayugati` : 'DISUM by Vayugati'
  }, [subtitle])

  return (
    // Illustrated Delhi skyline header (Sept 2026, user request: the plain
    // glass bar read as too clean for the product). The image is ~10:1 and
    // the bar 64px tall, so it is cropped to its lower band (monuments +
    // tree line); soft white fades at both ends keep the logo, tagline and
    // account controls readable over the trees. Height stays h-16: the nav
    // rail (top-16, calc(100dvh - 4rem)) and the Map toolbar assume it.
    <div className="z-header flex-shrink-0 border-b border-slate-200/70">
      <div
        data-header-bar
        className="relative flex h-16 items-center gap-3 bg-cover bg-no-repeat px-3 sm:px-4"
        style={{
          backgroundImage: `linear-gradient(to right, rgba(255,255,255,0.85) 0%, rgba(255,255,255,0.5) 16rem, rgba(255,255,255,0) 26rem, rgba(255,255,255,0) calc(100% - 20rem), rgba(255,255,255,0.7) 100%), url(${headerArt})`,
          backgroundPosition: 'center, center 85%',
          backgroundSize: 'cover, cover',
        }}
      >
        {/* Clicking the logo goes back to the role's own home/Overview page
            (Sept 2026) — was purely decorative before, a common convention
            this app didn't yet follow. */}
        <button
          type="button"
          onClick={() => navigate(profile ? roleHome(profile.role) : '/')}
          aria-label="Vayu Gati home page"
          className="focus-ring flex min-h-11 min-w-11 flex-shrink-0 items-center rounded-lg"
        >
          <LogoMark className="h-12 w-20" />
        </button>

        {/* The platform's name (14 Dec 2026, owner): DISUM, Data Intelligence for Spatial Understanding and Mapping, after the Vayugati logo.
            The full form is hidden on a phone, where the name alone fits. */}
        <div data-platform-name className="flex flex-shrink-0 flex-col justify-center leading-tight">
          <span className="font-wordmark text-[22px] font-extrabold leading-none tracking-[0.03em] text-[#422B1B]">DISUM</span>
          <span className="hidden text-[11px] font-semibold text-slate-600 sm:block">Data Intelligence for Spatial Understanding and Mapping</span>
        </div>

        <div className="min-w-0 flex-1">
          {headerContent ?? <span className="truncate text-[15px] font-bold tracking-tight text-slate-900 max-sm:hidden">DISUM</span>}
          {cityMap.mapFirst && <PlaceButton />}
        </div>

        <div className="ml-auto flex items-center gap-1.5">
          <CitySwitcher />
          {cityMap.mapFirst && <LangToggle />}
          {cityMap.mapFirst && <HeaderCoords />}
          <HeaderWeather />
          {!DELHI_ON ? null : !profile && PUBLIC_DASHBOARD ? (
            <button type="button" onClick={() => navigate('/login')} className="focus-ring rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-white/40">
              Staff sign in
            </button>
          ) : (
            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                className="focus-ring flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-slate-700 transition hover:bg-white/40"
              >
                <span
                  className="flex h-6 w-6 items-center justify-center rounded-full bg-accent-100 text-[11px] font-bold text-accent-700"
                  aria-hidden
                >
                  {(profile ? ROLE_LABEL[profile.role] : '?').charAt(0)}
                </span>
                <span className="hidden text-xs font-medium sm:inline">
                  {profile ? ROLE_LABEL[profile.role] ?? profile.role : ''}
                </span>
              </button>
              {menuOpen && (
                <div className="z-dropdown absolute right-0 top-full mt-1 w-48 rounded-xl border border-slate-200 bg-white p-1.5 text-sm shadow-card-lg">
                  {profile && (
                    <div className="border-b border-slate-100 px-2.5 py-2">
                      <p className="font-semibold text-slate-800">{ROLE_LABEL[profile.role] ?? profile.role}</p>
                      {profile.wardName && <p className="text-xs text-slate-400">{profile.wardName}</p>}
                    </div>
                  )}
                  <button
                    onClick={signOut}
                    className="mt-1 w-full rounded-lg px-2.5 py-1.5 text-left text-slate-700 transition hover:bg-slate-50"
                  >
                    Sign out
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Nav toggle — moved here (Sept 2026), after the account button, at
              the user's request. Still opens the same left-edge nav panel
              (IconRail/onMenuClick unchanged) - only the button's own position
              moved from before the logo to the end of the header. */}
          {DELHI_ON && <button
            type="button"
            onClick={onMenuClick}
            aria-label={railOpen ? 'Close navigation' : 'Open navigation'}
            aria-expanded={railOpen}
            className="focus-ring hidden flex-shrink-0 rounded-lg p-2 text-slate-500 transition hover:bg-white/40 sm:block"
          >
            <span className="block text-lg leading-none" aria-hidden>
              ☰
            </span>
          </button>}
        </div>
      </div>
    </div>
  )
}

/**
 * Shared, role-aware application shell: white top bar + light left icon rail
 * (desktop) / bottom nav (mobile) + responsive main workspace. Main surfaces
 * are always white/slate — no dark-themed variant (Phase 11 UI redesign
 * retired the old `dark` prop along with Overview's dark panels; see
 * docs/DESIGN_SYSTEM.md).
 */
export default function AppShell({
  subtitle,
  headerContent,
  secondaryNav,
  children,
}: {
  subtitle?: string
  /** Replaces the "Vayu Gati" brand text in the top bar with page-specific
   *  content - see TopBar's own doc comment above for the tradeoffs. */
  headerContent?: ReactNode
  /** Contextual secondary navigation for the active module (plan §19). Optional:
   *  pages that don't pass it keep the previous single-pane layout unchanged. */
  secondaryNav?: ReactNode
  children: ReactNode
}) {
  const { profile } = useAuth()
  const [railOpen, setRailOpen] = useState(false)
  const homePath = profile
    ? profile.role === 'field_officer'
      ? '/field'
      : profile.role === 'commander' || profile.role === 'admin'
        ? '/disum'
        : '/citizen'
    : PUBLIC_DASHBOARD
      ? '/disum'
      : '/'
  const { map: shellCity } = useCity()
  const railItems = railItemsForRole(profile?.role, homePath, shellCity.mapFirst === true)

  // Field-officer offline queue (Phase 12) - wired once at the shell level,
  // next to useOnlineStatus/OfflineBanner below, per ui.tsx's own extension-
  // point comment. Harmless for every other role: the queue is only ever
  // populated by MissionsView.tsx's own mutation sites.
  useEffect(() => (DELHI_ON ? initOfflineSync() : undefined), [])

  return (
    <div className="flex h-[100dvh]">
      {/* Backs every <GlassSurface> in the app (the
          page-level ones like the Map/Overview floating bars) via
          url(#glass-distortion) — mounted once here at the shell root
          rather than per-page.
          Page-level mounts of this same component were removed as
          redundant (Sept 2026). */}
      <GlassFilterDefs />
      {DELHI_ON && <IconRail role={profile?.role} homePath={homePath} open={railOpen} onClose={() => setRailOpen(false)} />}
      <div className="flex min-w-0 flex-1 flex-col bg-white text-slate-900">
        <TopBar
          subtitle={subtitle}
          headerContent={headerContent}
          railOpen={railOpen}
          onMenuClick={() => setRailOpen((v) => !v)}
        />
        <OfflineBanner />
        <DegradedDataBanner />
        {secondaryNav ? (
          // Contextual nav: a column on desktop, a scrollable strip on narrow
          // screens. It must never simply disappear — it is the only way to
          // change queue.
          <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
            <nav
              aria-label="Secondary"
              className="flex-shrink-0 overflow-x-auto border-b border-slate-200 bg-slate-50 p-2 sm:w-44 sm:overflow-x-visible sm:overflow-y-auto sm:border-b-0 sm:border-r"
            >
              {secondaryNav}
            </nav>
            <main className="flex min-w-0 flex-1 flex-col overflow-hidden">{children}</main>
          </div>
        ) : (
          <main className="flex min-h-0 flex-1 flex-col overflow-hidden">{children}</main>
        )}
        {DELHI_ON && <MobileBottomNav items={railItems} />}
      </div>
    </div>
  )
}

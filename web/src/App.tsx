import { Fragment, lazy, Suspense } from 'react'
import { Analytics } from '@vercel/analytics/react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import ErrorBoundary from './components/ErrorBoundary'
import RequireRole from './components/RequireRole'
import { AuthProvider, roleHome, useAuth } from './lib/auth'
import { CityProvider, useCity } from './lib/city'
import { IngestHealthProvider } from './contexts/IngestHealthContext'
import SiteLayout from './site/SiteLayout'

// Each page is its own chunk, loaded when its route opens: the map libraries (MapLibre is the biggest part of the app) are
// only downloaded by the pages that draw a map, and the public site and the login do not carry the app's pages.
const CitizenView = lazy(() => import('./pages/CitizenView'))
const CommandView = lazy(() => import('./pages/CommandView'))
const FieldView = lazy(() => import('./pages/FieldView'))
const AnalyticsView = lazy(() => import('./pages/AnalyticsView'))
const CitizensView = lazy(() => import('./pages/CitizensView'))
const IncidentsView = lazy(() => import('./pages/IncidentsView'))
const Login = lazy(() => import('./pages/Login'))
const MapPage = lazy(() => import('./pages/MapPage'))
const MissionsView = lazy(() => import('./pages/MissionsView'))
const OpsView = lazy(() => import('./pages/OpsView'))
const SensorsView = lazy(() => import('./pages/SensorsView'))
const TasksView = lazy(() => import('./pages/TasksView'))
const IncidentRemediationPage = lazy(() => import('./pages/IncidentRemediationPage'))
import { PUBLIC_DASHBOARD } from './lib/publicDashboard'
import { DELHI_ON } from './lib/delhi'
const SiteHome = lazy(() => import('./site/SiteHome'))
const PlatformPage = lazy(() => import('./site/PlatformPage'))
const AboutPage = lazy(() => import('./site/AboutPage'))
// site/NodePage.tsx is kept but not routed (see the /node route below)
const ContactPage = lazy(() => import('./site/ContactPage'))
const PrivacyPage = lazy(() => import('./site/PrivacyPage'))
const DataPage = lazy(() => import('./site/DataPage'))
// site/EvidencePage.tsx is kept but not routed (see the /evidence route below)
const AirScenePage = lazy(() => import('./pages/AirScenePage'))
const GeographyPage = lazy(() => import('./pages/GeographyPage'))

/** A full load, not a route change: the map reads its state once (lib/mapState.ts). */
function OpenOdisha() {
  window.location.replace('/disum?state=odisha')
  return null
}

// the dashboard pages that are open to everyone while PUBLIC_DASHBOARD is on (lib/publicDashboard.ts)
const dashboard = (page: React.ReactNode) => (PUBLIC_DASHBOARD ? page : <RequireRole allow={['commander', 'admin']}>{page}</RequireRole>)

// "/command" was the map's address before 14 Dec 2026; links and bookmarks to it go to "/disum" with the query and hash kept
function ToDisum() {
  const { search, hash } = useLocation()
  return <Navigate to={`/disum${search}${hash}`} replace />
}

// "/app" -> the logged-in user's home view, or the public map / sign-in
function Home() {
  const { session, profile, loading } = useAuth()
  if (loading) {
    return <div className="flex h-screen items-center justify-center text-gray-500">Loading…</div>
  }
  // public dashboard: a visitor goes straight to the map; staff still sign in at /login
  if (!session || !profile) return <Navigate to={PUBLIC_DASHBOARD ? '/disum' : '/login'} replace />
  return <Navigate to={roleHome(profile.role)} replace />
}

// Keyed by the active city, so switching city remounts every page: maps
// re-open on the new city's centre and no page keeps the old city's state.
function CityScopedRoutes({ children }: { children: React.ReactNode }) {
  const { cityCode } = useCity()
  return <Fragment key={cityCode}>{children}</Fragment>
}

// Delhi's pages and the sign-in, kept but switched off (lib/delhi.ts): their addresses lead to the map
const DELHI_PATHS = ['/login', '/citizen', '/field', '/incidents', '/incidents/remediation', '/missions', '/ops', '/sensors', '/map', '/analytics', '/tasks', '/citizens']

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <IngestHealthProvider>
        <BrowserRouter>
          <CityProvider>
          <CityScopedRoutes>
          <Suspense fallback={<div className="flex h-screen items-center justify-center text-gray-500">Loading…</div>}>
          <Routes>
            <Route element={<SiteLayout />}>
              <Route path="/" element={<SiteHome />} />
              <Route path="/platform" element={<PlatformPage />} />
              {/* The air-monitor evidence page is kept out of the website for now (18 Dec 2026, owner: it is about air monitors); its address goes to the home page. The page and its code stay. */}
              <Route path="/evidence" element={<Navigate to="/" replace />} />
              {/* The monitor page is kept out of the website for now (17 Dec 2026, owner: node "on back stage"); its address goes to the home page. The page and its code stay. */}
              <Route path="/node" element={<Navigate to="/" replace />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/contact" element={<ContactPage />} />
              <Route path="/privacy" element={<PrivacyPage />} />
              <Route path="/data" element={<DataPage />} />
            </Route>
            {/* "3D slab": the 3D scene is part of the platform, so it is behind the same login as the map. */}
            <Route path="/geography" element={<GeographyPage />} />
            <Route path="/geography/:kind/:slug" element={<GeographyPage />} />
            <Route path="/air-scene" element={dashboard(<AirScenePage />)} />
            {/* Development server only: the same page without the login, for checking it in a browser that cannot sign in. */}
            {import.meta.env.DEV && <Route path="/air-scene-dev" element={<AirScenePage />} />}
            {import.meta.env.DEV && <Route path="/command-dev" element={<CommandView />} />}
            <Route path="/app" element={<Home />} />
            {!DELHI_ON && DELHI_PATHS.map((path) => <Route key={path} path={path} element={<Navigate to="/disum" replace />} />)}
            {DELHI_ON && <Route path="/login" element={<Login />} />}
            {/* The map's address is /disum (14 Dec 2026, owner). The old /command address keeps working: it sends on to /disum with the query and hash kept. */}
            {/* the short-lived preview page: its address leads to the map */}
            <Route path="/states" element={<OpenOdisha />} />
            <Route path="/disum" element={dashboard(<CommandView />)} />
            <Route path="/command" element={<ToDisum />} />
            {DELHI_ON && (
              <>
            <Route
              path="/citizen"
              element={
                <RequireRole allow={['citizen', 'admin']}>
                  <CitizenView />
                </RequireRole>
              }
            />
            <Route
              path="/field"
              element={
                <RequireRole allow={['field_officer', 'admin']}>
                  <FieldView />
                </RequireRole>
              }
            />
            {/* Phase 3: the incident queue is added alongside the existing
                /command dashboard, not in place of it. */}
            <Route
              path="/incidents"
              element={
                <RequireRole allow={['commander', 'admin']}>
                  <IncidentsView />
                </RequireRole>
              }
            />
            <Route
              path="/incidents/remediation"
              element={
                <RequireRole allow={['commander', 'admin']}>
                  <IncidentRemediationPage />
                </RequireRole>
              }
            />
            <Route
              path="/missions"
              element={
                <RequireRole allow={['field_officer', 'admin']}>
                  <MissionsView />
                </RequireRole>
              }
            />
            {/* Phase 10: system health + minimal pilot admin surface. */}
            <Route
              path="/ops"
              element={
                <RequireRole allow={['commander', 'admin']}>
                  <OpsView />
                </RequireRole>
              }
            />
            <Route
              path="/sensors"
              element={
                <RequireRole allow={['commander', 'admin']}>
                  <SensorsView />
                </RequireRole>
              }
            />
            <Route
              path="/map"
              element={
                <RequireRole allow={['commander', 'admin']}>
                  <MapPage />
                </RequireRole>
              }
            />
            <Route
              path="/analytics"
              element={
                <RequireRole allow={['commander', 'admin']}>
                  <AnalyticsView />
                </RequireRole>
              }
            />
            <Route
              path="/tasks"
              element={
                <RequireRole allow={['commander', 'admin']}>
                  <TasksView />
                </RequireRole>
              }
            />
            <Route
              path="/citizens"
              element={
                <RequireRole allow={['commander', 'admin']}>
                  <CitizensView />
                </RequireRole>
              }
            />
              </>
            )}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          </Suspense>
          </CityScopedRoutes>
          </CityProvider>
        </BrowserRouter>
        {/* counts page views for the owner: no cookies, no personal data (see site/PrivacyPage.tsx) */}
        <Analytics />
        </IngestHealthProvider>
      </AuthProvider>
    </ErrorBoundary>
  )
}

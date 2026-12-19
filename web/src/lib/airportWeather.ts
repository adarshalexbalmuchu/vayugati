/**
 * Measured weather where a state has an airport that reports it: the routine airport weather report (METAR), read from the US
 * National Weather Service (aviationweather.gov, no key). Instrument readings at one point, half-hourly or hourly; some
 * airports report only in the day. The site passes the request through /wx/airports (vercel.json, vite.config.ts), because the
 * service does not let a browser read it directly. Reports give temperature and dew point; humidity is worked out from the two.
 */
export interface Airport {
  icao: string
  /** As shown: "<name> airport". */
  name: string
  /** MAP_STATE.slug and the district, as in that state's districts file (a test holds each airport to its district). */
  state: string
  district: string
}

export const AIRPORTS: Airport[] = [
  { icao: 'VERC', name: 'Ranchi', state: 'jharkhand', district: 'Ranchi' },
  { icao: 'VEDO', name: 'Deoghar', state: 'jharkhand', district: 'Deoghar' },
  { icao: 'VEJS', name: 'Jamshedpur', state: 'jharkhand', district: 'Purbi Singhbhum' },
  { icao: 'VEBS', name: 'Bhubaneswar', state: 'odisha', district: 'Khordha' },
  { icao: 'VEJH', name: 'Jharsuguda', state: 'odisha', district: 'Jharsuguda' },
  { icao: 'VERK', name: 'Rourkela', state: 'odisha', district: 'Sundargarh' },
]

/** A report older than this is not "now": the estimate is shown instead. */
export const FRESH_MS = 90 * 60_000

export interface AirportReport {
  icaoId?: string
  /** Seconds since 1970. */
  obsTime?: number
  /** °C */
  temp?: number | null
  /** Dew point, °C */
  dewp?: number | null
}

export interface Measured {
  /** "Bhubaneswar airport" */
  place: string
  tempC: number
  humidity: number
  /** Time of the report, India time, "00:30". */
  time: string
}

/** Relative humidity (%) from temperature and dew point (°C), by the Magnus formula. */
export function humidityFrom(temp: number, dewPoint: number): number {
  const e = (t: number) => Math.exp((17.625 * t) / (243.04 + t))
  return Math.min(100, (100 * e(dewPoint)) / e(temp))
}

/** The latest report of the district's airport, if the district has one and the report is fresh. */
export function measuredFor(reports: AirportReport[], state: string, district: string, now: number): Measured | null {
  const airport = AIRPORTS.find((a) => a.state === state && a.district === district)
  if (!airport) return null
  const latest = reports
    .filter((r) => r.icaoId === airport.icao && r.obsTime != null && r.temp != null && r.dewp != null)
    .sort((a, b) => b.obsTime! - a.obsTime!)[0]
  if (!latest || now - latest.obsTime! * 1000 > FRESH_MS) return null
  return {
    place: `${airport.name} airport`,
    tempC: latest.temp!,
    humidity: humidityFrom(latest.temp!, latest.dewp!),
    time: new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }).format(latest.obsTime! * 1000),
  }
}

const TTL_MS = 10 * 60_000
let cached: { at: number; p: Promise<AirportReport[]> } | null = null

/** The latest reports of all the airports, reused for 10 minutes. */
export function fetchAirportReports(): Promise<AirportReport[]> {
  if (cached && Date.now() - cached.at < TTL_MS) return cached.p
  const p = (async () => {
    const r = await fetch('/wx/airports')
    if (!r.ok) throw new Error(`airport reports: HTTP ${r.status}`)
    const body: unknown = await r.json()
    return Array.isArray(body) ? (body as AirportReport[]) : []
  })()
  cached = { at: Date.now(), p }
  p.catch(() => { if (cached?.p === p) cached = null })
  return p
}

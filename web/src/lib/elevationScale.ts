/**
 * The colour scale of the elevation layer. Pure: no MapLibre.
 *
 * Colours run from low to high: green, yellow, brown, pale. The scale is stretched between the 2nd and 98th percentile
 * heights of the area in view (the whole state, or the open district), rounded to 10 m, so a district's own hills and
 * valleys show even though the state's range is much wider. The numbers come from FABDEM bare-earth heights (see
 * ingest/scripts/jharkhand/elevation_ranges.py); the colours are drawn from the MapTiler elevation tiles.
 */

export const ELEVATION_COLORS = ['#2E7D4F', '#74B36A', '#C5D98A', '#F2E3A0', '#E7B76A', '#C98A4B', '#9A6A47', '#E9E3DA']

export interface ElevationEntry {
  min: number
  p2: number
  p98: number
  max: number
}

export interface ElevationRanges {
  source: string
  state: ElevationEntry
  districts: Record<string, ElevationEntry>
}

/** The range of the colour scale for an area: 2nd to 98th percentile, rounded outwards to 10 m, never below 0 m and at least
 *  50 m wide. */
export function elevationRangeOf(e: ElevationEntry): [number, number] {
  const lo = Math.max(0, Math.floor(e.p2 / 10) * 10)
  let hi = Math.ceil(e.p98 / 10) * 10
  if (hi - lo < 50) hi = lo + 50
  return [lo, hi]
}

/** Colour stops spread evenly between lo and hi. */
export function elevationStops(lo: number, hi: number): [number, string][] {
  const n = ELEVATION_COLORS.length - 1
  return ELEVATION_COLORS.map((c, i) => [lo + ((hi - lo) * i) / n, c])
}

/** Plain drawing of the platform's outline files as SVG: degrees to flat units, paths and their bounds. Pure. */
export interface Shape { geometry: { type: string; coordinates: unknown } }
export type Pt = [number, number]
// degrees to flat drawing units at the state's latitude, north up
export const project = ([lon, lat]: Pt): Pt => [lon * Math.cos((23.5 * Math.PI) / 180) * 100, -lat * 100]

/** The parts of any line or area, each a list of points. */
export function parts(coords: unknown): Pt[][] {
  const c = coords as unknown[]
  if (typeof (c[0] as unknown[])?.[0] === 'number') return [c as Pt[]]
  return c.flatMap(parts)
}
export const path = (f: Shape, close: boolean) => parts(f.geometry.coordinates).map((p) => `M${p.map((q) => project(q).map((v) => v.toFixed(1)).join(' ')).join('L')}${close ? 'Z' : ''}`).join('')

export function bounds(features: Shape[], points: Pt[]): [number, number, number, number] {
  const all = [...features.flatMap((f) => parts(f.geometry.coordinates).flat()), ...points].map(project)
  const xs = all.map((p) => p[0])
  const ys = all.map((p) => p[1])
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
}

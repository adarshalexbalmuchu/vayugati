/**
 * Ring charts. Each slice is a filled shape of its own: drawn as dashed strokes round a circle, a thin slice where the circle begins and
 * ends threw spikes past the ring. Pure.
 */

/** One slice as an SVG path in a 100 x 100 box. `from` and `to` are fractions of a full turn, clockwise from the top. */
export function ringSlice(from: number, to: number, outer = 46, inner = 30): string {
  // a slice that is the whole ring would start and end on the same point and draw nothing
  const end = from + Math.min(to - from, 0.99999)
  const at = (turn: number, r: number) => {
    const a = turn * 2 * Math.PI
    return `${(50 + r * Math.sin(a)).toFixed(3)} ${(50 - r * Math.cos(a)).toFixed(3)}`
  }
  const large = end - from > 0.5 ? 1 : 0
  return `M ${at(from, outer)} A ${outer} ${outer} 0 ${large} 1 ${at(end, outer)} L ${at(end, inner)} A ${inner} ${inner} 0 ${large} 0 ${at(from, inner)} Z`
}

/** The slices of the values in order; a value of nothing gets no slice (null). */
export function ringSlices(values: number[], outer?: number, inner?: number): (string | null)[] {
  const total = values.reduce((a, v) => a + Math.max(0, v), 0)
  let before = 0
  return values.map((v) => {
    if (!(v > 0) || !total) return null
    const from = before / total
    before += v
    return ringSlice(from, before / total, outer, inner)
  })
}

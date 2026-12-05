/** A part of a view, in pixels from its top left. */
export interface ViewBox { x: number; y: number; w: number; h: number }

/** The smallest the picture is shrunk to fit beside or under a card. */
export const SMALLEST = 0.35

/** Of the free parts of a view, the one that shows a drawing of the given size largest, and how much the drawing is shrunk to sit
 *  inside it (never enlarged). With no size (the visitor's own view), the largest part, and no scale of its own. */
export function pickFree(free: ViewBox[], drawing: { w: number; h: number } | null): { box: ViewBox; scale: number } {
  const fit = (b: ViewBox) => (drawing ? Math.min(1, b.w / drawing.w, b.h / drawing.h) : 1)
  let box = free[0]
  for (const b of free.slice(1)) {
    const better = drawing ? fit(b) - fit(box) : 0
    if (better > 1e-6 || (Math.abs(better) <= 1e-6 && b.w * b.h > box.w * box.h)) box = b
  }
  return { box, scale: Math.max(SMALLEST, fit(box)) }
}

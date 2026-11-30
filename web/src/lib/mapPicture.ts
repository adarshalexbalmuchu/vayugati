/**
 * "Map picture": what is on the map, with a title above it and, below it, the key to the layers that are on and the sources. A picture
 * leaves the platform, so it carries everything needed to read it and to credit it.
 */
export interface KeyEntry {
  shape: 'area' | 'line' | 'dash' | 'dot' | 'ring' | 'column' | 'ramp' | string
  /** a colour, or a CSS linear-gradient whose colours are used in order */
  color: string
  label: string
}

export interface PictureParts {
  map: HTMLCanvasElement
  /** screen pixels across the map, so text keeps its size on any screen */
  cssWidth: number
  title: string
  subtitle: string
  key: KeyEntry[]
  sources: string
}

/** Words broken into lines no wider than `width`, by the width function given. A single long word keeps its own line. */
export function wrapText(text: string, width: number, measure: (s: string) => number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word
    if (line && measure(next) > width) {
      lines.push(line)
      line = word
    } else line = next
  }
  if (line) lines.push(line)
  return lines
}

/** Key entries placed in rows: where each starts, from the left and from the top. */
export function placeKey(widths: number[], room: number, gap: number, rowHeight: number): { at: { x: number; y: number }[]; height: number } {
  let x = 0
  let y = 0
  const at = widths.map((w) => {
    if (x > 0 && x + w > room) {
      x = 0
      y += rowHeight
    }
    const here = { x, y }
    x += w + gap
    return here
  })
  return { at, height: widths.length ? y + rowHeight : 0 }
}

/** The part of a picture holding the box (with a margin), never more than the picture: zoomed in past the box, it is the whole picture. */
export function trimTo(box: { x0: number; y0: number; x1: number; y1: number }, width: number, height: number, margin: number): { x: number; y: number; w: number; h: number } {
  const x = Math.max(0, Math.floor(box.x0 - margin))
  const y = Math.max(0, Math.floor(box.y0 - margin))
  const x1 = Math.min(width, Math.ceil(box.x1 + margin))
  const y1 = Math.min(height, Math.ceil(box.y1 + margin))
  // the box is off the picture (the viewer is looking elsewhere): leave the picture alone
  return x1 - x < width * 0.25 || y1 - y < height * 0.1 ? { x: 0, y: 0, w: width, h: height } : { x, y, w: x1 - x, h: y1 - y }
}

export const gradientColours = (css: string): string[] => css.match(/#[0-9a-fA-F]{3,8}|rgba?\([^)]*\)/g) ?? []

const FONT = 'Inter, system-ui, sans-serif'

function mark(g: CanvasRenderingContext2D, e: KeyEntry, x: number, y: number, s: number): void {
  const w = 16 * s
  const mid = y + 6 * s
  const colours = gradientColours(e.color)
  let paint: string | CanvasGradient = colours.length === 1 || !e.color.includes('gradient') ? e.color : '#888888'
  if (e.color.includes('gradient') && colours.length > 1) {
    const grad = g.createLinearGradient(x, 0, x + w, 0)
    colours.forEach((c, i) => grad.addColorStop(i / (colours.length - 1), c))
    paint = grad
  }
  g.save()
  g.fillStyle = paint
  g.strokeStyle = paint
  g.lineWidth = 2 * s
  if (e.shape === 'line' || e.shape === 'dash') {
    if (e.shape === 'dash') g.setLineDash([4 * s, 3 * s])
    g.beginPath()
    g.moveTo(x, mid)
    g.lineTo(x + w, mid)
    g.stroke()
  } else if (e.shape === 'dot' || e.shape === 'ring') {
    g.beginPath()
    g.arc(x + w / 2, mid, 4 * s, 0, Math.PI * 2)
    if (e.shape === 'dot') g.fill()
    else g.stroke()
  } else g.fillRect(x + (e.shape === 'column' ? 5 * s : 1 * s), y + s, e.shape === 'column' ? 6 * s : 14 * s, 10 * s)
  g.restore()
}

export function composePicture(p: PictureParts): HTMLCanvasElement {
  const W = p.map.width
  // pixels of the picture per screen pixel, and so the size of the text
  const s = Math.max(1, W / Math.max(p.cssWidth, 1))
  const pad = 14 * s
  const out = document.createElement('canvas')
  const measure = out.getContext('2d')!
  const width = (font: string) => (t: string) => {
    measure.font = font
    return measure.measureText(t).width
  }
  const titleFont = `700 ${18 * s}px ${FONT}`
  const smallFont = `400 ${11 * s}px ${FONT}`
  const keyFont = `500 ${11 * s}px ${FONT}`
  const title = wrapText(p.title, W - pad * 2, width(titleFont))
  const subtitle = wrapText(p.subtitle, W - pad * 2, width(smallFont))
  const entry = p.key.map((e) => 16 * s + 6 * s + width(keyFont)(e.label))
  const key = placeKey(entry, W - pad * 2, 16 * s, 18 * s)
  const sources = wrapText(`Sources: ${p.sources}`, W - pad * 2, width(smallFont))
  const head = title.length || subtitle.length ? pad + title.length * 23 * s + subtitle.length * 15 * s + pad * 0.6 : 0
  const foot = pad + (key.height ? key.height + pad * 0.6 : 0) + sources.length * 15 * s + pad * 0.6

  out.width = W
  out.height = Math.round(head + p.map.height + foot)
  const g = out.getContext('2d')!
  g.fillStyle = '#FFFFFF'
  g.fillRect(0, 0, out.width, out.height)
  g.textBaseline = 'top'
  let y = pad
  g.fillStyle = '#0F172A'
  g.font = titleFont
  for (const line of title) { g.fillText(line, pad, y); y += 23 * s }
  g.fillStyle = '#475569'
  g.font = smallFont
  for (const line of subtitle) { g.fillText(line, pad, y); y += 15 * s }
  g.drawImage(p.map, 0, head)
  y = head + p.map.height + pad
  g.font = keyFont
  p.key.forEach((e, i) => {
    const at = key.at[i]
    mark(g, e, pad + at.x, y + at.y, s)
    g.fillStyle = '#1E293B'
    g.fillText(e.label, pad + at.x + 22 * s, y + at.y)
  })
  if (key.height) y += key.height + pad * 0.6
  g.fillStyle = '#475569'
  g.font = smallFont
  for (const line of sources) { g.fillText(line, pad, y); y += 15 * s }
  return out
}

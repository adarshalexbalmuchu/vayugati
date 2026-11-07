

/** The app's "liquid glass" (same recipe as components/GlassSurface.tsx), for panels built as plain DOM: a blur (with the SVG
 *  distortion filter when `distort`), a white tint, and an inset highlight, stacked behind the content. The shell must be
 *  positioned (absolute or relative). Big scrolling panels use a plain blur (the filter is costly while content scrolls). */
export function glassify(shell: HTMLElement, { tint = 0.5, distort = false }: { tint?: number; distort?: boolean } = {}) {
  if (distort && !document.getElementById('glass-distortion')) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('style', 'display:none')
    svg.setAttribute('aria-hidden', 'true')
    svg.innerHTML = '<filter id="glass-distortion" x="0%" y="0%" width="100%" height="100%" filterUnits="objectBoundingBox"><feTurbulence type="fractalNoise" baseFrequency="0.001 0.005" numOctaves="1" seed="17" result="turbulence"/><feComponentTransfer in="turbulence" result="mapped"><feFuncR type="gamma" amplitude="1" exponent="10" offset="0.5"/><feFuncG type="gamma" amplitude="0" exponent="1" offset="0"/><feFuncB type="gamma" amplitude="0" exponent="1" offset="0.5"/></feComponentTransfer><feGaussianBlur in="turbulence" stdDeviation="3" result="softMap"/><feDisplacementMap in="SourceGraphic" in2="softMap" scale="200" xChannelSelector="R" yChannelSelector="G"/></filter>'
    document.body.appendChild(svg)
  }
  shell.classList.add('isolate')
  shell.style.boxShadow = '0 6px 6px rgba(0,0,0,0.2), 0 0 20px rgba(0,0,0,0.1)'
  const layer = (z: number, style: Partial<CSSStyleDeclaration>) => {
    const d = document.createElement('div')
    d.className = 'pointer-events-none absolute inset-0 rounded-lg'
    d.style.zIndex = String(z)
    Object.assign(d.style, style)
    return d
  }
  const filter = distort ? 'blur(3px) url(#glass-distortion)' : 'blur(16px) saturate(1.5)'
  shell.prepend(
    layer(-3, { backdropFilter: filter, webkitBackdropFilter: filter } as Partial<CSSStyleDeclaration>),
    layer(-2, { background: `rgba(255,255,255,${tint})` }),
    layer(-1, { boxShadow: 'inset 2px 2px 1px 0 rgba(255,255,255,0.5), inset -1px -1px 1px 1px rgba(255,255,255,0.5)' }),
  )
}

/** A small chevron (points down; add `group-open:rotate-180` or rotate it yourself for the open state). */
export function chevronIcon(cls: string): SVGSVGElement {
  const NS = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(NS, 'svg')
  svg.setAttribute('viewBox', '0 0 12 12')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('class', cls)
  const path = document.createElementNS(NS, 'path')
  path.setAttribute('d', 'M2.5 4.5 6 8l3.5-3.5')
  path.setAttribute('fill', 'none')
  path.setAttribute('stroke', 'currentColor')
  path.setAttribute('stroke-width', '1.6')
  path.setAttribute('stroke-linecap', 'round')
  path.setAttribute('stroke-linejoin', 'round')
  svg.appendChild(path)
  return svg
}
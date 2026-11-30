/** A copy of what a map is showing. The drawing buffer is only readable while the frame is being drawn, so the copy is taken then. */
import type * as maplibregl from '../../../lib/maplibre'

export function captureMap(map: maplibregl.Map, wait = 15000): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => { map.off('render', take); reject(new Error('The map did not redraw')) }, wait)
    const take = () => {
      window.clearTimeout(timer)
      map.off('render', take)
      const from = map.getCanvas()
      const copy = document.createElement('canvas')
      copy.width = from.width
      copy.height = from.height
      const g = copy.getContext('2d')
      if (!g) return reject(new Error('No drawing surface'))
      g.drawImage(from, 0, 0)
      resolve(copy)
    }
    map.on('render', take)
    map.triggerRepaint()
  })
}

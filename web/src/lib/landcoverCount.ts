/**
 * Land cover around a point, counted from the map's land cover picture (ESA WorldCover 2021, drawn at about 150 m): the pixels whose centre
 * lies inside a circle, matched to their class by colour, as shares of the pixels counted. An estimate from satellite pictures, as the
 * district figures are. Pure: takes the picture's pixels, not a canvas.
 */
export interface LandcoverClass { value: number; label: string; color: string }
export interface Pixels { data: ArrayLike<number>; width: number; height: number }
export interface Box { west: number; east: number; north: number; south: number }

const rgb = (hex: string): [number, number, number] => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]

/** Shares (percent, one decimal) of each class inside the circle, largest first; null when no pixel of the picture lies inside it. */
export function landcoverAround(img: Pixels, box: Box, classes: LandcoverClass[], center: { lng: number; lat: number }, radiusKm: number): { label: string; color: string; pct: number }[] | null {
  const kLng = Math.cos((center.lat * Math.PI) / 180) * 111.32
  const kLat = 110.574
  const dLng = radiusKm / kLng
  const dLat = radiusKm / kLat
  const px = (box.east - box.west) / img.width
  const py = (box.north - box.south) / img.height
  const x0 = Math.max(0, Math.floor((center.lng - dLng - box.west) / px))
  const x1 = Math.min(img.width - 1, Math.ceil((center.lng + dLng - box.west) / px))
  const y0 = Math.max(0, Math.floor((box.north - (center.lat + dLat)) / py))
  const y1 = Math.min(img.height - 1, Math.ceil((box.north - (center.lat - dLat)) / py))
  const colours = classes.map((c) => rgb(c.color))
  const counts = new Array<number>(classes.length).fill(0)
  let total = 0
  for (let y = y0; y <= y1; y++) {
    const lat = box.north - (y + 0.5) * py
    for (let x = x0; x <= x1; x++) {
      const lng = box.west + (x + 0.5) * px
      if (Math.hypot((lng - center.lng) * kLng, (lat - center.lat) * kLat) > radiusKm) continue
      const i = (y * img.width + x) * 4
      if (img.data[i + 3] < 128) continue // outside the state: no data
      let best = -1
      let bestD = 40 // colour distance a match may have (the classes are far apart)
      for (let k = 0; k < colours.length; k++) {
        const d = Math.abs(img.data[i] - colours[k][0]) + Math.abs(img.data[i + 1] - colours[k][1]) + Math.abs(img.data[i + 2] - colours[k][2])
        if (d < bestD) { bestD = d; best = k }
      }
      if (best < 0) continue
      counts[best]++
      total++
    }
  }
  if (total === 0) return null
  return classes
    .map((c, k) => ({ label: c.label, color: c.color, pct: Math.round((counts[k] / total) * 1000) / 10 }))
    .filter((c) => c.pct >= 0.1)
    .sort((a, b) => b.pct - a.pct)
}

/** Shares (percent, one decimal) of each class over the pixels whose centre `inside` accepts, largest first; null when no pixel is counted.
 *  Every `step`th pixel in each direction is looked at (the picture is about 150 m a pixel, so a step of 2 is about 300 m). */
export function landcoverWithin(img: Pixels, box: Box, classes: LandcoverClass[], inside: (lng: number, lat: number) => boolean, step = 2): { label: string; color: string; pct: number }[] | null {
  const px = (box.east - box.west) / img.width
  const py = (box.north - box.south) / img.height
  const colours = classes.map((c) => rgb(c.color))
  const counts = new Array<number>(classes.length).fill(0)
  let total = 0
  for (let y = 0; y < img.height; y += step) {
    const lat = box.north - (y + 0.5) * py
    for (let x = 0; x < img.width; x += step) {
      const i = (y * img.width + x) * 4
      if (img.data[i + 3] < 128) continue
      if (!inside(box.west + (x + 0.5) * px, lat)) continue
      let best = -1
      let bestD = 40
      for (let k = 0; k < colours.length; k++) {
        const d = Math.abs(img.data[i] - colours[k][0]) + Math.abs(img.data[i + 1] - colours[k][1]) + Math.abs(img.data[i + 2] - colours[k][2])
        if (d < bestD) { bestD = d; best = k }
      }
      if (best < 0) continue
      counts[best]++
      total++
    }
  }
  if (total === 0) return null
  return classes.map((c, k) => ({ label: c.label, color: c.color, pct: Math.round((counts[k] / total) * 1000) / 10 })).filter((c) => c.pct >= 0.1).sort((a, b) => b.pct - a.pct)
}

import { useSyncExternalStore } from 'react'

/** Where the pointer is on the map (or, with no pointer, the middle of the map): the header shows it as latitude and longitude. */
export interface MapCoords { lat: number; lng: number; at: 'pointer' | 'centre' }
let current: MapCoords | null = null
const listeners = new Set<() => void>()

export function setMapCoords(c: MapCoords | null): void {
  if (c && current && c.at === current.at && Math.abs(c.lat - current.lat) < 5e-5 && Math.abs(c.lng - current.lng) < 5e-5) return
  current = c
  listeners.forEach((f) => f())
}

export function useMapCoords(): MapCoords | null {
  return useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f) }, () => current)
}

/** 23.3441° N, 85.3096° E (the hemisphere letters, so no sign to misread). */
export function formatCoords(lat: number, lng: number): string {
  return `${Math.abs(lat).toFixed(4)}° ${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lng).toFixed(4)}° ${lng >= 0 ? 'E' : 'W'}`
}

/** Jharkhand's outer box (a little generous): typed points outside it are not taken to the map. */
export const JH_BOX = { south: 21.9, north: 25.4, west: 83.3, east: 87.95 }

/** Read a typed latitude and longitude: "23.34, 85.31", "23.34 85.31", "23.34° N, 85.31° E", "23.34N 85.31E".
 *  Latitude comes first. Returns an error sentence in plain words when it cannot be read or is not in Jharkhand. */
export function parseCoords(text: string): { lat: number; lng: number } | { error: string } {
  const t = text.trim().replace(/°/g, ' ')
  const m = t.match(/^(-?\d+(?:\.\d+)?)\s*([NSns])?\s*[,;\s]\s*(-?\d+(?:\.\d+)?)\s*([EWew])?$/)
  if (!m) return { error: 'Type latitude, then longitude, like 23.34, 85.31' }
  let lat = parseFloat(m[1]); let lng = parseFloat(m[3])
  if (m[2]?.toUpperCase() === 'S') lat = -Math.abs(lat)
  if (m[4]?.toUpperCase() === 'W') lng = -Math.abs(lng)
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return { error: 'Latitude is from -90 to 90 and longitude from -180 to 180' }
  if (lat < JH_BOX.south || lat > JH_BOX.north || lng < JH_BOX.west || lng > JH_BOX.east) return { error: 'That point is outside Jharkhand' }
  return { lat, lng }
}

/** The header asks the map to go to a point; the map flies there and marks it. */
export function goToCoords(lat: number, lng: number): void {
  window.dispatchEvent(new CustomEvent('vg:goto', { detail: { lat, lng } }))
}

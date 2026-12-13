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

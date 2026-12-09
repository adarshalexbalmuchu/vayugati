import { describe, expect, it } from 'vitest'
import raster from '../../public/city-packs/jharkhand/rasters.json'
import { ASPECT_NAMES, classesAt, groundWords, heightFromTerrarium, pixelOf, SLOPE_NAMES, SLOPE_RANGES, type TerrainGrid } from './terrainAt'
import { CONTEXT_LEGEND } from './contextLayers'

const frame = { west: 83.33127, east: 87.97858, north: 25.34882, south: 21.97076, w: 3098, h: 2252 }

describe('where a point falls in the terrain pictures', () => {
  it('puts the corners of the frame at the corners of the picture and outside points nowhere', () => {
    expect(pixelOf(frame, 83.3313, 25.3488)).toEqual({ x: 0, y: 0 })
    expect(pixelOf(frame, 87.978, 21.9708)).toEqual({ x: 3097, y: 2251 })
    expect(pixelOf(frame, 80, 23)).toBeNull()
    expect(pixelOf(frame, 85, 26)).toBeNull()
  })

  it('spaces the rows in Web Mercator, as the map stretches the picture', () => {
    // halfway down in Mercator is not halfway in latitude
    const midLat = (2 * Math.atan(Math.exp((Math.log(Math.tan(Math.PI / 4 + (frame.north * Math.PI) / 360)) + Math.log(Math.tan(Math.PI / 4 + (frame.south * Math.PI) / 360))) / 2)) - Math.PI / 2) * (180 / Math.PI)
    const p = pixelOf(frame, 85.5, midLat)!
    expect(Math.abs(p.y - frame.h / 2)).toBeLessThanOrEqual(1)
    const flat = pixelOf(frame, 85.5, (frame.north + frame.south) / 2)!
    expect(flat.y).not.toBe(p.y)
  })

  it('reads the class of the pixel, and nothing where there is none', () => {
    const g: TerrainGrid = { ...frame, slope: new Uint8Array(frame.w * frame.h).fill(255), aspect: new Uint8Array(frame.w * frame.h).fill(255) }
    const p = pixelOf(frame, 85.3, 23.4)!
    g.slope[p.y * frame.w + p.x] = 3
    g.aspect[p.y * frame.w + p.x] = 5
    expect(classesAt(g, 85.3, 23.4)).toEqual({ slope: 3, aspect: 5 })
    expect(classesAt(g, 85.9, 24.4)).toEqual({ slope: null, aspect: null })
  })
})

describe('the words for a reading', () => {
  it('names the FAO class, its range and the facing', () => {
    expect(groundWords({ slope: 1, aspect: 5, heightM: 563 })).toEqual({ steep: 'Gently sloping', facing: '2 to 5 %, faces south-west', height: 'about 563 m' })
  })
  it('gives no direction on level ground and says so', () => {
    expect(groundWords({ slope: 0, aspect: null, heightM: 1203 })).toEqual({ steep: 'Flat to very gently sloping', facing: 'Slope under 2 %, no clear direction', height: 'about 1,203 m' })
  })
  it('says "not listed" rather than guess', () => {
    expect(groundWords({ slope: null, aspect: null, heightM: null })).toEqual({ steep: 'Not listed', facing: '', height: 'Not listed' })
  })
  it('has seven steepness classes and eight directions, as the pictures do', () => {
    expect(SLOPE_NAMES.length).toBe(7)
    expect(SLOPE_RANGES.length).toBe(7)
    expect(ASPECT_NAMES.length).toBe(8)
  })
})

describe('the legend and the pictures agree', () => {
  it('draws the legend in the colours the pictures were made with', () => {
    const slope = (raster as unknown as { terrain_slope: { legend: { color: string }[] } }).terrain_slope.legend.map((l) => l.color.toUpperCase())
    const aspect = (raster as unknown as { terrain_aspect: { legend: { color: string }[] } }).terrain_aspect.legend.map((l) => l.color.toUpperCase())
    expect(CONTEXT_LEGEND.terrainslope.map((l) => l.color.toUpperCase())).toEqual(slope)
    expect(CONTEXT_LEGEND.terrainaspect.map((l) => l.color.toUpperCase())).toEqual(aspect)
  })
})

describe('height from a terrain tile', () => {
  it('decodes the Terrarium encoding', () => {
    expect(heightFromTerrarium(128, 0, 0)).toBe(0)
    expect(heightFromTerrarium(130, 40, 128)).toBeCloseTo(2 * 256 + 40 + 0.5, 6)
    expect(heightFromTerrarium(127, 255, 0)).toBe(-1)
  })
})

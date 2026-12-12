import { describe, expect, it } from 'vitest'
import type { Feature, Polygon } from 'geojson'
import { townCorridorHit, townBoundaryIndex, townKey } from './townCorridor'
import { analyseDownstream } from './waterUse'
import type { NearData } from './nearSite'
type XY=[number,number]
const town=(x:number,y:number,name='Example',district='Palamu'):Feature=>({type:'Feature',geometry:{type:'Point',coordinates:[x,y]},properties:{name,district,kind:'town',pop:100}})
const rect=(x1:number,y1:number,x2:number,y2:number):XY[]=>[[x1,y1],[x2,y1],[x2,y2],[x1,y2],[x1,y1]]
const poly=(...rings:XY[][]):Polygon=>({type:'Polygon',coordinates:rings})
describe('town corridor geometry',()=>{
  const path:XY[]=[[86,23],[86,23.2]]
  it('includes a town whose centre is outside 1 km but whose polygon is crossed',()=>{
    const f=town(86.012,23.1)
    expect(townCorridorHit(path,f,[],1)).toBeNull()
    expect(townCorridorHit(path,f,[poly(rect(85.999,23.08,86.02,23.12))],1)?.relation).toBe('intersects')
  })
  it('finds the nearest point on a long polygon edge, not just its vertices',()=>{
    const h=townCorridorHit(path,town(86.02,23.1),[poly(rect(86.005,22.9,86.03,23.3))],1)
    expect(h?.relation).toBe('boundary-near')
    expect(h?.km).toBeCloseTo(0.512,2)
  })
  it('does not classify a path inside a hole as intersecting',()=>{
    const p:XY[]=[[86,23.09],[86,23.11]]
    expect(townCorridorHit(p,town(86,23.1),[poly(rect(85.95,23.04,86.05,23.16),rect(85.98,23.07,86.02,23.13))],1)).toBeNull()
  })
  it('handles a different orientation and boundary contact in Ranchi-like coordinates',()=>{
    const p:XY[]=[[85.25,23.35],[85.45,23.35]]
    expect(townCorridorHit(p,town(85.35,23.37),[poly(rect(85.33,23.35,85.37,23.39))],1)?.relation).toBe('intersects')
  })
  it('falls back for a self-crossing or unclosed boundary',()=>{
    const f=town(86,23.1)
    expect(townCorridorHit(path,f,[poly([[85.99,23.08],[86.01,23.12],[85.99,23.12],[86.01,23.08],[85.99,23.08]])],1)?.relation).toBe('centre-fallback')
    expect(townCorridorHit(path,f,[poly(rect(85.99,23.08,86.01,23.12).slice(0,-1))],1)?.relation).toBe('centre-fallback')
  })
  it('matches the copied Census identity, not the name alone, and deduplicates town rows',()=>{
    const f=town(86.012,23.1), other=town(86.05,23.1,'Example','Ranchi')
    const outline:Feature={...f,geometry:poly(rect(85.999,23.08,86.02,23.12))}
    const fc=(features:Feature[])=>({type:'FeatureCollection' as const,features})
    const empty=fc([])
    const data:NearData={places:fc([f,f,other]),townAreas:fc([outline,outline]),rivers:[],lakes:empty,dams:empty,protectedAreas:empty,blocks:empty,sites:[]}
    expect(townBoundaryIndex(data.townAreas).has(townKey(other))).toBe(false)
    expect(analyseDownstream(path,data).towns.map(t=>t.townRelation)).toEqual(['intersects'])
  })
  it('uses a centre fallback for a point-only town and respects the unrounded 1 km cutoff',()=>{
    const lon=1/(111.32*Math.cos(23.1*Math.PI/180))
    expect(townCorridorHit(path,town(86+lon*0.99,23.1),[],1)?.relation).toBe('centre-fallback')
    expect(townCorridorHit(path,town(86+lon*1.01,23.1),[],1)).toBeNull()
  })
})

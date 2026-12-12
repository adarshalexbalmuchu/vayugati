import type { Feature, FeatureCollection, Geometry, Position } from 'geojson'
type XY = [number, number]
export type TownRelation = 'intersects' | 'boundary-near' | 'centre-fallback'
export interface TownHit { km: number; at: number; relation: TownRelation }
const LAT = 110.574
const LON = (lat: number) => 111.32 * Math.cos(lat * Math.PI / 180)
const EPS = 1e-9
const sub = (a: XY, b: XY): XY => [a[0]-b[0], a[1]-b[1]]
const cross = (a: XY, b: XY) => a[0]*b[1]-a[1]*b[0]
const dot = (a: XY, b: XY) => a[0]*b[0]+a[1]*b[1]
const clamp = (t: number) => Math.max(0, Math.min(1, t))
function project(p: XY, a: XY, b: XY) {
  const v = sub(b,a), d = dot(v,v)
  const t = d ? clamp(dot(sub(p,a),v)/d) : 0
  return { t, km: Math.hypot(p[0]-a[0]-t*v[0],p[1]-a[1]-t*v[1]) }
}
// First contact along a-b, including endpoint touches and collinear overlap.
function intersection(a: XY,b: XY,c: XY,d: XY): number | null {
  const r=sub(b,a), s=sub(d,c), q=sub(c,a), den=cross(r,s)
  if (Math.abs(den)>EPS) {
    const t=cross(q,s)/den, u=cross(q,r)/den
    return t>=-EPS && t<=1+EPS && u>=-EPS && u<=1+EPS ? clamp(t) : null
  }
  const rr=dot(r,r)
  if (!rr) return project(a,c,d).km<=EPS ? 0 : null
  if (Math.abs(cross(q,r))>EPS) return null
  const t0=dot(q,r)/rr, t1=dot(sub(d,a),r)/rr
  const lo=Math.max(0,Math.min(t0,t1)), hi=Math.min(1,Math.max(t0,t1))
  return lo<=hi+EPS ? clamp(lo) : null
}
function inside(p: XY, ring: XY[]) {
  let yes=false
  for(let i=1;i<ring.length;i++){
    const a=ring[i-1], b=ring[i]
    if ((a[1]>p[1])!==(b[1]>p[1]) && p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0]) yes=!yes
  }
  return yes
}
const validPosition=(p: Position) => Array.isArray(p) && p.length>=2 && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Math.abs(p[0])<=180 && Math.abs(p[1])<=90
function validRing(r: XY[]) {
  if(r.length<4 || Math.hypot(...sub(r[0],r[r.length-1]))>EPS) return false
  let area=0
  for(let i=1;i<r.length;i++) area+=cross(r[i-1],r[i])
  if(Math.abs(area)<=EPS) return false
  // Non-adjacent edges must not cross or touch. Adjacent edges may share their endpoint.
  for(let i=0;i<r.length-1;i++) for(let j=i+2;j<r.length-1;j++){
    if(i===0 && j===r.length-2) continue
    if(intersection(r[i],r[i+1],r[j],r[j+1])!==null) return false
  }
  return true
}
export function townKey(f: Feature): string {
  // town_areas.py copies these Census properties verbatim into townareas.geojson.
  return JSON.stringify(['district','name','kind','status','pop','hh'].map(k=>f.properties?.[k]??null))
}
export function townBoundaryIndex(fc?: FeatureCollection): Map<string, Geometry[]> {
  const m=new Map<string,Geometry[]>()
  for(const f of fc?.features??[]){
    if(!f.properties?.name || !f.properties?.district || !f.geometry) continue
    if(f.geometry.type!=='Polygon' && f.geometry.type!=='MultiPolygon') continue
    const key=townKey(f), list=m.get(key)??[]
    list.push(f.geometry); m.set(key,list)
  }
  return m
}
/** Full (unthinned) path. Locally projected km; intersecting polygons use first contact, otherwise nearest approach. */
export function townCorridorHit(path: XY[], town: Feature, boundaries: Geometry[], radius: number): TownHit | null {
  if(!path.length || town.geometry?.type!=='Point' || !validPosition(town.geometry.coordinates)) return null
  const centre=town.geometry.coordinates
  const flat=(p: Position): XY=>[(p[0]-centre[0])*LON(centre[1]),(p[1]-centre[1])*LAT]
  const points=path.map(flat)
  const offsets=[0]
  for(let i=1;i<path.length;i++) offsets.push(offsets[i-1]+Math.hypot((path[i][0]-path[i-1][0])*LON((path[i][1]+path[i-1][1])/2),(path[i][1]-path[i-1][1])*LAT))
  const polys: XY[][][]=[]
  for(const g of boundaries){
    const raw=g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[]
    for(const poly of raw){
      if(!poly.length || !poly.every(r=>r.every(validPosition))) continue
      const rings=poly.map(r=>r.map(flat))
      if(!rings.every(validRing)) continue
      // Reject holes outside the shell or crossing/touching other rings.
      if(rings.slice(1).some(r=>!inside(r[0],rings[0]))) continue
      let invalid=false
      for(let i=0;i<rings.length;i++) for(let j=i+1;j<rings.length;j++){
        if(i>0 && (inside(rings[i][0],rings[j])||inside(rings[j][0],rings[i]))) invalid=true
        for(let k=1;k<rings[i].length;k++) for(let l=1;l<rings[j].length;l++)
          if(intersection(rings[i][k-1],rings[i][k],rings[j][l-1],rings[j][l])!==null) invalid=true
      }
      if(!invalid) polys.push(rings)
    }
  }
  let best: TownHit | null=null
  const record=(km:number,at:number,relation:TownRelation)=>{
    if(km>radius+EPS) return
    if(!best || km<best.km-EPS || (Math.abs(km-best.km)<=EPS && at<best.at)) best={km,at,relation}
  }
  // One-point traces are treated as a zero-length segment.
  for(let i=0;i<Math.max(1,points.length-1);i++){
    const a=points[i], b=points[Math.min(i+1,points.length-1)]
    const at=(t:number)=>offsets[i]+t*((offsets[i+1]??offsets[i])-offsets[i])
    if(!polys.length){
      const h=project([0,0],a,b); record(h.km,at(h.t),'centre-fallback'); continue
    }
    for(const rings of polys){
      const shell=rings[0]
      // Cheap local segment/polygon box rejection.
      const xs=shell.map(p=>p[0]), ys=shell.map(p=>p[1])
      if(Math.max(a[0],b[0])+radius<Math.min(...xs)||Math.min(a[0],b[0])-radius>Math.max(...xs)||
        Math.max(a[1],b[1])+radius<Math.min(...ys)||Math.min(a[1],b[1])-radius>Math.max(...ys)) continue
      if(inside(a,shell)&&!rings.slice(1).some(r=>inside(a,r))) record(0,at(0),'intersects')
      for(const ring of rings) for(let j=1;j<ring.length;j++){
        const c=ring[j-1],d=ring[j]
        const t=intersection(a,b,c,d)
        if(t!==null){record(0,at(t),'intersects');continue}
        const h1=project(c,a,b),h2=project(d,a,b)
        record(h1.km,at(h1.t),'boundary-near');record(h2.km,at(h2.t),'boundary-near')
        record(project(a,c,d).km,at(0),'boundary-near');record(project(b,c,d).km,at(1),'boundary-near')
      }
    }
  }
  return best
}

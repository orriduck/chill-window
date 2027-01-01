import type {Acc,KitPlacer} from './StationKitGeometry'
import type {RoadSurfaceSurvey} from './roadSurfaceSurvey'
import type {KitTrackGraph} from './kitTrackGraph'
import type {NetTrack} from '../trackNetwork'
import {GAUGE_HALF_M,RAIL_HEAD_HALF_M,type TrackNode} from '../trackSection'

export interface RoadRailCrossing {
  node:number;point:readonly [number,number];sourcePoint?:readonly [number,number];edges:readonly number[]
  x:number;z:number;y:number
  nodes:readonly TrackNode[]
}

/** Read only the declared source owner after Track Tool has resolved heights. */
export function roadRailCrossings(controls:NonNullable<RoadSurfaceSurvey['levelCrossings']>,graph:KitTrackGraph,tracks:readonly NetTrack[],fixed:number,placer:KitPlacer,mainRows:readonly number[]=[],roads?:{edges:readonly (readonly (readonly [number,number])[])[];ends?:RoadSurfaceSurvey['endPoints'];halves:readonly number[]}):RoadRailCrossing[] {
  const runs=graph.runs.filter(r=>r.pts.length>1)
  return controls.map(c=>{
    const rawX=placer.fx*c.point[0]+placer.lx*c.point[1],rawZ=placer.fz*c.point[0]+placer.lz*c.point[1]
    let x=rawX,z=rawZ,best=Infinity,nodes:readonly TrackNode[]=[]
    const candidates=mainRows.includes(c.railRow)?tracks.slice(0,fixed):runs.flatMap((r,i)=>r.way===c.railRow?[tracks[fixed+i]]:[])
    for(const track of candidates) {
      const at=track.nodes
      for(let j=1;j<at.length;j++) {
        const p=at[j-1],q=at[j],dx=q.x-p.x,dz=q.z-p.z
        if(!roads) {
          const t=Math.max(0,Math.min(1,((rawX-p.x)*dx+(rawZ-p.z)*dz)/(dx*dx+dz*dz||1))),d=Math.hypot(rawX-p.x-dx*t,rawZ-p.z-dz*t)
          if(d<best) {best=d;nodes=at}
          continue
        }
        for(const edge of c.edges) {
          const path=[...(roads.ends?.[edge]?.[0]?[roads.ends[edge][0]]:[]),...roads.edges[edge],...(roads.ends?.[edge]?.[1]?[roads.ends[edge][1]]:[])]
          for(let k=1;k<path.length;k++) {
            const a=path[k-1],b=path[k],ax=placer.fx*a[0]+placer.lx*a[1],az=placer.fz*a[0]+placer.lz*a[1],bx=placer.fx*b[0]+placer.lx*b[1],bz=placer.fz*b[0]+placer.lz*b[1],ux=bx-ax,uz=bz-az,det=ux*dz-uz*dx
            if(Math.abs(det)<1e-9) continue
            const t=((p.x-ax)*dz-(p.z-az)*dx)/det,u=((p.x-ax)*uz-(p.z-az)*ux)/det
            if(t<0||t>1||u<0||u>1) continue
            const xx=ax+ux*t,zz=az+uz*t,d=Math.hypot(xx-rawX,zz-rawZ)
            if(d<best) {best=d;nodes=at;x=xx;z=zz}
          }
        }
      }
    }
    const reach=roads?Math.max(...c.edges.map(e=>roads.halves[e])):.25
    if(best>reach) throw new Error(`Source level crossing ${c.node} has no crossing of its declared road and emitted railway inside its source road width: ${best} m`)
    const point:readonly [number,number]=[placer.fx*x+placer.fz*z,placer.lx*x+placer.lz*z]
    const result={...c,sourcePoint:c.point,point,x,z,y:0,nodes}
    result.y=crossingRailSurface(result,x,z).y
    return result
  })
}

/** Asphalt finishes 5 mm below the real rail head, including its local cant. */
export function crossingRailSurface(c:Pick<RoadRailCrossing,'nodes'>,x:number,z:number):{y:number;distance:number} {
  let best=Infinity,y=NaN
  for(let i=1;i<c.nodes.length;i++) {
    const p=c.nodes[i-1],q=c.nodes[i],dx=q.x-p.x,dz=q.z-p.z,t=Math.max(0,Math.min(1,((x-p.x)*dx+(z-p.z)*dz)/(dx*dx+dz*dz||1)))
    const a=p.x+dx*t,b=p.z+dz*t,d=Math.hypot(x-a,z-b)
    if(d>=best) continue
    const px=p.px+(q.px-p.px)*t,pz=p.pz+(q.pz-p.pz)*t,n=Math.hypot(px,pz)||1,across=((x-a)*px+(z-b)*pz)/n
    best=d;y=p.y+(q.y-p.y)*t+across*((p.cant??0)+((q.cant??0)-(p.cant??0))*t)-.005
  }
  return {y,distance:best}
}

type Vertex=number[]
function clip(poly:Vertex[],distance:(p:Vertex)=>number):Vertex[] {
  const out:Vertex[]=[]
  for(let i=0;i<poly.length;i++) {
    const p=poly[i],q=poly[(i+1)%poly.length],a=distance(p),b=distance(q)
    if(a>=-1e-10) out.push(p)
    if((a>=0)!==(b>=0)) {const t=a/(a-b);out.push(p.map((v,k)=>v+(q[k]-v)*t))}
  }
  return out
}
function area(poly:Vertex[]):number {return Math.abs(poly.reduce((s,p,i)=>{const q=poly[(i+1)%poly.length];return s+p[0]*q[2]-q[0]*p[2]},0))/2}

/** Cut rail-head and flange channels only in this source road's emitted top
 * triangles. Walls, beds, rails and unrelated roads retain their ownership. */
export function formCrossingPavement(acc:Acc,from:number,crossings:readonly RoadRailCrossing[],asphaltCode:number):void {
  if(!crossings.length) return
  const before=acc.idx.slice(from),indices:number[]=[]
  for(let i=0;i<before.length;i+=3) {
    const ids=before.slice(i,i+3),code=acc.tint[ids[0]*4+3]*255
    if(acc.nrm[ids[0]*3+1]<.8||code<asphaltCode-.01||code>asphaltCode+10.01) {indices.push(...ids);continue}
    let polygons=[ids.map(id=>[...acc.pos.slice(id*3,id*3+3),...acc.nrm.slice(id*3,id*3+3),...acc.tint.slice(id*4,id*4+4),...acc.span.slice(id*2,id*2+2)])]
    for(const c of crossings) {
      const rail=c.nodes.reduce((p,q)=>Math.hypot(p.x-c.x,p.z-c.z)<Math.hypot(q.x-c.x,q.z-c.z)?p:q)
      // Preserve a complete flat crossing panel before the approach resumes.
      // Its boundaries also prevent long simplified triangles interpolating
      // through the rail heads after only their remote vertices were moved.
      for(const offset of [-3,-1,1,3]) polygons=polygons.flatMap(poly=>{
        const distance=(p:Vertex)=>(p[0]-c.x)*rail.px+(p[2]-c.z)*rail.pz-offset
        return [clip(poly,distance),clip(poly,p=>-distance(p))].filter(p=>area(p)>1e-10)
      })
      // The grade solve has already carried the true rail elevation into
      // both approaches. This small surface adjustment follows local cant.
      polygons=polygons.map(poly=>poly.map(p=>{
        const sample=crossingRailSurface(c,p[0],p[2]),near=Math.hypot(p[0]-c.x,p[2]-c.z)<20
        if(!near||sample.distance>3) return p
        const t=Math.min(1,Math.max(0,(sample.distance-1)/2)),w=1-t*t*(3-2*t)
        if(w>.99&&Math.abs(p[1]-sample.y)>.025) throw new Error(`Level-crossing pavement ${c.node} misses the real rail surface by ${p[1]-sample.y} m`)
        const q=[...p];q[1]+=(sample.y-q[1])*w;return q
      }))
      for(let j=1;j<c.nodes.length;j++) {
        const p=c.nodes[j-1],q=c.nodes[j]
        if(Math.min(Math.hypot(p.x-c.x,p.z-c.z),Math.hypot(q.x-c.x,q.z-c.z))>20) continue
        for(const sign of [-1,1]) {
          const lo=sign>0?GAUGE_HALF_M-RAIL_HEAD_HALF_M-.05:-GAUGE_HALF_M-RAIL_HEAD_HALF_M-.005
          const hi=sign>0?GAUGE_HALF_M+RAIL_HEAD_HALF_M+.005:-GAUGE_HALF_M+RAIL_HEAD_HALF_M+.05
          const ring=[[p.x+p.px*lo,p.z+p.pz*lo],[q.x+q.px*lo,q.z+q.pz*lo],[q.x+q.px*hi,q.z+q.pz*hi],[p.x+p.px*hi,p.z+p.pz*hi]]
          const orientation=Math.sign(ring.reduce((s,a,k)=>{const b=ring[(k+1)%4];return s+a[0]*b[1]-a[1]*b[0]},0))
          polygons=polygons.flatMap(poly=>{
            let inside=poly;const outside:Vertex[][]=[]
            for(let k=0;k<4&&inside.length;k++) {
              const a=ring[k],b=ring[(k+1)%4],distance=(p:Vertex)=>orientation*((b[0]-a[0])*(p[2]-a[1])-(b[1]-a[1])*(p[0]-a[0]))
              const part=clip(inside,p=>-distance(p));if(area(part)>1e-10) outside.push(part)
              inside=clip(inside,distance)
            }
            return outside
          })
        }
      }
    }
    for(const poly of polygons) {
      if(area(poly)<1e-10) continue
      const base=acc.pos.length/3
      for(const p of poly) {acc.pos.push(...p.slice(0,3));acc.nrm.push(...p.slice(3,6));acc.tint.push(...p.slice(6,10));acc.span.push(...p.slice(10,12))}
      for(let k=1;k+1<poly.length;k++) indices.push(base,base+k,base+k+1)
    }
  }
  acc.idx.length=from
  for(const i of indices) acc.idx.push(i)
}

/** Subtract a convex opening from paving already laid down. Interpolate all
 * vertex attributes so markings and material boundaries survive the cut. */
export function cutPaving(acc: Acc, ring: [number, number][]): void {
  const xs = ring.map(([x]) => x), zs = ring.map(([, z]) => z)
  const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs)
  const orientation = Math.sign(ring.reduce((s, [x, z], i) => {
    const [u, v] = ring[(i + 1) % ring.length]
    return s + x * v - z * u
  }, 0))
  const before = acc.idx.slice()
  acc.idx.length = 0
  for (let i = 0; i < before.length; i += 3) {
    const ids = before.slice(i, i + 3)
    if (ids.every((v) => acc.pos[v * 3] < x0) || ids.every((v) => acc.pos[v * 3] > x1) ||
        ids.every((v) => acc.pos[v * 3 + 2] < z0) || ids.every((v) => acc.pos[v * 3 + 2] > z1)) {
      acc.idx.push(...ids)
      continue
    }
    let inside = ids.map((v) => [...acc.pos.slice(v * 3, v * 3 + 3), ...acc.nrm.slice(v * 3, v * 3 + 3), ...acc.tint.slice(v * 4, v * 4 + 4), ...acc.span.slice(v * 2, v * 2 + 2)])
    for (let j = 0; j < ring.length && inside.length; j++) {
      const [x, z] = ring[j], [u, v] = ring[(j + 1) % ring.length]
      const distance = (p: Vertex) => orientation * ((u - x) * (p[2] - z) - (v - z) * (p[0] - x))
      const outside = clip(inside, (p) => -distance(p))
      inside = clip(inside, distance)
      if (area(outside) < 1e-10) continue
      const base = acc.pos.length / 3
      for (const p of outside) {
        acc.pos.push(...p.slice(0, 3))
        acc.nrm.push(...p.slice(3, 6))
        acc.tint.push(...p.slice(6, 10))
        acc.span.push(...p.slice(10, 12))
      }
      for (let k = 1; k + 1 < outside.length; k++) acc.idx.push(base, base + k, base + k + 1)
    }
  }
}

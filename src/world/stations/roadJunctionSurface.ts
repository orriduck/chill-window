export interface RoadBoundary {
  left: readonly [number, number, number]
  right: readonly [number, number, number]
}

export function junctionBoundaryPoint(x:number,z:number,arms:readonly RoadBoundary[]): readonly [number,number] {
  let best=.3*.3,point:readonly [number,number]=[x,z]
  for(const {left:a,right:b} of arms) {
    for(const p of [a,b]) {
      const d=(x-p[0])**2+(z-p[2])**2
      if(d<best) {best=d;point=[p[0],p[2]]}
    }
  }
  return point
}

/** Boundary conditions come from the actual emitted ribbon cross sections,
 * including paving and clearance. A junction never adds paving a second time.
 */
export function junctionSurfaceHeight(x: number, z: number, arms: readonly RoadBoundary[], fallback: number): number {
  const hits = arms.map(({left:a,right:b})=>{
    const dx=b[0]-a[0],dz=b[2]-a[2],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[2])*dz)/(dx*dx+dz*dz||1)))
    return { d:(x-a[0]-dx*t)**2+(z-a[2]-dz*t)**2, y:a[1]+(b[1]-a[1])*t }
  }).sort((a,b)=>a.d-b.d)
  if(!hits.length) return fallback
  if(hits[0].d<1e-6) return hits[0].y
  const a=hits[0],b=hits[1]
  if(!b) return a.y
  return (a.y*b.d+b.y*a.d)/(a.d+b.d)
}

/** Curbs interpolate between their two adjacent road ports. Choosing the two
 * spatially nearest ports independently can switch partners halfway round a
 * fillet and create a high triangle on an otherwise continuous junction. */
export function junctionRingHeights(points:readonly (readonly [number,number])[],arms:readonly RoadBoundary[],fallback:number):number[] {
  const heights:(number|undefined)[]=points.map(([x,z])=>{
    for(const arm of arms) for(const p of [arm.left,arm.right]) if(Math.hypot(x-p[0],z-p[2])<1e-5) return p[1]
    return undefined
  })
  const anchors=heights.flatMap((y,i)=>y===undefined?[]:[i])
  if(!anchors.length) return points.map(([x,z])=>junctionSurfaceHeight(x,z,arms,fallback))
  for(let k=0;k<anchors.length;k++) {
    const from=anchors[k],to=anchors[(k+1)%anchors.length],path=[from]
    for(let i=(from+1)%points.length;i!==to;i=(i+1)%points.length) path.push(i)
    path.push(to)
    let length=0
    const runs=path.map((i,k)=>{if(k) length+=Math.hypot(points[i][0]-points[path[k-1]][0],points[i][1]-points[path[k-1]][1]);return length})
    const a=heights[from]!,b=heights[to]!
    path.forEach((i,k)=>{heights[i]=a+(b-a)*runs[k]/(length||1)})
  }
  return heights as number[]
}

/** Improve interior diagonals without moving or discarding any port/curb. */
export function junctionTriangles(points:readonly (readonly [number,number])[],triangles:readonly (readonly number[])[]):number[][] {
  const out=triangles.map(t=>[...t])
  const area=(a:number,b:number,c:number)=>(points[b][0]-points[a][0])*(points[c][1]-points[a][1])-(points[b][1]-points[a][1])*(points[c][0]-points[a][0])
  const quality=(a:number,b:number,c:number)=>Math.abs(area(a,b,c))/([a,b,c].reduce((s,i,k)=>{const j=[a,b,c][(k+1)%3];return s+(points[i][0]-points[j][0])**2+(points[i][1]-points[j][1])**2},0)||1)
  for(let pass=0;pass<out.length*2;pass++) {
    let changed=false
    const edges=new Map<string,{triangle:number;a:number;b:number;c:number}>()
    for(let ti=0;ti<out.length&&!changed;ti++) for(let k=0;k<3;k++) {
      const t=out[ti],a=t[k],b=t[(k+1)%3],c=t[(k+2)%3],key=a<b?`${a},${b}`:`${b},${a}`,other=edges.get(key)
      if(!other) {edges.set(key,{triangle:ti,a,b,c});continue}
      const d=other.c
      if(area(a,b,c)*area(a,b,d)>=-1e-9||area(c,d,a)*area(c,d,b)>=-1e-9) continue
      if(Math.min(quality(c,d,a),quality(c,d,b))<=Math.min(quality(a,b,c),quality(a,b,d))+1e-7) continue
      out[ti]=[c,d,a];out[other.triangle]=[d,c,b];changed=true;break
    }
    if(!changed) break
  }
  return out
}

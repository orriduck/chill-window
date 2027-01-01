import { finishSteps, type Steps } from '../../core/slicedWork'
/** Shared local terrain topology for the renderer and grounding sampler. No second height field. */
export type ShoreNear = (x:number,z:number,reachM:number)=>boolean
export type HeightAt = (x:number,z:number)=>number
export interface GridTriangleHeight { y:number;slope:number;dhdx:number;dhdz:number }
export interface ShoreGridMesh { positions:number[];indices:number[];refinedCells:number[];cellRanges:Map<number,[number,number]> }
/** Ring 1 follows the shore to 1 m. Ring 2 starts 1.2 km from the train, where 4 m is about two pixels. */
const shoreStepM=(gridStep:number)=>gridStep>32?4:1

/** One base-cell halo makes refined/coarse joins lie outside the mapped shore. */
export function shoreCellRefined(x:number,z:number,step:number,near:ShoreNear):boolean {
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)if(near(x+(i+.5)*step,z+(j+.5)*step,step/Math.SQRT2+1))return true
  return false
}

/** On the outside boundary of the refinement, preserve the existing coarse edge exactly. */
export function shoreGridVertex(x:number,z:number,step:number,at:HeightAt,near:ShoreNear):number {
  const gx=Math.floor(x/step)*step,gz=Math.floor(z/step)*step
  const onX=Math.abs(x/step-Math.round(x/step))<1e-8,onZ=Math.abs(z/step-Math.round(z/step))<1e-8
  if(onX&&!onZ&&(!shoreCellRefined(gx-step,gz,step,near)||!shoreCellRefined(gx,gz,step,near))){const a=at(x,gz),b=at(x,gz+step);return a+(b-a)*(z-gz)/step}
  if(onZ&&!onX&&(!shoreCellRefined(gx,gz-step,step,near)||!shoreCellRefined(gx,gz,step,near))){const a=at(gx,z),b=at(gx+step,z);return a+(b-a)*(x-gx)/step}
  return at(x,z)
}

type Leaf={x:number;z:number;d:number;cell:number;refined:boolean}
/** Local dyadic leaves; include the neighbouring base cells so hanging edge points agree. */
function* leavesOf(x0:number,z0:number,cells:number,step:number,near:ShoreNear,requested?:readonly number[]):Steps<Leaf[]>{
  const leaves:Leaf[]=[],finest=shoreStepM(step)
  const split=(x:number,z:number,d:number,cell:number)=>{
    if(d>finest&&near(x+d/2,z+d/2,d/Math.SQRT2+1)){
      const h=d/2;for(let j=0;j<2;j++)for(let i=0;i<2;i++)split(x+i*h,z+j*h,h,cell)
    }else leaves.push({x,z,d,cell,refined:true})
  }
  // Only entering/changed cells and their immediate topology neighbours are needed on a slide.
  const selected=new Set<number>()
  if(requested)for(const k of requested){const i=k%cells,j=Math.floor(k/cells);for(let b=j-1;b<=j+1;b++)for(let a=i-1;a<=i+1;a++)selected.add((b+1)*(cells+2)+a+1)}
  const ids=requested?[...selected].sort((a,b)=>a-b):Array.from({length:(cells+2)**2},(_,k)=>k)
  for(const id of ids){
    yield
    const i=id%(cells+2)-1,j=Math.floor(id/(cells+2))-1
    const x=x0+i*step,z=z0+j*step,cell=i<0||j<0||i>=cells||j>=cells?-1:j*cells+i
    if(shoreCellRefined(x,z,step,near)){const d=step/4;for(let b=0;b<4;b++)for(let a=0;a<4;a++)split(x+a*d,z+b*d,d,cell)}
    else leaves.push({x,z,d:step,cell,refined:false})
  }
  return leaves
}

/** Final triangles, including edge nodes shared by fine and coarse leaves. */
export function shoreGridMesh(...args:Parameters<typeof shoreGridMeshSteps>):ShoreGridMesh {
  return finishSteps(shoreGridMeshSteps(...args))
}
const LEAVES_PER_STEP=256
export function* shoreGridMeshSteps(x0:number,z0:number,cells:number,step:number,at:HeightAt,near:ShoreNear,active:(i:number,j:number)=>boolean=()=>true,requested?:readonly number[]):Steps<ShoreGridMesh> {
  const queries=new Map<string,boolean>(),cachedNear:ShoreNear=(x,z,r)=>{const k=x+','+z+','+r;let v=queries.get(k);if(v===undefined){v=near(x,z,r);queries.set(k,v)}return v}
  const leaves=yield* leavesOf(x0,z0,cells,step,cachedNear,requested),rows=new Map<number,Set<number>>(),cols=new Map<number,Set<number>>()
  const put=(m:Map<number,Set<number>>,a:number,b:number)=>{let s=m.get(a);if(!s)m.set(a,s=new Set());s.add(b)}
  for(const[k,p]of leaves.entries()){
    if(k%(LEAVES_PER_STEP*8)===0)yield
    for(const[x,z]of[[p.x,p.z],[p.x+p.d,p.z],[p.x,p.z+p.d],[p.x+p.d,p.z+p.d]]){put(rows,z,x);put(cols,x,z)}
  }
  yield
  const positions:number[]=[],indices:number[]=[],refined=new Set<number>(),vertices=new Map<string,number>(),cellRanges=new Map<number,[number,number]>()
  const vertex=(x:number,z:number)=>{const key=x+','+z;let k=vertices.get(key);if(k===undefined){k=positions.length/3;positions.push(x,shoreGridVertex(x,z,step,at,cachedNear),z);vertices.set(key,k)}return k}
  // Sort each shared world row/column once, rather than scanning and sorting it for every fine leaf.
  const orderedRows=new Map([...rows].map(([k,v])=>[k,[...v].sort((a,b)=>a-b)])),orderedCols=new Map([...cols].map(([k,v])=>[k,[...v].sort((a,b)=>a-b)]))
  const along=(m:Map<number,Set<number>>,a:number,lo:number,hi:number)=>{
    const v=(m===rows?orderedRows:orderedCols).get(a)??[]
    let l=0,r=v.length;while(l<r){const mid=(l+r)>>>1;if(v[mid]<lo)l=mid+1;else r=mid}const first=l
    r=v.length;while(l<r){const mid=(l+r)>>>1;if(v[mid]<=hi)l=mid+1;else r=mid}
    return v.slice(first,l)
  }
  for(const[k,p]of leaves.entries()){
    if(k%LEAVES_PER_STEP===0)yield
    if(p.cell<0||!active(p.cell%cells,Math.floor(p.cell/cells)))continue
    const x=p.x,z=p.z,d=p.d
    const range=cellRanges.get(p.cell)??[indices.length,0];cellRanges.set(p.cell,range)
    if(!p.refined){const a=vertex(x,z),b=vertex(x+d,z),c=vertex(x,z+d),e=vertex(x+d,z+d);indices.push(a,c,b,b,c,e);range[1]+=6;continue}
    refined.add(p.cell)
    const edge:[number,number][]=[...along(rows,z,x,x+d).map(v=>[v,z]as[number,number]),...along(cols,x+d,z,z+d).slice(1).map(v=>[x+d,v]as[number,number]),...along(rows,z+d,x,x+d).reverse().slice(1).map(v=>[v,z+d]as[number,number]),...along(cols,x,z,z+d).reverse().slice(1,-1).map(v=>[x,v]as[number,number])]
    if(edge.length===4){const a=vertex(x,z),b=vertex(x+d,z),c=vertex(x,z+d),e=vertex(x+d,z+d);indices.push(a,c,b,b,c,e)}
    else {const c=vertex(x+d/2,z+d/2);for(let k=0;k<edge.length;k++){const a=edge[k],b=edge[(k+1)%edge.length];indices.push(c,vertex(...b),vertex(...a))}}
    range[1]=indices.length-range[0]
  }
  return{positions,indices,refinedCells:[...refined],cellRanges}
}

type Corner=readonly[number,number]
/** The triangles of the fine leaves asked for so far, and the shore tests behind them. No height is kept. */
export interface ShoreLeafCache { leaves:Map<string,Corner[][]>; near:Map<string,boolean>; refined:Map<string,boolean> }
export const shoreLeafCache=():ShoreLeafCache=>({leaves:new Map(),near:new Map(),refined:new Map()})
const LEAF_CACHE=40_000,NEAR_CACHE=200_000

/** Leaf triangles as `shoreGridMesh` lays them, from the leaves that touch this one alone. */
function leafTriangles(x:number,z:number,d:number,cx:number,cz:number,step:number,near:ShoreNear):Corner[][] {
  const finest=shoreStepM(step),rows=new Set<number>(),rowsEnd=new Set<number>(),cols=new Set<number>(),colsEnd=new Set<number>()
  const visit=(lx:number,lz:number,ld:number,fine:boolean)=>{
    if(lx>x+d||lx+ld<x||lz>z+d||lz+ld<z)return
    if(fine&&(ld===step||(ld>step/4)||(ld>finest&&near(lx+ld/2,lz+ld/2,ld/Math.SQRT2+1)))){
      const n=ld===step?4:2,h=ld/n;for(let j=0;j<n;j++)for(let i=0;i<n;i++)visit(lx+i*h,lz+j*h,h,true);return
    }
    for(const px of[lx,lx+ld])for(const pz of[lz,lz+ld]){
      if(px>=x&&px<=x+d){if(pz===z)rows.add(px);if(pz===z+d)rowsEnd.add(px)}
      if(pz>=z&&pz<=z+d){if(px===x)cols.add(pz);if(px===x+d)colsEnd.add(pz)}
    }
  }
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){const ax=cx+i*step,az=cz+j*step;visit(ax,az,step,shoreCellRefined(ax,az,step,near))}
  const up=(s:Set<number>)=>[...s].sort((a,b)=>a-b)
  const edge:Corner[]=[...up(rows).map(v=>[v,z]as const),...up(colsEnd).slice(1).map(v=>[x+d,v]as const),...up(rowsEnd).reverse().slice(1).map(v=>[v,z+d]as const),...up(cols).reverse().slice(1,-1).map(v=>[x,v]as const)]
  if(edge.length===4)return[[[x,z],[x,z+d],[x+d,z]],[[x+d,z],[x,z+d],[x+d,z+d]]]
  const c=[x+d/2,z+d/2]as const
  return edge.map((a,k)=>[c,edge[(k+1)%edge.length],a])
}

/** Null leaves the original cell path unchanged. Same final topology as shoreGridMesh. */
export function sampleShoreGridTriangle(x:number,z:number,step:number,at:HeightAt,near:ShoreNear,cache=shoreLeafCache()):GridTriangleHeight|null {
  const cx=Math.floor(x/step)*step,cz=Math.floor(z/step)*step,cell=cx+','+cz+','+step
  const known:ShoreNear=(px,pz,r)=>{
    const k=px+','+pz+','+r;let v=cache.near.get(k)
    if(v===undefined){if(cache.near.size>=NEAR_CACHE)cache.near.clear();cache.near.set(k,v=near(px,pz,r))}
    return v
  }
  let refined=cache.refined.get(cell)
  if(refined===undefined){if(cache.refined.size>=LEAF_CACHE)cache.refined.clear();cache.refined.set(cell,refined=shoreCellRefined(cx,cz,step,known))}
  if(!refined)return null
  const finest=shoreStepM(step)
  let d=step/4,lx=cx+Math.min(3,Math.floor((x-cx)/d))*d,lz=cz+Math.min(3,Math.floor((z-cz)/d))*d
  while(d>finest&&known(lx+d/2,lz+d/2,d/Math.SQRT2+1)){d/=2;if(x>=lx+d)lx+=d;if(z>=lz+d)lz+=d}
  const key=lx+','+lz+','+d+','+step
  let triangles=cache.leaves.get(key)
  if(!triangles){if(cache.leaves.size>=LEAF_CACHE)cache.leaves.clear();cache.leaves.set(key,triangles=leafTriangles(lx,lz,d,cx,cz,step,known))}
  for(const [a,b,c] of triangles){
    const den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1])
    const u=((b[1]-c[1])*(x-c[0])+(c[0]-b[0])*(z-c[1]))/den,v=((c[1]-a[1])*(x-c[0])+(a[0]-c[0])*(z-c[1]))/den
    if(Math.min(u,v,1-u-v)<-1e-8)continue
    const ya=shoreGridVertex(a[0],a[1],step,at,known),yb=shoreGridVertex(b[0],b[1],step,at,known),yc=shoreGridVertex(c[0],c[1],step,at,known)
    const det=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])
    const dhdx=((yb-ya)*(c[1]-a[1])-(yc-ya)*(b[1]-a[1]))/det,dhdz=((b[0]-a[0])*(yc-ya)-(c[0]-a[0])*(yb-ya))/det
    return{y:u*ya+v*yb+(1-u-v)*yc,slope:Math.hypot(dhdx,dhdz),dhdx,dhdz}
  }
  return null
}

/** Shared local terrain topology for the renderer and grounding sampler. No second height field. */
export type ShoreNear = (x:number,z:number,reachM:number)=>boolean
export type HeightAt = (x:number,z:number)=>number
export interface GridTriangleHeight { y:number;slope:number;dhdx:number;dhdz:number }
export interface ShoreGridMesh { positions:number[];indices:number[];refinedCells:number[];cellRanges:Map<number,[number,number]> }
export interface ShoreGridTopology { mesh:ShoreGridMesh; buckets:Map<number,number[]> }
const MAX_SHORE_STEP_M=1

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
function leavesOf(x0:number,z0:number,cells:number,step:number,near:ShoreNear,requested?:readonly number[]):Leaf[]{
  const leaves:Leaf[]=[]
  const split=(x:number,z:number,d:number,cell:number)=>{
    if(d>MAX_SHORE_STEP_M&&near(x+d/2,z+d/2,d/Math.SQRT2+1)){
      const h=d/2;for(let j=0;j<2;j++)for(let i=0;i<2;i++)split(x+i*h,z+j*h,h,cell)
    }else leaves.push({x,z,d,cell,refined:true})
  }
  // Only entering/changed cells and their immediate topology neighbours are needed on a slide.
  const selected=new Set<number>()
  if(requested)for(const k of requested){const i=k%cells,j=Math.floor(k/cells);for(let b=j-1;b<=j+1;b++)for(let a=i-1;a<=i+1;a++)selected.add((b+1)*(cells+2)+a+1)}
  const ids=requested?[...selected].sort((a,b)=>a-b):Array.from({length:(cells+2)**2},(_,k)=>k)
  for(const id of ids){const i=id%(cells+2)-1,j=Math.floor(id/(cells+2))-1
    const x=x0+i*step,z=z0+j*step,cell=i<0||j<0||i>=cells||j>=cells?-1:j*cells+i
    if(shoreCellRefined(x,z,step,near)){const d=step/4;for(let b=0;b<4;b++)for(let a=0;a<4;a++)split(x+a*d,z+b*d,d,cell)}
    else leaves.push({x,z,d:step,cell,refined:false})
  }
  return leaves
}

/** Final triangles, including edge nodes shared by fine and coarse leaves. */
export function shoreGridMesh(x0:number,z0:number,cells:number,step:number,at:HeightAt,near:ShoreNear,active:(i:number,j:number)=>boolean=()=>true,requested?:readonly number[]):ShoreGridMesh {
  const queries=new Map<string,boolean>(),cachedNear:ShoreNear=(x,z,r)=>{const k=x+','+z+','+r;let v=queries.get(k);if(v===undefined){v=near(x,z,r);queries.set(k,v)}return v}
  const leaves=leavesOf(x0,z0,cells,step,cachedNear,requested),rows=new Map<number,Set<number>>(),cols=new Map<number,Set<number>>()
  const put=(m:Map<number,Set<number>>,a:number,b:number)=>{let s=m.get(a);if(!s)m.set(a,s=new Set());s.add(b)}
  for(const p of leaves)for(const[x,z]of[[p.x,p.z],[p.x+p.d,p.z],[p.x,p.z+p.d],[p.x+p.d,p.z+p.d]]){put(rows,z,x);put(cols,x,z)}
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
  for(const p of leaves){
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

/** Null leaves the original cell path unchanged. Same final topology as shoreGridMesh. */
export function sampleShoreGridTriangle(x:number,z:number,step:number,at:HeightAt,near:ShoreNear,cache?:Map<string,ShoreGridTopology|null>):GridTriangleHeight|null {
  const cx=Math.floor(x/step)*step,cz=Math.floor(z/step)*step
  const key=cx+','+cz+','+step
  let topology=cache?.get(key)
  if(topology===undefined) {
    topology=null
    if(shoreCellRefined(cx,cz,step,near)) {
      const mesh=shoreGridMesh(cx,cz,1,step,()=>0,near),buckets=new Map<number,number[]>()
      for(let k=0;k<mesh.indices.length;k+=3) {
        const p=mesh.indices.slice(k,k+3).map(i=>mesh.positions.slice(i*3,i*3+3)),xs=p.map(v=>(v[0]-cx)/step*16),zs=p.map(v=>(v[2]-cz)/step*16)
        for(let i=Math.max(0,Math.floor(Math.min(...xs)));i<=Math.min(15,Math.floor(Math.max(...xs)));i++) for(let j=Math.max(0,Math.floor(Math.min(...zs)));j<=Math.min(15,Math.floor(Math.max(...zs)));j++) {
          const id=j*16+i,list=buckets.get(id)??[];list.push(k);buckets.set(id,list)
        }
      }
      topology={mesh,buckets}
    }
    // A bounded cell cache holds topology only, never another height field.
    if(cache) {if(cache.size>=64)cache.delete(cache.keys().next().value!);cache.set(key,topology)}
  }
  if(!topology) return null
  const m=topology.mesh,bucket=Math.max(0,Math.min(15,Math.floor((z-cz)/step*16)))*16+Math.max(0,Math.min(15,Math.floor((x-cx)/step*16)))
  for(const k of topology.buckets.get(bucket)??[]){
    const t=m.indices.slice(k,k+3).map(i=>m.positions.slice(i*3,i*3+3)),[a,b,c]=t
    const den=(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2])
    const u=((b[2]-c[2])*(x-c[0])+(c[0]-b[0])*(z-c[2]))/den,v=((c[2]-a[2])*(x-c[0])+(a[0]-c[0])*(z-c[2]))/den
    if(Math.min(u,v,1-u-v)<-1e-8)continue
    for(const p of t)p[1]=shoreGridVertex(p[0],p[2],step,at,near)
    const det=(b[0]-a[0])*(c[2]-a[2])-(c[0]-a[0])*(b[2]-a[2])
    const dhdx=((b[1]-a[1])*(c[2]-a[2])-(c[1]-a[1])*(b[2]-a[2]))/det,dhdz=((b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1]))/det
    return{y:u*a[1]+v*b[1]+(1-u-v)*c[1],slope:Math.hypot(dhdx,dhdz),dhdx,dhdz}
  }
  return null
}

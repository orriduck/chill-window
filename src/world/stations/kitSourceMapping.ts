import type { KitRailGuide } from './kitRailAlignment'
import { PointCache } from '../pointCache'

type Line = (along:number)=>{x:number;z:number;lx:number;lz:number}
export interface StationSourcePoint { readonly along:number; readonly left:number }
export interface StationSourceMapping {
  fromSource(along:number,left:number):{x:number;z:number}
  fromSourceAL(along:number,left:number):StationSourcePoint
  toSourceAL(along:number,left:number):StationSourcePoint
}
interface Foot { along:number; left:number; a:number; l:number; na:number; nl:number; distance:number }
const smooth=(t:number)=>{t=Math.max(0,Math.min(1,t));return t*t*t*(t*(6*t-15)+10)}
const cache=new WeakMap<KitRailGuide,WeakMap<Line,StationSourceMapping>>()

/** One local source frame for every layer beside a fixed running line. Near
 * the rail it follows that rail's normal. Farther away it carries a smooth
 * Cartesian displacement: a 190 m siding offset must not collapse onto the
 * centre of a 190 m inside curve. Outside the station this is the identity.
 */
export function stationSourceMapping(guide:KitRailGuide,line:Line):StationSourceMapping {
  let lines=cache.get(guide)
  if(!lines) {lines=new WeakMap();cache.set(guide,lines)}
  const known=lines.get(line)
  if(known) return known
  const origin=line(0),fx=-origin.lz,fz=origin.lx,lx=origin.lx,lz=origin.lz
  const world=(a:number,l:number)=>({x:origin.x+fx*a+lx*l,z:origin.z+fz*a+lz*l})
  const source=(x:number,z:number):StationSourcePoint=>({along:fx*(x-origin.x)+fz*(z-origin.z),left:lx*(x-origin.x)+lz*(z-origin.z)})
  const controls=guide.map(g=>{const p=line(g[2]),q=world(g[0],g[1]);return {a:g[0],l:g[1],dx:p.x-q.x,dz:p.z-q.z}})
  const FIELDS=4,pack=(list:typeof controls)=>Float64Array.from(list.flatMap(c=>[c.a,c.l,c.dx,c.dz])),cellKey=(i:number,j:number)=>(i+4096)*8192+j+4096
  const controlLists=new Map<number,typeof controls>()
  for(const c of controls) {const key=cellKey(Math.floor(c.a/128),Math.floor(c.l/128)),at=controlLists.get(key)??[];at.push(c);controlLists.set(key,at)}
  const controlCells=new Map([...controlLists].map(([key,list])=>[key,pack(list)] as const)),allControls=pack(controls)
  const segmentCells=new Map<string,number[]>()
  for(let i=1;i<guide.length;i++) {
    const p=guide[i-1],q=guide[i]
    for(let a=Math.floor((Math.min(p[0],q[0])-500)/128);a<=Math.floor((Math.max(p[0],q[0])+500)/128);a++) for(let l=Math.floor((Math.min(p[1],q[1])-500)/128);l<=Math.floor((Math.max(p[1],q[1])+500)/128);l++) {
      const key=a+','+l,at=segmentCells.get(key)??[];at.push(i);segmentCells.set(key,at)
    }
  }
  // Segments that can be nearest to some point of a 16 m tile, in guide order.
  const nearSegments=new Map<number,Int32Array>()
  const TILE_M=16,TILE_SPREAD_M=TILE_M*Math.SQRT2+1e-6
  const segmentDistance2=(i:number,a:number,l:number):number=>{
    const p=guide[i-1],q=guide[i],da=q[0]-p[0],dl=q[1]-p[1],n=da*da+dl*dl
    if(n<1e-6) return Infinity
    const t=Math.max(0,Math.min(1,((a-p[0])*da+(l-p[1])*dl)/n)),ea=a-p[0]-da*t,el=l-p[1]-dl*t
    return ea*ea+el*el
  }
  const segmentsAt=(a:number,l:number):Int32Array=>{
    const i=Math.floor(a/TILE_M),j=Math.floor(l/TILE_M),key=cellKey(i,j)
    let found=nearSegments.get(key)
    if(!found) {
      const all=segmentCells.get(Math.floor(a/128)+','+Math.floor(l/128))??[],ca=(i+.5)*TILE_M,cl=(j+.5)*TILE_M
      const distances=all.map(k=>Math.sqrt(segmentDistance2(k,ca,cl)))
      let least=Infinity
      for(const d of distances) if(d<least) least=d
      found=Int32Array.from(all.filter((_,k)=>distances[k]<=least+TILE_SPREAD_M))
      nearSegments.set(key,found)
    }
    return found
  }
  const c={a:0,l:0,along:0,da:0,dl:0,dda:0,ddl:0}
  const curve=(u:number)=>{
    const i=Math.max(0,Math.min(guide.length-2,Math.floor(u))),t=Math.max(0,Math.min(1,u-i)),p=guide[i],q=guide[i+1],before=guide[Math.max(0,i-1)],after=guide[Math.min(guide.length-1,i+2)]
    const t2=t*t,t3=t2*t,first=i?2:1,last=i+2<guide.length?2:1
    const h0=2*t3-3*t2+1,h1=t3-2*t2+t,h2=-2*t3+3*t2,h3=t3-t2
    const d0=6*t2-6*t,d1=3*t2-4*t+1,d2=-6*t2+6*t,d3=3*t2-2*t
    const e0=12*t-6,e1=6*t-4,e2=-12*t+6,e3=6*t-2
    const ma=(q[0]-before[0])/first,na=(after[0]-p[0])/last,ml=(q[1]-before[1])/first,nl=(after[1]-p[1])/last,ms=(q[2]-before[2])/first,ns=(after[2]-p[2])/last
    c.a=h0*p[0]+h1*ma+h2*q[0]+h3*na;c.da=d0*p[0]+d1*ma+d2*q[0]+d3*na;c.dda=e0*p[0]+e1*ma+e2*q[0]+e3*na
    c.l=h0*p[1]+h1*ml+h2*q[1]+h3*nl;c.dl=d0*p[1]+d1*ml+d2*q[1]+d3*nl;c.ddl=e0*p[1]+e1*ml+e2*q[1]+e3*nl
    c.along=h0*p[2]+h1*ms+h2*q[2]+h3*ns
    return c
  }
  const foot=(a:number,l:number):Foot|null=>{
    let best=Infinity,parameter=0
    const near=segmentsAt(a,l)
    for(let k=0;k<near.length;k++) {
      const i=near[k],distance=segmentDistance2(i,a,l)
      if(distance<best) {
        const p=guide[i-1],q=guide[i],da=q[0]-p[0],dl=q[1]-p[1]
        best=distance;parameter=i-1+Math.max(0,Math.min(1,((a-p[0])*da+(l-p[1])*dl)/(da*da+dl*dl)))
      }
    }
    if(best>500*500) return null
    const distance=Math.sqrt(best)
    for(let k=0;k<12;k++) {
      const p=curve(parameter),f=(p.a-a)*p.da+(p.l-l)*p.dl,df=p.da*p.da+p.dl*p.dl+(p.a-a)*p.dda+(p.l-l)*p.ddl
      if(Math.abs(df)<1e-8) break
      const delta=Math.max(-2,Math.min(2,f/df))
      parameter=Math.max(0,Math.min(guide.length-1,parameter-delta))
      if(Math.abs(delta)<1e-7) break
    }
    const p=curve(parameter),n=Math.hypot(p.da,p.dl)||1
    return {along:p.along,left:((a-p.a)*p.dl-(l-p.l)*p.da)/n,a:p.a,l:p.l,na:p.dl/n,nl:-p.da/n,distance}
  }
  const calculateSource=(a:number,l:number)=>{
    const raw=world(a,l),radius=Math.hypot(a,l)
    if(guide.length<2||radius>=2000) return raw
    const f=foot(a,l)
    if(!f) return raw
    const angular=1-smooth((f.distance-8)/24),share=(1-smooth((f.distance-300)/200))*(1-smooth((radius-1500)/500))
    if(share<=0) return raw
    const at=line(f.along),old=world(f.a,f.l),nx=fx*f.na+lx*f.nl,nz=fz*f.na+lz*f.nl
    const sigma=Math.max(2,f.distance-8)
    let weight=0,dx=0,dz=0
    const nearest=f.distance*f.distance,spread=1/(2*sigma*sigma)
    const add=(cell:Float64Array)=>{
      for(let k=0;k<cell.length;k+=FIELDS) {
        const ea=a-cell[k],el=l-cell[k+1],exponent=(ea*ea+el*el-nearest)*spread
        if(exponent>20) continue
        const w=Math.exp(-exponent)
        weight+=w;dx+=w*cell[k+2];dz+=w*cell[k+3]
      }
    }
    if(angular<1) {
      const reach=Math.sqrt(f.distance*f.distance+40*sigma*sigma)+1e-7
      if(reach<1000) {
        for(let i=Math.floor((a-reach)/128);i<=Math.floor((a+reach)/128);i++) for(let j=Math.floor((l-reach)/128);j<=Math.floor((l+reach)/128);j++) {const cell=controlCells.get(cellKey(i,j));if(cell) add(cell)}
      } else add(allControls)
    }
    dx=(at.x-old.x)*angular+(weight?dx/weight:0)*(1-angular)
    dz=(at.z-old.z)*angular+(weight?dz/weight:0)*(1-angular)
    return {x:raw.x+(dx+(at.lx-nx)*f.left*angular)*share,z:raw.z+(dz+(at.lz-nz)*f.left*angular)*share}
  }
  // Repeated topology/height readers use identical source vertices. Retain
  // exact keys only; no position or shoreline boundary is quantized here.
  const forwardCache=new PointCache(32768)
  const fromSource=(a:number,l:number)=>{
    if(Math.hypot(a,l)>=2000) return world(a,l)
    const known=forwardCache.get(a,l)
    if(known) return {x:known[0],z:known[1]}
    const point=calculateSource(a,l)
    forwardCache.set(a,l,point.x,point.z);return point
  }
  const fromSourceAL=(a:number,l:number)=>{const p=fromSource(a,l);return source(p.x,p.z)}
  const trial=(a:number,l:number)=>{const p=Math.hypot(a,l)>=2000?world(a,l):calculateSource(a,l);return source(p.x,p.z)}
  const inverseCache=new PointCache(65536)
  type Jacobian={aa:number;al:number;la:number;ll:number;det:number}
  let inverseHint:({a:number;l:number;x:number;z:number}&Jacobian)|undefined
  const toSourceAL=(a:number,l:number):StationSourcePoint=>{
    if(Math.hypot(a,l)>=2000) return {along:a,left:l}
    // Sub-micrometre key noise comes from repeated world/station dot products.
    // Cached roots leave >49 micrometres of the original target tolerance.
    const ka=Math.round(a*1e6)/1e6,kl=Math.round(l*1e6)/1e6,known=inverseCache.get(ka,kl)
    if(known) return {along:known[0],left:known[1]}
    let x=a,z=l,jacobian:Jacobian|undefined
    const hint=inverseHint
    if(hint&&Math.hypot(a-hint.a,l-hint.l)<16) {
      const da=a-hint.a,dl=l-hint.l
      x=hint.x+(da*hint.ll-dl*hint.al)/hint.det
      z=hint.z+(hint.aa*dl-hint.la*da)/hint.det
      jacobian=hint
    }
    let before=Infinity
    for(let k=0;k<24;k++) {
      const p=trial(x,z),da=p.along-a,dl=p.left-l,miss=Math.hypot(da,dl)
      if(miss<5e-5) {
        inverseCache.set(ka,kl,x,z)
        if(jacobian) inverseHint={...jacobian,a,l,x,z}
        return {along:x,left:z}
      }
      // The derivatives cost two more field samples: keep them while each step still closes in fast.
      if(!jacobian||miss>before*.1) {
        const h=.05,pa=trial(x+h,z),pl=trial(x,z+h),aa=(pa.along-p.along)/h,al=(pl.along-p.along)/h,la=(pa.left-p.left)/h,ll=(pl.left-p.left)/h,det=aa*ll-al*la
        if(det<=.02) throw new Error('Station source coordinate map folds')
        jacobian={aa,al,la,ll,det}
      }
      before=miss
      const {aa,al,la,ll,det}=jacobian
      const dx=(da*ll-dl*al)/det,dz=(aa*dl-la*da)/det,scale=Math.min(1,100/(Math.hypot(dx,dz)||1))
      x-=dx*scale;z-=dz*scale
    }
    throw new Error('Station source coordinate inverse did not converge')
  }
  const mapping={fromSource,fromSourceAL,toSourceAL}
  lines.set(line,mapping)
  return mapping
}

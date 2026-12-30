import type { KitRailGuide } from './kitRailAlignment'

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
  const controlCells=new Map<string,typeof controls>()
  for(const c of controls) {const key=Math.floor(c.a/128)+','+Math.floor(c.l/128),at=controlCells.get(key)??[];at.push(c);controlCells.set(key,at)}
  const segmentCells=new Map<string,number[]>()
  for(let i=1;i<guide.length;i++) {
    const p=guide[i-1],q=guide[i]
    for(let a=Math.floor((Math.min(p[0],q[0])-500)/128);a<=Math.floor((Math.max(p[0],q[0])+500)/128);a++) for(let l=Math.floor((Math.min(p[1],q[1])-500)/128);l<=Math.floor((Math.max(p[1],q[1])+500)/128);l++) {
      const key=a+','+l,at=segmentCells.get(key)??[];at.push(i);segmentCells.set(key,at)
    }
  }
  const curve=(u:number)=>{
    const i=Math.max(0,Math.min(guide.length-2,Math.floor(u))),t=Math.max(0,Math.min(1,u-i)),p=guide[i],q=guide[i+1],before=guide[Math.max(0,i-1)],after=guide[Math.min(guide.length-1,i+2)]
    const h=[2*t*t*t-3*t*t+1,t*t*t-2*t*t+t,-2*t*t*t+3*t*t,t*t*t-t*t]
    const d=[6*t*t-6*t,3*t*t-4*t+1,-6*t*t+6*t,3*t*t-2*t]
    const dd=[12*t-6,6*t-4,-12*t+6,6*t-2]
    const values=[0,1,2].map(k=>{
      const m=(q[k]-before[k])/(i?2:1),n=(after[k]-p[k])/(i+2<guide.length?2:1)
      return [h[0]*p[k]+h[1]*m+h[2]*q[k]+h[3]*n,d[0]*p[k]+d[1]*m+d[2]*q[k]+d[3]*n,dd[0]*p[k]+dd[1]*m+dd[2]*q[k]+dd[3]*n]
    })
    return {a:values[0][0],l:values[1][0],along:values[2][0],da:values[0][1],dl:values[1][1],dda:values[0][2],ddl:values[1][2]}
  }
  const foot=(a:number,l:number):Foot|null=>{
    let best=Infinity,parameter=0
    for(const i of segmentCells.get(Math.floor(a/128)+','+Math.floor(l/128))??[]) {
      const p=guide[i-1],q=guide[i],da=q[0]-p[0],dl=q[1]-p[1],n=da*da+dl*dl
      if(n<1e-6) continue
      const t=Math.max(0,Math.min(1,((a-p[0])*da+(l-p[1])*dl)/n)),distance=(a-p[0]-da*t)**2+(l-p[1]-dl*t)**2
      if(distance<best) {best=distance;parameter=i-1+t}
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
    const add=(c:typeof controls[number])=>{
      const exponent=((a-c.a)**2+(l-c.l)**2-f.distance*f.distance)/(2*sigma*sigma)
      if(exponent>20) return
      const w=Math.exp(-exponent)
      weight+=w;dx+=w*c.dx;dz+=w*c.dz
    }
    if(angular<1) {
      const reach=Math.sqrt(f.distance*f.distance+40*sigma*sigma)+1e-7
      if(reach<1000) {
        for(let i=Math.floor((a-reach)/128);i<=Math.floor((a+reach)/128);i++) for(let j=Math.floor((l-reach)/128);j<=Math.floor((l+reach)/128);j++) for(const c of controlCells.get(i+','+j)??[]) add(c)
      } else for(const c of controls) add(c)
    }
    dx=(at.x-old.x)*angular+(weight?dx/weight:0)*(1-angular)
    dz=(at.z-old.z)*angular+(weight?dz/weight:0)*(1-angular)
    return {x:raw.x+(dx+(at.lx-nx)*f.left*angular)*share,z:raw.z+(dz+(at.lz-nz)*f.left*angular)*share}
  }
  // Repeated topology/height readers use identical source vertices. Retain
  // exact keys only; no position or shoreline boundary is quantized here.
  const forwardCache=new Map<string,{x:number;z:number}>()
  const fromSource=(a:number,l:number)=>{
    if(Math.hypot(a,l)>=2000) return world(a,l)
    const key=a+','+l,known=forwardCache.get(key)
    if(known) return known
    const point=calculateSource(a,l)
    if(forwardCache.size>=32768) forwardCache.delete(forwardCache.keys().next().value!)
    forwardCache.set(key,point);return point
  }
  const fromSourceAL=(a:number,l:number)=>{const p=fromSource(a,l);return source(p.x,p.z)}
  const inverseCache=new Map<string,StationSourcePoint>()
  type Jacobian={aa:number;al:number;la:number;ll:number;det:number}
  let inverseHint:({a:number;l:number;x:number;z:number}&Jacobian)|undefined
  const toSourceAL=(a:number,l:number):StationSourcePoint=>{
    if(Math.hypot(a,l)>=2000) return {along:a,left:l}
    // Sub-micrometre key noise comes from repeated world/station dot products.
    // Cached roots leave >49 micrometres of the original target tolerance.
    const key=Math.round(a*1e6)+','+Math.round(l*1e6),known=inverseCache.get(key)
    if(known) return known
    let x=a,z=l,jacobian:Jacobian|undefined
    const hint=inverseHint
    if(hint&&Math.hypot(a-hint.a,l-hint.l)<16) {
      const da=a-hint.a,dl=l-hint.l
      x=hint.x+(da*hint.ll-dl*hint.al)/hint.det
      z=hint.z+(hint.aa*dl-hint.la*da)/hint.det
      jacobian=hint
    }
    for(let k=0;k<16;k++) {
      const p=fromSourceAL(x,z),da=p.along-a,dl=p.left-l
      if(Math.hypot(da,dl)<5e-5) {
        const point={along:x,left:z}
        if(inverseCache.size>=8192) inverseCache.delete(inverseCache.keys().next().value!)
        inverseCache.set(key,point)
        if(jacobian) inverseHint={...jacobian,a,l,x,z}
        return point
      }
      const h=.05,pa=fromSourceAL(x+h,z),pl=fromSourceAL(x,z+h),aa=(pa.along-p.along)/h,al=(pl.along-p.along)/h,la=(pa.left-p.left)/h,ll=(pl.left-p.left)/h,det=aa*ll-al*la
      if(det<=.02) throw new Error('Station source coordinate map folds')
      jacobian={aa,al,la,ll,det}
      const dx=(da*ll-dl*al)/det,dz=(aa*dl-la*da)/det,scale=Math.min(1,100/(Math.hypot(dx,dz)||1))
      x-=dx*scale;z-=dz*scale
    }
    throw new Error('Station source coordinate inverse did not converge')
  }
  const mapping={fromSource,fromSourceAL,toSourceAL}
  lines.set(line,mapping)
  return mapping
}

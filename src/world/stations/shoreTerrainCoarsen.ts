/** Simplify only already sampled dyadic cells. The old triangles remain the height reference.
 * A merge is checked at every old vertex and every crossing of the proposed diagonal.
 * Both piecewise-linear surfaces then differ by at most twice the trial error (1 mm).
 * Cell boundary vertices are retained, so independently cached neighbours have identical edges.
 */
export function coarsenShoreCell(p:Float64Array,ix:Uint32Array,x0:number,z0:number,step:number,tolerance=.0005):{positions:Float64Array;indices:Uint32Array;errorBoundM:number}{
 type Leaf={x:number;z:number;d:number;triangles:number[]|null}
 const points=new Map<string,number>(),key=(x:number,z:number)=>x+','+z,rows=new Map<number,number[]>(),cols=new Map<number,number[]>()
 const put=(m:Map<number,number[]>,a:number,b:number)=>{const v=m.get(a)??[];v.push(b);m.set(a,v)}
 for(let v=0;v<p.length;v+=3){points.set(key(p[v],p[v+2]),p[v+1]);put(rows,p[v+2],p[v]);put(cols,p[v],p[v+2])}
 const height=(x:number,z:number,triangles:number[])=>{
  const v=points.get(key(x,z));if(v!==undefined)return v
  for(const k of triangles){const a=ix[k]*3,b=ix[k+1]*3,c=ix[k+2]*3,den=(p[b+2]-p[c+2])*(p[a]-p[c])+(p[c]-p[b])*(p[a+2]-p[c+2]);if(Math.abs(den)<1e-15)continue
   const u=((p[b+2]-p[c+2])*(x-p[c])+(p[c]-p[b])*(z-p[c+2]))/den,v=((p[c+2]-p[a+2])*(x-p[c])+(p[a]-p[c])*(z-p[c+2]))/den
   if(Math.min(u,v,1-u-v)>=-1e-8){const y=u*p[a+1]+v*p[b+1]+(1-u-v)*p[c+1];points.set(key(x,z),y);return y}
  }
  throw new Error('Source terrain triangles do not cover merge point')
 }
 const leaves:Leaf[]=[],ids=Array.from({length:ix.length/3},(_,k)=>k*3);let bound=0
 const walk=(x:number,z:number,d:number,ts:number[])=>{
  const h=[height(x,z,ts),height(x+d,z,ts),height(x,z+d,ts),height(x+d,z+d,ts)]
  const plane=(a:number,b:number)=>{const u=(a-x)/d,v=(b-z)/d;return u+v<=1?h[0]+(h[1]-h[0])*u+(h[2]-h[0])*v:h[3]+(h[2]-h[3])*(1-u)+(h[1]-h[3])*(1-v)}
  let error=0
  for(const k of ts){for(let j=0;j<3;j++){
   const a=ix[k+j]*3,b=ix[k+(j+1)%3]*3;error=Math.max(error,Math.abs(p[a+1]-plane(p[a],p[a+2])))
   const u=p[a]-x+p[a+2]-z-d,v=p[b]-x+p[b+2]-z-d
   if((u>0)!==(v>0)&&u!==v){const t=u/(u-v),wx=p[a]+(p[b]-p[a])*t,wz=p[a+2]+(p[b+2]-p[a+2])*t;error=Math.max(error,Math.abs(p[a+1]+(p[b+1]-p[a+1])*t-plane(wx,wz)))}
  }if(error>tolerance)break}
  if(error<=tolerance){bound=Math.max(bound,error*2);leaves.push({x,z,d,triangles:null});return}
  const half=d/2,parts:number[][]=[[],[],[],[]];let crosses=false
  for(const k of ts){const a=ix[k]*3,b=ix[k+1]*3,c=ix[k+2]*3,loX=Math.min(p[a],p[b],p[c]),hiX=Math.max(p[a],p[b],p[c]),loZ=Math.min(p[a+2],p[b+2],p[c+2]),hiZ=Math.max(p[a+2],p[b+2],p[c+2]);if((loX<x+half-1e-8&&hiX>x+half+1e-8)||(loZ<z+half-1e-8&&hiZ>z+half+1e-8)){crosses=true;break}parts[(loX>=x+half-1e-8?1:0)+(loZ>=z+half-1e-8?2:0)].push(k)}
  // An original transition fan can cross a child boundary. Keep it exactly; never clip or invent it.
  if(crosses||d<.5||parts.some(v=>!v.length)){leaves.push({x,z,d,triangles:ts});return}
  for(let j=0;j<2;j++)for(let i=0;i<2;i++)walk(x+i*half,z+j*half,half,parts[j*2+i])
 }
 walk(x0,z0,step,ids)
 const pos:number[]=[],index:number[]=[],vertices=new Map<string,number>()
 const vertex=(x:number,z:number,y:number)=>{const k=key(x,z);let id=vertices.get(k);if(id===undefined){id=vertices.size;vertices.set(k,id);pos.push(x,y,z)}return id}
 const edge=(m:Map<number,number[]>,a:number,lo:number,hi:number)=>[...new Set(m.get(a)??[])].filter(v=>v>=lo-1e-8&&v<=hi+1e-8).sort((a,b)=>a-b)
 for(const l of leaves){
  if(l.triangles){for(const k of l.triangles)for(let j=0;j<3;j++){const v=ix[k+j]*3;index.push(vertex(p[v],p[v+2],p[v+1]))}continue}
  const{x,z,d}=l,perimeter:[number,number][]=[...edge(rows,z,x,x+d).map(v=>[v,z]as[number,number]),...edge(cols,x+d,z,z+d).slice(1).map(v=>[x+d,v]as[number,number]),...edge(rows,z+d,x,x+d).reverse().slice(1).map(v=>[v,z+d]as[number,number]),...edge(cols,x,z,z+d).reverse().slice(1,-1).map(v=>[x,v]as[number,number])]
  if(perimeter.length===4){const a=vertex(x,z,height(x,z,ids)),b=vertex(x+d,z,height(x+d,z,ids)),c=vertex(x,z+d,height(x,z+d,ids)),e=vertex(x+d,z+d,height(x+d,z+d,ids));index.push(a,c,b,b,c,e)}
  else{const centre=vertex(x+d/2,z+d/2,height(x+d/2,z+d/2,ids));for(let j=0;j<perimeter.length;j++){const a=perimeter[j],b=perimeter[(j+1)%perimeter.length];index.push(centre,vertex(b[0],b[1],height(b[0],b[1],ids)),vertex(a[0],a[1],height(a[0],a[1],ids)))}}
 }
 return{positions:Float64Array.from(pos),indices:Uint32Array.from(index),errorBoundM:bound}
}

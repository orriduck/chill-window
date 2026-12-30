const cross=(a,b)=>a[0]*b[1]-a[1]*b[0]
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]]
const area=p=>p.reduce((s,a,i)=>s+cross(a,p[(i+1)%p.length]),0)/2
const key=p=>`${Math.round(p[0]*1e6)},${Math.round(p[1]*1e6)}`
const inside=(p,ring)=>{
  let hit=false
  for(let i=0,j=ring.length-1;i<ring.length;j=i++) {
    const a=ring[i],b=ring[j]
    if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0]) hit=!hit
  }
  return hit
}

/** Exact segment arrangement of small road-junction unions. All surviving
 * boundary pieces come from a supplied road/curb, never from a convex hull. */
export function unionRoadPolygons(input) {
  const rings=input.filter(p=>p.length>=3).map(p=>area(p)<0?[...p].reverse():p)
  const segments=rings.flatMap(r=>r.map((a,i)=>({a,b:r[(i+1)%r.length],cuts:[0,1]})))
  for(let i=0;i<segments.length;i++) for(let j=i+1;j<segments.length;j++) {
    const a=segments[i],b=segments[j],u=sub(a.b,a.a),v=sub(b.b,b.a),w=sub(b.a,a.a),d=cross(u,v)
    if(Math.abs(d)>1e-10) {
      const t=cross(w,v)/d,s=cross(w,u)/d
      if(t>=-1e-8&&t<=1+1e-8&&s>=-1e-8&&s<=1+1e-8) {a.cuts.push(Math.max(0,Math.min(1,t)));b.cuts.push(Math.max(0,Math.min(1,s)))}
    } else if(Math.abs(cross(w,u))<1e-8) {
      const project=(p,s)=>{const d=sub(s.b,s.a),v=sub(p,s.a);return (v[0]*d[0]+v[1]*d[1])/(d[0]*d[0]+d[1]*d[1]||1)}
      for(const [p,s]of [[a.a,b],[a.b,b],[b.a,a],[b.b,a]]) {const t=project(p,s);if(t>0&&t<1)s.cuts.push(t)}
    }
  }
  const kept=new Map()
  for(const s of segments) {
    const u=sub(s.b,s.a),length=Math.hypot(...u)
    if(length<1e-8) continue
    const cuts=[...new Set(s.cuts.map(t=>Math.round(t*1e10)/1e10))].sort((a,b)=>a-b)
    for(let i=1;i<cuts.length;i++) {
      const lo=cuts[i-1],hi=cuts[i]
      if((hi-lo)*length<1e-7) continue
      const t=(lo+hi)/2,p=[s.a[0]+u[0]*t+u[1]/length*1e-5,s.a[1]+u[1]*t-u[0]/length*1e-5]
      if(rings.some(r=>inside(p,r))) continue
      const a=[s.a[0]+u[0]*lo,s.a[1]+u[1]*lo],b=[s.a[0]+u[0]*hi,s.a[1]+u[1]*hi]
      kept.set(`${key(a)}:${key(b)}`,{a,b})
    }
  }
  const starts=new Map()
  for(const s of kept.values()) {const at=starts.get(key(s.a))??[];at.push(s);starts.set(key(s.a),at)}
  const loops=[]
  while(kept.size) {
    const first=kept.values().next().value,poly=[],origin=key(first.a);let segment=first
    for(let step=0;step<=segments.length*8;step++) {
      poly.push(segment.a);kept.delete(`${key(segment.a)}:${key(segment.b)}`)
      const end=key(segment.b)
      if(end===origin) break
      const next=(starts.get(end)??[]).filter(s=>kept.has(`${key(s.a)}:${key(s.b)}`))
      if(next.length!==1) return []
      segment=next[0]
    }
    if(key(segment.b)!==origin) return []
    if(poly.length>=3&&Math.abs(area(poly))>1e-5) loops.push(poly)
  }
  return loops
}

/** Adjacent source junctions with a genuinely short connecting strip form one
 * paved union. Loops and remote coincident nodes are never absorbed. */
export function joinShortRoadJunctions(graph) {
  const ends=graph.edges.map(()=>[-1,-1])
  graph.junctions.forEach((j,i)=>j.arms.forEach(a=>ends[a.edgeIdx][a.end]=i))
  const parent=graph.junctions.map((_,i)=>i),find=i=>{while(parent[i]!==i)i=parent[i];return i},candidates=[]
  graph.edges.forEach((e,i)=>{
    const [a,b]=ends[i]
    if(a<0||b<0||a===b||e.lengthM>100||e.trimmedLengthM>Math.max(1,e.halfWidthM)) return
    const x=find(a),y=find(b)
    if(x!==y) parent[y]=x
    candidates.push(i)
  })
  const groups=new Map()
  graph.junctions.forEach((j,i)=>{const k=find(i),at=groups.get(k)??[];at.push(i);groups.set(k,at)})
  const junctions=[],absorbedEdges=[]
  for(const members of groups.values()) {
    const internal=candidates.filter(e=>members.includes(ends[e][0])&&members.includes(ends[e][1]))
    const strips=[]
    for(const ei of internal) {
      // The original source strip reaches inside both source nodes. Using
      // rounded setback tips alone can leave millimetre gaps between the
      // compiler's curb polygon and its own otherwise connected road.
      const e=graph.edges[ei],pts=e.pts
      for(let i=1;i<pts.length;i++) {
        const a=pts[i-1],b=pts[i],d=sub(b,a),len=Math.hypot(...d)||1,n=[-d[1]/len*e.halfWidthM,d[0]/len*e.halfWidthM]
        strips.push([[a[0]+n[0],a[1]+n[1]],[a[0]-n[0],a[1]-n[1]],[b[0]-n[0],b[1]-n[1]],[b[0]+n[0],b[1]+n[1]]])
      }
    }
    const loops=members.length>1?unionRoadPolygons([...members.map(i=>graph.junctions[i].polygon),...strips]):[]
    if(loops.length!==1||area(loops[0])<=0) {
      for(const i of members) junctions.push({...graph.junctions[i],id:junctions.length})
      continue
    }
    const source=members.map(i=>graph.junctions[i]),first=source[0]
    junctions.push({...first,id:junctions.length,sourceKeys:source.flatMap(j=>j.sourceKeys??[j.key]),members,bridge:source.some(j=>j.bridge),layer:Math.max(...source.map(j=>j.layer)),polygon:loops[0],areaM2:area(loops[0]),arms:source.flatMap(j=>j.arms),absorbedEdges:internal,method:'source-union'})
    absorbedEdges.push(...internal)
  }
  // A tiny arm with only one junction may end at a genuine degree-two
  // bridge/approach node. Carry its whole source strip into the junction and
  // move the outside port a short distance along that SAME connected road.
  const assigned=graph.edges.map(()=>[-1,-1])
  junctions.forEach((j,i)=>j.arms.forEach(a=>assigned[a.edgeIdx][a.end]=i))
  const atNode=new Map()
  graph.edges.forEach((e,i)=>[0,1].forEach(end=>{const p=e.pts[end?e.pts.length-1:0],k=key(p),at=atNode.get(k)??[];at.push({edge:i,end});atNode.set(k,at)}))
  const strip=(pts,half)=>pts.slice(1).map((b,i)=>{const a=pts[i],d=sub(b,a),len=Math.hypot(...d)||1,n=[-d[1]/len*half,d[0]/len*half];return [[a[0]+n[0],a[1]+n[1]],[a[0]-n[0],a[1]-n[1]],[b[0]-n[0],b[1]-n[1]],[b[0]+n[0],b[1]+n[1]]]})
  graph.edges.forEach((e,ei)=>{
    if(absorbedEdges.includes(ei)||e.lengthM>10||e.trimmedLengthM>Math.max(1,e.halfWidthM)) return
    const ends=assigned[ei]
    if((ends[0]<0)===(ends[1]<0)) return
    const end=ends[0]<0?0:1,ji=ends[1-end],point=e.pts[end?e.pts.length-1:0],neighbours=atNode.get(key(point))??[]
    if(neighbours.length!==2) return
    const other=neighbours.find(a=>a.edge!==ei)
    if(!other||assigned[other.edge][other.end]>=0||absorbedEdges.includes(other.edge)) return
    const next=graph.edges[other.edge]
    if(next.trimmedLengthM<8||Math.abs(next.halfWidthM-e.halfWidthM)>.05) return
    const path=other.end?[...next.trimmedPts].reverse():next.trimmedPts
    const take=Math.min(next.trimmedLengthM/4,Math.max(2,next.halfWidthM/2)),consumed=[path[0]],remaining=[]
    let distance=take
    for(let i=1;i<path.length;i++) {
      const a=path[i-1],b=path[i],length=Math.hypot(...sub(b,a))
      if(distance>=length) {consumed.push(b);distance-=length;continue}
      const t=distance/(length||1),tip=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]
      consumed.push(tip);remaining.push(tip,...path.slice(i));break
    }
    if(remaining.length<2) return
    const j=junctions[ji],loops=unionRoadPolygons([j.polygon,...strip(e.pts,e.halfWidthM),...strip(consumed,next.halfWidthM)])
    if(loops.length!==1||area(loops[0])<=0) return
    const tip=remaining[0],q=remaining[1],length=Math.hypot(...sub(q,tip))||1,outward=[(q[0]-tip[0])/length,(q[1]-tip[1])/length]
    next.trimmedPts=other.end?[...remaining].reverse():remaining
    next.trimmedLengthM-=take
    if(other.end) next.setbackEndM+=take
    else next.setbackStartM+=take
    j.polygon=loops[0];j.areaM2=area(loops[0]);j.method='source-union'
    j.sourceKeys=[...new Set([...(j.sourceKeys??[j.key]),`${Math.round(point[0]*10)},${Math.round(point[1]*10)}`])]
    j.arms.push({edgeIdx:other.edge,end:other.end,cls:next.cls,halfWidthM:next.halfWidthM,setbackM:other.end?next.setbackEndM:next.setbackStartM,setbackPos:tip,outward})
    j.arms.push({edgeIdx:ei,end,cls:e.cls,halfWidthM:e.halfWidthM,setbackM:0,setbackPos:point,outward:[0,0]})
    assigned[ei][end]=ji;assigned[other.edge][other.end]=ji
    j.absorbedEdges=[...(j.absorbedEdges??[]),ei];absorbedEdges.push(ei)
  })
  return {...graph,junctions,absorbedEdges}
}

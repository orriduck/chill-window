import type { KitPlacer, SerializedRoadGraph, StationKitData } from './StationKitGeometry'
import { stationSourceMapping, type StationSourceMapping } from './kitSourceMapping'

const mappedGraphs = new WeakMap<SerializedRoadGraph, WeakMap<StationSourceMapping, SerializedRoadGraph>>()
type P2 = readonly [number, number]

/** Subdivide a source edge before deforming it. Long source edges must not
 * become chords across a bend; shared source vertices map identically. */
function mapFlat(row: readonly (number|string)[], head: number, scale: number, mapping: StationSourceMapping, closed = false, subdivide = true): number[] {
  const out = row.slice(0, head) as number[]
  const count = (row.length-head)/2
  for(let i=0;i<count;i++) {
    const a=Number(row[head+i*2])*scale,l=Number(row[head+i*2+1])*scale
    const j=(i+1)%count,b=Number(row[head+j*2])*scale,r=Number(row[head+j*2+1])*scale
    const nearby=Math.min(Math.hypot(a,l),Math.hypot(b,r))<2100
    const n=subdivide&&(i+1<count||closed)&&nearby?Math.max(1,Math.ceil(Math.hypot(b-a,r-l)/8)):1
    for(let k=0;k<n;k++) {
      const p=mapping.fromSourceAL(a+(b-a)*k/n,l+(r-l)*k/n)
      out.push(p.along/scale,p.left/scale)
    }
  }
  return out
}

/** Prepare the complete local source frame once, before any footprint or road
 * is sampled. Rails deliberately retain their source nodes: Track Tool maps
 * them through the same field when it lays their full-width geometry. */
export function* prepareStationSource(kit: StationKitData, placer: KitPlacer): Generator<void, void, void> {
  if(kit.id!=='quebec-city'||!kit.railGuide||kit.sourceFrame===1) return
  const mapping=stationSourceMapping(kit.railGuide,placer.line)
  kit.sourceWater=kit.water
  const rows=function*(key:'a'|'ha'|'b'|'bf'|'e'|'ef'|'canopies'|'green'|'parking'|'footways'|'decks'|'tram'|'hr',head:number,scale:number,closed:boolean){
    const values=kit[key]
    if(values) {
      const out:number[][]=[]
      for(let i=0;i<values.length;i++) {
        out.push(mapFlat(values[i],head,scale,mapping,closed))
        if(i%16===0) yield
      }
      kit[key]=out
    }
  }
  for(const [key,head,scale,closed] of [
    ['a',5,.1,true],['ha',5,.1,true],['b',1,1,true],['bf',1,1,true],['e',1,1,true],['ef',1,1,true],
    ['canopies',1,.1,true],['green',0,.1,true],['parking',0,.1,true],['footways',0,.1,false],
    ['decks',0,.1,true],['tram',0,.1,false],['hr',1,.1,false]
  ] as const) { yield* rows(key,head,scale,closed) }
  if(kit.water) kit.water=kit.water.map(rings=>rings.map(r=>mapFlat(r,0,.1,mapping,true)))
  for(const key of ['trees','rimTrees','vergeTrees','signals'] as const) if(kit[key]) {
    const flat=kit[key]!.slice()
    for(let i=0;i+1<flat.length;i+=2) {
      const p=mapping.fromSourceAL(flat[i]/10,flat[i+1]/10)
      flat[i]=p.along*10;flat[i+1]=p.left*10
      if(i%128===0) yield
    }
    kit[key]=flat
  }
  if(kit.station) kit.station={...kit.station,pts:mapFlat(kit.station.pts,0,.1,mapping,true),parts:kit.station.parts?.map(r=>mapFlat(r,3,.1,mapping,true))}
  if(kit.platforms) kit.platforms=kit.platforms.map(r=>[...r.slice(0,3),...mapFlat(r,3,.1,mapping,true).slice(3)])
  for(const key of ['c','d'] as const) kit[key]=kit[key].map(row=>{
    const p=mapping.fromSourceAL(row[0],row[1]);return [p.along,p.left,...row.slice(2)]
  })
  if(kit.stays) kit.stays={...kit.stays,towers:mapFlat(kit.stays.towers,0,.1,mapping,false,false)}
  if(kit.frontageSections) kit.frontageSections=kit.frontageSections.map(([row,edge,a,l,d])=>{
    const p=mapping.fromSourceAL(a,l);return [row,edge,p.along,p.left,d]
  })
  // This marker travels with the baked kit. Loading it must not deform the
  // already prepared footprints a second time.
  kit.sourceFrame=1
}

export function prepareStationRoadGraph(graph: SerializedRoadGraph, kit: StationKitData, placer: KitPlacer): SerializedRoadGraph {
  if(kit.id!=='quebec-city'||!kit.railGuide||kit.sourceFrame!==1) return graph
  const mapping=stationSourceMapping(kit.railGuide,placer.line)
  let cache=mappedGraphs.get(graph)
  if(!cache) { cache=new WeakMap();mappedGraphs.set(graph,cache) }
  const cached=cache.get(mapping)
  if(cached) return cached
  const point=([a,l]:P2):[number,number]=>{const p=mapping.fromSourceAL(a,l);return [p.along,p.left]}
  const elevation=(p:readonly[number,number,number]):[number,number,number]=>[...point([p[0],p[1]]),p[2]]
  const marker=(row:number[])=>{
    const p=point([row[0]/10,row[1]/10]),angle=row[2]*Math.PI/180,q=point([row[0]/10+Math.cos(angle),row[1]/10+Math.sin(angle)])
    return [p[0]*10,p[1]*10,Math.atan2(q[1]-p[1],q[0]-p[0])*180/Math.PI,...row.slice(3)]
  }
  const survey=graph.surfaceSurvey
  const sourceCuts=new Map<number,[P2,P2][]>()
  const mappedEdges:number[][]=[]
  const roadSections:({along:number;left:P2;right:P2;half:number}[]|null)[]=[]
  const cutSections=graph.edges.map((row,edge)=>{
    const h=row.length%2?3:2,pts:P2[]=[]
    for(let i=h;i+1<row.length;i+=2) pts.push([row[i]/10,row[i+1]/10])
    const cuts=survey?.cutPoints?.[edge]
    if(cuts?.length===2) {pts[0]=cuts[0];pts[pts.length-1]=cuts[1]}
    const near=pts.some(p=>Math.hypot(...p)<2100),dense:P2[]=[]
    for(let i=1;i<pts.length;i++) {
      const p=pts[i-1],q=pts[i],n=near?Math.max(1,Math.ceil(Math.hypot(q[0]-p[0],q[1]-p[1])/8)):1
      for(let k=0;k<n;k++) dense.push([p[0]+(q[0]-p[0])*k/n,p[1]+(q[1]-p[1])*k/n])
    }
    if(pts.length) dense.push(pts[pts.length-1])
    const centres=dense.map(point),nominalHalf=h===3?row[2]/10:3.3
    const profile=survey?.widthProfiles?.find(p=>p.edge===edge)
    const halfAt=(at:P2)=>{
      if(!profile) return nominalHalf
      let total=0,best=Infinity,where=0
      for(let i=1;i<profile.points.length;i++) {
        const p=profile.points[i-1],q=profile.points[i],da=q[0]-p[0],dl=q[1]-p[1],length=Math.hypot(da,dl)
        const t=Math.max(0,Math.min(1,((at[0]-p[0])*da+(at[1]-p[1])*dl)/(length*length||1)))
        const distance=Math.hypot(at[0]-p[0]-t*da,at[1]-p[1]-t*dl)
        if(distance<best) {best=distance;where=total+t*length}
        total+=length
      }
      return profile.startHalf+(profile.endHalf-profile.startHalf)*where/(total||1)
    }
    mappedEdges.push([...row.slice(0,h),...centres.flatMap(p=>p.map(v=>v*10))])
    let along=0
    roadSections.push(near?dense.map((p,i)=>{
      if(i) along+=Math.hypot(centres[i][0]-centres[i-1][0],centres[i][1]-centres[i-1][1])
      const before=dense[Math.max(0,i-1)],after=dense[Math.min(dense.length-1,i+1)],da=after[0]-before[0],dl=after[1]-before[1],n=Math.hypot(da,dl)||1
      const half=halfAt(p)
      return {along,half,left:point([p[0]-dl/n*half,p[1]+da/n*half]),right:point([p[0]+dl/n*half,p[1]-da/n*half])}
    }):null)
    return [0,1].map(end=>{
      const ji=survey?.endJunctions?.[edge]?.[end]??-1
      if(ji<0||pts.length<2) return null
      const p=pts[end?pts.length-1:0],q=pts[end?pts.length-2:1],da=(p[0]-q[0])*(end?1:-1),dl=(p[1]-q[1])*(end?1:-1),n=Math.hypot(da,dl)||1
      const half=halfAt(p),pa=-dl/n*half,pl=da/n*half
      const pair:[P2,P2]=[[p[0]+pa,p[1]+pl],[p[0]-pa,p[1]-pl]]
      const at=sourceCuts.get(ji)??[];at.push(pair);sourceCuts.set(ji,at)
      return pair.map(point) as [[number,number],[number,number]]
    })
  })
  const polygon=(row:readonly P2[],ji:number)=>row.map(p=>{
    let best=.3,at=p
    for(const pair of sourceCuts.get(ji)??[]) for(const q of pair) {
      const distance=Math.hypot(q[0]-p[0],q[1]-p[1])
      if(distance<best) {best=distance;at=q}
    }
    return point(at)
  })
  const distanceOnMappedEdge=(edge:number,s:number)=>{
    const r=graph.edges[edge],h=r.length%2?3:2
    let oldS=0,newS=0
    for(let i=h+2;i+1<r.length;i+=2) {
      const a=r[i-2]/10,l=r[i-1]/10,b=r[i]/10,q=r[i+1]/10,length=Math.hypot(b-a,q-l)
      const n=Math.max(1,Math.ceil(length/4))
      let before=mapping.fromSourceAL(a,l)
      for(let k=1;k<=n;k++) {
        const t=k/n,p=mapping.fromSourceAL(a+(b-a)*t,l+(q-l)*t),step=Math.hypot(p.along-before.along,p.left-before.left),end=oldS+length/n
        if(s<=end) return newS+step*Math.max(0,(s-oldS)/(length/n||1))
        oldS=end;newS+=step;before=p
      }
    }
    return newS+Math.max(0,s-oldS)
  }
  const result:SerializedRoadGraph={...graph,
    edges:mappedEdges,
    junctions:graph.junctions.map(r=>mapFlat(r,2,.1,mapping,true)),
    crossings:graph.crossings.map(marker),portals:graph.portals.map(marker),
    bridges:graph.bridges.map(r=>[...r.slice(0,3),...r.slice(3).map(d=>distanceOnMappedEdge(r[0],d/10)*10)]),
    surfaceSurvey:survey?{...survey,railDatum:survey.railDatum.map(elevation),rigidDatum:survey.rigidDatum?.map(elevation),
      edges:survey.edges.map(r=>({...r,points:r.points.map(elevation)})),
      levelCrossings:survey.levelCrossings?.map(c=>({...c,point:point(c.point)})),
      endPoints:survey.endPoints?.map(r=>r.map(point)),cutPoints:survey.cutPoints?.map(r=>r.map(point)),cutSections,roadSections,polygons:survey.polygons?.map(polygon)}:undefined
  }
  cache.set(mapping,result)
  return result
}

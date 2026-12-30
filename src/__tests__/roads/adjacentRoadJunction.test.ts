import { expect, it } from 'vitest'
import { buildRoads, newAcc, ROAD_MARK_CODE, type StationKitData, type KitPlacer, type KitExclusion } from '../../world/stations/StationKitGeometry'
// @ts-expect-error Offline ESM road compiler.
import { buildJunctionPolygons, serializeRoadGraph } from '../../../tools/station-refs/lib/roadGraph.mjs'
// @ts-expect-error Offline ESM road compiler.
import { joinShortRoadJunctions } from '../../../tools/station-refs/lib/roadPolygonUnion.mjs'

it('keeps the short full-width connection between nearby source junctions',()=>{
  const roads=[[[0,0],[-80,0]],[[0,0],[0,80]],[[0,0],[8,0]],[[8,0],[88,0]],[[8,0],[8,-80]],[[25,25],[45,25],[45,45],[25,45],[25,25]],[[25,25],[25,-30]]].map((pts,id)=>({id,osmId:100+id,pts,cls:'residential',halfWidthM:1.6,bridge:false,tunnel:false,layer:0,oneway:0,lanes:1}))
  const compiled=joinShortRoadJunctions(buildJunctionPolygons(roads,[],{surveyedForks:true}))
  const graph=serializeRoadGraph({...compiled,bridges:[],portals:[],dualCarriageways:[]},{railDatum:[[-80,0,0],[88,0,0]],railAboveGroundM:0,ways:roads.map(r=>({osmId:r.osmId,points:r.pts.map(([x,z])=>[x,z,1+x*.025])}))})
  const kit:StationKitData={v:1,id:'nearby-road-junctions',name:'',attribution:'',license:'',travelBearingDeg:0,platformSideInGame:'left',tileM:100,station:null,canopies:[],a:[],b:[],c:[],d:[],roads:[],rails:[],tram:[],skyline:{far:[],outer:[],terrain:[]}}
  const placer:KitPlacer={fx:1,fz:0,lx:0,lz:1,track:(x,z)=>[x,z+100],line:s=>({x:s,z:-100,lx:0,lz:1,y:0}),railY:()=>0,ground:()=>({low:-2,mid:-2,high:-2})}
  const ex:KitExclusion={trackMinLeft:0,trackMaxLeft:0,trackEndAlong:Infinity,boxes:[],rails:[],ballast:[]}
  const acc=newAcc(),run=buildRoads(kit,placer,ex,acc,1000,{roadGraph:graph})
  while(!run.next().done) { /* Include the connecting strip and both junctions. */ }
  const probes=[] as [number,number][]
  for(let x=-1;x<=9;x+=.1) for(const z of [-1.5,0,1.5]) probes.push([x,z])
  probes.push([35,25],[45,35],[35,45],[25,35])
  for(const [x,z] of probes) {
    const heights=[] as number[]
    for(let i=0;i<acc.idx.length;i+=3) {
      const ids=acc.idx.slice(i,i+3),code=acc.tint[ids[0]*4+3]*255
      if(code<ROAD_MARK_CODE-.01||code>ROAD_MARK_CODE+10.01) continue
      const [a,b,c]=ids.map(j=>acc.pos.slice(j*3,j*3+3)),d=(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2])
      if(Math.abs(d)<1e-9) continue
      const u=((b[2]-c[2])*(x-c[0])+(c[0]-b[0])*(z-c[2]))/d,v=((c[2]-a[2])*(x-c[0])+(a[0]-c[0])*(z-c[2]))/d
      if(Math.min(u,v,1-u-v)>=-1e-7) heights.push(a[1]*u+b[1]*v+c[1]*(1-u-v))
    }
    expect(heights.length).toBeGreaterThan(0)
    expect(Math.max(...heights)-Math.min(...heights)).toBeLessThan(.002)
  }
})

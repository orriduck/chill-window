import { expect, it } from 'vitest'
import { buildRoads, newAcc, ROAD_MARK_CODE, type StationKitData, type KitPlacer, type KitExclusion } from '../../world/stations/StationKitGeometry'
// @ts-expect-error Offline ESM road compiler.
import { buildJunctionPolygons, serializeRoadGraph } from '../../../tools/station-refs/lib/roadGraph.mjs'
// @ts-expect-error Offline ESM road compiler.
import { joinShortRoadJunctions } from '../../../tools/station-refs/lib/roadPolygonUnion.mjs'

it('keeps the interior of a sloping compound junction drivable as well as meeting its road ports',()=>{
  // Henri-Bourassa's source arm shape, translated into a small local fixture.
  const axes=[[[0,0],[-6.6,-27.7],[-7,-42.5],[5.7,-134.5]],[[39.5,147],[0,0]],[[0,0],[10.6,-2.4]],[[3.2,-45],[3.1,-31.3],[10.6,-2.4]],[[10.6,-2.4],[30.3,-4.8]]]
  const roads=axes.map((pts,id)=>({id,osmId:id+100,pts,cls:id<2?'primary':'residential',halfWidthM:id<2?6.5:3,bridge:false,tunnel:false,layer:0,oneway:0,lanes:id<2?4:2}))
  const compiled=joinShortRoadJunctions(buildJunctionPolygons(roads,[],{surveyedForks:true}))
  const graph=serializeRoadGraph({...compiled,bridges:[],portals:[],dualCarriageways:[]},{railDatum:[[-80,0,0],[88,0,0]],railAboveGroundM:0,ways:roads.map(r=>({osmId:r.osmId,points:r.pts.map(([x,z])=>[x,z,5+x*.06+z*.02])}))})
  const kit:StationKitData={v:1,id:'compound-road-grade',name:'',attribution:'',license:'',travelBearingDeg:0,platformSideInGame:'left',tileM:100,station:null,canopies:[],a:[],b:[],c:[],d:[],roads:[],rails:[],tram:[],skyline:{far:[],outer:[],terrain:[]}}
  const placer:KitPlacer={fx:1,fz:0,lx:0,lz:1,track:(x,z)=>[x,z+300],line:s=>({x:s,z:-300,lx:0,lz:1,y:0}),railY:()=>0,ground:()=>({low:-2,mid:-2,high:-2})}
  const ex:KitExclusion={trackMinLeft:0,trackMaxLeft:0,trackEndAlong:Infinity,boxes:[],rails:[],ballast:[]}
  const acc=newAcc(),run=buildRoads(kit,placer,ex,acc,1000,{roadGraph:graph})
  while(!run.next().done) { /* Check the actual interior faces, not stored normals. */ }
  let count=0
  for(let i=0;i<acc.idx.length;i+=3) {
    const ids=acc.idx.slice(i,i+3),code=acc.tint[ids[0]*4+3]*255
    if(code<ROAD_MARK_CODE-.01||code>ROAD_MARK_CODE+10.01||acc.tint[ids[0]*4+2]!==1) continue
    const [a,b,c]=ids.map(j=>acc.pos.slice(j*3,j*3+3)),dx=b[0]-a[0],dz=b[2]-a[2],ex=c[0]-a[0],ez=c[2]-a[2],d=dx*ez-ex*dz
    if(Math.abs(d)<1e-8) continue
    const gx=((b[1]-a[1])*ez-(c[1]-a[1])*dz)/d,gz=(dx*(c[1]-a[1])-ex*(b[1]-a[1]))/d
    expect(Math.hypot(gx,gz)).toBeLessThanOrEqual(.08001)
    count++
  }
  expect(count).toBeGreaterThan(5)
})

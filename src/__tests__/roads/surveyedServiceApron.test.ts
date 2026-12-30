import { expect, it } from 'vitest'
import { buildRoads, newAcc, ROAD_MARK_CODE, type StationKitData, type KitPlacer, type KitExclusion, type SerializedRoadGraph } from '../../world/stations/StationKitGeometry'

it('carries the connected road surface across its turnaround instead of sampling a terrain bowl',()=>{
  const kit:StationKitData={v:1,id:'surveyed-service-apron',name:'',attribution:'',license:'',travelBearingDeg:0,platformSideInGame:'left',tileM:100,station:null,canopies:[],a:[],b:[],c:[],d:[],roads:[],rails:[],tram:[],skyline:{far:[],outer:[],terrain:[]}}
  const placer:KitPlacer={fx:1,fz:0,lx:0,lz:1,track:(x,z)=>[x,z+100],line:s=>({x:s,z:-100,lx:0,lz:1,y:0}),railY:()=>0,ground:(x,z)=>{const y=Math.max(-2,1-.28*Math.hypot(x-100,z-50));return {low:y,mid:y,high:y}}}
  const ex:KitExclusion={trackMinLeft:0,trackMaxLeft:0,trackEndAlong:Infinity,boxes:[],rails:[],ballast:[]}
  const graph:SerializedRoadGraph={v:1,edges:[[9,0,20,0,500,1000,500]],junctions:[],crossings:[],bridges:[],duals:[],portals:[],surfaceSurvey:{railAboveGroundM:0,railDatum:[[0,50,0],[100,50,0]],edges:[{edge:0,points:[[0,50,1],[100,50,1]]}],endKeys:[[null,null]],endPoints:[[[0,50],[100,50]]]}}
  const acc=newAcc(),run=buildRoads(kit,placer,ex,acc,1000,{roadGraph:graph})
  while(!run.next().done) { /* Include the road's full service turnaround. */ }
  const heights=[] as number[]
  for(let i=0;i<acc.pos.length/3;i++) if(Math.abs(acc.tint[i*4+3]*255-ROAD_MARK_CODE-9)<.01&&acc.tint[i*4+2]===1&&acc.pos[i*3]>90) heights.push(acc.pos[i*3+1])
  expect(heights.length).toBeGreaterThan(10)
  expect(Math.max(...heights)-Math.min(...heights)).toBeLessThan(.002)
  expect(Math.min(...heights)).toBeGreaterThan(1)
})

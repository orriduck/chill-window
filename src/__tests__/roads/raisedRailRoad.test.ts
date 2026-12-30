import {expect,it} from 'vitest'
import {buildRoads,newAcc,ROAD_MARK_CODE,type StationKitData,type KitPlacer,type KitExclusion,type SerializedRoadGraph} from '../../world/stations/StationKitGeometry'

it('keeps a surveyed street paved under a pair of elevated mapped tracks',()=>{
  const kit:StationKitData={v:1,id:'raised-rail-road',name:'',attribution:'',license:'',travelBearingDeg:0,platformSideInGame:'left',tileM:100,station:null,canopies:[],a:[],b:[],c:[],d:[],roads:[],rails:[[-1000,-80,0,-80],[-1000,80,0,80]],railGuide:[[-100,0,-100],[0,0,0]],sourceFrame:1,skyline:{far:[],outer:[],terrain:[]}}
  const placer:KitPlacer={fx:1,fz:0,lx:0,lz:1,track:(x,z)=>[x,z],line:s=>({x:s,z:0,lx:0,lz:1,y:10}),railY:()=>10,ground:()=>({low:9,mid:10,high:10})}
  const ex:KitExclusion={trackMinLeft:0,trackMaxLeft:0,trackEndAlong:0,boxes:[],rails:[],ballast:[]}
  const graph:SerializedRoadGraph={v:1,edges:[[6,0,33,-400,-200,-400,200]],junctions:[],crossings:[],bridges:[],duals:[],portals:[],surfaceSurvey:{railAboveGroundM:0,railDatum:[[0,0,10]],rigidDatum:[[0,0,10]],edges:[{edge:0,points:[[-40,-20,0],[-40,20,0]]}]}}
  const acc=newAcc()
  for(const _ of buildRoads(kit,placer,ex,acc,1000,{roadGraph:graph})) void _
  for(const z of [-8,-4,0,4,8]) {
    let found=false
    for(let i=0;i<acc.idx.length;i+=3) {
      const ids=acc.idx.slice(i,i+3),code=acc.tint[ids[0]*4+3]*255
      if(code<ROAD_MARK_CODE-.01||code>ROAD_MARK_CODE+10.01) continue
      const [a,b,c]=ids.map(j=>acc.pos.slice(j*3,j*3+3)),d=(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2])
      if(Math.abs(d)<1e-9) continue
      const u=((b[2]-c[2])*(-40-c[0])+(c[0]-b[0])*(z-c[2]))/d,v=((c[2]-a[2])*(-40-c[0])+(a[0]-c[0])*(z-c[2]))/d
      if(Math.min(u,v,1-u-v)>=-1e-7) {expect(a[1]*u+b[1]*v+c[1]*(1-u-v)).toBeCloseTo(.02,6);found=true}
    }
    expect(found,`road at ${z}`).toBe(true)
  }
})

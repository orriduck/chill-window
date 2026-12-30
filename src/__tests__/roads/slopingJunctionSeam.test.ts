import { expect, it } from 'vitest'
import { buildRoads, newAcc, ROAD_MARK_CODE, type StationKitData, type KitPlacer, type KitExclusion, type SerializedRoadGraph } from '../../world/stations/StationKitGeometry'

it('meets the actual sloping arm cuts without adding another paving lift at a surveyed junction',()=>{
  const kit:StationKitData={v:1,id:'sloping-junction',name:'',attribution:'',license:'',travelBearingDeg:0,platformSideInGame:'left',tileM:100,station:null,canopies:[],a:[],b:[],c:[],d:[],roads:[],rails:[],tram:[],skyline:{far:[],outer:[],terrain:[]}}
  const placer:KitPlacer={fx:1,fz:0,lx:0,lz:1,track:(x,z)=>[x,z],line:s=>({x:s,z:0,lx:0,lz:1,y:0}),railY:()=>0,ground:()=>({low:-10,mid:-10,high:-10})}
  const ex:KitExclusion={trackMinLeft:0,trackMaxLeft:0,trackEndAlong:Infinity,boxes:[],rails:[],ballast:[]}
  const graph:SerializedRoadGraph={v:1,edges:[[4,0,20,-1000,0,-40,0],[4,0,20,40,0,1000,0],[4,0,20,0,40,0,1000]],junctions:[[4,0,-40,-20,-40,20,-20,20,-20,40,20,40,20,20,40,20,40,-20]],crossings:[],bridges:[],duals:[],portals:[],surfaceSurvey:{railAboveGroundM:0,railDatum:[[-100,0,0],[100,0,0]],edges:[{edge:0,points:[[-100,0,-5.7],[0,0,.3]]},{edge:1,points:[[0,0,.3],[100,0,6.3]]},{edge:2,points:[[0,0,.3],[0,100,1.3]]}],endKeys:[['a','join'],['join','b'],['join','c']],endPoints:[[[-100,0],[0,0]],[[0,0],[100,0]],[[0,0],[0,100]]]}}
  const acc=newAcc(),run=buildRoads(kit,placer,ex,acc,1000,{roadGraph:graph})
  while(!run.next().done) { /* Real paved triangles, including the junction. */ }
  for(const [x,z] of [[-4,0],[4,0],[0,4]]) {
    const heights:number[]=[]
    for(let i=0;i<acc.idx.length;i+=3) {
      const ids=acc.idx.slice(i,i+3)
      if(Math.abs(acc.tint[ids[0]*4+3]*255-ROAD_MARK_CODE-4)>.01) continue
      const [a,b,c]=ids.map(j=>acc.pos.slice(j*3,j*3+3)),d=(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2])
      if(Math.abs(d)<1e-9) continue
      const u=((b[2]-c[2])*(x-c[0])+(c[0]-b[0])*(z-c[2]))/d,v=((c[2]-a[2])*(x-c[0])+(a[0]-c[0])*(z-c[2]))/d
      if(Math.min(u,v,1-u-v)>=-1e-7) heights.push(a[1]*u+b[1]*v+c[1]*(1-u-v))
    }
    expect(heights.length).toBeGreaterThanOrEqual(2)
    expect(Math.max(...heights)-Math.min(...heights)).toBeLessThan(.002)
  }
})

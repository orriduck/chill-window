import { expect, it } from 'vitest'
// @ts-expect-error Offline source road compiler.
import {compileRoadGraph,serializeRoadGraph} from '../../../tools/station-refs/lib/roadGraph.mjs'
import { buildRoads, newAcc, ROAD_MARK_CODE, type StationKitData, type KitPlacer, type KitExclusion, type SerializedRoadGraph } from '../../world/stations/StationKitGeometry'

it('joins a bend across a lane-width change with continuous pavement and a supported gradual widening',()=>{
  const kit:StationKitData={v:1,id:'width-transition',name:'',attribution:'',license:'',travelBearingDeg:0,platformSideInGame:'left',tileM:100,station:null,canopies:[],a:[],b:[],c:[],d:[],roads:[],rails:[],tram:[],skyline:{far:[],outer:[],terrain:[]}}
  const placer:KitPlacer={fx:1,fz:0,lx:0,lz:1,track:(x,z)=>[x,z+100],line:s=>({x:s,z:-100,lx:0,lz:1,y:0}),railY:()=>0,ground:()=>({low:-2,mid:-2,high:-2})}
  const ex:KitExclusion={trackMinLeft:0,trackMaxLeft:0,trackEndAlong:Infinity,boxes:[],rails:[],ballast:[]}
  const graph:SerializedRoadGraph={v:1,edges:[[4,0,33,-800,0,0,0],[4,0,65,0,0,800,80]],junctions:[],crossings:[],bridges:[],duals:[],portals:[],surfaceSurvey:{railAboveGroundM:0,railDatum:[[-80,0,0],[80,8,0]],edges:[{edge:0,points:[[-80,0,1],[0,0,1]]},{edge:1,points:[[0,0,1],[80,8,1]]}],endKeys:[['a','join'],['join','b']],endPoints:[[[-80,0],[0,0]],[[0,0],[80,8]]]}}
  const acc=newAcc(),run=buildRoads(kit,placer,ex,acc,1000,{roadGraph:graph})
  while(!run.next().done) { /* Real pavement, fascia, soffits and bearings. */ }
  const pavement=[] as number[][][]
  for(let i=0;i<acc.idx.length;i+=3) {
    const ids=acc.idx.slice(i,i+3)
    if(Math.abs(acc.tint[ids[0]*4+3]*255-ROAD_MARK_CODE-4)<.01) pavement.push(ids.map(j=>acc.pos.slice(j*3,j*3+3)))
  }
  const covered=(x:number,z:number)=>pavement.some(([a,b,c])=>{
    const d=(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2])
    if(Math.abs(d)<1e-9) return false
    const u=((b[2]-c[2])*(x-c[0])+(c[0]-b[0])*(z-c[2]))/d,v=((c[2]-a[2])*(x-c[0])+(a[0]-c[0])*(z-c[2]))/d
    return Math.min(u,v,1-u-v)>=-1e-7
  })
  for(const x of [-1,0,1]) for(let z=-3.2;z<=3.2;z+=.1) expect(covered(x,z)).toBe(true)
  expect(covered(50,5+6.3)).toBe(true)
  expect(covered(50,5-6.3)).toBe(true)
  expect(covered(1,6)).toBe(false)
  const sections=new Map<number,number>()
  for(const tri of pavement) for(const p of tri) {
    if(p[0]>0&&p[0]<45) {
      const along=(p[0]+p[2]*.1)/Math.hypot(1,.1),half=Math.abs(p[2]-p[0]*.1)/Math.hypot(1,.1)
      sections.set(Math.round(along*100),Math.max(half,sections.get(Math.round(along*100))??0))
    }
  }
  const widths=[...sections].sort((a,b)=>a[0]-b[0])
  for(let i=1;i<widths.length;i++) {
    const run=(widths[i][0]-widths[i-1][0])/100
    expect(Math.abs(widths[i][1]-widths[i-1][1])/run).toBeLessThan(.125)
  }
})


it('carries a source lane ending across the whole bridge instead of only tapering its last metres',()=>{
  const points=[[-300,100],[-250,100],[-200,100],[-150,100],[-100,100]]
  const compiled=compileRoadGraph({ways:[{osmId:1,cls:'primary',lanes:2,oneway:1,pts:points}],sourceGeometry:{ways:[{osmId:1,points,tags:{placement:'transition','width:lanes:end':'|0'}}]}},{surveyedForks:true})
  const graph=serializeRoadGraph(compiled,{railDatum:[[-300,0,0],[-100,0,0]],railAboveGroundM:0,ways:[{osmId:1,points:points.map(([a,l])=>[a,l,1])}]})
  const kit:StationKitData={v:1,id:'quebec-city',sourceFrame:1,railGuide:[[-1000,0,-1000],[0,0,0]],name:'',attribution:'',license:'',travelBearingDeg:0,platformSideInGame:'left',tileM:100,station:null,canopies:[],a:[],b:[],c:[],d:[],roads:[],rails:[],skyline:{far:[],outer:[],terrain:[]}}
  const placer:KitPlacer={fx:1,fz:0,lx:0,lz:-1,track:(x,z)=>[x,200+z],line:s=>({x:s,z:0,lx:0,lz:-1,y:0}),railY:()=>0,ground:()=>({low:-2,mid:-2,high:-2})}
  const ex:KitExclusion={trackMinLeft:0,trackMaxLeft:0,trackEndAlong:Infinity,boxes:[],rails:[],ballast:[]},acc=newAcc()
  for(const _ of buildRoads(kit,placer,ex,acc,1000,{roadGraph:graph})) void _
  const pavement:number[][][]=[]
  for(let i=0;i<acc.idx.length;i+=3) {
    const ids=acc.idx.slice(i,i+3),code=acc.tint[ids[0]*4+3]*255
    if(code>=ROAD_MARK_CODE-.01&&code<=ROAD_MARK_CODE+10.01) pavement.push(ids.map(j=>acc.pos.slice(j*3,j*3+3)))
  }
  const covered=(x:number,z:number)=>pavement.some(([a,b,c])=>{
    const d=(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2])
    if(Math.abs(d)<1e-9) return false
    const u=((b[2]-c[2])*(x-c[0])+(c[0]-b[0])*(z-c[2]))/d,v=((c[2]-a[2])*(x-c[0])+(a[0]-c[0])*(z-c[2]))/d
    return Math.min(u,v,1-u-v)>=-1e-7
  })
  const nominal=compiled.edges[0].halfWidthM
  for(const x of [-250,-200,-150]) for(const sign of [-1,1]) {
    const half=nominal*(1-(x+300)/400)
    expect(covered(x,-100+sign*(half-.02))).toBe(true)
    expect(covered(x,-100+sign*(half+.02))).toBe(false)
  }
})

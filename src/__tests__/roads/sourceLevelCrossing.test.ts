import {expect,it} from 'vitest'
import {buildRoads,buildRails,newAcc,ROAD_MARK_CODE,type StationKitData,type KitPlacer,type KitExclusion,type SerializedRoadGraph} from '../../world/stations/StationKitGeometry'
import {GAUGE_HALF_M} from '../../world/trackSection'

it('carries a mapped service road over the final rail heads with continuous approaches and open flange channels',()=>{
  const kit:StationKitData={v:1,id:'source-crossing',name:'',attribution:'',license:'',travelBearingDeg:0,platformSideInGame:'left',tileM:100,station:null,canopies:[],a:[],b:[],c:[],d:[],roads:[],rails:[[0,700,0,1000,0,1300]],skyline:{far:[],outer:[],terrain:[]}}
  const placer:KitPlacer={fx:1,fz:0,lx:0,lz:1,track:(x,z)=>[x,z],line:s=>({x:s,z:0,lx:0,lz:1,y:0}),railY:()=>0,ground:(_x,z)=>{const y=-2+(z-100)*.035;return {low:y,mid:y,high:y}}}
  const ex:KitExclusion={trackMinLeft:0,trackMaxLeft:0,trackEndAlong:Infinity,boxes:[],rails:[],ballast:[]}
  const graph:SerializedRoadGraph={v:1,edges:[[6,32,22,-400,800,0,1000,400,1200]],junctions:[],crossings:[],bridges:[],duals:[],portals:[],surfaceSurvey:{railAboveGroundM:0,railDatum:[[0,0,0]],rigidDatum:[[0,0,0]],edges:[{edge:0,points:Array.from({length:41},(_,i)=>{const x=-40+i*2;return [x,100+x*.5,-2]})}],levelCrossings:[{node:1,point:[0,100],railRow:0,railWay:2,edges:[0]}]}}
  const road=newAcc(),bed=newAcc(),steel=newAcc()
  for(const _ of buildRoads(kit,placer,ex,road,1000,{roadGraph:graph})) void _
  for(const _ of buildRails(kit,placer,ex,bed,1000,undefined,undefined,{rail3dAcc:steel})) void _
  const hits=(acc:typeof road,x:number,z:number,accept:(code:number)=>boolean)=>{
    const ys:number[]=[]
    for(let i=0;i<acc.idx.length;i+=3) {
      const ids=acc.idx.slice(i,i+3),code=acc.tint[ids[0]*4+3]*255
      if(!accept(code)||acc.nrm[ids[0]*3+1]<.8) continue
      const [a,b,c]=ids.map(j=>acc.pos.slice(j*3,j*3+3)),d=(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2])
      if(Math.abs(d)<1e-9) continue
      const u=((b[2]-c[2])*(x-c[0])+(c[0]-b[0])*(z-c[2]))/d,v=((c[2]-a[2])*(x-c[0])+(a[0]-c[0])*(z-c[2]))/d
      if(Math.min(u,v,1-u-v)>=-1e-7) ys.push(a[1]*u+b[1]*v+c[1]*(1-u-v))
    }
    return ys
  }
  const asphalt=(code:number)=>code>=ROAD_MARK_CODE-.01&&code<=ROAD_MARK_CODE+10.01
  for(const z of [98,100,102]) {
    const top=Math.max(...hits(steel,GAUGE_HALF_M,z,c=>Math.abs(c-9)<.01))
    for(const x of [-.8,0,.8]) expect(Math.max(...hits(road,x,z,asphalt))).toBeCloseTo(top-.005,3)
    for(const sign of [-1,1]) for(const offset of [GAUGE_HALF_M,GAUGE_HALF_M-.06]) expect(hits(road,sign*offset,z,asphalt)).toHaveLength(0)
  }
  for(let x=-35;x<=35;x+=.25) if(Math.abs(x)>1) for(const offset of [-2,0,2]) expect(hits(road,x,100+x*.5+offset,asphalt).length,`${x}/${offset}`).toBeGreaterThan(0)
})

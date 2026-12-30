import {expect,it} from 'vitest'
import {buildRoads,newAcc,ROAD_MARK_CODE,type StationKitData,type KitPlacer,type KitExclusion} from '../../world/stations/StationKitGeometry'

it('keeps a street beyond the buffers paved while retaining the real running bed exclusion',()=>{
  const kit:StationKitData={v:1,id:'finite-running-bed',name:'',attribution:'',license:'',travelBearingDeg:0,platformSideInGame:'left',tileM:100,station:null,canopies:[],a:[],b:[],c:[],d:[],roads:[],rails:[],skyline:{far:[],outer:[],terrain:[]}}
  const placer:KitPlacer={fx:1,fz:0,lx:0,lz:1,track:(x,z)=>[Math.min(0,x),z],runningDistance:(x,z)=>Math.hypot(Math.max(0,x),z),line:s=>({x:s,z:0,lx:0,lz:1,y:0}),ground:()=>({low:-1,mid:-1,high:-1})}
  const ex:KitExclusion={trackMinLeft:-4.5,trackMaxLeft:4.5,trackEndAlong:0,boxes:[],rails:[],ballast:[{along0:-1000,along1:1,left0:-4.5,left1:4.5}]}
  const graph={v:1 as const,edges:[[6,0,33,1000,-200,1000,200],[6,0,33,-200,-200,-200,200]],junctions:[],crossings:[],bridges:[],duals:[],portals:[]}
  const acc=newAcc()
  for(const _ of buildRoads(kit,placer,ex,acc,1000,{roadGraph:graph})) void _
  const paved=(x:number,z:number)=>{
    for(let i=0;i<acc.idx.length;i+=3) {
      const ids=acc.idx.slice(i,i+3),code=acc.tint[ids[0]*4+3]*255
      if(code<ROAD_MARK_CODE-.01||code>ROAD_MARK_CODE+10.01) continue
      const [a,b,c]=ids.map(j=>acc.pos.slice(j*3,j*3+3)),d=(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2])
      if(Math.abs(d)<1e-9) continue
      const u=((b[2]-c[2])*(x-c[0])+(c[0]-b[0])*(z-c[2]))/d,v=((c[2]-a[2])*(x-c[0])+(a[0]-c[0])*(z-c[2]))/d
      if(Math.min(u,v,1-u-v)>=-1e-7) return true
    }
    return false
  }
  expect(paved(100,0)).toBe(true)
  expect(paved(-20,0)).toBe(false)
})

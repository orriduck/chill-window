import {expect,it} from 'vitest'
import {buildRoads,newAcc,ROAD_MARK_CODE,type StationKitData,type KitPlacer,type KitExclusion} from '../../world/stations/StationKitGeometry'
import {prepareStationSource} from '../../world/stations/prepareStationSource'
import {stationSourceMapping} from '../../world/stations/kitSourceMapping'
// @ts-expect-error Offline source road compiler.
import {buildJunctionPolygons,serializeRoadGraph} from '../../../tools/station-refs/lib/roadGraph.mjs'

it('keeps the complete road width connected to its junction after the common source frame bends',()=>{
  const roads=[[[0,0],[-80,0]],[[0,0],[80,0]],[[0,0],[0,80]]].map((pts,id)=>({id,osmId:100+id,pts:pts.map(([a,l])=>[a-600,l+20]),cls:'residential',halfWidthM:3.3,bridge:false,tunnel:false,layer:0,oneway:0,lanes:2}))
  const compiled=buildJunctionPolygons(roads,[],{surveyedForks:true})
  const graph=serializeRoadGraph({...compiled,bridges:[],portals:[],dualCarriageways:[]},{railDatum:[[-600,0,0]],rigidDatum:[[-600,0,0]],railAboveGroundM:0,ways:roads.map(r=>({osmId:r.osmId,points:r.pts.map(([a,l])=>[a,l,1+a*.02])}))})
  const guide=Array.from({length:101},(_,i)=>[-i*10,0,-i*10] as const)
  const radius=1200,placer:KitPlacer={fx:1,fz:0,lx:0,lz:-1,track:(x,z)=>[x,200+z],line:s=>({x:radius*Math.sin(s/radius),z:radius*(1-Math.cos(s/radius)),lx:Math.sin(s/radius),lz:-Math.cos(s/radius),y:0}),railY:()=>0,ground:()=>({low:-20,mid:-20,high:-20})}
  const kit:StationKitData={v:1,id:'quebec-city',name:'',attribution:'',license:'',travelBearingDeg:0,platformSideInGame:'left',tileM:100,station:null,canopies:[],a:[],b:[],c:[],d:[],roads:[],rails:[],railGuide:guide,skyline:{far:[],outer:[],terrain:[]}}
  for(const _ of prepareStationSource(kit,placer)) void _
  const acc=newAcc(),ex:KitExclusion={trackMinLeft:0,trackMaxLeft:0,trackEndAlong:Infinity,boxes:[],rails:[],ballast:[]}
  for(const _ of buildRoads(kit,placer,ex,acc,2000,{roadGraph:graph})) void _
  const mapping=stationSourceMapping(guide,placer.line)
  let probes=0
  for(const edge of graph.edges) {
    const [a,l]=[edge[3]/10,edge[4]/10],jointDistance=Math.hypot(a+600,l-20)
    if(jointDistance>20) continue
    const end=[edge[5]/10,edge[6]/10],da=end[0]-a,dl=end[1]-l,n=Math.hypot(da,dl)
    for(const along of [-.3,-.1,0,.1,.3]) for(const across of [-2.5,0,2.5]) {
      const p=mapping.fromSource(a+da/n*along-dl/n*across,l+dl/n*along+da/n*across),heights:number[]=[]
      for(let i=0;i<acc.idx.length;i+=3) {
        const ids=acc.idx.slice(i,i+3),code=acc.tint[ids[0]*4+3]*255
        if(code<ROAD_MARK_CODE-.01||code>ROAD_MARK_CODE+10.01) continue
        const [a,b,c]=ids.map(j=>acc.pos.slice(j*3,j*3+3)),d=(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2])
        if(Math.abs(d)<1e-9) continue
        const u=((b[2]-c[2])*(p.x-c[0])+(c[0]-b[0])*(p.z-c[2]))/d,v=((c[2]-a[2])*(p.x-c[0])+(a[0]-c[0])*(p.z-c[2]))/d
        if(Math.min(u,v,1-u-v)>=-1e-7) heights.push(a[1]*u+b[1]*v+c[1]*(1-u-v))
      }
      expect(heights.length).toBeGreaterThan(0)
      expect(Math.max(...heights)-Math.min(...heights)).toBeLessThan(.002)
      probes++
    }
  }
  expect(probes).toBeGreaterThan(30)
})

import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { loadScapes } from '../../world/legScape'
import { WorldSpline } from '../../world/WorldSpline'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { decodeStationKitTerrain, setStationKitTerrain } from '../../world/stations/stationKits'
import { setRealTrackLine } from '../../world/realTrack'
import { makePlacer } from '../../world/stations/StationSurroundings'
import { stationSourceMapping } from '../../world/stations/kitSourceMapping'
import { prepareKitSourceFrame } from '../../world/stations/StationSurroundings'
import { prepareStationRoadGraph } from '../../world/stations/prepareStationSource'
import { sampleStationKitTerrain, stationKitTerrain } from '../../world/stations/stationKits'
import { setTerrainSessionSeed, DETERMINISTIC_TERRAIN_SEED } from '../../world/TerrainPatchField'
import type { StationKitData } from '../../world/stations/StationKitGeometry'

const read=(p:string)=>JSON.parse(readFileSync(p,'utf8'))
beforeAll(async()=>{
  await loadScapes()
  const line=read('docs/landscape/stations/osm/quebec-city.line.json')
  setRealTrackLine('quebec-city',{terminus:line.terminus,inbound:line.inbound.kappa,outbound:line.outbound.kappa})
  setTerrainSessionSeed(DETERMINISTIC_TERRAIN_SEED)
  setStationKitTerrain('quebec-city',decodeStationKitTerrain(read('public/stations/quebec-city.terrain.json')))
})
afterAll(()=>{setStationKitTerrain('quebec-city',null);setRealTrackLine('quebec-city',null)})

it('keeps distinct source sidings apart through the inside curve and maps every layer back to its source',()=>{
  const kit=read('public/stations/quebec-city.json') as StationKitData
  const stop=getStationStopS(getStationIndexById('quebec-city')),spline=new WorldSpline(stop),surface=new UnifiedWorldSurface(spline)
  surface.syncActiveRingBounds({focusS:stop})
  const placer=makePlacer(spline,surface,stop,spline.sampleLocal(stop).worldPos.clone()),mapping=stationSourceMapping(kit.railGuide!,placer.line)
  // Independent ordered source controls for the collapsed freight roads.
  const pairs=[
    [[-829.6728108616675,-3.962429568233011],[-888.2606845057745,-28.157640751431877]],
    [[-908.3378281732844,61.27174007876564],[-988.4064969643118,23.646526309943823]]
  ] as const
  for(const pair of pairs) {
    const [a,b]=pair.map(p=>mapping.fromSource(p[0],p[1])),original=Math.hypot(pair[0][0]-pair[1][0],pair[0][1]-pair[1][1]),actual=Math.hypot(a.x-b.x,a.z-b.z)
    expect(actual).toBeGreaterThan(original*.9)
    expect(actual).toBeLessThan(original*1.1)
  }
  for(const [a,l] of [[-820,60],[-760,-10],[-590,-400],[-240,190],[-670,-170],[-100,20],[0,0],[-4367,-604]]) {
    const p=mapping.fromSourceAL(a,l),q=mapping.toSourceAL(p.along,p.left)
    expect(Math.hypot(q.along-a,q.left-l)).toBeLessThan(.001)
    const h=.1,x=mapping.fromSourceAL(a+h,l),z=mapping.fromSourceAL(a,l+h)
    const determinant=((x.along-p.along)*(z.left-p.left)-(x.left-p.left)*(z.along-p.along))/(h*h)
    expect(determinant).toBeGreaterThan(0)
  }
  // The river/warehouse correction at6.69 km retains its existing frame.
  expect(mapping.fromSourceAL(-4367,-604)).toEqual({along:expect.closeTo(-4367,8),left:expect.closeTo(-604,8)})
  for(const i of [40,80,120]) {
    const p=kit.railGuide![i],before=kit.railGuide![i-1],after=kit.railGuide![i+1],da=after[0]-before[0],dl=after[1]-before[1],n=Math.hypot(da,dl)
    const mapped=mapping.fromSource(p[0]+dl/n*4,p[1]-da/n*4)
    expect(placer.track(mapped.x,mapped.z)[1]).toBeCloseTo(4,1)
  }

  const source:[number,number]=[-644.044610,-43.650745],terrain=stationKitTerrain('quebec-city')!
  const height=sampleStationKitTerrain(terrain,...source),native=placer.line(-800)
  const frame={...kit,a:[],b:[],c:[],d:[],canopies:[],roads:[],e:[],ef:[],green:[],water:[],station:null,
    parking:[[source[0]*10,source[1]*10,(source[0]+5)*10,source[1]*10,(source[0]+5)*10,(source[1]+5)*10]],
    trees:[source[0]*10,source[1]*10]}
  for(const _ of prepareKitSourceFrame(frame,placer)) { /* ordinary load entry */ }
  const placed=mapping.fromSourceAL(...source)
  frame.parking[0].slice(0,2).forEach((value,i)=>expect(value).toBeCloseTo(frame.trees[i],8))
  expect(frame.parking[0][0]/10).toBeCloseTo(placed.along,8)
  expect(sampleStationKitTerrain(terrain,placed.along,placed.left)).toBeCloseTo(height,4)
  expect(placer.line(-800)).toEqual(native)
  const once=JSON.stringify(frame.parking)
  for(const _ of prepareKitSourceFrame(frame,placer)) { /* saved prepared pack */ }
  expect(JSON.stringify(frame.parking)).toBe(once)
  const road={v:1,edges:[[5,0,33,...source.map(x=>x*10),(source[0]+5)*10,source[1]*10]],junctions:[],crossings:[],bridges:[],portals:[],duals:[]}
  const prepared=prepareStationRoadGraph(road,frame,placer)
  prepared.edges[0].slice(3,5).forEach((value,i)=>expect(value).toBeCloseTo(frame.trees[i],8))
})

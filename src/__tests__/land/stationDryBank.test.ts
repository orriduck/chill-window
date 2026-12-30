import { describe, expect, it } from 'vitest'
import { sampleTerrainHeightGrid, terrainSourceWater } from '../../world/stations/terrainSourceWater'

describe('mapped dry-bank river cutting', () => {
  it('keeps the legacy cut for bed, edge uncertainty, holes outside coverage and missing source', () => {
    const shore = terrainSourceWater([[[0,0,1000,0,1000,1000,0,1000],[400,400,600,400,600,600,400,600]]], 200)
    expect(shore.kind(20,20)).toBe('bed')
    expect(shore.kind(50,50)).toBe('dry') // Mapped island.
    expect(shore.kind(-2,20)).toBe('dry')
    expect(shore.kind(-0.5,20)).toBe('unknown')
    expect(shore.kind(300,0)).toBe('unknown')
    expect(terrainSourceWater([],200).kind(0,0)).toBe('unknown')
    expect(terrainSourceWater([[[NaN,0,1,0,1,1]]],200).kind(0,0)).toBe('unknown')
  })
  it('does not lift the height grid or change other stations without a shore inventory', () => {
    const t = {n:3,cellM:150,h:Int16Array.from([0,10,20,30,40,50,60,70,80])}
    expect(sampleTerrainHeightGrid(t,0,0)).toBe(4)
    expect(sampleTerrainHeightGrid(t,-75,75)).toBe(3)
    expect(sampleTerrainHeightGrid(t,0,-75)).toBe(3.5)
  })
})

it('restores the same dry-bank footprint with actual terrain triangles and the original building slope gate', async () => {
  const fs = await import('node:fs')
  const {loadScapes} = await import('../../world/legScape')
  const {WorldSpline} = await import('../../world/WorldSpline')
  const {UnifiedWorldSurface} = await import('../../world/UnifiedWorldSurface')
  const {setRealTrackLine} = await import('../../world/realTrack')
  const {getStationStopS,getStationIndexById} = await import('../../world/GlobalRailNetwork')
  const {setStationKitTerrain,decodeStationKitTerrain,setStationKitTerrainSourceWater,stationKitTerrain,stationKitTerrainVersion} = await import('../../world/stations/stationKits')
  const {setTerrainSessionSeed,DETERMINISTIC_TERRAIN_SEED} = await import('../../world/TerrainPatchField')
  const {makePlacer,stationExclusion} = await import('../../world/stations/StationSurroundings')
  const G = await import('../../world/stations/StationKitGeometry')
  const read = (p:string) => JSON.parse(fs.readFileSync(new URL('../../../'+p,import.meta.url),'utf8'))
  await loadScapes()
  const track = read('docs/landscape/stations/osm/quebec-city.line.json')
  setRealTrackLine('quebec-city',{terminus:track.terminus,inbound:track.inbound.kappa,outbound:track.outbound.kappa})
  setTerrainSessionSeed(DETERMINISTIC_TERRAIN_SEED)
  setStationKitTerrain('quebec-city',decodeStationKitTerrain(read('public/stations/quebec-city.terrain.json')))
  const stop = getStationStopS(getStationIndexById('quebec-city')), spline = new WorldSpline(stop)
  spline.heading = -1
  const surface = new UnifiedWorldSurface(spline)
  spline.rebaseToS(stop) // Surface construction first makes its initial cache at route zero.
  surface.syncActiveRingBounds({focusS:stop-6652.251,ring0MinS:stop-8152.251,ring0MaxS:stop-5152.251})
  const anchor = spline.sampleLocal(stop).worldPos.clone(), kit = read('public/stations/quebec-city.json')
  const row = kit.e[6295]
  expect(row).toEqual([57,-616,-4364,-620,-4379,-611,-4382,-606,-4367])
  const emit = () => {
    const placer = makePlacer(spline,surface,stop,anchor), accs = new Map(), placements: import('../../world/stations/StationKitGeometry').KitPlacement[] = []
    for (const _ of G.buildRingB(kit,placer,stationExclusion('quebec-city',stop),10000,accs,placements,[row],kit.b.length+6295,'Canada')) { /* this one footprint only */ }
    return {placer,placements,accs,triangles:[...accs.values()].reduce((n,a)=>n+a.idx.length/3,0)}
  }
  const bedBefore=surface.evaluateWorldSurface(-4368,-559).height
  const before = emit(), oldLow = surface.sampleGridTriangleHeight(-4367,-604,52).y
  expect(before.placer.maxSlope).toBe(0.36)
  expect(before.triangles).toBe(0)
  expect(oldLow).toBeCloseTo(11.7560170554,5)
  const terrain=stationKitTerrain('quebec-city')!,version=stationKitTerrainVersion(),cacheBefore=before.placer.ground(-4367,-606)
  const outsideMapping=new WeakMap([[terrain,{source:true}]])
  expect(setStationKitTerrainSourceWater('quebec-city',kit.water,kit.rM)).toBe(true)
  expect(stationKitTerrain('quebec-city')).toBe(terrain)
  expect(outsideMapping.get(stationKitTerrain('quebec-city')!)).toEqual({source:true})
  expect(stationKitTerrainVersion()).toBe(version+1)
  setStationKitTerrainSourceWater('quebec-city',kit.water,kit.rM)
  setStationKitTerrain('quebec-city',terrain)
  expect(stationKitTerrainVersion()).toBe(version+1)
  const after = emit()
  expect(after.placer.maxSlope).toBe(before.placer.maxSlope)
  expect(after.triangles).toBe(34)
  const warmed=before.placer.ground(-4367,-606),fresh=after.placer.ground(-4367,-606)
  expect(warmed.low).toBeCloseTo(fresh.low,8)
  expect(warmed.low).toBeGreaterThan(cacheBefore.low+3)
  setStationKitTerrain('quebec-city',terrain,true)
  expect(stationKitTerrainVersion()).toBe(version+2)
  expect(before.placer.ground(-4367,-606).low).toBeCloseTo(fresh.low,8)
  expect(after.placements[0].xz).toEqual([-4364,-616,-4379,-620,-4382,-611,-4367,-606])
  const gx=-4368,gz=-611,step=13,u=1/13,v=7/13
  const y00=surface.evaluateWorldSurface(gx,gz).height,y10=surface.evaluateWorldSurface(gx+step,gz).height,y01=surface.evaluateWorldSurface(gx,gz+step).height
  const actualTriangleY=y00+(y10-y00)*u+(y01-y00)*v
  expect(surface.sampleGridTriangleHeight(-4367,-604,52).y).toBeCloseTo(actualTriangleY,10)
  expect(actualTriangleY).toBeGreaterThan(oldLow+2)
  expect(surface.evaluateWorldSurface(-4368,-559).height).toBeCloseTo(bedBefore,10)
  expect(surface.sampleGridTriangleHeight(-4368,-559,52).y).toBeCloseTo(bedBefore,5)
  expect(surface.sampleGridTriangleHeight(-4368,-559,32).y).toBeLessThan(surface.riverNear(-4368,-559)!.y-1)
  setStationKitTerrain('quebec-city',null)
},60000)

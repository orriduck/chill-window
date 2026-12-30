import { expect, it } from 'vitest'
import { registeredRoadSurfaces } from '../../world/stations/roadSurfaceSurvey'
import type { KitPlacer } from '../../world/stations/StationKitGeometry'

it('retains a surveyed open-cut rise when a same-level approach fallback samples the high rim', () => {
  const placer: KitPlacer = { fx:0,fz:1,lx:1,lz:0,ground:()=>({low:10,mid:10,high:10}),track:(x,z)=>[z,x],line:s=>({x:0,z:s,lx:1,lz:0,y:0}),railY:()=>0 }
  const surfaces=registeredRoadSurfaces({railAboveGroundM:0,railDatum:[[0,0,0],[100,0,-5]],rigidDatum:[[0,0,0],[50,0,0]],edges:[{edge:0,points:[[0,0,0],[100,0,6]]}],endKeys:[['portal','join'],['join','street']]},placer,[[[0,0],[100,0]],[[100,0],[200,0]]],[],[],{halfWidths:[4,4],bridges:[false,false],railFloor:()=>null,fallbackHeight:()=>10})
  expect(surfaces.edges.get(0)!(0,100)).toBeCloseTo(0,6)
  expect(surfaces.edges.get(0)!(100,100)).toBeCloseTo(6,6)
  expect(surfaces.edges.get(1)!(0,100)).toBeCloseTo(6,6)
  expect(surfaces.edges.get(1)!(100,100)).toBeCloseTo(10,6)
})

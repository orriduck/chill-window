import { expect, it } from 'vitest'
import { newAcc, pushVert, ROAD_MARK_CODE } from '../../world/stations/StationKitGeometry'
import { roadSupportLayout, type RoadSupport } from '../../world/stations/roadSupportLayout'

it('keeps each bridge bearing under its deck while clearing the whole sloping lower road and adjacent railway', () => {
  const acc = newAcc()
  const surface = (x0:number,x1:number,z0:number,z1:number,height:(x:number,z:number)=>number) => {
    const ids = [[x0,z0],[x1,z0],[x1,z1],[x0,z1]].map(([x,z]) => pushVert(acc,x,height(x,z),z,0,1,0,[.4,0,0],ROAD_MARK_CODE,0,0))
    acc.idx.push(ids[0],ids[2],ids[1],ids[0],ids[3],ids[2])
  }
  surface(-2,12,-2,2,()=>10)
  const soffit=[[-2,-2],[12,-2],[12,2],[-2,2]].map(([x,z])=>pushVert(acc,x,9.46+z*.02,z,0,-1,0,[.5,.5,.5],0,0,0))
  acc.idx.push(soffit[0],soffit[1],soffit[2],soffit[0],soffit[2],soffit[3])
  surface(-2,.3,-10,10,(_x,z)=>3+z*.08)
  const support = (x:number,z=0):RoadSupport => ({x,z,ux:1,uz:0,half:.38,foot:0,head:9.5,depth:.5})
  const result = roadSupportLayout(acc,[{candidates:[support(.6),support(5)],refineCandidates:function*(){yield support(8)},colour:[.5,.5,.5]}],ROAD_MARK_CODE,x=>Math.abs(x-5)<1)
  expect(result).toHaveLength(1)
  expect(result[0].support.x).toBe(8)
  expect(result[0].support.bearing!.flat().every(p=>Math.abs(p[1]-9.46-p[2]*.02)<1e-6)).toBe(true)
  expect(result[0].support.head).toBeCloseTo(9.46-.38*.02,6)
  // A partially unsupported foot is not a valid substitute for a bearing.
  expect(()=>roadSupportLayout(acc,[{candidates:[support(12)],colour:[.5,.5,.5]}],ROAD_MARK_CODE,()=>false)).toThrow('No supported pier position')
})

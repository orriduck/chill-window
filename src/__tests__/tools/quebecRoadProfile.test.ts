import { expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
// @ts-expect-error Offline ESM source-data generator.
import { retargetDeckProfile } from '../../../tools/station-refs/quebec/heightProfiles.mjs'

it('keeps a highway ramp continuous when its source runs toward decreasing lateral coordinates', () => {
  const points = [[0, 100, 0], [10, 50, 40], [20, 0, 68], [30, -50, 40], [40, -100, 0]]
  const raised = retargetDeckProfile(points, 2, 2, 2, 0.1, 9.2)
  expect(raised.map((p: number[]) => p[2])).toEqual([0, 52, 92, 52, 0])
  expect(retargetDeckProfile([...points].reverse(), 2, 2, 2, 0.1, 9.2)).toEqual([...raised].reverse())
})

it('retains qualified bank-approach observations at their exact source chainage instead of rounding them to a five-metre grid',()=>{
  const read=(name:string)=>JSON.parse(readFileSync(`docs/landscape/stations/road-heights/${name}.json`,'utf8'))
  const profiles=read('quebec-city'),controls=read('quebec-city-controls')
  const observations=controls.observations.filter((p:{method:string})=>p.method.includes('exact original source chainage'))
  expect(observations).toHaveLength(23)
  for(const q of observations) {
    const way=profiles.ways.find((w:{osmId:number})=>w.osmId===q.osmId)
    expect(way,`${q.osmId} retained surface`).toBeDefined()
    const point=way.points.reduce((a:number[],b:number[])=>Math.hypot(a[0]-q.along,a[1]-q.left)<Math.hypot(b[0]-q.along,b[1]-q.left)?a:b)
    expect(Math.hypot(point[0]-q.along,point[1]-q.left)).toBeLessThan(.002)
    expect(Math.abs(point[2]-q.surfaceZ)).toBeLessThan(.001)
  }
})

import { expect, it } from 'vitest'
// @ts-expect-error Offline ESM road compiler.
import { buildJunctionPolygons } from '../../../tools/station-refs/lib/roadGraph.mjs'

it('trims a surveyed shallow merge to where the complete carriageways separate',()=>{
  const roads=[[[0,0],[-200,0]],[[0,0],[-200,20]],[[0,0],[200,0]]].map((pts,id)=>({id,pts,cls:'motorway',halfWidthM:6.5,bridge:true,layer:1,oneway:1,lanes:2}))
  const graph=buildJunctionPolygons(roads,[],{surveyedForks:true})
  expect(graph.edges[0].setbackStartM).toBeGreaterThan(125)
  expect(graph.edges[1].setbackStartM).toBeGreaterThan(125)
  const a=graph.edges[0].trimmedPts[0],b=graph.edges[1].trimmedPts[0]
  expect(Math.hypot(a[0]-b[0],a[1]-b[1])).toBeGreaterThan(13)
  expect(graph.junctions).toHaveLength(1)
})

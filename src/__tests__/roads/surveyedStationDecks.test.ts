import { expect, it } from 'vitest'
import { BRIDGE_SOFFIT_COLOUR, buildRoads, newAcc, rgb, ROAD_MARK_CODE, type KitExclusion, type KitPlacer, type SerializedRoadGraph, type StationKitData } from '../../world/stations/StationKitGeometry'

it('keeps both edges and the underside of a continuous bridge above a valley on one surveyed surface', () => {
  const placer: KitPlacer = {
    fx: 0, fz: 1, lx: 1, lz: 0,
    track: (x, z) => [z, x],
    ground: (x) => ({ low: x > 0 ? 6 : 0, mid: x > 0 ? 6 : 0, high: x > 0 ? 6 : 0 }),
    line: (along) => ({ x: 0, z: along, lx: 1, lz: 0, y: 0 }),
    railY: () => 0
  }
  const ex: KitExclusion = { trackMinLeft: 0, trackMaxLeft: 0, trackEndAlong: Infinity, boxes: [], rails: [], ballast: [] }
  const kit: StationKitData = { v: 1, id: 'surveyed-bridge', name: '', attribution: '', license: '', travelBearingDeg: 0, platformSideInGame: 'left', tileM: 100, station: null, canopies: [], a: [], b: [], c: [], d: [], roads: [], rails: [], tram: [], skyline: { far: [], outer: [], terrain: [] } }
  const graph: SerializedRoadGraph = {
    v: 1, edges: [[0, 5, 50, -600, 0, 600, 0]], junctions: [], crossings: [], portals: [], duals: [],
    bridges: [[0, 1, 65, 400, 800, -400, 1600]],
    surfaceSurvey: {
      railAboveGroundM: 0.4,
      railDatum: [[-100, 0, 5], [100, 0, 5]],
      edges: [{ edge: 0, points: [[-60, 0, 15], [60, 0, 15]] }]
    }
  }
  const acc = newAcc(), run = buildRoads(kit, placer, ex, acc, 1000, { roadGraph: graph })
  while (!run.next().done) { /* Build the surfaces a rider sees. */ }
  const asphalt: number[] = [], soffit: number[] = [], soffitRgb = rgb(BRIDGE_SOFFIT_COLOUR)
  for (let i = 0; i < acc.pos.length / 3; i++) {
    if (Math.abs(acc.tint[i * 4 + 3] * 255 - ROAD_MARK_CODE) < 0.01 && acc.nrm[i * 3 + 1] > 0.9) asphalt.push(acc.pos[i * 3 + 1])
    if (acc.nrm[i * 3 + 1] < -0.9 && Math.hypot(acc.tint[i * 4] - soffitRgb[0], acc.tint[i * 4 + 1] - soffitRgb[1], acc.tint[i * 4 + 2] - soffitRgb[2]) < 0.02) soffit.push(acc.pos[i * 3 + 1])
  }
  expect(asphalt.length).toBeGreaterThanOrEqual(4)
  expect(soffit.length).toBeGreaterThanOrEqual(4)
  expect(Math.max(...asphalt) - Math.min(...asphalt)).toBeLessThan(0.001)
  expect(Math.max(...soffit) - Math.min(...soffit)).toBeLessThan(0.001)
  expect(Math.min(...asphalt)).toBeGreaterThan(9.5)
  expect(Math.min(...soffit)).toBeGreaterThan(8.9)
})

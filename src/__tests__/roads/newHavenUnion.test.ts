import { readFileSync } from 'node:fs'
import { Ray, Vector3 } from 'three/webgpu'
import { beforeAll, expect, it } from 'vitest'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { loadScapes } from '../../world/legScape'
import { createAuditRig, settleAuditRig } from '../../world/regions/RegionWorldAudit'
import { buildKitTrackGraph, RAIL_STACK_M, type KitTrackGraph } from '../../world/stations/kitTrackGraph'
import { buildRoads, newAcc } from '../../world/stations/StationKitGeometry'
import { makePlacer, stationExclusion } from '../../world/stations/StationSurroundings'
// @ts-expect-error Offline ESM bake step
import { loadStationRoadGraph } from '../../../tools/station-packs/bakeGlb.mjs'

const id = 'new-haven-union'
const kit = JSON.parse(readFileSync('public/stations/new-haven-union.json', 'utf8'))
const stop = getStationStopS(getStationIndexById(id))
beforeAll(loadScapes)

it('leaves water below both running tracks at West, Mill, Quinnipiac and Little rivers', () => {
  const rig = createAuditRig()
  for (const [along, reach] of [[-1568.5, 10], [2510.5, 10], [4272, 10], [4971.5, 2]]) {
    const s = stop + along
    settleAuditRig(rig, s)
    for (const offset of [-reach, 0, reach]) {
      const { worldPos, flatLeft } = rig.spline.sampleLocal(s + offset)
      for (const right of [0, 4.2]) {
        const ground = rig.surface.evaluateWorldSurface(worldPos.x - flatLeft.x * right, worldPos.z - flatLeft.z * right)
        expect(worldPos.y - ground.height, 'river at ' + along).toBeGreaterThan(3.5)
      }
    }
  }
}, 30_000)

it('carries the West River sidings at rail height without ballast curtains', () => {
  const rig = createAuditRig()
  settleAuditRig(rig, stop)
  const placer = makePlacer(rig.spline, rig.surface, stop, rig.spline.sampleLocal(stop).worldPos.clone())
  const graph = {} as KitTrackGraph
  Array.from(buildKitTrackGraph(kit.rails, placer, stationExclusion(id, stop, rig.spline), 1750, graph))
  const span = graph.runs.flatMap(r => r.pts).filter(p => Math.abs(p.ga + 1568.5) < 17 && p.gl > 3 && p.gl < 10)
  expect(span.some(p => p.gl > 7)).toBe(true)
  for (const p of span) {
    expect(p.span).toBe(true)
    expect(p.toe).toBeGreaterThanOrEqual(-0.55)
    expect(p.y).toBeCloseTo(placer.line(p.ga).y! - RAIL_STACK_M, 1)
  }
}, 20_000)

it('carries the Chapel sidewalks and State Street walk above the tracks and the cycleway beneath Route 34', () => {
  const rig = createAuditRig()
  settleAuditRig(rig, stop)
  const placer = makePlacer(rig.spline, rig.surface, stop, rig.spline.sampleLocal(stop).worldPos.clone())
  const acc = newAcc()
  Array.from(buildRoads(kit, placer, stationExclusion(id, stop, rig.spline), acc, 1050,
    { roadGraph: loadStationRoadGraph(id), omitCorridorRoads: true }))
  function layers(a: number, l: number) {
    const ray = new Ray(new Vector3(placer.fx * a + placer.lx * l, 30, placer.fz * a + placer.lz * l), new Vector3(0, -1, 0))
    const vertex = (i: number) => new Vector3().fromArray(acc.pos, 3 * acc.idx[i])
    const heights = []
    for (let i = 0; i < acc.idx.length; i += 3) {
      const p = ray.intersectTriangle(vertex(i), vertex(i + 1), vertex(i + 2), true, new Vector3())
      if (p) heights.push(p.y)
    }
    return heights
  }
  for (const [a, l] of [[860.6, 180], [842.7, 180], [918.8, 190]]) {
    expect(Math.max(...layers(a, l)), 'deck at ' + a).toBeGreaterThan(5.7)
  }
  const path = layers(433.3, 92)
  expect(Math.max(...path) - Math.min(...path)).toBeGreaterThan(5)
}, 30_000)

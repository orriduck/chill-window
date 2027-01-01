import { readFileSync } from 'node:fs'
import { Ray, Vector3 } from 'three/webgpu'
import { beforeAll, expect, it } from 'vitest'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { loadScapes } from '../../world/legScape'
import { createAuditRig, settleAuditRig } from '../../world/regions/RegionWorldAudit'
import { buildKitTrackGraph, RAIL_STACK_M, type KitTrackGraph } from '../../world/stations/kitTrackGraph'
import { QUAY_DROP_M } from '../../world/water/ShoreMap'
import { buildRoads, buildWater, newAcc } from '../../world/stations/StationKitGeometry'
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
    const heights = layers(a, l)
    expect(heights.some(y => y > 5.7 && y < 7.5), 'deck at ' + a).toBe(true)
    if (a === 918.8) expect(Math.max(...heights), 'roof of State Street walk').toBeGreaterThan(9)
  }
  const path = layers(433.3, 92)
  expect(Math.max(...path) - Math.min(...path)).toBeGreaterThan(5)
}, 30_000)

it('holds a single tide level through the West and Mill rail openings', () => {
  const rig = createAuditRig()
  settleAuditRig(rig, stop)
  const placer = makePlacer(rig.spline, rig.surface, stop, rig.spline.sampleLocal(stop).worldPos.clone())
  const water = newAcc()
  Array.from(buildWater(kit, placer, water, 3500))
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), hit = new Vector3()
  for (const along of [-1568.5, 2510.5]) {
    const p = placer.line(along)
    for (const left of [-5, 0, 5]) {
      const ray = new Ray(new Vector3(p.x + p.lx * left, 20, p.z + p.lz * left), new Vector3(0, -1, 0))
      const levels: number[] = []
      for (let i = 0; i < water.idx.length; i += 3) {
        a.fromArray(water.pos, 3 * water.idx[i])
        b.fromArray(water.pos, 3 * water.idx[i + 1])
        c.fromArray(water.pos, 3 * water.idx[i + 2])
        if (ray.intersectTriangle(a, b, c, false, hit)) levels.push(hit.y - QUAY_DROP_M)
      }
      expect(levels, 'water at ' + along + ' left ' + left).not.toHaveLength(0)
      for (const level of levels) expect(p.y! - level).toBeCloseTo(3.5, 1)
    }
  }
}, 30_000)

import { readFileSync } from 'node:fs'
import { Ray, Vector3 } from 'three/webgpu'
import { beforeAll, expect, it } from 'vitest'
import { GLOBAL_LEGS, getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { crossingsOf } from '../../world/crossings'
import { legLineAt, loadScapes } from '../../world/legScape'
import { bridgesWithoutOpening, legStructures } from '../../world/regions/LegStructures'
import { createAuditRig, settleAuditRig } from '../../world/regions/RegionWorldAudit'
import { buildKitTrackGraph, RAIL_STACK_M, type KitTrackGraph } from '../../world/stations/kitTrackGraph'
import { blocked, buildRingA, buildRingB, buildRoads, buildWater, type KitPlacement, newAcc, ROAD_MARK_CODE } from '../../world/stations/StationKitGeometry'
import { makePlacer, stationExclusion } from '../../world/stations/StationSurroundings'
// @ts-expect-error Offline ESM bake step
import { loadStationRoadGraph } from '../../../tools/station-packs/bakeGlb.mjs'

beforeAll(async () => { await loadScapes() })

function rochester() {
  const kit = JSON.parse(readFileSync('public/stations/rochester.json', 'utf8'))
  const rig = createAuditRig()
  const s = getStationStopS(getStationIndexById('rochester'))
  settleAuditRig(rig, s)
  const placer = makePlacer(rig.spline, rig.surface, s, rig.spline.sampleLocal(s).worldPos.clone())
  return { kit, s, rig, placer }
}

it('leaves openings for nine streets and both Genesee channels under the Rochester approaches', () => {
  for (const [from, centres] of [
    ['buffalo-depew', [96969, 97157, 97167, 97247, 97391, 97476, 97688, 97695, 97922, 97931]],
    ['rochester', [158, 293, 617, 804]]
  ] as const) {
    const leg = GLOBAL_LEGS.find(l => l.fromStationId === from)!
    const { line } = legLineAt((leg.startS + leg.endS) / 2, 0)!
    const crossings = crossingsOf(line.crossings)
    const bridges = legStructures(leg).filter(b => b.kind === 'bridge')
    for (const m of centres) {
      const crossing = crossings.find(c => Math.abs(c.points[c.mid].past - m) < 2)
      expect(crossing?.points[crossing.mid].h, from + ' clearance at ' + m).toBeLessThan(-5)
      expect(bridges.some(b => b.startM < m && b.endM > m), from + ' at ' + m).toBe(true)
    }
    expect(bridgesWithoutOpening(leg).filter(([a, b]) => from === 'rochester' ? a < 1200 : b > 96760)).toEqual([])
  }
})

it('keeps the industrial frontage east of Rochester while reserving the house and platform', () => {
  const { kit, s, placer } = rochester()
  const ex = stationExclusion('rochester', s)
  const out: KitPlacement[] = []
  Array.from(buildRingA(kit, placer, ex, newAcc(), out, { stationBuilding: false }))
  for (const i of [846, 849, 1201]) Array.from(buildRingB(kit, placer, ex, 200, new Map(), out, [kit.b[i]], i))
  expect(out.map(p => p.ring + p.index)).toEqual(expect.arrayContaining(['A49', 'B846', 'B849', 'B1201']))
  expect(blocked([[0, -40], [10, -38]], ex)).toBe(true)
  expect(blocked([[-140, -6], [-135, -3]], ex)).toBe(true)
})

it('carries the Rochester sidings level over the Genesee, State Street and the North Clinton apron', () => {
  const { kit, s, rig, placer } = rochester()
  const graph = {} as KitTrackGraph
  Array.from(buildKitTrackGraph(kit.rails, placer, stationExclusion('rochester', s, rig.spline), 1500, graph))
  const points = graph.runs.flatMap(r => r.pts)
  for (const [centre, half, width] of [[-800, 14, 13], [-500, 75, 21], [-34, 14, 33]]) {
    const deck = points.filter(p => Math.abs(p.ga - centre) < half && p.gl > 0 && p.gl < width)
    expect(deck.some(p => p.gl > width / 2), 'outer siding at ' + centre).toBe(true)
    for (const p of deck) {
      expect(p.toe, 'ballast depth at ' + p.ga).toBeGreaterThanOrEqual(-0.55)
      expect(p.y, 'siding grade at ' + p.ga).toBeCloseTo(placer.line(p.ga).y! - RAIL_STACK_M, 1)
      if (centre === -500) {
        expect(p.span).toBe(true)
        if (p.ga > -530 && p.ga < -430) expect(p.y - placer.ground(p.x, p.z).high).toBeGreaterThan(5)
      }
    }
  }
}, 20_000)

it('keeps both Inner Loop carriageways above the State Street cut without dipping midspan', () => {
  const { kit, s, rig, placer } = rochester()
  const streets = newAcc()
  Array.from(buildRoads(kit, placer, stationExclusion('rochester', s, rig.spline), streets, 1000,
    { roadGraph: loadStationRoadGraph('rochester'), omitCorridorRoads: true }))
  const decks: number[][] = [[], []]
  for (let i = 0; i < streets.pos.length / 3; i++) {
    if (Math.round(streets.tint[i * 4 + 3] * 255) !== ROAD_MARK_CODE) continue
    const [x, y, z] = streets.pos.slice(i * 3, i * 3 + 3)
    const a = x * placer.fx + z * placer.fz, l = x * placer.lx + z * placer.lz
    if (a > -812 && a < -772 && l > -92 && l < -73) decks[l < -83 ? 0 : 1].push(y)
  }
  for (const heights of decks) {
    expect(heights.length).toBeGreaterThan(4)
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(1)
  }
}, 30_000)

it('keeps the Genesee visible beyond the bridge on both sides of the tracks', () => {
  const { kit, placer } = rochester()
  const water = newAcc()
  Array.from(buildWater(kit, placer, water, 1200))
  for (const [along, left] of [[-522, -92], [-476, 46]]) {
    const p = placer.line(along)
    const x = p.x + p.lx * left, z = p.z + p.lz * left
    const ray = new Ray(new Vector3(x, 10, z), new Vector3(0, -1, 0))
    const a = new Vector3(), b = new Vector3(), c = new Vector3(), hit = new Vector3()
    let surface = -Infinity
    for (let i = 0; i < water.idx.length; i += 3) {
      a.fromArray(water.pos, 3 * water.idx[i])
      b.fromArray(water.pos, 3 * water.idx[i + 1])
      c.fromArray(water.pos, 3 * water.idx[i + 2])
      if (ray.intersectTriangle(a, b, c, false, hit)) surface = Math.max(surface, hit.y)
    }
    expect(surface, 'water at ' + left).toBeGreaterThan(placer.ground(x, z).mid)
  }
}, 20_000)

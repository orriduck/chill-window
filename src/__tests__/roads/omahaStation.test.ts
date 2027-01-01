import { readFileSync } from 'node:fs'
import { Ray, Vector3 } from 'three/webgpu'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { REAL_TRACK_LINE_DELTAS } from '../../generated/realTrackLines'
import { GLOBAL_LEGS, getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { applyCrossings, crossingsOf } from '../../world/crossings'
import { legLineAt, loadScapes } from '../../world/legScape'
import { setRealTrackLine } from '../../world/realTrack'
import { bridgesWithoutOpening, legStructures } from '../../world/regions/LegStructures'
import { createAuditRig, settleAuditRig } from '../../world/regions/RegionWorldAudit'
import { buildKitTrackGraph, RAIL_STACK_M, type KitTrackGraph } from '../../world/stations/kitTrackGraph'
import { decodeStationKitTerrain, setStationKitTerrain } from '../../world/stations/stationKits'
import { buildRingA, buildRoads, type KitPlacement, newAcc } from '../../world/stations/StationKitGeometry'
import { makePlacer, stationExclusion } from '../../world/stations/StationSurroundings'
// @ts-expect-error Offline ESM bake step
import { loadStationRoadGraph } from '../../../tools/station-packs/bakeGlb.mjs'

beforeAll(async () => {
  await loadScapes()
  const undelta = (text: string) => {
    let n = 0
    return text.split(',').map(d => n += Number(d))
  }
  const line = REAL_TRACK_LINE_DELTAS.omaha
  setRealTrackLine('omaha', { terminus: line.terminus, inbound: undelta(line.inbound), outbound: undelta(line.outbound) })
  setStationKitTerrain('omaha', decodeStationKitTerrain(JSON.parse(readFileSync('public/stations/omaha.terrain.json', 'utf8'))))
})

afterAll(() => {
  setRealTrackLine('omaha', null)
  setStationKitTerrain('omaha', null)
})

function omaha() {
  const kit = JSON.parse(readFileSync('public/stations/omaha.json', 'utf8'))
  const rig = createAuditRig()
  const s = getStationStopS(getStationIndexById('omaha'))
  settleAuditRig(rig, s)
  const placer = makePlacer(rig.spline, rig.surface, s, rig.spline.sampleLocal(s).worldPos.clone())
  return { kit, placer, ex: stationExclusion('omaha', s, rig.spline) }
}

it('leaves 14th, 13th, both directions of 7th and Pierce open under the Omaha main line', () => {
  for (const [from, centres] of [['lincoln-ne', [87838, 87963]], ['omaha', [286.5, 294, 600]]] as const) {
    const leg = GLOBAL_LEGS.find(l => l.fromStationId === from)!
    const { line } = legLineAt((leg.startS + leg.endS) / 2, 0)!
    const streets = crossingsOf(line.crossings).filter(c => c.kind === 'under' && c.halfM > 2)
    const bridges = legStructures(leg).filter(b => b.kind === 'bridge')
    for (const m of centres) {
      const street = streets.find(c => Math.abs(c.points[c.mid].past - m) < 1)
      expect(street?.points[street.mid].h, from + ' clearance at ' + m).toBeLessThan(-5.5)
      expect(bridges.some(b => b.startM < m && b.endM > m)).toBe(true)
    }
    expect(bridgesWithoutOpening(leg).filter(([a, b]) => from === 'omaha' ? a < 1200 : b > 87156)).toEqual([])
  }
})

it('keeps Omaha roads below the banks all the way to their junctions', () => {
  const stop = getStationStopS(getStationIndexById('omaha'))
  for (const [along, right, drop] of [[-476, -80, 7.6], [-528, 13.5, 7.3], [-384.5, -64, 6.9],
    [224, -146, 10], [231, -147, 9.9], [304, 33, 4.6], [356.7, 30.6, 2.9], [642.5, -60, 10.5]]) {
    const road = applyCrossings(0, stop + along, right, 0)
    expect(road, 'cut at ' + along).toBeLessThanOrEqual(-drop)
    expect(road, 'road support at ' + along).toBeGreaterThan(-drop - 0.6)
  }
})

it('supports the outer Omaha freight tracks on spans without ballast banks in the street', () => {
  const { kit, placer, ex } = omaha()
  const graph = {} as KitTrackGraph
  Array.from(buildKitTrackGraph(kit.rails, placer, ex, 1200, graph))
  const points = graph.runs.flatMap(r => r.pts)
  for (const [along, left] of [[-491, 45], [-387, 41], [269, 43]]) {
    const deck = points.filter(p => Math.abs(p.ga - along) < 6 && Math.abs(p.gl - left) < 4)
    expect(deck.length, 'siding at ' + along).toBeGreaterThan(0)
    for (const p of deck) {
      expect(p.span).toBe(true)
      expect(p.toe).toBeGreaterThanOrEqual(-0.55)
      expect(p.y).toBeCloseTo(placer.line(p.ga).y! - RAIL_STACK_M, 1)
    }
  }
}, 20_000)

it('keeps the Mason Street frontage without putting buildings on the Omaha sidings', () => {
  const { kit, placer, ex } = omaha()
  const out: KitPlacement[] = []
  Array.from(buildRingA(kit, placer, ex, newAcc(), out, { stationBuilding: false }))
  const built = out.filter(p => p.ring === 'A').map(p => p.index)
  expect(built).toEqual(expect.arrayContaining([0, 3, 140, 272]))
  const bay = out.find(p => p.ring === 'A' && p.index === 0)!
  expect(Math.max(...bay.local.map(p => p[1]))).toBeLessThanOrEqual(-20)
  for (const i of [8, 9, 49]) expect(built).not.toContain(i)
})

it('carries both South 10th Street sidewalks over the Omaha tracks at road height', () => {
  const { kit, placer, ex } = omaha()
  const streets = newAcc()
  Array.from(buildRoads(kit, placer, ex, streets, 1000, { roadGraph: loadStationRoadGraph('omaha'), omitCorridorRoads: true }))
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), hit = new Vector3()
  const heights = [-9.5, 0, 9.5].map(offset => {
    const along = -56.4 + offset
    const ray = new Ray(new Vector3(along * placer.fx, 30, along * placer.fz), new Vector3(0, -1, 0))
    let top = -Infinity
    for (let i = 0; i < streets.idx.length; i += 3) {
      a.fromArray(streets.pos, 3 * streets.idx[i])
      b.fromArray(streets.pos, 3 * streets.idx[i + 1])
      c.fromArray(streets.pos, 3 * streets.idx[i + 2])
      if (ray.intersectTriangle(a, b, c, false, hit)) top = Math.max(top, hit.y)
    }
    return top
  })
  expect(Math.min(...heights)).toBeGreaterThan(5.5)
  expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(0.5)
}, 30_000)

it('leaves a continuous walk beneath the Burlington landing beside the stairs', () => {
  const { kit, placer, ex } = omaha()
  const streets = newAcc()
  Array.from(buildRoads(kit, placer, ex, streets, 1000, { roadGraph: loadStationRoadGraph('omaha'), omitCorridorRoads: true }))
  const { fx, fz, lx, lz } = placer
  const point = (along: number, left: number, y: number) => new Vector3(along * fx + left * lx, y, along * fz + left * lz)
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), hit = new Vector3()
  const walk = new Ray(point(10, -69.8, 1.2), new Vector3(fx, 0, fz))
  const overhead = new Ray(point(12.8, -69.8, 1.2), new Vector3(0, 1, 0))
  let soffit = Infinity
  for (let i = 0; i < streets.idx.length; i += 3) {
    a.fromArray(streets.pos, 3 * streets.idx[i])
    b.fromArray(streets.pos, 3 * streets.idx[i + 1])
    c.fromArray(streets.pos, 3 * streets.idx[i + 2])
    if (walk.intersectTriangle(a, b, c, false, hit)) expect(hit.distanceTo(walk.origin)).toBeGreaterThan(14)
    if (overhead.intersectTriangle(a, b, c, true, hit)) soffit = Math.min(soffit, hit.y)
  }
  expect(soffit).toBeGreaterThan(4)
  expect(soffit).toBeLessThan(4.8)
}, 30_000)

it('carries both UP tracks above the Missouri without filling the river with ballast', () => {
  const { kit, placer, ex } = omaha()
  const graph = {} as KitTrackGraph
  Array.from(buildKitTrackGraph(kit.rails, placer, ex, 2000, graph, [], kit.railDecks))
  const river = graph.runs.map(run => run.pts.filter(p => {
    const along = p.x * placer.fx + p.z * placer.fz, left = p.x * placer.lx + p.z * placer.lz
    return along > 920 && along < 990 && left > 150 && left < 190
  })).filter(points => points.length > 0)
  expect(river).toHaveLength(2)
  for (const p of river.flat()) {
    expect(p.y - placer.ground(p.x, p.z).high).toBeGreaterThan(7)
    expect(p.toe).toBeGreaterThanOrEqual(-0.55)
  }
}, 20_000)

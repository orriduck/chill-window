import { readFileSync } from 'node:fs'
import { Ray, Vector3 } from 'three/webgpu'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { REAL_TRACK_LINE_DELTAS } from '../../generated/realTrackLines'
import { GLOBAL_LEGS, getStationStopS } from '../../world/GlobalRailNetwork'
import { applyCrossings, bridgeUnderLine, crossingsOf } from '../../world/crossings'
import { legLineAt, loadScapes } from '../../world/legScape'
import { setRealTrackLine } from '../../world/realTrack'
import { createAuditRig, settleAuditRig } from '../../world/regions/RegionWorldAudit'
import { buildKitTrackGraph, type KitTrackGraph, RAIL_STACK_M } from '../../world/stations/kitTrackGraph'
import { buildRoads, newAcc, type StationKitData } from '../../world/stations/StationKitGeometry'
import { makePlacer, stationExclusion } from '../../world/stations/StationSurroundings'
import { decodeStationKitTerrain, setStationKitTerrain } from '../../world/stations/stationKits'
// @ts-expect-error Offline ESM bake step
import { loadStationRoadGraph } from '../../../tools/station-packs/bakeGlb.mjs'

const id = 'denver-union'
const kit: StationKitData = JSON.parse(readFileSync('public/stations/denver-union.json', 'utf8'))
const stop = getStationStopS(GLOBAL_LEGS.find(l => l.fromStationId === id)!.fromStationIndex + 1)
const graph = {} as KitTrackGraph
let rig: ReturnType<typeof createAuditRig>
let placer: ReturnType<typeof makePlacer>
const streets = newAcc()

beforeAll(async () => {
  await loadScapes()
  const undelta = (s: string) => {
    let n = 0
    return s.split(',').map(d => n += Number(d))
  }
  const line = REAL_TRACK_LINE_DELTAS[id]
  setRealTrackLine(id, { terminus: line.terminus, inbound: undelta(line.inbound), outbound: undelta(line.outbound) })
  setStationKitTerrain(id, decodeStationKitTerrain(JSON.parse(readFileSync('public/stations/denver-union.terrain.json', 'utf8'))))
  rig = createAuditRig()
  settleAuditRig(rig, stop)
  placer = makePlacer(rig.spline, rig.surface, stop, rig.spline.sampleLocal(stop).worldPos.clone())
  Array.from(buildKitTrackGraph(kit.rails!, placer, stationExclusion(id, stop, rig.spline), 2000, graph, [], kit.railDecks))
  Array.from(buildRoads(kit, placer, stationExclusion(id, stop, rig.spline), streets, 1100, {
    roadGraph: loadStationRoadGraph(id), omitCorridorRoads: true
  }))
}, 30_000)

afterAll(() => {
  rig?.dispose()
  setStationKitTerrain(id, null)
  setRealTrackLine(id, null)
})

it('leaves the 20th Street trough clear beneath both sides of the yard slab', () => {
  for (const side of [-1, 1]) {
    const points = graph.runs.flatMap(r => r.pts).filter(p => Math.abs(p.ga - 446) < 10 && side * p.gl > 3 && side * p.gl < 13)
    expect(points.length).toBeGreaterThan(0)
    for (const p of points) expect(p.y + p.toe).toBeGreaterThan(-1.25)
  }
})

it('carries the freight tracks across the South Platte and leaves the bank trail open', () => {
  const { line } = legLineAt(stop + 3000, 0)!
  const trail = crossingsOf(line.crossings).find(c => c.kind === 'under' && c.from < 1508 && c.to > 1508)!
  expect(trail.points[trail.mid].h).toBeLessThan(-4)
  expect(bridgeUnderLine(stop + 1540)).toBeCloseTo(97)
  for (const [past, right] of [[1490, -14], [1508, 0], [1525, 20], [1540, 0], [1566, 24]]) {
    expect(applyCrossings(0, stop + past, right, 0)).toBeLessThan(-4)
  }
  const points = graph.runs.flatMap(r => r.pts).filter(p => p.ga > 1488 && p.ga < 1550 && p.gl > 7 && p.gl < 16)
  expect(points.length).toBeGreaterThan(0)
  for (const p of points) {
    expect(p.span).toBe(true)
    expect(p.toe).toBeGreaterThanOrEqual(-0.55)
    expect(p.y + RAIL_STACK_M).toBeCloseTo(placer.line(p.ga).y!, 1)
  }
})

it('keeps the Platte River Trail above the bank on leaving the bridge', () => {
  for (const [along, right, grade] of [[1558.17, 60, -4.41], [1581.59, 84, -3.43]]) {
    const p = placer.line(along)
    const bank = placer.ground(p.x - right * p.lx, p.z - right * p.lz)
    expect(bank.high - p.y!).toBeLessThan(grade + 0.1)
    expect(bank.low - p.y!).toBeGreaterThan(grade - 0.1)
  }
})

it('keeps RTD trains above the service drives and the Platte River Trail', () => {
  for (const [a, l] of [[905, 230], [944, 314], [986, 402], [1398, 380]]) {
    const x = a * placer.fx + l * placer.lx, z = a * placer.fz + l * placer.lz
    const overhead = graph.runs.filter(r => r.pts.some(p => Math.hypot(p.x - x, p.z - z) < 9 && p.y - placer.ground(x, z).high > 5))
    expect(overhead.length, 'tracks over ' + a).toBeGreaterThanOrEqual(2)
  }
})

it('keeps the service drive at rail level beneath the Wewatta walk', () => {
  const { line } = legLineAt(stop + 3000, 0)!
  const drive = crossingsOf(line.crossings).find(c => c.kind === 'level' && c.from < 921 && c.to > 921)!
  expect(drive.points[drive.mid].h).toBe(0)
  expect(drive.points[drive.lo].lat).toBeLessThan(-4)
  expect(drive.points[drive.hi].lat).toBeGreaterThan(9)
})

it('keeps the service bridge abutment beyond the outside lane of 20th Street', () => {
  // Probe from the right lane towards the retaining wall, two metres above the road.
  const { fx, fz, lx, lz } = placer
  const ray = new Ray(new Vector3(449 * fx - 55.5 * lx, -2, 449 * fz - 55.5 * lz), new Vector3(fx, 0, fz))
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), hit = new Vector3()
  let clear = Infinity
  for (let i = 0; i < streets.idx.length; i += 3) {
    a.fromArray(streets.pos, 3 * streets.idx[i])
    b.fromArray(streets.pos, 3 * streets.idx[i + 1])
    c.fromArray(streets.pos, 3 * streets.idx[i + 2])
    if (ray.intersectTriangle(a, b, c, false, hit)) clear = Math.min(clear, ray.origin.distanceTo(hit))
  }
  expect(clear).toBeCloseTo(458.2 - 449, 1)
})

it('carries the west walk of Park Avenue above the A Line and leaves the lower footway open', () => {
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), hit = new Vector3()
  const heights = (along: number, left: number) => {
    const { fx, fz, lx, lz } = placer
    const ray = new Ray(new Vector3(along * fx + left * lx, 30, along * fz + left * lz), new Vector3(0, -1, 0))
    const ys = []
    for (let i = 0; i < streets.idx.length; i += 3) {
      a.fromArray(streets.pos, 3 * streets.idx[i])
      b.fromArray(streets.pos, 3 * streets.idx[i + 1])
      c.fromArray(streets.pos, 3 * streets.idx[i + 2])
      if (ray.intersectTriangle(a, b, c, false, hit)) ys.push(hit.y)
    }
    return ys
  }
  for (const [along, left] of [[835, -74], [845, 19], [807, 7]]) expect(Math.max(...heights(along, left)), String(along)).toBeGreaterThan(5)
  const walk = heights(750, -190.6)
  expect(walk.some(y => y < 0)).toBe(true)
  expect(Math.max(...walk)).toBeGreaterThan(4)
}, 30_000)

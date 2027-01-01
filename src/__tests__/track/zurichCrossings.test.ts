import { readFileSync } from 'node:fs'
import { Ray, Vector3 } from 'three/webgpu'
import { afterAll, beforeAll, expect, it } from 'vitest'
// @ts-expect-error The offline pack builder is JavaScript.
import { loadStationRoadGraph } from '../../../tools/station-packs/bakeGlb.mjs'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { loadScapes } from '../../world/legScape'
import { setRealTrackLine } from '../../world/realTrack'
import { DETERMINISTIC_TERRAIN_SEED, setTerrainSessionSeed } from '../../world/TerrainPatchField'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { WorldSpline } from '../../world/WorldSpline'
import { belowLangstrasse } from '../../world/stations/langstrasse'
import { buildKitTrackGraph, type KitTrackGraph } from '../../world/stations/kitTrackGraph'
import { buildRoads, newAcc, pushSkirtVert, ROAD_MARK_CODE, type SerializedRoadGraph } from '../../world/stations/StationKitGeometry'
import { decodeStationKitTerrain, setStationKitTerrain } from '../../world/stations/stationKits'
import { makePlacer, stationExclusion } from '../../world/stations/StationSurroundings'

const id = 'zurich-hb'
const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'))
const kit = read('public/stations/zurich-hb.json')
const rails: { id: string }[] = read('docs/landscape/stations/osm/zurich-hb.json').rails
const graph: KitTrackGraph = { runs: [], buffers: [], stats: null! }
let placer: ReturnType<typeof makePlacer>
let ex: ReturnType<typeof stationExclusion>

beforeAll(async () => {
  await loadScapes()
  const line = read('docs/landscape/stations/osm/zurich-hb.line.json')
  setRealTrackLine(id, { terminus: line.terminus, inbound: line.inbound.kappa, outbound: line.outbound.kappa })
  setTerrainSessionSeed(DETERMINISTIC_TERRAIN_SEED)
  setStationKitTerrain(id, decodeStationKitTerrain(read('public/stations/zurich-hb.terrain.json')))
  const stop = getStationStopS(getStationIndexById(id)), spline = new WorldSpline(stop)
  placer = makePlacer(spline, new UnifiedWorldSurface(spline), stop, spline.sampleLocal(stop).worldPos.clone())
  ex = stationExclusion(id, stop, spline)
  for (const _ of buildKitTrackGraph(kit.rails, placer, ex, kit.railM, graph, kit.railMouths, kit.railDecks)) void _
})
afterAll(() => {
  setStationKitTerrain(id, null)
  setRealTrackLine(id, null)
})

function nearest(osm: number, along: number, left: number) {
  const x = placer.fx * along + placer.lx * left, z = placer.fz * along + placer.lz * left
  const points = graph.runs.filter((r) => rails[r.way].id === 'way/' + osm).flatMap((r) => r.pts)
  const distance = (p: { x: number; z: number }) => Math.hypot(p.x - x, p.z - z)
  const first = points.sort((a, b) => distance(a) - distance(b))[0]
  expect(distance(first), 'track ' + osm).toBeLessThan(5)
  return first
}

it.each([
  [107178152, 107193789, -1492.27, 2.68],
  [107178131, 107254280, -1530.25, 50.73],
  [268025281, 443998115, -1222.63, -151.21]
])('carries Zürich flyover %i above track %i with room for a train', (upper, lower, a, l) => {
  expect(nearest(upper, a, l).y - nearest(lower, a, l).y).toBeGreaterThan(7)
})

it('leaves the underside open where the Aussersihl spans join', () => {
  expect(nearest(25951339, -1572.2, 160.65).toe).toBeGreaterThan(-1)
})

it('keeps the yard ballast above the Langstrasse south portal soffit', () => {
  const bed = nearest(375829481, -873.55, -31.2)
  expect(bed.y + bed.toe).toBeGreaterThan(-1.2)
})

it('carries Langstrasse down both ramps and under the rails with an open bore', () => {
  const roads: SerializedRoadGraph = loadStationRoadGraph(id)
  const portals = roads.portals.filter(([a, l]) => Math.abs(a + 8720) < 30 && Math.abs(l) < 600)
  const edges = roads.edges.filter((edge) => portals.some(([a, l]) => edge.includes(a) && edge.includes(l)))
  expect(portals).toHaveLength(2)
  expect(edges).toHaveLength(2)
  const roadGraph: SerializedRoadGraph = { v: 1, edges, junctions: [], crossings: [], bridges: [], duals: [], portals }
  const acc = newAcc()
  // At street level both ramps used to be hidden by city paving.
  for (const l of [-63, 81]) {
    const base = acc.pos.length / 3
    for (const [a, b] of [[-890, l - 8], [-850, l - 8], [-870, l + 9]]) {
      pushSkirtVert(acc, a * placer.fx + b * placer.lx, -0.3, a * placer.fz + b * placer.lz, 0, 1, 0, [1, 1, 1])
    }
    acc.idx.push(base, base + 1, base + 2)
  }
  for (const _ of buildRoads({ ...kit, roads: [], footways: [] }, placer, ex, acc, 1000, { roadGraph, omitCorridorRoads: true })) void _
  const layers = (a: number, l: number) => {
    const ray = new Ray(new Vector3(a * placer.fx + l * placer.lx, 5, a * placer.fz + l * placer.lz), new Vector3(0, -1, 0))
    const vertex = (i: number) => new Vector3().fromArray(acc.pos, acc.idx[i] * 3)
    const heights = new Set<number>()
    for (let i = 0; i < acc.idx.length; i += 3) {
      const hit = ray.intersectTriangle(vertex(i), vertex(i + 1), vertex(i + 2), false, new Vector3())
      if (!hit) continue
      heights.add(Math.round(hit.y * 10) / 10)
      // Plain dark paving draws parking bays across the carriageway.
      if (hit.y < -2) expect(acc.tint[acc.idx[i] * 4 + 3] * 255).toBeGreaterThanOrEqual(ROAD_MARK_CODE)
    }
    expect(belowLangstrasse(a, l)).toBe(true)
    return [...heights].sort((a, b) => a - b)
  }
  for (const [a, l] of [[-874, -63], [-866, 81]]) {
    const ramp = layers(a, l)
    expect(ramp).toHaveLength(1)
    expect(ramp[0]).toBeLessThan(-2)
    expect(ramp[0]).toBeGreaterThan(-4)
  }
  for (const side of [-3, 3]) {
    const bore = layers(-872 + side, 10)
    expect(bore).toHaveLength(3)
    expect(bore[1] - bore[0]).toBeGreaterThan(4.5)
    expect(bore[2]).toBeLessThan(0)
  }
})

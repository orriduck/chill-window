import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, expect, it } from 'vitest'
// @ts-expect-error The offline pack builder is JavaScript.
import { loadStationRoadGraph } from '../../../tools/station-packs/bakeGlb.mjs'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { loadScapes } from '../../world/legScape'
import { setRealTrackLine } from '../../world/realTrack'
import { DETERMINISTIC_TERRAIN_SEED, setTerrainSessionSeed } from '../../world/TerrainPatchField'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { WorldSpline } from '../../world/WorldSpline'
import { buildKitTrackGraph, type KitTrackGraph } from '../../world/stations/kitTrackGraph'
import { buildRoads, newAcc, type SerializedRoadGraph } from '../../world/stations/StationKitGeometry'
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

it('keeps Langstrasse below the yard without painting a road over the rails', () => {
  const roads: SerializedRoadGraph = loadStationRoadGraph(id)
  const portals = roads.portals.filter(([a, l]) => Math.abs(a + 8720) < 30 && Math.abs(l) < 600)
  expect(portals).toHaveLength(2)
  const roadGraph: SerializedRoadGraph = { v: 1, edges: [], junctions: [], crossings: [], bridges: [], duals: [], portals }
  const acc = newAcc()
  for (const _ of buildRoads({ ...kit, roads: [], footways: [] }, placer, ex, acc, 1000, { roadGraph, omitCorridorRoads: true })) void _
  expect(acc.pos.length).toBe(0)
})

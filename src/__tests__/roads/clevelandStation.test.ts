import { readFileSync } from 'node:fs'
import { Ray, Vector3 } from 'three/webgpu'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { REAL_TRACK_LINE_DELTAS } from '../../generated/realTrackLines'
import { GLOBAL_LEGS, getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { applyCrossings } from '../../world/crossings'
import { loadScapes } from '../../world/legScape'
import { setRealTrackLine } from '../../world/realTrack'
import { bridgesWithoutOpening, legStructures } from '../../world/regions/LegStructures'
import { createAuditRig, settleAuditRig } from '../../world/regions/RegionWorldAudit'
import { buildKitTrackGraph, type KitTrackGraph } from '../../world/stations/kitTrackGraph'
import { decodeStationKitTerrain, setStationKitTerrain } from '../../world/stations/stationKits'
import { buildRailWorks, buildRoads, buildStreetProps, buildWater, type KitPlacer, newAcc, type StreetProps } from '../../world/stations/StationKitGeometry'
import { makePlacer, stationExclusion } from '../../world/stations/StationSurroundings'
// @ts-expect-error Offline ESM bake step
import { loadStationRoadGraph } from '../../../tools/station-packs/bakeGlb.mjs'

beforeAll(async () => {
  await loadScapes()
  const undelta = (text: string) => {
    let n = 0
    return text.split(',').map(d => n += Number(d))
  }
  const line = REAL_TRACK_LINE_DELTAS.cleveland
  setRealTrackLine('cleveland', { terminus: line.terminus, inbound: undelta(line.inbound), outbound: undelta(line.outbound) })
  setStationKitTerrain('cleveland', decodeStationKitTerrain(JSON.parse(readFileSync('public/stations/cleveland.terrain.json', 'utf8'))))
})

afterAll(() => {
  setRealTrackLine('cleveland', null)
  setStationKitTerrain('cleveland', null)
})

function cleveland() {
  const kit = JSON.parse(readFileSync('public/stations/cleveland.json', 'utf8'))
  const rig = createAuditRig()
  const s = getStationStopS(getStationIndexById('cleveland'))
  settleAuditRig(rig, s)
  const placer = makePlacer(rig.spline, rig.surface, s, rig.spline.sampleLocal(s).worldPos.clone())
  return { kit, placer, ex: stationExclusion('cleveland', s, rig.spline) }
}

function heights(mesh: ReturnType<typeof newAcc>, placer: KitPlacer, along: number, left: number) {
  const ray = new Ray(new Vector3(placer.fx * along + placer.lx * left, 40, placer.fz * along + placer.lz * left), new Vector3(0, -1, 0))
  return hits(mesh, ray)
}

function hits(mesh: ReturnType<typeof newAcc>, ray: Ray, reach = Infinity) {
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), hit = new Vector3()
  const ys: number[] = []
  for (let i = 0; i < mesh.idx.length; i += 3) {
    a.fromArray(mesh.pos, 3 * mesh.idx[i])
    b.fromArray(mesh.pos, 3 * mesh.idx[i + 1])
    c.fromArray(mesh.pos, 3 * mesh.idx[i + 2])
    if (ray.intersectTriangle(a, b, c, false, hit) && ray.origin.distanceTo(hit) < reach) ys.push(hit.y)
  }
  return ys
}

it('leaves an open channel below both tracks on the Cuyahoga lift', () => {
  const leg = GLOBAL_LEGS.find(l => l.fromStationId === 'toledo')!
  const centre = 170795
  const span = legStructures(leg).find(b => b.startM < centre && b.endM > centre)
  expect(span?.kind).toBe('bridge')
  expect(bridgesWithoutOpening(leg).some(([a, b]) => a < centre && b > centre)).toBe(false)
  const { kit, placer } = cleveland()
  const water = newAcc()
  Array.from(buildWater(kit, placer, water, 10500))
  for (const right of [0, 4]) {
    expect(applyCrossings(0, leg.startS + centre, right, 0)).toBeLessThan(-5)
  }
  // A local dip in the quay surface exposes a crack between it and the
  // adjoining water. The cut belongs to the bed alone.
  const levels = [0, 20, 40, 52, 56, 75, 100].map(left => Math.max(...heights(water, placer, -1235, left)))
  expect(Math.max(...levels)).toBeLessThan(-0.3)
  expect(Math.max(...levels) - Math.min(...levels)).toBeLessThan(0.15)
}, 20_000)

it('carries both Waterfront tracks above the main line without ballast banks', () => {
  const { kit, placer, ex } = cleveland()
  const graph = {} as KitTrackGraph
  Array.from(buildKitTrackGraph(kit.rails, placer, ex, 2000, graph, kit.railMouths, kit.railDecks))
  const decks = graph.runs.map(r => r.pts.filter(p => Math.abs(p.ga + 990) < 20 && Math.abs(p.gl) < 6 && p.y > 1))
    .filter(points => points.length)
  expect(decks).toHaveLength(2)
  for (const p of decks.flat()) {
    expect(p.y - placer.line(p.ga).y!).toBeGreaterThan(7)
    expect(p.toe).toBeGreaterThanOrEqual(-0.55)
  }
}, 20_000)

it('keeps the Waterfront Line piers out of Front Avenue and its walks', () => {
  const { kit, placer, ex } = cleveland()
  const graph = {} as KitTrackGraph
  Array.from(buildKitTrackGraph(kit.rails, placer, ex, 2000, graph, kit.railMouths, kit.railDecks))
  const works = newAcc()
  Array.from(buildRailWorks(graph, placer, ex, works))
  const under = []
  for (let i = 0; i < works.pos.length; i += 3) {
    const x = works.pos[i], y = works.pos[i + 1], z = works.pos[i + 2]
    const a = x * placer.fx + z * placer.fz, l = x * placer.lx + z * placer.lz
    if (a > -920 && a < -892 && l > -34 && l < -19) under.push(y)
  }
  expect(under.length).toBeGreaterThan(0)
  expect(Math.min(...under)).toBeGreaterThan(4.5)
}, 20_000)

it('keeps the West 3rd walk, East 9th and Shoreway above the tracks and the lower routes open', () => {
  const { kit, placer, ex } = cleveland()
  const roads = newAcc()
  Array.from(buildRoads(kit, placer, ex, roads, 2000, { roadGraph: loadStationRoadGraph('cleveland'), omitCorridorRoads: true }))
  for (const along of [-355, -343, 334]) {
    for (const left of [0, 18]) {
      const deck = heights(roads, placer, along, left)
      expect(deck.length).toBeGreaterThan(0)
      expect(Math.min(...deck)).toBeGreaterThan(5.6)
    }
  }
  for (const left of [-172, -184]) expect(Math.max(...heights(roads, placer, -870, left))).toBeGreaterThan(8)
  const walk = heights(roads, placer, -906, -182)
  expect(Math.max(...walk) - Math.min(...walk)).toBeGreaterThan(7)
  expect(heights(roads, placer, -950, 9).some(h => h > -1 && h < 0)).toBe(true)
}, 30_000)

it('joins the West 3rd and East 9th decks to their lakefront junctions without a drop', () => {
  const { kit, placer, ex } = cleveland()
  const roads = newAcc()
  Array.from(buildRoads(kit, placer, ex, roads, 2000, { roadGraph: loadStationRoadGraph('cleveland'), omitCorridorRoads: true }))
  for (const along of [-357, 334]) {
    const road = [24, 28, 32, 36, 40, 44, 48, 52, 56, 60, 64, 68, 72]
      .map(left => Math.max(...heights(roads, placer, along, left)))
    for (let i = 1; i < road.length; i++) expect(Math.abs(road[i] - road[i - 1])).toBeLessThan(0.65)
  }
  const port = heights(roads, placer, -357, 58)
  expect(Math.max(...port) - Math.min(...port)).toBeGreaterThan(4.5)
  for (const left of [39, 43, 47, 51, 55, 59, 63, 67]) {
    expect(Math.max(...heights(roads, placer, -367, left))).toBeGreaterThan(4.5)
  }
  // The West 3rd crosswalk follows the ramp instead of hovering at the
  // upper landing. Its stripes sit just above the driving surface.
  for (const left of [76, 78, 80]) {
    const [paint, pavement] = heights(roads, placer, -357, left).sort((a, b) => b - a)
    expect(paint - pavement).toBeLessThan(0.04)
  }
  for (const left of [23, 35, 48, 55, 65]) {
    for (const along of [322, 345]) {
      expect(Math.max(...heights(roads, placer, along, left))).toBeGreaterThan(4.8)
    }
  }
  // A car in either lane must get through both spans without hitting a pier.
  for (const along of [-354, -350]) {
    const start = new Vector3(placer.fx * along - placer.lx * 65, 5, placer.fz * along - placer.lz * 65)
    expect(hits(roads, new Ray(start, new Vector3(-placer.lx, 0, -placer.lz)), 26)).toHaveLength(0)
  }
  // The raised south ramp must still pass below both Shoreway decks.
  for (const left of [-71, -75, -81, -85]) {
    const crossing = heights(roads, placer, -352, left)
    const soffit = Math.min(...crossing.filter(y => y > 5))
    const street = Math.max(...crossing.filter(y => y <= 5))
    expect(Number.isFinite(soffit - street)).toBe(true)
    expect(soffit - street).toBeGreaterThan(4.6)
  }
}, 30_000)

it('seats the West 3rd traffic lights on the deck above the port road', () => {
  const { kit, placer, ex } = cleveland()
  const masts: number[] = []
  const props: StreetProps = { lamps: [], cars: [], signals: [], signalMasts: masts, bollards: [] }
  Array.from(buildStreetProps(kit, placer, ex, props, { roadGraph: loadStationRoadGraph('cleveland') }))
  const bases: number[] = []
  for (let i = 0; i < masts.length; i += 4) {
    const x = masts[i], z = masts[i + 2]
    const a = x * placer.fx + z * placer.fz, l = x * placer.lx + z * placer.lz
    if (Math.abs(a + 357) < 12 && l > 60 && l < 70) bases.push(masts[i + 1])
  }
  expect(bases).toHaveLength(2)
  for (const y of bases) expect(y).toBeCloseTo(4.8, 1)
}, 20_000)

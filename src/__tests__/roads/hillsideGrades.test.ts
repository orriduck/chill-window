import { expect, it } from 'vitest'
import { CROSSINGS } from '../../generated/lines/saint-georges-qc-quebec-city/crossings'
import { decodeCrossings } from '../../world/crossings'
import { buildCrossing } from '../../world/stations/legCrossings'
import { buildTownRoad, prepareRoadTileLayout, type TownRoad } from '../../world/stations/legRoads'
import { newAcc, ROAD_MARK_CODE, roadLiftM, smoothLockedVerticalProfile } from '../../world/stations/StationKitGeometry'
// @ts-expect-error untyped build tool
import { clearanceSweep } from '../../../tools/station-packs/clearance.mjs'

const world = (past: number, lat: number) => ({ x: lat, z: -past })
const anchor = { x: 0, y: 0, z: 0 }

it('keeps the lower end of a transverse Alpine street on the hillside in both directions', () => {
  for (const points of [[[0, 0], [0, 320]], [[0, 320], [0, 0]]] as TownRoad['points'][]) {
    const road: TownRoad = { points, cls: 6, halfM: 3, oneway: false, from: 0, to: 0 }
    const ground = (x: number) => 40 + 0.18 * Math.max(0, x - 16)
    const layout = prepareRoadTileLayout([road], world, ground)
    buildTownRoad(newAcc(), road, world, ground, anchor, -Infinity, undefined, layout)
    const rows = layout.laid.get(road)!.samples.filter(r => r !== null)
    expect(rows.length).toBeGreaterThan(30)
    for (const r of rows) {
      expect(r.left).toBeGreaterThanOrEqual(ground(r.x) - 0.001)
      expect(r.left - ground(r.x)).toBeLessThanOrEqual(2.01)
    }
    expect(rows[0].left).toBeCloseTo(ground(points[0][1]))
    expect(rows.at(-1)!.left).toBeCloseTo(ground(points[1][1]))
  }
})

it('keeps the Sainte-Foy escarpment climb connected without lifting the road below the overpass', () => {
  const way = (points: TownRoad['points'], cls = 0, bridge = false): TownRoad => ({
    points, cls, bridge, halfM: 5, oneway: true, continuousGrade: true,
    from: Math.min(...points.map(p => p[0])), to: Math.max(...points.map(p => p[0]))
  })
  const approach = way([[0, 0], [160, 0]])
  const deck = way([[160, 0], [192, 0]], 0, true)
  const bank = way([[192, 0], [456, 0]])
  const under = way([[176, -35], [176, 35]], 3)
  const ground = (_x: number, z: number) => 35 + Math.max(0, -z - 192) * 0.08
  const layout = prepareRoadTileLayout([approach, deck, bank, under], world, ground)
  for (const road of [approach, deck, bank]) {
    const mesh = newAcc()
    buildTownRoad(mesh, road, world, ground, anchor, -Infinity, undefined, layout)
    // Check emitted asphalt all the way to each mapped end. A clipped ramp
    // must fail even if the unrendered profile still has the right elevations.
    const spans: [number, number][] = []
    for (let i = 0; i < mesh.idx.length; i += 3) {
      const ids = mesh.idx.slice(i, i + 3)
      const past = ids.map(j => -mesh.pos[3 * j + 2])
      const start = Math.min(...past), end = Math.max(...past)
      if (Math.round(mesh.tint[4 * ids[0] + 3] * 255) === ROAD_MARK_CODE + road.cls) spans.push([start, end])
      // No wall may enter the lower street's four metres of clear height.
      if (end > 171 && start < 181 && Math.abs(mesh.nrm[3 * ids[0] + 1]) < 0.2) {
        expect(Math.min(...ids.map(j => mesh.pos[3 * j + 1]))).toBeGreaterThanOrEqual(35 + roadLiftM(3) + 4)
      }
    }
    let pavedTo = road.from
    for (const [start, end] of spans.sort((a, b) => a[0] - b[0])) {
      expect(start).toBeLessThanOrEqual(pavedTo + 0.001)
      pavedTo = Math.max(pavedTo, end)
    }
    expect(pavedTo).toBeCloseTo(road.to)
  }
  const rows = (r: TownRoad) => layout.laid.get(r)!.samples.filter(s => s !== null)
  expect(rows(approach)[0].left).toBeCloseTo(35)
  expect(rows(bank)[0].left - 35).toBeLessThan(6)
  expect(rows(deck).at(-1)!.left).toBeCloseTo(rows(bank)[0].left)
  const floor = Math.max(...rows(under).map(r => r.left)) + roadLiftM(3)
  const overlap = rows(deck).filter(r => Math.abs(r.z + 176) <= 5)
  expect(overlap.length).toBeGreaterThan(0)
  for (const r of overlap) expect(r.left + roadLiftM(0) - 0.85 - floor).toBeGreaterThanOrEqual(4)
})

it('seats the sloping Québec km 9.676 skew apron below both train envelopes', () => {
  const c = decodeCrossings(CROSSINGS).find(r => r.kind === 'level' && r.from < 9676 && r.to > 9676)!
  const railY = (past: number) => -0.017 * (past - 9671)
  const acc = newAcc()
  buildCrossing(acc, c, [c], { world, railY, anchor, track2: () => 4.2, steelBridges: true,
    ground: (_x, z) => railY(-z) - 0.6, dryM: -Infinity })
  expect(acc.idx.length).toBeGreaterThan(0)
  const track = (x: number) => Array.from({ length: 60 }, (_, i) => {
    const d = 9610 + i * 2
    return { x, y: railY(d), z: -d, d }
  })
  const main = track(0), second = track(4.2)
  expect(clearanceSweep({ main, second })(acc)).toEqual([])
  expect(clearanceSweep({ main: main.reverse(), second: second.reverse() })(acc)).toEqual([])
})

it('keeps a climb with a flat summit attached to the lower Hudson junction in either direction', () => {
  // Knickerbocker Road near km 16.46 gains 44 m in 581 m. The mean
  // grade conceals the 17% climb just above River Road.
  const ground = (x: number) => 4.2 + 0.17 * Math.min(x, 160) + 0.08 * Math.min(Math.max(x - 160, 0), 210)
  for (const points of [[[0, 0], [0, 581]], [[0, 581], [0, 0]]] as TownRoad['points'][]) {
    const road: TownRoad = { points, cls: 6, halfM: 3, oneway: false, from: 0, to: 0 }
    const layout = prepareRoadTileLayout([road], world, ground)
    buildTownRoad(newAcc(), road, world, ground, anchor, -Infinity, undefined, layout)
    const rows = layout.laid.get(road)!.samples.filter(r => r !== null)
    expect(rows.length).toBeGreaterThan(70)
    for (const [i, r] of rows.entries()) {
      const y = (r.left + r.right) / 2 + r.crown
      expect(y).toBeGreaterThanOrEqual(ground(r.x) - 0.001)
      expect(y - ground(r.x)).toBeLessThanOrEqual(2.1)
      if (!i) continue
      const p = rows[i - 1]
      const rise = Math.abs(y - (p.left + p.right) / 2 - p.crown)
      expect(rise / (r.along - p.along)).toBeLessThan(0.26)
    }
  }
})

it('keeps a long hillside grounded on both sides of a short DEM spike in either direction', () => {
  const ground = (x: number) => 40 + 0.17 * x + (Math.abs(x - 240) < 3 ? 8 : 0)
  for (const points of [[[0, 0], [0, 480]], [[0, 480], [0, 0]]] as TownRoad['points'][]) {
    const road: TownRoad = { points, cls: 6, halfM: 3, oneway: false, from: 0, to: 0 }
    const layout = prepareRoadTileLayout([road], world, ground)
    buildTownRoad(newAcc(), road, world, ground, anchor, -Infinity, undefined, layout)
    const rows = layout.laid.get(road)!.samples.filter(r => r !== null)
    expect(rows.some(r => Math.abs(r.x - 240) < 3)).toBe(true)
    for (const r of rows) {
      expect(r.left).toBeGreaterThanOrEqual(ground(r.x) - 0.001)
      if (Math.abs(r.x - 240) > 32) expect(r.left - ground(r.x)).toBeLessThanOrEqual(2.1)
    }
  }
})

it('keeps the approach to an isolated cliff beyond a locked junction', () => {
  const along = Array.from({ length: 101 }, (_, i) => i * 4)
  const floor = along.map(x => 0.18 * Math.min(x, 200) + (x >= 300 ? 7 : 0))
  const road = floor.slice()
  const locks = along.map(x => x % 200 === 0)
  smoothLockedVerticalProfile(along, road, locks, 0.08, floor, { reachM: 24, raiseM: 4 })
  expect(road[50]).toBe(floor[50])
  // The climb before the junction must not release the approach after it.
  expect(road[75] - road[74]).toBeLessThan(4)
})

it('spans a short trench when a separate climb fits the overall grade budget', () => {
  const along = Array.from({ length: 101 }, (_, i) => i * 4)
  const floor = along.map(x => 0.18 * Math.min(x, 80) - (Math.abs(x - 300) < 12 ? 18 : 0))
  const road = floor.slice()
  smoothLockedVerticalProfile(along, road, along.map(x => x === 0 || x === 400), 0.08, floor, { reachM: 24, raiseM: 4 })
  expect(road[75]).toBeGreaterThanOrEqual(floor[72] - 12 * 0.08 - 0.001)
})

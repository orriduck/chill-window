import { describe, expect, it } from 'vitest'
import { applyCrossingsList, decodeCrossings, type Crossing } from '../../world/crossings'
import { buildTownRoad, buildTownRoadJunctions, decodeRoads, giveWayToCrossings, prepareRoadTileLayout, type TownRoad } from '../../world/stations/legRoads'
import { buildCrossing, crossingHeights } from '../../world/stations/legCrossings'
import { newAcc, ROAD_MARK_CODE, type Acc } from '../../world/stations/StationKitGeometry'
import { CROSSINGS } from '../../generated/lines/saint-georges-qc-quebec-city/crossings'
import { ROADS } from '../../generated/lines/saint-georges-qc-quebec-city/roads'
import { registerSceneryPoint } from '../../world/sceneryRegistration'

const anchor = { x: 0, y: 0, z: 0 }
const world = (past: number, right: number) => ({ x: past, z: right })
const road = (points: [number, number][], halfM: number, continuousGrade = true): TownRoad => ({ cls: 6, halfM, oneway: false, bridge: false, continuousGrade, points, from: Math.min(...points.map(p => p[0])), to: Math.max(...points.map(p => p[0])) })
function asphalt(acc: Acc, code: number) {
  const rows: number[][] = []
  for (let i = 0; i < acc.pos.length / 3; i++) if (Math.abs(acc.tint[i * 4 + 3] * 255 - code) < 0.01) rows.push(acc.pos.slice(i * 3, i * 3 + 3))
  return rows
}
function maxGrade(acc: Acc) {
  let max = 0
  for (let i = 0; i < acc.idx.length; i += 3) {
    const ids = acc.idx.slice(i, i + 3)
    if (Math.round(acc.tint[ids[0] * 4 + 3] * 255) < ROAD_MARK_CODE) continue
    const [a, b, c] = ids.map(k => acc.pos.slice(k * 3, k * 3 + 3)), u = b.map((x, k) => x - a[k]), v = c.map((x, k) => x - a[k])
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    if (Math.abs(n[1]) > 1e-10) max = Math.max(max, Math.hypot(n[0], n[2]) / Math.abs(n[1]))
  }
  return max
}

describe('open-line source handoffs', () => {
  it('keeps approach fill from rising backwards under an open deck', () => {
    const c: Crossing = { kind: 'over', cls: 5, halfM: 3, oneway: true, pave: [false, false], stairs: [false, false], points: [[20, 0], [30, 8], [70, 8], [80, 0]].map(([lat, h], i) => ({ past: 0, lat, h, run: [0, 10, 50, 60][i] })), mid: 1, lo: 1, hi: 2, span: null, from: 0, to: 0, low: null, reachM: 30 }
    expect(applyCrossingsList(0, 0, 45, 0, [c])).toBeGreaterThan(1)
    const fixed = { ...c, boundedApproach: true }
    expect(applyCrossingsList(0, 0, 45, 0, [fixed])).toBe(0)
    expect(applyCrossingsList(0, 0, 25, 0, [fixed])).toBeCloseTo(applyCrossingsList(0, 0, 25, 0, [c]), 10)
  })

  it('hands an entirely crossing-owned mouth buffer back without removing a real outside short edge', () => {
    const c: Crossing = { kind: 'over', boundedApproach: true, cls: 0, halfM: 5.5, oneway: true, pave: [false, false], stairs: [false, false], points: [0, 10, 20].map(past => ({ past, lat: 0, h: 0, run: past })), mid: 1, lo: 0, hi: 2, span: null, from: 0, to: 20, low: null, reachM: 20 }
    const inside = { ...road([[0, 0], [3.04, 0]], 7.5), cls: 0 }, outside = { ...road([[-3.994, 0], [0, 0]], 7.5), cls: 0 }
    const result = giveWayToCrossings({ roads: [outside, inside], longestM: 4 }, [c])
    expect(result.roads).toEqual([outside])
    expect(giveWayToCrossings({ roads: [inside], longestM: 4 }, [{ ...c, boundedApproach: false }]).roads).toEqual([inside])
  })

  it('carries a bridge width taper through a short outside buffer into its full approach', () => {
    const a = { ...road([[-40, 0], [-3.04, 0]], 7.5), cls: 0 }, b = { ...road([[-3.04, 0], [0, 0]], 7.5), cls: 0 }
    const c: Crossing = { kind: 'over', boundedApproach: true, cls: 0, halfM: 5.5, oneway: true, pave: [false, false], stairs: [false, false], points: [0, 10, 20].map(past => ({ past, lat: 0, h: 0, run: past })), mid: 1, lo: 0, hi: 2, span: null, from: 0, to: 20, low: null, reachM: 20 }
    const ground = () => 0, place = { world, railY: () => 0, track2: () => 4.2, ground, anchor, dryM: -Infinity }
    const layout = prepareRoadTileLayout([a, b], world, ground, [c], place.railY, -Infinity, undefined, undefined, q => crossingHeights(q, place))
    for (const r of [a, b]) buildTownRoad(newAcc(), r, world, ground, anchor, -Infinity, undefined, layout)
    const left = layout.laid.get(a)!.samples.at(-1)!, right = layout.laid.get(b)!.samples[0]!, end = layout.laid.get(b)!.samples.at(-1)!
    expect(left.halfL).toBeCloseTo(right.halfL, 8)
    expect(right.halfL).toBeLessThan(6)
    expect(end.halfL).toBeCloseTo(c.halfM, 8)
    for (const sign of [-1, 1]) {
      expect(left.x + left.lx * left.halfL * sign).toBeCloseTo(right.x + right.lx * right.halfL * sign, 8)
      expect(left.z + left.lz * left.halfL * sign).toBeCloseTo(right.z + right.lz * right.halfL * sign, 8)
    }
  })

  it('hands the A740 bridge to its actual shared source-node road', () => {
    const target = registerSceneryPoint(ROADS.registration, 107779.5, -141.5)
    const crossings = decodeCrossings(CROSSINGS), town = decodeRoads(ROADS)
    const same = (p: { past: number; lat: number }) => Math.hypot(p.past - target.past, p.lat - target.right) < 1e-6
    const bridge = crossings.filter(c => c.kind === 'over' && c.cls === 0 && same(c.points.at(-1)!))
    const streets = town.roads.filter(r => r.cls === 0 && r.points.some(([p, l]) => Math.hypot(p - target.past, l - target.right) < 1e-6))
    expect(bridge).toHaveLength(1)
    expect(streets.length).toBeGreaterThan(0)
  })

  it('closes the complete bend width without a low outside apron or a steep inner triangle', () => {
    const a = road([[-40, 0], [-8, 0], [0, 0]], 3), b = road([[0, 0], [30, 16]], 2.75)
    const ground = (x: number) => 10 + x * 0.08
    const layout = prepareRoadTileLayout([a, b], world, ground)
    const aa = newAcc(), bb = newAcc(), joints = newAcc()
    buildTownRoad(aa, a, world, ground, anchor, -Infinity, undefined, layout)
    buildTownRoad(bb, b, world, ground, anchor, -Infinity, undefined, layout)
    buildTownRoadJunctions(joints, [a, b], -100, 100, world, ground, anchor, -Infinity, undefined, layout)
    const end = asphalt(aa, ROAD_MARK_CODE + 6).slice(-2), start = asphalt(bb, ROAD_MARK_CODE + 6).slice(0, 2)
    for (let i = 0; i < 2; i++) for (let k = 0; k < 3; k++) expect(end[i][k]).toBeCloseTo(start[i][k], 8)
    expect(joints.idx).toHaveLength(0)
    expect(maxGrade(aa)).toBeLessThanOrEqual(0.08000001)
    expect(maxGrade(bb)).toBeLessThanOrEqual(0.08000001)
  })

  it('keeps an unregistered line on its existing junction path', () => {
    const a = road([[-40, 0], [0, 0]], 3, false), b = road([[0, 0], [30, 16]], 2.75, false)
    const ground = () => 0, layout = prepareRoadTileLayout([a, b], world, ground)
    for (const r of [a, b]) buildTownRoad(newAcc(), r, world, ground, anchor, -Infinity, undefined, layout)
    expect(layout.miteredEnds?.size ?? 0).toBe(0)
  })

  it('shares the final bridge approach height and both physical edges with its continuation', () => {
    const a = { ...road([[0, 0], [35, 0]], 2.75), cls: 0 }
    const c: Crossing = { kind: 'over', cls: 0, halfM: 3.5, oneway: true, pave: [false, false], stairs: [false, false], points: [-30, -20, -10, 0].map((past, i) => ({ past, lat: 0, h: 1, run: i * 10 })), mid: 1, lo: 1, hi: 2, span: null, from: -30, to: 0, low: null, reachM: 20 }
    const ground = () => 0, place = { world, railY: () => 0, track2: () => 4.2, ground, anchor, dryM: -Infinity }
    const layout = prepareRoadTileLayout([a], world, ground, [c], place.railY, -Infinity, undefined, undefined, q => crossingHeights(q, place))
    const r = newAcc(), crossing = newAcc()
    buildTownRoad(r, a, world, ground, anchor, -Infinity, undefined, layout)
    buildCrossing(crossing, c, [c], { ...place, joints: layout.crossingJoints(c) })
    const end = asphalt(crossing, ROAD_MARK_CODE).slice(-2), start = asphalt(r, ROAD_MARK_CODE).slice(0, 2)
    for (let i = 0; i < 2; i++) for (let k = 0; k < 3; k++) expect(end[i][k]).toBeCloseTo(start[i][k], 7)
  })
})

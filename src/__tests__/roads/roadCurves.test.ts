import { expect, it } from 'vitest'
import { CROSSINGS } from '../../generated/lines/brunswick-waterville-me/crossings'
import { decodeCrossings } from '../../world/crossings'
import { crossingHeights } from '../../world/stations/legCrossings'
import { buildTownRoad, prepareRoadTileLayout, type TownRoad } from '../../world/stations/legRoads'
import { newAcc, roadLiftM } from '../../world/stations/StationKitGeometry'

type Point = [number, number]
const origin = { x: 0, y: 0, z: 0 }
const world = (x: number, z: number) => ({ x, z })
const level = () => 0
const street = (points: Point[]): TownRoad => ({
  cls: 4, oneway: false, halfM: 3, points,
  from: Math.min(...points.map(p => p[0])), to: Math.max(...points.map(p => p[0]))
})

function pavement(points: Point[], others: TownRoad[] = []) {
  const road = street(points), acc = newAcc()
  const layout = prepareRoadTileLayout([road, ...others], world, level)
  buildTownRoad(acc, road, world, level, origin, -Infinity, undefined, layout)
  const middle: Point[] = []
  for (let i = 0; i < acc.pos.length; i += 6) {
    const [x, , z, u, , v] = acc.pos.slice(i, i + 6)
    middle.push([(x + u) / 2, (z + v) / 2])
  }
  return middle
}

function peakTurn(points: Point[]) {
  return Math.max(...points.slice(1, -1).map(([x, z], i) => {
    const dx = x - points[i][0], dz = z - points[i][1]
    const ux = points[i + 2][0] - x, uz = points[i + 2][1] - z
    return Math.abs(Math.atan2(dx * uz - dz * ux, dx * ux + dz * uz)) * 180 / Math.PI
  }))
}

it('follows a surveyed arc through every pin without an elbow in the painted centre', () => {
  const arc = Array.from({ length: 7 }, (_, i): Point => [25 * Math.sin(i * 0.4), 25 * Math.cos(i * 0.4)])
  const mid = pavement(arc)
  for (const [x, z] of arc) expect(mid.some(([u, v]) => Math.hypot(x - u, z - v) < 1e-6)).toBe(true)
  expect(peakTurn(mid)).toBeLessThan(10)
  for (const [x, z] of mid) {
    // At the two fixed endpoint tangents the arc eases back onto the chord.
    // In the free span the radial error must stay within the tessellation budget.
    const angle = Math.atan2(x, z), easing = angle < 0.4 || angle > 2
    expect(Math.abs(Math.hypot(x, z) - 25)).toBeLessThan(easing ? 0.30 : 0.035)
  }
})

it('keeps square corners, switchbacks and the shared arm of a T on their surveyed chords', () => {
  for (const end of [[20, 50], [2, 37], [40, 38]] as Point[]) {
    const turn: Point[] = [[0, 30], [20, 30], end]
    const mid = pavement(turn, end[0] === 40 ? [street([[20, 30], [20, 10]])] : [])
    for (const [x, z] of mid) {
      const error = Math.abs((x - 20) * (end[1] - 30) - (z - 30) * (end[0] - 20))
      expect(Math.min(Math.abs(z - 30), error)).toBeLessThan(1e-6)
    }
    expect(mid).toContainEqual([20, 30])
  }
})

it('eases the Dalton Road approach without moving either panel edge', () => {
  const c = decodeCrossings(CROSSINGS).find(r => r.kind === 'level' && Math.abs(r.points[r.mid].past - 60232) < 20)!
  const rows = crossingHeights(c, { world, railY: level, track2: () => 4.2, ground: level, anchor: origin, dryM: -Infinity })
  const mid = rows.flatMap(p => p && p.z < -4 ? [[p.x, p.z] as Point] : [])
  expect(peakTurn(mid)).toBeLessThan(16)
  for (const edge of [-2.2, 6.4]) expect(rows.some(p => p && Math.abs(p.z - edge) < 1e-6)).toBe(true)
})

it('leaves a turning loop and a crossing between two survey nodes on their original chords', () => {
  const loop = Array.from({ length: 13 }, (_, i): Point => [20 * Math.sin(i * Math.PI / 6), 20 * Math.cos(i * Math.PI / 6)])
  const bend: Point[] = [[0, 40], [20, 40], [40, 50]]
  for (const [points, others] of [[loop, []], [bend, [street([[12, 25], [12, 55]])]]] as const) {
    const mid = pavement(points, [...others])
    for (const [x, z] of mid) {
      const error = points.slice(1).map(([u, v], i) => {
        const [a, b] = points[i]
        return Math.abs((x - a) * (v - b) - (z - b) * (u - a)) / Math.hypot(u - a, v - b)
      })
      expect(Math.min(...error)).toBeLessThan(1e-6)
    }
  }
})

it('keeps both sloping pavement edges on the solved grade and the paint at its survey distance', () => {
  const road = street([[0, 60], [15, 60], [27, 69], [42, 69]])
  const ground = (x: number) => 0.02 * x
  const acc = newAcc(), layout = prepareRoadTileLayout([road], world, ground)
  buildTownRoad(acc, road, world, ground, origin, -Infinity, undefined, layout)
  const rows = layout.laid.get(road)!.samples
  expect(acc.pos.length / 6).toBeGreaterThan(rows.length)
  for (const row of rows) {
    const j = acc.span.findIndex((v, i) => i % 4 === 1 && Math.abs(v - row!.along) < 1e-6)
    expect(j).toBeGreaterThan(0)
    const y = (j - 1) / 4 * 6 + 1, lift = roadLiftM(road.cls)
    expect(acc.pos[y]).toBeCloseTo(row!.left + row!.crown + lift, 6)
    expect(acc.pos[y + 3]).toBeCloseTo(row!.right + row!.crown + lift, 6)
  }
})

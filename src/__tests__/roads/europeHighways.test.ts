import { expect, it } from 'vitest'
import { MEASURED_LINES } from '../../generated/lines'
import { decodeCrossings, type Crossing } from '../../world/crossings'
import { decodeRoads, prepareRoadTileLayout, type TownRoad } from '../../world/stations/legRoads'

/** A rider sees the end of a motorway this far from the line, and no further. */
const SEEN_M = 400
const KIT_M = 1_700

it.each(['zurich-sargans', 'sargans-innsbruck', 'innsbruck-salzburg'])('no motorway breaks off beside the line %s', async (id) => {
  const line = MEASURED_LINES.find((l) => l.id === id)!, data = await line.roads!(), { roads, portals = [] } = decodeRoads(data)
  const crossings = decodeCrossings((await line.loadCrossings!()))
  const ends = roads.flatMap((r) => [r.points[0], r.points[r.points.length - 1]].map((at) => ({ r, at })))
  const meets = (at: readonly [number, number], q: readonly [number, number], m: number) => Math.hypot(at[0] - q[0], at[1] - q[1]) < m
  const last = Math.max(...roads.map((r) => r.to))
  const broken = ends.filter(({ r, at }) => r.cls === 0 && Math.abs(at[1]) < SEEN_M && at[0] > KIT_M && at[0] < last - KIT_M
    && !portals.some((p) => meets(at, p, 8))
    && !crossings.some((c) => [c.points[0], c.points[c.points.length - 1]].some((p) => meets(at, [p.past, p.lat], 16)))
    && !roads.some((o) => o !== r && o.from < at[0] + 4 && o.to > at[0] - 4 && o.points.some((p) => meets(at, p, 4))))
  expect(broken.map(({ at }) => `${Math.round(at[0])} m, ${Math.round(at[1])} m to the side`)).toEqual([])
})

const motorway = (points: TownRoad['points']): TownRoad => ({ cls: 0, oneway: true, halfM: 5.75, points, from: points[0][0], to: points[points.length - 1][0] })
const world = (past: number, lateralM: number) => ({ x: lateralM, z: past })

it('keeps a motorway even over rough land, and open where a spur is low', () => {
  const road = motorway(Array.from({ length: 31 }, (_, i) => [i * 40, 60])), rough = (_x: number, z: number) => 10 + 2.5 * Math.sin(z / 30)
  const layout = prepareRoadTileLayout([road], world, rough, [], undefined, -Infinity, undefined, { cover: () => -Infinity, water: () => -Infinity, seen: new WeakMap() })
  const { dists, ys } = layout.bridges.get(road)!
  expect(ys.every((y) => y !== null && Number.isFinite(y))).toBe(true)
  const grades = ys.slice(1).map((y, i) => Math.abs(y! - ys[i]!) / (dists[i + 1] - dists[i]))
  expect(Math.max(...grades)).toBeLessThan(0.055)
})

const land = () => ({ cover: () => -Infinity, water: () => -Infinity, seen: new WeakMap() })
const over = (points: [number, number, number][]): Crossing => ({ kind: 'over', cls: 1, halfM: 5.5, oneway: false, pave: [false, false], stairs: [false, false], points: points.map(([past, lat, h], i) => ({ past, lat, h, run: i * 50 })), mid: 1, lo: 0, hi: points.length - 1, span: null, from: points[0][0], to: points[points.length - 1][0], low: null, reachM: 34 })

it('leaves a street on the ground where a motorway bridge goes over it', () => {
  const street = (from: number, to: number, bridge = false): TownRoad => ({ cls: 3, oneway: false, halfM: 3.5, bridge, points: [[from, -14], [to, -14]], from, to })
  const short = street(95, 105, true), deck = over([[40, -80, 12], [100, -20, 12], [160, 40, 12]])
  const layout = prepareRoadTileLayout([street(0, 95), short, street(105, 200)], world, () => 5, [deck], () => 5, -Infinity, undefined, land())
  expect(Math.max(...layout.bridges.get(short)!.ys.map((y) => y!))).toBeLessThan(6)
})

it('keeps both carriageways of a motorway level where the upper one rests on the slope', () => {
  const piece = (side: number, from: number, to: number, bridge: boolean): TownRoad => ({ ...motorway(Array.from({ length: (to - from) / 20 + 1 }, (_, i) => [from + i * 20, side])), bridge })
  const slope = (x: number, z: number) => 10 - 0.3 * (x + 48) + (z > 120 && z < 320 ? 1.5 * Math.sin(((z - 120) / 200) * Math.PI) : 0)
  const upper = piece(-48, 120, 320, true), lower = piece(-36.5, 125, 325, true)
  const layout = prepareRoadTileLayout([piece(-48, 0, 120, false), upper, piece(-48, 320, 440, false), piece(-36.5, 5, 125, false), lower, piece(-36.5, 325, 445, false)], world, slope, [], undefined, -Infinity, undefined, land())
  for (let d = 10; d < 190; d += 10) {
    const y = layout.deckAt(upper, d)!
    expect(y).toBeGreaterThan(slope(-48 - 5.75, 120 + d) - 0.3)
    expect(Math.abs(y - layout.deckAt(lower, d - 5)!)).toBeLessThan(0.35)
  }
})

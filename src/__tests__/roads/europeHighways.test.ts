import { expect, it } from 'vitest'
import { MEASURED_LINES } from '../../generated/lines'
import { decodeCrossings } from '../../world/crossings'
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

import { expect, it } from 'vitest'
// @ts-expect-error plain JavaScript tool
import { roadShape } from '../../../tools/station-refs/lib/roadShape.mjs'
import { giveWayToCrossings, type TownRoad } from '../../world/stations/legRoads'
import type { Crossing } from '../../world/crossings'

const way = (cls: number, x: number, y: number, halfM: number, up = true) => {
  const line = Array.from({ length: 21 }, (_, i) => { const z = (up ? i : 20 - i) * 5, side = up ? -1 : 1; return [[x + side * halfM, y, z], [x - side * halfM, y, z]] })
  return { cls, oneway: cls <= 1, line }
}

function faultsOf(streets: ReturnType<typeof way>[], boxes: unknown[] = []) {
  const kinds = new Set<string>()
  const asphalt = (x: number, z: number) => streets.flatMap((s) => {
    const xs = s.line[0].map((p) => p[0])
    return x > Math.min(...xs) && x < Math.max(...xs) && z > 0 && z < 100 ? [{ y: s.line[0][0][1], cls: s.cls, oneway: s.oneway }] : []
  })
  roadShape({ boxes, streets, asphalt }, () => 0, (kind: string) => kinds.add(kind))
  return [...kinds]
}

it('finds a bridge support in a street, and a step between the two halves of a motorway', () => {
  const block = { ring: [[-3, 48], [3, 48], [3, 52], [-3, 52]], y0: -1, y1: 9 }
  expect(faultsOf([way(3, 0, 0.1, 6)], [block])).toContain('support-in-street')
  expect(faultsOf([way(3, 40, 0.1, 6)], [block])).toEqual([])
  expect(faultsOf([way(0, 0, 1.3, 5), way(0, 11, 0.1, 5, false)])).toContain('median-step')
  expect(faultsOf([way(0, 0, 0.2, 5), way(0, 11, 0.1, 5, false)])).toEqual([])
})

it('lays the street of a crossing once', () => {
  const road: TownRoad = { cls: 6, oneway: false, halfM: 2.5, points: [[100, -60], [100, 60]], from: 100, to: 100 }
  const at = (lat: number) => ({ past: 100, lat, h: 0, run: lat + 20 }), crossing = { kind: 'under', cls: 6, halfM: 2.5, points: [at(-20), at(20)], from: 100, to: 100 } as unknown as Crossing
  const left = giveWayToCrossings({ roads: [road], longestM: 0 }, [crossing]).roads
  expect(left.map((r) => r.points.map((p) => p[1]))).toEqual([[-60, -20], [20, 60]])
})

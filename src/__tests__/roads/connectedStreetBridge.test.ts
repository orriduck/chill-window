import { expect, it } from 'vitest'
import { buildTownRoad, prepareRoadTileLayout, type TownRoad } from '../../world/stations/legRoads'
import { newAcc, roadLiftM } from '../../world/stations/StationKitGeometry'

it('carries both bridge approaches continuously above the full width of a lower road', () => {
  const road = (a: number, b: number, bridge = false): TownRoad => ({ cls: 4, oneway: false, halfM: 6.25, points: [[a, 0], [b, 0]], from: a, to: b, bridge, continuousGrade: true })
  const roads = [road(0, 40), road(40, 60, true), road(60, 100)]
  const world = (past: number, lateral: number) => ({ x: lateral, z: past })
  const ground = (x: number, z: number) => z > 40 && z < 60 ? -2 : 1 + (x > 0 ? 2 : 0)
  // The far lane of the lower road is higher than its centre. Clearance must
  // cover the actual overlapping asphalt, including that high outer corner.
  const faces: [number, number, number][][] = [[[-15, 2, 45], [15, 3, 45], [15, 3, 55]], [[-15, 2, 45], [15, 3, 55], [-15, 2, 55]]]
  const crossing = { kind: 'under', cls: 0, halfM: 5, points: [{ past: 45, lat: -15, h: 2 }, { past: 55, lat: 15, h: 3 }], from: 45, to: 55 }
  const layout = prepareRoadTileLayout(roads, world, ground, [crossing] as unknown as Parameters<typeof prepareRoadTileLayout>[3], () => 0, -Infinity, undefined, undefined, undefined, undefined, () => faces)
  for (const r of roads) {
    const acc = newAcc()
    buildTownRoad(acc, r, world, ground, { x: 0, y: 0, z: 0 }, -Infinity, undefined, layout)
    expect(acc.idx.length).toBeGreaterThan(0)
  }
  const laid = roads.map(r => layout.laid.get(r)!.samples.filter(s => s !== null))
  for (const rows of laid) for (let i = 0; i < rows.length; i++) {
    expect(Math.abs(rows[i].left - rows[i].right)).toBeLessThan(0.001)
    if (i) expect(Math.abs(rows[i].left - rows[i - 1].left) / (rows[i].along - rows[i - 1].along)).toBeLessThanOrEqual(0.08001)
  }
  expect(Math.abs(laid[0].at(-1)!.left - laid[1][0].left)).toBeLessThan(0.001)
  expect(Math.abs(laid[1].at(-1)!.right - laid[2][0].right)).toBeLessThan(0.001)
  for (const r of laid[1].filter(r => r.z >= 45 && r.z <= 55)) {
    const lowerAtEdge = 2 + (6.25 + 15) / 30
    expect(r.left + roadLiftM(4) - 0.85 - lowerAtEdge).toBeGreaterThanOrEqual(4)
  }
})

import { expect, it } from 'vitest'
import { buildTownRoad, buildTownRoadJunctions, prepareRoadTileLayout, type TownRoad } from '../../world/stations/legRoads'
import { newAcc, roadLiftM } from '../../world/stations/StationKitGeometry'

const world = (x: number, z: number) => ({ x, z })
const anchor = { x: 0, y: 0, z: 0 }
const road = (cls: number, halfM: number, points: TownRoad['points']): TownRoad => ({
  cls, halfM, points, oneway: false, from: Math.min(...points.map(p => p[0])), to: Math.max(...points.map(p => p[0]))
})

function triangles(acc: ReturnType<typeof newAcc>) {
  const faces = []
  for (let i = 0; i < acc.idx.length; i += 3) {
    const ids = acc.idx.slice(i, i + 3)
    faces.push({ ny: acc.nrm[ids[0] * 3 + 1], points: ids.map(j => acc.pos.slice(j * 3, j * 3 + 3)) })
  }
  return faces
}

it('carries a retained highway over a lower track with a solid fascia, soffit and four clear metres', () => {
  const highway = road(1, 6, [[-20, 0], [20, 0]])
  const track = road(11, 1.5, [[-3, -20], [1, -4]])
  const ground = (_x: number, z: number) => z < -2 ? 0 : 6
  const layout = prepareRoadTileLayout([highway, track], world, ground)
  const acc = newAcc()
  buildTownRoad(acc, highway, world, ground, anchor, -Infinity, undefined, layout)
  const faces = triangles(acc)
  const over = faces.filter(f => f.points.some(p => p[0] <= 0) && f.points.some(p => p[0] >= 0))
  const soffit = over.filter(f => f.ny < -0.9)
  expect(soffit.length).toBeGreaterThan(0)
  const rim = over.filter(f => f.ny === 0 && f.points.every(p => p[2] === -6))
  expect(rim.length).toBeGreaterThan(0)
  const bottom = Math.min(...soffit.flatMap(f => f.points.map(p => p[1])))
  expect(bottom - roadLiftM(track.cls)).toBeGreaterThanOrEqual(4)
  expect(Math.min(...rim.flatMap(f => f.points.map(p => p[1])))).toBeCloseTo(bottom)
  expect(Math.max(...rim.flatMap(f => f.points.map(p => p[1]))) - bottom).toBeGreaterThan(0.8)
})

it('opens the stone wall and junction apron only at the hillside access track and seats the coping on both wings', () => {
  for (const reverse of [false, true]) {
    const arms = [road(2, 5.5, [[-30, 0], [0, 0]]), road(2, 5.5, [[0, 0], [30, 0]])]
    const track = road(11, 1.5, [[0, -28], [0, -6], [0, 0]])
    if (reverse) track.points.reverse()
    const ground = (_x: number, z: number) => 10 + Math.min(0, z) * 0.28
    const layout = prepareRoadTileLayout([...arms, track], world, ground)
    const acc = newAcc()
    for (const r of arms) buildTownRoad(acc, r, world, ground, anchor, -Infinity, undefined, layout)
    buildTownRoadJunctions(acc, [...arms, track], -50, 50, world, ground, anchor, -Infinity, undefined, layout)
    const wall = triangles(acc).filter(f => f.ny === 0 && f.points.every(p => Math.abs(p[2] + 5.5) < 0.01))
    for (const side of [-1, 1]) {
      const wing = wall.filter(f => f.points.every(p => p[0] * side > 0))
      expect(Math.min(...wing.flatMap(f => f.points.map(p => p[0] * side)))).toBeCloseTo(1.5)
      const seam = wing.flatMap(f => f.points).filter(p => Math.abs(p[0] - side * 15) < 0.001)
      const heights = [...new Set(seam.map(p => p[1]))].sort((a, b) => b - a)
      expect(heights).toHaveLength(3)
      expect(heights[0] - heights[1]).toBeCloseTo(0.22)
    }
    expect(wall.every(f => f.points.every(p => p[0] >= 1.499) || f.points.every(p => p[0] <= -1.499))).toBe(true)
    const access = newAcc()
    buildTownRoad(access, track, world, ground, anchor, -Infinity, undefined, layout)
    const lip = triangles(access).filter(f => f.ny > 0.9).flatMap(f => f.points.filter(p => p[2] === -6))
    expect(Math.min(...lip.map(p => p[1]))).toBeGreaterThan(9.8)
  }
})

it('keeps a skew track between pier probes clear of the abutment and preserves the opposite bank', () => {
  const deck = { ...road(2, 9, [[0, 0], [20, 0]]), bridge: true }
  const access = road(11, 1, [[-10, -5], [9, -3]])
  const ground = (x: number, z: number) => (x <= 0 || x >= 20) && Math.abs(z) < 2 ? 7 : 0
  const layout = prepareRoadTileLayout([deck, access], world, ground)
  const acc = newAcc()
  buildTownRoad(acc, deck, world, ground, anchor, -Infinity, undefined, layout)
  const supports = triangles(acc).filter(f => f.ny === 0 && f.points.some(p => p[1] < 4))
  expect(supports.some(f => f.points.every(p => p[0] > 19))).toBe(true)
  expect(supports.some(f => f.points.some(p => p[0] < 1))).toBe(false)
})

it('does not fill a tall embankment with buried bridge slabs away from a crossing', () => {
  const roadOnFill = road(2, 5, [[-24, 0], [0, 0], [24, 0]])
  const ground = (x: number) => Math.abs(x) >= 22 ? 8 : 0
  const layout = prepareRoadTileLayout([roadOnFill], world, ground)
  const acc = newAcc()
  buildTownRoad(acc, roadOnFill, world, ground, anchor, -Infinity, undefined, layout)
  const faces = triangles(acc)
  expect(faces.some(f => f.ny === 0 && Math.max(...f.points.map(p => p[1])) > 5)).toBe(true)
  expect(faces.some(f => f.ny < -0.9)).toBe(false)
})

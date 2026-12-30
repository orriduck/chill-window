import { expect, it } from 'vitest'
import { newAcc, pushSkirtVert, pushVert, ROAD_MARK_CODE } from '../../world/stations/StationKitGeometry'
import { openRoadParapets } from '../../world/stations/roadParapets'

it('opens a same-level bridge fork without cutting its asphalt, bearings or a separate upper level', () => {
  const acc = newAcc()
  for (const y of [10, 20]) {
    const ids = [[-2, -4], [2, -4], [2, 4], [-2, 4]].map(([x, z]) => pushVert(acc, x, y, z, 0, 1, 0, [0.4, 0, 0], ROAD_MARK_CODE, 0, 0))
    acc.idx.push(ids[0], ids[2], ids[1], ids[0], ids[3], ids[2])
  }
  const bearing = [[4, 0], [4.5, 0], [4.5, 9]].map(([x, y]) => pushSkirtVert(acc, x, y, 0, 0, 0, 1, [0.5, 0.5, 0.5]))
  acc.idx.push(...bearing)
  const wall = [[-5, 9.45], [5, 9.45], [5, 10.85], [-5, 10.85]].map(([x, y]) => pushSkirtVert(acc, x, y, 0, 0, 0, 1, [0.5, 0.5, 0.5]))
  acc.idx.push(wall[0], wall[1], wall[2], wall[0], wall[2], wall[3])
  const untouched = acc.idx.slice(0, 15)
  openRoadParapets(acc, [{ faces: [5, 6], a: [-5, 10, 0], b: [5, 10, 0] }], ROAD_MARK_CODE)
  expect(acc.idx.slice(0, 15)).toEqual(untouched)
  expect(acc.idx.length).toBeGreaterThan(15)
  for (let i = 15; i < acc.idx.length; i += 3) {
    const xs = acc.idx.slice(i, i + 3).map(j => acc.pos[j * 3])
    expect(Math.max(...xs) <= -1.97 || Math.min(...xs) >= 1.97).toBe(true)
  }
})

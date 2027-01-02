import { readFileSync } from 'node:fs'
import { Ray, Vector3 } from 'three/webgpu'
import { expect, it } from 'vitest'
import { buildRoads, newAcc, ROAD_MARK_CODE, type KitPlacer } from '../../world/stations/StationKitGeometry'
// @ts-expect-error Offline ESM bake step
import { loadStationRoadGraph } from '../../../tools/station-packs/bakeGlb.mjs'

it('drives from the six-metre apron opening onto Tiinasip Aqquserna without a gap or step', () => {
  const kit = JSON.parse(readFileSync('public/stations/sisimiut.json', 'utf8'))
  const placer: KitPlacer = {
    fx: 1, fz: 0, lx: 0, lz: 1, track: (x, z) => [x, z],
    line: x => ({ x, z: 0, lx: 0, lz: 1, y: 26 }), railY: () => 26,
    ground: () => ({ low: 16, mid: 16, high: 16 })
  }
  const ex = { trackMinLeft: 0, trackMaxLeft: 0, trackEndAlong: Infinity, boxes: [], rails: [], ballast: [] }
  const road = newAcc()
  Array.from(buildRoads(kit, placer, ex, road, 200, { roadGraph: loadStationRoadGraph('sisimiut') }))
  const triangles: Vector3[][] = []
  for (let i = 0; i < road.idx.length; i += 3) {
    const code = Math.round(road.tint[4 * road.idx[i] + 3] * 255)
    if (code < ROAD_MARK_CODE || code > ROAD_MARK_CODE + 10) continue
    triangles.push(road.idx.slice(i, i + 3).map(j => new Vector3().fromArray(road.pos, 3 * j)))
  }
  const ray = new Ray(new Vector3(), new Vector3(0, -1, 0)), hit = new Vector3()
  // Independent checkpoints through the two bends, ending on the mapped street.
  const drive = [[-70, 35.9], [-69, 40], [-66, 42], [-57, 42], [-40, 34], [0, 26], [44, 22],
    [62, 23], [71, 29], [78, 40], [83, 43.5], [88, 43.1], [100, 40.6]]
  let y = 16.06
  for (let i = 1; i < drive.length; i++) {
    const [x, z] = drive[i - 1], dx = drive[i][0] - x, dz = drive[i][1] - z
    const n = Math.ceil(Math.hypot(dx, dz) * 4)
    for (let j = 0; j <= n; j++) {
      ray.origin.set(x + dx * j / n, 20, z + dz * j / n)
      const onRoad = triangles.some(([a, b, c]) => ray.intersectTriangle(a, b, c, false, hit))
      expect(onRoad, ray.origin.toArray().join(',')).toBe(true)
      expect(Math.abs(hit.y - y)).toBeLessThan(0.025)
      y = hit.y
    }
  }
})

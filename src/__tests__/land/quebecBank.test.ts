import * as THREE from 'three/webgpu'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { ConcentricTerrainSystem } from '../../world/ConcentricTerrainSystem'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { WorldSpline } from '../../world/WorldSpline'
import { setStationKitTerrain, setStationKitTerrainSourceWater } from '../../world/stations/stationKits'

const stop = getStationStopS(getStationIndexById('quebec-city')), from = stop - 1_600

function bank(at: number) {
  const spline = new WorldSpline(from)
  spline.recenterOriginImmediate(from)
  const surface = new UnifiedWorldSurface(spline), rings = new ConcentricTerrainSystem(spline, surface, new THREE.MeshStandardMaterial())
  const place = (s: number) => [s, spline.sampleLocal(s).worldPos, s - 720, s + 1_200] as const
  const start = (s: number) => rings.rebuildAround(...place(s))
  start(at)
  return { surface, rings, start, move: (s: number) => rings.update(...place(s)) }
}

beforeAll(() => {
  setStationKitTerrain('quebec-city', { cellM: 400, n: 15, h: new Int16Array(225) })
  setStationKitTerrainSourceWater('quebec-city', [[[-6000, -6000, 6000, -6000, 6000, 6000, -6000, 6000]]], 1_200)
})
afterAll(() => setStationKitTerrain('quebec-city', null))

it('keeps the river bank at Québec while the train rides on, and does not build all of it again', () => {
  const { surface, move } = bank(from), evaluate = surface.evaluateWorldSurface.bind(surface), centre = surface.getCacheBounds()!.centerS
  let heights = 0
  surface.evaluateWorldSurface = ((x: number, z: number) => { heights++; return evaluate(x, z) }) as typeof surface.evaluateWorldSurface
  const steps = Array.from({ length: 240 }, (_, i) => { heights = 0; move(from + (i + 1) * 4); return heights })
  expect(surface.getCacheBounds()!.centerS).not.toBe(centre)
  expect(Math.max(...steps)).toBeLessThan(5_000)
}, 60_000)

it('shows the same land at Québec after a ride as after all of it is built at once', () => {
  const shown = ({ rings }: ReturnType<typeof bank>) => [rings.ring1, rings.ring2].map(({ mesh }) => {
    const { position, normal } = mesh.geometry.attributes, index = mesh.geometry.index!, at = new Map<string, number[]>()
    for (let k = 0; k < index.count; k += 3) {
      const face = [0, 1, 2].map((j) => index.getX(k + j))
      if (face[0] !== face[1] || face[0] !== face[2]) for (const v of face) at.set(`${position.getX(v)},${position.getZ(v)}`, [position.getY(v), normal.getX(v), normal.getY(v), normal.getZ(v)])
    }
    return at
  })
  const ridden = bank(from), to = from + 400
  for (let s = from + 4; s <= to; s += 4) ridden.move(s)
  for (let i = 0; i < 400; i++) ridden.move(to)
  const after = shown(ridden)
  ridden.start(to)
  const started = shown(ridden)
  after.forEach((ring, i) => {
    expect(ring.size).toBe(started[i].size)
    let off = 0
    for (const [key, v] of ring) off = Math.max(off, ...v.map((n, k) => Math.abs(n - (started[i].get(key)?.[k] ?? Infinity))))
    expect(off).toBeLessThan(0.002)
  })
}, 60_000)

import { afterEach, describe, expect, it } from 'vitest'
import { TOWNS } from '../generated/lines/zurich-sargans/towns'
import { WorldSpline } from '../world/WorldSpline'
import { HouseFootprints, kitFootprints, legHousesNear, setLegHouses } from '../world/stations/houseFootprints'
import { LegTowns } from '../world/stations/LegTowns'
import { LARGE_FLAT_ROOF_M2, buildRingB, buildRingBFar, newAcc, type KitExclusion, type KitPlacer, type StationKitData } from '../world/stations/StationKitGeometry'

afterEach(() => setLegHouses(null))

describe('ground that trees leave to houses', () => {
  it('takes the house and a margin round its walls', () => {
    const f = new HouseFootprints()
    f.add([0, 0, 40, 0, 40, 10, 20, 10, 20, 30, 0, 30])
    expect(f.near(10, 20, 3)).toBe(true)
    expect(f.near(-2.9, 5, 3)).toBe(true)
    expect(f.near(-3.1, 5, 3)).toBe(false)
    expect(f.near(30, 20, 3)).toBe(false)
  })

  it('reads the buildings of a kit in metres', () => {
    const f = kitFootprints({ a: [[80, 0, 0, 0, 0, 0, 0, 100, 0, 100, 100, 0, 100]], b: [[80, 50, 0, 60, 0, 60, 10, 50, 10]], e: [[80, 5000, 0, 5010, 0, 5010, 10, 5000, 10]], station: null })
    for (const a of [5, 55, 5005]) expect(f.near(a, 5, 0)).toBe(true)
    expect(f.near(30, 5, 3)).toBe(false)
  })

  it('keeps trees off the tracks of a kit', () => {
    const f = kitFootprints({ a: [], b: [], e: [], station: null, rails: [[0, 0, 1000, 1000]] })
    expect(f.near(50, 50, 0)).toBe(true)
    expect(f.near(50, 55, 3)).toBe(true)
    expect(f.near(50, 60, 3)).toBe(false)
  })

  it('finds the houses of the open line where the game draws them', async () => {
    const spline = new WorldSpline(78_000)
    const towns = new LegTowns(spline as never, {} as never, {} as never)
    towns.update(78_000, 0, 0)
    await expect.poll(() => legHousesNear(78_000, 78_060)).not.toBeNull()
    const houses = (towns as unknown as { houses: { past: number; lateralM: number }[] }).houses
    expect(houses.length).toBe(TOWNS.count)
    const past = 78_000 - 32
    const near = houses.filter((h) => h.past > past && h.past < past + 60 && Math.abs(h.lateralM) < 700)
    expect(near.length).toBeGreaterThan(0)
    const f = legHousesNear(78_000, 78_060)!
    for (const h of near) {
      const p = spline.sampleLocal(78_000 - past + h.past)
      expect(f.near(p.worldPos.x - p.flatLeft.x * h.lateralM, p.worldPos.z - p.flatLeft.z * h.lateralM, 0)).toBe(true)
    }
    towns.dispose()
    expect(legHousesNear(78_000, 78_060)).toBeNull()
  })
})

describe('large flat roofs', () => {
  const placer: KitPlacer = { fx: 0, fz: 1, lx: 1, lz: 0, track: (x, z) => [z, x], ground: () => ({ low: 0, mid: 0, high: 0 }), line: (a) => ({ x: 0, z: a, lx: 1, lz: 0, y: 0 }), railY: () => 0 }
  const ex: KitExclusion = { trackMinLeft: -5, trackMaxLeft: 5, trackEndAlong: Infinity, boxes: [], rails: [], ballast: [] }
  const square = (side: number, at = 100) => [80, at, 100, at + side, 100, at + side, 100 + side, at, 100 + side]
  /** Red over blue of the highest faces: over 1.5 on tiles, near 1 on gravel. */
  const roofRed = (build: (accs: Map<string, ReturnType<typeof newAcc>>) => Iterable<void>) => {
    const accs = new Map<string, ReturnType<typeof newAcc>>()
    for (const _ of build(accs)) void _
    const [acc] = accs.values(), top = Math.max(...acc.pos.filter((_, i) => i % 3 === 1))
    const i = (acc.pos.findIndex((y, k) => k % 3 === 1 && y > top - 0.01 && acc.nrm[k] > 0.9) - 1) / 3 * (acc.tint.length / (acc.pos.length / 3))
    return acc.tint[i] / acc.tint[i + 2]
  }
  const kit = { b: [] } as unknown as StationKitData

  it('are grey near and far, and small ones keep their tiles', () => {
    const side = Math.ceil(Math.sqrt(LARGE_FLAT_ROOF_M2)) + 2
    expect(roofRed((m) => buildRingB(kit, placer, ex, 1e4, m, [], [square(side)]))).toBeLessThan(1.4)
    expect(roofRed((m) => buildRingBFar(kit, placer, ex, 1e4, m, [square(side)], 0, [square(side)]))).toBeLessThan(1.4)
    const village = Array.from({ length: 4 }, (_, k) => square(8, 100 + k * 8))
    expect(roofRed((m) => buildRingBFar(kit, placer, ex, 1e4, m, [square(side)], 0, village))).toBeGreaterThan(1.5)
  })
})

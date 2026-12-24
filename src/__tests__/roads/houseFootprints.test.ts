import { afterEach, describe, expect, it } from 'vitest'
import { TOWNS } from '../../generated/lines/zurich-sargans/towns'
import { loadScapes } from '../../world/legScape'
import { WorldSpline } from '../../world/WorldSpline'
import { kitFootprints, legHousesNear, setLegHouses } from '../../world/stations/houseFootprints'
import { LegTowns } from '../../world/stations/LegTowns'

afterEach(() => setLegHouses(null))

describe('ground that trees leave to houses', () => {
  it('keeps trees off the tracks of a kit', () => {
    const f = kitFootprints({ a: [], b: [], e: [], station: null, rails: [[0, 0, 1000, 1000]] })
    expect(f.near(50, 50, 0)).toBe(true)
    expect(f.near(50, 55, 3)).toBe(true)
    expect(f.near(50, 60, 3)).toBe(false)
  })

  it('finds the houses of the open line where the game draws them', async () => {
    await loadScapes()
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

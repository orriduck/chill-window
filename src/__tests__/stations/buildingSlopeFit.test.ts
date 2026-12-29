import { describe, expect, it } from 'vitest'
import { MAX_SLOPE_PLINTH_M, computeHouseSlopeFit } from '../../world/stations/LegTowns'
import { matchEuHouse } from '../../world/stations/euHouseMatch'
import { US_URBAN_SPECS, matchUsUrbanSlot } from '../../world/stations/usUrbanMatch'

describe('building slope grounding invariant', () => {
  it('keeps ground-floor datum at uphill terrain height instead of sinking windows into slopes', () => {
    // Typical sloped town lots matching SE-SBT-BANK-001 / SE-WAT-SNOW-001 / TW-ART-OMA-001 / TW-ART-ZRH-010
    for (const [base, top] of [
      [0, 0],
      [10, 11.8],
      [10, 12.6],
      [402.5, 405.0],
      [50, 56.5],
      [0, MAX_SLOPE_PLINTH_M]
    ]) {
      const fit = computeHouseSlopeFit(base, top)
      expect(fit).not.toBeNull()
      expect(fit!.top).toBe(top)
      expect(fit!.floors).toBe(0)
    }
  })

  it('rejects extreme cliff footprints exceeding the maximum foundation plinth span', () => {
    expect(computeHouseSlopeFit(0, MAX_SLOPE_PLINTH_M + 0.01)).toBeNull()
    expect(computeHouseSlopeFit(100, 125)).toBeNull()
  })

  it('places EU and US GLB models at uphill ground when slope fits inside their embedded plinth', () => {
    const eu = matchEuHouse({
      seed: 101,
      look: 'zurichsee',
      flat: 0.2,
      hipped: 0.1,
      x: 0,
      z: 0,
      ux: 1,
      uz: 0,
      lengthM: 14,
      widthM: 10,
      heightM: 9.8,
      baseY: 10.0,
      groundY: 12.2,
      flags: 2,
      toLine: [0, 1]
    })
    expect(eu).not.toBeNull()
    expect(eu!.y).toBe(12.2)

    const us = matchUsUrbanSlot({
      seed: 202,
      x: 0,
      z: 0,
      ux: 1,
      uz: 0,
      lengthM: 20,
      widthM: 13,
      heightM: 16.5,
      baseY: 10.0,
      groundY: 12.2,
      flags: 2 << 2
    })
    expect(us).not.toBeNull()
    expect(us!.y).toBe(12.2)
    const spec = US_URBAN_SPECS[us!.archetype]
    expect(us!.y - spec.plinthDepthM * us!.sy).toBeLessThan(10.0)
  })
})

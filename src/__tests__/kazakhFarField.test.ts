import { describe, expect, it } from 'vitest'
import { grassThroughSnow } from '../world/BladeGrassField'
import { SLEEPER_FILL, sleeperVisibleFillCpu } from '../world/trackBedPattern'
import { softRidge } from '../world/UnifiedWorldSurface'

describe('Kazakh steppe far field', () => {
  it('keeps all near grass without snow and only sparse tufts under deep snow', () => {
    expect(grassThroughSnow(0, 10, 20)).toBe(1)
    let kept = 0
    const n = 4000
    for (let i = 0; i < n; i++) kept += grassThroughSnow(1, (i % 80) * 3, Math.floor(i / 80) * 3)
    expect(kept / n).toBeGreaterThan(0.05)
    expect(kept / n).toBeLessThan(0.4)
  })

  it('shows far sleepers as a solid band from window height and the plain fill when seen from above', () => {
    expect(sleeperVisibleFillCpu(0, 3.4)).toBeCloseTo(SLEEPER_FILL)
    expect(sleeperVisibleFillCpu(100, 3.4)).toBe(1)
    expect(sleeperVisibleFillCpu(5, 50)).toBeLessThan(SLEEPER_FILL + 0.02)
  })

  it('rounds ridge crests instead of creasing them', () => {
    expect(softRidge(0)).toBeCloseTo(1)
    expect(softRidge(1)).toBeCloseTo(0)
    const slopeAtCrest = (softRidge(0.01) - softRidge(0)) / 0.01
    expect(Math.abs(slopeAtCrest)).toBeLessThan(0.2)
  })
})

import { describe, expect, it } from 'vitest'
import { isLevelCrossingActiveForConsist } from '../../world/WorldStreamer'

describe('Stage 3 Polish Contracts: Audio, UI, Raycast, Crossings, Aurora & Prod Hygiene', () => {
  it('keeps level-crossing gates lowered until the whole train has cleared, both ways', () => {
    const crS = 10000
    expect(isLevelCrossingActiveForConsist(crS - 181, crS)).toBe(false)
    expect(isLevelCrossingActiveForConsist(crS - 180, crS)).toBe(true)
    expect(isLevelCrossingActiveForConsist(crS, crS)).toBe(true)
    expect(isLevelCrossingActiveForConsist(crS + 176, crS)).toBe(true)
    expect(isLevelCrossingActiveForConsist(crS + 220, crS)).toBe(false)
    expect(isLevelCrossingActiveForConsist(crS + 340, crS, -1)).toBe(false)
    expect(isLevelCrossingActiveForConsist(crS + 300, crS, -1)).toBe(true)
    expect(isLevelCrossingActiveForConsist(crS - 28, crS, -1)).toBe(true)
    expect(isLevelCrossingActiveForConsist(crS - 60, crS, -1)).toBe(false)
  })
})

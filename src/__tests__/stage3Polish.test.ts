import { describe, expect, it } from 'vitest'
import { isLevelCrossingActiveForConsist } from '../world/WorldStreamer'

describe('Stage 3 Polish Contracts: Audio, UI, Raycast, Crossings, Aurora & Prod Hygiene', () => {
  it('keeps level-crossing gates lowered across the full 301m 16-car consist clearance interval', () => {
    const crS = 10000
    expect(isLevelCrossingActiveForConsist(crS - 181, crS)).toBe(false)
    expect(isLevelCrossingActiveForConsist(crS - 180, crS)).toBe(true)
    expect(isLevelCrossingActiveForConsist(crS, crS)).toBe(true)
    // Previously broke at +176m while Cars 10..16 were still crossing!
    expect(isLevelCrossingActiveForConsist(crS + 176, crS)).toBe(true)
    expect(isLevelCrossingActiveForConsist(crS + 295, crS)).toBe(true)
    expect(isLevelCrossingActiveForConsist(crS + 305, crS)).toBe(true)
    expect(isLevelCrossingActiveForConsist(crS + 306, crS)).toBe(false)
  })
})

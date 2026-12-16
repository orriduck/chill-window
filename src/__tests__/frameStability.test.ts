import { describe, expect, it } from 'vitest'
// @ts-expect-error -- ESM Node script without TypeScript declaration file
import { segmentLevel, summariseFrames } from '../../scripts/lib/frameStability.mjs'

const steady = (n: number, ms: number) => Array.from({ length: n }, () => ms)

describe('frame-time stability', () => {
  it('scores a steady 45 fps ride at 4', () => {
    const s = summariseFrames(steady(45 * 40, 1000 / 45))
    expect(s.fps).toBeCloseTo(45, 0)
    expect(s.heldShare).toBe(1)
    expect(s.hitches).toBe(0)
    expect(segmentLevel(s).level).toBe(4)
  })

  it('accepts the 60 Hz vsync cadence of the cap (33.3 / 16.7 / 16.7 ms)', () => {
    const cadence = Array.from({ length: 45 * 40 }, (_, i) => (i % 3 === 0 ? 33.33 : 16.67))
    expect(segmentLevel(summariseFrames(cadence)).level).toBe(4)
  })

  it('counts hitches and drops the level for streaming stalls', () => {
    const d = steady(45 * 60, 1000 / 45)
    for (const i of [100, 900, 1500, 2100]) d[i] = 120
    const s = summariseFrames(d)
    expect(s.hitches).toBe(4)
    expect(s.severeHitches).toBe(4)
    expect(segmentLevel(s).level).toBeLessThanOrEqual(2)
  })

  it('fails a ride that cannot hold the cap', () => {
    const s = summariseFrames(steady(30 * 40, 1000 / 30))
    expect(s.heldShare).toBe(0)
    expect(segmentLevel(s).level).toBe(1)
  })
})

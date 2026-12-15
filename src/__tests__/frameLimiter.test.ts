import { describe, expect, it } from 'vitest'
import { FrameLimiter, TARGET_FPS } from '../core/FrameLimiter'

function run(hz: number, seconds: number, limiter = new FrameLimiter()) {
  const vsyncMs = 1000 / hz
  const rendered: number[] = []
  for (let i = 0; i <= Math.round(seconds * hz); i++) {
    const t = 1000 + i * vsyncMs
    if (limiter.shouldRender(t)) rendered.push(t)
  }
  const intervals = rendered.slice(1).map((t, i) => t - rendered[i])
  const fps = (rendered.length - 1) / ((rendered[rendered.length - 1] - rendered[0]) / 1000)
  return { fps, intervals }
}

describe('FrameLimiter', () => {
  it.each([60, 90, 120, 144, 240])('holds a steady 45 fps on a %i Hz screen without drift', (hz) => {
    const { fps, intervals } = run(hz, 600)
    expect(TARGET_FPS).toBe(45)
    expect(fps).toBeGreaterThan(44.9)
    expect(fps).toBeLessThan(45.1)
    const vsyncMs = 1000 / hz
    expect(Math.max(...intervals) - Math.min(...intervals)).toBeLessThanOrEqual(vsyncMs + 0.01)
  })

  it('renders 3 of every 4 vsyncs at 60 Hz as 33.3/16.7/16.7 ms', () => {
    const { intervals } = run(60, 1)
    const rounded = new Set(intervals.map((v) => Math.round(v * 10) / 10))
    expect([...rounded].sort()).toEqual([16.7, 33.3])
  })

  it('renders every vsync on screens at or below 45 Hz', () => {
    const { fps } = run(30, 60)
    expect(fps).toBeCloseTo(30, 1)
  })

  it('does not burst to catch up after a long stall', () => {
    const limiter = new FrameLimiter()
    expect(limiter.shouldRender(0)).toBe(true)
    expect(limiter.shouldRender(500)).toBe(true)
    expect(limiter.shouldRender(516.7)).toBe(false)
  })

  it('renders every tick when the cap is removed', () => {
    const { fps } = run(120, 10, new FrameLimiter(null))
    expect(fps).toBeCloseTo(120, 1)
  })
})

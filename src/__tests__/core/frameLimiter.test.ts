import { describe, expect, it } from 'vitest'
import { FrameLimiter, TARGET_FPS } from '../../core/FrameLimiter'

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
  it('holds a steady 45 fps on 60, 120 and 144 Hz screens without drift', () => {
    expect(TARGET_FPS).toBe(45)
    for (const hz of [60, 120, 144]) {
      const { fps, intervals } = run(hz, 600)
      expect(fps, `${hz} Hz`).toBeGreaterThan(44.9)
      expect(fps, `${hz} Hz`).toBeLessThan(45.1)
      expect(Math.max(...intervals) - Math.min(...intervals), `${hz} Hz`).toBeLessThanOrEqual(1000 / hz + 0.01)
    }
  })

  it('does not burst to catch up after a long stall', () => {
    const limiter = new FrameLimiter()
    expect(limiter.shouldRender(0)).toBe(true)
    expect(limiter.shouldRender(500)).toBe(true)
    expect(limiter.shouldRender(516.7)).toBe(false)
  })
})

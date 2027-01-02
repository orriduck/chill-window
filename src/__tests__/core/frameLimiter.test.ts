import { describe, expect, it } from 'vitest'
import { FrameLimiter, frameSteps } from '../../core/FrameLimiter'

/** A machine with a screen of `hz` that needs `cpuMs(t)` and `gpuMs(t)` for a frame, `t` in seconds. */
function ride(hz: number, seconds: number, cpuMs: (t: number) => number, gpuMs: (t: number) => number = () => 1, counts: (t: number) => boolean = () => true) {
  // The callbacks of a real screen come up to 1 ms early or late.
  const jitter = (k: number) => Math.sin(k * 12.9898) * 1
  const limiter = new FrameLimiter(), refresh = 1000 / hz, drawn: number[] = [], steps: { t: number; fps: number }[] = []
  for (let k = 0; k * refresh < seconds * 1000;) {
    const now = k * refresh + jitter(k), t = now / 1000
    let taken = 1
    if (limiter.shouldRender(now)) {
      drawn.push(now)
      limiter.noteGpu(gpuMs(t))
      limiter.noteFrame(now, cpuMs(t), counts(t))
      taken = Math.max(1, Math.ceil(Math.max(cpuMs(t), gpuMs(t)) / refresh - 0.01))
      const fps = limiter.state.stepFps!
      if (steps[steps.length - 1]?.fps !== fps) steps.push({ t, fps })
    }
    k += taken
  }
  const gaps = (from: number) => drawn.slice(1).map((now, i) => now - drawn[i]).filter((_, i) => drawn[i] > from * 1000)
  return { limiter, steps, gaps }
}

describe('FrameLimiter', () => {
  it('draws evenly spaced frames in steps that divide the refresh rate', () => {
    const fps = (hz: number) => frameSteps(hz).map((n) => Math.round(hz / n))
    expect(fps(120)).toEqual([60, 40, 30])
    expect(fps(60)).toEqual([60, 30])
    for (const hz of [60, 75, 90, 120, 144]) {
      const { gaps, limiter } = ride(hz, 20, () => 4)
      expect(limiter.state.screenHz).toBe(hz)
      expect(Math.max(...gaps(5)) - Math.min(...gaps(5)), `${hz} Hz`).toBeLessThan(4.1)
      expect(gaps(5).length / 15).toBeLessThan(61)
    }
  })

  it('goes down within seconds on a slow machine and then stays', () => {
    const loaded = ride(120, 1_200, (t) => (t < 5 ? 3 : 21), undefined, (t) => t > 5).steps
    expect(loaded.map((s) => s.fps)).toEqual([60, 40])
    expect(loaded[1].t).toBeLessThan(5 + 7)
    // Without one free moment it learns how fast the screen is only after it has gone down.
    const blind = ride(120, 1_200, () => 21).steps
    expect(blind.map((s) => s.fps)).toEqual([60, 30, 60, 40])
    expect(blind[3].t).toBeLessThan(20)
    expect(ride(60, 1_200, () => 9, () => 22).steps.map((s) => s.fps)).toEqual([60, 30])
  })

  it('keeps its step through single stops and through loading', () => {
    expect(ride(120, 300, (t) => (t % 10 < 0.02 ? 400 : 8)).steps.map((s) => s.fps)).toEqual([60])
    expect(ride(120, 60, (t) => (t < 30 ? 60 : 8), undefined, (t) => t > 30).steps.map((s) => s.fps)).toEqual([60])
  })

  it('comes back after a long calm time, and tries less often when that fails', () => {
    expect(ride(120, 200, (t) => (t > 20 && t < 40 ? 22 : 8)).steps.map((s) => s.fps)).toEqual([60, 40, 60])
    const { steps } = ride(120, 3_600, (t) => (t % 60 < 20 ? 22 : 8))
    expect(steps.length).toBeLessThan(14)
  })
})

import { describe, expect, it, vi } from 'vitest'
import {
  resolveAudioContextConstructor,
  scheduleIdleWork,
  shouldResumeAudioContextState,
  shouldUseScreenSpaceAo
} from '../../core/mobileCompat'

describe('mobileCompat & iOS Safari compatibility policies', () => {
  it('supports webkitAudioContext fallback and iOS Safari interrupted AudioContext state', () => {
    const fakeStandard = vi.fn() as unknown as typeof AudioContext
    const fakeWebkit = vi.fn() as unknown as typeof AudioContext
    expect(resolveAudioContextConstructor({ AudioContext: fakeStandard, webkitAudioContext: fakeWebkit })).toBe(fakeStandard)
    expect(resolveAudioContextConstructor({ webkitAudioContext: fakeWebkit })).toBe(fakeWebkit)
    expect(resolveAudioContextConstructor({})).toBeNull()

    expect(shouldResumeAudioContextState('suspended')).toBe(true)
    expect(shouldResumeAudioContextState('interrupted')).toBe(true)
    expect(shouldResumeAudioContextState('running')).toBe(false)
    expect(shouldResumeAudioContextState('closed')).toBe(false)
  })

  it('falls back cleanly when window.requestIdleCallback is unavailable (iOS Safari)', () => {
    const cb = vi.fn()
    const cancelRic = vi.fn()
    const clearTo = vi.fn()

    // Safari path (no requestIdleCallback)
    const fakeSetTimeout = vi.fn(() => 42 as unknown as ReturnType<typeof setTimeout>)
    const cancelFallback = scheduleIdleWork(cb, {
      fallbackDelayMs: 500,
      win: {
        setTimeout: fakeSetTimeout as unknown as typeof setTimeout,
        clearTimeout: clearTo as unknown as typeof clearTimeout
      }
    })
    expect(fakeSetTimeout).toHaveBeenCalledWith(cb, 500)
    cancelFallback()
    expect(clearTo).toHaveBeenCalledWith(42)

    // Chromium path (has requestIdleCallback)
    const fakeRic = vi.fn(() => 99)
    const cancelNative = scheduleIdleWork(cb, {
      timeoutMs: 2000,
      win: {
        requestIdleCallback: fakeRic,
        cancelIdleCallback: cancelRic,
        setTimeout: fakeSetTimeout as unknown as typeof setTimeout,
        clearTimeout: clearTo as unknown as typeof clearTimeout
      }
    })
    expect(fakeRic).toHaveBeenCalledWith(cb, { timeout: 2000 })
    cancelNative()
    expect(cancelRic).toHaveBeenCalledWith(99)
  })

  it('gates screen-space GTAO strictly to desktop WebGPU standard/high tiers', () => {
    expect(shouldUseScreenSpaceAo({ viewportWidth: 1280, isWebGPU: true, renderQuality: 'high' })).toBe(true)
    expect(shouldUseScreenSpaceAo({ viewportWidth: 1280, isWebGPU: true, renderQuality: 'ultra' })).toBe(true)
    expect(shouldUseScreenSpaceAo({ viewportWidth: 1280, isWebGPU: true, renderQuality: 'eco' })).toBe(false)
    expect(shouldUseScreenSpaceAo({ viewportWidth: 390, isWebGPU: true, renderQuality: 'high' })).toBe(false)
    expect(shouldUseScreenSpaceAo({ viewportWidth: 1280, isWebGPU: false, renderQuality: 'high' })).toBe(false)
  })
})

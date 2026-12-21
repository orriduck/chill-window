import { describe, expect, it, vi } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import {
  isCompactMobileViewport,
  resolveAudioContextConstructor,
  resolveKtx2WorkerLimit,
  resolveTerrainArraySize,
  resolveViewportSize,
  scheduleIdleWork,
  shouldResumeAudioContextState,
  shouldEnableTreeJs,
  shouldRunFullBootPipelineWarmup,
  shouldUseCanvasAntialias,
  shouldUseMsaaPostProcess
} from '../core/mobileCompat'
import { computeOptimalDpr } from '../core/renderQuality'

describe('mobileCompat & iOS Safari compatibility policies', () => {
  it('classifies mobile vs desktop viewports cleanly', () => {
    expect(isCompactMobileViewport(375)).toBe(true)
    expect(isCompactMobileViewport(393)).toBe(true)
    expect(isCompactMobileViewport(1024)).toBe(true)
    expect(isCompactMobileViewport(1025)).toBe(false)
    expect(isCompactMobileViewport(1440)).toBe(false)
  })

  it('resolves dynamic visualViewport dimensions on iOS Safari with innerWidth/innerHeight fallback', () => {
    expect(
      resolveViewportSize({
        innerWidth: 393,
        innerHeight: 741,
        visualViewport: { width: 393, height: 659 }
      })
    ).toEqual({ width: 393, height: 659 })

    expect(
      resolveViewportSize({
        innerWidth: 1440,
        innerHeight: 900,
        visualViewport: null
      })
    ).toEqual({ width: 1440, height: 900 })

    expect(resolveViewportSize({ innerWidth: 0, innerHeight: 0 })).toEqual({
      width: 1,
      height: 1
    })
  })

  it('caps DPR tightly on mobile WebGL 2 fallback while keeping desktop WebGPU untouched', () => {
    // Desktop WebGPU (>1024px) unchanged
    expect(computeOptimalDpr(1440, 2, 'eco', false)).toBe(1.0)
    expect(computeOptimalDpr(1440, 2, 'high', false)).toBe(1.5)
    expect(computeOptimalDpr(1440, 2, 'ultra', false)).toBe(2.0)
    // Desktop WebGL 2 fallback (>1024px) keeps desktop quality
    expect(computeOptimalDpr(1440, 2, 'high', true)).toBe(1.5)

    // Mobile WebGPU (<=1024px)
    expect(computeOptimalDpr(393, 3, 'high', false)).toBe(1.25)
    expect(computeOptimalDpr(393, 3, 'ultra', false)).toBe(1.5)

    // Mobile WebGL 2 fallback (e.g. iOS 17/18 Safari)
    expect(computeOptimalDpr(393, 3, 'eco', true)).toBe(1.0)
    expect(computeOptimalDpr(393, 3, 'high', true)).toBe(1.0)
    expect(computeOptimalDpr(393, 3, 'ultra', true)).toBe(1.25)
  })

  it('disables 4x MSAA post-process on mobile and WebGL 2 fallback while preserving non-Retina desktop WebGPU MSAA', () => {
    // Desktop 1.0x WebGPU keeps 4x MSAA
    expect(shouldUseMsaaPostProcess({ dpr: 1.0, viewportWidth: 1440, isWebGPU: true })).toBe(true)
    // Desktop Retina WebGPU skips 4x MSAA (FXAA only)
    expect(shouldUseMsaaPostProcess({ dpr: 1.5, viewportWidth: 1440, isWebGPU: true })).toBe(false)
    // Mobile WebGPU & mobile WebGL 2 skip 4x MSAA
    expect(shouldUseMsaaPostProcess({ dpr: 1.25, viewportWidth: 393, isWebGPU: true })).toBe(false)
    expect(shouldUseMsaaPostProcess({ dpr: 1.0, viewportWidth: 393, isWebGPU: false })).toBe(false)
    // Desktop WebGL 2 skips 4x MSAA
    expect(shouldUseMsaaPostProcess({ dpr: 1.0, viewportWidth: 1440, isWebGPU: false })).toBe(false)
  })

  it('disables redundant canvas hardware antialias only on mobile WebGL 2 fallback', () => {
    expect(shouldUseCanvasAntialias({ hasWebGPUAdapter: true, viewportWidth: 1440 })).toBe(true)
    expect(shouldUseCanvasAntialias({ hasWebGPUAdapter: true, viewportWidth: 393 })).toBe(true)
    expect(shouldUseCanvasAntialias({ hasWebGPUAdapter: false, viewportWidth: 1440 })).toBe(true)
    expect(shouldUseCanvasAntialias({ hasWebGPUAdapter: false, viewportWidth: 393 })).toBe(false)
  })

  it('gates full 350-pipeline boot precompilation to desktop WebGPU only', () => {
    expect(shouldRunFullBootPipelineWarmup({ isWebGPU: true, viewportWidth: 1440 })).toBe(true)
    expect(shouldRunFullBootPipelineWarmup({ isWebGPU: true, viewportWidth: 1025 })).toBe(true)
    expect(shouldRunFullBootPipelineWarmup({ isWebGPU: true, viewportWidth: 1024 })).toBe(false)
    expect(shouldRunFullBootPipelineWarmup({ isWebGPU: true, viewportWidth: 393 })).toBe(false)
    expect(shouldRunFullBootPipelineWarmup({ isWebGPU: false, viewportWidth: 393 })).toBe(false)
    expect(shouldRunFullBootPipelineWarmup({ isWebGPU: false, viewportWidth: 1440 })).toBe(false)
  })

  it('gates TreeJS GPU forests to desktop WebGPU only while keeping mobile WebGPU on classic ForestLodSystem', () => {
    expect(shouldEnableTreeJs({ isWebGPU: true, viewportWidth: 1440 })).toBe(true)
    expect(shouldEnableTreeJs({ isWebGPU: true, viewportWidth: 1025 })).toBe(true)
    expect(shouldEnableTreeJs({ isWebGPU: true, viewportWidth: 1024 })).toBe(false)
    expect(shouldEnableTreeJs({ isWebGPU: true, viewportWidth: 393 })).toBe(false)
    expect(shouldEnableTreeJs({ isWebGPU: false, viewportWidth: 393 })).toBe(false)
    expect(shouldEnableTreeJs({ isWebGPU: false, viewportWidth: 1440 })).toBe(false)
  })

  it('caps KTX2 Basis workers and terrain array texture size on mobile & WebGL 2 fallback', () => {
    expect(resolveKtx2WorkerLimit({ viewportWidth: 1440, isWebGPU: true })).toBe(2)
    expect(resolveKtx2WorkerLimit({ viewportWidth: 393, isWebGPU: true })).toBe(1)
    expect(resolveKtx2WorkerLimit({ viewportWidth: 393, isWebGPU: false })).toBe(1)
    expect(resolveKtx2WorkerLimit({ viewportWidth: 1440, isWebGPU: false })).toBe(1)

    expect(resolveTerrainArraySize({ viewportWidth: 1440, isWebGPU: true })).toBe(1024)
    expect(resolveTerrainArraySize({ viewportWidth: 393, isWebGPU: true })).toBe(512)
    expect(resolveTerrainArraySize({ viewportWidth: 393, isWebGPU: false })).toBe(512)
    expect(resolveTerrainArraySize({ viewportWidth: 1440, isWebGPU: false })).toBe(512)
  })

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

  it('enforces viewport-fit=cover, 100dvh, unstretched #scene-canvas, and safe-area-inset guards in HTML/CSS', () => {
    const root = path.resolve(__dirname, '../..')
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
    const baseCss = fs.readFileSync(path.join(root, 'src/styles/base.css'), 'utf8')
    const hudCss = fs.readFileSync(path.join(root, 'src/styles/hud.css'), 'utf8')
    const overlaysCss = fs.readFileSync(path.join(root, 'src/styles/overlays.css'), 'utf8')

    expect(html).toContain('viewport-fit=cover')
    expect(baseCss).toContain('height: 100dvh;')
    expect(baseCss).not.toMatch(/#scene-canvas\s*\{[^}]*height:\s*100vh/)
    expect(baseCss).toContain('env(safe-area-inset-bottom')
    expect(hudCss).toContain('env(safe-area-inset-bottom')
    expect(hudCss).toContain('env(safe-area-inset-top')
    expect(overlaysCss).toContain('env(safe-area-inset-bottom')
    expect(overlaysCss).toContain('100dvh')
  })
})

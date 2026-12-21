import React, { useEffect, useRef } from 'react'

/** 4×4 Bayer ordered-dithering matrix (values 0..15). */
const BAYER_4X4 = new Uint8Array([
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5
])

/** 4 anodized slate-obsidian & cool-ivory terminal lightwell shades. */
export const DITHER_PALETTE: readonly (readonly [number, number, number])[] = [
  [14, 17, 22],   // #0E1116 deep anodized obsidian
  [23, 28, 36],   // #171C24 terminal slate panel
  [41, 49, 61],   // #29313D brushed slate bevel
  [76, 86, 100]   // #4C5664 cool overhead lightwell
] as const

/** Restrained Schiphol warm signal-amber light-falloff shades (low 10–18% luminance). */
const DITHER_AMBER_PALETTE: readonly (readonly [number, number, number])[] = [
  [15, 17, 21],   // #0F1115 obsidian base
  [31, 28, 24],
  [65, 48, 29],
  [119, 85, 42]
] as const

/** Returns whether the dither background should run its rAF loop. */
export function shouldAnimateDither(active: boolean, reducedMotion: boolean): boolean {
  return active && !reducedMotion
}

/**
 * Quantizes a scalar field value in [0, 1] into discrete palette index [0, levels - 1]
 * using 4×4 Bayer ordered dithering at logical pixel (x, y).
 */
export function computeDitherLevel(
  value: number,
  x: number,
  y: number,
  levels = DITHER_PALETTE.length
): number {
  const clamped = value < 0 ? 0 : value > 1 ? 1 : value
  const threshold = (BAYER_4X4[((y & 3) << 2) | (x & 3)] + 0.5) / 16 - 0.5
  const maxIdx = Math.max(1, levels - 1)
  const scaled = clamped * maxIdx + threshold * 0.92
  const idx = Math.round(scaled)
  return idx <= 0 ? 0 : idx > maxIdx ? maxIdx : idx
}

/** Blend the light colours continuously before painting; no binary slate/amber seam. */
export function computeDitherColor(cool: number, warm: number, x: number, y: number, target = [0, 0, 0]): readonly number[] {
  const level = computeDitherLevel(Math.max(cool, warm), x, y)
  const blend = warm / Math.max(0.001, cool + warm)
  const weight = blend * blend * (3 - 2 * blend)
  for (let i = 0; i < 3; i++) {
    const channel = DITHER_PALETTE[level][i]
    target[i] = Math.round(channel + (DITHER_AMBER_PALETTE[level][i] - channel) * weight)
  }
  return target
}

/**
 * Architectural departures-hall directional light-field.
 * Produces a calm, geometric overhead lightwell + sweeping twilight amber horizon band
 * (zero noisy blotches), quantized cleanly through Bayer 4×4 ordered dithering.
 */
function sampleArchitecturalLightField(
  nx: number,
  ny: number,
  t: number,
  px: number,
  py: number,
  pointerStrength: number,
  isStandby: boolean
): { cool: number; warm: number } {
  // Subtle slow horizontal architectural light drift
  const drift = Math.sin(t * 0.24) * 0.08
  const sweepX = nx - (0.5 + drift)

  // 1. Overhead terminal lightwell — broad calm directional wash from upper arch
  const ceilingDistY = ny / 0.58
  const ceilingSpreadX = (nx - 0.5) * 1.15
  const overheadWash =
    Math.exp(-(ceilingDistY * ceilingDistY * 1.45 + ceilingSpreadX * ceilingSpreadX * 0.65)) *
    (isStandby ? 0.52 : 0.78)

  // Subtle vertical architectural bay ribs modulating overhead lightwell falloff
  const bayRib = 0.5 + 0.5 * Math.cos(nx * Math.PI * 10)
  const bayMod = 0.92 + bayRib * 0.08

  // 2. Horizon track-datum warm amber light band (anchored at y = 0.66)
  const horizonY = isStandby ? 0.64 : 0.66
  const dyH = (ny - horizonY) / (isStandby ? 0.16 : 0.20)
  const horizonCore = Math.exp(-(dyH * dyH))
  const horizonSweep = Math.exp(-(sweepX * sweepX * 1.35))
  const gentleBreath = 0.92 + 0.08 * Math.sin(t * 0.42 + nx * 2.4)
  let warm = horizonCore * (0.34 + 0.66 * horizonSweep) * gentleBreath * (isStandby ? 0.56 : 0.92)

  // Cool atmospheric glow lifting subtly above the horizon
  const upperBandY = (ny - (horizonY - 0.14)) / 0.28
  let cool = overheadWash * bayMod + Math.exp(-(upperBandY * upperBandY)) * (isStandby ? 0.20 : 0.34)

  // Subtle calm interactive lightwell follow on pointer move (start screen only)
  if (!isStandby && pointerStrength > 0.005) {
    const dx = nx - px
    const dy = ny - py
    const r2 = dx * dx + dy * dy
    if (r2 < 0.18) {
      const halo = Math.exp(-r2 * 18) * pointerStrength
      const ripple = Math.sin(Math.sqrt(r2) * 32 - t * 1.4) * halo * 0.035
      warm += halo * 0.16 + ripple
      cool += halo * 0.12 + ripple
    }
  }

  return {
    cool: cool < 0 ? 0 : cool > 1 ? 1 : cool,
    warm: warm < 0 ? 0 : warm > 1 ? 1 : warm
  }
}

export interface DitherBackgroundProps {
  /** When false (after entering the ride), animation and listeners pause cleanly for 0 background CPU. */
  active: boolean
  /** Coarse logical pixel size for the ordered-dither grid. Defaults to 4. */
  pixelSize?: number
  /** Visual intensity variant: 'start' (departures hall) or 'standby' (dimmer night terminal). */
  variant?: 'start' | 'standby'
}

export const DitherBackground: React.FC<DitherBackgroundProps> = ({
  active,
  pixelSize = 4,
  variant = 'start'
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const isStandby = variant === 'standby'

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d', { alpha: false })
    if (!ctx) return

    const mql =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null
    let reducedMotion = Boolean(mql?.matches)

    let gridW = 1
    let gridH = 1
    let imageData: ImageData | null = null
    let rafId = 0
    let lastDrawMs = 0
    let simTime = 1.2

    const pointer = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, strength: 0, targetStrength: 0 }

    const resize = () => {
      const vw = Math.max(1, window.innerWidth)
      const vh = Math.max(1, window.innerHeight)
      gridW = Math.max(1, Math.ceil(vw / pixelSize))
      gridH = Math.max(1, Math.ceil(vh / pixelSize))
      if (!imageData || canvas.width !== gridW || canvas.height !== gridH) {
        canvas.width = gridW
        canvas.height = gridH
        imageData = ctx.createImageData(gridW, gridH)
      }
    }

    const renderFrame = (t: number) => {
      if (!imageData) return
      const data = imageData.data
      const invW = 1 / Math.max(1, gridW - 1)
      const invH = 1 / Math.max(1, gridH - 1)
      const px = pointer.x
      const py = pointer.y
      const shadeBuffer = [0, 0, 0]

      let offset = 0
      for (let y = 0; y < gridH; y++) {
        const ny = y * invH
        for (let x = 0; x < gridW; x++) {
          const nx = x * invW
          const { cool, warm } = sampleArchitecturalLightField(
            nx,
            ny,
            t,
            px,
            py,
            pointer.strength,
            isStandby
          )
          const shade = computeDitherColor(cool, warm, x, y, shadeBuffer)
          data[offset] = shade[0]
          data[offset + 1] = shade[1]
          data[offset + 2] = shade[2]
          data[offset + 3] = 255
          offset += 4
        }
      }
      ctx.putImageData(imageData, 0, 0)
    }

    const stopLoop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId)
        rafId = 0
      }
    }

    const tick = (nowMs: number) => {
      if (!shouldAnimateDither(active, reducedMotion) || document.hidden) {
        stopLoop()
        return
      }
      if (nowMs - lastDrawMs >= 42) {
        const dt = lastDrawMs === 0 ? 0.042 : Math.min(0.1, (nowMs - lastDrawMs) / 1000)
        lastDrawMs = nowMs
        simTime += dt * 0.55
        pointer.x += (pointer.tx - pointer.x) * 0.07
        pointer.y += (pointer.ty - pointer.y) * 0.07
        pointer.strength += (pointer.targetStrength - pointer.strength) * 0.05
        pointer.targetStrength *= 0.96
        renderFrame(simTime)
      }
      rafId = window.requestAnimationFrame(tick)
    }

    const startOrPaint = () => {
      stopLoop()
      resize()
      renderFrame(simTime)
      if (shouldAnimateDither(active, reducedMotion) && !document.hidden) {
        lastDrawMs = 0
        rafId = window.requestAnimationFrame(tick)
      }
    }

    const onResize = () => {
      resize()
      renderFrame(simTime)
    }

    const onPointerMove = (e: PointerEvent) => {
      if (!shouldAnimateDither(active, reducedMotion)) return
      const vw = Math.max(1, window.innerWidth)
      const vh = Math.max(1, window.innerHeight)
      pointer.tx = e.clientX / vw
      pointer.ty = e.clientY / vh
      pointer.targetStrength = 1
    }

    const onMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches
      startOrPaint()
    }

    startOrPaint()
    if (!active) {
      return () => {
        stopLoop()
      }
    }

    window.addEventListener('resize', onResize, { passive: true })
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    document.addEventListener('visibilitychange', startOrPaint)
    mql?.addEventListener?.('change', onMotionChange)

    return () => {
      stopLoop()
      window.removeEventListener('resize', onResize)
      window.removeEventListener('pointermove', onPointerMove)
      document.removeEventListener('visibilitychange', startOrPaint)
      mql?.removeEventListener?.('change', onMotionChange)
    }
  }, [active, pixelSize, isStandby])

  return (
    <canvas
      ref={canvasRef}
      className="dither-bg-canvas"
      data-testid="dither-background"
      data-active={active ? 'true' : 'false'}
      data-variant={variant}
      aria-hidden="true"
    />
  )
}

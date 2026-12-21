import React, { useEffect, useRef } from 'react'

/** 4×4 Bayer ordered-dithering matrix (values 0..15). */
const BAYER_4X4 = new Uint8Array([
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5
])

/** Navy through slate blue. The display interpolates between stops instead of showing bands. */
export const DITHER_PALETTE: readonly (readonly [number, number, number])[] = [
  [11, 17, 26], [20, 34, 50], [37, 59, 85], [63, 89, 119]
]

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

/** Fine sub-channel dithering keeps the broad light wells smooth at low luminance. */
export function computeDitherColor(ceiling: number, floor: number, x: number, y: number, target = [0, 0, 0]): readonly number[] {
  const light = Math.min(1, Math.max(0, ceiling + floor))
  const stop = light * (DITHER_PALETTE.length - 1)
  const index = Math.min(Math.floor(stop), DITHER_PALETTE.length - 2)
  const a = DITHER_PALETTE[index]
  const b = DITHER_PALETTE[index + 1]
  for (let i = 0; i < 3; i++) {
    const channel = a[i] + (b[i] - a[i]) * (stop - index)
    target[i] = computeDitherLevel(channel / 255, x, y, 256)
  }
  return target
}

function sampleArchitecturalLightField(
  nx: number, ny: number, t: number, px: number, py: number,
  pointerStrength: number, isStandby: boolean
): { ceiling: number; floor: number } {
  const drift = Math.sin(t * 0.24) * 0.055
  const dx = nx - 0.38 - drift
  const dy = ny - 0.1
  const reflection = ny - 0.72
  const ceiling = Math.exp(-dx * dx * 3 - dy * dy * 5)
  const floor = Math.exp(-reflection * reflection * 32 - (nx - 0.72) ** 2 * 3)
  const halo = pointerStrength > 0.005 ? pointerStrength * Math.exp(-((nx - px) ** 2 + (ny - py) ** 2) * 16) : 0
  return {
    ceiling: ceiling * (isStandby ? 0.55 : 0.84) + 0.1 * halo,
    floor: floor * (isStandby ? 0.43 : 0.72)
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
          const { ceiling, floor } = sampleArchitecturalLightField(
            nx,
            ny,
            t,
            px,
            py,
            pointer.strength,
            isStandby
          )
          const shade = computeDitherColor(ceiling, floor, x, y, shadeBuffer)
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

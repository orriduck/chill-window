import React, { useEffect, useRef } from 'react'

/** 4×4 Bayer ordered-dithering matrix (values 0..15). */
const BAYER_4X4 = new Uint8Array([
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5
])

/** Strictly 4 restrained monochrome shades: deep charcoal -> slate -> muted fog -> soft silver. */
export const DITHER_PALETTE: readonly (readonly [number, number, number])[] = [
  [14, 15, 17],   // #0E0F11
  [35, 38, 42],   // #23262A
  [86, 91, 98],   // #565B62
  [168, 174, 180] // #A8AEB4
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

/** Fast deterministic 2D value-noise hash in [0, 1]. */
function hash2(ix: number, iy: number): number {
  const n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123
  return n - Math.floor(n)
}

function smoothNoise(x: number, y: number): number {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = x - ix
  const fy = y - iy
  const ux = fx * fx * (3 - 2 * fx)
  const uy = fy * fy * (3 - 2 * fy)

  const a = hash2(ix, iy)
  const b = hash2(ix + 1, iy)
  const c = hash2(ix, iy + 1)
  const d = hash2(ix + 1, iy + 1)

  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy
}

/** 3-octave domain-warped fBM wave field inspired by reactbits.dev/backgrounds/dither. */
function sampleDitherField(
  nx: number,
  ny: number,
  t: number,
  px: number,
  py: number,
  pointerStrength: number
): number {
  const sx = nx * 3.1
  const sy = ny * 2.2

  // Gentle flowing domain warp
  const warpX = Math.sin(sy * 1.4 + t * 0.42) * 0.48 + Math.cos(sx * 0.9 - t * 0.28) * 0.32
  const warpY = Math.cos(sx * 1.3 - t * 0.36) * 0.44 + Math.sin(sy * 1.1 + t * 0.24) * 0.28

  const n1 = smoothNoise(sx + warpX + t * 0.16, sy + warpY - t * 0.11)
  const n2 = smoothNoise((sx - warpY) * 2.05 - t * 0.22, (sy + warpX) * 2.05 + t * 0.15)
  const n3 = smoothNoise(sx * 4.1 + t * 0.12, sy * 4.1 - t * 0.14)

  // Soft banded diagonal wave contour combined with fBM
  const wave = 0.5 + 0.5 * Math.sin((sx * 1.25 - sy * 0.85) + n1 * 3.4 + t * 0.38)
  let field = wave * 0.46 + n1 * 0.32 + n2 * 0.16 + n3 * 0.06

  // Subtle concentric ripple around the pointer
  if (pointerStrength > 0.005) {
    const dx = nx - px
    const dy = ny - py
    const dist = Math.hypot(dx, dy)
    if (dist < 0.34) {
      const falloff = 1 - dist / 0.34
      field += Math.sin(dist * 34 - t * 4.2) * falloff * falloff * 0.16 * pointerStrength
    }
  }

  // Calm contrast shaping so all 4 Bayer bands breathe clearly without washing out
  const shaped = (field - 0.16) * 1.28
  return shaped < 0 ? 0 : shaped > 1 ? 1 : shaped
}

export interface DitherBackgroundProps {
  /** When false (after entering the ride), animation and listeners pause cleanly for 0 background CPU. */
  active: boolean
  /** Coarse logical pixel size for the ordered-dither grid. Defaults to 4. */
  pixelSize?: number
}

export const DitherBackground: React.FC<DitherBackgroundProps> = ({
  active,
  pixelSize = 4
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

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
    let simTime = 1.6 // rich opening phase for first static frame

    const pointer = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, strength: 0, targetStrength: 0 }

    const resize = () => {
      const vw = Math.max(1, window.innerWidth)
      const vh = Math.max(1, window.innerHeight)
      gridW = Math.max(1, Math.ceil(vw / pixelSize))
      gridH = Math.max(1, Math.ceil(vh / pixelSize))
      if (canvas.width !== gridW || canvas.height !== gridH) {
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
      const aspect = gridW / Math.max(1, gridH)
      const px = pointer.x * aspect
      const py = pointer.y

      let offset = 0
      for (let y = 0; y < gridH; y++) {
        const ny = y * invH
        for (let x = 0; x < gridW; x++) {
          const nx = x * invW * aspect
          const val = sampleDitherField(nx, ny, t, px, py, pointer.strength)
          const shade = DITHER_PALETTE[computeDitherLevel(val, x, y)]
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
      if (!shouldAnimateDither(active, reducedMotion)) {
        stopLoop()
        return
      }
      // Cap at ~28 FPS for serene wave drift and negligible CPU cost
      if (nowMs - lastDrawMs >= 36) {
        const dt = lastDrawMs === 0 ? 0.036 : Math.min(0.1, (nowMs - lastDrawMs) / 1000)
        lastDrawMs = nowMs
        simTime += dt * 0.62
        pointer.x += (pointer.tx - pointer.x) * 0.08
        pointer.y += (pointer.ty - pointer.y) * 0.08
        pointer.strength += (pointer.targetStrength - pointer.strength) * 0.06
        pointer.targetStrength *= 0.96
        renderFrame(simTime)
      }
      rafId = window.requestAnimationFrame(tick)
    }

    const startOrPaint = () => {
      stopLoop()
      resize()
      renderFrame(simTime)
      if (shouldAnimateDither(active, reducedMotion)) {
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
    mql?.addEventListener?.('change', onMotionChange)

    return () => {
      stopLoop()
      window.removeEventListener('resize', onResize)
      window.removeEventListener('pointermove', onPointerMove)
      mql?.removeEventListener?.('change', onMotionChange)
    }
  }, [active, pixelSize])

  return (
    <canvas
      ref={canvasRef}
      className="dither-bg-canvas"
      data-testid="dither-background"
      data-active={active ? 'true' : 'false'}
      aria-hidden="true"
    />
  )
}

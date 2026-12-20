import type { RenderQualityTier } from '../store/trainStore'

/**
 * Compute optimal canvas devicePixelRatio cap across viewport sizes, clarity tiers, and GPU backend.
 * - Desktop (>1024px): 'eco' -> 1.0x, 'high' (default) -> 1.5x, 'ultra' -> 2.0x.
 * - Mobile/tablet WebGPU (<=1024px): 'eco' -> 1.0x, 'high' -> 1.25x, 'ultra' -> 1.5x.
 * - Mobile/tablet WebGL 2 fallback (<=1024px): 'eco' -> 1.0x, 'high' -> 1.0x, 'ultra' -> 1.25x
 *   to cut mobile fragment fillrate & render-target VRAM and avoid iOS Jetsam OOM.
 */
export function computeOptimalDpr(
  width: number,
  devicePixelRatio = 1,
  quality: RenderQualityTier = 'high',
  isWebGLFallback = false
): number {
  const safeDpr = Math.max(1, Number.isFinite(devicePixelRatio) ? devicePixelRatio : 1)
  const isDesktop = width > 1024
  let cap: number
  if (quality === 'ultra') {
    cap = isDesktop ? 2.0 : isWebGLFallback ? 1.25 : 1.5
  } else if (quality === 'eco') {
    cap = 1.0
  } else {
    cap = isDesktop ? 1.5 : isWebGLFallback ? 1.0 : 1.25
  }
  return Math.min(safeDpr, cap)
}

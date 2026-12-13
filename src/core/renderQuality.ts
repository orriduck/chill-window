import type { RenderQualityTier } from '../store/trainStore'

/**
 * Compute optimal canvas devicePixelRatio cap across viewport sizes and clarity tiers.
 * - Desktop (>1024px): 'eco' -> 1.0x, 'high' (default) -> 1.5x, 'ultra' -> 2.0x.
 * - Mobile/tablet (<=1024px): 'eco' -> 1.0x, 'high' -> 1.25x, 'ultra' -> 1.5x.
 */
export function computeOptimalDpr(
  width: number,
  devicePixelRatio = 1,
  quality: RenderQualityTier = 'high'
): number {
  const safeDpr = Math.max(1, Number.isFinite(devicePixelRatio) ? devicePixelRatio : 1)
  const isDesktop = width > 1024
  let cap: number
  if (quality === 'ultra') {
    cap = isDesktop ? 2.0 : 1.5
  } else if (quality === 'eco') {
    cap = 1.0
  } else {
    cap = isDesktop ? 1.5 : 1.25
  }
  return Math.min(safeDpr, cap)
}

import * as THREE from 'three/webgpu'
import { float, smoothstep, vec2 } from 'three/tsl'
import { tslFbm3 } from '../core/tslNoise'
import { WORLD_ANCHOR_PERIOD_M, worldXZ } from '../core/worldAnchor'

/**
 * Exact integer divisors of `WORLD_ANCHOR_PERIOD_M / 16` (`7200 / 16 = 450 m`) so the seamless
 * 16-cell `SharedSeamlessTslNoiseLUT` wraps by an exact integer number of periods whenever
 * `uWorldAnchor` wraps modulo 7,200 m (zero popping across infinite origin rebasing!).
 */
export const CLOUD_SHADOW_PRIMARY_FREQ = 1 / 450
export const CLOUD_SHADOW_DETAIL_FREQ = 2 / 450

/** Calm drifting alpine breeze across terrain hills (m/s). */
export const CLOUD_SHADOW_DRIFT_X_MS = 11.0
export const CLOUD_SHADOW_DRIFT_Z_MS = 4.5

export interface CloudShadowModulationInput {
  /** 0 = night, 1 = midday */
  daylightFactor: number
  /** Normalized sun vector Y component (-1..1) */
  sunElev: number
  /** Surface wetness (0.04 clear, 0.22 snow, 0.44 mist, 0.92 rain) */
  wetness: number
  /** Atmospheric mist factor (0 clear, 0.38 snow, 0.66 rain, 0.86 mist) */
  mistFactor: number
  /** Active fresh snowfall fraction (0..1) */
  freshSnow?: number
  /** Optional explicit sky cloud cover (0 = cloudless, 0.35-0.55 = scattered cumulus, >= 0.78 = overcast) */
  cloudCover?: number
}

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v
}

function smooth(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0))
  return t * t * (3 - 2 * t)
}

/**
 * Modulates procedural cloud shadow strength in `[0, 1]`:
 * - Strictly `0` at night/twilight (`daylightFactor <= 0.22` or `sunElev <= 0.06`).
 * - Strictly `0` in overcast, dense fog/mist, or heavy rain (`cloudCover >= 0.78`, `mistFactor >= 0.62`, `wetness >= 0.68`).
 * - Smooth peak (`~0.85..1.0`) on sunlit clear / partly-cloudy days so gentle drifting patches sweep across distant/mid hills.
 */
export function computeCloudShadowStrength(input: CloudShadowModulationInput): number {
  const dayGate = smooth(0.22, 0.58, input.daylightFactor)
  const sunGate = smooth(0.06, 0.24, input.sunElev)
  if (dayGate <= 0 || sunGate <= 0) return 0

  let effectiveCover = input.cloudCover
  if (typeof effectiveCover !== 'number' || !Number.isFinite(effectiveCover)) {
    const overcastSignal = Math.max(
      smooth(0.18, 0.62, input.mistFactor),
      smooth(0.22, 0.68, input.wetness),
      clamp01((input.freshSnow ?? 0) * 1.35)
    )
    // Atmosphere.ts clear sky runs at 0.38 cloud coverage, rising toward 0.76-0.84 in mist/rain.
    effectiveCover = 0.38 + overcastSignal * 0.50
  }

  const clearRise = smooth(0.06, 0.24, effectiveCover)
  const overcastFall = 1 - smooth(0.56, 0.78, effectiveCover)
  const weatherClarity =
    (1 - smooth(0.42, 0.62, input.mistFactor)) *
    (1 - smooth(0.45, 0.68, input.wetness))

  return clamp01(dayGate * sunGate * clearRise * overcastFall * weatherClarity)
}

/** Wraps cloud drift offset modulo `WORLD_ANCHOR_PERIOD_M` so float32 UVs stay exact on multi-hour rides. */
export function computeCloudShadowOffset(elapsedSec: number, out: THREE.Vector2): THREE.Vector2 {
  const wrap = (v: number) => ((v % WORLD_ANCHOR_PERIOD_M) + WORLD_ANCHOR_PERIOD_M) % WORLD_ANCHOR_PERIOD_M
  return out.set(wrap(elapsedSec * CLOUD_SHADOW_DRIFT_X_MS), wrap(elapsedSec * CLOUD_SHADOW_DRIFT_Z_MS))
}

/**
 * Zero-texture world-anchored procedural cloud shadow factor in `[0, 1]` using the already-bound
 * `SharedSeamlessTslNoiseLUT` (`tslFbm3`). Anchored via `worldXZ()` so origin rebasing never slides patches.
 */
export function terrainCloudShadowNode(params: {
  uOffset: THREE.UniformNode<'vec2', THREE.Vector2>
  uStrength: THREE.UniformNode<'float', number>
  camDist: any
}): any {
  const baseXZ = worldXZ().add(params.uOffset)
  const primary = tslFbm3(baseXZ.mul(CLOUD_SHADOW_PRIMARY_FREQ))
  const detail = tslFbm3(baseXZ.mul(CLOUD_SHADOW_DETAIL_FREQ).add(vec2(3.7, 9.1)))
  const density = primary.mul(0.68).add(detail.mul(0.32))
  const patch = smoothstep(float(0.48), float(0.68), density)
  const distFade = smoothstep(float(55.0), float(240.0), params.camDist).mul(
    float(1.0).sub(smoothstep(float(3600.0), float(5200.0), params.camDist).mul(0.35))
  )
  return patch.mul(distFade).mul(params.uStrength).clamp(0.0, 1.0)
}

import * as THREE from 'three/webgpu'
import { uniform } from 'three/tsl'
import type { CameraMode } from '../store/trainStore'
import {
  getViewpointProfile,
  resolveViewpointProfileId,
  type ViewpointProfile,
  type ViewpointProfileId
} from '../core/viewpointProfiles'

export const RENDER_CAMERA_FAR_M = 9000
export const RENDER_BASELINE_NEAR_M = 0.14
export const RENDER_CAMERA_NEAR_MIN_M = 0.09
export const RENDER_CAMERA_NEAR_MAX_M = 2.8

export const CSM_BASE_SPLITS_M = [35, 120, 300] as const
export const CSM_ZOOM_MAX_FAR_M = 420
export const CSM_UPDATE_EVERY_WINDOW = [1, 4, 8] as const
export const CSM_UPDATE_EVERY_OUTSIDE = [1, 1, 2] as const

export type LodBand = 'hero' | 'mid' | 'far' | 'horizon'

export interface CameraClipPlanes {
  near: number
  far: number
  /** Approximate mid/far depth-buffer precision gain relative to fixed 0.14 m near plane */
  precisionGainVsBaseline: number
}

export interface ZoomShadowPolicy {
  maxFarM: number
  splitsM: readonly [number, number, number]
  blendBand01M: number
  blendBand12M: number
  farFadeOutM: number
  structureShadowBackM: number
  structureShadowAheadM: number
  farGroundingStrength: number
  /** Frames between shadow-map renders per cascade. Outside views keep the moving train's shadow fresh. */
  cascadeUpdateEvery: readonly [number, number, number]
}

export interface LodState {
  band: LodBand
  cameraDistanceM: number
  fovDeg: number
  effectiveDistanceM: number
  /** 1.0 = full crisp catenary wires, 0.0 = faded out before 1px sub-pixel shimmer */
  wireFade: number
  /** 1.0 = close-up micro-trim detail, 0.0 = far-zoom stabilized train silhouette */
  trimDetailFade: number
  /** 0.0 = crisp near foliage, 1.0 = softened painterly alpine distance foliage */
  foliageSoftness: number
  /** 0.0 = standard near aerial perspective, 1.0 = layered horizon atmospheric depth */
  aerialHazeBoost: number
}

export interface RenderFoundationUniforms {
  readonly uCameraDistance: THREE.UniformNode<'float', number>
  readonly uWireFade: THREE.UniformNode<'float', number>
  readonly uTrimDetailFade: THREE.UniformNode<'float', number>
  readonly uFoliageSoftness: THREE.UniformNode<'float', number>
  readonly uAerialHazeBoost: THREE.UniformNode<'float', number>
  /** Read-only viewpoint foliage LOD scale hint (never alters world placement or seeds). */
  readonly uFoliageLodScale: THREE.UniformNode<'float', number>
}

export interface RenderFoundationDiagnostics {
  viewpointProfileId: ViewpointProfileId
  cameraNearM: number
  cameraFarM: number
  depthPrecisionGain: number
  shadowMaxFarM: number
  shadowSplitsM: readonly [number, number, number]
  farGroundingStrength: number
  lodBand: LodBand
  cameraDistanceM: number
  effectiveDistanceM: number
  wireFade: number
  trimDetailFade: number
  foliageSoftness: number
  aerialHazeBoost: number
}

export interface ZoomShadowPolicyConsumer {
  applyZoomShadowPolicy: (policy: ZoomShadowPolicy) => void
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0
  return v <= 0 ? 0 : v >= 1 ? 1 : v
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(1e-6, edge1 - edge0))
  return t * t * (3 - 2 * t)
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function sanitizeDistance(distanceM: number): number {
  return Number.isFinite(distanceM) ? Math.max(0, distanceM) : 0
}

/**
 * Zoom-adaptive perspective clip planes (`computeAdaptiveCameraClip`):
 * Scales `camera.near` smoothly with camera distance from the train/target (`0.09–0.12 m` inside
 * cabin & close hero views -> `0.45 m` at 65 m mid exterior -> `1.65 m` at 190 m far zoom ->
 * `2.65–2.80 m` at 340 m+ horizon overview) while holding `camera.far = 9000 m`.
 *
 * Multiplying `near` by 12x–20x at far exterior distances gives a corresponding 12x–20x boost in
 * perspective depth-buffer precision across 150–4000 m, eliminating far-zoom trim & window z-fighting.
 */
export function computeAdaptiveCameraClip(
  cameraDistanceM: number,
  cameraMode: CameraMode = 'exterior',
  viewpointProfile?: ViewpointProfile
): CameraClipPlanes {
  const dist = sanitizeDistance(cameraDistanceM)
  const profileId = viewpointProfile?.id ?? resolveViewpointProfileId(cameraMode)
  let near: number

  if (profileId === 'window') {
    near = viewpointProfile?.lod.cameraNearMinM ?? RENDER_CAMERA_NEAR_MIN_M
  } else if (profileId === 'platform') {
    const minNear = viewpointProfile?.lod.cameraNearMinM ?? 0.1
    const maxNear = viewpointProfile?.lod.cameraNearMaxM ?? 0.35
    const t = clamp01((dist - 8.0) / 52.0)
    near = lerp(minNear, maxNear, t)
  } else {
    // Exterior orbital & zoom-out framing: strictly monotonic piecewise-smooth curve
    if (dist <= 12.0) {
      near = 0.12
    } else if (dist <= 65.0) {
      const t = (dist - 12.0) / (65.0 - 12.0)
      near = lerp(0.12, 0.45, t)
    } else if (dist <= 190.0) {
      const t = (dist - 65.0) / (190.0 - 65.0)
      near = lerp(0.45, 1.65, t)
    } else if (dist <= 360.0) {
      const t = (dist - 190.0) / (360.0 - 190.0)
      near = lerp(1.65, RENDER_CAMERA_NEAR_MAX_M, t)
    } else {
      near = RENDER_CAMERA_NEAR_MAX_M
    }
  }

  near = Math.max(RENDER_CAMERA_NEAR_MIN_M, Math.min(RENDER_CAMERA_NEAR_MAX_M, near))
  const precisionGainVsBaseline = Math.round((near / RENDER_BASELINE_NEAR_M) * 100) / 100
  return {
    near: Math.round(near * 10000) / 10000,
    far: RENDER_CAMERA_FAR_M,
    precisionGainVsBaseline
  }
}

/**
 * Multi-scale zoom-adaptive CSM shadow & far-distance grounding policy (`computeZoomShadowPolicy`):
 * - Preserves tight close-up `[35, 120, 300] m` cascades in cabin/window/close exterior views
 * - Smoothly extends Cascade 2 reach up to `420 m` (and redistributes Cascade 0/1 splits) as exterior
 *   camera zooms out from `55 m -> 340 m` so the full 301 m 16-car train and viaduct stay grounded
 * - Drives asymmetric structure shadow range covering the full train behind `trainS` (Car 02 -> Car 16 tail)
 * - Supplies a smooth analytical `farGroundingStrength` so surfaces beyond Cascade 2 never snap flat
 */
export function computeZoomShadowPolicy(
  cameraDistanceM: number,
  cameraMode: CameraMode = 'exterior',
  viewpointProfile?: ViewpointProfile
): ZoomShadowPolicy {
  const dist = sanitizeDistance(cameraDistanceM)
  const profile = viewpointProfile ?? getViewpointProfile(resolveViewpointProfileId(cameraMode))
  if (profile.id === 'platform') {
    return {
      maxFarM: profile.lod.shadowSplitsM[2],
      splitsM: [profile.lod.shadowSplitsM[0], profile.lod.shadowSplitsM[1], profile.lod.shadowSplitsM[2]],
      blendBand01M: 8.0,
      blendBand12M: 22.0,
      farFadeOutM: 38.0,
      structureShadowBackM: profile.lod.structureShadowBackM,
      structureShadowAheadM: profile.lod.structureShadowAheadM,
      farGroundingStrength: profile.lod.farGroundingStrength,
      cascadeUpdateEvery: profile.lod.shadowUpdateEvery
    }
  }
  const isExterior = profile.id === 'exterior'
  const zoomT = isExterior ? smoothstep(50.0, 320.0, dist) : 0.0

  const s0 = Math.round(lerp(CSM_BASE_SPLITS_M[0], 78.0, zoomT))
  const s1 = Math.round(lerp(CSM_BASE_SPLITS_M[1], 215.0, zoomT))
  const s2 = Math.round(lerp(CSM_BASE_SPLITS_M[2], CSM_ZOOM_MAX_FAR_M, zoomT))

  return {
    maxFarM: s2,
    splitsM: [s0, s1, s2],
    blendBand01M: Math.round(lerp(8.0, 16.0, zoomT) * 10) / 10,
    blendBand12M: Math.round(lerp(24.0, 38.0, zoomT) * 10) / 10,
    farFadeOutM: Math.round(lerp(42.0, 52.0, zoomT) * 10) / 10,
    // Keep tight 150m shadow-caster envelope in interior views for the steady 45 FPS cap;
    // expand asymmetrically in exterior mode to cover the full 301m 16-car train + viaduct!
    structureShadowBackM: isExterior ? Math.round(lerp(325.0, 425.0, zoomT)) : 150,
    structureShadowAheadM: isExterior ? Math.round(lerp(185.0, 275.0, zoomT)) : 150,
    farGroundingStrength: isExterior ? Math.round(lerp(0.14, 0.25, zoomT) * 1000) / 1000 : 0.08,
    cascadeUpdateEvery: profile.id === 'window' ? CSM_UPDATE_EVERY_WINDOW : CSM_UPDATE_EVERY_OUTSIDE
  }
}

/**
 * Unified Distance LOD & Sub-Pixel Anti-Aliasing Controller (`computeLodState`):
 * Computes FOV-compensated effective distance, discrete `LodBand`, and strictly monotonic continuous
 * fade factors shared across catenary wires, far coach trims, alpine conifers, and horizon atmosphere.
 */
export function computeLodState(
  cameraDistanceM: number,
  fovDeg = 44,
  cameraMode: CameraMode = 'exterior'
): LodState {
  const dist = sanitizeDistance(cameraDistanceM)
  const safeFov = Number.isFinite(fovDeg) ? Math.max(20, Math.min(85, fovDeg)) : 44
  const refHalfTan = Math.tan(THREE.MathUtils.degToRad(44 * 0.5))
  const fovScale = Math.tan(THREE.MathUtils.degToRad(safeFov * 0.5)) / refHalfTan
  const effectiveDistanceM = dist * fovScale

  let band: LodBand
  if (cameraMode === 'window' || effectiveDistanceM < 36.0) {
    band = 'hero'
  } else if (effectiveDistanceM < 125.0) {
    band = 'mid'
  } else if (effectiveDistanceM < 255.0) {
    band = 'far'
  } else {
    band = 'horizon'
  }

  // Strictly monotonic continuous control curves in [0, 1]
  const wireFade = 1.0 - smoothstep(68.0, 165.0, effectiveDistanceM)
  const trimDetailFade = 1.0 - smoothstep(75.0, 195.0, effectiveDistanceM)
  const foliageSoftness = smoothstep(35.0, 240.0, effectiveDistanceM)
  const aerialHazeBoost = smoothstep(70.0, 320.0, effectiveDistanceM)

  return {
    band,
    cameraDistanceM: Math.round(dist * 100) / 100,
    fovDeg: Math.round(safeFov * 100) / 100,
    effectiveDistanceM: Math.round(effectiveDistanceM * 100) / 100,
    wireFade: Math.round(wireFade * 10000) / 10000,
    trimDetailFade: Math.round(trimDetailFade * 10000) / 10000,
    foliageSoftness: Math.round(foliageSoftness * 10000) / 10000,
    aerialHazeBoost: Math.round(aerialHazeBoost * 10000) / 10000
  }
}

/**
 * Layer 1 Display & Rendering Foundation Controller (`RenderFoundation`):
 * Single per-frame authority coordinating adaptive depth clip planes, multi-scale CSM shadow reach,
 * and shared read-only TSL LOD/anti-aliasing uniforms across train, structures, foliage, and atmosphere.
 */
export class RenderFoundation {
  public readonly uniforms: RenderFoundationUniforms = {
    uCameraDistance: uniform(18.0),
    uWireFade: uniform(1.0),
    uTrimDetailFade: uniform(1.0),
    uFoliageSoftness: uniform(0.0),
    uAerialHazeBoost: uniform(0.0),
    uFoliageLodScale: uniform(1.0)
  }

  private profileId: ViewpointProfileId = 'window'
  private clip: CameraClipPlanes = computeAdaptiveCameraClip(18.0, 'window')
  private shadowPolicy: ZoomShadowPolicy = computeZoomShadowPolicy(18.0, 'window')
  private lodState: LodState = computeLodState(18.0, 54, 'window')

  public update(params: {
    camera: THREE.PerspectiveCamera
    cameraDistanceM: number
    cameraMode: CameraMode
    viewpointProfile?: ViewpointProfile
    csmShadowNode?: ZoomShadowPolicyConsumer | null
  }): {
    clip: CameraClipPlanes
    shadowPolicy: ZoomShadowPolicy
    lodState: LodState
  } {
    const { camera, cameraDistanceM, cameraMode, viewpointProfile, csmShadowNode } = params
    const profile = viewpointProfile ?? getViewpointProfile(resolveViewpointProfileId(cameraMode))
    this.profileId = profile.id

    this.clip = computeAdaptiveCameraClip(cameraDistanceM, cameraMode, profile)
    if (
      Math.abs(camera.near - this.clip.near) > 0.002 ||
      Math.abs(camera.far - this.clip.far) > 1.0
    ) {
      camera.near = this.clip.near
      camera.far = this.clip.far
      camera.updateProjectionMatrix()
    }

    this.shadowPolicy = computeZoomShadowPolicy(cameraDistanceM, cameraMode, profile)
    csmShadowNode?.applyZoomShadowPolicy(this.shadowPolicy)

    this.lodState = computeLodState(cameraDistanceM, camera.fov, cameraMode)
    this.uniforms.uCameraDistance.value = this.lodState.cameraDistanceM
    this.uniforms.uWireFade.value = this.lodState.wireFade
    this.uniforms.uTrimDetailFade.value = this.lodState.trimDetailFade
    this.uniforms.uFoliageSoftness.value = this.lodState.foliageSoftness
    this.uniforms.uAerialHazeBoost.value = this.lodState.aerialHazeBoost
    this.uniforms.uFoliageLodScale.value = profile.lod.foliageLodScale

    return {
      clip: this.clip,
      shadowPolicy: this.shadowPolicy,
      lodState: this.lodState
    }
  }

  public getClipPlanes(): CameraClipPlanes {
    return this.clip
  }

  public getShadowPolicy(): ZoomShadowPolicy {
    return this.shadowPolicy
  }

  public getLodState(): LodState {
    return this.lodState
  }

  public getDiagnostics(): RenderFoundationDiagnostics {
    return {
      viewpointProfileId: this.profileId,
      cameraNearM: this.clip.near,
      cameraFarM: this.clip.far,
      depthPrecisionGain: this.clip.precisionGainVsBaseline,
      shadowMaxFarM: this.shadowPolicy.maxFarM,
      shadowSplitsM: this.shadowPolicy.splitsM,
      farGroundingStrength: this.shadowPolicy.farGroundingStrength,
      lodBand: this.lodState.band,
      cameraDistanceM: this.lodState.cameraDistanceM,
      effectiveDistanceM: this.lodState.effectiveDistanceM,
      wireFade: this.lodState.wireFade,
      trimDetailFade: this.lodState.trimDetailFade,
      foliageSoftness: this.lodState.foliageSoftness,
      aerialHazeBoost: this.lodState.aerialHazeBoost
    }
  }
}

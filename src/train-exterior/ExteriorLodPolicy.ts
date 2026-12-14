import type { CameraMode } from '../store/trainStore'
import type { LodState } from '../engine/RenderFoundation'

export type ExteriorLodTier = 'LOD0' | 'LOD1' | 'LOD2'

export const EXTERIOR_LOD0_MAX_M = 48.0
export const EXTERIOR_LOD1_MAX_M = 135.0

export interface ExteriorLodDecision {
  tier: ExteriorLodTier
  /** Distance cutoff (m) under which individual coaches render full sculpted GLB vs far proxy */
  nearCoachCutoffM: number
  /** Gate fine roof insulators, door LED push-buttons, and micro-signage at far distances */
  showMicroExteriorDetails: boolean
  /** Gate spinning under-car bogie wheelsets when occluded or beyond mid-range */
  showUnderCarWheelsets: boolean
  /** Keep mirrored rear power car detailed when close/mid */
  showRearLocoDetailed: boolean
}

/**
 * Resolve per-car exterior LOD tier (`LOD0` hero close-up -> `LOD1` mid -> `LOD2` far 150-350 m)
 * from camera distance and Layer 1 `RenderFoundation`'s FOV-compensated `LodState`.
 */
export function resolveCarExteriorLodTier(
  carDistanceM: number,
  lodState?: Pick<LodState, 'fovDeg' | 'band'> | null
): ExteriorLodTier {
  const safeDist = Number.isFinite(carDistanceM) ? Math.max(0, carDistanceM) : 0
  const fovDeg = lodState?.fovDeg ?? 44
  const refHalfTan = Math.tan((44 * 0.5 * Math.PI) / 180)
  const fovScale = Math.tan((Math.max(20, Math.min(85, fovDeg)) * 0.5 * Math.PI) / 180) / refHalfTan
  const effectiveDist = safeDist * fovScale

  if (effectiveDist < EXTERIOR_LOD0_MAX_M) return 'LOD0'
  if (effectiveDist < EXTERIOR_LOD1_MAX_M) return 'LOD1'
  return 'LOD2'
}

/**
 * Resolve consist-wide exterior LOD behavior from Layer 1 `LodState` and active `CameraMode`.
 * Gates fine roof insulators, door push-buttons, and under-car bogie sub-details at far distances
 * while keeping the 301 m train's livery, corrugated Jacobs bellows silhouette, and lit windows razor-sharp.
 */
export function resolveExteriorLodDecision(
  lodState: LodState,
  cameraMode: CameraMode
): ExteriorLodDecision {
  const isInterior = cameraMode === 'window' || cameraMode === 'cabin'
  if (isInterior) {
    return {
      tier: 'LOD0',
      nearCoachCutoffM: 50.0,
      showMicroExteriorDetails: true,
      showUnderCarWheelsets: false,
      showRearLocoDetailed: false
    }
  }

  if (lodState.band === 'hero' || lodState.effectiveDistanceM < EXTERIOR_LOD0_MAX_M) {
    return {
      tier: 'LOD0',
      nearCoachCutoffM: 54.0,
      showMicroExteriorDetails: true,
      showUnderCarWheelsets: cameraMode === 'exterior',
      showRearLocoDetailed: true
    }
  }

  if (lodState.band === 'mid' || lodState.effectiveDistanceM < EXTERIOR_LOD1_MAX_M) {
    return {
      tier: 'LOD1',
      nearCoachCutoffM: 50.0,
      showMicroExteriorDetails: lodState.effectiveDistanceM < 85.0,
      showUnderCarWheelsets: cameraMode === 'exterior' && lodState.effectiveDistanceM < 72.0,
      showRearLocoDetailed: true
    }
  }

  return {
    tier: 'LOD2',
    nearCoachCutoffM: 38.0,
    showMicroExteriorDetails: false,
    showUnderCarWheelsets: false,
    showRearLocoDetailed: true
  }
}

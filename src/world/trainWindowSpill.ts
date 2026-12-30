import * as THREE from 'three/webgpu'
import { Fn, abs, color, cos, float, floor, normalWorld, positionWorld, select, sin, smoothstep, uniform, vec3 } from 'three/tsl'
import { TERMINUS_CAR_COUNT, TERMINUS_CAR_PITCH_M as CARRIAGE_PITCH_M } from './terminus'

/** Scene-space track point at the lead distance `trainS`; WorldStreamer writes it every frame. */
export const uTrainCenter = uniform(new THREE.Vector3())
export const uTrainForward = uniform(new THREE.Vector3(0, 0, 1))
/** Cabin window light strength: 0 by day, about 1 at night with the cabin lamps on. */
export const uTrainSpill = uniform(0.0)
/** Along-track shift of the coach block: `-2 * pitch` while the consist runs reversed. */
export const uTrainSpillShiftM = uniform(0.0)

export const SPILL_COACH_COUNT = TERMINUS_CAR_COUNT - 2

/**
 * Per-coach scene-space pose `(cx, cy, cz, yawRad)` for each passenger coach (`1..CAR_COUNT-2`),
 * keeping window ground light aligned with every carriage on curves, grades, and reversals.
 */
export const uCoachPoses = Array.from({ length: SPILL_COACH_COUNT }, () =>
  uniform(new THREE.Vector4(0, -1000, 0, 0))
)
/** Midpoint of the passenger coach block in scene space. */
export const uTrainSpillMid = uniform(new THREE.Vector3(0, -1000, 0))
/** 1 once per-coach poses have been synced from `TrainConsist`, 0 for legacy single-point tests. */
export const uCoachSpillReady = uniform(0.0)

const BAY_PITCH_M = 2.2
/** Middle of the last coach. */
const LAST_COACH_M = -(TERMINUS_CAR_COUNT - 3) * CARRIAGE_PITCH_M

export interface CoachSpillPose {
  x: number
  y: number
  z: number
  forwardX: number
  forwardZ: number
}

/**
 * Updates all 8 per-coach ground-light uniforms directly from live articulated carriage poses
 * (zero per-frame allocations). Automatically handles curves, grades, and consist reversals.
 */
export function syncTrainWindowSpillCoaches(poses: readonly CoachSpillPose[]): void {
  const n = Math.min(SPILL_COACH_COUNT, poses.length)
  if (n <= 0) {
    uCoachSpillReady.value = 0.0
    return
  }
  let sumX = 0
  let sumY = 0
  let sumZ = 0
  for (let i = 0; i < n; i++) {
    const p = poses[i]
    const yaw = Math.atan2(p.forwardX, p.forwardZ)
    uCoachPoses[i].value.set(p.x, p.y, p.z, yaw)
    sumX += p.x
    sumY += p.y
    sumZ += p.z
  }
  for (let i = n; i < SPILL_COACH_COUNT; i++) {
    uCoachPoses[i].value.set(0, -1000, 0, 0)
  }
  uTrainSpillMid.value.set(sumX / n, sumY / n, sumZ / n)
  uCoachSpillReady.value = 1.0
}

/**
 * Pure JS mirror of the per-coach spill geometry for unit testing curve/grade alignment
 * and verifying uniform light length across every coach from Car 1 to Car 8.
 */
export function evaluateTrainWindowSpillJS(
  wx: number,
  wy: number,
  wz: number,
  poses: readonly CoachSpillPose[],
  latMaxM: number
): { coachIndex: number; carLocal: number; latDist: number; vertDist: number; strength: number } {
  let bestIdx = -1
  let bestD2 = Number.POSITIVE_INFINITY
  for (let i = 0; i < poses.length; i++) {
    const dx = wx - poses[i].x
    const dz = wz - poses[i].z
    const d2 = dx * dx + dz * dz
    if (d2 < bestD2) {
      bestD2 = d2
      bestIdx = i
    }
  }
  if (bestIdx < 0) return { coachIndex: -1, carLocal: 0, latDist: Infinity, vertDist: Infinity, strength: 0 }
  const p = poses[bestIdx]
  const len = Math.hypot(p.forwardX, p.forwardZ) || 1
  const fx = p.forwardX / len
  const fz = p.forwardZ / len
  const rx = wx - p.x
  const rz = wz - p.z
  const carLocal = rx * fx + rz * fz
  const px = rx - fx * carLocal
  const pz = rz - fz * carLocal
  const latDist = Math.hypot(px, pz)
  const vertDist = Math.abs(wy - (p.y + 0.65))
  const ss = (e0: number, e1: number, x: number) => {
    const t = Math.max(0, Math.min(1, (x - e0) / Math.max(1e-6, e1 - e0)))
    return t * t * (3 - 2 * t)
  }
  const bayLocal = Math.abs(carLocal - Math.floor(carLocal / BAY_PITCH_M + 0.5) * BAY_PITCH_M)
  const spread = latDist * 0.28 + 0.34
  const bayEdge = 1 - ss(0.68 - spread, 0.68 + spread, bayLocal)
  const carEdge = 1 - ss(7.25, 8.05, Math.abs(carLocal))
  const windowPatch = (bayEdge * 0.32 + 0.68) * carEdge
  const latMask = ss(1.30, 1.95, latDist) * (1 - ss(2.35, latMaxM, latDist))
  const vertMask = 1 - ss(0.45, 2.55, vertDist)
  const strength = latMask * vertMask * windowPatch
  return { coachIndex: bestIdx, carLocal, latDist, vertDist, strength }
}

/**
 * Warm window-shaped light patches from all 8 coaches onto nearby surfaces (emissive term).
 * Flat branchless TSL Fn() graph keeps Node.build() depth shallow for iOS JSC stack safety.
 */
export function trainWindowSpillNode(latMaxM: number, intensityScale: number) {
  return Fn(() => {
    const px = positionWorld.x
    const py = positionWorld.y
    const pz = positionWorld.z

    const bestD2 = float(1e9).toVar()
    const bestX = float(0.0).toVar()
    const bestY = float(-1000.0).toVar()
    const bestZ = float(0.0).toVar()
    const bestYaw = float(0.0).toVar()

    for (let i = 0; i < SPILL_COACH_COUNT; i++) {
      const pose = uCoachPoses[i]
      const dx = px.sub(pose.x)
      const dz = pz.sub(pose.z)
      const d2 = dx.mul(dx).add(dz.mul(dz)).toVar()
      const nearer = d2.lessThan(bestD2)
      bestD2.assign(select(nearer, d2, bestD2))
      bestX.assign(select(nearer, pose.x, bestX))
      bestY.assign(select(nearer, pose.y, bestY))
      bestZ.assign(select(nearer, pose.z, bestZ))
      bestYaw.assign(select(nearer, pose.w, bestYaw))
    }

    const useCoaches = uCoachSpillReady.greaterThan(0.5)
    const fxC = sin(bestYaw).toVar()
    const fzC = cos(bestYaw).toVar()
    const rxC = px.sub(bestX).toVar()
    const rzC = pz.sub(bestZ).toVar()
    const alongC = rxC.mul(fxC).add(rzC.mul(fzC)).toVar()
    const latXC = rxC.sub(fxC.mul(alongC)).toVar()
    const latZC = rzC.sub(fzC.mul(alongC)).toVar()
    const latDistC = latXC.mul(latXC).add(latZC.mul(latZC)).sqrt().toVar()
    const vertDistC = abs(py.sub(bestY.add(0.65))).toVar()

    // Legacy single-tangent fallback when unit tests only drive uTrainCenter/uTrainForward
    const rxL = px.sub(uTrainCenter.x).toVar()
    const rzL = pz.sub(uTrainCenter.z).toVar()
    const alongL = rxL.mul(uTrainForward.x).add(rzL.mul(uTrainForward.z)).toVar()
    const latXL = rxL.sub(uTrainForward.x.mul(alongL)).toVar()
    const latZL = rzL.sub(uTrainForward.z.mul(alongL)).toVar()
    const latDistL = latXL.mul(latXL).add(latZL.mul(latZL)).sqrt().toVar()
    const vertDistL = abs(py.sub(uTrainCenter.y.add(0.65))).toVar()
    const coachAlongL = alongL.sub(uTrainSpillShiftM).toVar()
    const longLo = smoothstep(float(LAST_COACH_M - 8.4), float(LAST_COACH_M - 7.0), coachAlongL).toVar()
    const longHi = float(1.0).sub(smoothstep(float(7.0), float(8.4), coachAlongL)).toVar()
    const longMaskL = longLo.mul(longHi).toVar()
    const carLocalL = alongL.sub(floor(alongL.div(CARRIAGE_PITCH_M).add(0.5)).mul(CARRIAGE_PITCH_M)).toVar()

    const carLocal = select(useCoaches, alongC, carLocalL).toVar()
    const latDist = select(useCoaches, latDistC, latDistL).toVar()
    const vertDist = select(useCoaches, vertDistC, vertDistL).toVar()
    const longMask = select(useCoaches, float(1.0), longMaskL).toVar()

    const bayCell = floor(carLocal.div(BAY_PITCH_M).add(0.5)).mul(BAY_PITCH_M).toVar()
    const bayLocal = abs(carLocal.sub(bayCell)).toVar()
    const spread = latDist.mul(0.28).add(0.34).toVar()
    const bayEdge = float(1.0).sub(smoothstep(float(0.68).sub(spread), float(0.68).add(spread), bayLocal)).toVar()
    const carEdge = float(1.0).sub(smoothstep(float(7.25), float(8.05), abs(carLocal))).toVar()
    const windowPatch = bayEdge.mul(0.32).add(0.68).mul(carEdge).toVar()
    const latIn = smoothstep(float(1.30), float(1.95), latDist).toVar()
    const latOut = float(1.0).sub(smoothstep(float(2.35), float(latMaxM), latDist)).toVar()
    const latMask = latIn.mul(latOut).toVar()
    const vertMask = float(1.0).sub(smoothstep(float(0.45), float(2.55), vertDist)).toVar()
    const ny = normalWorld.y.clamp(0.0, 1.0).toVar()
    const upCatch = ny.mul(ny).mul(0.86).add(0.14).toVar()

    const intensity = longMask.mul(latMask).toVar()
    intensity.mulAssign(vertMask)
    intensity.mulAssign(windowPatch)
    intensity.mulAssign(upCatch)
    intensity.mulAssign(uTrainSpill)
    intensity.mulAssign(float(intensityScale * 0.62))

    return vec3(color('#ffad4d').mul(intensity))
  })()
}

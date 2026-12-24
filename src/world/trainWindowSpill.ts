import * as THREE from 'three/webgpu'
import { abs, color, float, floor, normalWorld, positionWorld, smoothstep, uniform } from 'three/tsl'
import { TERMINUS_CAR_COUNT, TERMINUS_CAR_PITCH_M as CARRIAGE_PITCH_M } from './terminus'

/** Scene-space track point at the lead distance `trainS`; WorldStreamer writes it every frame. */
export const uTrainCenter = uniform(new THREE.Vector3())
export const uTrainForward = uniform(new THREE.Vector3(0, 0, 1))
/** Cabin window light strength: 0 by day, about 1 at night with the cabin lamps on. */
export const uTrainSpill = uniform(0.0)
/** Along-track shift of the coach block: `-2 * pitch` while the consist runs reversed. */
export const uTrainSpillShiftM = uniform(0.0)

const BAY_PITCH_M = 2.2
/** Middle of the last coach. */
const LAST_COACH_M = -(TERMINUS_CAR_COUNT - 3) * CARRIAGE_PITCH_M

/** Warm window-shaped light patches from the coaches onto nearby surfaces (emissive term). */
export function trainWindowSpillNode(latMaxM: number, intensityScale: number) {
  const rel = positionWorld.sub(uTrainCenter)
  const along = rel.x.mul(uTrainForward.x).add(rel.z.mul(uTrainForward.z))
  const perpX = rel.x.sub(uTrainForward.x.mul(along))
  const perpZ = rel.z.sub(uTrainForward.z.mul(along))
  const latDist = perpX.mul(perpX).add(perpZ.mul(perpZ)).sqrt()
  const vertDist = abs(rel.y.sub(0.65))

  const coachAlong = along.sub(uTrainSpillShiftM)
  const longMask = smoothstep(float(LAST_COACH_M - 8.4), float(LAST_COACH_M - 7.0), coachAlong).mul(
    float(1.0).sub(smoothstep(float(7.0), float(8.4), coachAlong))
  )
  const carLocal = along.sub(floor(along.div(CARRIAGE_PITCH_M).add(0.5)).mul(CARRIAGE_PITCH_M))
  const bayLocal = abs(carLocal.sub(floor(carLocal.div(BAY_PITCH_M).add(0.5)).mul(BAY_PITCH_M)))
  const spread = latDist.mul(0.09).add(0.08)
  const windowPatch = float(1.0)
    .sub(smoothstep(float(0.62).sub(spread), float(0.62).add(spread), bayLocal))
    .mul(float(1.0).sub(smoothstep(float(7.2), float(7.9), abs(carLocal))))
  const latMask = smoothstep(float(1.35), float(1.75), latDist).mul(
    float(1.0).sub(smoothstep(float(1.9), float(latMaxM), latDist))
  )
  const vertMask = float(1.0).sub(smoothstep(float(0.35), float(2.15), vertDist))
  const upCatch = normalWorld.y.clamp(0.0, 1.0).mul(normalWorld.y.clamp(0.0, 1.0)).mul(0.86).add(0.14)
  return color('#ffad4d').mul(
    longMask.mul(latMask).mul(vertMask).mul(windowPatch.mul(0.85).add(0.15)).mul(upCatch).mul(uTrainSpill).mul(intensityScale)
  )
}

import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { WINDOW_MAX_PITCH_RAD, WINDOW_MIN_PITCH_RAD, computeShortestRecenterYaw } from '../../camera/CameraRig'

describe('looking around the cabin', () => {
  it('supports unrestricted 360° interior yaw with comfortable pitch bounds and shortest-path recenter', () => {
    expect(THREE.MathUtils.radToDeg(WINDOW_MIN_PITCH_RAD)).toBeCloseTo(-55, 2)
    expect(THREE.MathUtils.radToDeg(WINDOW_MAX_PITCH_RAD)).toBeCloseTo(60, 2)

    // +350° recenter must rotate +10° forward to +360° (NOT -350° backward!)
    const from350 = THREE.MathUtils.degToRad(350)
    const targetFrom350 = computeShortestRecenterYaw(from350)
    expect(THREE.MathUtils.radToDeg(targetFrom350 - from350)).toBeCloseTo(10, 3)
    expect(Math.sin(targetFrom350)).toBeCloseTo(0, 5)
    expect(Math.cos(targetFrom350)).toBeCloseTo(1, 5)

    // -350° recenter must rotate -10° to -360°
    const fromNeg350 = THREE.MathUtils.degToRad(-350)
    const targetFromNeg350 = computeShortestRecenterYaw(fromNeg350)
    expect(THREE.MathUtils.radToDeg(targetFromNeg350 - fromNeg350)).toBeCloseTo(-10, 3)

    // +170° recenter rotates -170° to 0°
    const from170 = THREE.MathUtils.degToRad(170)
    expect(THREE.MathUtils.radToDeg(computeShortestRecenterYaw(from170) - from170)).toBeCloseTo(-170, 3)

    // +550° (1.53 turns) rotates +170° to +720° (shortest path <= 180°!)
    const from550 = THREE.MathUtils.degToRad(550)
    const delta550 = THREE.MathUtils.radToDeg(computeShortestRecenterYaw(from550) - from550)
    expect(Math.abs(delta550)).toBeLessThanOrEqual(180.001)
    expect(delta550).toBeCloseTo(170, 3)
  })
})

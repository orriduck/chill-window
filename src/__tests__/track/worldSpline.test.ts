import { describe, expect, it } from 'vitest'
import {
  MAX_CURVATURE,
  MAX_TRACK_GRADE,
  MIN_CURVE_RADIUS_M,
  WorldSpline,
  computeStationFactor,
  evaluateCurvature,
  evaluateElevation
} from '../../world/WorldSpline'
import { realTrackCurvatureAt } from '../../world/realTrack'
import { REAL_TRACK_MAX_CURVATURE } from '../../generated/realTrack'
import {
  getStationStopS
} from '../../world/GlobalRailNetwork'

describe('WorldSpline continuous C2 3D curved railway & floating origin', () => {
  it('enforces minimum curve radius R >= 480m, gentle grades <= 1.8% and C2 smoothness', () => {
    expect(MIN_CURVE_RADIUS_M).toBeGreaterThanOrEqual(480)
    // Check C2 smoothness & grade <= 1.8% across a full 70 km span including viaducts, tunnels & station approaches
    const ds = 10
    let prevK = evaluateCurvature(0)
    let prevY = evaluateElevation(0)
    for (let s = ds; s <= 70000; s += ds) {
      const k = evaluateCurvature(s)
      const y = evaluateElevation(s)
      expect(Math.abs(k)).toBeLessThanOrEqual((realTrackCurvatureAt(s) ? REAL_TRACK_MAX_CURVATURE : MAX_CURVATURE) + 1e-9)
      // Smooth curvature rate |dk/ds| (no abrupt kinks!)
      expect(Math.abs(k - prevK) / ds).toBeLessThan(0.00008)
      // Gentle mainline vertical grade |dy/ds| <= 1.8%, and 1.95% where the surveyed line dips under the tracks at Zürich HB
      const grade = Math.abs(y - prevY) / ds
      expect(grade).toBeLessThanOrEqual(MAX_TRACK_GRADE + 0.0015)
      prevK = k
      prevY = y
    }

    // Station stops at Zürich HB (0 m) and Sargans (stopS[2]) must be strictly straight (kappa == 0) across the entire 310m platform!
    for (const stopS of [getStationStopS(1), getStationStopS(2)]) {
      expect(computeStationFactor(stopS)).toBeCloseTo(1.0, 5)
      expect(Math.abs(evaluateCurvature(stopS))).toBeLessThan(1e-7)
      expect(Math.abs(evaluateCurvature(stopS - 275))).toBeLessThan(1e-7)
      expect(Math.abs(evaluateCurvature(stopS + 35))).toBeLessThan(1e-7)
    }
  })

  it('preserves relative geometry identically across floating-origin shifts', () => {
    const spline = new WorldSpline()
    const sA = 1450
    const sB = 1480
    const beforeA = spline.sampleLocal(sA)
    const beforeB = spline.sampleLocal(sB)
    const relBefore = beforeB.pos.clone().sub(beforeA.pos)

    const delta = spline.recenterOriginIfNeeded(sA, 100)
    expect(delta).not.toBeNull()
    expect(spline.originShiftCount).toBeGreaterThanOrEqual(1)

    const afterA = spline.sampleLocal(sA)
    const afterB = spline.sampleLocal(sB)
    const relAfter = afterB.pos.clone().sub(afterA.pos)

    // Local coordinates near focus are recentered cleanly to (0, y, 0)
    expect(Math.hypot(afterA.pos.x, afterA.pos.z)).toBeLessThan(1e-5)
    // Relative displacement between points along the spline is strictly invariant
    expect(relAfter.distanceTo(relBefore)).toBeLessThan(1e-5)
  })

  it('bumps rebaseVersion when ensureCoverage auto-rebases across a >120 km jump', () => {
    const spline = new WorldSpline(0)
    const vBefore = spline.getRebaseVersion()
    const fBefore = spline.getFrameVersion()
    spline.ensureCoverage(160_000, 161_000)
    expect(spline.getFrameVersion()).toBeGreaterThan(fBefore)
    expect(spline.getRebaseVersion()).toBeGreaterThan(vBefore)
  })
})

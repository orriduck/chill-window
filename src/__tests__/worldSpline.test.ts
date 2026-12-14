import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import {
  MAX_CURVATURE,
  MAX_TRACK_GRADE,
  MIN_CURVE_RADIUS_M,
  WorldSpline,
  computeBridgeVariant,
  computeIsMegaBridge,
  computeSnowShedFactor,
  computeStationFactor,
  computeTunnelFactor,
  computeTunnelStyle,
  evaluateCurvature,
  evaluateElevation,
  getSegmentLevelCrossingS
} from '../world/WorldSpline'
import {
  ADAPTIVE_RAIL_AHEAD_M,
  ADAPTIVE_RAIL_BACK_M,
  ADAPTIVE_RAIL_TOTAL_SPAN_M,
  buildAdaptiveRailOffsets
} from '../world/WorldStreamer'
import {
  BIOME_REGISTRY,
  STATION_SPACING_M,
  getStationDescriptor,
  sampleBiomeAt
} from '../world/BiomeRegistry'
import { GLOBAL_STATION_COUNT, GLOBAL_STATIONS } from '../world/GlobalRailNetwork'

describe('WorldSpline continuous C2 3D curved railway & floating origin', () => {
  it('enforces minimum curve radius R >= 480m, gentle grades <= 1.8%, C2 smoothness, and 3.39 km adaptive rail span', () => {
    expect(MIN_CURVE_RADIUS_M).toBeGreaterThanOrEqual(480)
    expect(ADAPTIVE_RAIL_BACK_M).toBeGreaterThanOrEqual(950)
    expect(ADAPTIVE_RAIL_AHEAD_M).toBeGreaterThanOrEqual(2400)
    expect(ADAPTIVE_RAIL_TOTAL_SPAN_M).toBeGreaterThanOrEqual(3350)

    const offsets = buildAdaptiveRailOffsets()
    expect(offsets[0]).toBe(-ADAPTIVE_RAIL_BACK_M)
    expect(offsets[offsets.length - 1]).toBe(ADAPTIVE_RAIL_AHEAD_M)
    // Verify 2.0m fine longitudinal step throughout [-320..+420] around the 301m train!
    for (let i = 1; i < offsets.length; i++) {
      const mid = (offsets[i - 1] + offsets[i]) * 0.5
      const step = offsets[i] - offsets[i - 1]
      if (mid > -320 && mid < 420) {
        expect(step).toBeCloseTo(2.0, 5)
      }
    }

    // Check C2 smoothness & grade <= 1.8% across a full 70 km span including viaducts, tunnels & station approaches
    const ds = 10
    let prevK = evaluateCurvature(0)
    let prevY = evaluateElevation(0)
    for (let s = ds; s <= 70000; s += ds) {
      const k = evaluateCurvature(s)
      const y = evaluateElevation(s)
      expect(Math.abs(k)).toBeLessThanOrEqual(MAX_CURVATURE + 1e-9)
      // Smooth curvature rate |dk/ds| (no abrupt kinks!)
      expect(Math.abs(k - prevK) / ds).toBeLessThan(0.00008)
      // Gentle mainline vertical grade |dy/ds| <= 1.8%
      const grade = Math.abs(y - prevY) / ds
      expect(grade).toBeLessThanOrEqual(MAX_TRACK_GRADE + 0.001)
      prevK = k
      prevY = y
    }

    // Station stops at 35,000m and 70,000m must be strictly straight (kappa == 0) across the entire 310m platform!
    for (const stopS of [STATION_SPACING_M, STATION_SPACING_M * 2]) {
      expect(computeStationFactor(stopS)).toBeCloseTo(1.0, 5)
      expect(Math.abs(evaluateCurvature(stopS))).toBeLessThan(1e-7)
      expect(Math.abs(evaluateCurvature(stopS - 275))).toBeLessThan(1e-7)
      expect(Math.abs(evaluateCurvature(stopS + 35))).toBeLessThan(1e-7)
    }
  })

  it('produces proper right-handed orthonormal [left, up, tangent] frames with smooth banking', () => {
    const spline = new WorldSpline()
    const mat = new THREE.Matrix4()

    for (const s of [0, 3500, 11400, 21000, STATION_SPACING_M, STATION_SPACING_M + 12000, STATION_SPACING_M * 2]) {
      const smp = spline.sampleLocal(s)
      expect(smp.tangent.length()).toBeCloseTo(1.0, 4)
      expect(smp.left.length()).toBeCloseTo(1.0, 4)
      expect(smp.up.length()).toBeCloseTo(1.0, 4)

      expect(Math.abs(smp.tangent.dot(smp.left))).toBeLessThan(1e-4)
      expect(Math.abs(smp.tangent.dot(smp.up))).toBeLessThan(1e-4)
      expect(Math.abs(smp.left.dot(smp.up))).toBeLessThan(1e-4)

      // Proper rotation matrix (det == +1, zero mirrored/inverted normals)
      mat.makeBasis(smp.left, smp.up, smp.tangent)
      expect(mat.determinant()).toBeCloseTo(1.0, 4)

      // Bank angle stays realistic (<= 4.5 deg) and zero at stations
      expect(Math.abs(smp.bankRad)).toBeLessThanOrEqual(THREE.MathUtils.degToRad(4.5) + 1e-5)
      if (s === STATION_SPACING_M || s === STATION_SPACING_M * 2) {
        expect(Math.abs(smp.bankRad)).toBeLessThan(1e-6)
      }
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

  it('cycles seamlessly across all 23 global railway stations with mountain tunnels, 6 subsea bored tunnels, snow-sheds & crossings', () => {
    expect(BIOME_REGISTRY.length).toBe(GLOBAL_STATION_COUNT)
    expect(GLOBAL_STATIONS.length).toBe(23)

    for (let i = 1; i <= 23; i++) {
      const desc = getStationDescriptor(i)
      expect(desc.name).toBe(GLOBAL_STATIONS[i - 1].name)
      const atStop = sampleBiomeAt(desc.stopS)
      expect(atStop.primary.stationId).toBe(desc.stationId)
    }

    // Smooth corridor transition after departing Zürich HB (72000 + 480..4080)
    const midTransition = sampleBiomeAt(STATION_SPACING_M + 1620)
    expect(midTransition.blend).toBeGreaterThan(0.1)
    expect(midTransition.snowCover).toBeGreaterThan(0.25)
    expect(midTransition.snowCover).toBeLessThan(0.9)

    // Zürich Alps (leg 0) features carved mountain tunnel & snow-shed
    const [zurichT0, zurichT1] = GLOBAL_STATIONS[0].tunnelRangeInLeg!
    const [zurichS0, zurichS1] = GLOBAL_STATIONS[0].snowShedRangeInLeg!
    expect(computeTunnelFactor((zurichT0 + zurichT1) * 0.5)).toBeGreaterThan(0.95)
    expect(computeTunnelStyle((zurichT0 + zurichT1) * 0.5)).toBe('mountain')
    expect(computeSnowShedFactor((zurichS0 + zurichS1) * 0.5)).toBeGreaterThan(0.95)

    // Bering Strait (leg 13: Anadyr -> Anchorage) features pressurized subsea tunnel above 61°N with gentle <= 1.8% coastal dive!
    const [beringT0, beringT1] = GLOBAL_STATIONS[13].tunnelRangeInLeg!
    const beringMidS = 13 * STATION_SPACING_M + (beringT0 + beringT1) * 0.5
    expect(computeTunnelFactor(beringMidS)).toBeGreaterThan(0.95)
    expect(computeTunnelStyle(beringMidS)).toBe('subsea')
    expect(computeIsMegaBridge(beringMidS)).toBe(false)
    // Verify coastal dive ramp grade stays strictly <= 1.8% and track stays above y = +5.0m (zero sea-plane clipping!)
    let prevY = evaluateElevation(13 * STATION_SPACING_M + beringT0 - 900)
    for (let ds = -890; ds <= beringT1 - beringT0 + 900; ds += 10) {
      const y = evaluateElevation(13 * STATION_SPACING_M + beringT0 + ds)
      expect(y).toBeGreaterThanOrEqual(5.0)
      expect(Math.abs(y - prevY) / 10).toBeLessThanOrEqual(MAX_TRACK_GRADE + 0.001)
      prevY = y
    }

    // Shanghai Hongqiao (leg 7) uses cable-stayed Yangtze river bridge
    const [shV0, shV1] = GLOBAL_STATIONS[7].viaductRangeInLeg
    expect(computeBridgeVariant(7 * STATION_SPACING_M + (shV0 + shV1) * 0.5)).toBe('cable-stayed')

    // Budapest Danube (leg 2) features level crossing in rural outskirts
    expect(getSegmentLevelCrossingS(2)).toBe(2 * STATION_SPACING_M + GLOBAL_STATIONS[2].levelCrossingLocalS!)
  })
})

import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import {
  MAX_CURVATURE,
  WorldSpline,
  computeSnowShedFactor,
  computeStationFactor,
  computeTunnelFactor,
  evaluateCurvature,
  getSegmentLevelCrossingS
} from '../world/WorldSpline'
import {
  BIOME_REGISTRY,
  STATION_SPACING_M,
  getStationDescriptor,
  sampleBiomeAt
} from '../world/BiomeRegistry'

describe('WorldSpline continuous 3D curved railway & floating origin', () => {
  it('enforces minimum curve radius R >= 260m and straight station corridors', () => {
    for (let s = 0; s <= 7500; s += 25) {
      const k = evaluateCurvature(s)
      expect(Math.abs(k)).toBeLessThanOrEqual(MAX_CURVATURE + 1e-9)
    }

    // Station stops at 2400m and 4800m must be strictly straight (kappa == 0)
    for (const stopS of [STATION_SPACING_M, STATION_SPACING_M * 2]) {
      expect(computeStationFactor(stopS)).toBeCloseTo(1.0, 5)
      expect(Math.abs(evaluateCurvature(stopS))).toBeLessThan(1e-7)
      expect(Math.abs(evaluateCurvature(stopS - 60))).toBeLessThan(1e-7)
      expect(Math.abs(evaluateCurvature(stopS + 60))).toBeLessThan(1e-7)
    }
  })

  it('produces proper right-handed orthonormal [left, up, tangent] frames with smooth banking', () => {
    const spline = new WorldSpline()
    const mat = new THREE.Matrix4()

    for (const s of [0, 350, 960, 1800, 2400, 3400, 4800]) {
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
      if (s === 2400 || s === 4800) {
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

  it('cycles seamlessly across all 5 global biomes with tunnels, snow-sheds & level crossings', () => {
    expect(BIOME_REGISTRY.length).toBe(5)
    const expectedStations = [
      'Nordlys Glacier',
      'Fjordhaven Pier',
      'Karelia Valley',
      'Aurelia Terrace',
      'Solstice Summit'
    ]
    for (let i = 1; i <= 5; i++) {
      const desc = getStationDescriptor(i)
      expect(desc.name).toBe(expectedStations[i - 1])
      // Every station stop stays anchored in its own biome (transitions happen after departure)
      const atStop = sampleBiomeAt(desc.stopS)
      expect(atStop.primary.id).toBe(desc.biomeId)
    }

    // Smooth biome transition between Alpine and Fjord after departing Nordlys Glacier (2400 + 160..510)
    const midTransition = sampleBiomeAt(STATION_SPACING_M + 335)
    expect(midTransition.blend).toBeGreaterThan(0.1)
    expect(midTransition.snowCover).toBeGreaterThan(0.2)
    expect(midTransition.snowCover).toBeLessThan(0.9)

    // Lantern Towns (segment 3) features real carved mountain tunnel, snow-shed & level crossing
    const lanternBase = 3 * STATION_SPACING_M
    expect(computeTunnelFactor(lanternBase + 810)).toBeGreaterThan(0.95)
    expect(computeSnowShedFactor(lanternBase + 1160)).toBeGreaterThan(0.95)
    expect(getSegmentLevelCrossingS(3)).toBe(lanternBase + 1920)
  })
})

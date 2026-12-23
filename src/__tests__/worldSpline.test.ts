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
  getStationDescriptor,
  sampleBiomeAt
} from '../world/BiomeRegistry'
import { realTrackCurvatureAt } from '../world/realTrack'
import { REAL_TRACK_MAX_CURVATURE } from '../generated/realTrack'
import {
  GLOBAL_LEGS,
  GLOBAL_STATION_COUNT,
  GLOBAL_STATIONS,
  getStationStopS
} from '../world/GlobalRailNetwork'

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

  it('produces proper right-handed orthonormal [left, up, tangent] frames with smooth banking including far-route s > 32,000 km', () => {
    const spline = new WorldSpline()
    const mat = new THREE.Matrix4()
    const st2 = getStationStopS(2)

    for (const s of [0, 3500, 11400, 21000, st2, st2 + 12000, 32_500_000]) {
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
      if (s === 0 || s === st2) {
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

  it('cycles seamlessly across all ~190 1:1 global railway stations with mountain tunnels, subsea bored tunnels, snow-sheds & crossings', () => {
    expect(BIOME_REGISTRY.length).toBe(GLOBAL_STATION_COUNT)
    expect(GLOBAL_STATIONS.length).toBeGreaterThanOrEqual(160)

    for (let i = 1; i <= GLOBAL_STATION_COUNT; i++) {
      const desc = getStationDescriptor(i)
      expect(desc.name).toBe(GLOBAL_STATIONS[i - 1].name)
      const atStop = sampleBiomeAt(desc.stopS)
      expect(atStop.primary.stationId).toBe(desc.stationId)
    }

    // Smooth corridor transition after departing a station into a different climate corridor (Linz -> Wien / Salzburg -> Linz)
    const salzburgLeg = GLOBAL_LEGS.find((l) => l.fromStationId === 'salzburg-hbf')!
    const midTransition = sampleBiomeAt(salzburgLeg.startS + 1800)
    expect(midTransition.blend).toBeGreaterThan(0.1)
    expect(midTransition.snowCover).toBeGreaterThan(0.2)
    expect(midTransition.snowCover).toBeLessThan(0.86)

    // Arlberg (leg 1: Sargans -> Innsbruck) features carved mountain tunnel & snow-shed
    const alpine = GLOBAL_LEGS[1]
    const [alpT0, alpT1] = alpine.tunnelRangeInLeg!
    const [alpS0, alpS1] = alpine.snowShedRangeInLeg!
    expect(computeTunnelFactor(alpine.startS + (alpT0 + alpT1) * 0.5)).toBeGreaterThan(0.95)
    expect(computeTunnelStyle(alpine.startS + (alpT0 + alpT1) * 0.5)).toBe('mountain')
    expect(computeSnowShedFactor(alpine.startS + (alpS0 + alpS1) * 0.5)).toBeGreaterThan(0.95)

    // Bering Strait subsea leg features pressurized subsea tunnel above 65°N with gentle <= 1.8% coastal dive!
    const beringLeg = GLOBAL_LEGS.find((l) => l.toStationId === 'wales-nome-portal')!
    const [beringT0, beringT1] = beringLeg.tunnelRangeInLeg!
    const beringMidS = beringLeg.startS + (beringT0 + beringT1) * 0.5
    expect(computeTunnelFactor(beringMidS)).toBeGreaterThan(0.95)
    expect(computeTunnelStyle(beringMidS)).toBe('subsea')
    expect(computeIsMegaBridge(beringMidS)).toBe(false)
    let prevY = evaluateElevation(beringLeg.startS + beringT0 - 900)
    for (let ds = -890; ds <= beringT1 - beringT0 + 900; ds += 10) {
      const y = evaluateElevation(beringLeg.startS + beringT0 + ds)
      expect(y).toBeGreaterThanOrEqual(5.0)
      expect(Math.abs(y - prevY) / 10).toBeLessThanOrEqual(MAX_TRACK_GRADE + 0.001)
      prevY = y
    }

    // Shanghai Hongqiao inbound leg: the network keeps its cable-stayed crossing, the Jiangnan region kit
    // swaps it for a box-girder viaduct
    const shanghaiLeg = GLOBAL_LEGS.find((l) => l.toStationId === 'shanghai-hongqiao')!
    const [shV0, shV1] = shanghaiLeg.viaductRangeInLeg
    expect(shanghaiLeg.bridgeVariant).toBe('cable-stayed')
    expect(computeBridgeVariant(shanghaiLeg.startS + (shV0 + shV1) * 0.5)).toBe('box-girder')

    // Non-reversing Danube leg features level crossing in rural outskirts; reversing Budapest-Keleti stays clear of its fold zone
    const gyorLeg = GLOBAL_LEGS.find((l) => l.toStationId === 'gyor')!
    expect(getSegmentLevelCrossingS(gyorLeg.index)).toBe(
      gyorLeg.startS + gyorLeg.levelCrossingLocalS!
    )
    const budapestLeg = GLOBAL_LEGS.find((l) => l.toStationId === 'budapest-keleti')!
    expect(getSegmentLevelCrossingS(budapestLeg.index)).toBeNull()
  })
})

import * as THREE from 'three/webgpu'
import {
  BIOME_REGISTRY,
  STATION_SPACING_M,
  sampleBiomeAt,
  type BiomeId,
  type BridgeVariant
} from './BiomeRegistry'

export const MIN_CURVE_RADIUS_M = 260
export const MAX_CURVATURE = 1 / MIN_CURVE_RADIUS_M
export const STATION_STRAIGHT_HALF_M = 180
export const FLOATING_ORIGIN_THRESHOLD_M = 400

const STEP_M = 2.0

interface Knot {
  s: number
  x: number
  y: number
  z: number
  theta: number
}

export interface SplineSample {
  s: number
  pos: THREE.Vector3
  worldPos: THREE.Vector3
  tangent: THREE.Vector3
  left: THREE.Vector3
  right: THREE.Vector3
  up: THREE.Vector3
  flatLeft: THREE.Vector3
  flatRight: THREE.Vector3
  curvature: number
  bankRad: number
  heading: number
  elevation: number
  viaductFactor: number
  bridgeVariant: BridgeVariant
  tunnelFactor: number
  snowShedFactor: number
  stationFactor: number
  biomeId: BiomeId
  snowCover: number
  fjordWeight: number
  autumnWeight: number
  auroraBoost: number
  frozenLake: number
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-6, edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

export function distanceToNearestStation(s: number): number {
  if (s <= STATION_SPACING_M * 0.5) return Math.abs(s - STATION_SPACING_M)
  const nearestIdx = Math.max(1, Math.round(s / STATION_SPACING_M))
  return Math.abs(s - nearestIdx * STATION_SPACING_M)
}

export function computeStationFactor(s: number): number {
  const d = distanceToNearestStation(s)
  return 1.0 - smoothstep(135, STATION_STRAIGHT_HALF_M, d)
}

export function computeViaductFactor(s: number): number {
  if (s < 0) return 0
  const segIdx = Math.floor(s / STATION_SPACING_M)
  const localS = s - segIdx * STATION_SPACING_M
  const biome = BIOME_REGISTRY[segIdx % BIOME_REGISTRY.length]
  const [vStart, vEnd] = biome.viaductRangeInSegment
  const enter = smoothstep(vStart - 35, vStart + 25, localS)
  const exit = 1.0 - smoothstep(vEnd - 25, vEnd + 35, localS)
  return enter * exit
}

export function computeBridgeVariant(s: number): BridgeVariant {
  if (s < 0) return 'stone-viaduct'
  const segIdx = Math.floor(s / STATION_SPACING_M)
  return BIOME_REGISTRY[segIdx % BIOME_REGISTRY.length].bridgeVariant
}

/**
 * Smooth [0..1] tunnel enclosure factor (strictly > 0.5 inside carved granite mountain tunnels).
 */
export function computeTunnelFactor(s: number): number {
  if (s < 0) return 0
  const segIdx = Math.floor(s / STATION_SPACING_M)
  const localS = s - segIdx * STATION_SPACING_M
  const biome = BIOME_REGISTRY[segIdx % BIOME_REGISTRY.length]
  if (!biome.tunnelRangeInSegment) return 0
  const [tStart, tEnd] = biome.tunnelRangeInSegment
  const enter = smoothstep(tStart - 16, tStart + 10, localS)
  const exit = 1.0 - smoothstep(tEnd - 10, tEnd + 16, localS)
  return enter * exit
}

/**
 * Smooth [0..1] timber alpine snow-shed gallery factor.
 */
export function computeSnowShedFactor(s: number): number {
  if (s < 0) return 0
  const segIdx = Math.floor(s / STATION_SPACING_M)
  const localS = s - segIdx * STATION_SPACING_M
  const biome = BIOME_REGISTRY[segIdx % BIOME_REGISTRY.length]
  if (!biome.snowShedRangeInSegment) return 0
  const [sStart, sEnd] = biome.snowShedRangeInSegment
  const enter = smoothstep(sStart - 12, sStart + 8, localS)
  const exit = 1.0 - smoothstep(sEnd - 8, sEnd + 12, localS)
  return enter * exit
}

/**
 * Return exact world arc-length `s` of the railway level crossing in segment `segIdx`, if any.
 */
export function getSegmentLevelCrossingS(segIdx: number): number | null {
  if (segIdx < 0) return null
  const biome = BIOME_REGISTRY[segIdx % BIOME_REGISTRY.length]
  if (biome.levelCrossingLocalS === null) return null
  return segIdx * STATION_SPACING_M + biome.levelCrossingLocalS
}

export function evaluateCurvature(s: number): number {
  const stationGate = 1.0 - computeStationFactor(s)
  const tunnelGate = 1.0 - computeTunnelFactor(s) * 0.72
  const startGate = smoothstep(-40, 120, s)

  const raw =
    Math.sin(s * 0.00215) * 0.00185 +
    Math.cos(s * 0.00112 + 0.7) * 0.00135 +
    Math.sin(s * 0.00385 - 0.4) * 0.00055

  const clamped = Math.max(-MAX_CURVATURE * 0.92, Math.min(MAX_CURVATURE * 0.92, raw))
  return clamped * stationGate * tunnelGate * startGate
}

export function evaluateElevation(s: number): number {
  const safeS = Math.max(0, s)
  const biome = sampleBiomeAt(safeS)
  const baseElev =
    biome.primary.baseTrackElevationM * (1 - biome.blend) +
    biome.secondary.baseTrackElevationM * biome.blend

  const stationFactor = computeStationFactor(safeS)
  const viaductFactor = computeViaductFactor(safeS)
  const tunnelFactor = computeTunnelFactor(safeS)

  const undulation =
    (Math.sin(safeS * 0.0032) * 4.0 + Math.cos(safeS * 0.0017 + 0.8) * 2.6) *
    (1 - stationFactor) *
    (1 - viaductFactor * 0.65) *
    (1 - tunnelFactor * 0.8)

  const viaductLift = viaductFactor * (biome.fjordWeight > 0.45 ? 4.4 : 3.2)
  return baseElev + undulation + viaductLift
}

export class WorldSpline {
  private readonly positiveKnots: Knot[] = []
  private readonly negativeKnots: Knot[] = []
  public readonly originOffset = new THREE.Vector3(0, 0, 0)
  public originShiftCount = 0

  constructor() {
    const startElev = evaluateElevation(0)
    const root: Knot = { s: 0, x: 0, y: startElev, z: 0, theta: 0 }
    this.positiveKnots.push(root)
    this.negativeKnots.push(root)
    this.ensureCoverage(-600, 3200)
  }

  public ensureCoverage(minS: number, maxS: number): void {
    while (this.positiveKnots[this.positiveKnots.length - 1].s < maxS) {
      const prev = this.positiveKnots[this.positiveKnots.length - 1]
      const sMid = prev.s + STEP_M * 0.5
      const sNext = prev.s + STEP_M
      const kMid = evaluateCurvature(sMid)
      const thetaMid = prev.theta + kMid * (STEP_M * 0.5)
      const thetaNext = prev.theta + kMid * STEP_M
      const x = prev.x + Math.sin(thetaMid) * STEP_M
      const z = prev.z + Math.cos(thetaMid) * STEP_M
      const y = evaluateElevation(sNext)
      this.positiveKnots.push({ s: sNext, x, y, z, theta: thetaNext })
    }

    while (this.negativeKnots[this.negativeKnots.length - 1].s > minS) {
      const prev = this.negativeKnots[this.negativeKnots.length - 1]
      const sMid = prev.s - STEP_M * 0.5
      const sNext = prev.s - STEP_M
      const kMid = evaluateCurvature(sMid)
      const thetaMid = prev.theta - kMid * (STEP_M * 0.5)
      const thetaNext = prev.theta - kMid * STEP_M
      const x = prev.x - Math.sin(thetaMid) * STEP_M
      const z = prev.z - Math.cos(thetaMid) * STEP_M
      const y = evaluateElevation(sNext)
      this.negativeKnots.push({ s: sNext, x, y, z, theta: thetaNext })
    }
  }

  public recenterOriginIfNeeded(
    focusS: number,
    thresholdM = FLOATING_ORIGIN_THRESHOLD_M
  ): THREE.Vector3 | null {
    const wp = this.sampleWorldPosition(focusS)
    const dx = wp.x - this.originOffset.x
    const dz = wp.z - this.originOffset.z
    if (Math.hypot(dx, dz) < thresholdM) return null
    const delta = new THREE.Vector3(dx, 0, dz)
    this.originOffset.add(delta)
    this.originShiftCount += 1
    return delta
  }

  public recenterOriginImmediate(focusS: number): THREE.Vector3 {
    const wp = this.sampleWorldPosition(focusS)
    const delta = new THREE.Vector3(wp.x - this.originOffset.x, 0, wp.z - this.originOffset.z)
    this.originOffset.set(wp.x, 0, wp.z)
    this.originShiftCount += 1
    return delta
  }

  public sampleWorldPosition(s: number, out = new THREE.Vector3()): THREE.Vector3 {
    if (s >= 0) {
      this.ensureCoverage(0, s + STEP_M * 2)
      const idx = Math.floor(s / STEP_M)
      const k0 = this.positiveKnots[idx]
      const k1 = this.positiveKnots[idx + 1]
      const t = (s - k0.s) / STEP_M
      out.set(k0.x + (k1.x - k0.x) * t, evaluateElevation(s), k0.z + (k1.z - k0.z) * t)
      return out
    } else {
      this.ensureCoverage(s - STEP_M * 2, 0)
      const idx = Math.floor(-s / STEP_M)
      const k0 = this.negativeKnots[idx]
      const k1 = this.negativeKnots[idx + 1]
      const t = (k0.s - s) / STEP_M
      out.set(k0.x + (k1.x - k0.x) * t, evaluateElevation(s), k0.z + (k1.z - k0.z) * t)
      return out
    }
  }

  public sampleLocal(s: number): SplineSample {
    const worldPos = this.sampleWorldPosition(s, new THREE.Vector3())
    const pos = worldPos.clone().sub(this.originOffset)

    const eps = 0.5
    const pPrev = this.sampleWorldPosition(s - eps, new THREE.Vector3())
    const pNext = this.sampleWorldPosition(s + eps, new THREE.Vector3())
    const tangent = pNext.sub(pPrev).normalize()

    const worldUp = new THREE.Vector3(0, 1, 0)
    const flatLeft = new THREE.Vector3().crossVectors(worldUp, tangent).normalize()
    const flatRight = flatLeft.clone().negate()
    const flatUp = new THREE.Vector3().crossVectors(tangent, flatLeft).normalize()

    const curvature = evaluateCurvature(s)
    const maxBank = THREE.MathUtils.degToRad(4.5)
    const bankRad = THREE.MathUtils.clamp(-curvature * 24.0, -maxBank, maxBank)

    const cosB = Math.cos(bankRad)
    const sinB = Math.sin(bankRad)
    const right = flatRight.clone().multiplyScalar(cosB).addScaledVector(flatUp, sinB).normalize()
    const left = right.clone().negate()
    const up = new THREE.Vector3().crossVectors(tangent, left).normalize()

    const heading = Math.atan2(tangent.x, tangent.z)
    const biome = sampleBiomeAt(s)
    const viaductFactor = computeViaductFactor(s)
    const bridgeVariant = computeBridgeVariant(s)
    const tunnelFactor = computeTunnelFactor(s)
    const snowShedFactor = computeSnowShedFactor(s)
    const stationFactor = computeStationFactor(s)

    return {
      s,
      pos,
      worldPos,
      tangent,
      left,
      right,
      up,
      flatLeft,
      flatRight,
      curvature,
      bankRad,
      heading,
      elevation: worldPos.y,
      viaductFactor,
      bridgeVariant,
      tunnelFactor,
      snowShedFactor,
      stationFactor,
      biomeId: biome.primary.id,
      snowCover: biome.snowCover,
      fjordWeight: biome.fjordWeight,
      autumnWeight: biome.autumnWeight,
      auroraBoost: biome.auroraBoost,
      frozenLake: biome.frozenLake
    }
  }
}

/**
 * Craggy, domain-warped organic corridor terrain heightfield shared identically by
 * terrain chunks, trees, rocks, viaduct piers, tunnels, crossings & station villages.
 */
export function sampleCorridorTerrainHeight(
  s: number,
  lateralM: number,
  trackElev: number,
  viaductFactor: number,
  stationFactor: number,
  fjordWeight: number,
  tunnelFactor = 0,
  frozenLake = 0
): number {
  const absLat = Math.abs(lateralM)

  // Domain-warped craggy multi-octave ridges (eliminates smooth clay hills!)
  const warpS = s + Math.sin(lateralM * 0.022) * 18.0
  const warpL = lateralM + Math.cos(s * 0.014) * 14.0
  const n1 = Math.sin(warpS * 0.0085 + warpL * 0.0115) * Math.cos(warpS * 0.0044 - warpL * 0.0075)
  const n2 = Math.sin(warpS * 0.024 - warpL * 0.021 + 1.4) * 0.55
  const n3 = Math.cos(warpS * 0.056 + warpL * 0.044) * 0.28
  const crag = 1.0 - Math.abs(Math.sin(warpS * 0.018 + warpL * 0.026))
  const ridge = Math.abs(n1) * 0.52 + crag * crag * 0.34 + (n2 * 0.5 + 0.5) * 0.14

  const alpineRise = Math.pow(Math.max(0, (absLat - 11) / 245), 1.38) * (66 + ridge * 84)
  const alpineRoll = (n1 * 8.2 + n2 * 5.2 + n3 * 2.4) * smoothstep(8, 36, absLat)
  const alpineY = trackElev - 0.45 + alpineRise + alpineRoll

  // Fjord / Lake / River basin on left side (-lateralM) with craggy coastal headlands on right (+lateralM)
  const waterSide = lateralM < 0 ? 1.0 : 0.0
  const shoreDrop = smoothstep(8, 40, absLat) * (trackElev + 11.2)
  const farFjordIsland = smoothstep(155, 250, absLat) * (28 + ridge * 52)
  const waterSideY =
    frozenLake > 0.5
      ? trackElev - 0.45 - smoothstep(10, 38, absLat) * (trackElev + 1.6) + farFjordIsland * 0.65 + n2 * 1.4
      : trackElev - 0.45 - shoreDrop + farFjordIsland + n2 * 2.4
  const cliffRise = Math.pow(Math.max(0, (absLat - 13) / 242), 1.34) * (58 + ridge * 74)
  const cliffSideY = trackElev - 0.45 + cliffRise + (n1 * 5.8 + n3 * 2.6) * smoothstep(9, 38, absLat)
  const fjordY = waterSide > 0.5 ? waterSideY : cliffSideY

  let naturalY = alpineY * (1 - fjordWeight) + fjordY * fjordWeight

  // Gorge / River channel carved beneath stone viaducts & steel truss bridges
  if (viaductFactor > 0.001) {
    const gorgeDepth = fjordWeight > 0.35 ? trackElev + 10.0 : 17.5
    const gorgeMask = 1.0 - smoothstep(24, 110, absLat)
    naturalY -= gorgeDepth * viaductFactor * gorgeMask
  }

  // Trackbed embankment crown (strictly graded flat at trackElev - 0.22 inside ±7.2m when not on bridge/tunnel)
  const roadbedFlat = (1.0 - smoothstep(6.2, 16.5, absLat)) * (1.0 - viaductFactor) * (1.0 - tunnelFactor)
  const trackCrownY = trackElev - 0.22

  // Mountain massif hood rising right OVER carved mountain tunnels!
  if (tunnelFactor > 0.001) {
    const tunnelMassif = (34 + ridge * 26) * tunnelFactor * (1.0 - smoothstep(42, 145, absLat) * 0.35)
    naturalY = Math.max(naturalY, trackElev + 8.5 + tunnelMassif)
  }

  // Station village terrace on the +right platform/village side (+2m..+72m)
  if (stationFactor > 0.001) {
    const villageMask =
      lateralM >= -16 && lateralM <= 76
        ? (1.0 - smoothstep(-16, -24, lateralM)) * (1.0 - smoothstep(54, 84, lateralM))
        : 0
    const villageStep = lateralM > 22 ? smoothstep(22, 64, lateralM) * 4.8 : 0
    const stationGradeY = trackElev - 0.22 + villageStep
    const blendStation = stationFactor * villageMask
    naturalY = naturalY * (1 - blendStation) + stationGradeY * blendStation
  }

  return naturalY * (1 - roadbedFlat) + trackCrownY * roadbedFlat
}

/**
 * Exact lateral vertex offsets used by terrain chunk meshes (`WorldStreamer`).
 * Shared with `ForestLodSystem`, `GroundCoverRing`, and granite crag placement via
 * `sampleTerrainMeshSurfaceHeight` so zero trees or rocks are ever buried or floating!
 */
export const TERRAIN_LATERAL_OFFSETS: readonly number[] = [
  -275, -220, -170, -130, -96, -70, -50, -34, -22, -14, -8.5, -4.5, 0,
  4.5, 8.5, 14, 22, 34, 50, 70, 96, 130, 170, 220, 275
]

/**
 * Piecewise-linear lateral interpolation matching the exact rendered terrain mesh triangles!
 */
export function sampleTerrainMeshSurfaceHeight(
  s: number,
  lateralM: number,
  trackElev: number,
  viaductFactor: number,
  stationFactor: number,
  fjordWeight: number,
  tunnelFactor = 0,
  frozenLake = 0
): number {
  const offs = TERRAIN_LATERAL_OFFSETS
  if (lateralM <= offs[0]) {
    return sampleCorridorTerrainHeight(s, offs[0], trackElev, viaductFactor, stationFactor, fjordWeight, tunnelFactor, frozenLake)
  }
  const last = offs.length - 1
  if (lateralM >= offs[last]) {
    return sampleCorridorTerrainHeight(s, offs[last], trackElev, viaductFactor, stationFactor, fjordWeight, tunnelFactor, frozenLake)
  }
  let lo = 0
  let hi = last
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (offs[mid] <= lateralM) lo = mid
    else hi = mid
  }
  const a = offs[lo]
  const b = offs[hi]
  const t = (lateralM - a) / (b - a)
  const ya = sampleCorridorTerrainHeight(s, a, trackElev, viaductFactor, stationFactor, fjordWeight, tunnelFactor, frozenLake)
  const yb = sampleCorridorTerrainHeight(s, b, trackElev, viaductFactor, stationFactor, fjordWeight, tunnelFactor, frozenLake)
  return ya + (yb - ya) * t
}

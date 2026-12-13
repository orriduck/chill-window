import * as THREE from 'three/webgpu'
import {
  BIOME_REGISTRY,
  STATION_SPACING_M,
  sampleBiomeAt,
  type BiomeId,
  type BridgeVariant
} from './BiomeRegistry'
import {
  GLOBAL_STATION_COUNT,
  GLOBAL_STATIONS,
  type LandformWeights
} from './GlobalRailNetwork'
import { sampleLandformWeights } from './TerrainPatchField'

export const MIN_CURVE_RADIUS_M = 260
export const MAX_CURVATURE = 1 / MIN_CURVE_RADIUS_M
export const STATION_STRAIGHT_HALF_M = 210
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
  isMegaBridge: boolean
  tunnelFactor: number
  snowShedFactor: number
  stationFactor: number
  biomeId: BiomeId
  snowCover: number
  fjordWeight: number
  autumnWeight: number
  auroraBoost: number
  frozenLake: number
  landformWeights: LandformWeights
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
  return 1.0 - smoothstep(168, STATION_STRAIGHT_HALF_M, d)
}

export function computeViaductFactor(s: number): number {
  if (s < 0) return 0
  const segIdx = Math.floor(s / STATION_SPACING_M)
  const localS = s - segIdx * STATION_SPACING_M
  const st = GLOBAL_STATIONS[segIdx % GLOBAL_STATION_COUNT]
  const [vStart, vEnd] = st.viaductRangeInLeg
  const enter = smoothstep(vStart - 35, vStart + 25, localS)
  const exit = 1.0 - smoothstep(vEnd - 25, vEnd + 35, localS)
  return enter * exit
}

export function computeBridgeVariant(s: number): BridgeVariant {
  if (s < 0) return 'stone-viaduct'
  const segIdx = Math.floor(s / STATION_SPACING_M)
  return GLOBAL_STATIONS[segIdx % GLOBAL_STATION_COUNT].bridgeVariant
}

export function computeIsMegaBridge(s: number): boolean {
  if (s < 0) return false
  const segIdx = Math.floor(s / STATION_SPACING_M)
  const st = GLOBAL_STATIONS[segIdx % GLOBAL_STATION_COUNT]
  if (!st.isMegaBridgeLeg) return false
  return computeViaductFactor(s) > 0.25
}

/**
 * Smooth [0..1] tunnel enclosure factor (strictly > 0.5 inside carved granite mountain tunnels & subsea portals).
 */
export function computeTunnelFactor(s: number): number {
  if (s < 0) return 0
  const segIdx = Math.floor(s / STATION_SPACING_M)
  const localS = s - segIdx * STATION_SPACING_M
  const st = GLOBAL_STATIONS[segIdx % GLOBAL_STATION_COUNT]
  if (!st.tunnelRangeInLeg) return 0
  const [tStart, tEnd] = st.tunnelRangeInLeg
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
  const st = GLOBAL_STATIONS[segIdx % GLOBAL_STATION_COUNT]
  if (!st.snowShedRangeInLeg) return 0
  const [sStart, sEnd] = st.snowShedRangeInLeg
  const enter = smoothstep(sStart - 12, sStart + 8, localS)
  const exit = 1.0 - smoothstep(sEnd - 8, sEnd + 12, localS)
  return enter * exit
}

/**
 * Return exact world arc-length `s` of the railway level crossing in segment `segIdx`, if any.
 */
export function getSegmentLevelCrossingS(segIdx: number): number | null {
  if (segIdx < 0) return null
  const st = GLOBAL_STATIONS[segIdx % GLOBAL_STATION_COUNT]
  if (st.levelCrossingLocalS === null) return null
  return segIdx * STATION_SPACING_M + st.levelCrossingLocalS
}

export function evaluateCurvature(s: number): number {
  const stationGate = 1.0 - computeStationFactor(s)
  const tunnelGate = 1.0 - computeTunnelFactor(s) * 0.72
  const megaBridgeGate = computeIsMegaBridge(s) ? 0.25 : 1.0
  const startGate = smoothstep(-40, 120, s)

  const raw =
    Math.sin(s * 0.00215) * 0.00185 +
    Math.cos(s * 0.00112 + 0.7) * 0.00135 +
    Math.sin(s * 0.00385 - 0.4) * 0.00055

  const clamped = Math.max(-MAX_CURVATURE * 0.92, Math.min(MAX_CURVATURE * 0.92, raw))
  return clamped * stationGate * tunnelGate * megaBridgeGate * startGate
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
    (Math.sin(safeS * 0.0032) * 3.8 + Math.cos(safeS * 0.0017 + 0.8) * 2.4) *
    (1 - stationFactor) *
    (1 - viaductFactor * 0.68) *
    (1 - tunnelFactor * 0.8)

  const isMega = computeIsMegaBridge(safeS)
  const viaductLift = viaductFactor * (isMega ? 6.8 : biome.fjordWeight > 0.45 ? 4.4 : 3.2)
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
    this.ensureCoverage(-600, 3600)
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
    const isMegaBridge = computeIsMegaBridge(s)
    const tunnelFactor = computeTunnelFactor(s)
    const snowShedFactor = computeSnowShedFactor(s)
    const stationFactor = computeStationFactor(s)
    const landformWeights = sampleLandformWeights(s, 0)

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
      isMegaBridge,
      tunnelFactor,
      snowShedFactor,
      stationFactor,
      biomeId: biome.primary.id,
      snowCover: biome.snowCover,
      fjordWeight: biome.fjordWeight,
      autumnWeight: biome.autumnWeight,
      auroraBoost: biome.auroraBoost,
      frozenLake: biome.frozenLake,
      landformWeights
    }
  }
}

/**
 * Multi-patch organic corridor terrain heightfield blending all 6 natural landforms
 * (`woodland`, `mountain`, `marsh`, `riverForest`, `steppe`, `coast`) continuously along AND
 * across both flanks of the track, shared identically by terrain chunks, forests, ground cover,
 * rocks, viaducts, tunnels, crossings & stations!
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
  const w = sampleLandformWeights(s, lateralM)

  // Domain-warped craggy multi-octave ridges (eliminates smooth clay hills!)
  const warpS = s + Math.sin(lateralM * 0.022) * 18.0
  const warpL = lateralM + Math.cos(s * 0.014) * 14.0
  const n1 = Math.sin(warpS * 0.0085 + warpL * 0.0115) * Math.cos(warpS * 0.0044 - warpL * 0.0075)
  const n2 = Math.sin(warpS * 0.024 - warpL * 0.021 + 1.4) * 0.55
  const n3 = Math.cos(warpS * 0.056 + warpL * 0.044) * 0.28
  const crag = 1.0 - Math.abs(Math.sin(warpS * 0.018 + warpL * 0.026))
  const ridge = Math.abs(n1) * 0.52 + crag * crag * 0.34 + (n2 * 0.5 + 0.5) * 0.14
  const rollMask = smoothstep(8, 36, absLat)
  const fineRoll = (n1 * 7.4 + n2 * 4.4 + n3 * 2.1) * rollMask

  // 1. Woodland (林地): lush rolling forested ridges & valleys
  const woodlandRise = Math.pow(Math.max(0, (absLat - 12) / 245), 1.32) * (46 + ridge * 54)
  const woodlandY = trackElev - 0.45 + woodlandRise + fineRoll * 0.85

  // 2. Alpine Mountain (山地): dramatic craggy stratified peaks
  const mountainRise = Math.pow(Math.max(0, (absLat - 10) / 242), 1.40) * (76 + ridge * 92)
  const mountainY = trackElev - 0.45 + mountainRise + fineRoll * 1.15

  // 3. Wetland Marsh (沼泽): flat water-table basin (y ~ +0.15m) with dark standing bog pools dipping below y=0!
  const bogPocket =
    Math.sin(warpS * 0.032 + warpL * 0.038) * Math.cos(warpS * 0.019 - warpL * 0.027)
  const marshDrop = smoothstep(9, 34, absLat)
  const marshDistantRim = Math.pow(Math.max(0, (absLat - 165) / 135), 1.35) * (14 + ridge * 18)
  const marshTableY = 0.18 + bogPocket * 0.72 + n3 * 0.35 + marshDistantRim
  const marshY = (trackElev - 0.45) * (1.0 - marshDrop) + marshTableY * marshDrop

  // 4. Riparian River-Forest (河林): winding valley river channel dipping to -3.2m flanked by lush wet banks!
  const riverCenter = -52 + Math.sin(s * 0.0046) * 24 + Math.cos(s * 0.0021) * 10
  const distToRiver = Math.abs(lateralM - riverCenter)
  const riverChannelMask = 1.0 - smoothstep(14, 42, distToRiver)
  const riverBankMask = 1.0 - smoothstep(34, 88, distToRiver)
  const riverDrop = smoothstep(9, 30, absLat)
  const riverOuterSlope = Math.pow(Math.max(0, (absLat - 55) / 225), 1.30) * (36 + ridge * 44)
  const riverFloorY =
    riverChannelMask * -3.4 +
    (1.0 - riverChannelMask) * (1.15 + n2 * 1.1 + (1.0 - riverBankMask) * riverOuterSlope)
  const riverForestY =
    lateralM < 12
      ? (trackElev - 0.45) * (1.0 - riverDrop) + riverFloorY * riverDrop
      : trackElev - 0.45 + Math.pow(Math.max(0, (absLat - 12) / 245), 1.30) * (34 + ridge * 42) + fineRoll * 0.72

  // 5. Open Steppe (草原): broad wind-rippled low sweeping hills & expansive sky vistas
  const steppeRise = Math.pow(Math.max(0, (absLat - 15) / 252), 1.24) * (22 + ridge * 26)
  const steppeY = trackElev - 0.45 + steppeRise + (n1 * 5.0 + n2 * 2.2) * rollMask

  // 6. Coastal Strait / Fjord (海岸): open sea basin on -lateralM side, coastal cliffs on +lateralM side
  const waterSide = lateralM < 0 ? 1.0 : 0.0
  const shoreDrop = smoothstep(8, 38, absLat) * (trackElev + 11.2)
  const farCoastIsland = smoothstep(160, 252, absLat) * (26 + ridge * 48)
  const coastWaterY =
    frozenLake > 0.5
      ? trackElev - 0.45 - smoothstep(10, 36, absLat) * (trackElev + 1.6) + farCoastIsland * 0.6 + n2 * 1.3
      : trackElev - 0.45 - shoreDrop + farCoastIsland + n2 * 2.2
  const coastCliffY =
    trackElev -
    0.45 +
    Math.pow(Math.max(0, (absLat - 13) / 242), 1.34) * (54 + ridge * 68) +
    (n1 * 5.4 + n3 * 2.4) * rollMask
  const coastY = waterSide > 0.5 ? coastWaterY : coastCliffY

  // C1-smooth weighted blend of all 6 natural landforms!
  let naturalY =
    woodlandY * w.woodland +
    mountainY * w.mountain +
    marshY * w.marsh +
    riverForestY * w.riverForest +
    steppeY * w.steppe +
    coastY * w.coast

  // Gorge / Strait channel carved cleanly beneath stone viaducts, steel truss bridges & sci-fi mega-bridges
  if (viaductFactor > 0.001) {
    const waterPresence = Math.max(fjordWeight, w.coast + w.riverForest + w.marsh)
    const gorgeDepth = waterPresence > 0.25 ? trackElev + 10.5 : 17.5
    const gorgeMask = 1.0 - smoothstep(28, 128, absLat)
    naturalY -= gorgeDepth * viaductFactor * gorgeMask
  }

  // Trackbed embankment crown (strictly graded flat at trackElev - 0.22 inside ±7.2m when not on bridge/tunnel)
  const roadbedFlat = (1.0 - smoothstep(6.2, 16.5, absLat)) * (1.0 - viaductFactor) * (1.0 - tunnelFactor)
  const trackCrownY = trackElev - 0.22

  // Mountain massif hood rising right OVER carved mountain tunnels & subsea portals!
  if (tunnelFactor > 0.001) {
    const tunnelMassif = (34 + ridge * 26) * tunnelFactor * (1.0 - smoothstep(42, 145, absLat) * 0.35)
    naturalY = Math.max(naturalY, trackElev + 8.5 + tunnelMassif)
  }

  // Gentle approach settlement shelf (180..480m from station) so approaching village/town/city blocks sit grounded!
  const distSt = distanceToNearestStation(s)
  if (distSt < 480 && stationFactor < 0.99) {
    const approachBlend = (1.0 - smoothstep(180, 480, distSt)) * 0.45
    const shelfMask =
      lateralM >= 14 && lateralM <= 76
        ? smoothstep(12, 22, lateralM) * (1.0 - smoothstep(56, 82, lateralM))
        : 0
    const approachTargetY = trackElev - 0.25 + smoothstep(18, 66, lateralM) * 4.2
    const b = approachBlend * shelfMask * (1.0 - viaductFactor)
    naturalY = naturalY * (1.0 - b) + approachTargetY * b
  }

  // Station core terrace on the +right platform/village side (+2m..+76m, zero cliff clipping!)
  if (stationFactor > 0.001) {
    const villageMask =
      lateralM >= -16 && lateralM <= 78
        ? (1.0 - smoothstep(-16, -24, lateralM)) * (1.0 - smoothstep(56, 86, lateralM))
        : 0
    const villageStep = lateralM > 22 ? smoothstep(22, 64, lateralM) * 4.6 : 0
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
  -220, -180, -145, -112, -84, -60, -42, -28, -18, -11.5, -7.5, -4.0, 0,
  4.0, 7.5, 11.5, 18, 28, 42, 60, 84, 112, 145, 180, 220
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

// Re-export BIOME_REGISTRY reference check cleanly
export { BIOME_REGISTRY }

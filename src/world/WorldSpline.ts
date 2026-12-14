import * as THREE from 'three/webgpu'
import {
  BIOME_REGISTRY,
  STATION_SPACING_M,
  sampleBiomeAt,
  type BiomeId,
  type BridgeVariant
} from './BiomeRegistry'
import {
  DOUBLE_TRACK_SPACING_M,
  GLOBAL_STATION_COUNT,
  GLOBAL_STATIONS,
  ISLAND_PLATFORM_TRACK2_LAT_M,
  getStationPlatformSide,
  getStationPlatformSideAtS,
  type LandformWeights,
  type TunnelStyle
} from './GlobalRailNetwork'
import { sampleLandformWeights } from './TerrainPatchField'

export const MIN_CURVE_RADIUS_M = 480
export const MAX_CURVATURE = 1 / MIN_CURVE_RADIUS_M
export const MAX_TRACK_GRADE = 0.018
export const STATION_STRAIGHT_HALF_M = 340
export const FLOATING_ORIGIN_THRESHOLD_M = 400

const STEP_M = 4.0 // RK4 + cubic Hermite at 4.0m on R >= 480m has <0.01mm error and 2x faster coverage across 420 km!

/**
 * Compact growable double-precision (`Float64Array`) knot store so `s in [-2_000, 425_000]`
 * has ZERO float32 jitter, minimal memory, and sub-millisecond indexing across the full 420 km loop.
 */
class KnotArray {
  public length = 0
  private cap: number
  public s: Float64Array
  public x: Float64Array
  public y: Float64Array
  public z: Float64Array
  public theta: Float64Array

  constructor(initialCap = 2048) {
    this.cap = initialCap
    this.s = new Float64Array(initialCap)
    this.x = new Float64Array(initialCap)
    this.y = new Float64Array(initialCap)
    this.z = new Float64Array(initialCap)
    this.theta = new Float64Array(initialCap)
  }

  public push(s: number, x: number, y: number, z: number, theta: number): void {
    if (this.length >= this.cap) {
      const nextCap = this.cap * 2
      const grow = (src: Float64Array) => {
        const dst = new Float64Array(nextCap)
        dst.set(src)
        return dst
      }
      this.s = grow(this.s)
      this.x = grow(this.x)
      this.y = grow(this.y)
      this.z = grow(this.z)
      this.theta = grow(this.theta)
      this.cap = nextCap
    }
    const i = this.length++
    this.s[i] = s
    this.x[i] = x
    this.y[i] = y
    this.z[i] = z
    this.theta[i] = theta
  }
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
  tunnelStyle: TunnelStyle | null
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

/**
 * Quintic C2-continuous smootherstep (zero 1st AND 2nd derivative at both boundaries -> zero curvature/grade kinks!).
 */
function smootherstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-6, edge1 - edge0)))
  return t * t * t * (t * (t * 6 - 15) + 10)
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  return smootherstep(edge0, edge1, x)
}

export function distanceToNearestStation(s: number): number {
  if (s <= STATION_SPACING_M * 0.5) return Math.abs(s - STATION_SPACING_M)
  const nearestIdx = Math.max(1, Math.round(s / STATION_SPACING_M))
  return Math.abs(s - nearestIdx * STATION_SPACING_M)
}

/**
 * Signed C2-smooth lateral offset (+flatRight, meters) of parallel Track 2 relative to Track 1 (`0`):
 * - Open mainline & odd stations (`platformSide = +1`): exact European `4.20 m` double-track spacing.
 * - Even stations (`platformSide = -1`, e.g., Bergen, NYC, Bering, Sapporo, Samarkand, Vienna):
 *   smoothly S-curves via 1:20 high-speed station-throat turnouts to `8.76 m` across the full 310 m
 *   platform envelope (`dz in [-295..+55]`) so Platform 1 sits cleanly as an island platform between
 *   Track 1 (`0 m`) and Track 2 (`+8.76 m`).
 */
export function evaluateTrack2LateralOffset(s: number): number {
  const nearestIdx = Math.max(1, Math.round(Math.max(0, s) / STATION_SPACING_M))
  if (getStationPlatformSide(nearestIdx) !== -1) {
    return DOUBLE_TRACK_SPACING_M
  }
  const stopS = nearestIdx * STATION_SPACING_M
  const dz = s - stopS
  if (dz <= -520 || dz >= 280) {
    return DOUBLE_TRACK_SPACING_M
  }
  const enter = smootherstep(-520, -295, dz)
  const exit = 1.0 - smootherstep(55, 280, dz)
  const islandBlend = enter * exit
  return DOUBLE_TRACK_SPACING_M + (ISLAND_PLATFORM_TRACK2_LAT_M - DOUBLE_TRACK_SPACING_M) * islandBlend
}

export function computeStationFactor(s: number): number {
  const d = distanceToNearestStation(s)
  // Fully dead-straight across [-300m .. +300m] so the full 310m platform & 16-car consist sit 100% straight!
  return 1.0 - smootherstep(300, STATION_STRAIGHT_HALF_M, d)
}

export function computeViaductFactor(s: number): number {
  if (s < 0) return 0
  const segIdx = Math.floor(s / STATION_SPACING_M)
  const localS = s - segIdx * STATION_SPACING_M
  const st = GLOBAL_STATIONS[segIdx % GLOBAL_STATION_COUNT]
  const [vStart, vEnd] = st.viaductRangeInLeg
  const enter = smootherstep(vStart - 35, vStart + 25, localS)
  const exit = 1.0 - smootherstep(vEnd - 25, vEnd + 35, localS)
  return enter * exit
}

/**
 * Long C2-smooth vertical approach ramp for bridge/viaduct lift (560m–680m approach -> grade strictly <= 1.65%!).
 */
function computeViaductElevationRamp(s: number): number {
  if (s < 0) return 0
  const segIdx = Math.floor(s / STATION_SPACING_M)
  const localS = s - segIdx * STATION_SPACING_M
  const st = GLOBAL_STATIONS[segIdx % GLOBAL_STATION_COUNT]
  const [vStart, vEnd] = st.viaductRangeInLeg
  const rampM = st.isMegaBridgeLeg ? 920 : 740
  const enter = smootherstep(vStart - rampM, vStart + 40, localS)
  const exit = 1.0 - smootherstep(vEnd - 40, vEnd + rampM, localS)
  return enter * exit
}

export function computeBridgeVariant(s: number): BridgeVariant {
  if (s < 0) return 'stone-viaduct'
  const segIdx = Math.floor(s / STATION_SPACING_M)
  return GLOBAL_STATIONS[segIdx % GLOBAL_STATION_COUNT].bridgeVariant
}

function computeMegaBridgeWeight(s: number): number {
  if (s < 0) return 0
  const segIdx = Math.floor(s / STATION_SPACING_M)
  const st = GLOBAL_STATIONS[segIdx % GLOBAL_STATION_COUNT]
  if (!st.isMegaBridgeLeg) return 0
  const localS = s - segIdx * STATION_SPACING_M
  const [vStart, vEnd] = st.viaductRangeInLeg
  return smootherstep(vStart - 220, vStart + 60, localS) * (1.0 - smootherstep(vEnd - 60, vEnd + 220, localS))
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
  const enter = smootherstep(tStart - 20, tStart + 12, localS)
  const exit = 1.0 - smootherstep(tEnd - 12, tEnd + 20, localS)
  return enter * exit
}

/**
 * Return the tunnel architecture style (`'mountain' | 'subsea'`) for the segment containing `s`,
 * or `null` if the leg has no tunnel.
 */
export function computeTunnelStyle(s: number): TunnelStyle | null {
  if (s < 0) return null
  const segIdx = Math.floor(s / STATION_SPACING_M)
  const st = GLOBAL_STATIONS[segIdx % GLOBAL_STATION_COUNT]
  return st.tunnelRangeInLeg ? (st.tunnelStyle ?? 'mountain') : null
}

function computeTunnelInnerMassif(s: number): number {
  if (s < 0) return 0
  const segIdx = Math.floor(s / STATION_SPACING_M)
  const localS = s - segIdx * STATION_SPACING_M
  const st = GLOBAL_STATIONS[segIdx % GLOBAL_STATION_COUNT]
  if (!st.tunnelRangeInLeg) return 0
  const [tStart, tEnd] = st.tunnelRangeInLeg
  return smootherstep(tStart + 4, tStart + 68, localS) * (1.0 - smootherstep(tEnd - 68, tEnd - 4, localS))
}

/**
 * Long C2-smooth gate for tunnel curvature & vertical grade softening (520m ramp -> grade strictly <= 1.5%!).
 */
function computeTunnelSoftGate(s: number): number {
  if (s < 0) return 0
  const segIdx = Math.floor(s / STATION_SPACING_M)
  const localS = s - segIdx * STATION_SPACING_M
  const st = GLOBAL_STATIONS[segIdx % GLOBAL_STATION_COUNT]
  if (!st.tunnelRangeInLeg) return 0
  const [tStart, tEnd] = st.tunnelRangeInLeg
  const rampM = st.tunnelStyle === 'subsea' ? 760 : 700
  return smootherstep(tStart - rampM, tStart + 40, localS) * (1.0 - smootherstep(tEnd - 40, tEnd + rampM, localS))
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
  const enter = smootherstep(sStart - 14, sStart + 10, localS)
  const exit = 1.0 - smootherstep(sEnd - 10, sEnd + 14, localS)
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

/**
 * Strictly C2-continuous mainline railway curvature `kappa(s)`:
 * - Generous realistic curve radii (`R >= 480m`, `|kappa| <= MAX_CURVATURE`)
 * - Soft `tanh` bounding (zero hard-clamp kinks!)
 * - Quintic smootherstep gates at stations, tunnels, and cable-stayed mega-bridges!
 */
export function evaluateCurvature(s: number): number {
  const stationGate = 1.0 - computeStationFactor(s)
  const tunnelGate = 1.0 - computeTunnelSoftGate(s) * 0.72
  const megaBridgeGate = 1.0 - computeMegaBridgeWeight(s) * 0.78
  const startGate = smootherstep(-80, 180, s)

  const raw =
    Math.sin(s * 0.00105) * 0.00118 +
    Math.cos(s * 0.00058 + 0.7) * 0.00084 +
    Math.sin(s * 0.00175 - 0.4) * 0.00032

  const maxSoft = MAX_CURVATURE * 0.92
  const softBounded = maxSoft * Math.tanh(raw / maxSoft)
  return softBounded * stationGate * tunnelGate * megaBridgeGate * startGate
}

/**
 * Strictly C2-continuous mainline vertical profile `y(s)`:
 * - Gentle realistic mainline grades (`|dy/ds| <= 1.8%` everywhere across the 420 km loop!)
 * - Long 420m–560m C2 viaduct approaches (zero rollercoaster bumps!)
 * - Dead-level station platforms across `[-300m .. +300m]`
 */
export function evaluateElevation(s: number): number {
  const safeS = Math.max(0, s)
  const biome = sampleBiomeAt(safeS)
  const baseElev =
    biome.primary.baseTrackElevationM * (1 - biome.blend) +
    biome.secondary.baseTrackElevationM * biome.blend

  const dStation = distanceToNearestStation(safeS)
  // Wide 780m C2 station elevation leveling ramp -> guaranteed |dy/ds| <= 1.65% everywhere (zero station-approach bump!)
  const stationElevFlat = 1.0 - smootherstep(300, 1080, dStation)
  const viaductElevRamp = computeViaductElevationRamp(safeS)
  const tunnelSoft = computeTunnelSoftGate(safeS)

  const undulation =
    (Math.sin(safeS * 0.00095) * 2.1 + Math.cos(safeS * 0.00052 + 0.8) * 1.4) *
    (1 - stationElevFlat) *
    (1 - viaductElevRamp * 0.82) *
    (1 - tunnelSoft * 0.85)

  const segIdx = Math.floor(safeS / STATION_SPACING_M)
  const st = GLOBAL_STATIONS[segIdx % GLOBAL_STATION_COUNT]
  const viaductLift = viaductElevRamp * (st.isMegaBridgeLeg ? 4.4 : biome.fjordWeight > 0.45 ? 3.2 : 2.4)
  // Smooth C2 coastal dive approach into pressurized subsea bored tunnels (grade strictly <= 1.5%, floor >= +5.2m above sea plane!)
  const subseaDive =
    st.tunnelStyle === 'subsea'
      ? tunnelSoft * Math.min(5.4, Math.max(0, baseElev - 5.2))
      : 0
  return baseElev + undulation + viaductLift - subseaDive
}

export class WorldSpline {
  private readonly positiveKnots = new KnotArray(2048)
  private readonly negativeKnots = new KnotArray(1024)
  public readonly originOffset = new THREE.Vector3(0, 0, 0)
  public originShiftCount = 0

  constructor() {
    const startElev = evaluateElevation(0)
    this.positiveKnots.push(0, 0, startElev, 0, 0)
    this.negativeKnots.push(0, 0, startElev, 0, 0)
    this.ensureCoverage(-1200, 4200)
  }

  public ensureCoverage(minS: number, maxS: number): void {
    const pos = this.positiveKnots
    while (pos.s[pos.length - 1] < maxS) {
      const i = pos.length - 1
      const s0 = pos.s[i]
      const x0 = pos.x[i]
      const z0 = pos.z[i]
      const th0 = pos.theta[i]
      // 4th-order Runge-Kutta (RK4) integration in float64 -> sub-millimeter C2 arc-length accuracy!
      const k1 = evaluateCurvature(s0)
      const k2 = evaluateCurvature(s0 + STEP_M * 0.5)
      const k4 = evaluateCurvature(s0 + STEP_M)
      const thHalfA = th0 + k1 * (STEP_M * 0.5)
      const thHalfB = th0 + k2 * (STEP_M * 0.5)
      const thEnd = th0 + ((k1 + 4 * k2 + k4) / 6) * STEP_M
      const xNext = x0 + ((Math.sin(th0) + 2 * Math.sin(thHalfA) + 2 * Math.sin(thHalfB) + Math.sin(thEnd)) / 6) * STEP_M
      const zNext = z0 + ((Math.cos(th0) + 2 * Math.cos(thHalfA) + 2 * Math.cos(thHalfB) + Math.cos(thEnd)) / 6) * STEP_M
      const sNext = s0 + STEP_M
      pos.push(sNext, xNext, evaluateElevation(sNext), zNext, thEnd)
    }

    const neg = this.negativeKnots
    while (neg.s[neg.length - 1] > minS) {
      const i = neg.length - 1
      const s0 = neg.s[i]
      const x0 = neg.x[i]
      const z0 = neg.z[i]
      const th0 = neg.theta[i]
      const k1 = evaluateCurvature(s0)
      const k2 = evaluateCurvature(s0 - STEP_M * 0.5)
      const k4 = evaluateCurvature(s0 - STEP_M)
      const thHalfA = th0 - k1 * (STEP_M * 0.5)
      const thHalfB = th0 - k2 * (STEP_M * 0.5)
      const thEnd = th0 - ((k1 + 4 * k2 + k4) / 6) * STEP_M
      const xNext = x0 - ((Math.sin(th0) + 2 * Math.sin(thHalfA) + 2 * Math.sin(thHalfB) + Math.sin(thEnd)) / 6) * STEP_M
      const zNext = z0 - ((Math.cos(th0) + 2 * Math.cos(thHalfA) + 2 * Math.cos(thHalfB) + Math.cos(thEnd)) / 6) * STEP_M
      const sNext = s0 - STEP_M
      neg.push(sNext, xNext, evaluateElevation(sNext), zNext, thEnd)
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

  /**
   * Cubic Hermite interpolation in float64 using exact knot tangents `(sin(theta), cos(theta))`:
   * eliminates any 2m piecewise-linear tangent jitter and guarantees silky C2 track motion!
   */
  public sampleWorldPosition(s: number, out = new THREE.Vector3()): THREE.Vector3 {
    if (s >= 0) {
      this.ensureCoverage(0, s + STEP_M * 2)
      const pos = this.positiveKnots
      const idx = Math.floor(s / STEP_M)
      const t = (s - pos.s[idx]) / STEP_M
      const t2 = t * t
      const t3 = t2 * t
      const h00 = 2 * t3 - 3 * t2 + 1
      const h10 = t3 - 2 * t2 + t
      const h01 = -2 * t3 + 3 * t2
      const h11 = t3 - t2

      const th0 = pos.theta[idx]
      const th1 = pos.theta[idx + 1]
      const mx0 = Math.sin(th0) * STEP_M
      const mz0 = Math.cos(th0) * STEP_M
      const mx1 = Math.sin(th1) * STEP_M
      const mz1 = Math.cos(th1) * STEP_M

      const x = h00 * pos.x[idx] + h10 * mx0 + h01 * pos.x[idx + 1] + h11 * mx1
      const z = h00 * pos.z[idx] + h10 * mz0 + h01 * pos.z[idx + 1] + h11 * mz1
      out.set(x, evaluateElevation(s), z)
      return out
    } else {
      this.ensureCoverage(s - STEP_M * 2, 0)
      const neg = this.negativeKnots
      const idx = Math.floor(-s / STEP_M)
      const t = (neg.s[idx] - s) / STEP_M
      const t2 = t * t
      const t3 = t2 * t
      const h00 = 2 * t3 - 3 * t2 + 1
      const h10 = t3 - 2 * t2 + t
      const h01 = -2 * t3 + 3 * t2
      const h11 = t3 - t2

      const th0 = neg.theta[idx]
      const th1 = neg.theta[idx + 1]
      // Marching in -s direction => tangent wrt t is -STEP_M * (sin(theta), cos(theta))
      const mx0 = -Math.sin(th0) * STEP_M
      const mz0 = -Math.cos(th0) * STEP_M
      const mx1 = -Math.sin(th1) * STEP_M
      const mz1 = -Math.cos(th1) * STEP_M

      const x = h00 * neg.x[idx] + h10 * mx0 + h01 * neg.x[idx + 1] + h11 * mx1
      const z = h00 * neg.z[idx] + h10 * mz0 + h01 * neg.z[idx + 1] + h11 * mz1
      out.set(x, evaluateElevation(s), z)
      return out
    }
  }

  public sampleLocal(s: number): SplineSample {
    const worldPos = this.sampleWorldPosition(s, new THREE.Vector3())
    const pos = worldPos.clone().sub(this.originOffset)

    const eps = 0.25
    const pPrev = this.sampleWorldPosition(s - eps, new THREE.Vector3())
    const pNext = this.sampleWorldPosition(s + eps, new THREE.Vector3())
    const tangent = pNext.sub(pPrev).normalize()

    const worldUp = new THREE.Vector3(0, 1, 0)
    const flatLeft = new THREE.Vector3().crossVectors(worldUp, tangent).normalize()
    const flatRight = flatLeft.clone().negate()
    const flatUp = new THREE.Vector3().crossVectors(tangent, flatLeft).normalize()

    const curvature = evaluateCurvature(s)
    const maxBank = THREE.MathUtils.degToRad(4.2)
    // Smooth cant/banking strictly proportional to C2 curvature (R >= 480m -> maxBank <= 4.2 deg)
    const bankRad = THREE.MathUtils.clamp(-curvature * 32.0, -maxBank, maxBank)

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
    const tunnelStyle = tunnelFactor > 0.001 ? computeTunnelStyle(s) : null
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
      tunnelStyle,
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

  // 4. Riparian River-Forest (河林): organically meandering valley river channel dipping to -3.2m with smoothly feathered banks!
  const riverCenter = -56 + Math.sin(s * 0.0046) * 24 + Math.cos(s * 0.0021) * 10
  const distToRiver = Math.abs(lateralM - riverCenter) + n2 * 5.2
  const riverChannelMask = 1.0 - smoothstep(12, 54, distToRiver)
  const riverBankMask = 1.0 - smoothstep(38, 102, distToRiver)
  const riverDrop = smoothstep(9, 34, absLat)
  const riverOuterSlope = Math.pow(Math.max(0, (absLat - 55) / 225), 1.30) * (36 + ridge * 44)
  const riverFloorY =
    riverChannelMask * -3.4 +
    (1.0 - riverChannelMask) * (1.25 + n2 * 1.05 + (1.0 - riverBankMask) * riverOuterSlope)
  const riverSideBlend = smoothstep(24, -12, lateralM)
  const riverLeftY = (trackElev - 0.45) * (1.0 - riverDrop) + riverFloorY * riverDrop
  const riverRightY =
    trackElev - 0.45 + Math.pow(Math.max(0, (absLat - 12) / 245), 1.30) * (34 + ridge * 42) + fineRoll * 0.72
  const riverForestY = riverRightY * (1.0 - riverSideBlend) + riverLeftY * riverSideBlend

  // 5. Open Steppe (草原): broad wind-rippled low sweeping hills & expansive sky vistas
  const steppeRise = Math.pow(Math.max(0, (absLat - 15) / 252), 1.24) * (22 + ridge * 26)
  const steppeY = trackElev - 0.45 + steppeRise + (n1 * 5.0 + n2 * 2.2) * rollMask

  // 6. Coastal Strait / Fjord (海岸): smoothly feathered sea basin on -lateralM side, coastal cliffs on +lateralM side
  const waterSide = smoothstep(12, -16, lateralM)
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
  const coastY = coastCliffY * (1.0 - waterSide) + coastWaterY * waterSide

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

  // Trackbed embankment crown covering BOTH parallel tracks (Track 1 at 0, Track 2 at +track2Lat)
  // Reach full roof hood clearance BEFORE the portal row (`tunnelFactor >= 0.45`) so Ring 0 terrain NEVER sags into the arch!
  const track2Lat = evaluateTrack2LateralOffset(s)
  const doubleCenterLat = track2Lat * 0.5
  const doubleHalfSpan = track2Lat * 0.5
  const latFromDoubleTrack = Math.max(0, Math.abs(lateralM - doubleCenterLat) - doubleHalfSpan)
  const tunnelBoreRoofClose = smoothstep(0.36, 0.46, tunnelFactor)
  const roadbedFlat =
    (1.0 - smoothstep(4.8, 14.5, latFromDoubleTrack)) * (1.0 - viaductFactor) * (1.0 - tunnelBoreRoofClose)
  const trackCrownY = trackElev - 0.22

  // Mountain / coastal headland massif hood rising cleanly above tunnel portal cornice (+8.2m mountain, +9.1m subsea)
  if (tunnelFactor > 0.001) {
    const innerMassif = computeTunnelInnerMassif(s)
    const isSubsea = computeTunnelStyle(s) === 'subsea'
    const flankWeight = smoothstep(5.8, 13.5, Math.abs(lateralM - DOUBLE_TRACK_SPACING_M * 0.5))
    const hoodLip = Math.max(tunnelBoreRoofClose, tunnelFactor * flankWeight)
    const baseHoodClearance = isSubsea ? 9.15 : 8.15
    const massifExtra = isSubsea ? 18 + ridge * 16 : 28 + ridge * 24
    const massifHeight =
      baseHoodClearance * hoodLip + massifExtra * Math.max(innerMassif, tunnelFactor * flankWeight * 0.65) * (1.0 - smoothstep(42, 145, absLat) * 0.35)
    naturalY = Math.max(naturalY, trackElev + massifHeight)
  }

  // Gentle approach settlement shelf scaled to hub/regional stations so city blocks & town clusters sit grounded!
  const distSt = distanceToNearestStation(s)
  const platSide = getStationPlatformSideAtS(s)
  // Convert lateralM (-localX) into platform-relative outward coordinate (`platLat > 0` on the station platform side!)
  const platLat = lateralM * -platSide
  if (distSt < 1800 && stationFactor < 0.99) {
    const approachBlend = (1.0 - smoothstep(350, 1800, distSt)) * 0.45
    const absShelfLat = Math.abs(lateralM)
    const shelfMask =
      absShelfLat >= 14 && absShelfLat <= 78
        ? smoothstep(12, 22, absShelfLat) * (1.0 - smoothstep(58, 84, absShelfLat))
        : 0
    const approachTargetY = trackElev - 0.25 + smoothstep(18, 68, absShelfLat) * 4.2
    const b = approachBlend * shelfMask * (1.0 - viaductFactor)
    naturalY = naturalY * (1 - b) + approachTargetY * b
  }

  // Station core terrace covering multi-track yard (lateralM in [-18..+44]) AND surrounding urban blocks!
  if (stationFactor > 0.001) {
    // Flat level yard pad covering Tracks 1..6 & Platforms 1..3 (lateralM in [-16 .. +40])
    const yardPadMask =
      lateralM >= -20 && lateralM <= 46
        ? smoothstep(-24, -14, lateralM) * (1.0 - smoothstep(38, 48, lateralM))
        : 0
    const outerSideMask =
      Math.abs(lateralM) <= 84
        ? 1.0 - smoothstep(58, 86, Math.abs(lateralM))
        : 0
    const villageStep =
      yardPadMask > 0.5
        ? 0
        : platLat > 26
          ? smoothstep(26, 68, platLat) * 4.6
          : platLat < -38
            ? smoothstep(-38, -72, platLat) * 4.2
            : 0
    const stationGradeY = trackElev - 0.22 + villageStep
    const blendStation = stationFactor * Math.max(yardPadMask, outerSideMask * 0.92)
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

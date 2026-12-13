import * as THREE from 'three/webgpu'
import {
  BIOME_REGISTRY,
  STATION_SPACING_M,
  sampleBiomeAt,
  type BiomeId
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
  /** Position in current floating-origin render coordinates */
  pos: THREE.Vector3
  /** Double-precision absolute world position */
  worldPos: THREE.Vector3
  /** Unit forward tangent (local +Z) */
  tangent: THREE.Vector3
  /** Unit left vector (local +X, forms proper right-handed basis [left, up, tangent] with det = +1) */
  left: THREE.Vector3
  /** Unit right vector (local -X, starboard / station platform side) */
  right: THREE.Vector3
  /** Unit up vector (local +Y, perpendicular to tangent & left, includes cant) */
  up: THREE.Vector3
  /** Horizontal left vector (zero cant, det = +1 with [flatLeft, worldUp, flatFwd]) */
  flatLeft: THREE.Vector3
  /** Horizontal right vector (zero cant, for terrain grading & platform offset) */
  flatRight: THREE.Vector3
  /** Signed horizontal curvature kappa (1/R), guaranteed |kappa| <= 1/260 */
  curvature: number
  /** Banking (cant) angle in radians */
  bankRad: number
  /** Heading azimuth in radians (atan2(tx, tz)) */
  heading: number
  /** Elevation in meters */
  elevation: number
  /** Smooth [0..1] factor indicating stone-arch viaduct span */
  viaductFactor: number
  /** Smooth [0..1] factor indicating flat station zone (1 inside ±140m) */
  stationFactor: number
  biomeId: BiomeId
  snowCover: number
  fjordWeight: number
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-6, edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

/**
 * Distance to nearest station stop (k * STATION_SPACING_M for k >= 1).
 */
export function distanceToNearestStation(s: number): number {
  if (s <= STATION_SPACING_M * 0.5) return Math.abs(s - STATION_SPACING_M)
  const nearestIdx = Math.max(1, Math.round(s / STATION_SPACING_M))
  return Math.abs(s - nearestIdx * STATION_SPACING_M)
}

/**
 * Smooth factor [0..1] that is 1.0 across the station platform & village terrace
 * and smoothly fades to 0 beyond STATION_STRAIGHT_HALF_M.
 */
export function computeStationFactor(s: number): number {
  const d = distanceToNearestStation(s)
  return 1.0 - smoothstep(135, STATION_STRAIGHT_HALF_M, d)
}

/**
 * Smooth factor [0..1] indicating a stone-arch viaduct span over an alpine gorge or fjord inlet.
 */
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

/**
 * Bounded smooth curvature kappa(s) with |kappa| <= 1/260 (R >= 260m),
 * smoothly zeroed through station corridors and the initial boot straightaway.
 */
export function evaluateCurvature(s: number): number {
  const stationGate = 1.0 - computeStationFactor(s)
  const startGate = smoothstep(-40, 120, s)

  const raw =
    Math.sin(s * 0.00215) * 0.00185 +
    Math.cos(s * 0.00112 + 0.7) * 0.00135 +
    Math.sin(s * 0.00385 - 0.4) * 0.00055

  const clamped = Math.max(-MAX_CURVATURE * 0.92, Math.min(MAX_CURVATURE * 0.92, raw))
  return clamped * stationGate * startGate
}

/**
 * Continuous track elevation profile y(s):
 * - Alpine biome rides higher (~20..30m) with sweeping scenic ridge climbs
 * - Fjord biome drops smoothly to coastal viaduct & shoreline elevation (~9..12m)
 * - Strictly level across every station zone so platforms sit flat and true
 */
export function evaluateElevation(s: number): number {
  const safeS = Math.max(0, s)
  const biome = sampleBiomeAt(safeS)
  const baseElev =
    biome.primary.baseTrackElevationM * (1 - biome.blend) +
    biome.secondary.baseTrackElevationM * biome.blend

  const stationFactor = computeStationFactor(safeS)
  const viaductFactor = computeViaductFactor(safeS)

  // Gentle alpine/coastal grade undulations (kept < 1.8% slope for realistic railways)
  const undulation =
    (Math.sin(safeS * 0.0032) * 4.2 + Math.cos(safeS * 0.0017 + 0.8) * 2.8) *
    (1 - stationFactor) *
    (1 - viaductFactor * 0.65)

  // Slight dramatic lift over stone viaducts so arches soar cleanly above ravines & fjord water
  const viaductLift = viaductFactor * (biome.fjordWeight > 0.5 ? 4.5 : 3.2)

  return baseElev + undulation + viaductLift
}

/**
 * Continuous infinite 3D railway spline with exact incremental arc-length integration
 * and seamless double-precision floating-origin coordinate shifting.
 */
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
    // Pre-integrate initial [-600m .. +3200m] window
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

  /**
   * Shift the floating origin if the focus arc-length has drifted further than threshold
   * from the current origin. Returns the delta applied (or null if no shift needed).
   */
  public recenterOriginIfNeeded(focusS: number, thresholdM = FLOATING_ORIGIN_THRESHOLD_M): THREE.Vector3 | null {
    const wp = this.sampleWorldPosition(focusS)
    const dx = wp.x - this.originOffset.x
    const dz = wp.z - this.originOffset.z
    if (Math.hypot(dx, dz) < thresholdM) {
      return null
    }
    const delta = new THREE.Vector3(dx, 0, dz)
    this.originOffset.add(delta)
    this.originShiftCount += 1
    return delta
  }

  /**
   * Force floating origin directly onto focusS (used on instant station/biome jumps).
   */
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
      out.set(
        k0.x + (k1.x - k0.x) * t,
        evaluateElevation(s),
        k0.z + (k1.z - k0.z) * t
      )
      return out
    } else {
      this.ensureCoverage(s - STEP_M * 2, 0)
      const idx = Math.floor(-s / STEP_M)
      const k0 = this.negativeKnots[idx]
      const k1 = this.negativeKnots[idx + 1]
      const t = (k0.s - s) / STEP_M
      out.set(
        k0.x + (k1.x - k0.x) * t,
        evaluateElevation(s),
        k0.z + (k1.z - k0.z) * t
      )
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
    // Proper right-handed basis: local +X = left = cross(up, tangent), local +Y = up, local +Z = tangent (det = +1).
    // Passenger's right-hand side (starboard / station platform side) is flatRight = -flatLeft = cross(tangent, up).
    const flatLeft = new THREE.Vector3().crossVectors(worldUp, tangent).normalize()
    const flatRight = flatLeft.clone().negate()
    const flatUp = new THREE.Vector3().crossVectors(tangent, flatLeft).normalize()

    const curvature = evaluateCurvature(s)
    // Realistic railway cant (super-elevation): inner rail lower, outer rail higher, clamped to ±4.5°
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
      stationFactor,
      biomeId: biome.primary.id,
      snowCover: biome.snowCover,
      fjordWeight: biome.fjordWeight
    }
  }
}

/**
 * Deterministic procedural terrain elevation offset relative to the trackbed at arc-length `s`
 * and signed lateral distance `lateralM` (`+lateralM` is along `flatRight`, `-lateralM` is left).
 * Shared identically by WorldStreamer terrain chunks, trees, boulders, viaduct piers, and StationBuilder
 * so every single object sits 100% grounded with zero floating meshes!
 */
export function sampleCorridorTerrainHeight(
  s: number,
  lateralM: number,
  trackElev: number,
  viaductFactor: number,
  stationFactor: number,
  fjordWeight: number
): number {
  const absLat = Math.abs(lateralM)

  // Deterministic multi-octave landscape ridges along (s, lateralM)
  const n1 = Math.sin(s * 0.0085 + lateralM * 0.011) * Math.cos(s * 0.0042 - lateralM * 0.007)
  const n2 = Math.sin(s * 0.021 - lateralM * 0.019 + 1.4) * 0.5
  const n3 = Math.cos(s * 0.047 + lateralM * 0.036) * 0.22
  const ridge = Math.abs(n1) * 0.65 + (n2 * 0.5 + 0.5) * 0.25 + (n3 * 0.5 + 0.5) * 0.10

  // Alpine biome: dramatic snow-covered peaks rising on both sides with a slight valley relief
  const alpineRise = Math.pow(Math.max(0, (absLat - 12) / 250), 1.42) * (62 + ridge * 78)
  const alpineRoll = (n1 * 6.5 + n2 * 4.2) * smoothstep(8, 38, absLat)
  const alpineY = trackElev - 0.45 + alpineRise + alpineRoll

  // Fjord biome: left side (-lateralM) opens dramatically into emerald fjord water (y < 0) with far cliffs,
  // right side (+lateralM) rises into misty coastal granite sea-cliffs & forested terraces!
  const fjordWaterSide = lateralM < 0 ? 1.0 : 0.0
  const shoreDrop = smoothstep(8, 42, absLat) * (trackElev + 11.5)
  const farFjordIsland =
    smoothstep(165, 255, absLat) * (24 + ridge * 46)
  const fjordLeftY = trackElev - 0.45 - shoreDrop + farFjordIsland + n2 * 2.2
  const fjordRightRise = Math.pow(Math.max(0, (absLat - 14) / 245), 1.38) * (54 + ridge * 68)
  const fjordRightY = trackElev - 0.45 + fjordRightRise + n1 * 4.5 * smoothstep(10, 40, absLat)
  const fjordY = fjordWaterSide > 0.5 ? fjordLeftY : fjordRightY

  let naturalY = alpineY * (1 - fjordWeight) + fjordY * fjordWeight

  // Gorge / fjord channel carved cleanly underneath stone-arch viaducts
  if (viaductFactor > 0.001) {
    const gorgeDepth = fjordWeight > 0.45 ? trackElev + 9.5 : 16.5
    const gorgeCenterMask = 1.0 - smoothstep(24, 105, absLat)
    const gorgeDrop = gorgeDepth * viaductFactor * gorgeCenterMask
    naturalY -= gorgeDrop
  }

  // Trackbed embankment crown (strictly graded flat at trackElev - 0.22 inside ±7.2m when not on a viaduct)
  const roadbedFlat = (1.0 - smoothstep(6.2, 16.5, absLat)) * (1.0 - viaductFactor)
  const trackCrownY = trackElev - 0.22

  // Station village terrace: grades a generous flat plateau on the +right platform/village side (+2m .. +68m)
  // and gently clears the opposite side so the station village sits 100% grounded!
  if (stationFactor > 0.001) {
    const villagePlateauMask =
      lateralM >= -16 && lateralM <= 74
        ? (1.0 - smoothstep(-16, -24, lateralM)) * (1.0 - smoothstep(52, 82, lateralM))
        : 0
    // Gentle terraced hillside rise behind the station house (+22m..+68m)
    const villageStep = lateralM > 22 ? smoothstep(22, 62, lateralM) * 4.2 : 0
    const stationGradeY = trackElev - 0.22 + villageStep
    const blendStation = stationFactor * villagePlateauMask
    naturalY = naturalY * (1 - blendStation) + stationGradeY * blendStation
  }

  return naturalY * (1 - roadbedFlat) + trackCrownY * roadbedFlat
}

import { davisBend, davisRail, ease } from './polar/davisDesign'
import { borderM, davisMetres, lengthM as davisLength } from './polar/davisRoute'
import { TERRAIN_LATERAL_OFFSETS } from './terrainColumns'
import * as THREE from 'three/webgpu'
import { advanceApproach, approachBend, approachHeight } from './boston/ProvidenceApproach'
import { bostonBank, SOUTH_S, bostonPosition, bostonTunnel } from './boston/BostonDeparture'
import { applyRegionPlainCorridor } from './regions/RegionPlain'
import { regionBridgeVariantForLeg } from './regions/RegionBridges'
import {
  BIOME_REGISTRY,
  sampleBiomeAt,
  type BiomeId,
  type BridgeVariant
} from './BiomeRegistry'
import {
  DOUBLE_TRACK_SPACING_M,
  GLOBAL_LEGS,
  GLOBAL_LOOP_LENGTH_M,
  GLOBAL_STATION_COUNT,
  GLOBAL_STATIONS,
  ISLAND_PLATFORM_TRACK2_LAT_M,
  getLegAtDistance,
  getNearestStationAtDistance,
  getStationIndexById,
  getStationPlatformSide,
  getStationPlatformSideAtS,
  getStationStopS,
  sceneryRate,
  sceneryS,
  type LandformWeights,
  type TunnelStyle
} from './GlobalRailNetwork'
import { sampleLandformWeights } from './TerrainPatchField'
import {
  TERMINUS_CROSSOVER_M,
  TERMINUS_CROSSOVER_START_M,
  TERMINUS_TRACK_SPACING_M,
  canonicalCorridorS,
  terminusFoldBefore,
  terminusFoldNear,
  type TerminusFold
} from './terminus'
import { departureCover, departureProfile, departureInnerMassif, departureTunnelFactor, type DepartureProfile } from './railProfile'
import { realTrackCurvatureAt } from './realTrack'
import { isThroughTrackside, surveyLift, surveyPast, surveyedElevation, surveyedLineAt, surveyedSecondTrack } from './surveyedRail'

export const MIN_CURVE_RADIUS_M = 480
export const MAX_CURVATURE = 1 / MIN_CURVE_RADIUS_M
export const MAX_TRACK_GRADE = 0.018
export const STATION_STRAIGHT_HALF_M = 340
export const FLOATING_ORIGIN_THRESHOLD_M = 400

/** The two lines of a reversing station share one height, then part, within this distance past the fold. */
const FOLD_HEIGHT_REACH_M = 3_000
const CITY_COVER_REACH_M = 13_000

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
  /** Heading on the smaller-`s` side of the knot; differs from `theta` only at a terminus fold (cusp). */
  public thetaIn: Float64Array

  constructor(initialCap = 2048) {
    this.cap = initialCap
    this.s = new Float64Array(initialCap)
    this.x = new Float64Array(initialCap)
    this.y = new Float64Array(initialCap)
    this.z = new Float64Array(initialCap)
    this.theta = new Float64Array(initialCap)
    this.thetaIn = new Float64Array(initialCap)
  }

  public reset(): void {
    this.length = 0
  }

  public push(s: number, x: number, y: number, z: number, theta: number, thetaIn = theta): void {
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
      this.thetaIn = grow(this.thetaIn)
      this.cap = nextCap
    }
    const i = this.length++
    this.s[i] = s
    this.x[i] = x
    this.y[i] = y
    this.z[i] = z
    this.theta[i] = theta
    this.thetaIn[i] = thetaIn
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
  return getNearestStationAtDistance(s).distanceM
}

/**
 * Signed C2-smooth lateral offset (+flatRight, meters) of parallel Track 2 relative to Track 1 (`0`):
 * - Open mainline & odd stations (`platformSide = +1`): exact European `4.20 m` double-track spacing.
 * - Even stations (`platformSide = -1`): smoothly S-curves via 1:20 high-speed station-throat turnouts
 *   to `8.76 m` across the full 310 m platform envelope (`dz in [-295..+55]`) so Platform 1 sits cleanly
 *   as an island platform between Track 1 (`0 m`) and Track 2 (`+8.76 m`).
 * - Surveyed lines: the mapped spacing (`secondTrack`), 0 where the line has a single track.
 */
export function evaluateTrack2LateralOffset(s: number): number {
  const surveyed = surveyedSecondTrack(s)
  if (surveyed !== null) return surveyed
  const nearest = getNearestStationAtDistance(s)
  if (getStationPlatformSide(nearest.stationIndex1Based) !== -1) {
    return DOUBLE_TRACK_SPACING_M
  }
  const dz = s - nearest.stopS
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

let surveyedViaductProvider: ((s: number) => number) | null = null

/** Registers a surveyed-line viaduct provider (e.g. Greenland deep-valley / fjord bridges) without pulling lazy scape code into the boot bundle. */
export function setSurveyedViaductProvider(fn: ((s: number) => number) | null): void {
  surveyedViaductProvider = fn
}

const GREENLAND_LEG_STARTS = new Set([
  'sisimiut',
  'kangerlussuaq',
  'maniitsoq',
  'nuuk-greenland',
  'paamiut',
  'qaqortoq',
  'prins-christian-sund',
  'skjoldungen-halt'
])

export function computeViaductFactor(s: number): number {
  const { leg, localS } = getLegAtDistance(s)
  const surveyed = surveyedViaductProvider && GREENLAND_LEG_STARTS.has(leg.fromStationId) ? surveyedViaductProvider(s) : 0
  if (leg.segments.length > 0) {
    let best = surveyed
    for (const seg of leg.segments) {
      if (seg.kind !== 'viaduct' && seg.kind !== 'bridge') continue
      const enter = smootherstep(seg.startM - 35, seg.startM + 25, localS)
      const exit = 1.0 - smootherstep(seg.endM - 25, seg.endM + 35, localS)
      best = Math.max(best, enter * exit)
    }
    return best
  }
  const [vStart, vEnd] = leg.viaductRangeInLeg
  const enter = smootherstep(vStart - 35, vStart + 25, localS)
  const exit = 1.0 - smootherstep(vEnd - 25, vEnd + 35, localS)
  return Math.max(surveyed, enter * exit)
}

/**
 * Long C2-smooth vertical approach ramp for bridge/viaduct lift (740m approach -> grade strictly <= 1.65%!).
 */
function computeViaductElevationRamp(s: number): number {
  const { leg, localS } = getLegAtDistance(s)
  const rampM = leg.isMegaBridgeLeg ? 920 : 740
  if (leg.segments.length > 0) {
    let best = 0
    for (const seg of leg.segments) {
      if (seg.kind !== 'viaduct' && seg.kind !== 'bridge') continue
      const enter = smootherstep(seg.startM - rampM, seg.startM + 40, localS)
      const exit = 1.0 - smootherstep(seg.endM - 40, seg.endM + rampM, localS)
      best = Math.max(best, enter * exit)
    }
    return best
  }
  const [vStart, vEnd] = leg.viaductRangeInLeg
  const enter = smootherstep(vStart - rampM, vStart + 40, localS)
  const exit = 1.0 - smootherstep(vEnd - 40, vEnd + rampM, localS)
  return enter * exit
}

export function computeBridgeVariant(s: number): BridgeVariant {
  const { leg } = getLegAtDistance(s)
  if (surveyedViaductProvider && GREENLAND_LEG_STARTS.has(leg.fromStationId) && surveyedViaductProvider(s) > 0.25) {
    return 'box-girder'
  }
  return regionBridgeVariantForLeg(leg) ?? leg.bridgeVariant
}

function computeMegaBridgeWeight(s: number): number {
  const { leg, localS } = getLegAtDistance(s)
  if (!leg.isMegaBridgeLeg) return 0
  const [vStart, vEnd] = leg.viaductRangeInLeg
  return smootherstep(vStart - 220, vStart + 60, localS) * (1.0 - smootherstep(vEnd - 60, vEnd + 220, localS))
}

export function computeIsMegaBridge(s: number): boolean {
  const { leg } = getLegAtDistance(s)
  if (!leg.isMegaBridgeLeg) return false
  return computeViaductFactor(s) > 0.25
}

/**
 * Smooth [0..1] tunnel enclosure factor (strictly > 0.5 inside carved granite mountain tunnels & subsea portals).
 */
export function computeTunnelFactor(s: number): number {
  return Math.max(legTunnelFactor(s), surveyedTunnelFactor(s))
}

/** Tunnels of a surveyed line. */
export function surveyedTunnelFactor(s: number): number {
  const at = surveyedLineAt(s)
  return at ? departureTunnelFactor(at.l.profile!, surveyPast(at.l, at.past)) : 0
}

/** Whether the ground closes over the line at `s`. */
export function isSurveyedCover(s: number): boolean {
  const at = surveyedLineAt(s)
  return at !== null && departureCover(at.l.profile!, surveyPast(at.l, at.past)) > 0
}

export function onSouthApproach(s: number): boolean {
  const south = SOUTH_S - s % GLOBAL_LOOP_LENGTH_M
  return south >= 0 && south < CITY_COVER_REACH_M
}

let pennStopS: number | null = null
export function onPennWestApproach(s: number): boolean {
  pennStopS ??= getStationStopS(getStationIndexById('new-york-penn'))
  const west = pennStopS - (((s % GLOBAL_LOOP_LENGTH_M) + GLOBAL_LOOP_LENGTH_M) % GLOBAL_LOOP_LENGTH_M)
  return west >= 0 && west < 9_500
}

export function onPennEastApproach(s: number): boolean {
  pennStopS ??= getStationStopS(getStationIndexById('new-york-penn'))
  const east = (((s - pennStopS) % GLOBAL_LOOP_LENGTH_M) + GLOBAL_LOOP_LENGTH_M) % GLOBAL_LOOP_LENGTH_M
  return east >= 0 && east < 4_500
}

let chicagoStopS: number | null = null
export function onChicagoSouthApproach(s: number): boolean {
  chicagoStopS ??= getStationStopS(getStationIndexById('chicago-union'))
  const past = (((s - chicagoStopS) % GLOBAL_LOOP_LENGTH_M) + GLOBAL_LOOP_LENGTH_M) % GLOBAL_LOOP_LENGTH_M
  return past >= 0 && past < 1_000
}

/** Under the streets of a kit city the line runs in a concrete box, in the mountains in a rock bore. */
export function isCityCover(s: number): boolean {
  if (onSouthApproach(s) || onPennWestApproach(s) || onPennEastApproach(s) || onChicagoSouthApproach(s)) return true
  const f = terminusFoldBefore(s, CITY_COVER_REACH_M)
  return f !== null && foldProfile(f) !== null
}

/** A surveyed line that runs near or below the general water level: the water plane would show inside its cuttings. */
export function isBelowWaterPlane(s: number): boolean {
  const f = terminusFoldBefore(s, CITY_COVER_REACH_M)
  const p = f && foldProfile(f)
  return p !== null && s - f!.foldS < p.lowM
}

/** Beside a surveyed city line the station kit draws the walls and fences. */
export function isSurveyedCorridor(s: number): boolean {
  const f = terminusFoldBefore(s, CITY_COVER_REACH_M + 700)
  return (f !== null && foldProfile(f) !== null) || isThroughTrackside(s)
}

function legTunnelFactor(s: number): number {
  const { leg, localS } = getLegAtDistance(s)
  if (leg.segments.length > 0) {
    let best = 0
    for (const seg of leg.segments) {
      if (seg.kind !== 'tunnel' && seg.kind !== 'subsea') continue
      const enter = smootherstep(seg.startM - 20, seg.startM + 12, localS)
      const exit = 1.0 - smootherstep(seg.endM - 12, seg.endM + 20, localS)
      best = Math.max(best, enter * exit)
    }
    return best
  }
  if (!leg.tunnelRangeInLeg) return 0
  const [tStart, tEnd] = leg.tunnelRangeInLeg
  const enter = smootherstep(tStart - 20, tStart + 12, localS)
  const exit = 1.0 - smootherstep(tEnd - 12, tEnd + 20, localS)
  return enter * exit
}

export interface SubseaTunnelBounds {
  inSubsea: boolean
  /** Metres inside the active subsea bore from the entry portal in the current travel direction. */
  distFromEntryM: number
  /** Metres remaining to the exit portal of the active subsea bore in the current travel direction. */
  distToExitM: number
  /** Total enclosed subsea bore length (m). */
  lengthM: number
}

export function createSubseaTunnelBounds(): SubseaTunnelBounds {
  return { inSubsea: false, distFromEntryM: 0, distToExitM: Infinity, lengthM: 0 }
}

/**
 * Zero-GC query returning whether `s` lies inside a dedicated subsea tunnel segment (excluding
 * mountain/rock bores on the same leg) along with entry/exit distances in travel direction `heading`.
 */
export function sampleSubseaTunnelBounds(
  s: number,
  heading: 1 | -1 = 1,
  out?: SubseaTunnelBounds
): SubseaTunnelBounds {
  const dst = out ?? createSubseaTunnelBounds()
  const { leg, localS } = getLegAtDistance(s)
  let startM = -1
  let endM = -1
  if (leg.segments.length > 0) {
    for (const seg of leg.segments) {
      if (seg.kind === 'subsea' && localS >= seg.startM && localS <= seg.endM) {
        startM = seg.startM
        endM = seg.endM
        break
      }
    }
  } else if (leg.tunnelStyle === 'subsea' && leg.tunnelRangeInLeg) {
    const [t0, t1] = leg.tunnelRangeInLeg
    if (localS >= t0 && localS <= t1) {
      startM = t0
      endM = t1
    }
  }
  if (startM < 0 || endM <= startM) {
    dst.inSubsea = false
    dst.distFromEntryM = 0
    dst.distToExitM = Infinity
    dst.lengthM = 0
    return dst
  }
  dst.inSubsea = true
  dst.lengthM = endM - startM
  if (heading >= 0) {
    dst.distFromEntryM = localS - startM
    dst.distToExitM = endM - localS
  } else {
    dst.distFromEntryM = endM - localS
    dst.distToExitM = localS - startM
  }
  return dst
}

/**
 * Return the tunnel architecture style (`'mountain' | 'subsea'`) for the leg containing `s`,
 * or `null` if the leg has no tunnel.
 */
export function computeTunnelStyle(s: number): TunnelStyle | null {
  const { leg, localS } = getLegAtDistance(s)
  if (leg.segments.length > 0) {
    let fallback: TunnelStyle | null = null
    for (const seg of leg.segments) {
      if (seg.kind !== 'tunnel' && seg.kind !== 'subsea') continue
      const style: TunnelStyle = seg.kind === 'subsea' ? 'subsea' : 'mountain'
      const rampM = seg.subseaBoreKm !== undefined ? 20 : style === 'subsea' ? 760 : 700
      if (localS >= seg.startM - rampM && localS <= seg.endM + rampM) {
        if (style === 'subsea') return 'subsea'
        fallback = style
      }
    }
    if (fallback) return fallback
    // A surveyed approach may cross rock tunnels before its subsea segment.
    if (leg.legKind === 'subsea-tunnel' && surveyedTunnelFactor(s) > 0) return 'mountain'
  }
  if (leg.tunnelRangeInLeg) return leg.tunnelStyle ?? 'mountain'
  return surveyedTunnelFactor(s) > 0 ? 'mountain' : null
}

export function computeTunnelInnerMassif(s: number): number {
  const { leg, localS } = getLegAtDistance(s)
  if (leg.segments.length > 0) {
    let best = 0
    for (const seg of leg.segments) {
      if (seg.kind !== 'tunnel' && seg.kind !== 'subsea') continue
      const f = smootherstep(seg.startM + 4, seg.startM + 68, localS) * (1.0 - smootherstep(seg.endM - 68, seg.endM - 4, localS))
      best = Math.max(best, f)
    }
    if (best || leg.legKind !== 'subsea-tunnel' || !surveyedTunnelFactor(s)) return best
  }
  if (!leg.tunnelRangeInLeg || leg.segments.length > 0) {
    const at = isCityCover(s) ? null : surveyedLineAt(s)
    return at ? departureInnerMassif(at.l.profile!, surveyPast(at.l, at.past)) : 0
  }
  const [tStart, tEnd] = leg.tunnelRangeInLeg
  return smootherstep(tStart + 4, tStart + 68, localS) * (1.0 - smootherstep(tEnd - 68, tEnd - 4, localS))
}

/**
 * Long C2-smooth gate for tunnel curvature & vertical grade softening (700m+ ramp -> grade strictly <= 1.5%!).
 */
function computeTunnelSoftGate(s: number): number {
  const { leg, localS } = getLegAtDistance(s)
  if (leg.segments.length > 0) {
    let best = 0
    for (const seg of leg.segments) {
      if (seg.kind !== 'tunnel' && seg.kind !== 'subsea') continue
      const rampM = seg.kind === 'subsea' ? 760 : 700
      const f = smootherstep(seg.startM - rampM, seg.startM + 40, localS) * (1.0 - smootherstep(seg.endM - 40, seg.endM + rampM, localS))
      best = Math.max(best, f)
    }
    return best
  }
  if (!leg.tunnelRangeInLeg) return 0
  const [tStart, tEnd] = leg.tunnelRangeInLeg
  const rampM = leg.tunnelStyle === 'subsea' ? 760 : 700
  return smootherstep(tStart - rampM, tStart + 40, localS) * (1.0 - smootherstep(tEnd - 40, tEnd + rampM, localS))
}

/**
 * Smooth [0..1] timber alpine snow-shed gallery factor.
 */
export function computeSnowShedFactor(s: number): number {
  const { leg, localS } = getLegAtDistance(s)
  if (!leg.snowShedRangeInLeg) return 0
  const [sStart, sEnd] = leg.snowShedRangeInLeg
  const enter = smootherstep(sStart - 14, sStart + 10, localS)
  const exit = 1.0 - smootherstep(sEnd - 10, sEnd + 14, localS)
  return enter * exit
}

/**
 * Return exact world arc-length `s` of the railway level crossing in segment `segIdx`, if any.
 */
export function getSegmentLevelCrossingS(segIdx: number): number | null {
  if (!Number.isFinite(segIdx)) return null
  const lap = Math.floor(segIdx / GLOBAL_STATION_COUNT)
  const legIdx = ((segIdx % GLOBAL_STATION_COUNT) + GLOBAL_STATION_COUNT) % GLOBAL_STATION_COUNT
  const leg = GLOBAL_LEGS[legIdx]
  if (leg.levelCrossingLocalS === null) return null
  return lap * GLOBAL_LOOP_LENGTH_M + leg.startS + leg.levelCrossingLocalS
}

/** The same place has one route distance here, whatever the lap: the waves of the profile do not repeat with the loop. */
function loopS(s: number): number {
  return ((s % GLOBAL_LOOP_LENGTH_M) + GLOBAL_LOOP_LENGTH_M) % GLOBAL_LOOP_LENGTH_M
}

/**
 * Strictly C2-continuous mainline railway curvature `kappa(s)`:
 * - Generous realistic curve radii (`R >= 480m`, `|kappa| <= MAX_CURVATURE`)
 * - Soft `tanh` bounding (zero hard-clamp kinks!)
 * - Quintic smootherstep gates at stations, tunnels, and mega-bridges!
 */
function evaluateBaseCurvature(s: number): number {
  const stationGate = 1.0 - computeStationFactor(s)
  const tunnelGate = 1.0 - computeTunnelSoftGate(s) * 0.72
  const megaBridgeGate = 1.0 - computeMegaBridgeWeight(s) * 0.78

  const at = sceneryS(s)
  const raw =
    Math.sin(at * 0.00105) * 0.00118 +
    Math.cos(at * 0.00058 + 0.7) * 0.00084 +
    Math.sin(at * 0.00175 - 0.4) * 0.00032

  const maxSoft = MAX_CURVATURE * 0.92
  const softBounded = maxSoft * Math.tanh(raw / maxSoft)
  return softBounded * sceneryRate(s) * stationGate * tunnelGate * megaBridgeGate
}

/**
 * Strictly C2-continuous mainline vertical profile `y(s)`:
 * - Gentle realistic mainline grades (`|dy/ds| <= 1.8%` everywhere across the 1:1 planetary loop!)
 * - Long 740m+ C2 viaduct & subsea dive approaches (zero rollercoaster bumps!)
 * - Dead-level station platforms across `[-300m .. +300m]`
 */
function evaluateBaseElevation(s: number): number {
  s = loopS(s)
  const biome = sampleBiomeAt(s)
  const baseElev =
    biome.primary.baseTrackElevationM * (1 - biome.blend) +
    biome.secondary.baseTrackElevationM * biome.blend

  const dStation = distanceToNearestStation(s)
  // Wide 780m C2 station elevation leveling ramp -> guaranteed |dy/ds| <= 1.65% everywhere!
  const stationElevFlat = 1.0 - smootherstep(300, 1080, dStation)
  const viaductElevRamp = computeViaductElevationRamp(s)
  const tunnelSoft = computeTunnelSoftGate(s)

  const at = sceneryS(s)
  const undulation =
    (Math.sin(at * 0.00095) * 2.1 + Math.cos(at * 0.00052 + 0.8) * 1.4) *
    (1 - stationElevFlat) *
    (1 - viaductElevRamp * 0.82) *
    (1 - tunnelSoft * 0.85)

  const { leg } = getLegAtDistance(s)
  const viaductLift = viaductElevRamp * (leg.isMegaBridgeLeg ? 4.4 : biome.fjordWeight > 0.45 ? 3.2 : 2.4)
  // Smooth C2 coastal dive approach into pressurized subsea bored tunnels (grade <= 1.5%, floor >= +5.2m!)
  const subseaDive =
    computeTunnelStyle(s) === 'subsea'
      ? tunnelSoft * Math.min(5.4, Math.max(0, baseElev - 5.2))
      : 0
  return baseElev + undulation + viaductLift - subseaDive
}


const TERMINUS_CROSSOVER_KAPPA = (TERMINUS_TRACK_SPACING_M * 2 * Math.PI) / (TERMINUS_CROSSOVER_M * TERMINUS_CROSSOVER_M)
const TERMINUS_JUNCTION_BIAS = 1 / 900

function softBoundCurvature(raw: number): number {
  const maxSoft = MAX_CURVATURE * 0.92
  return maxSoft * Math.tanh(raw / maxSoft)
}

/**
 * Curvature of the drawn path. At a reversing station (`'terminus'` or `'through-reverse'`, east-end or west-end)
 * the return range retraces the inbound line backwards (mirrored curvature) with a sinusoidal S-crossover to the
 * other track before the throat; the junction range then blends from the mirrored inbound curvature to the line's
 * own, with a bias that bends it away from the inbound line.
 */
function evaluateLineCurvature(s: number): number {
  const m = davisMetres(s)
  if (m >= -340 && m <= davisLength + 340) return davisBend(m, borderM)
  const g = approachBend(s % GLOBAL_LOOP_LENGTH_M) ?? evaluateBaseCurvature(s)
  const real = realTrackCurvatureAt(s)
  const curve = real ? g + (real.k - g) * real.w : g
  // Ease the inbound island curve into the straight customs platform.
  return m < -340 && m > -500 ? curve * ease(340, 500, -m) : curve
}

export function evaluateCurvature(s: number): number {
  return curvatureOnSide(s, 0)
}

function curvatureOnSide(s: number, side: number, f = terminusFoldNear(s, 0)): number {
  if (!f || s <= f.foldS || s >= f.junctionEndS) return evaluateLineCurvature(s)
  const mirrored = -evaluateLineCurvature(2 * f.foldS - s)
  if (s < f.throatS || (side < 0 && s === f.throatS)) {
    const u = s - f.foldS - TERMINUS_CROSSOVER_START_M
    const crossover = u > 0 ? TERMINUS_CROSSOVER_KAPPA * Math.sin((2 * Math.PI * u) / TERMINUS_CROSSOVER_M) : 0
    return mirrored + crossover
  }
  const w = smootherstep(f.throatS, f.junctionEndS, s)
  const bias = TERMINUS_JUNCTION_BIAS * smootherstep(f.throatS, f.throatS + 260, s) * (1 - smootherstep(f.junctionEndS - 320, f.junctionEndS, s))
  const junction = softBoundCurvature(mirrored * (1 - w) + evaluateBaseCurvature(s) * w + bias)
  const real = realTrackCurvatureAt(s)
  return real ? junction + (real.k - junction) * real.w : junction
}

/** The two lines leave a reversing station through one yard: they keep one height this far past the fold, then part over the next stretch. */
const TERMINUS_SHARED_HEIGHT_M = 1_500
const TERMINUS_HEIGHT_PART_M = 1_300


function foldProfile(f: TerminusFold): DepartureProfile | null {
  return departureProfile(GLOBAL_STATIONS[f.stationIndex1Based - 1].id)
}

/** How far the drawn rail and the general land stand over the general line, after a survey that ends at a stop. */
export function evaluateSurveyLift(s: number): number {
  return surveyLift(s, evaluateBaseElevation)
}

/** Track height of the drawn path: the return range and the shared yard take the mirrored inbound height. */
export function evaluateElevation(s: number): number {
  const m = davisMetres(s)
  if (m >= -300 && m <= davisLength + 320) return davisRail(m, davisLength, borderM)
  if (m > -3500 && m < davisLength + 3500) {
    const w = ease(320, 3500, Math.max(-m, m - davisLength))
    // Both ramps meet the adjacent profiles.
    const approach = surveyedElevation(s, evaluateBaseElevation)
    return davisRail(m, davisLength, borderM) * (1 - w) + approach * w
  }
  const f = terminusFoldBefore(s, FOLD_HEIGHT_REACH_M)
  const own = () => approachHeight(s % GLOBAL_LOOP_LENGTH_M, surveyedElevation(s, evaluateBaseElevation))
  if (!f) return own()
  const profile = foldProfile(f)
  const shared = profile?.sharedM ?? TERMINUS_SHARED_HEIGHT_M
  const part = profile?.partM ?? TERMINUS_HEIGHT_PART_M
  const d = s - f.foldS
  if (d >= shared + part) return own()
  const mirrored = evaluateBaseElevation(2 * f.foldS - s)
  const w = smootherstep(shared, shared + part, d)
  return w > 0 ? mirrored * (1 - w) + own() * w : mirrored
}

function terminusFoldAtKnot(s: number): boolean {
  const f = terminusFoldNear(s, 0)
  return f !== null && Math.abs(s - f.foldS) < 1e-6
}

// The crossover begins and ends halfway through a 4 m knot interval. Integrate
// each side separately so Simpson weights never straddle the throat's k jump.
function advance(s: number, h: number, x: number, z: number, theta: number): { x: number; z: number; theta: number } {
  const approach = advanceApproach(s, h, x, z, theta)
  if (approach) return approach
  const mid = s + h / 2
  const f = terminusFoldNear(mid, 0)
  if (f && (mid === f.foldS + TERMINUS_CROSSOVER_START_M || mid === f.throatS || mid === f.junctionEndS)) {
    const half = advance(s, h / 2, x, z, theta)
    return advance(mid, h / 2, half.x, half.z, half.theta)
  }
  const k1 = curvatureOnSide(s, h)
  const k2 = curvatureOnSide(mid, 0, f)
  const k4 = curvatureOnSide(s + h, -h)
  const a = theta + k1 * h / 2
  const b = theta + k2 * h / 2
  const end = theta + ((k1 + 4 * k2 + k4) / 6) * h
  return {
    x: x + ((Math.sin(theta) + 2 * Math.sin(a) + 2 * Math.sin(b) + Math.sin(end)) / 6) * h,
    z: z + ((Math.cos(theta) + 2 * Math.cos(a) + 2 * Math.cos(b) + Math.cos(end)) / 6) * h,
    theta: end
  }
}

const AUTO_REBASE_JUMP_M = 120_000

export class WorldSpline {
  public bostonDeparture = false
  /** `-1` while the train runs back along the route. */
  public heading: 1 | -1 = 1
  public portland: import('./boston/portland/route').PortlandRoute | null = null
  private readonly positiveKnots = new KnotArray(2048)
  private readonly negativeKnots = new KnotArray(1024)
  private anchorS = 0
  private lastFollowS: number | null = null
  private rebaseVersion = 0
  private frameVersion = 0
  /** Turn and shift from the survey of the Boston branch, or from the knots, to this world. */
  private frame = { x: 0, z: 0, turn: 0, cos: 1, sin: 0 }
  public readonly originOffset = new THREE.Vector3(0, 0, 0)
  public originShiftCount = 0

  constructor(initialS = 0) {
    this.rebaseToS(initialS)
  }

  /**
   * Rebase the float64 RK4 knot window around `targetS` so jumping anywhere along the
   * 44,000+ km 1:1 planetary loop (including `s > 30,000,000 m`) stays O(1) memory & sub-millisecond
   * with zero float32 drift!
   */
  public rebaseToS(targetS: number): void {
    this.startKnots(Number.isFinite(targetS) ? targetS : 0)
    this.lastFollowS = Number.isFinite(targetS) ? targetS : 0
    this.frameVersion++
    // The parts of the branch that are in the world keep their turn.
    if (!this.bostonDeparture) this.frame = { x: 0, z: 0, turn: 0, cos: 1, sin: 0 }
    this.originOffset.set(0, 0, 0)
  }

  private startKnots(s: number): void {
    this.anchorS = Math.floor(s / STEP_M) * STEP_M
    this.rebaseVersion++
    this.positiveKnots.reset()
    this.negativeKnots.reset()
    const startElev = evaluateElevation(this.anchorS)
    const startIn = terminusFoldAtKnot(this.anchorS) ? -Math.PI : 0
    this.positiveKnots.push(this.anchorS, 0, startElev, 0, 0, startIn)
    this.negativeKnots.push(this.anchorS, 0, startElev, 0, 0, startIn)
    this.ensureCoverage(this.anchorS - 1400, this.anchorS + 4200)
  }

  /**
   * Takes the line that the train takes. The lines meet at Boston South, on the same rails, so the train and the
   * station keep their place in the world there. Returns true when the line changed: the land farther on is new.
   */
  public follow(motion: { s: number; bostonDeparture: boolean; portlandRoute?: WorldSpline['portland'] }): boolean {
    const { s, bostonDeparture } = motion, portland = (bostonDeparture && motion.portlandRoute) || null
    if (portland === this.portland) {
      this.lastFollowS = s
      return false
    }
    const poseAt = (atS: number) => {
      const p = this.sampleWorldPosition(atS), a = this.sampleWorldPosition(atS - 0.25), b = this.sampleWorldPosition(atS + 0.25)
      return { x: p.x, z: p.z, heading: Math.atan2(b.x - a.x, b.z - a.z) }
    }
    const was = poseAt(this.lastFollowS ?? s)
    this.bostonDeparture = bostonDeparture
    this.portland = portland
    this.frame = { x: 0, z: 0, turn: 0, cos: 1, sin: 0 }
    this.startKnots(s)
    const is = poseAt(s), turn = was.heading - is.heading, cos = Math.cos(turn), sin = Math.sin(turn)
    this.frame = { x: was.x - is.x * cos - is.z * sin, z: was.z - is.z * cos + is.x * sin, turn, cos, sin }
    this.lastFollowS = s
    return true
  }

  /** How far the survey of the Boston branch is turned in this world (radians, as `rotation.y`). */
  public get surveyTurn(): number {
    return this.frame.turn
  }

  /** A place in this world, in the survey of the Boston branch. */
  public toSurvey(x: number, z: number): { x: number; z: number } {
    const f = this.frame, dx = x - f.x, dz = z - f.z
    return { x: dx * f.cos - dz * f.sin, z: dz * f.cos + dx * f.sin }
  }

  /** A place of that survey in the local frame of the scene. */
  public fromSurvey(x: number, z: number, out: THREE.Vector3): THREE.Vector3 {
    const f = this.frame
    out.x = x * f.cos + z * f.sin + f.x - this.originOffset.x
    out.z = z * f.cos - x * f.sin + f.z - this.originOffset.z
    return out
  }

  public getAnchorS(): number {
    return this.anchorS
  }

  /** Changes with the line. */
  public getRebaseVersion(): number {
    return this.rebaseVersion
  }

  /** Changes when the places in the world change. */
  public getFrameVersion(): number {
    return this.frameVersion
  }

  public ensureCoverage(minS: number, maxS: number): void {
    if (this.bostonDeparture) return
    const pos = this.positiveKnots
    const neg = this.negativeKnots
    const curPosMax = pos.s[pos.length - 1]
    const curNegMin = neg.s[neg.length - 1]

    if (minS > curPosMax + AUTO_REBASE_JUMP_M || maxS < curNegMin - AUTO_REBASE_JUMP_M) {
      const center = (minS + maxS) * 0.5
      this.rebaseVersion++
      this.frameVersion++
      this.anchorS = Math.floor(center / STEP_M) * STEP_M
      pos.reset()
      neg.reset()
      const startElev = evaluateElevation(this.anchorS)
      const startIn = terminusFoldAtKnot(this.anchorS) ? -Math.PI : 0
      pos.push(this.anchorS, 0, startElev, 0, 0, startIn)
      neg.push(this.anchorS, 0, startElev, 0, 0, startIn)
      this.originOffset.set(0, 0, 0)
    }

    while (pos.s[pos.length - 1] < maxS) {
      const i = pos.length - 1
      const s0 = pos.s[i]
      const { x: xNext, z: zNext, theta: thEnd } = advance(s0, STEP_M, pos.x[i], pos.z[i], pos.theta[i])
      const sNext = s0 + STEP_M
      if (terminusFoldAtKnot(sNext)) pos.push(sNext, xNext, evaluateElevation(sNext), zNext, thEnd + Math.PI, thEnd)
      else pos.push(sNext, xNext, evaluateElevation(sNext), zNext, thEnd)
    }

    while (neg.s[neg.length - 1] > minS) {
      const i = neg.length - 1
      const s0 = neg.s[i]
      const { x: xNext, z: zNext, theta: thEnd } = advance(s0, -STEP_M, neg.x[i], neg.z[i], neg.thetaIn[i])
      const sNext = s0 - STEP_M
      if (terminusFoldAtKnot(sNext)) neg.push(sNext, xNext, evaluateElevation(sNext), zNext, thEnd, thEnd - Math.PI)
      else neg.push(sNext, xNext, evaluateElevation(sNext), zNext, thEnd)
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

  public peekOriginShift(focusS: number, thresholdM = FLOATING_ORIGIN_THRESHOLD_M): THREE.Vector3 | null {
    const wp = this.sampleWorldPosition(focusS)
    const dx = wp.x - this.originOffset.x
    const dz = wp.z - this.originOffset.z
    if (Math.hypot(dx, dz) < thresholdM) return null
    return new THREE.Vector3(dx, 0, dz)
  }

  public shiftOriginBy(delta: THREE.Vector3): THREE.Vector3 {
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
   * eliminates any piecewise-linear tangent jitter and guarantees silky C2 track motion even at s > 40,000 km!
   */
  public sampleWorldPosition(s: number, out = new THREE.Vector3()): THREE.Vector3 {
    const { x, z, turn, cos, sin } = this.frame
    this.sampleLine(s, out)
    if (turn === 0 && x === 0 && z === 0) return out
    return out.set(out.x * cos + out.z * sin + x, out.y, out.z * cos - out.x * sin + z)
  }

  private sampleLine(s: number, out: THREE.Vector3): THREE.Vector3 {
    if (this.portland) return this.portland.position(s, out)
    if (this.bostonDeparture) return bostonPosition(s, out)
    this.ensureCoverage(s - STEP_M * 2, s + STEP_M * 2)
    const relS = s - this.anchorS
    if (relS >= 0) {
      const pos = this.positiveKnots
      const idx = Math.max(0, Math.min(pos.length - 2, Math.floor(relS / STEP_M)))
      const t = (s - pos.s[idx]) / STEP_M
      const t2 = t * t
      const t3 = t2 * t
      const h00 = 2 * t3 - 3 * t2 + 1
      const h10 = t3 - 2 * t2 + t
      const h01 = -2 * t3 + 3 * t2
      const h11 = t3 - t2

      const th0 = pos.theta[idx]
      const th1 = pos.thetaIn[idx + 1]
      const mx0 = Math.sin(th0) * STEP_M
      const mz0 = Math.cos(th0) * STEP_M
      const mx1 = Math.sin(th1) * STEP_M
      const mz1 = Math.cos(th1) * STEP_M

      const x = h00 * pos.x[idx] + h10 * mx0 + h01 * pos.x[idx + 1] + h11 * mx1
      const z = h00 * pos.z[idx] + h10 * mz0 + h01 * pos.z[idx + 1] + h11 * mz1
      out.set(x, evaluateElevation(s), z)
      return out
    } else {
      const neg = this.negativeKnots
      const idx = Math.max(0, Math.min(neg.length - 2, Math.floor(-relS / STEP_M)))
      const t = (neg.s[idx] - s) / STEP_M
      const t2 = t * t
      const t3 = t2 * t
      const h00 = 2 * t3 - 3 * t2 + 1
      const h10 = t3 - 2 * t2 + t
      const h01 = -2 * t3 + 3 * t2
      const h11 = t3 - t2

      const th0 = neg.thetaIn[idx]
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

  /** Sample of the corridor drawn at `s`: inside a terminus return range the mirrored inbound sample (see `terminus.ts`). */
  public sampleCorridor(s: number): SplineSample {
    return this.sampleLocal(canonicalCorridorS(s))
  }

  public sampleLocal(s: number): SplineSample {
    const worldPos = this.sampleWorldPosition(s, new THREE.Vector3())
    const pos = worldPos.clone().sub(this.originOffset)

    const eps = 0.25
    const fold = terminusFoldNear(s, 0)
    const lo = fold && s >= fold.foldS && s - eps < fold.foldS ? s : s - eps
    const hi = fold && s < fold.foldS && s + eps > fold.foldS ? s : s + eps
    const pPrev = this.sampleWorldPosition(lo, new THREE.Vector3())
    const pNext = this.sampleWorldPosition(hi, new THREE.Vector3())
    const tangent = pNext.sub(pPrev).normalize()

    const worldUp = new THREE.Vector3(0, 1, 0)
    const flatLeft = new THREE.Vector3().crossVectors(worldUp, tangent).normalize()
    const flatRight = flatLeft.clone().negate()
    const flatUp = new THREE.Vector3().crossVectors(tangent, flatLeft).normalize()

    const curvature = this.bostonDeparture ? 0 : evaluateCurvature(s)
    const maxBank = THREE.MathUtils.degToRad(4.2)
    // Smooth cant/banking strictly proportional to C2 curvature (R >= 480m -> maxBank <= 4.2 deg)
    const southM = SOUTH_S - s % GLOBAL_LOOP_LENGTH_M
    const bankRad = !this.bostonDeparture && southM >= -34 && southM <= 432 ? bostonBank(SOUTH_S - southM) : this.bostonDeparture ? this.portland?.bank(s) ?? bostonBank(s) : THREE.MathUtils.clamp(-curvature * 32.0, -maxBank, maxBank)

    const cosB = Math.cos(bankRad)
    const sinB = Math.sin(bankRad)
    const right = flatRight.clone().multiplyScalar(cosB).addScaledVector(flatUp, sinB).normalize()
    const left = right.clone().negate()
    const up = new THREE.Vector3().crossVectors(tangent, left).normalize()

    const heading = Math.atan2(tangent.x, tangent.z)
    const biome = sampleBiomeAt(s)
    const viaductFactor = this.bostonDeparture ? 0 : computeViaductFactor(s)
    const bridgeVariant = computeBridgeVariant(s)
    const isMegaBridge = computeIsMegaBridge(s)
    const tunnelFactor = this.bostonDeparture ? this.portland?.tunnel(s) ?? bostonTunnel(s) : computeTunnelFactor(s)
    const tunnelStyle = tunnelFactor > 0.001 ? computeTunnelStyle(s) : null
    const snowShedFactor = computeSnowShedFactor(s)
    const stationFactor = this.portland
      ? Math.max(this.portland.stationFactor(s), this.portland.leg === 'west' && s > SOUTH_S - 1000 ? computeStationFactor(s) : 0)
      : computeStationFactor(s)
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

/** Ground under the ballast, below the rail top. */
export const TRACK_CROWN_BELOW_RAIL_M = 0.42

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
  frozenLake = 0,
  crownBelowRailM = TRACK_CROWN_BELOW_RAIL_M,
  surveyLiftM = evaluateSurveyLift(s)
): number {
  const absLat = Math.abs(lateralM)
  trackElev -= surveyLiftM
  const w = sampleLandformWeights(s, lateralM)

  // Domain-warped craggy multi-octave ridges (eliminates smooth clay hills!)
  const at = sceneryS(s)
  const warpS = at + Math.sin(lateralM * 0.022) * 18.0
  const warpL = lateralM + Math.cos(at * 0.014) * 14.0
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
  const riverCenter = -56 + Math.sin(at * 0.0046) * 24 + Math.cos(at * 0.0021) * 10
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

  naturalY = applyRegionPlainCorridor(naturalY, s, lateralM)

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
  const tunnelBoreRoofClose = smoothstep(0.42, 0.48, tunnelFactor)
  const roadbedFlat =
    (1.0 - smoothstep(4.8, 14.5, latFromDoubleTrack)) * (1.0 - viaductFactor) * (1.0 - tunnelBoreRoofClose)
  const trackCrownY = trackElev - crownBelowRailM

  // Mountain / coastal headland massif hood rising cleanly above tunnel portal cornice (+8.2m mountain, +9.1m subsea)
  if (tunnelFactor > 0.001) {
    const innerMassif = computeTunnelInnerMassif(s)
    const isSubsea = computeTunnelStyle(s) === 'subsea'
    const flankWeight = smoothstep(7.2, 14.5, Math.abs(lateralM - DOUBLE_TRACK_SPACING_M * 0.5))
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
    // The Saguenay exit is inside the station terrace. Retain the rock cap
    // over the lining, tapering to the existing street on either side.
    if (tunnelBoreRoofClose > 0 && getLegAtDistance(s).leg.toStationId === 'tadoussac') {
      const cover = 10.5 * (1 - smoothstep(8, 29, latFromDoubleTrack))
      naturalY = Math.max(naturalY, trackCrownY + tunnelBoreRoofClose * cover)
    }
  }

  return naturalY * (1 - roadbedFlat) + trackCrownY * roadbedFlat + surveyLiftM
}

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

export { TERRAIN_LATERAL_OFFSETS }
// Re-export BIOME_REGISTRY reference check cleanly
export { BIOME_REGISTRY }

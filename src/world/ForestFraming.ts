import { isInsideBorderSlash } from './borderCrossing'
import type { TreeSpeciesId } from './FoliageLibrary'
import { getNearestStationAtDistance, sceneryMarks, sceneryS, type LandformWeights } from './GlobalRailNetwork'
import type { RegionId } from './regions/RegionSpec'
import type { RegionWeights } from './regions/RegionSampler'
import type { SettlementZone } from './TerrainPatchField'

/**
 * Lateral & longitudinal trackside clearance envelopes (metres).
 * Track 1 sits at lateral = 0 (left signal mast at -3.1 m, catenary mast at -2.85 m).
 * Track 2 sits at lateral = +4.2 m (right signal mast at +7.3 m, catenary mast at +7.05 m).
 */
export const TRACK_CLEAR_M = {
  /** Minimum lateral trunk clearance on Track 1 (-lateral) side for standard trees. */
  leftMinM: 12.5,
  /** Minimum lateral trunk clearance on Track 2 (+lateral) side for standard trees. */
  rightMinM: 16.0,
  /** Kinematic branch-tip clearance edge from Track 1 centre on left (-lateral) side (3.1 m signal + 2.4 m buffer). */
  leftEnvelopeM: 5.5,
  /** Kinematic branch-tip clearance edge from Track 1 centre on right (+lateral) side (7.3 m Track 2 signal + 2.2 m buffer). */
  rightEnvelopeM: 9.5,
  /** Extra branch-tip sightline clearance margin within `signalAlongClearM` of any trackside signal. */
  signalEnvelopeExtraM: 2.0,
  /** Minimum lateral trunk distance for tall (18–22 m) foreground framing conifers. */
  tallLeftMinM: 16.5,
  tallRightMinM: 20.5,
  /** Lateral trunk distance where full 22–28 m giant crowns begin behind the edge rank. */
  giantLeftMinM: 20.0,
  giantRightMinM: 24.0,
  /** Longitudinal & lateral sightline clearance envelope around trackside signals. */
  signalAlongClearM: 26.0,
  signalLeftClearM: 15.5,
  signalRightClearM: 19.0,
  /** Bridge/viaduct/tunnel/snow-shed/station/level-crossing lateral clear zones. */
  viaductClearM: 42.0,
  tunnelClearM: 26.0,
  snowShedClearM: 22.0,
  stationClearM: 48.0,
  levelCrossingClearM: 46.0
} as const

/**
 * Measured unit-scale (`scale = 1.0`) geometry dimensions for rendered trees (matching `@casmo/tree.js`
 * spruce/pine/birch/maple meshes and fallback pools) so kinematic clearance never lets branches clip tracks.
 */
export const SPECIES_DIMENSIONS_M: Readonly<Record<TreeSpeciesId, { heightM: number; crownRadiusM: number }>> = {
  'nordic-spruce': { heightM: 14.95, crownRadiusM: 7.72 },
  'scots-pine': { heightM: 14.24, crownRadiusM: 6.2 },
  'tundra-pine': { heightM: 11.05, crownRadiusM: 5.7 },
  'silver-birch': { heightM: 12.27, crownRadiusM: 6.04 },
  'autumn-maple': { heightM: 12.76, crownRadiusM: 6.69 },
  'riparian-willow': { heightM: 11.2, crownRadiusM: 4.15 },
  'street-linden': { heightM: 11.5, crownRadiusM: 5.6 },
  'weeping-willow': { heightM: 9.4, crownRadiusM: 4.4 }
}

/** Lightweight signal mast site matching `TracksideSignals.ts` spacing (zero Three.js/style chunk imports). */
export interface SignalClearanceSite {
  s: number
  track: 1 | 2
}

const SIGNAL_BLOCK_SPACING_M = 1500
const SIGNAL_PHASE_M = 30
const SIGNAL_SNAP_M = 60
const SIGNAL_DISTANT_BEFORE_HOME_M = 1200
const SIGNAL_HOME_BEFORE_STOP_M = 630
const SIGNAL_STARTER_AFTER_STOP_M = 330
const SIGNAL_STATION_BLOCK_CLEAR_M = 2400

function snapSignalS(s: number): number {
  return Math.round((s - SIGNAL_PHASE_M) / SIGNAL_SNAP_M) * SIGNAL_SNAP_M + SIGNAL_PHASE_M
}

/**
 * Superset of all trackside signal positions in `[minS, maxS]` (home, starter, distant, and automatic block
 * signals for Track 1 and Track 2). Kept pure so `ForestLodSystem` stays free of lazy `trackside` mesh chunks.
 */
export function signalClearanceSitesInRange(minS: number, maxS: number): SignalClearanceSite[] {
  const sites: SignalClearanceSite[] = []
  const reach = SIGNAL_DISTANT_BEFORE_HOME_M + SIGNAL_HOME_BEFORE_STOP_M + SIGNAL_SNAP_M
  const seenStops = new Set<number>()
  for (let probe = minS - reach; probe <= maxS + reach; probe += 1000) {
    const near = getNearestStationAtDistance(probe)
    if (seenStops.has(near.stopS)) continue
    seenStops.add(near.stopS)
    const stop = near.stopS
    const add = (s: number, track: 1 | 2) => {
      const ss = snapSignalS(s)
      if (ss >= minS && ss <= maxS) sites.push({ s: ss, track })
    }
    add(stop - SIGNAL_HOME_BEFORE_STOP_M, 1)
    add(stop + SIGNAL_STARTER_AFTER_STOP_M, 1)
    add(stop - SIGNAL_HOME_BEFORE_STOP_M - SIGNAL_DISTANT_BEFORE_HOME_M, 1)
    add(stop + SIGNAL_HOME_BEFORE_STOP_M, 2)
    add(stop - SIGNAL_STARTER_AFTER_STOP_M, 2)
    add(stop + SIGNAL_HOME_BEFORE_STOP_M + SIGNAL_DISTANT_BEFORE_HOME_M, 2)
  }
  for (const { s } of sceneryMarks(minS, maxS, SIGNAL_BLOCK_SPACING_M, SIGNAL_PHASE_M)) {
    if (getNearestStationAtDistance(s).distanceM < SIGNAL_STATION_BLOCK_CLEAR_M) continue
    sites.push({ s, track: 1 })
    sites.push({ s: s + SIGNAL_SNAP_M * 2, track: 2 })
  }
  return sites
}

export interface RegionFramingProfile {
  /** 0 = open plain/steppe/water-town (no tall corridor veil); 1 = full mountain conifer framing. */
  framingStrength: number
  /** Share of foreground framing candidates biased toward native conifers (spruce/pine already in biome). */
  coniferBias: number
  /** Target foreground tall conifer height range in metres. */
  tallHeightMinM: number
  tallHeightMaxM: number
  /** Additional foreground corridor candidate ratio relative to base slice candidates. */
  foregroundDensityBoost: number
  /** Far shadow-free impostor fill ratio (relative to base slice candidates, strictly outside far min lateral). */
  farCanopyRatio: number
  /** Baseline scenic clearing offset (higher = wider river/valley openings). */
  clearingBias: number
}

const OPEN_PLAIN_PROFILE: RegionFramingProfile = {
  framingStrength: 0,
  coniferBias: 0,
  tallHeightMinM: 13.5,
  tallHeightMaxM: 18.0,
  foregroundDensityBoost: 0,
  farCanopyRatio: 0.55,
  clearingBias: 0.25
}

const ALPINE_CONIFER_PROFILE: RegionFramingProfile = {
  framingStrength: 1.0,
  coniferBias: 0.85,
  tallHeightMinM: 18.0,
  tallHeightMaxM: 28.0,
  foregroundDensityBoost: 0.14,
  farCanopyRatio: 0.72,
  clearingBias: 0.0
}

export const REGION_FOREST_FRAMING: Readonly<Record<RegionId, RegionFramingProfile>> = {
  alps: ALPINE_CONIFER_PROFILE,
  'canadian-rockies': ALPINE_CONIFER_PROFILE,
  'pacific-northwest': {
    framingStrength: 1.0,
    coniferBias: 0.84,
    tallHeightMinM: 19.0,
    tallHeightMaxM: 28.0,
    foregroundDensityBoost: 0.16,
    farCanopyRatio: 0.74,
    clearingBias: 0.0
  },
  hokkaido: {
    framingStrength: 0.92,
    coniferBias: 0.72,
    tallHeightMinM: 18.0,
    tallHeightMaxM: 26.5,
    foregroundDensityBoost: 0.13,
    farCanopyRatio: 0.7,
    clearingBias: 0.04
  },
  'subarctic-wild': {
    framingStrength: 0.86,
    coniferBias: 0.85,
    tallHeightMinM: 17.5,
    tallHeightMaxM: 25.5,
    foregroundDensityBoost: 0.11,
    farCanopyRatio: 0.66,
    clearingBias: 0.08
  },
  'california-sierra': {
    framingStrength: 0.86,
    coniferBias: 0.8,
    tallHeightMinM: 18.0,
    tallHeightMaxM: 27.0,
    foregroundDensityBoost: 0.12,
    farCanopyRatio: 0.68,
    clearingBias: 0.08
  },
  'great-basin-rockies': {
    framingStrength: 0.84,
    coniferBias: 0.78,
    tallHeightMinM: 18.0,
    tallHeightMaxM: 26.5,
    foregroundDensityBoost: 0.11,
    farCanopyRatio: 0.66,
    clearingBias: 0.1
  },
  caucasus: {
    framingStrength: 0.86,
    coniferBias: 0.7,
    tallHeightMinM: 18.0,
    tallHeightMaxM: 26.0,
    foregroundDensityBoost: 0.12,
    farCanopyRatio: 0.68,
    clearingBias: 0.06
  },
  'russian-far-east': {
    framingStrength: 0.88,
    coniferBias: 0.78,
    tallHeightMinM: 18.0,
    tallHeightMaxM: 26.0,
    foregroundDensityBoost: 0.12,
    farCanopyRatio: 0.7,
    clearingBias: 0.05
  },
  danube: {
    framingStrength: 0.78,
    coniferBias: 0.52,
    tallHeightMinM: 17.0,
    tallHeightMaxM: 24.5,
    foregroundDensityBoost: 0.1,
    farCanopyRatio: 0.68,
    clearingBias: 0.06
  },
  balkans: {
    framingStrength: 0.72,
    coniferBias: 0.48,
    tallHeightMinM: 17.0,
    tallHeightMaxM: 24.0,
    foregroundDensityBoost: 0.09,
    farCanopyRatio: 0.66,
    clearingBias: 0.08
  },
  manchuria: {
    framingStrength: 0.75,
    coniferBias: 0.56,
    tallHeightMinM: 17.0,
    tallHeightMaxM: 24.5,
    foregroundDensityBoost: 0.09,
    farCanopyRatio: 0.66,
    clearingBias: 0.08
  },
  'us-northeast': {
    framingStrength: 0.76,
    coniferBias: 0.55,
    tallHeightMinM: 17.5,
    tallHeightMaxM: 25.0,
    foregroundDensityBoost: 0.1,
    farCanopyRatio: 0.68,
    clearingBias: 0.06
  },
  maritimes: {
    framingStrength: 0.78,
    coniferBias: 0.62,
    tallHeightMinM: 17.5,
    tallHeightMaxM: 25.0,
    foregroundDensityBoost: 0.1,
    farCanopyRatio: 0.68,
    clearingBias: 0.06
  },
  'great-lakes': {
    framingStrength: 0.64,
    coniferBias: 0.42,
    tallHeightMinM: 16.5,
    tallHeightMaxM: 23.0,
    foregroundDensityBoost: 0.08,
    farCanopyRatio: 0.64,
    clearingBias: 0.12
  },
  britain: {
    framingStrength: 0.54,
    coniferBias: 0.36,
    tallHeightMinM: 16.0,
    tallHeightMaxM: 22.0,
    foregroundDensityBoost: 0.06,
    farCanopyRatio: 0.62,
    clearingBias: 0.14
  },
  france: {
    framingStrength: 0.54,
    coniferBias: 0.36,
    tallHeightMinM: 16.0,
    tallHeightMaxM: 22.0,
    foregroundDensityBoost: 0.06,
    farCanopyRatio: 0.62,
    clearingBias: 0.14
  },
  'central-china': {
    framingStrength: 0.5,
    coniferBias: 0.35,
    tallHeightMinM: 16.0,
    tallHeightMaxM: 22.0,
    foregroundDensityBoost: 0.06,
    farCanopyRatio: 0.6,
    clearingBias: 0.14
  },
  anatolia: {
    framingStrength: 0.24,
    coniferBias: 0.55,
    tallHeightMinM: 15.0,
    tallHeightMaxM: 21.0,
    foregroundDensityBoost: 0.03,
    farCanopyRatio: 0.58,
    clearingBias: 0.2
  },
  jiangnan: OPEN_PLAIN_PROFILE,
  'kazakh-steppe': OPEN_PLAIN_PROFILE,
  'hexi-desert': OPEN_PLAIN_PROFILE,
  'north-china-plain': OPEN_PLAIN_PROFILE,
  'great-plains': OPEN_PLAIN_PROFILE,
  'north-atlantic': OPEN_PLAIN_PROFILE
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(1e-6, edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

/** Smoothly blends forest framing parameters across region borders. */
export function sampleRegionFraming(weights: RegionWeights): RegionFramingProfile {
  const a = REGION_FOREST_FRAMING[weights.a]
  if (weights.a === weights.b || weights.weightB <= 0) return a
  if (weights.weightB >= 1) return REGION_FOREST_FRAMING[weights.b]
  const b = REGION_FOREST_FRAMING[weights.b]
  const t = weights.weightB
  return {
    framingStrength: lerp(a.framingStrength, b.framingStrength, t),
    coniferBias: lerp(a.coniferBias, b.coniferBias, t),
    tallHeightMinM: lerp(a.tallHeightMinM, b.tallHeightMinM, t),
    tallHeightMaxM: lerp(a.tallHeightMaxM, b.tallHeightMaxM, t),
    foregroundDensityBoost: lerp(a.foregroundDensityBoost, b.foregroundDensityBoost, t),
    farCanopyRatio: lerp(a.farCanopyRatio, b.farCanopyRatio, t),
    clearingBias: lerp(a.clearingBias, b.clearingBias, t)
  }
}

/**
 * Deterministic multi-harmonic along-track scenic clearing wave in [0, 1].
 * Produces a natural Glacier Express / Bernina Express "semi-veiled, semi-open" rhythm:
 * ~65% tall staggered foreground framing alternating with ~35% open meadow/vista clearings.
 * Pure function of the scenery distance at `s` and track side (`-1` left, `+1` right), completely
 * invariant under floating-origin shifts and session streaming.
 */
export function alongTrackClearingWave(s: number, side: -1 | 1, clearingBias = 0): number {
  const at = sceneryS(s)
  const sidePhase = side < 0 ? 4.0 : 1.7
  const macro = 0.5 + 0.5 * Math.sin(at * 0.0076 + sidePhase + 0.42 * Math.sin(at * 0.0027))
  const meso = 0.5 + 0.5 * Math.cos(at * 0.0185 - sidePhase * 0.72)
  const raw = macro * 0.72 + meso * 0.28 + clearingBias
  return smoothstep(0.57, 0.79, raw)
}

/** Smoothly opens the corridor 130 m before and after every viaduct / river crossing. */
export function computeBridgeApproachFactor(localS: number, viaductRange: readonly [number, number]): number {
  const [vStart, vEnd] = viaductRange
  const enter = smoothstep(vStart - 130, vStart - 20, localS)
  const exit = 1 - smoothstep(vEnd + 20, vEnd + 130, localS)
  return enter * exit
}

export type ClearingReason =
  | 'none'
  | 'bridge'
  | 'station'
  | 'waterfront'
  | 'curve-overlook'
  | 'valley-overlook'
  | 'rhythm'

export interface ScenicClearingContext {
  s: number
  lateralM: number
  curvature: number
  viaductFactor: number
  bridgeApproachFactor: number
  stationFactor: number
  settlementZone: SettlementZone
  landform: LandformWeights
  /** Ground elevation minus track elevation (`anchorY - trackElev`), or null before surface evaluation. */
  relElevM: number | null
  /** Ground elevation minus water level (`anchorY - WATER_LEVEL_Y`), or null before surface evaluation. */
  aboveWaterM: number | null
  clearingBias: number
}

export interface ScenicClearingResult {
  /** Foreground clearing openness in [0, 1] (0 = full tall framing veil, 1 = completely open vista). */
  openness: number
  /** Dominant reason for the clearing when openness > 0.35. */
  reason: ClearingReason
}

/**
 * Evaluates deterministic scenic view clearings (呼吸口) for a corridor candidate.
 * Clearings apply inside the foreground/mid corridor (`|lat| <= 75 m`, tapering to 0 by 135 m)
 * so distant hillside impostor forests stay lush and cohesive across the open window!
 */
export function evaluateScenicClearing(ctx: ScenicClearingContext): ScenicClearingResult {
  const absLat = Math.abs(ctx.lateralM)
  const lateralMask = 1 - smoothstep(75, 135, absLat)
  if (lateralMask <= 0.001) return { openness: 0, reason: 'none' }

  const side: -1 | 1 = ctx.lateralM < 0 ? -1 : 1
  let best = 0
  let reason: ClearingReason = 'none'

  const consider = (v: number, r: ClearingReason) => {
    if (v > best) {
      best = v
      reason = r
    }
  }

  // 1. Bridges / viaducts / river crossings
  const bridgeOpen = Math.max(smoothstep(0.05, 0.22, ctx.viaductFactor), ctx.bridgeApproachFactor * 0.94)
  consider(bridgeOpen, 'bridge')

  // 2. Station approaches & towns
  const settleOpen =
    ctx.settlementZone === 'station-core' || ctx.settlementZone === 'approach'
      ? 0.92
      : ctx.settlementZone === 'outskirts'
        ? 0.45
        : 0
  const stationOpen = Math.max(smoothstep(0.05, 0.2, ctx.stationFactor), settleOpen)
  consider(stationOpen, 'station')

  // 3. Lakefronts / coasts / riverbanks / open marshes
  const coastOpen =
    ctx.lateralM < 0
      ? smoothstep(0.14, 0.34, ctx.landform.coast)
      : smoothstep(0.28, 0.48, ctx.landform.coast) * 0.85
  const waterEdgeOpen =
    ctx.aboveWaterM !== null && ctx.landform.coast + ctx.landform.riverForest + ctx.landform.marsh > 0.14
      ? (1 - smoothstep(1.5, 5.8, ctx.aboveWaterM)) * 0.92
      : 0
  const marshOpen = smoothstep(0.3, 0.52, ctx.landform.marsh) * 0.82
  consider(Math.max(coastOpen, waterEdgeOpen, marshOpen), 'waterfront')

  // 4. Tight curves (panoramic outer flank, plus tight inner bends)
  const absCurv = Math.abs(ctx.curvature)
  const isOuterFlank = ctx.curvature * ctx.lateralM > 0
  const curveOpen = isOuterFlank
    ? smoothstep(0.00068, 0.00145, absCurv) * 0.88
    : smoothstep(0.00118, 0.00188, absCurv) * 0.65
  consider(curveOpen, 'curve-overlook')

  // 5. Mountain pass / valley drop-off overlook (downhill shelf opens panoramic view while uphill wall keeps tall pines)
  if (ctx.relElevM !== null && ctx.landform.mountain > 0.16 && ctx.relElevM < -3.2) {
    const dropOpen = smoothstep(3.2, 10.5, -ctx.relElevM) * smoothstep(0.16, 0.34, ctx.landform.mountain) * 0.84
    consider(dropOpen, 'valley-overlook')
  }

  // 6. Deterministic along-track "semi-veiled, semi-open" breathing rhythm
  const waveOpen = alongTrackClearingWave(ctx.s, side, ctx.clearingBias)
  consider(waveOpen, 'rhythm')

  const openness = clamp(best * lateralMask, 0, 1)
  return { openness, reason: openness > 0.35 ? reason : 'none' }
}

export interface CorridorClearanceCheck {
  s: number
  lateralM: number
  platLatM: number
  isTallFraming: boolean
  isFarFill: boolean
  viaductFactor: number
  tunnelFactor: number
  snowShedFactor: number
  stationFactor: number
  levelCrossingS: number | null
  signalSites: readonly SignalClearanceSite[]
}

/**
 * Verifies a candidate tree obeys all track, Track 2, catenary, signal sightline, bridge,
 * tunnel, snow-shed, level-crossing, and station-yard clearance envelopes.
 */
export function isTreeClearOfCorridor(c: CorridorClearanceCheck): boolean {
  if (isInsideBorderSlash(c.s, c.lateralM)) return false
  const absLat = Math.abs(c.lateralM)
  if (c.isFarFill) {
    if (absLat < 120) return false
  } else if (c.lateralM < 0) {
    const minL = c.isTallFraming ? TRACK_CLEAR_M.tallLeftMinM : TRACK_CLEAR_M.leftMinM
    if (absLat < minL) return false
  } else {
    const minR = c.isTallFraming ? TRACK_CLEAR_M.tallRightMinM : TRACK_CLEAR_M.rightMinM
    if (absLat < minR) return false
  }

  if (c.viaductFactor > 0.18 && absLat < TRACK_CLEAR_M.viaductClearM) return false
  if (c.tunnelFactor > 0.12 && absLat < TRACK_CLEAR_M.tunnelClearM) return false
  if (c.snowShedFactor > 0.12 && absLat < TRACK_CLEAR_M.snowShedClearM) return false
  if (c.stationFactor > 0.1 && (absLat < TRACK_CLEAR_M.stationClearM || (c.platLatM > -46 && c.platLatM < 86))) {
    return false
  }
  if (
    c.levelCrossingS !== null &&
    Math.abs(c.s - c.levelCrossingS) < TRACK_CLEAR_M.levelCrossingClearM &&
    absLat < TRACK_CLEAR_M.levelCrossingClearM
  ) {
    return false
  }

  // Signal sightline protection: keep trunks & crowns back from both Track 1 (left) and Track 2 (right) signal masts
  for (let i = 0; i < c.signalSites.length; i++) {
    const sig = c.signalSites[i]
    if (Math.abs(c.s - sig.s) > TRACK_CLEAR_M.signalAlongClearM) continue
    if (sig.track === 1 && c.lateralM < 0 && absLat < TRACK_CLEAR_M.signalLeftClearM) return false
    if (sig.track === 2 && c.lateralM > 0 && absLat < TRACK_CLEAR_M.signalRightClearM) return false
  }

  return true
}

/** True when `(s, lateralM)` sits within the longitudinal sightline zone of a signal on that track side. */
export function isNearSignalOnSide(
  s: number,
  lateralM: number,
  signalSites: readonly SignalClearanceSite[]
): boolean {
  for (let i = 0; i < signalSites.length; i++) {
    const sig = signalSites[i]
    if (Math.abs(s - sig.s) > TRACK_CLEAR_M.signalAlongClearM) continue
    if ((sig.track === 1 && lateralM < 0) || (sig.track === 2 && lateralM > 0)) return true
  }
  return false
}

export interface TreeScaleInput {
  speciesId: TreeSpeciesId
  isConifer: boolean
  lateralM: number
  isForegroundPass: boolean
  isFarFill: boolean
  nearSignal: boolean
  framing: RegionFramingProfile
  forestLandformWeight: number
  clearingOpenness: number
  r1: number
  r3: number
  r4: number
}

export interface TreeScaleResult {
  sx: number
  sy: number
  sz: number
  framed: boolean
}

/**
 * Computes tree scale `(sx, sy, sz)` with hard kinematic branch-tip clearance:
 * - Every placed tree obeys `|lateralM| - crownRadiusM * sy >= envelopeEdgeM`, guaranteeing zero boughs
 *   clipping into Track 1, Track 2, catenary, signal heads, or train windows.
 * - In mountain/forest foreground bands (`<= 64 m` lateral, outside clearings): tall staggered 18–28 m conifers.
 * - In far-fill bands (`>= 135 m` lateral): compact impostor-friendly scale so GPU LOD switches cleanly to Impostors.
 * - In open plains / Jiangnan (`framingStrength === 0`): exact baseline scale formula.
 */
export function computeTreeScale(inp: TreeScaleInput): TreeScaleResult {
  const baseScale = 0.78 + inp.r4 * 0.74
  const baseSx = baseScale * (0.92 + inp.r1 * 0.18)
  const baseSy = baseScale * (0.88 + inp.r3 * 0.26)
  const baseSz = baseScale * (0.92 + inp.r1 * 0.18)

  if (inp.framing.framingStrength <= 0.001) {
    return { sx: baseSx, sy: baseSy, sz: baseSz, framed: false }
  }

  const dims = SPECIES_DIMENSIONS_M[inp.speciesId]
  const absLat = Math.abs(inp.lateralM)
  const clearEdgeM =
    (inp.lateralM < 0 ? TRACK_CLEAR_M.leftEnvelopeM : TRACK_CLEAR_M.rightEnvelopeM) +
    (inp.nearSignal ? TRACK_CLEAR_M.signalEnvelopeExtraM : 0)
  // Hard kinematic upper bound on uniform scale so crown tips stay strictly behind catenary/signals/glass
  const maxKinematicSy = Math.max(0.74, (absLat - clearEdgeM) / Math.max(1, dims.crownRadiusM))

  // Far hillside canopy: disciplined near 135–180 m so GPU LOD switches straight into Impostors,
  // then slightly fuller crown scale beyond 185 m to pack lush distant hillsides with fewer GPU instances!
  if (inp.isFarFill || absLat >= 135) {
    const deepBoost = smoothstep(175, 310, absLat) * 0.32 * inp.framing.framingStrength
    const farScale = clamp(0.98 + inp.r4 * 0.26 + deepBoost, 0.94, 1.54)
    return {
      sx: farScale * (0.94 + inp.r1 * 0.12),
      sy: farScale * (0.92 + inp.r3 * 0.16),
      sz: farScale * (0.94 + inp.r1 * 0.12),
      framed: false
    }
  }

  const bandWeight = 1 - smoothstep(50, 102, absLat)
  const veilWeight = clamp(
    inp.framing.framingStrength * inp.forestLandformWeight * bandWeight * (1 - inp.clearingOpenness * 0.88),
    0,
    1
  )
  if (veilWeight <= 0.02) {
    const cappedSy = Math.min(baseSy, maxKinematicSy)
    const ratio = baseSy > 1e-4 ? cappedSy / baseSy : 1
    return { sx: baseSx * ratio, sy: cappedSy, sz: baseSz * ratio, framed: false }
  }

  // Front edge conifers (16.5–20 m left / 20.5–24 m right) reach ~18–22.5 m; 22–28 m giants stand right behind them
  const giantMin = inp.lateralM < 0 ? TRACK_CLEAR_M.giantLeftMinM : TRACK_CLEAR_M.giantRightMinM
  const giantAllow = smoothstep(giantMin - 3.5, giantMin + 2.5, absLat)

  const heightJitter = clamp(0.62 * inp.r4 + 0.38 * inp.r1, 0, 1)
  const minH = inp.isConifer ? inp.framing.tallHeightMinM : inp.framing.tallHeightMinM * 0.88
  const rawMaxH = inp.isConifer ? inp.framing.tallHeightMaxM : inp.framing.tallHeightMaxM * 0.86
  const edgeCapH = inp.isConifer ? Math.min(rawMaxH, 22.5) : Math.min(rawMaxH, 20.0)
  const maxH = lerp(edgeCapH, rawMaxH, giantAllow)
  const targetH = lerp(minH, maxH, inp.isForegroundPass ? Math.pow(heightJitter, 0.78) : heightJitter)

  const maxAbsSy = inp.isConifer ? 1.9 : 1.72
  const desiredSy = clamp(targetH / Math.max(1, dims.heightM), baseSy, maxAbsSy)
  const sy = Math.min(lerp(baseSy, desiredSy, veilWeight), maxKinematicSy)
  const girthRatio = inp.isConifer ? 0.92 : 0.95
  const sx = Math.min(lerp(baseSx, sy * girthRatio * (0.94 + inp.r1 * 0.12), veilWeight), maxKinematicSy)
  const sz = Math.min(lerp(baseSz, sy * girthRatio * (0.94 + inp.r1 * 0.12), veilWeight), maxKinematicSy)

  return { sx, sy, sz, framed: veilWeight >= 0.35 }
}

/**
 * Biases foreground framing trees toward tall conifers ALREADY native to the biome's species palette.
 * Never introduces an extra species forest that wasn't already active in the biome (keeps draw calls
 * and CSM shadow casters strictly flat vs baseline!).
 */
export function pickFramingSpecies(
  chosen: TreeSpeciesId,
  biomeSpecies: readonly (readonly [TreeSpeciesId, number])[],
  framing: RegionFramingProfile,
  isForegroundPass: boolean,
  rPick: number
): TreeSpeciesId {
  if (!isForegroundPass || framing.framingStrength < 0.4 || framing.coniferBias <= 0) return chosen
  if (chosen === 'nordic-spruce' || chosen === 'scots-pine') return chosen
  if (rPick >= framing.coniferBias * framing.framingStrength) return chosen
  let hasSpruce = false
  let hasPine = false
  for (let i = 0; i < biomeSpecies.length; i++) {
    const sp = biomeSpecies[i][0]
    if (sp === 'nordic-spruce') hasSpruce = true
    else if (sp === 'scots-pine') hasPine = true
  }
  if (hasSpruce && hasPine) return rPick < framing.coniferBias * 0.65 ? 'nordic-spruce' : 'scots-pine'
  if (hasSpruce) return 'nordic-spruce'
  if (hasPine) return 'scots-pine'
  return chosen
}

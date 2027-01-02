import { davisGround } from './polar/davisRoute'
import { sampleShoreGridTriangle, shoreLeafCache } from './stations/shoreTerrainGrid'
import { hasStationKitTerrainSourceWater, legWaterDepth, stationKitTerrainShore, stationKitTerrainVersion } from './stations/stationKits'
import { SOUTH_PLATFORM_Y, southOrigin } from './boston/ProvidenceApproach'
import * as THREE from 'three/webgpu'
import { SOUTH_S } from './boston/BostonDeparture'
import { GLOBAL_LOOP_LENGTH_M, getLegAtDistance, sceneryFloor } from './GlobalRailNetwork'
import type { Leg } from './boston/portland/track'
import { applyLegScape, blendStationTerrain, hudsonMoleHeight, isEarthCover, isFreeCover, legLineAt, legWaterY } from './legScape'
import { applyCrossings } from './crossings'
import { cutRiverBed, riverBedShare, riverSpot, type River } from './rivers'
import { applyRegionPlainMacro } from './regions/RegionPlain'
import { regionWeightOf, sampleRegionWeights } from './regions/RegionSampler'
import { applyStationKitFlatten, sampleStationKitTerrain, stationKitTerrain, trackCrownBelowRail, type LineFoot, type StopWorldPos } from './stations/stationKits'
import { COVER_CEILING_M, coverRoof } from './stations/trackside'
import { canonicalCorridorS, terminusFoldNear } from './terminus'
import { isStationOpen } from './openStations'
import {
  TERRAIN_LATERAL_OFFSETS,
  WorldSpline,
  computeIsMegaBridge,
  computeStationFactor,
  computeTunnelFactor,
  computeTunnelStyle,
  computeViaductFactor,
  evaluateElevation,
  evaluateSurveyLift,
  isSurveyedCover,
  onChicagoSouthApproach,
  onPennEastApproach,
  onPennWestApproach,
  onSouthApproach,
  sampleCorridorTerrainHeight,
  type SplineSample
} from './WorldSpline'
import { sampleBiomeAt } from './BiomeRegistry'
import { sampleLandformWeights, sampleLandformWeightsInto, sampleSettlementDensity } from './TerrainPatchField'
import { BANK_REACH_M } from './stations/houseFootprints'

export const WATER_LEVEL_Y = 0.0
/** Water of the Charles at Boston, and the fall of its bank. */
const CHARLES_Y = 5.142
const BANK_SLOPE = 0.4
/** The Charles has a steep edge above the water, or its bank would reach under the road beside it. */
const CHARLES_EDGE_SLOPE = 0.8
export const RING0_MAX_LATERAL_M = 220.0
export const RING0_ROW_STEP_S_M = 6.0
export const RING1_GRID_STEP_M = 32.0
export const RING1_HALF_EXTENT_M = 1600.0
export const RING2_GRID_STEP_M = 52.0
export const RING2_HALF_EXTENT_M = 5200.0

export const CORRIDOR_BLEND_INNER_M = 148.0
export const CORRIDOR_BLEND_OUTER_M = 212.0

export interface WorldSurfaceSample {
  height: number
  corridorY: number
  macroY: number
  corridorBlend: number
  nearestS: number
  lateralM: number
  trackElev: number
  viaductFactor: number
  isMegaBridge: boolean
  stationFactor: number
  tunnelFactor: number
  snowCover: number
  autumnWeight: number
  fjordWeight: number
  frozenLake: number
  woodland: number
  mountain: number
  marsh: number
  riverForest: number
  steppe: number
  coast: number
  settlementDensity: number
  /** The nearest leg, where both legs of the Portland route are in the world. The track of both counts as `west`. */
  leg?: Leg
}

export interface RenderedTerrainSample {
  y: number
  slope: number
  ring: 0 | 1 | 2 | -1
  inBounds: boolean
  surface: WorldSurfaceSample
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-6, edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v
}

/**
 * Pure deterministic 2D world-space macro landform heightfield extending seamlessly
 * out to ±3,800m+ in true global coordinates `(wx, wz)`.
 * Evaluated identically by Ring 0 outer blend, Ring 1 (Mid), Ring 2 (Far), and tree/prop grounding!
 */
const SOFT_RIDGE_K = 0.06
const SOFT_RIDGE_TOP = Math.sqrt(1 + SOFT_RIDGE_K)
const SOFT_RIDGE_SPAN = SOFT_RIDGE_TOP - Math.sqrt(SOFT_RIDGE_K)

/** `1 - |x|` with a rounded crest instead of a crease (1 at x = 0, 0 at |x| = 1). */
export function softRidge(x: number): number {
  return (SOFT_RIDGE_TOP - Math.sqrt(x * x + SOFT_RIDGE_K)) / SOFT_RIDGE_SPAN
}

/** 1 inside the Kazakh steppe region (rounded far ridges), 0 elsewhere, blended across region borders. */
export function softSteppeRidgeWeight(s: number, lateralM: number): number {
  return regionWeightOf(sampleRegionWeights(s, lateralM), 'kazakh-steppe')
}

export function evaluateMacroWorldHeight(
  wx: number,
  wz: number,
  lateralM: number,
  trackElev: number,
  w: {
    woodland: number
    mountain: number
    marsh: number
    riverForest: number
    steppe: number
    coast: number
  },
  isMegaBridge: boolean,
  frozenLake: number,
  viaductFactor: number,
  softSteppeRidges = 0
): number {
  const absLat = Math.abs(lateralM)

  // Multi-octave domain-warped 2D world-space mountain ridges & valleys (zero spline striping!)
  const warpX = wx + Math.sin(wz * 0.0019 + 0.6) * 145.0 + Math.cos(wx * 0.0011 - wz * 0.0014) * 90.0
  const warpZ = wz + Math.cos(wx * 0.0017 - 0.9) * 145.0 + Math.sin(wz * 0.0012 + wx * 0.0013) * 90.0

  // Macro range waves (wavelength ~1.2km - 2.8km)
  const m1 = Math.sin(warpX * 0.00135 + warpZ * 0.00092) * Math.cos(warpX * 0.00078 - warpZ * 0.00118)
  const m2 = Math.sin(warpX * 0.00245 - warpZ * 0.00215 + 1.7) * 0.65
  // Sharp alpine ridged peaks (ridged multifractal character)
  const r1 = 1.0 - Math.abs(Math.sin(warpX * 0.0028 + warpZ * 0.0022 + 0.5))
  const r2 = 1.0 - Math.abs(Math.cos(warpX * 0.0054 - warpZ * 0.0046 - 1.1))
  const r3 = 1.0 - Math.abs(Math.sin(warpX * 0.0112 + warpZ * 0.0094 + 2.3))
  const fine = Math.sin(wx * 0.019 - wz * 0.016) * Math.cos(wx * 0.011 + wz * 0.014)

  const ridgePeak = r1 * r1 * 0.52 + r2 * r2 * 0.31 + r3 * r3 * 0.17
  const massif = clamp((m1 * 0.5 + 0.5) * 0.58 + (m2 * 0.5 + 0.5) * 0.42, 0, 1)
  const combinedRelief = massif * 0.44 + ridgePeak * 0.56

  // Smooth distance-from-track envelope so distant ranges rise majestically into the horizon
  const midRamp = smoothstep(110, 680, absLat)
  const farRamp = smoothstep(420, 2600, absLat)

  // 1. Woodland: layered rolling forested foothills rising into distant forested massifs
  const woodlandY =
    trackElev +
    28.0 * midRamp +
    (42.0 + combinedRelief * 118.0) * smoothstep(140, 1300, absLat) +
    (28.0 + ridgePeak * 95.0) * farRamp +
    fine * 5.2

  // 2. Alpine Mountain: dramatic craggy glaciated peaks up to ~380m on the far horizon!
  const mountainY =
    trackElev +
    54.0 * midRamp +
    (76.0 + combinedRelief * 196.0) * smoothstep(130, 1450, absLat) +
    (52.0 + ridgePeak * 155.0) * farRamp +
    fine * 8.5

  // 3. Wetland Marsh: broad low misty basin near corridor rising into distant highland rims
  const marshRim = smoothstep(220, 1400, absLat)
  const marshY =
    0.8 +
    (18.0 + combinedRelief * 72.0) * marshRim +
    (24.0 + ridgePeak * 76.0) * farRamp +
    fine * 2.6

  // 4. Riparian River-Forest: low valley floor transitioning into rolling forested valley walls
  const riverWall = smoothstep(150, 1100, absLat)
  const riverY =
    (lateralM < 0 ? 3.5 : trackElev + 16.0) +
    (36.0 + combinedRelief * 94.0) * riverWall +
    (24.0 + ridgePeak * 80.0) * farRamp +
    fine * 4.2

  // 5. Open Steppe: expansive golden plains with a distant mountain horizon. Where `softSteppeRidges` is set
  // (Kazakh steppe), the far term uses round-topped ridges without the ~430 m crease octave: the ring-2 grid
  // (52 m) drew those creases as a sawtooth of spikes on the horizon.
  let steppeRidge = ridgePeak
  if (softSteppeRidges > 0) {
    const s1 = softRidge(Math.sin(warpX * 0.0028 + warpZ * 0.0022 + 0.5))
    const s2 = softRidge(Math.cos(warpX * 0.0054 - warpZ * 0.0046 - 1.1))
    steppeRidge += (s1 * s1 * 0.64 + s2 * s2 * 0.36 - ridgePeak) * softSteppeRidges
  }
  const steppeY =
    trackElev +
    8.0 * midRamp +
    (16.0 + massif * 36.0) * smoothstep(180, 1200, absLat) +
    (44.0 + steppeRidge * 185.0) * smoothstep(950, 3100, absLat) +
    fine * 3.0

  // 6. Coastal Strait / Fjord:
  // Seaward side (-lateralM) stays open fjord / Arctic sea channel near the track, then rises
  // into dramatic distant rocky headlands, fjord walls & glacial islands across the strait!
  let coastY: number
  if (lateralM < 0) {
    const seaDepth = frozenLake > 0.5 ? -2.2 : -11.5
    const straitClear = isMegaBridge ? smoothstep(520, 1450, absLat) : smoothstep(280, 980, absLat)
    const islandNoise = clamp(massif * 0.62 + ridgePeak * 0.52 - 0.24, 0, 1)
    const distantShore = smoothstep(1250, 2950, absLat)
    const headlandRise =
      straitClear * (islandNoise * (115.0 + ridgePeak * 145.0)) +
      distantShore * (55.0 + ridgePeak * 165.0)
    coastY = seaDepth + headlandRise + fine * 3.4 * straitClear
  } else {
    // Landward coastal cliffs & towering fjord mountains
    coastY =
      trackElev +
      42.0 * midRamp +
      (60.0 + combinedRelief * 155.0) * smoothstep(140, 1350, absLat) +
      (45.0 + ridgePeak * 135.0) * farRamp +
      fine * 6.4
  }

  let macroY =
    woodlandY * w.woodland +
    mountainY * w.mountain +
    marshY * w.marsh +
    riverY * w.riverForest +
    steppeY * w.steppe +
    coastY * w.coast

  // Keep open maritime strait channel cleanly underwater beneath & alongside cable-stayed mega-bridges!
  if (isMegaBridge && viaductFactor > 0.15) {
    const channelHalf = 360.0
    const channelMask = (1.0 - smoothstep(140, channelHalf, absLat)) * smoothstep(0.15, 0.55, viaductFactor)
    const straitFloor = frozenLake > 0.5 ? -2.2 : -10.5
    macroY = macroY * (1.0 - channelMask) + straitFloor * channelMask
  }

  return macroY
}

interface SplineCacheState {
  leg: Leg | null
  rebaseVersion: number
  centerS: number
  anchorS: number
  minS: number
  maxS: number
  stepS: number
  count: number
  sArr: Float64Array
  wxArr: Float64Array
  wzArr: Float64Array
  rxArr: Float64Array
  rzArr: Float64Array
  elevArr: Float32Array
  viaductArr: Float32Array
  megaArr: Uint8Array
  stationArr: Float32Array
  tunnelArr: Float32Array
  fjordArr: Float32Array
  frozenArr: Float32Array
  snowArr: Float32Array
  autumnArr: Float32Array
}

const CACHE_STEP_S = 24
// Exact multiples of (CACHE_STEP_S * 16 = 384m) anchored to global s=0 modulo grid ->
// 100% phase-invariant coarse stride scan & zero knot drift across every cache rebuild!
const CACHE_COARSE_STRIDE = 8
export const CACHE_GRID_SNAP_S = CACHE_STEP_S * CACHE_COARSE_STRIDE * 2 // 384 m
export const CACHE_HALF_SPAN_S = 13824 // 36 * 384 m
const CACHE_REBUILD_DRIFT_S = 768 // 2 * 384 m

/** Ground rows this close before the switch already count both legs. */
const FORK_LEAD_M = 700
/** Share of the distance between two legs over which their land joins. */
const FORK_JOIN = 0.35

const RIVER_BELOW_BANK_M = 0.7
/** The level of a river is a mean over this much of the line to each side. */
const RIVER_MEAN_M = 160
/** Up to the first distance from a bridge of the line the river has the height mapped there, from the second one its own. */
const BRIDGE_LEVEL_M = [60, 240] as const

const footScratch: LineFoot = { x: 0, z: 0, open: 1 }

function lineFoot(proj: { footX: number; footZ: number; viaductFactor: number; tunnelFactor: number }): LineFoot {
  footScratch.x = proj.footX
  footScratch.z = proj.footZ
  footScratch.open = 1 - Math.max(proj.viaductFactor, proj.tunnelFactor)
  footScratch.tunnel = proj.tunnelFactor
  return footScratch
}

/** Row stride of a terrain grid vertex key. */
const GRID_KEY_ROW = 2 ** 24
const SHORE_KEY_HALF = 2 ** 25, SHORE_KEY_ROW = 2 ** 26
const NORTH_KEY = 2 ** 44
/** Longer than the world loop. */
const NORTH_S = 1e9
/** Settlement density of paved city ground. The land shader paints it as streets and yards. */
export const PAVED = 2
/** The bore and its headwall start at this share. */
const BORE_FROM = 0.45

/**
 * Single Authoritative Continuous World Surface (`UnifiedWorldSurface`):
 * Provides ONE canonical world-space height & biome/landform evaluator `evaluateWorldSurface(wx, wz)`
 * plus exact rendered-triangle interpolation `sampleRenderedTerrainHeight(wx, wz, gridStep)` so
 * Ring 0, Ring 1, Ring 2, Near/Mid/Far trees, ground cover, crags, buildings, bridges, and
 * `auditGroundContact()` agree to the millimeter everywhere out to ±3,800m!
 */
export class UnifiedWorldSurface {
  private readonly spline: WorldSpline
  private stopWorldPosVersion = ''
  private stopWorldPosFn?: StopWorldPos
  /** Refreshes the closure identity on spline rebase or auto-rebase frame change so stationKits.ts WeakMap stopPosCaches never holds stale poses. */
  public getStopWorldPos(): StopWorldPos {
    const v = `${this.spline.getRebaseVersion()}:${this.spline.getFrameVersion()}`
    if (!this.stopWorldPosFn || v !== this.stopWorldPosVersion) {
      this.stopWorldPosVersion = v
      this.stopWorldPosFn = (stopS) => {
        const { worldPos, tangent, flatLeft } = this.spline.sampleLocal(stopS)
        if (stopS % GLOBAL_LOOP_LENGTH_M === SOUTH_S) {
          const origin = southOrigin(worldPos, flatLeft)
          return { x: origin.x, y: origin.y, z: origin.z, fx: -flatLeft.z, fz: flatLeft.x, lx: flatLeft.x, lz: flatLeft.z }
        }
        const fl = Math.hypot(tangent.x, tangent.z) || 1
        return { x: worldPos.x, y: worldPos.y, z: worldPos.z, fx: tangent.x / fl, fz: tangent.z / fl, lx: flatLeft.x, lz: flatLeft.z }
      }
    }
    return this.stopWorldPosFn
  }
  /** True on the measured Hudson Strait subsea bore where seabed/portal islands replace the synthetic mountain hood. */
  private isMeasuredSubseaBore(s: number, factor: number): boolean {
    return factor > 0 && computeTunnelStyle(s) === 'subsea' && legLineAt(s, 0)?.line.id === 'quaqtaq-portal-kimmirut'
  }

  // A street cover has its own roof. The mountain hood would raise the flanks by 20 m.
  private rockBoreFactor(s: number, factor: number): number {
    return factor > 0 && !this.spline.bostonDeparture && (this.isMeasuredSubseaBore(s, factor) || onSouthApproach(s) || onPennWestApproach(s) || onPennEastApproach(s) || onChicagoSouthApproach(s) || isFreeCover(s)) ? 0 : factor
  }

  public coverM(s: number): number { const { portland } = this.spline; return portland ? portland.streetOver(s) ?? (portland.coverCeiling(s) ?? COVER_CEILING_M) + 0.3 : 7.5 }

  /** How far the land of the region rises with a measured rail. */
  private landLift(s: number, trackElev: number): number {
    if (this.spline.portland) return this.spline.portland.lift(trackElev)
    return this.spline.bostonDeparture ? 0 : evaluateSurveyLift(s)
  }

  private stationHeight(y: number, wx: number, wz: number, proj: {
    s: number; lateralM: number; trackElev: number; tunnelFactor: number
    footX: number; footZ: number; viaductFactor: number
  }): number {
    const { s, lateralM, trackElev, tunnelFactor } = proj
    const route = this.spline.portland
    if (route && (route.leg === 'north' || route.coast || s < SOUTH_S - 1_250)) {
      // The west alignment uses the kit's exact x/z frame. Carry the MassGIS
      // disk up to the edge of the cut instead of blending through a synthetic ridge.
      const d = SOUTH_S - s
      const dem = d < 9_900 && route.inYard(d) ? stationKitTerrain('boston-south') : null
      let land = y
      if (dem) {
        const blend = Math.min(1, (9_900 - d) / 1_300)
        const at = this.spline.toSurvey(wx, wz)
        const ground = SOUTH_PLATFORM_Y - .4 + sampleStationKitTerrain(dem, at.z, at.x)
        land += (ground - y) * blend
      }
      const surface = route.stationSurface(s, lateralM, trackElev, land)
      // Depress corridor terrain bed cleanly beneath the unified Charles River Basin water plane
      // (north-161..163 & StationKit_boston-south_roads_water) so neither corridor mesh
      // nor TerrainRing1_MidField pokes above or forms a jagged seam (B27).
      // The river leaves the line between 4,700 m and the bend beyond Allston.
      // One even slope through the water line: a mesh of any cell size then crosses the water at the mapped bank.
      const depth = !route.coast && d >= 4_700 && d <= 7_200 ? legWaterDepth(wx, wz) : -Infinity
      if (depth >= 0 || (depth > -BANK_REACH_M && Math.abs(lateralM) > 9)) return Math.min(surface, CHARLES_Y - Math.min(1.5, depth * (depth < 0 ? CHARLES_EDGE_SLOPE : BANK_SLOPE)))
      return surface
    }
    // Distances on the Portland branch overlap the measured line from Providence.
    if (this.spline.bostonDeparture) return applyStationKitFlatten(y, s, lateralM, trackElev, wx, wz, this.getStopWorldPos(), lineFoot(proj))
    const measuredSubsea = this.isMeasuredSubseaBore(s, tunnelFactor)
    const line = applyLegScape(y, s, lateralM, trackElev, wx, wz, measuredSubsea || (tunnelFactor > 0 && isFreeCover(s)) ? 0 : tunnelFactor, this.cache)
    const station = applyStationKitFlatten(line, s, lateralM, trackElev, wx, wz, this.getStopWorldPos(), lineFoot(proj))
    let land = blendStationTerrain(station, line, s, lateralM)
    // On Hudson Strait:
    // 1) Smoothly taper both artificial portal-island shoulders down into the sea at the bridge abutments
    //    (p0 - 98 m and p1 + 98 m) so the bridge deck never cuts origami cliff spikes.
    // 2) Across Kimmirut's Glasgow Inlet viaduct (211.92..213.11 km), carve the true deep fjord channel
    //    (-7.5 m seabed) and grade a wide natural coastal headland slope at the far Kimmirut bank
    //    (213.05..213.11 km) so the water is genuinely deep & opaque and no trapezoidal shore notch forms.
    const hudsonHit = legLineAt(s, 0)
    if (hudsonHit?.line.id === 'quaqtaq-portal-kimmirut') {
      const { leg: hudsonLeg, localS } = getLegAtDistance(s)
      const range = hudsonLeg.tunnelRangeInLeg
      const seaY = legWaterY(s)
      if (range && Number.isFinite(seaY)) {
        const [p0, p1] = range
        const outSouth = (p0 - 98) - localS
        const outNorth = localS - (p1 + 98)
        const outM = Math.max(outSouth, outNorth)
        if (outM > 0 && outM < 130) {
          const rollW = smoothstep(0, 42, outM)
          const seabed = seaY - 4.8
          if (land > seabed) land = land + (seabed - land) * rollW
        }
        // Enclosing Precambrian granite headland massif around both Hudson Strait dive portals
        // so natural rock-cut terrain buries both headwall shoulders and blocks ocean horizon leaks.
        const dSouth = localS - p0
        const dNorth = p1 - localS
        const dPortal = Math.abs(dSouth) < Math.abs(dNorth) ? dSouth : dNorth
        if (dPortal > -92 && dPortal < 220) {
          const latC = Math.abs(lateralM - 2.1)
          const alongW = smoothstep(-92, -16, dPortal) * (1 - smoothstep(105, 220, dPortal))
          const flankW = smoothstep(8.2, 22, latC) * (1 - smoothstep(115, 215, latC))
          const crownW = smoothstep(-2, 16, dPortal) * (1 - smoothstep(110, 220, dPortal)) * (1 - smoothstep(0, 32, latC))
          const ridgeRoll =
            Math.sin(wx * 0.029 + wz * 0.023) * 2.8 +
            Math.cos(wx * 0.068 - wz * 0.054) * 1.35 +
            Math.sin(wx * 0.14 + wz * 0.11) * 0.55
          const headlandTarget = trackElev + 18.5 + (1 - smoothstep(22, 130, latC)) * 7.0 + ridgeRoll
          const overTarget = trackElev + 15.5 + ridgeRoll * 0.55
          const mW = Math.max(alongW * flankW, crownW)
          const targetH = crownW > alongW * flankW ? overTarget : headlandTarget
          if (mW > 0 && targetH > land) land = land + (targetH - land) * mW
        }
      }
      if (Number.isFinite(seaY) && localS > 211_860 && localS < 213_145) {
        const fjordW = Math.min(smoothstep(211_870, 211_940, localS), 1 - smoothstep(213_035, 213_112, localS))
        if (fjordW > 0) {
          const latC = Math.abs(lateralM - 2.1)
          const chanLatW = 1 - smoothstep(55, 115, latC)
          const seabed = seaY - 7.5
          if (land > seabed) land = land + (seabed - land) * fjordW * chanLatW
        }
      }
    }
    const river = this.dry ? null : riverSpot(s, lateralM)
    const wet = river ? cutRiverBed(land, river, this.riverY(river.river, river.i + river.t, river.baseS), lateralM, wx, wz) : land
    const ground = this.dry ? wet : applyCrossings(wet, s, lateralM, trackElev)
    // On Hudson Strait's measured subsea bore, wrap the descending concrete vault in a smoothly domed
    // granite-armoured coastal protection mole until the crown submerges cleanly below sea level
    // (eliminating the exposed 1.3 km concrete pipe while keeping the portal mouth open).
    if (measuredSubsea && tunnelFactor >= 0.45) {
      const seaY = legWaterY(s)
      if (Number.isFinite(seaY)) {
        if (trackElev + 9.4 > seaY - 2.0) {
          const moleSlope = hudsonMoleHeight(trackElev, lateralM, wx, wz)
          const closeW = smoothstep(0.45, 0.62, tunnelFactor)
          const blendH = Math.max(ground, moleSlope)
          return ground + (blendH - ground) * closeW
        }
      }
      return ground
    }
    // The approach to the Nipissis bore rises before the portal row opens.
    // Hold the last daylight row below both beds, leaving the rock roof intact.
    if (tunnelFactor > 0 && tunnelFactor < BORE_FROM && lateralM >= -5 && lateralM <= 9 &&
      legLineAt(s, 0)?.line.id === 'sept-iles-oreway') return Math.min(ground, trackElev - 0.42)
    // Keep the fill inside the concrete headwalls. The gap at Back Bay is open.
    return tunnelFactor > 0 && (onSouthApproach(s) ? isSurveyedCover(s) : tunnelFactor >= BORE_FROM && isEarthCover(s))
      ? Math.max(ground, trackElev + coverRoof(lateralM))
      : ground
  }

  /** Set while the land is read without its river beds. */
  private dry = false
  private readonly riverLevels = new Map<River, Float64Array>()
  private riverFrame = ''
  private cacheGen = 0

  /** World height of the water of a river at point `at` of its line, from the land on both banks. */
  public riverY(river: River, at: number, baseS: number): number {
    const i = Math.min(river.points.length - 2, Math.floor(at))
    const sampleS = baseS + river.points[Math.min(river.points.length - 1, Math.max(0, i))][0]
    if (!river.broadChannel && (!this.cache || sampleS < this.cache.minS || sampleS > this.cache.maxS)) {
      this.ensureCacheAround(sampleS)
    }
    const frame = `${this.spline.getAnchorS()}:${this.spline.getRebaseVersion()}:${this.spline.getFrameVersion()}:${this.spline.portland?.leg ?? ''}:${this.cacheGen}:${stationKitTerrainVersion()}`
    if (frame !== this.riverFrame) {
      this.riverFrame = frame
      this.riverLevels.clear()
    }
    let own = this.riverLevels.get(river)
    if (!own) this.riverLevels.set(river, (own = new Float64Array(river.points.length * 2).fill(NaN)))
    const n = river.points.length, levels = own
    if (river.broadChannel) {
      // The bridge survey gives one datum for this whole tidal reach. Bank
      // heights from the approaches would make artificial falls under the truss.
      const bridge = river.bridges[0]
      if (Number.isNaN(levels[0])) levels[0] = this.spline.sampleLocal(baseS + bridge.past).worldPos.y + bridge.h
      return levels[0]
    }
    const raw = (k: number) => (Number.isNaN(levels[k]) ? (levels[k] = this.riverBankY(river, k, baseS) - RIVER_BELOW_BANK_M) : levels[k])
    const level = (k: number) => {
      if (!Number.isNaN(levels[n + k])) return levels[n + k]
      let sum = 0, count = 0
      for (let j = Math.max(0, k - 3); j <= Math.min(n - 1, k + 3); j++) {
        if (Math.abs(river.points[j][0] - river.points[k][0]) > RIVER_MEAN_M) continue
        sum += raw(j)
        count++
      }
      let y = Math.min(sum / count, raw(k) + 0.3)
      const [past, lateralM] = river.points[k]
      for (const b of river.bridges) {
        const near = 1 - smoothstep(...BRIDGE_LEVEL_M, Math.hypot(past - b.past, lateralM))
        if (near > 0) y += (this.spline.sampleLocal(baseS + b.past).worldPos.y + b.h - y) * near
      }
      return (levels[n + k] = y)
    }
    return level(i) + (level(i + 1) - level(i)) * (at - i)
  }

  /** Metres to the edge of a river let into the land, negative in it, and the height of its water. */
  public riverNear(wx: number, wz: number): { out: number; y: number } | null {
    if (this.spline.bostonDeparture) return null
    const at = this.projectWorldXZToSpline(wx, wz), spot = riverSpot(at.s, at.lateralM)
    return spot && riverBedShare(at.lateralM, spot.river) > 0.5 ? { out: spot.out, y: this.riverY(spot.river, spot.i + spot.t, spot.baseS) } : null
  }

  private riverBankY(river: River, i: number, baseS: number): number {
    const at = (k: number, side: number) => {
      const [past, lateralM] = river.points[Math.min(river.points.length - 1, Math.max(0, k))]
      const { worldPos, flatLeft } = this.spline.sampleLocal(baseS + past)
      return { x: worldPos.x - flatLeft.x * (lateralM + side), z: worldPos.z - flatLeft.z * (lateralM + side) }
    }
    const a = at(i - 1, 0), b = at(i + 1, 0), mid = at(i, 0), long = Math.hypot(b.x - a.x, b.z - a.z) || 1
    const px = (-(b.z - a.z) / long) * (river.halfM + 5), pz = ((b.x - a.x) / long) * (river.halfM + 5)
    const was = this.dry
    this.dry = true
    const y = Math.min(...[0, 1, -1].map((f) => this.evaluateWorldSurface(mid.x + px * f, mid.z + pz * f).height))
    this.dry = was
    return y
  }

  private cache: SplineCacheState | null = null
  /** The other leg of the Portland route near the switch. */
  private other: SplineCacheState | null = null

  // Active terrain ring bounds synced from WorldStreamer & ConcentricTerrainSystem
  public ring0MinS = -720
  public ring0MaxS = 1440
  /** End of the fixed strip of land that each leg has at the switch. */
  private readonly stripScratch: [number, number] = [0, 0]
  public readonly armEndS: Record<Leg, number> = { west: -Infinity, north: -Infinity }
  public ring1CenterWX = 0
  public ring1CenterWZ = 0
  public ring2CenterWX = 0
  public ring2CenterWZ = 0

  private readonly tmpWorldPos = new THREE.Vector3()
  private readonly tmpPrev = new THREE.Vector3()
  private readonly tmpNext = new THREE.Vector3()
  private readonly tmpProjScratch = {
    s: 0,
    footX: 0,
    footZ: 0,
    lateralM: 0,
    trackElev: 0,
    viaductFactor: 0,
    isMegaBridge: false,
    stationFactor: 0,
    tunnelFactor: 0,
    fjordWeight: 0,
    frozenLake: 0,
    snowCover: 0,
    autumnWeight: 0
  }
  private readonly tmpLandformScratch = {
    woodland: 0,
    mountain: 0,
    marsh: 0,
    riverForest: 0,
    steppe: 0,
    coast: 0
  }

  constructor(spline: WorldSpline) {
    this.spline = spline
    this.ensureCacheAround(0)
  }

  public syncActiveRingBounds(params: {
    focusS: number
    ring0MinS?: number
    ring0MaxS?: number
    ring1CenterWX?: number
    ring1CenterWZ?: number
    ring2CenterWX?: number
    ring2CenterWZ?: number
  }): void {
    this.ensureCacheAround(params.focusS)
    if (typeof params.ring0MinS === 'number') this.ring0MinS = params.ring0MinS
    if (typeof params.ring0MaxS === 'number') this.ring0MaxS = params.ring0MaxS
    if (typeof params.ring1CenterWX === 'number') this.ring1CenterWX = params.ring1CenterWX
    if (typeof params.ring1CenterWZ === 'number') this.ring1CenterWZ = params.ring1CenterWZ
    if (typeof params.ring2CenterWX === 'number') this.ring2CenterWX = params.ring2CenterWX
    if (typeof params.ring2CenterWZ === 'number') this.ring2CenterWZ = params.ring2CenterWZ
  }

  public getCacheBounds(): { centerS: number; minS: number; maxS: number } | null {
    if (!this.cache) return null
    return { centerS: this.cache.centerS, minS: this.cache.minS, maxS: this.cache.maxS }
  }

  /** Takes the projection cache out and puts `next` in its place (station kits sample with their own focus, StationSurroundings.ts). */
  public swapCache(next: unknown): unknown {
    const old = this.cache
    this.cache = next as SplineCacheState | null
    this.cacheGen++
    return old
  }

  private get forkS(): number {
    return this.spline.portland?.forkS ?? Infinity
  }

  private cacheFits(cache: SplineCacheState | null, focusS: number, leg: Leg | null): boolean {
    return cache !== null &&
      cache.leg === leg &&
      // A streamed track can replace the curve at the same station without moving the anchor.
      cache.rebaseVersion === this.spline.getRebaseVersion() &&
      cache.anchorS === this.spline.getAnchorS() &&
      Math.abs(focusS - cache.centerS) <= CACHE_REBUILD_DRIFT_S
  }

  public ensureCacheAround(focusS: number): void {
    const route = this.spline.portland, leg = route?.leg ?? null
    if (this.other?.leg === leg && this.cache?.leg !== leg) [this.cache, this.other] = [this.other, this.cache]
    if (!this.cacheFits(this.cache, focusS, leg)) {
      this.cache = this.buildCache(focusS)
      this.cacheGen++
    }
    if (!route?.nearFork()) {
      this.other = null
      return
    }
    const otherLeg = leg === 'north' ? 'west' : 'north'
    if (!this.cacheFits(this.other, focusS, otherLeg)) this.other = route.onLeg(otherLeg, () => this.buildCache(focusS))
  }

  private buildCache(focusS: number): SplineCacheState {
    // Strictly snapped to a fixed 384m grid that stays with the stations so coarse scan & spline projection never drift across rebuilds!
    const centerS = sceneryFloor(focusS, CACHE_GRID_SNAP_S)
    const minS = centerS - CACHE_HALF_SPAN_S
    // At the end of an open section there is no outbound corridor. Its
    // mirrored centreline would compete with the inbound street elevations.
    const fold = terminusFoldNear(centerS, CACHE_HALF_SPAN_S)
    const end = fold?.mode === 'terminus' && isStationOpen(fold.stationIndex1Based - 1) &&
      !isStationOpen(fold.stationIndex1Based) && focusS <= fold.throatS ? fold.foldS : Infinity
    const maxS = Math.min(centerS + CACHE_HALF_SPAN_S, end)
    const count = Math.ceil((maxS - minS) / CACHE_STEP_S) + 1

    this.spline.ensureCoverage(minS - 20, maxS + 20)

    const sArr = new Float64Array(count)
    const wxArr = new Float64Array(count)
    const wzArr = new Float64Array(count)
    const rxArr = new Float64Array(count)
    const rzArr = new Float64Array(count)
    const elevArr = new Float32Array(count)
    const viaductArr = new Float32Array(count)
    const megaArr = new Uint8Array(count)
    const stationArr = new Float32Array(count)
    const tunnelArr = new Float32Array(count)
    const fjordArr = new Float32Array(count)
    const frozenArr = new Float32Array(count)
    const snowArr = new Float32Array(count)
    const autumnArr = new Float32Array(count)

    for (let i = 0; i < count; i++) {
      const s = canonicalCorridorS(Math.min(maxS, minS + i * CACHE_STEP_S))
      this.spline.sampleWorldPosition(s, this.tmpWorldPos)
      this.spline.sampleWorldPosition(s - 1.0, this.tmpPrev)
      this.spline.sampleWorldPosition(canonicalCorridorS(s + 1.0) === s + 1.0 ? s + 1.0 : s, this.tmpNext)
      const tx = this.tmpNext.x - this.tmpPrev.x
      const tz = this.tmpNext.z - this.tmpPrev.z
      const tLen = Math.hypot(tx, tz) || 1
      const ftx = tx / tLen
      const ftz = tz / tLen
      // flatLeft = cross(up, tangent) = (tz, 0, -tx), flatRight = -flatLeft = (-tz, 0, tx)
      const rx = -ftz
      const rz = ftx

      const biome = sampleBiomeAt(s)
      sArr[i] = s
      wxArr[i] = this.tmpWorldPos.x
      wzArr[i] = this.tmpWorldPos.z
      rxArr[i] = rx
      rzArr[i] = rz
      elevArr[i] = this.tmpWorldPos.y
      viaductArr[i] = computeViaductFactor(s)
      megaArr[i] = computeIsMegaBridge(s) ? 1 : 0
      stationArr[i] = computeStationFactor(s)
      tunnelArr[i] = computeTunnelFactor(s)
      fjordArr[i] = biome.fjordWeight
      frozenArr[i] = biome.frozenLake
      snowArr[i] = biome.snowCover
      autumnArr[i] = biome.autumnWeight
    }

    return {
      leg: this.spline.portland?.leg ?? null,
      rebaseVersion: this.spline.getRebaseVersion(),
      centerS,
      anchorS: this.spline.getAnchorS(),
      minS,
      maxS,
      stepS: CACHE_STEP_S,
      count,
      sArr,
      wxArr,
      wzArr,
      rxArr,
      rzArr,
      elevArr,
      viaductArr,
      megaArr,
      stationArr,
      tunnelArr,
      fjordArr,
      frozenArr,
      snowArr,
      autumnArr
    }
  }

  /**
   * Project any true global world coordinate `(wx, wz)` onto the cached spline window.
   * Uses a two-stage coarse stride + exact segment projection so it is 100% deterministic,
   * order-independent, and fast (< 0.15us per query).
   */
  /** `drawnOnly` looks at the part of the line whose Ring 0 is drawn, where two lines run beside each other at a reversing station. */
  public projectWorldXZToSpline(wx: number, wz: number, drawnOnly = false): {
    s: number
    footX: number
    footZ: number
    lateralM: number
    trackElev: number
    viaductFactor: number
    isMegaBridge: boolean
    stationFactor: number
    tunnelFactor: number
    fjordWeight: number
    frozenLake: number
    snowCover: number
    autumnWeight: number
  } {
    const res = this.projectWorldXZToSplineInto(wx, wz, {
      s: 0,
      footX: 0,
      footZ: 0,
      lateralM: 0,
      trackElev: 0,
      viaductFactor: 0,
      isMegaBridge: false,
      stationFactor: 0,
      tunnelFactor: 0,
      fjordWeight: 0,
      frozenLake: 0,
      snowCover: 0,
      autumnWeight: 0
    }, drawnOnly)
    return res
  }

  private projectWorldXZToSplineInto<
    T extends {
      s: number
      footX: number
      footZ: number
      lateralM: number
      trackElev: number
      viaductFactor: number
      isMegaBridge: boolean
      stationFactor: number
      tunnelFactor: number
      fjordWeight: number
      frozenLake: number
      snowCover: number
      autumnWeight: number
    }
  >(wx: number, wz: number, out: T, drawnOnly = false, c = this.cache!): T {
    let first = 0, n = c.count
    if (drawnOnly && !this.other) {
      while (first < n - 2 && c.sArr[first] < this.ring0MinS) first++
      while (n > first + 2 && c.sArr[n - 1] > this.ring0MaxS) n--
    }
    const wxArr = c.wxArr
    const wzArr = c.wzArr

    // Stage 1: Coarse scan (stride 8 -> 192m, phase-locked to global 384m grid) across full cached span
    let bestIdx = first
    let bestDistSq = Number.POSITIVE_INFINITY
    const stride = CACHE_COARSE_STRIDE
    for (let i = first; i < n; i += stride) {
      const dx = wx - wxArr[i]
      const dz = wz - wzArr[i]
      const d2 = dx * dx + dz * dz
      if (d2 < bestDistSq) {
        bestDistSq = d2
        bestIdx = i
      }
    }
    // Check last knot too
    {
      const last = n - 1
      const dx = wx - wxArr[last]
      const dz = wz - wzArr[last]
      const d2 = dx * dx + dz * dz
      if (d2 < bestDistSq) {
        bestDistSq = d2
        bestIdx = last
      }
    }

    // Stage 2: Medium refine (stride 4) then fine scan around coarse minimum
    const medLo = Math.max(first, bestIdx - stride)
    const medHi = Math.min(n - 1, bestIdx + stride)
    for (let i = medLo; i <= medHi; i += 4) {
      const dx = wx - wxArr[i]
      const dz = wz - wzArr[i]
      const d2 = dx * dx + dz * dz
      if (d2 < bestDistSq) {
        bestDistSq = d2
        bestIdx = i
      }
    }
    const lo = Math.max(first, bestIdx - 4)
    const hi = Math.min(n - 1, bestIdx + 4)
    for (let i = lo; i <= hi; i++) {
      const dx = wx - wxArr[i]
      const dz = wz - wzArr[i]
      const d2 = dx * dx + dz * dz
      if (d2 < bestDistSq) {
        bestDistSq = d2
        bestIdx = i
      }
    }

    // Stage 3: Exact projection onto adjacent segments [bestIdx-1, bestIdx] and [bestIdx, bestIdx+1]
    let segIdx = bestIdx
    let segT = 0
    let minSegDistSq = Number.POSITIVE_INFINITY

    const maxSegDs = CACHE_STEP_S * 1.5
    if (bestIdx > first && Math.abs(c.sArr[bestIdx] - c.sArr[bestIdx - 1]) <= maxSegDs) {
      const i0 = bestIdx - 1
      const i1 = bestIdx
      const ax = wxArr[i0]
      const az = wzArr[i0]
      const abx = wxArr[i1] - ax
      const abz = wzArr[i1] - az
      const abLenSq = abx * abx + abz * abz
      const t = abLenSq > 1e-6 ? clamp(((wx - ax) * abx + (wz - az) * abz) / abLenSq, 0, 1) : 0
      const dx = wx - (ax + abx * t)
      const dz = wz - (az + abz * t)
      const d2 = dx * dx + dz * dz
      if (d2 < minSegDistSq) {
        minSegDistSq = d2
        segIdx = i0
        segT = t
      }
    }
    if (bestIdx < n - 1 && Math.abs(c.sArr[bestIdx + 1] - c.sArr[bestIdx]) <= maxSegDs) {
      const i0 = bestIdx
      const i1 = bestIdx + 1
      const ax = wxArr[i0]
      const az = wzArr[i0]
      const abx = wxArr[i1] - ax
      const abz = wzArr[i1] - az
      const abLenSq = abx * abx + abz * abz
      const t = abLenSq > 1e-6 ? clamp(((wx - ax) * abx + (wz - az) * abz) / abLenSq, 0, 1) : 0
      const dx = wx - (ax + abx * t)
      const dz = wz - (az + abz * t)
      const d2 = dx * dx + dz * dz
      if (d2 < minSegDistSq) {
        minSegDistSq = d2
        segIdx = i0
        segT = t
      }
    }

    const i0 = segIdx
    const i1 = Math.abs(c.sArr[Math.min(n - 1, segIdx + 1)] - c.sArr[segIdx]) <= maxSegDs ? Math.min(n - 1, segIdx + 1) : segIdx

    const px = wxArr[i0] + (wxArr[i1] - wxArr[i0]) * segT
    const pz = wzArr[i0] + (wzArr[i1] - wzArr[i0]) * segT
    const rx = c.rxArr[i0] + (c.rxArr[i1] - c.rxArr[i0]) * segT
    const rz = c.rzArr[i0] + (c.rzArr[i1] - c.rzArr[i0]) * segT
    const rLen = Math.hypot(rx, rz) || 1
    out.footX = px
    out.footZ = pz
    out.lateralM = ((wx - px) * rx + (wz - pz) * rz) / rLen
    out.s = c.sArr[i0] + (c.sArr[i1] - c.sArr[i0]) * segT
    out.trackElev = c.elevArr[i0] + (c.elevArr[i1] - c.elevArr[i0]) * segT
    out.viaductFactor = c.viaductArr[i0] + (c.viaductArr[i1] - c.viaductArr[i0]) * segT
    out.isMegaBridge = (segT < 0.5 ? c.megaArr[i0] : c.megaArr[i1]) === 1
    out.stationFactor = c.stationArr[i0] + (c.stationArr[i1] - c.stationArr[i0]) * segT
    out.tunnelFactor = c.tunnelArr[i0] + (c.tunnelArr[i1] - c.tunnelArr[i0]) * segT
    out.fjordWeight = c.fjordArr[i0] + (c.fjordArr[i1] - c.fjordArr[i0]) * segT
    out.frozenLake = c.frozenArr[i0] + (c.frozenArr[i1] - c.frozenArr[i0]) * segT
    out.snowCover = c.snowArr[i0] + (c.snowArr[i1] - c.snowArr[i0]) * segT
    out.autumnWeight = c.autumnArr[i0] + (c.autumnArr[i1] - c.autumnArr[i0]) * segT
    return out
  }

  /**
   * Zero-allocation fast terrain height sampler at global `(wx, wz)` used every frame
   * by `CameraRig` multi-point & ray line-of-sight obstacle avoidance!
   */
  public sampleTerrainHeight(wx: number, wz: number): number {
    if (!this.cache) this.ensureCacheAround(0)
    if (this.other) return this.evaluateWorldSurface(wx, wz).height
    const proj = this.projectWorldXZToSplineInto(wx, wz, this.tmpProjScratch)
    const absLat = Math.abs(proj.lateralM)
    const clampedLat = clamp(proj.lateralM, -220, 220)
    const lw = sampleLandformWeightsInto(proj.s, clampedLat, this.tmpLandformScratch)
    const corridorBlend = 1.0 - smoothstep(CORRIDOR_BLEND_INNER_M, CORRIDOR_BLEND_OUTER_M, absLat)

    const lift = this.landLift(proj.s, proj.trackElev)
    const macroY = applyRegionPlainMacro(
      evaluateMacroWorldHeight(
        wx,
        wz,
        proj.lateralM,
        proj.trackElev - lift,
        lw,
        proj.isMegaBridge,
        proj.frozenLake,
        proj.viaductFactor,
        softSteppeRidgeWeight(proj.s, clampedLat)
      ),
      proj.s,
      proj.lateralM,
      wx,
      wz
    ) + lift

    if (corridorBlend <= 0.0001) {
      return davisGround(proj.s, proj.lateralM, this.stationHeight(macroY, wx, wz, proj))
    }
    const corridorY = sampleCorridorTerrainHeight(
      proj.s,
      proj.lateralM,
      proj.trackElev,
      proj.viaductFactor,
      proj.stationFactor,
      proj.fjordWeight,
      this.rockBoreFactor(proj.s, proj.tunnelFactor),
      proj.frozenLake,
      trackCrownBelowRail(proj.s), lift
    )
    return davisGround(proj.s, proj.lateralM, this.stationHeight(corridorY * corridorBlend + macroY * (1.0 - corridorBlend), wx, wz, proj))
  }

  /**
   * Authoritative world-space height & biome/landform evaluator at ANY global `(wx, wz)`.
   * Smoothly unites corridor-graded railway terrain (`|lateral| <= 148m`) with continuous
   * 2D world-space macro mountains, valleys, and coastal headlands out to ±3,800m!
   */
  public evaluateWorldSurface(wx: number, wz: number): WorldSurfaceSample {
    const proj = this.projectWorldXZToSpline(wx, wz)
    return this.other ? this.evaluateFork(wx, wz, proj) : this.evaluateSurfaceFromCorridorCoords(wx, wz, proj)
  }

  /** The land between the two legs. It does not depend on the leg of the train. */
  private evaluateFork(wx: number, wz: number, own: ReturnType<UnifiedWorldSurface['projectWorldXZToSpline']>): WorldSurfaceSample {
    const second = this.projectWorldXZToSplineInto(wx, wz, { ...own }, false, this.other!)
    const [west, north] = this.cache!.leg === 'north' ? [second, own] : [own, second]
    const on = (leg: Leg, proj: typeof own) => this.spline.portland!.onLeg(leg, () => this.evaluateSurfaceFromCorridorCoords(wx, wz, proj))
    if (west.s <= this.forkS && north.s <= this.forkS) return { ...on('west', west), leg: this.spline.portland?.atPortlandFork ? 'north' : 'west' }
    const toWest = Math.hypot(wx - west.footX, wz - west.footZ), toNorth = Math.hypot(wx - north.footX, wz - north.footZ)
    const share = smoothstep(-FORK_JOIN, FORK_JOIN, (toNorth - toWest) / (toNorth + toWest + 1e-3))
    if (share === 1) return { ...on('west', west), leg: 'west' }
    if (share === 0) return { ...on('north', north), leg: 'north' }
    const a = on('west', west), b = on('north', north), near = toWest <= toNorth ? a : b
    const mix = (key: 'height' | 'macroY' | 'corridorY' | 'coast' | 'marsh' | 'riverForest' | 'steppe' | 'woodland' | 'mountain') => b[key] + (a[key] - b[key]) * share
    return {
      ...near, leg: near === a ? 'west' : 'north', height: mix('height'), macroY: mix('macroY'), corridorY: mix('corridorY'),
      coast: mix('coast'), marsh: mix('marsh'), riverForest: mix('riverForest'), steppe: mix('steppe'), woodland: mix('woodland'), mountain: mix('mountain')
    }
  }

  /**
   * Direct spline-coordinate evaluation used by Ring 0 corridor vertices so they share the
   * EXACT SAME blended corridor-to-macro formula as `evaluateWorldSurface(wx, wz)`!
   */
  public evaluateCorridorPoint(smp: SplineSample, lateralM: number): WorldSurfaceSample {
    const wx = smp.worldPos.x + smp.flatRight.x * lateralM
    const wz = smp.worldPos.z + smp.flatRight.z * lateralM
    if (this.other && smp.s > this.forkS - FORK_LEAD_M) return this.evaluateWorldSurface(wx, wz)
    return this.evaluateSurfaceFromCorridorCoords(wx, wz, {
      s: smp.s,
      footX: smp.worldPos.x,
      footZ: smp.worldPos.z,
      lateralM,
      trackElev: smp.elevation,
      viaductFactor: smp.viaductFactor,
      isMegaBridge: smp.isMegaBridge,
      stationFactor: smp.stationFactor,
      tunnelFactor: smp.tunnelFactor,
      fjordWeight: smp.fjordWeight,
      frozenLake: smp.frozenLake,
      snowCover: smp.snowCover,
      autumnWeight: smp.autumnWeight
    })
  }

  private evaluateSurfaceFromCorridorCoords(
    wx: number,
    wz: number,
    proj: {
      s: number
      footX: number
      footZ: number
      lateralM: number
      trackElev: number
      viaductFactor: number
      isMegaBridge: boolean
      stationFactor: number
      tunnelFactor: number
      fjordWeight: number
      frozenLake: number
      snowCover: number
      autumnWeight: number
    }
  ): WorldSurfaceSample {
    const absLat = Math.abs(proj.lateralM)
    const clampedLat = clamp(proj.lateralM, -220, 220)
    const lw = sampleLandformWeights(proj.s, clampedLat)
    const corridorBlend = 1.0 - smoothstep(CORRIDOR_BLEND_INNER_M, CORRIDOR_BLEND_OUTER_M, absLat)

    const lift = this.landLift(proj.s, proj.trackElev)
    const macroY = applyRegionPlainMacro(
      evaluateMacroWorldHeight(
        wx,
        wz,
        proj.lateralM,
        proj.trackElev - lift,
        lw,
        proj.isMegaBridge,
        proj.frozenLake,
        proj.viaductFactor,
        softSteppeRidgeWeight(proj.s, clampedLat)
      ),
      proj.s,
      proj.lateralM,
      wx,
      wz
    ) + lift

    let corridorY = macroY
    if (corridorBlend > 0.0001) {
      corridorY = sampleCorridorTerrainHeight(
        proj.s,
        proj.lateralM,
        proj.trackElev,
        proj.viaductFactor,
        proj.stationFactor,
        proj.fjordWeight,
        this.rockBoreFactor(proj.s, proj.tunnelFactor),
        proj.frozenLake,
        trackCrownBelowRail(proj.s), lift
      )
    }

    const height = davisGround(proj.s, proj.lateralM, this.stationHeight(corridorY * corridorBlend + macroY * (1.0 - corridorBlend), wx, wz, proj))
    const town = absLat < 260 ? sampleSettlementDensity(proj.s).density : 0
    const settlementDensity = town + (PAVED - town) * this.pavedShare(wx, wz)

    return {
      height,
      corridorY,
      macroY,
      corridorBlend,
      nearestS: proj.s,
      lateralM: proj.lateralM,
      trackElev: proj.trackElev,
      viaductFactor: proj.viaductFactor,
      isMegaBridge: proj.isMegaBridge,
      stationFactor: proj.stationFactor,
      tunnelFactor: proj.tunnelFactor,
      snowCover: proj.snowCover,
      autumnWeight: proj.autumnWeight,
      fjordWeight: proj.fjordWeight,
      frozenLake: proj.frozenLake,
      woodland: lw.woodland,
      mountain: lw.mountain,
      marsh: lw.marsh,
      riverForest: lw.riverForest,
      steppe: lw.steppe,
      coast: lw.coast,
      settlementDensity
    }
  }

  /**
   * Exact triangle-interpolated height matching a quantized world-space grid of spacing `gridStep`
   * triangulated as `(i0, i2, i1)` and `(i1, i2, i3)` (diagonal from `(1,0)` to `(0,1)`).
   */
  private readonly shoreMemos = new WeakMap<Map<number,number>,Map<number,number>>()
  private shoreHeight(memo?: Map<number,number>): (x:number,z:number)=>number {
    if(!memo)return (x,z)=>this.evaluateWorldSurface(x,z).height
    let known=this.shoreMemos.get(memo)
    if(!known)this.shoreMemos.set(memo,known=new Map())
    const heights=known
    return (x,z)=>{
      const key=(Math.round(x*64)+SHORE_KEY_HALF)*SHORE_KEY_ROW+Math.round(z*64)+SHORE_KEY_HALF
      let y=heights.get(key)
      if(y===undefined)heights.set(key,y=this.evaluateWorldSurface(x,z).height)
      return y
    }
  }
  private readonly terrainMemoVersions = new WeakMap<Map<number,number>,number>()
  private shoreLeaves=shoreLeafCache()
  private shoreTopologyFrame=''
  private syncTerrainMemo(memo?: Map<number,number>): void {
    if(!memo)return
    const version=stationKitTerrainVersion()
    if(this.terrainMemoVersions.get(memo)!==version){memo.clear();this.shoreMemos.get(memo)?.clear();this.terrainMemoVersions.set(memo,version)}
  }

  public sampleGridTriangleHeight(
    wx: number,
    wz: number,
    gridStep: number,
    memo?: Map<number, number>
  ): { y: number; slope: number; dhdx: number; dhdz: number } {
    this.syncTerrainMemo(memo)
    const frame=`${stationKitTerrainVersion()}:${this.spline.getAnchorS()}:${this.spline.getRebaseVersion()}:${this.spline.getFrameVersion()}`
    if(frame!==this.shoreTopologyFrame) {this.shoreLeaves=shoreLeafCache();this.shoreTopologyFrame=frame}
    const shore = hasStationKitTerrainSourceWater() ? stationKitTerrainShore(this.other ? this.evaluateWorldSurface(wx,wz).nearestS : this.projectWorldXZToSpline(wx,wz).s,this.getStopWorldPos()) : null
    const refined = shore && sampleShoreGridTriangle(wx,wz,gridStep,this.shoreHeight(memo),shore.nearBoundary,this.shoreLeaves)
    if (refined) return refined
    const gx = Math.floor(wx / gridStep) * gridStep
    const gz = Math.floor(wz / gridStep) * gridStep
    const u = clamp((wx - gx) / gridStep, 0, 1)
    const v = clamp((wz - gz) / gridStep, 0, 1)

    const col = Math.round(gx / gridStep), row = Math.round(gz / gridStep)
    const vertexY = (i: number, j: number): number => {
      const key = (row + j) * GRID_KEY_ROW + col + i
      const hit = memo?.get(key)
      if (hit !== undefined) return hit
      const y = this.evaluateWorldSurface(gx + i * gridStep, gz + j * gridStep).height
      memo?.set(key, y)
      return y
    }

    const y10 = vertexY(1, 0)
    const y01 = vertexY(0, 1)

    if (u + v <= 1.0) {
      const y00 = vertexY(0, 0)
      const dhdx = (y10 - y00) / gridStep
      const dhdz = (y01 - y00) / gridStep
      const y = y00 + (y10 - y00) * u + (y01 - y00) * v
      return { y, slope: Math.hypot(dhdx, dhdz), dhdx, dhdz }
    } else {
      const y11 = vertexY(1, 1)
      const dhdx = (y11 - y01) / gridStep
      const dhdz = (y11 - y10) / gridStep
      const y = y11 + (y01 - y11) * (1.0 - u) + (y10 - y11) * (1.0 - v)
      return { y, slope: Math.hypot(dhdx, dhdz), dhdx, dhdz }
    }
  }

  /**
   * Exact Ring 0 spline-aligned mesh triangle height matching `WorldStreamer.buildTerrainMesh`
   * (rows every `RING0_ROW_STEP_S_M = 6m` along `s`, columns at `TERRAIN_LATERAL_OFFSETS`).
   */
  public sampleRing0TriangleHeight(
    s: number,
    lateralM: number,
    memo?: Map<number, number>,
    leg?: Leg
  ): { y: number; slope: number } {
    this.syncTerrainMemo(memo)
    const route = this.spline.portland
    if (route && leg && s > this.forkS && leg !== route.leg) return route.onLeg(leg, () => this.sampleRing0TriangleHeight(s, lateralM, memo))
    const northKey = route?.leg === 'north' ? NORTH_KEY : 0
    const s0 = Math.floor(s / RING0_ROW_STEP_S_M) * RING0_ROW_STEP_S_M
    const s1 = s0 + RING0_ROW_STEP_S_M
    const v = clamp((s - s0) / RING0_ROW_STEP_S_M, 0, 1)
    const near = this.rowColumns(s0), far = this.rowColumns(s1)
    const column = near === far ? (col: number) => near[col] : (col: number) => near[col] + (far[col] - near[col]) * v
    const lastCol = near.length - 1
    const lat = clamp(lateralM, near[0], near[lastCol])

    let lo = 0
    let hi = lastCol
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1
      if (column(mid) <= lat) lo = mid
      else hi = mid
    }

    const row0 = Math.round(s0 / RING0_ROW_STEP_S_M)
    let smp0: SplineSample | null = null
    let smp1: SplineSample | null = null
    const vertexY = (row: number, col: number): number => {
      const key = row * 256 + col + northKey
      const hit = memo?.get(key)
      if (hit !== undefined) return hit
      const smp = row === row0 ? (smp0 ??= this.spline.sampleCorridor(s0)) : (smp1 ??= this.spline.sampleCorridor(s1))
      const y = this.evaluateCorridorPoint(smp, (row === row0 ? near : far)[col]).height
      memo?.set(key, y)
      return y
    }

    const y10 = vertexY(row0, hi)
    const y01 = vertexY(row0 + 1, lo)
    // The two rows of a cell can stand at different offsets, so each triangle has its own edges.
    const span0 = Math.max(1e-5, near[hi] - near[lo]), u = (lat - near[lo] - (far[lo] - near[lo]) * v) / span0

    if (u + v <= 1.0) {
      const y00 = vertexY(row0, lo)
      const dhdu = (y10 - y00) / span0
      const dhdv = (y01 - y00) / RING0_ROW_STEP_S_M
      return { y: y00 + (y10 - y00) * clamp(u, 0, 1) + (y01 - y00) * v, slope: Math.hypot(dhdu, dhdv) }
    }
    const y11 = vertexY(row0 + 1, hi)
    const span1 = Math.max(1e-5, far[hi] - far[lo]), w = clamp((far[hi] - lat + (near[hi] - far[hi]) * (1 - v)) / span1, 0, 1)
    const dhdu = (y11 - y01) / span1
    const dhdv = (y11 - y10) / RING0_ROW_STEP_S_M
    return { y: y11 + (y01 - y11) * w + (y10 - y11) * (1.0 - v), slope: Math.hypot(dhdu, dhdv) }
  }

  /** Whether the real map has paved city ground here. */
  public paved(wx: number, wz: number): boolean {
    const route = this.spline.portland
    if (!route) return false
    const { x, z } = this.spline.toSurvey(wx, wz)
    return route.paved(x, z)
  }

  /** Share of the trees of the region that stand here. */
  public treeShare(wx: number, wz: number): number {
    const route = this.spline.portland
    if (!route) return 1
    const { x, z } = this.spline.toSurvey(wx, wz)
    return route.treeShare(x, z)
  }

  private pavedShare(wx: number, wz: number): number {
    const route = this.spline.portland
    if (!route) return 0
    const { x, z } = this.spline.toSurvey(wx, wz)
    return route.pavedShare(x, z)
  }

  /** Offsets of the vertices in one row of the corridor mesh. */
  public rowColumns(s: number): readonly number[] {
    return this.spline.portland?.columns(s) ?? TERRAIN_LATERAL_OFFSETS
  }

  /** `nearestS`, moved by `NORTH_S` on the north leg past the switch. */
  public stripKey({ nearestS, leg }: Pick<WorldSurfaceSample, 'nearestS' | 'leg'>): number {
    return leg === 'north' && nearestS > this.forkS ? nearestS + NORTH_S : nearestS
  }

  /** Ends of the strip of land beside the line at a `stripKey`, in the same measure. */
  public stripRange(key: number): readonly [min: number, max: number] {
    const { ring0MinS: min, ring0MaxS: max, forkS, armEndS } = this, range = this.stripScratch
    const north = key > NORTH_S / 2, s = north ? key - NORTH_S : key, shift = north ? NORTH_S : 0
    if (s <= forkS) {
      range[0] = min
      range[1] = Math.max(max, armEndS.west, armEndS.north)
    } else if ((north ? 'north' : 'west') === this.cache?.leg && max > forkS || !this.other) {
      range[0] = min + shift
      range[1] = max + shift
    } else {
      const armEnd = armEndS[north ? 'north' : 'west']
      range[0] = (min < forkS ? min : forkS) + shift
      range[1] = Number.isFinite(armEnd) ? armEnd + shift : range[0]
    }
    return range
  }

  /**
   * Determine which concentric terrain ring renders the visible surface directly underneath `(wx, wz)`,
   * and return the EXACT triangle-interpolated Y & local slope of that rendered mesh!
   */
  public sampleRenderedTerrainHeight(
    wx: number,
    wz: number,
    gridStepOverride?: number
  ): RenderedTerrainSample {
    const surface = this.evaluateWorldSurface(wx, wz)

    if (typeof gridStepOverride === 'number' && gridStepOverride > 0) {
      const tri = this.sampleGridTriangleHeight(wx, wz, gridStepOverride)
      const ring: 0 | 1 | 2 =
        gridStepOverride <= 8 ? 0 : gridStepOverride <= RING1_GRID_STEP_M + 2 ? 1 : 2
      return {
        y: tri.y,
        slope: tri.slope,
        ring,
        inBounds: true,
        surface
      }
    }

    // Ring 0 active footprint (corridor mesh ±220m lateral inside active chunk S-window)
    const stripS = this.stripKey(surface), [stripMin, stripMax] = this.stripRange(stripS)
    const inRing0 =
      Math.abs(surface.lateralM) <= RING0_MAX_LATERAL_M - 4.0 &&
      stripS > stripMin + 4.0 && stripS < stripMax - 4.0

    if (inRing0) {
      const tri0 = this.sampleRing0TriangleHeight(surface.nearestS, surface.lateralM, undefined, surface.leg)
      // At the narrow Ring 0 outer seam (196..216m), clamp to min(Ring 0, Ring 1) so no root can ever hover across the seam
      if (Math.abs(surface.lateralM) >= 196.0) {
        const tri1 = this.sampleGridTriangleHeight(wx, wz, RING1_GRID_STEP_M)
        return {
          y: Math.min(tri0.y, tri1.y),
          slope: Math.max(tri0.slope, tri1.slope),
          ring: 0,
          inBounds: true,
          surface
        }
      }
      return {
        y: tri0.y,
        slope: tri0.slope,
        ring: 0,
        inBounds: true,
        surface
      }
    }

    // Ring 1 active footprint (2,400m x 2,400m grid snapped to 24m step, excluding outer skirt margin)
    const dx1 = Math.abs(wx - this.ring1CenterWX)
    const dz1 = Math.abs(wz - this.ring1CenterWZ)
    if (dx1 <= RING1_HALF_EXTENT_M - RING1_GRID_STEP_M && dz1 <= RING1_HALF_EXTENT_M - RING1_GRID_STEP_M) {
      const tri1 = this.sampleGridTriangleHeight(wx, wz, RING1_GRID_STEP_M)
      return {
        y: tri1.y,
        slope: tri1.slope,
        ring: 1,
        inBounds: true,
        surface
      }
    }

    // Ring 2 active footprint (7,600m x 7,600m macro-mountain grid snapped to 76m step)
    const dx2 = Math.abs(wx - this.ring2CenterWX)
    const dz2 = Math.abs(wz - this.ring2CenterWZ)
    if (dx2 <= RING2_HALF_EXTENT_M - RING2_GRID_STEP_M && dz2 <= RING2_HALF_EXTENT_M - RING2_GRID_STEP_M) {
      const tri2 = this.sampleGridTriangleHeight(wx, wz, RING2_GRID_STEP_M)
      return {
        y: tri2.y,
        slope: tri2.slope,
        ring: 2,
        inBounds: true,
        surface
      }
    }

    // Outside all 3 terrain rings!
    const fallbackTri = this.sampleGridTriangleHeight(wx, wz, RING2_GRID_STEP_M)
    return {
      y: fallbackTri.y,
      slope: fallbackTri.slope,
      ring: -1,
      inBounds: false,
      surface
    }
  }

  /**
   * Helper returning exact spline elevation at `s` for tests/diagnostics.
   */
  public getTrackElevation(s: number): number {
    return evaluateElevation(s)
  }
}

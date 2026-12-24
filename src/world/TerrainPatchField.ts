import { createNoise2D, type NoiseFunction2D } from 'simplex-noise'
import { sampleRegionLandformBias, sampleRegionWeightsOnLeg } from './regions/RegionSampler'
import {
  CORRIDOR_TRANSITION_M,
  GLOBAL_LOOP_LENGTH_M,
  GLOBAL_STATIONS,
  STATION_CORRIDOR_HOLD_M,
  getLegAtDistance,
  getStationIndexById,
  getStationStopS,
  sampleGlobalLocation,
  sceneryS,
  type GlobalStationSpec,
  type LandformId,
  type LandformWeights,
  type SettlementScale,
  type StationTier
} from './GlobalRailNetwork'
import { STATION_DISTRICT_IDS, STATION_KIT_IDS, STATION_KIT_PREVIEW_IDS } from './stations/stationKits'

export const LANDFORM_IDS: readonly LandformId[] = [
  'woodland',
  'mountain',
  'marsh',
  'riverForest',
  'steppe',
  'coast'
] as const

export const LANDFORM_DISPLAY_NAMES: Record<LandformId, string> = {
  woodland: 'Woodland',
  mountain: 'Alpine Mountain',
  marsh: 'Wetland Marsh',
  riverForest: 'Riparian River-Forest',
  steppe: 'Open Steppe',
  coast: 'Coastal Strait'
}

export type SettlementZone = 'wilderness' | 'outskirts' | 'approach' | 'station-core'

export interface SettlementSample {
  density: number // 0..1 smooth progression
  zone: SettlementZone
  scale: SettlementScale
  stationTier: StationTier
  distanceToStationM: number
  nearestStation: GlobalStationSpec
  isWildernessCorridor: boolean
}

export interface StationTierSceneryRadii {
  coreM: number
  approachM: number
  outskirtsM: number
}

export const STATION_TIER_SCENERY_RADII: Record<StationTier, StationTierSceneryRadii> = {
  // Tier 3 Hub: dense city core (0-1.5 km) -> mid-rise suburbs (1.5-4.5 km) -> countryside (> 4.5 km)
  hub: { coreM: 350, approachM: 1500, outskirtsM: 4500 },
  // Tier 2 Regional: town clusters (0-1.1 km) -> town edge (1.1-2.2 km) -> wilderness (> 2.2 km)
  regional: { coreM: 300, approachM: 1100, outskirtsM: 2200 },
  // Tier 1 Halt: compact stop (0-220 m) -> sparse rustic cabins (220-600 m) -> open wilderness (> 600 m)
  halt: { coreM: 220, approachM: 420, outskirtsM: 600 }
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-6, edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

interface NoiseBank {
  seed: number
  nMacro: NoiseFunction2D
  nPatchA: NoiseFunction2D
  nPatchB: NoiseFunction2D
  nSide: NoiseFunction2D
}

function buildNoiseBank(seed: number): NoiseBank {
  const normSeed = (Math.floor(seed) >>> 0) || 1337
  return {
    seed: normSeed,
    nMacro: createNoise2D(mulberry32(normSeed ^ 0x9e3779b9)),
    nPatchA: createNoise2D(mulberry32(normSeed ^ 0x243f6a88)),
    nPatchB: createNoise2D(mulberry32(normSeed ^ 0xb7e15162)),
    nSide: createNoise2D(mulberry32(normSeed ^ 0x85ebca6b))
  }
}

/**
 * Deterministic terrain landform seed shared between offline Pack v2 baking (`bakeGlb.mjs`)
 * and live runtime rendering so baked station streets and live terrain sit on the exact same
 * heightfield. Session randomness is reserved for weather, clouds, and procedural props.
 */
export const DETERMINISTIC_TERRAIN_SEED = 20261213

/** Radius around every kit station within which terrain height stays locked to `DETERMINISTIC_TERRAIN_SEED`. */
export const STATION_KIT_SEED_LOCK_RADIUS_M = 10_500
const STATION_KIT_SEED_BLEND_M = 1_500

let lockedKitStops: number[] | null = null
function getLockedKitStops(): number[] {
  if (!lockedKitStops) {
    const ids = new Set([...STATION_DISTRICT_IDS, ...STATION_KIT_IDS, ...STATION_KIT_PREVIEW_IDS])
    lockedKitStops = []
    for (const id of ids) {
      const idx = getStationIndexById(id)
      if (idx >= 1) lockedKitStops.push(getStationStopS(idx))
    }
  }
  return lockedKitStops
}

/** Returns 1.0 inside any kit station's 10.5 km lock radius, smoothly blending to 0.0 by 12.0 km. */
function kitSeedLockWeight(s: number): number {
  let minD = Infinity
  const stops = getLockedKitStops()
  for (let i = 0; i < stops.length; i++) {
    let d = s - stops[i]
    d -= Math.round(d / GLOBAL_LOOP_LENGTH_M) * GLOBAL_LOOP_LENGTH_M
    const ad = Math.abs(d)
    if (ad < minD) minD = ad
  }
  if (minD <= STATION_KIT_SEED_LOCK_RADIUS_M) return 1
  if (minD >= STATION_KIT_SEED_LOCK_RADIUS_M + STATION_KIT_SEED_BLEND_M) return 0
  return 1 - smoothstep(STATION_KIT_SEED_LOCK_RADIUS_M, STATION_KIT_SEED_LOCK_RADIUS_M + STATION_KIT_SEED_BLEND_M, minD)
}

// Deterministic across live sessions and offline Pack v2 bakes (explicitly overridable via setTerrainSessionSeed for tests).
let activeSessionSeed = DETERMINISTIC_TERRAIN_SEED

let activeNoiseBank: NoiseBank = buildNoiseBank(activeSessionSeed)
const cachedBanks = new Map<number, NoiseBank>([[activeSessionSeed, activeNoiseBank]])
const detScratch: LandformWeights = {
  woodland: 0,
  mountain: 0,
  marsh: 0,
  riverForest: 0,
  steppe: 0,
  coast: 0
}

export function setTerrainSessionSeed(seed: number): number {
  const next = (Math.floor(seed) >>> 0) || 1
  activeSessionSeed = next
  let bank = cachedBanks.get(next)
  if (!bank) {
    bank = buildNoiseBank(next)
    if (cachedBanks.size > 8) cachedBanks.clear()
    cachedBanks.set(next, bank)
  }
  activeNoiseBank = bank
  return next
}

function getNoiseBank(seed?: number): NoiseBank {
  if (typeof seed !== 'number') return activeNoiseBank
  const norm = (Math.floor(seed) >>> 0) || 1
  if (norm === activeNoiseBank.seed) return activeNoiseBank
  let bank = cachedBanks.get(norm)
  if (!bank) {
    bank = buildNoiseBank(norm)
    if (cachedBanks.size > 8) cachedBanks.clear()
    cachedBanks.set(norm, bank)
  }
  return bank
}

/**
 * Continuous C1-smooth multi-patch natural landform composer at ANY `(s, lateralOffset)`:
 * Blends 6 organic landforms (`woodland`, `mountain`, `marsh`, `riverForest`, `steppe`, `coast`)
 * along AND across both sides of the railway track so left & right flanks naturally display
 * complementary geography (e.g., misty marsh/river-forest in the low valley vs craggy forested
 * mountain slope uphill) with zero abrupt seams!
 */
export function sampleLandformWeights(
  s: number,
  lateralOffsetM = 0,
  seed?: number
): LandformWeights {
  const out: LandformWeights = {
    woodland: 0,
    mountain: 0,
    marsh: 0,
    riverForest: 0,
    steppe: 0,
    coast: 0
  }
  return sampleLandformWeightsInto(s, lateralOffsetM, out, seed)
}

const biasScratch = [0, 0, 0, 0, 0, 0]

/**
 * Zero-allocation variant of `sampleLandformWeights` for per-frame camera collision probes.
 */
export function sampleLandformWeightsInto(
  s: number,
  lateralOffsetM: number,
  out: LandformWeights,
  seed?: number
): LandformWeights {
  const { leg, localS } = getLegAtDistance(s)
  const prev = GLOBAL_STATIONS[leg.fromStationIndex].landformAffinity
  const cur = GLOBAL_STATIONS[leg.toStationIndex].landformAffinity

  const holdM = STATION_CORRIDOR_HOLD_M
  const transSpan = Math.min(CORRIDOR_TRANSITION_M, Math.max(1200, leg.lengthM - holdM * 2))

  let bWood = cur.woodland
  let bMtn = cur.mountain
  let bMarsh = cur.marsh
  let bRiver = cur.riverForest
  let bSteppe = cur.steppe
  let bCoast = cur.coast
  if (localS <= holdM) {
    bWood = prev.woodland
    bMtn = prev.mountain
    bMarsh = prev.marsh
    bRiver = prev.riverForest
    bSteppe = prev.steppe
    bCoast = prev.coast
  } else if (localS < holdM + transSpan) {
    const t = smoothstep(holdM, holdM + transSpan, localS)
    bWood = prev.woodland + (cur.woodland - prev.woodland) * t
    bMtn = prev.mountain + (cur.mountain - prev.mountain) * t
    bMarsh = prev.marsh + (cur.marsh - prev.marsh) * t
    bRiver = prev.riverForest + (cur.riverForest - prev.riverForest) * t
    bSteppe = prev.steppe + (cur.steppe - prev.steppe) * t
    bCoast = prev.coast + (cur.coast - prev.coast) * t
  }

  const bias = sampleRegionLandformBias(sampleRegionWeightsOnLeg(leg, localS, lateralOffsetM), biasScratch)
  if (bias) {
    bWood = Math.max(0, bWood + bias[0])
    bMtn = Math.max(0, bMtn + bias[1])
    bMarsh = Math.max(0, bMarsh + bias[2])
    bRiver = Math.max(0, bRiver + bias[3])
    bSteppe = Math.max(0, bSteppe + bias[4])
    bCoast = Math.max(0, bCoast + bias[5])
  }

  // When no explicit seed argument is passed and the session seed differs from the deterministic bake seed,
  // lock terrain landforms inside every station kit's 10.5 km radius (with a 1.5 km C1 blend out to 12.0 km)
  // so baked Pack v2 roads and live terrain remain on the exact same heightfield.
  if (typeof seed !== 'number' && activeNoiseBank.seed !== DETERMINISTIC_TERRAIN_SEED) {
    const lockW = kitSeedLockWeight(s)
    if (lockW >= 1) {
      return sampleLandformWeightsInto(s, lateralOffsetM, out, DETERMINISTIC_TERRAIN_SEED)
    }
    if (lockW > 0) {
      sampleLandformWeightsInto(s, lateralOffsetM, out, activeNoiseBank.seed)
      sampleLandformWeightsInto(s, lateralOffsetM, detScratch, DETERMINISTIC_TERRAIN_SEED)
      const inv = 1 - lockW
      out.woodland = out.woodland * inv + detScratch.woodland * lockW
      out.mountain = out.mountain * inv + detScratch.mountain * lockW
      out.marsh = out.marsh * inv + detScratch.marsh * lockW
      out.riverForest = out.riverForest * inv + detScratch.riverForest * lockW
      out.steppe = out.steppe * inv + detScratch.steppe * lockW
      out.coast = out.coast * inv + detScratch.coast * lockW
      return out
    }
  }

  const bank = getNoiseBank(seed)

  // Low-frequency organic patch noise in longitudinal (s) & cross-track (lateral) space
  const at = sceneryS(s), sx = at * 0.00135
  const lx = lateralOffsetM * 0.0042

  const nA = bank.nMacro(sx, lx) * 0.5 + 0.5 // [0..1]
  const nB = bank.nPatchA(sx * 1.45 + 11.3, lx * 1.25 - 4.7) * 0.5 + 0.5
  const nC = bank.nPatchB(sx * 0.92 - 7.1, lx * 1.65 + 19.4) * 0.5 + 0.5
  const sideBiasNoise = bank.nSide(at * 0.00055, 0.35) // slowly flips valley side over ~1.8 km

  // Lateral valley-vs-highland asymmetry:
  // Smoothly C1-continuous valley-side meandering (zero step jumps!) while coastal legs stay anchored seaward (-lateralM).
  const coastAnchor = smoothstep(0.18, 0.35, bCoast)
  const smoothSideSign = -1.0 + 2.0 * smoothstep(-0.42, -0.08, -sideBiasNoise)
  const valleySign = smoothSideSign * (1.0 - coastAnchor) + -1.0 * coastAnchor
  const valleyCoord = lateralOffsetM * valleySign // > 0 on the low valley/water side
  const valleyFactor = smoothstep(-28, 48, valleyCoord) // 0 on uphill flank -> 1 on valley flank
  const uplandFactor = 1.0 - valleyFactor

  // Organic patch modulations (keeping corridor character legible while introducing rich local pockets!)
  const wWoodland = Math.max(
    0.005,
    bWood * (0.62 + nA * 0.82) + uplandFactor * 0.08 * nB
  )
  const wMountain = Math.max(
    0.005,
    bMtn * (0.58 + (1.0 - nA) * 0.78 + uplandFactor * 0.45) +
      uplandFactor * 0.10 * smoothstep(0.35, 0.85, nC)
  )
  const wMarsh = Math.max(
    0.0,
    bMarsh * (0.45 + nB * 0.95 + valleyFactor * 0.65) +
      (bMarsh > 0.04 ? valleyFactor * 0.14 * smoothstep(0.45, 0.88, nB) : 0.0)
  )
  const wRiverForest = Math.max(
    0.0,
    bRiver * (0.48 + nC * 0.92 + valleyFactor * 0.58) +
      (bRiver > 0.06 ? valleyFactor * 0.12 * smoothstep(0.42, 0.86, nC) : 0.0)
  )
  const wSteppe = Math.max(
    0.0,
    bSteppe * (0.58 + (1.0 - nB) * 0.86)
  )
  const wCoast = Math.max(
    0.0,
    bCoast * (0.35 + valleyFactor * 1.15 + nA * 0.30)
  )

  // Mild power sharpening keeps patches visually distinct while strictly C1-smooth everywhere
  const p = 1.32
  const rWood = Math.pow(wWoodland, p)
  const rMtn = Math.pow(wMountain, p)
  const rMarsh = Math.pow(wMarsh, p)
  const rRiver = Math.pow(wRiverForest, p)
  const rSteppe = Math.pow(wSteppe, p)
  const rCoast = Math.pow(wCoast, p)

  const sum = Math.max(1e-6, rWood + rMtn + rMarsh + rRiver + rSteppe + rCoast)
  out.woodland = rWood / sum
  out.mountain = rMtn / sum
  out.marsh = rMarsh / sum
  out.riverForest = rRiver / sum
  out.steppe = rSteppe / sum
  out.coast = rCoast / sum
  return out
}

/**
 * Station-Tier-Adaptive Distance-to-Station Settlement Progression:
 * - `hub` (Tier 3): dense urban core (0-1.5 km) -> mid-rise suburbs (1.5-4.5 km) -> open countryside (> 4.5 km)
 * - `regional` (Tier 2): Nordic/regional town (0-1.1 km) -> town edge (1.1-2.2 km) -> wilderness (> 2.2 km)
 * - `halt` (Tier 1): compact alpine/boreal stop (0-220 m) -> sparse cabins (220-600 m) -> wilderness (> 600 m)
 */
export function sampleSettlementDensity(s: number): SettlementSample {
  const loc = sampleGlobalLocation(s)
  const d = loc.distToNearestStation
  const tier = loc.stationTier
  const isWildernessCorridor = loc.legKind === 'wilderness-overland'

  // On uninhabited overland wilderness corridors (Kolyma/Chukotka & Yukon–BC Coastal Rockies),
  // strictly enforce settlementDensity === 0 across the entire wilderness corridor (zero towns/suburbs)!
  if (isWildernessCorridor) {
    return {
      density: 0,
      zone: 'wilderness',
      scale: loc.settlementScale,
      stationTier: tier,
      distanceToStationM: d,
      nearestStation: loc.nearestStation,
      isWildernessCorridor: true
    }
  }

  const radii = STATION_TIER_SCENERY_RADII[tier]

  if (d > radii.outskirtsM) {
    return {
      density: 0,
      zone: 'wilderness',
      scale: loc.settlementScale,
      stationTier: tier,
      distanceToStationM: d,
      nearestStation: loc.nearestStation,
      isWildernessCorridor
    }
  }
  if (d > radii.approachM) {
    const t = 1.0 - smoothstep(radii.approachM, radii.outskirtsM, d)
    const maxOutskirtsDensity = tier === 'halt' ? 0.18 : 0.35
    return {
      density: t * maxOutskirtsDensity,
      zone: 'outskirts',
      scale: loc.settlementScale,
      stationTier: tier,
      distanceToStationM: d,
      nearestStation: loc.nearestStation,
      isWildernessCorridor
    }
  }
  if (d > radii.coreM) {
    const t = 1.0 - smoothstep(radii.coreM, radii.approachM, d)
    const minApproachDensity = tier === 'halt' ? 0.18 : 0.35
    const maxApproachDensity = tier === 'halt' ? 0.55 : 1.0
    return {
      density: minApproachDensity + t * (maxApproachDensity - minApproachDensity),
      zone: 'approach',
      scale: loc.settlementScale,
      stationTier: tier,
      distanceToStationM: d,
      nearestStation: loc.nearestStation,
      isWildernessCorridor
    }
  }
  return {
    density: 1.0,
    zone: 'station-core',
    scale: loc.settlementScale,
    stationTier: tier,
    distanceToStationM: d,
    nearestStation: loc.nearestStation,
    isWildernessCorridor
  }
}

/**
 * Format top 1–2 active landforms at the train's position into an editorial HUD whisper
 * (e.g. `Wetland Marsh · Riparian River-Forest` or `Alpine Mountain · Woodland`).
 */
export function formatActiveLandformLabel(weights: LandformWeights): string {
  const ranked = LANDFORM_IDS.map((id) => ({ id, w: weights[id] })).sort((a, b) => b.w - a.w)
  const top = ranked[0]
  const second = ranked[1]
  if (second && second.w >= 0.22) {
    return `${LANDFORM_DISPLAY_NAMES[top.id]} · ${LANDFORM_DISPLAY_NAMES[second.id]}`
  }
  return LANDFORM_DISPLAY_NAMES[top.id]
}

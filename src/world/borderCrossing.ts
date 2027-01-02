import {
  GLOBAL_LEGS,
  GLOBAL_LOOP_LENGTH_M,
  GLOBAL_STATIONS,
  countryAtS as networkCountryAtS,
  getLegAtDistance
} from './GlobalRailNetwork'
import { DAVIS_BORDER } from './polar/davisDesign'

export type BorderCrossingStyle =
  | 'forest-slash'
  | 'open-rail'
  | 'river-bridge'
  | 'subsea-tunnel'

export type BorderCrossingPhase = 'none' | 'approach' | 'neutral' | 'recover'

export const DEFAULT_BORDER_TARGET_KMH = 45
export const MIN_BORDER_TARGET_KMH = 40
export const MAX_BORDER_TARGET_KMH = 50
export const DEFAULT_BORDER_APPROACH_LEAD_M = 1800
export const DEFAULT_BORDER_NEUTRAL_HALF_SPAN_M = 120
export const DEFAULT_BORDER_RECOVER_SPAN_M = 600
export const DEFAULT_BORDER_DECEL_MPS2 = 0.42
export const DEFAULT_SLASH_HALF_WIDTH_M = 11
export const DEFAULT_SLASH_ANGLE_RAD = 0.14
export const DEFAULT_SLASH_REACH_M = 320

export interface BorderCrossingSpec {
  readonly id: string
  readonly fromStationId: string
  readonly toStationId: string
  readonly legIndex: number
  readonly fromCountry: string
  readonly toCountry: string
  /** Exact metres from `leg.startS` where the physical border line lies. */
  readonly borderLocalS: number
  /** First-lap world arc-length `leg.startS + borderLocalS`. */
  readonly borderS: number
  readonly style: BorderCrossingStyle
  /** Target speed through the neutral section in km/h (valid range [40, 50], default 45). */
  readonly targetSpeedKmh: number
  /** Smooth deceleration lead distance (m) prior to neutral-section entry (default 1800). */
  readonly approachLeadM: number
  /** Half-width of the dead neutral section `[-neutralHalfSpanM, +neutralHalfSpanM]` around `borderS` (default 120). */
  readonly neutralHalfSpanM: number
  /** Whether this crossing enforces a VCB-open neutral section & slowdown (false for UK domestic Scotland–England). */
  readonly neutralSection: boolean
  /** Forest slash clearing parameters (populated for `'forest-slash'`, `0` otherwise). */
  readonly slashHalfWidthM: number
  readonly slashAngleRad: number
  readonly slashReachM: number
}

export interface BorderCrossingSample {
  /** Active crossing spec for the current leg, or `null` if the leg is domestic. */
  crossing: BorderCrossingSpec | null
  /** Phase relative to the border crossing in the direction of travel (`heading`). */
  phase: BorderCrossingPhase
  /**
   * Signed metres from the train to `borderS` along the direction of travel:
   * - positive: border is ahead of the train
   * - `0`: train is directly on the border
   * - negative: train has passed the border
   */
  distanceToBorderM: number
  /** Speed cap in km/h (`Infinity` when outside the approach/neutral zone or `neutralSection === false`). */
  speedCapKmh: number
  /** True strictly inside the dead neutral section `|distanceToBorderM| <= neutralHalfSpanM` (when `neutralSection` is true). */
  inNeutralSection: boolean
  /** Target power factor (`1` normal, `0` inside neutral section). */
  powerFactor: number
  /** Country strictly snapped to `borderS` (`fromCountry` before `borderLocalS`, `toCountry` at/after `borderLocalS`). */
  activeCountry: string
}

interface BorderPairOverride {
  transit?: { country: string; exitLocalS: number; exitId: string }
  id?: string
  style?: BorderCrossingStyle
  borderLocalS?: number
  targetSpeedKmh?: number
  approachLeadM?: number
  neutralHalfSpanM?: number
  neutralSection?: boolean
  slashHalfWidthM?: number
  slashAngleRad?: number
  slashReachM?: number
}

/**
 * Optional per-pair overrides keyed by `${fromStationId}->${toStationId}`.
 * The lazy registry resolves these after the network has been built.
 */
const BORDER_PAIR_OVERRIDES: Readonly<Record<string, BorderPairOverride>> = {
  // Rhine centreline at Buchs, then 8,963 m through Liechtenstein (see REFERENCES.md).
  // One game neutral section at the change of signal family. ÖBB continues through Schaanwald.
  'sargans->innsbruck-hbf': {
    style: 'river-bridge',
    borderLocalS: 16_562,
    transit: { country: 'Liechtenstein', exitLocalS: 25_525, exitId: 'li-at-schaanwald' }
  },
  'jackman-me->saint-georges-qc': {
    id: 'us-ca-maine-quebec',
    style: 'forest-slash',
    // Surveyed Armstrong–Jackman 45.805°N Maine–Quebec boundary, ~8.3 km past the Boundary Mountains tunnel portal (17,345 m)
    borderLocalS: 25_675,
    slashHalfWidthM: DEFAULT_SLASH_HALF_WIDTH_M,
    slashAngleRad: DEFAULT_SLASH_ANGLE_RAD,
    slashReachM: DEFAULT_SLASH_REACH_M
  },
  'tok-junction-halt->haines-junction-halt': {
    id: 'us-ca-alaska-yukon',
    style: 'forest-slash',
    slashHalfWidthM: DEFAULT_SLASH_HALF_WIDTH_M,
    slashAngleRad: DEFAULT_SLASH_ANGLE_RAD,
    slashReachM: DEFAULT_SLASH_REACH_M
  },
  'vancouver-pacific->bellingham': {
    id: 'ca-us-bc-washington',
    style: 'forest-slash',
    slashHalfWidthM: DEFAULT_SLASH_HALF_WIDTH_M,
    slashAngleRad: DEFAULT_SLASH_ANGLE_RAD,
    slashReachM: DEFAULT_SLASH_REACH_M
  },
  'fuyuan->khabarovsk-1': {
    id: 'cn-ru-amur-bridge',
    style: 'river-bridge'
  },
  'edinburgh-waverley->newcastle': {
    id: 'uk-scotland-england',
    style: 'open-rail',
    neutralSection: false
  },
  'london-st-pancras->calais-frethun': {
    id: 'uk-fr-channel-tunnel',
    style: 'subsea-tunnel'
  },
  'qikiqtarjuaq->sisimiut': {
    style: 'subsea-tunnel',
    borderLocalS: DAVIS_BORDER
  },
  'hofn->torshavn': {
    id: 'is-fo-iceland-faroe-ridge',
    style: 'subsea-tunnel'
  },
  'torshavn->lerwick': {
    id: 'fo-uk-wyville-thomson',
    style: 'subsea-tunnel'
  }
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v
}

/**
 * Pure single-source-of-truth resolver for the exact leg-local `borderLocalS` (m from `leg.startS`).
 * For a transit leg this is the first border.
 */
export function resolveBorderLocalS(
  fromStationId: string,
  toStationId: string,
  legLengthM: number,
  viaductRangeInLeg?: readonly [number, number],
  tunnelRangeInLeg?: readonly [number, number] | null,
  legKind?: string
): number {
  const pairKey = `${fromStationId}->${toStationId}`
  const ov = BORDER_PAIR_OVERRIDES[pairKey]
  const minMargin = Math.min(2500, legLengthM * 0.2)
  if (ov?.borderLocalS !== undefined) {
    return clamp(ov.borderLocalS, minMargin, legLengthM - minMargin)
  }
  if (ov?.style === 'river-bridge' && viaductRangeInLeg) {
    const [v0, v1] = viaductRangeInLeg
    if (v1 > v0 && v0 >= minMargin && v1 <= legLengthM - minMargin) {
      return (v0 + v1) * 0.5
    }
  }
  if ((ov?.style === 'subsea-tunnel' || legKind === 'subsea-tunnel') && tunnelRangeInLeg) {
    const [t0, t1] = tunnelRangeInLeg
    if (t1 > t0 && t0 >= minMargin && t1 <= legLengthM - minMargin) {
      return (t0 + t1) * 0.5
    }
  }
  return legLengthM * 0.5
}

interface BorderRegistryCache {
  readonly list: readonly BorderCrossingSpec[]
  readonly byLegIndex: readonly (readonly BorderCrossingSpec[] | null)[]
  readonly byId: ReadonlyMap<string, BorderCrossingSpec>
  readonly byPairKey: ReadonlyMap<string, BorderCrossingSpec>
  readonly maxSlashReachM: number
}

let cachedRegistry: BorderRegistryCache | null = null

function ensureRegistry(): BorderRegistryCache {
  if (cachedRegistry) return cachedRegistry

  const list: BorderCrossingSpec[] = []
  const byLegIndex: (BorderCrossingSpec[] | null)[] = new Array(GLOBAL_LEGS.length).fill(null)
  const byId = new Map<string, BorderCrossingSpec>()
  const byPairKey = new Map<string, BorderCrossingSpec>()
  let maxSlashReachM = 0

  for (const leg of GLOBAL_LEGS) {
    const fromSt = GLOBAL_STATIONS[leg.fromStationIndex]
    const toSt = GLOBAL_STATIONS[leg.toStationIndex]
    if (!fromSt || !toSt || fromSt.country === toSt.country) continue

    const pairKey = `${fromSt.id}->${toSt.id}`
    const ov = BORDER_PAIR_OVERRIDES[pairKey]
    const style: BorderCrossingStyle =
      ov?.style ?? (leg.legKind === 'subsea-tunnel' ? 'subsea-tunnel' : 'open-rail')
    const borderLocalS = resolveBorderLocalS(
      fromSt.id,
      toSt.id,
      leg.lengthM,
      leg.viaductRangeInLeg,
      leg.tunnelRangeInLeg,
      leg.legKind
    )
    const isSlash = style === 'forest-slash'
    const slashHalfWidthM = isSlash ? (ov?.slashHalfWidthM ?? DEFAULT_SLASH_HALF_WIDTH_M) : 0
    const slashAngleRad = isSlash ? (ov?.slashAngleRad ?? DEFAULT_SLASH_ANGLE_RAD) : 0
    const slashReachM = isSlash ? (ov?.slashReachM ?? DEFAULT_SLASH_REACH_M) : 0
    if (slashReachM > maxSlashReachM) maxSlashReachM = slashReachM

    const spec: BorderCrossingSpec = {
      id: ov?.id ?? `${fromSt.id}--${toSt.id}`,
      fromStationId: fromSt.id,
      toStationId: toSt.id,
      legIndex: leg.index,
      fromCountry: fromSt.country,
      toCountry: ov?.transit?.country ?? toSt.country,
      borderLocalS,
      borderS: leg.startS + borderLocalS,
      style,
      targetSpeedKmh: clamp(
        ov?.targetSpeedKmh ?? DEFAULT_BORDER_TARGET_KMH,
        MIN_BORDER_TARGET_KMH,
        MAX_BORDER_TARGET_KMH
      ),
      approachLeadM: Math.max(0, ov?.approachLeadM ?? DEFAULT_BORDER_APPROACH_LEAD_M),
      neutralHalfSpanM: Math.max(0, ov?.neutralHalfSpanM ?? DEFAULT_BORDER_NEUTRAL_HALF_SPAN_M),
      neutralSection: ov?.neutralSection ?? true,
      slashHalfWidthM,
      slashAngleRad,
      slashReachM
    }

    const borders = [spec]
    if (ov?.transit) {
      const { country, exitLocalS, exitId } = ov.transit
      borders.push({
        ...spec, id: exitId, fromCountry: country, toCountry: toSt.country,
        borderLocalS: exitLocalS, borderS: leg.startS + exitLocalS,
        style: 'open-rail', neutralSection: false
      })
    }
    list.push(...borders)
    byLegIndex[leg.index] = borders
    for (const border of borders) byId.set(border.id, border)
    byPairKey.set(pairKey, spec)
  }

  cachedRegistry = { list, byLegIndex, byId, byPairKey, maxSlashReachM }
  return cachedRegistry
}

/** Returns all auto-derived cross-country border crossings along the global loop. */
export function getBorderCrossings(): readonly BorderCrossingSpec[] {
  return ensureRegistry().list
}

/** Look up a border crossing by semantic `id` (e.g. `'us-ca-maine-quebec'`) or `'fromStationId->toStationId'`. */
export function getBorderCrossingById(id: string): BorderCrossingSpec | undefined {
  const reg = ensureRegistry()
  return reg.byId.get(id) ?? reg.byPairKey.get(id)
}

/** Nearest crossing in either heading, or the first if no position is supplied. */
export function getBorderCrossingForLeg(legIndex: number, localS = 0): BorderCrossingSpec | null {
  const borders = ensureRegistry().byLegIndex[legIndex]
  if (!borders) return null
  let nearest = borders[0]
  for (let i = 1; i < borders.length; i++) {
    if (Math.abs(borders[i].borderLocalS - localS) < Math.abs(nearest.borderLocalS - localS)) nearest = borders[i]
  }
  return nearest
}

/**
 * Returns every border crossing whose lap-adjusted `borderS` lies within `[startS, endS]`.
 * Pass an optional `out` array to reuse storage with zero heap allocations.
 */
export function borderCrossingsInRange(
  startS: number,
  endS: number,
  out: BorderCrossingSpec[] = []
): BorderCrossingSpec[] {
  out.length = 0
  if (!Number.isFinite(startS) || !Number.isFinite(endS)) return out
  const lo = Math.min(startS, endS)
  const hi = Math.max(startS, endS)
  const reg = ensureRegistry()
  const lapStart = Math.floor(lo / GLOBAL_LOOP_LENGTH_M)
  const lapEnd = Math.floor(hi / GLOBAL_LOOP_LENGTH_M)

  for (const spec of reg.list) {
    let matched = false
    for (let lap = lapStart; lap <= lapEnd; lap++) {
      const worldBorderS = lap * GLOBAL_LOOP_LENGTH_M + spec.borderS
      if (worldBorderS >= lo && worldBorderS <= hi) {
        matched = true
        break
      }
    }
    if (matched) out.push(spec)
  }
  return out
}

/** Allocates a reusable `BorderCrossingSample` scratch struct for zero-GC runtime queries. */
export function createBorderCrossingSample(): BorderCrossingSample {
  return {
    crossing: null,
    phase: 'none',
    distanceToBorderM: Infinity,
    speedCapKmh: Infinity,
    inNeutralSection: false,
    powerFactor: 1,
    activeCountry: GLOBAL_STATIONS[0]?.country ?? 'Switzerland'
  }
}

/**
 * Country strictly snapped to `borderS` on international legs (single source of truth
 * shared with `GlobalRailNetwork.sampleGlobalLocation`).
 */
export function countryAtS(s: number): string {
  return networkCountryAtS(s)
}

/**
 * Zero-GC runtime border crossing query at continuous world arc-length `s` and travel direction `heading`.
 * Populates and returns `out` (allocating a fresh object only if `out` is omitted).
 */
export function sampleBorderCrossingAtS(
  s: number,
  heading: 1 | -1 = 1,
  out?: BorderCrossingSample
): BorderCrossingSample {
  const dst = out ?? createBorderCrossingSample()
  const { leg, localS } = getLegAtDistance(s)
  const spec = getBorderCrossingForLeg(leg.index, localS)

  if (!spec) {
    dst.crossing = null
    dst.phase = 'none'
    dst.distanceToBorderM = Infinity
    dst.speedCapKmh = Infinity
    dst.inNeutralSection = false
    dst.powerFactor = 1
    dst.activeCountry = GLOBAL_STATIONS[leg.fromStationIndex].country
    return dst
  }

  const deltaS = spec.borderLocalS - localS
  const distAhead = heading >= 0 ? deltaS : -deltaS
  const activeCountry = localS < spec.borderLocalS ? spec.fromCountry : spec.toCountry

  dst.crossing = spec
  dst.distanceToBorderM = distAhead
  dst.activeCountry = activeCountry

  if (!spec.neutralSection) {
    dst.phase = 'none'
    dst.speedCapKmh = Infinity
    dst.inNeutralSection = false
    dst.powerFactor = 1
    return dst
  }

  const halfSpan = spec.neutralHalfSpanM
  const approachOuter = halfSpan + spec.approachLeadM

  if (distAhead <= halfSpan && distAhead >= -halfSpan) {
    dst.phase = 'neutral'
    dst.speedCapKmh = spec.targetSpeedKmh
    dst.inNeutralSection = true
    dst.powerFactor = 0
  } else if (distAhead > halfSpan && distAhead <= approachOuter) {
    const vBorderMs = spec.targetSpeedKmh / 3.6
    const rampDist = Math.max(0, distAhead - halfSpan)
    const capMs = Math.sqrt(vBorderMs * vBorderMs + 2 * DEFAULT_BORDER_DECEL_MPS2 * rampDist)
    dst.phase = 'approach'
    dst.speedCapKmh = capMs * 3.6
    dst.inNeutralSection = false
    dst.powerFactor = 1
  } else if (distAhead < -halfSpan && distAhead >= -(halfSpan + DEFAULT_BORDER_RECOVER_SPAN_M)) {
    dst.phase = 'recover'
    dst.speedCapKmh = Infinity
    dst.inNeutralSection = false
    dst.powerFactor = 1
  } else {
    dst.phase = 'none'
    dst.speedCapKmh = Infinity
    dst.inNeutralSection = false
    dst.powerFactor = 1
  }

  return dst
}

/**
 * Returns true if a tree/prop at `(s, lateralM)` lies inside a `'forest-slash'` international boundary vista
 * (`|s - (borderS + lateralM * tan(slashAngleRad))| < slashHalfWidthM`, `|lateralM| <= slashReachM`).
 */
export function isInsideBorderSlash(s: number, lateralM: number): boolean {
  if (!Number.isFinite(s) || !Number.isFinite(lateralM)) return false
  const reg = ensureRegistry()
  const absLat = Math.abs(lateralM)
  if (absLat > reg.maxSlashReachM) return false

  const { leg, localS } = getLegAtDistance(s)
  const spec = getBorderCrossingForLeg(leg.index, localS)
  if (!spec || spec.style !== 'forest-slash' || spec.slashHalfWidthM <= 0) return false
  if (absLat > spec.slashReachM) return false

  const slashCenterLocalS = spec.borderLocalS + lateralM * Math.tan(spec.slashAngleRad)
  return Math.abs(localS - slashCenterLocalS) < spec.slashHalfWidthM
}

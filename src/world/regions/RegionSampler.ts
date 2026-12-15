import { GLOBAL_LEGS, GLOBAL_STATIONS, getLegAtDistance, type GlobalLegSpec } from '../GlobalRailNetwork'
import type { TreeSpeciesId } from '../FoliageLibrary'
import { REGION_REGISTRY } from './RegionRegistry'
import {
  BASE_GROUND_PALETTE,
  PALETTE_CHANNELS,
  REGION_IDS,
  type FieldPattern,
  type GroundPalette,
  type PaletteChannel,
  type RegionId
} from './RegionSpec'

export const REGION_BLEND_BAND_M = 25_000
export const REGION_BLEND_LEG_FRACTION = 0.4
export const STATION_REGION_HOLD_M = 4_500
const LATERAL_WARP_FRACTION = 0.08

export interface RegionWeights {
  a: RegionId
  b: RegionId
  /** Weight of `b`; `a` takes `1 - weightB`. */
  weightB: number
  hard: boolean
}

export interface RegionBorder {
  legIndex: number
  from: RegionId
  to: RegionId
  hard: boolean
  /** Absolute route distances of the blend band (equal for a hard border). */
  startS: number
  endS: number
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-6, edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

function hardSplitLocalS(leg: GlobalLegSpec): number | null {
  if (leg.legKind !== 'subsea-tunnel' || !leg.tunnelRangeInLeg) return null
  return (leg.tunnelRangeInLeg[0] + leg.tunnelRangeInLeg[1]) * 0.5
}

/** Blend band in leg-local metres, `[lo, hi]`, for a soft border. */
export function regionBlendBand(leg: GlobalLegSpec, lateral = 0): [number, number] {
  const len = leg.lengthM
  const width = Math.min(REGION_BLEND_BAND_M, len * REGION_BLEND_LEG_FRACTION)
  const warp = Math.sin(lateral * 0.0021 + leg.index * 1.7) * width * LATERAL_WARP_FRACTION
  const centre = len * 0.5 + warp
  const lo = Math.max(STATION_REGION_HOLD_M, centre - width * 0.5)
  const hi = Math.min(len - STATION_REGION_HOLD_M, centre + width * 0.5)
  return hi > lo ? [lo, hi] : [len * 0.5 - 1, len * 0.5 + 1]
}

export function sampleRegionWeightsOnLeg(leg: GlobalLegSpec, localS: number, lateral = 0): RegionWeights {
  const a = GLOBAL_STATIONS[leg.fromStationIndex].region
  const b = GLOBAL_STATIONS[leg.toStationIndex].region
  if (a === b) return { a, b, weightB: 0, hard: false }
  const split = hardSplitLocalS(leg)
  if (split !== null) return { a, b, weightB: localS >= split ? 1 : 0, hard: true }
  const [lo, hi] = regionBlendBand(leg, lateral)
  return { a, b, weightB: smoothstep(lo, hi, localS), hard: false }
}

/** Region weights at route distance `s` and lateral offset (metres, + = right of track). */
export function sampleRegionWeights(s: number, lateral = 0): RegionWeights {
  const { leg, localS } = getLegAtDistance(s)
  return sampleRegionWeightsOnLeg(leg, localS, lateral)
}

export function regionWeightOf(w: RegionWeights, id: RegionId): number {
  if (w.a === w.b) return w.a === id ? 1 : 0
  return (w.a === id ? 1 - w.weightB : 0) + (w.b === id ? w.weightB : 0)
}

export function dominantRegion(w: RegionWeights): RegionId {
  return w.weightB >= 0.5 ? w.b : w.a
}

/** Seeded discrete pick: a placement takes `b` when its `u < weightB`. */
export function pickRegion(w: RegionWeights, u: number): RegionId {
  return u < w.weightB ? w.b : w.a
}

/** Deterministic `u` in [0, 1) for a placement at world `(x, z)`. */
export function regionPlacementU(seed: number, x: number, z: number, salt = 0): number {
  let h = (seed ^ 0x9e3779b9) >>> 0
  h = Math.imul(h ^ Math.round(x * 4), 0x85ebca6b) >>> 0
  h = Math.imul(h ^ (h >>> 13) ^ Math.round(z * 4), 0xc2b2ae35) >>> 0
  h = Math.imul(h ^ (h >>> 16) ^ salt, 0x27d4eb2f) >>> 0
  h ^= h >>> 15
  return (h >>> 0) / 4294967296
}

export function listRegionBorders(): RegionBorder[] {
  const out: RegionBorder[] = []
  for (const leg of GLOBAL_LEGS) {
    const from = GLOBAL_STATIONS[leg.fromStationIndex].region
    const to = GLOBAL_STATIONS[leg.toStationIndex].region
    if (from === to) continue
    const split = hardSplitLocalS(leg)
    const [lo, hi] = split !== null ? [split, split] : regionBlendBand(leg)
    out.push({ legIndex: leg.index, from, to, hard: split !== null, startS: leg.startS + lo, endS: leg.startS + hi })
  }
  return out
}

/** Station numbers per region as contiguous runs, merged across the loop seam (e.g. alps `1-4, 190`). */
export function getRegionStationRuns(): Record<RegionId, [number, number][]> {
  const runs = Object.fromEntries(REGION_IDS.map((id) => [id, [] as [number, number][]])) as Record<
    RegionId,
    [number, number][]
  >
  for (const st of GLOBAL_STATIONS) {
    const list = runs[st.region]
    const last = list[list.length - 1]
    if (last && last[1] === st.stationNumber - 1) last[1] = st.stationNumber
    else list.push([st.stationNumber, st.stationNumber])
  }
  return runs
}

export type PaletteTint = Record<PaletteChannel, [number, number, number]>

function hexToLinear(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  const lin = (c: number) => {
    const v = c / 255
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)
  }
  return [lin((n >> 16) & 255), lin((n >> 8) & 255), lin(n & 255)]
}

const BASE_LINEAR = Object.fromEntries(
  PALETTE_CHANNELS.map((c) => [c, hexToLinear(BASE_GROUND_PALETTE[c])])
) as PaletteTint

export function paletteTint(palette: GroundPalette): PaletteTint {
  const out = {} as PaletteTint
  for (const c of PALETTE_CHANNELS) {
    const lin = hexToLinear(palette[c])
    const base = BASE_LINEAR[c]
    out[c] = [lin[0] / base[0], lin[1] / base[1], lin[2] / base[2]]
  }
  return out
}

const REGION_TINTS = Object.fromEntries(
  REGION_IDS.map((id) => [id, paletteTint(REGION_REGISTRY[id].groundPalette)])
) as Record<RegionId, PaletteTint>

/** Linear-space palette tint at the given weights; `[1, 1, 1]` per channel for the current look. */
export function sampleRegionPaletteTint(w: RegionWeights, out: PaletteTint): PaletteTint {
  const ta = REGION_TINTS[w.a]
  const tb = REGION_TINTS[w.b]
  const t = w.a === w.b ? 0 : w.weightB
  for (const c of PALETTE_CHANNELS) {
    const o = out[c]
    for (let i = 0; i < 3; i++) o[i] = ta[c][i] + (tb[c][i] - ta[c][i]) * t
  }
  return out
}

export function createPaletteTint(): PaletteTint {
  return { grass: [1, 1, 1], soil: [1, 1, 1], rock: [1, 1, 1], foliage: [1, 1, 1] }
}

const LANDFORM_KEYS = ['woodland', 'mountain', 'marsh', 'riverForest', 'steppe', 'coast'] as const

const REGION_LANDFORM_BIAS = Object.fromEntries(
  REGION_IDS.map((id) => {
    const bias = REGION_REGISTRY[id].landformBias
    const has = LANDFORM_KEYS.some((k) => (bias[k] ?? 0) !== 0)
    return [id, has ? LANDFORM_KEYS.map((k) => bias[k] ?? 0) : null]
  })
) as Record<RegionId, number[] | null>

/** Landform bias at the given weights in `LANDFORM_KEYS` order, or null when neither region has one. */
export function sampleRegionLandformBias(w: RegionWeights, out: number[]): number[] | null {
  const ba = REGION_LANDFORM_BIAS[w.a]
  const bb = w.a === w.b ? null : REGION_LANDFORM_BIAS[w.b]
  if (!ba && !bb) return null
  const t = w.a === w.b ? 0 : w.weightB
  for (let i = 0; i < LANDFORM_KEYS.length; i++) out[i] = (ba ? ba[i] : 0) * (1 - t) + (bb ? bb[i] : 0) * t
  return out
}

/** Blend of a numeric region field at the given weights. */
export function sampleRegionScalar(w: RegionWeights, key: 'plainFlatten' | 'treeDensityScale' | 'rockDensityScale'): number {
  const va = REGION_REGISTRY[w.a][key]
  if (w.a === w.b) return va
  const vb = REGION_REGISTRY[w.b][key]
  return va + (vb - va) * w.weightB
}

/** Weight of a field pattern at the given weights. */
export function regionFieldWeight(w: RegionWeights, pattern: FieldPattern): number {
  const a = REGION_REGISTRY[w.a].fieldPattern === pattern ? 1 : 0
  if (w.a === w.b) return a
  const b = REGION_REGISTRY[w.b].fieldPattern === pattern ? 1 : 0
  return a + (b - a) * w.weightB
}

/** True when a region with non-zero weight lists `species` in its tree mix (the whole blend band counts). */
export function regionGrowsSpecies(w: RegionWeights, species: TreeSpeciesId): boolean {
  const has = (id: RegionId): boolean => REGION_REGISTRY[id].treeMix?.some(([sp]) => sp === species) ?? false
  if (w.a === w.b) return has(w.a)
  return (w.weightB < 1 && has(w.a)) || (w.weightB > 0 && has(w.b))
}

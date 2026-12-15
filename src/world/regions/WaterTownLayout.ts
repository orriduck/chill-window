/**
 * Jiangnan water-town layout (docs/LANDSCAPE_PLAN.md phase 1, docs/landscape/jiangnan/README.md).
 *
 * Towns are placed in track coordinates: route distance `s` and signed lateral offset (metres, + = right
 * of the track). Each slot of track on each side may hold one town: a main canal parallel to the track,
 * sometimes a side canal leading away from it, and houses on both banks facing the water. Track
 * coordinates keep the layout the same for every rider and independent of the floating world frame.
 * The terrain (canal carving), the forest (no trees in towns) and the lazily loaded house kit all read
 * this one layout. Callers gate it on the region plain weight with `townIsActive`.
 */

import { regionPlainFlatten } from './RegionPlain'

export const TOWN_SLOT_M = 520
const TOWN_SHARE = 0.55
const TOWN_JITTER_M = 90
export const CANAL_HALF_WIDTH_M = 4.6
export const QUAY_WIDTH_M = 2.4
/** A town is built when the region plain weight at its canal centre is at least this. */
export const TOWN_MIN_FLATTEN = 0.5
const LANE_EVERY = 5

export type HouseVariant = 0 | 1 | 2

/** Width (along the bank) and depth of each house variant in metres. */
export const HOUSE_SIZES: readonly { w: number; d: number }[] = [
  { w: 6.2, d: 8 },
  { w: 4.6, d: 7 },
  { w: 8.2, d: 9.4 }
]

const MAX_ROWS_DEPTH_M = CANAL_HALF_WIDTH_M + QUAY_WIDTH_M + 9.4 + 1.5 + 8

export interface TownSite {
  key: string
  /** Route distance of the canal centre. */
  s0: number
  /** Signed lateral offset of the canal centreline. */
  lat0: number
  /** 1 = right of the track, -1 = left. */
  side: 1 | -1
  halfLengthM: number
  /** Side canal leaving the main canal away from the track at `s0 + sideU`; 0 length = none. */
  sideU: number
  sideLengthM: number
  seed: number
}

/** A house in track coordinates; `facing` is the lateral direction (+1/-1) its front (+Z local) looks toward. */
export interface HouseSlot {
  s: number
  lat: number
  facing: 1 | -1
  variant: HouseVariant
  row: 0 | 1
  hash: number
}

export interface QuaySlot {
  s: number
  lat: number
  /** `along` = parallel to the track, `across` = perpendicular. */
  dir: 'along' | 'across'
  halfLengthM: number
}

function fract(v: number): number {
  return v - Math.floor(v)
}

function hash2(a: number, b: number, salt: number): number {
  return fract(Math.sin(a * 127.1 + b * 311.7 + salt * 74.7) * 43758.5453)
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

/** The town of track slot `k` on `side`, or `null` (regions not applied). */
export function townSiteAt(k: number, side: 1 | -1): TownSite | null {
  if (hash2(k, side, 1) >= TOWN_SHARE) return null
  const halfLengthM = 70 + hash2(k, side, 4) * 80
  const hasSide = hash2(k, side, 6) < 0.55
  return {
    key: `${k}:${side}`,
    s0: (k + 0.5) * TOWN_SLOT_M + (hash2(k, side, 2) - 0.5) * 2 * TOWN_JITTER_M,
    lat0: side * (95 + Math.pow(hash2(k, side, 3), 1.4) * 330),
    side,
    halfLengthM,
    sideU: (hash2(k, side, 7) - 0.5) * halfLengthM,
    sideLengthM: hasSide ? 40 + hash2(k, side, 8) * 50 : 0,
    seed: Math.floor(hash2(k, side, 9) * 1e6)
  }
}

/** Whether the town is built: the region plain covers its canal centre. */
export function townIsActive(t: TownSite): boolean {
  return regionPlainFlatten(t.s0, t.lat0) >= TOWN_MIN_FLATTEN
}

function townsAround(s: number, lat: number): TownSite[] {
  const side: 1 | -1 = lat >= 0 ? 1 : -1
  const k = Math.floor(s / TOWN_SLOT_M)
  const out: TownSite[] = []
  for (let i = k - 1; i <= k + 1; i++) {
    const t = townSiteAt(i, side)
    if (t) out.push(t)
  }
  return out
}

/** Across-canal offset, positive away from the track. */
function across(t: TownSite, lat: number): number {
  return (lat - t.lat0) * t.side
}

function canalMaskOf(t: TownSite, s: number, lat: number): number {
  const du = s - t.s0
  const dv = across(t, lat)
  const main =
    (1 - smoothstep(CANAL_HALF_WIDTH_M - 1, CANAL_HALF_WIDTH_M + 1, Math.abs(dv))) *
    (1 - smoothstep(t.halfLengthM - 2, t.halfLengthM + 2, Math.abs(du)))
  if (t.sideLengthM <= 0) return main
  const w = CANAL_HALF_WIDTH_M * 0.8
  const side =
    (1 - smoothstep(w - 1, w + 1, Math.abs(du - t.sideU))) * smoothstep(-2, 2, dv) * (1 - smoothstep(t.sideLengthM - 2, t.sideLengthM + 2, dv))
  return Math.max(main, side)
}

/** 1 inside a town canal (water), 0 on land. Ignores regions; the caller scales it by the plain weight. */
export function townCanalMask(s: number, lat: number): number {
  let m = 0
  for (const t of townsAround(s, lat)) m = Math.max(m, canalMaskOf(t, s, lat))
  return m
}

/** True inside the footprint of a built town (canals, quays, both house rows). Trees and props keep out. */
export function insideActiveTown(s: number, lat: number, marginM = 4): boolean {
  for (const t of townsAround(s, lat)) {
    const du = s - t.s0
    const dv = across(t, lat)
    const inMain = Math.abs(du) <= t.halfLengthM + marginM && Math.abs(dv) <= MAX_ROWS_DEPTH_M + marginM
    const inSide =
      t.sideLengthM > 0 &&
      Math.abs(du - t.sideU) <= CANAL_HALF_WIDTH_M + QUAY_WIDTH_M + marginM &&
      dv >= 0 &&
      dv <= t.sideLengthM + marginM
    if ((inMain || inSide) && townIsActive(t)) return true
  }
  return false
}

/** Towns whose canal centre lies within `rangeM` of route distance `s` (both sides, before gating). */
export function townsNearS(s: number, rangeM: number): TownSite[] {
  const out: TownSite[] = []
  const k0 = Math.floor((s - rangeM) / TOWN_SLOT_M) - 1
  const k1 = Math.floor((s + rangeM) / TOWN_SLOT_M) + 1
  for (let k = k0; k <= k1; k++) {
    for (const side of [-1, 1] as const) {
      const t = townSiteAt(k, side)
      if (t && Math.abs(t.s0 - s) <= rangeM) out.push(t)
    }
  }
  return out
}

/** Every house slot of a town (before terrain gating). */
export function townHouseSlots(t: TownSite): HouseSlot[] {
  const out: HouseSlot[] = []
  let n = 0
  const sideHalf = CANAL_HALF_WIDTH_M * 0.8 + QUAY_WIDTH_M
  for (const bank of [-1, 1] as const) {
    let u = -t.halfLengthM + 4
    let k = 0
    while (u < t.halfLengthM - 4) {
      const h = hash2(t.seed + n, bank, 11)
      n++
      const variant: HouseVariant = h < 0.42 ? 0 : h < 0.72 ? 1 : 2
      const { w, d } = HOUSE_SIZES[variant]
      const cu = u + w * 0.5
      if (cu + w * 0.5 > t.halfLengthM - 4) break
      k++
      const blockedBySide = t.sideLengthM > 0 && bank === 1 && Math.abs(cu - t.sideU) < sideHalf + w * 0.5 + 0.5
      const lane = k % LANE_EVERY === 0
      if (!blockedBySide && !lane) {
        const facing = (-bank * t.side) as 1 | -1
        const v = bank * (CANAL_HALF_WIDTH_M + QUAY_WIDTH_M + d * 0.5)
        out.push({ s: t.s0 + cu, lat: t.lat0 + v * t.side, facing, variant, row: 0, hash: h })
        const h2 = hash2(t.seed + n, bank, 13)
        if (h2 < 0.55) {
          const backVariant = (h2 < 0.3 ? 1 : 0) as HouseVariant
          const v2 = bank * (CANAL_HALF_WIDTH_M + QUAY_WIDTH_M + d + 1.5 + HOUSE_SIZES[backVariant].d * 0.5)
          out.push({ s: t.s0 + cu + (h2 - 0.27) * 2, lat: t.lat0 + v2 * t.side, facing, variant: backVariant, row: 1, hash: h2 })
        }
      }
      u += w + (lane ? 5.5 : 0.3 + hash2(t.seed + n, bank, 12) * 1.4)
    }
  }
  return out
}

/** Quay walls along both banks of each canal. */
export function townQuays(t: TownSite): QuaySlot[] {
  const out: QuaySlot[] = []
  for (const bank of [-1, 1]) out.push({ s: t.s0, lat: t.lat0 + bank * CANAL_HALF_WIDTH_M * t.side, dir: 'along', halfLengthM: t.halfLengthM })
  if (t.sideLengthM > 0) {
    const start = CANAL_HALF_WIDTH_M + QUAY_WIDTH_M
    const mid = t.lat0 + t.side * (start + t.sideLengthM) * 0.5
    for (const bank of [-1, 1]) {
      out.push({ s: t.s0 + t.sideU + bank * CANAL_HALF_WIDTH_M * 0.8, lat: mid, dir: 'across', halfLengthM: (t.sideLengthM - start) * 0.5 })
    }
  }
  return out
}

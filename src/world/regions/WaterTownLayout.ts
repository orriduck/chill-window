/**
 * Jiangnan water-town layout (docs/LANDSCAPE_PLAN.md phase 1, docs/landscape/jiangnan/README.md).
 *
 * Towns are placed in track coordinates: route distance `s` and signed lateral offset (metres, + = right
 * of the track). Each slot of track on each side may hold one town: a main canal parallel to the track,
 * sometimes a side canal leading away from it, and houses on both banks facing the water. Track
 * coordinates keep the layout the same for every rider and independent of the floating world frame.
 * The forest (no trees in towns) and the lazily loaded kit (houses, quays, bridges and the canal water,
 * which the corridor terrain columns are too coarse to carve) both read this one layout. Callers gate it on the region plain weight with `townIsActive`.
 */

import { sceneryShift } from '../GlobalRailNetwork'
import { regionPlainFlatten } from './RegionPlain'

export const TOWN_SLOT_M = 520
const TOWN_SHARE = 0.55
const TOWN_JITTER_M = 90
export const CANAL_HALF_WIDTH_M = 4.6
export const QUAY_WIDTH_M = 2.4
/** A town is built when the region plain weight at its canal centre is at least this. */
export const TOWN_MIN_FLATTEN = 0.5
const LANE_EVERY = 5
const SIDE_ROW_HALF_M = CANAL_HALF_WIDTH_M * 0.8 + QUAY_WIDTH_M + 0.6 + 9.4

export type HouseVariant = 0 | 1 | 2

/** Width (along the bank) and depth of each house variant in metres. */
export const HOUSE_SIZES: readonly { w: number; d: number }[] = [
  { w: 6.2, d: 8 },
  { w: 4.6, d: 7 },
  { w: 8.2, d: 9.4 }
]

const MAX_ROWS_DEPTH_M = CANAL_HALF_WIDTH_M + QUAY_WIDTH_M + 2.2 + 9.4 + 1.5 + 9.4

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
  /** Meander of the main canal: lateral amplitude (m), wavenumber (rad/m) and phase. */
  meanderA: number
  meanderK: number
  meanderPh: number
  /** Along-canal offsets of the stone arch footbridges. */
  bridgeUs: number[]
  /** The bank nearer the track is an open stone towpath, so riders see the water and the far-bank fronts. */
  openNearBank: boolean
  seed: number
}

/** A house in track coordinates. Its front (+Z local) faces `dirS` along the track plus `dirLat` across it. */
export interface HouseSlot {
  s: number
  lat: number
  dirS: number
  dirLat: number
  variant: HouseVariant
  row: 0 | 1
  hash: number
}

export interface QuaySlot {
  s: number
  lat: number
  /** `along` = parallel to the track, `across` = perpendicular. */
  dir: 'along' | 'across'
  /** Lateral drift per metre of route along the wall (canal meander). */
  slope: number
  halfLengthM: number
}

/** A stone arch footbridge across the main canal; it spans along `slope`'s normal. */
export interface BridgeSlot {
  s: number
  lat: number
  slope: number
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

/** The town of track slot `k` on `side`, or `null` (regions not applied). `shiftM`: `sceneryShift` there. */
export function townSiteAt(k: number, side: 1 | -1, shiftM = 0): TownSite | null {
  if (hash2(k, side, 1) >= TOWN_SHARE) return null
  const halfLengthM = 70 + hash2(k, side, 4) * 80
  const hasSide = hash2(k, side, 6) < 0.55
  const bridgeUs = [(hash2(k, side, 14) - 0.5) * (halfLengthM - 30)]
  if (halfLengthM > 105) bridgeUs.push(bridgeUs[0] + (bridgeUs[0] > 0 ? -1 : 1) * (45 + hash2(k, side, 15) * 30))
  return {
    key: `${k}:${side}`,
    s0: shiftM + (k + 0.5) * TOWN_SLOT_M + (hash2(k, side, 2) - 0.5) * 2 * TOWN_JITTER_M,
    lat0: side * (95 + Math.pow(hash2(k, side, 3), 1.4) * 330),
    side,
    halfLengthM,
    sideU: (hash2(k, side, 7) - 0.5) * halfLengthM,
    sideLengthM: hasSide ? 40 + hash2(k, side, 8) * 50 : 0,
    meanderA: 2.5 + hash2(k, side, 16) * 4,
    meanderK: (Math.PI * 2) / (110 + hash2(k, side, 17) * 120),
    meanderPh: hash2(k, side, 18) * Math.PI * 2,
    bridgeUs,
    openNearBank: hash2(k, side, 20) < 0.55,
    seed: Math.floor(hash2(k, side, 9) * 1e6)
  }
}

/** Whether the town is built: the region plain covers its canal centre. */
export function townIsActive(t: TownSite): boolean {
  return regionPlainFlatten(t.s0, t.lat0) >= TOWN_MIN_FLATTEN
}

function townsAround(s: number, lat: number): TownSite[] {
  const side: 1 | -1 = lat >= 0 ? 1 : -1
  const shift = sceneryShift(s), k = Math.floor((s - shift) / TOWN_SLOT_M)
  const out: TownSite[] = []
  for (let i = k - 1; i <= k + 1; i++) {
    const t = townSiteAt(i, side, shift)
    if (t) out.push(t)
  }
  return out
}

/** Meander offset of the main canal centre at along-canal offset `du`, positive away from the track. */
function meander(t: TownSite, du: number): number {
  return t.meanderA * Math.sin(du * t.meanderK + t.meanderPh)
}

/** Lateral drift of the canal per metre of route at `du` (signed lateral, + = right of the track). */
export function townCanalSlope(t: TownSite, du: number): number {
  return t.side * t.meanderA * t.meanderK * Math.cos(du * t.meanderK + t.meanderPh)
}

/** Across-canal offset from the meandering centreline, positive away from the track. */
function across(t: TownSite, s: number, lat: number): number {
  return (lat - t.lat0) * t.side - meander(t, s - t.s0)
}

/** Signed lateral offset of a point `v` metres across the canal (away from the track) at along-canal offset `du`. */
export function townLatAt(t: TownSite, du: number, v: number): number {
  return t.lat0 + (meander(t, du) + v) * t.side
}

function canalMaskOf(t: TownSite, s: number, lat: number): number {
  const du = s - t.s0
  const dv = across(t, s, lat)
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
    const dv = across(t, s, lat)
    const inMain = Math.abs(du) <= t.halfLengthM + marginM && Math.abs(dv) <= MAX_ROWS_DEPTH_M + marginM
    const inSide =
      t.sideLengthM > 0 &&
      Math.abs(du - t.sideU) <= SIDE_ROW_HALF_M + marginM &&
      dv >= 0 &&
      dv <= t.sideLengthM + marginM
    if ((inMain || inSide) && townIsActive(t)) return true
  }
  return false
}

/** Towns whose canal centre lies within `rangeM` of route distance `s` (both sides, before gating). */
export function townsNearS(s: number, rangeM: number): TownSite[] {
  const out: TownSite[] = []
  const shift = sceneryShift(s), k0 = Math.floor((s - shift - rangeM) / TOWN_SLOT_M) - 1
  const k1 = Math.floor((s - shift + rangeM) / TOWN_SLOT_M) + 1
  for (let k = k0; k <= k1; k++) {
    for (const side of [-1, 1] as const) {
      const t = townSiteAt(k, side, shift)
      if (t && Math.abs(t.s0 - s) <= rangeM) out.push(t)
    }
  }
  return out
}

function nearBridge(t: TownSite, u: number, halfW: number): boolean {
  return t.bridgeUs.some((b) => Math.abs(u - b) < BRIDGE_HALF_WIDTH_M + 1 + halfW)
}

const BRIDGE_HALF_WIDTH_M = 1.7

/** Every house slot of a town (before terrain gating). Rows follow the meandering canal with a staggered setback. */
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
      const variant: HouseVariant = h < 0.36 ? 0 : h < 0.6 ? 1 : 2
      const { w, d } = HOUSE_SIZES[variant]
      const cu = u + w * 0.5
      if (cu + w * 0.5 > t.halfLengthM - 4) break
      k++
      const blockedBySide = t.sideLengthM > 0 && bank === 1 && Math.abs(cu - t.sideU) < SIDE_ROW_HALF_M + w * 0.5 + 0.5
      const lane = k % LANE_EVERY === 0
      const open = t.openNearBank && bank === -1
      if (!open && !blockedBySide && !lane && !nearBridge(t, cu, w * 0.5)) {
        const facing = (-bank * t.side) as 1 | -1
        const slope = townCanalSlope(t, cu)
        const setback = hash2(t.seed + n, bank, 19) * 2.2
        const v = bank * (CANAL_HALF_WIDTH_M + QUAY_WIDTH_M + setback + d * 0.5)
        out.push({ s: t.s0 + cu, lat: townLatAt(t, cu, v), dirS: -slope * facing, dirLat: facing, variant, row: 0, hash: h })
        const h2 = hash2(t.seed + n, bank, 13)
        if (h2 < 0.6) {
          const backVariant = (h2 < 0.22 ? 1 : h2 < 0.42 ? 2 : 0) as HouseVariant
          const v2 = bank * (CANAL_HALF_WIDTH_M + QUAY_WIDTH_M + setback + d + 1.5 + HOUSE_SIZES[backVariant].d * 0.5)
          const bu = cu + (h2 - 0.3) * 2
          out.push({ s: t.s0 + bu, lat: townLatAt(t, bu, v2), dirS: -slope * facing, dirLat: facing, variant: backVariant, row: 1, hash: h2 })
        }
      }
      u += w + (lane ? 5.5 : 0.3 + hash2(t.seed + n, bank, 12) * 1.4)
    }
  }
  if (t.sideLengthM > 0) {
    for (const bank of [-1, 1] as const) {
      let v = CANAL_HALF_WIDTH_M + QUAY_WIDTH_M + 1
      while (v < t.sideLengthM - 3) {
        const h = hash2(t.seed + n, bank, 21)
        n++
        const variant: HouseVariant = h < 0.5 ? 2 : 0
        const { w, d } = HOUSE_SIZES[variant]
        const cv = v + w * 0.5
        if (cv + w * 0.5 > t.sideLengthM - 2) break
        const du = t.sideU + bank * (sideHalf + 0.6 + d * 0.5)
        out.push({ s: t.s0 + du, lat: townLatAt(t, t.sideU, cv), dirS: -bank, dirLat: 0, variant, row: 0, hash: h })
        v += w + 0.4 + hash2(t.seed + n, bank, 22) * 1.2
      }
    }
  }
  return out
}

const QUAY_SEGMENT_M = 12

/** Quay walls along both banks of each canal; the main canal walls are split into short segments that follow its meander. */
export function townQuays(t: TownSite): QuaySlot[] {
  const out: QuaySlot[] = []
  const segs = Math.max(1, Math.round((t.halfLengthM * 2) / QUAY_SEGMENT_M))
  const segLen = (t.halfLengthM * 2) / segs
  for (const bank of [-1, 1]) {
    for (let i = 0; i < segs; i++) {
      const du = -t.halfLengthM + (i + 0.5) * segLen
      out.push({ s: t.s0 + du, lat: townLatAt(t, du, bank * CANAL_HALF_WIDTH_M), dir: 'along', slope: townCanalSlope(t, du), halfLengthM: segLen * 0.5 + 0.35 })
    }
  }
  if (t.sideLengthM > 0) {
    const start = CANAL_HALF_WIDTH_M + QUAY_WIDTH_M
    const mid = townLatAt(t, t.sideU, (start + t.sideLengthM) * 0.5)
    for (const bank of [-1, 1]) {
      out.push({ s: t.s0 + t.sideU + bank * CANAL_HALF_WIDTH_M * 0.8, lat: mid, dir: 'across', slope: 0, halfLengthM: (t.sideLengthM - start) * 0.5 })
    }
  }
  return out
}

/** Stone arch footbridges of a town, skipping any that would land on the side canal. */
export function townBridges(t: TownSite): BridgeSlot[] {
  const out: BridgeSlot[] = []
  for (const u of t.bridgeUs) {
    if (Math.abs(u) > t.halfLengthM - 8) continue
    if (t.sideLengthM > 0 && Math.abs(u - t.sideU) < CANAL_HALF_WIDTH_M + QUAY_WIDTH_M + 4) continue
    out.push({ s: t.s0 + u, lat: townLatAt(t, u, 0), slope: townCanalSlope(t, u) })
  }
  return out
}

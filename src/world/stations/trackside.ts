/**
 * Ground beside a surveyed line (`trackside` of the terrain file, tools/station-refs/trackside.py). Distances along it are
 * metres past the fold of a reversing station, or metres along from the stop of a through station (negative on the arrival side).
 */
export type GroundWindow = readonly [from: number, to: number, minRight?: number, maxRight?: number]

export interface TracksideJson {
  startM: number
  stepM: number
  offsets: number[]
  unitM: number
  /** Streets and streams under the line: [start, end] past the fold and their ground over the rail. */
  openings?: readonly (readonly [number, number, number])[]
  /** Not measured: the yard of a through station that has data on both sides. */
  gap?: readonly [number, number]
  /** Individually measured open-line windows; the rows between them have no survey. */
  windows?: readonly GroundWindow[]
  /** Metres to full use of the measured ground at its start or at the gap, where the ground on both sides is level. */
  fadeM?: number
  /** Metres past the last offset over which the measured ground gives way. */
  sideFadeM?: number
  viaduct?: ViaductJson
  /** Rivers in the station frame, as rows of [along, left, half width in m, water level over the terrain datum in dm]. */
  rivers?: readonly (readonly (readonly [number, number, number, number])[])[]
  /** Ground cut away over a side track (tools/station-packs/trackCuts.mjs): rows of [along, left in dm, ground under the ballast over the stop rail in cm]. */
  cuts?: readonly (readonly (readonly [number, number, number])[])[]
  /** Surveyed floors of roads and rails under side spans, in the same units as cuts. */
  passageCuts?: TracksideJson['cuts']
  /** Allow the coarse ground mesh to reach the floor at both abutments of narrow crossings. */
  openingMarginM?: number
  /** Slab thickness below the ballast on the short footway bridges. */
  openingSlabM?: number
}

/** A long bridge of the line. The deck edges are the outer tracks, to each side of the line in decimetres, every `stepM`. */
export interface ViaductJson {
  fromM: number
  toM: number
  left: readonly number[]
  right: readonly number[]
  /** Streets under it and the banks of a river, along the line. */
  streets: readonly number[]
  /** Extra passages and estimated arch limits in place of the default street width. */
  archOpenings?: readonly (readonly [number, number])[]
  streetOpenings?: Readonly<Record<number, readonly [number, number]>>
  river?: readonly [number, number]
}

export interface Trackside extends TracksideJson {
  /** Rows along the line; each row holds the left offsets, then the right ones, over the surveyed rail in `unitM`. */
  h: Int8Array | Int16Array
  rows: number
}

/** The ground under an opening is level across the bridge, then runs into the measured ground. */
const OPENING_HALF_M = 11.5
const OPENING_OUTER_M = 18

/** Full use of the surveyed ground, in metres past the fold and to the side of the line. */
const FADE_IN_M = 300
const FADE_OUT_M = 400
const SIDE_FADE_M = 45
/** Nothing rises above the bed this close to the line. The second track lies on the right; a single track in a cut has its wall there. */
const BED_LEFT_M = 7.5
const BED_BESIDE_SECOND_M = 7.3
const BED_SINGLE_M = 4.1
const PAIR_M = 4.2
const bedRightM = (secondTrackM: number) => secondTrackM >= PAIR_M ? secondTrackM + BED_BESIDE_SECOND_M : BED_SINGLE_M + (PAIR_M + BED_BESIDE_SECOND_M - BED_SINGLE_M) * (secondTrackM / PAIR_M)
const BED_BELOW_RAIL_M = 0.4
const COVER_M = 0.9
/** The fill over a bore is level this far from its middle, which lies between the two tracks, then falls to the ground. */
const COVER_LEVEL_M = 7
/** Farther in, the level part is this much wider on each side. */
const COVER_WIDER_M = 2
const COVER_MIDDLE_M = 2.1
const COVER_GRADE = 0.6

export const COVER_CEILING_M = 6.3

export function makeTrackside(meta: TracksideJson, h: Int8Array): Trackside {
  const rows = h.length / (2 * meta.offsets.length)
  if (!Number.isInteger(rows)) throw new Error(`trackside: ${h.length} heights do not fill rows of ${2 * meta.offsets.length}`)
  const cuts = meta.passageCuts ? [...(meta.cuts ?? []), ...meta.passageCuts] : meta.cuts
  return { startM: meta.startM, stepM: meta.stepM, offsets: meta.offsets, unitM: meta.unitM, ...(meta.openings ? { openings: meta.openings, openingMarginM: meta.openingMarginM, openingSlabM: meta.openingSlabM } : {}), ...(meta.passageCuts ? { passageCuts: meta.passageCuts } : {}), ...(meta.gap ? { gap: meta.gap } : {}), ...(meta.fadeM ? { fadeM: meta.fadeM } : {}), ...(meta.viaduct ? { viaduct: meta.viaduct } : {}), ...(meta.rivers ? { rivers: meta.rivers } : {}), ...(cuts ? { cuts } : {}), h, rows }
}

export function tracksideFromJson(json: TracksideJson & { h: string }): Trackside {
  return makeTrackside(json, Int8Array.from(atob(json.h), (c) => c.charCodeAt(0)))
}

const GROUND_FADE_M = 200
const GROUND_SIDE_FADE_M = 120

/** Open-line ground: fine signed 16-bit samples when requested, otherwise the compact curved byte encoding. */
export function groundOfLine(g: { startM: number; stepM: number; offsets: readonly number[]; unitsM: readonly number[]; curve: number; h: string; heightUnitM?: number; windows?: readonly GroundWindow[] }): Trackside {
  if (g.heightUnitM !== undefined) {
    const bytes = Uint8Array.from(atob(g.h), (c) => c.charCodeAt(0)), view = new DataView(bytes.buffer)
    const h = Int16Array.from({ length: bytes.length / 2 }, (_, i) => view.getInt16(i * 2, true))
    return { startM: g.startM, stepM: g.stepM, offsets: [...g.offsets], unitM: g.heightUnitM, fadeM: GROUND_FADE_M, sideFadeM: GROUND_SIDE_FADE_M, windows: g.windows, h, rows: h.length / (2 * g.offsets.length) }
  }
  const codes = Int8Array.from(atob(g.h), (c) => c.charCodeAt(0)), n = g.offsets.length
  return { startM: g.startM, stepM: g.stepM, offsets: [...g.offsets], unitM: 0.01, fadeM: GROUND_FADE_M, sideFadeM: GROUND_SIDE_FADE_M, windows: g.windows, h: Int16Array.from(codes, (v, i) => Math.round(v * (1 + Math.abs(v) / g.curve) * g.unitsM[i % n] * 100)), rows: codes.length / (2 * n) }
}

/** Ground over the surveyed rail, `lateralM` to the right of the line. */
export function tracksideHeight(t: Trackside, pastFoldM: number, lateralM: number): number {
  const n = t.offsets.length
  const lat = Math.min(t.offsets[n - 1], Math.max(t.offsets[0], Math.abs(lateralM)))
  let k = 0
  while (k < n - 2 && lat > t.offsets[k + 1]) k++
  const u = (lat - t.offsets[k]) / (t.offsets[k + 1] - t.offsets[k])
  const r = Math.min(t.rows - 1.001, Math.max(0, (pastFoldM - t.startM) / t.stepM))
  const r0 = Math.floor(r), v = r - r0
  const at = (row: number, c: number) => t.h[(row * 2 + (lateralM > 0 ? 1 : 0)) * n + c] * t.unitM
  return (at(r0, k) * (1 - u) + at(r0, k + 1) * u) * (1 - v) + (at(r0 + 1, k) * (1 - u) + at(r0 + 1, k + 1) * u) * v
}

/** The measured ground over the rail across a bore, where the strip has no gap for the bed. */
export function groundOverBore(t: Trackside, pastFoldM: number, lateralM: number): number {
  const from = t.offsets[0], u = Math.min(1, Math.max(0, (lateralM + from) / (2 * from)))
  if (u <= 0 || u >= 1) return tracksideHeight(t, pastFoldM, lateralM)
  return tracksideHeight(t, pastFoldM, -from) * (1 - u) + tracksideHeight(t, pastFoldM, from) * u
}

/** Ground over the rail under a bridge of the line, or null beside one. */
export function openingDepth(t: Trackside, pastFoldM: number, margin = 0): number | null {
  for (const [a, b, depth] of t.openings ?? []) if (pastFoldM > a - margin && pastFoldM < b + margin) return depth
  return null
}

/** Distance to the nearest opening along the line, 0 in it. */
export function openingAway(t: Trackside, pastFoldM: number): number {
  let best = Infinity
  for (const [a, b] of t.openings ?? []) {
    const d = Math.max(0, a - pastFoldM, pastFoldM - b)
    if (d < best) best = d
  }
  return best
}

const RIVER_BANK_M = 14
const RIVER_DEPTH_M = 1.4

export interface RiverPoint { /** Metres from the water edge, negative in the river. */ edge: number; level: number }
const riverBounds = new WeakMap<object, [number, number, number, number]>()

/** The nearest river within `reachM` of its edge at station coordinates, with the water level over the terrain datum. */
export function riverAt(t: TracksideJson, along: number, left: number, reachM = RIVER_BANK_M): RiverPoint | null {
  let best: RiverPoint | null = null
  for (const river of t.rivers ?? []) {
    let box = riverBounds.get(river)
    if (!box) {
      box = [Infinity, -Infinity, Infinity, -Infinity]
      for (const [a, l, half] of river) box = [Math.min(box[0], a - half), Math.max(box[1], a + half), Math.min(box[2], l - half), Math.max(box[3], l + half)]
      riverBounds.set(river, box)
    }
    if (along < box[0] - reachM || along > box[1] + reachM || left < box[2] - reachM || left > box[3] + reachM) continue
    for (let i = 1; i < river.length; i++) {
      const [a0, l0, h0, y0] = river[i - 1], [a1, l1, h1, y1] = river[i], da = a1 - a0, dl = l1 - l0
      const f = Math.min(1, Math.max(0, ((along - a0) * da + (left - l0) * dl) / Math.max(1e-6, da * da + dl * dl)))
      const edge = Math.hypot(along - a0 - da * f, left - l0 - dl * f) - h0 - (h1 - h0) * f
      if (edge < reachM && (!best || edge < best.edge)) best = { edge, level: (y0 + (y1 - y0) * f) / 10 }
    }
  }
  return best
}

/** Ground cut down to the bed of a river. The measured grid is too wide to hold its banks. */
export function cutRiver(y: number, river: RiverPoint, datumY: number): number {
  const water = datumY + river.level
  if (river.edge <= 0) return Math.min(y, water - RIVER_DEPTH_M * Math.min(1, -river.edge / 6))
  return Math.min(y, water + Math.max(0, y - water) * (river.edge / RIVER_BANK_M))
}

const CUT_FLOOR_M = 3
const CUT_SLOPE = 1.5
// The adjacent terrain columns at the outlying yard passages are 8–15 m apart.
const PASSAGE_FLOOR_M = 7.5
const CUT_REACH_M = 9
const CUT_CELL_M = 50
interface CutBox { floorM: number; reachM: number; cut: NonNullable<TracksideJson['cuts']>[number]; l0: number; l1: number }
const cutCells = new WeakMap<object, Map<number, CutBox[]>>()

/** Ground `y` (over the stop rail) cut down to the side tracks that lie in it. */
export function cutTracks(t: TracksideJson, y: number, along: number, left: number): number {
  if (!t.cuts) return y
  let cells = cutCells.get(t.cuts)
  if (!cells) {
    cutCells.set(t.cuts, cells = new Map())
    for (const cut of t.cuts) {
      let aMin = Infinity, aMax = -Infinity, lMin = Infinity, lMax = -Infinity
      for (let i = 0; i < cut.length; i++) {
        const a = cut[i][0] / 10, l = cut[i][1] / 10
        if (a < aMin) aMin = a
        if (a > aMax) aMax = a
        if (l < lMin) lMin = l
        if (l > lMax) lMax = l
      }
      const floorM = t.passageCuts?.includes(cut) ? PASSAGE_FLOOR_M : CUT_FLOOR_M
      const reachM = CUT_REACH_M + floorM - CUT_FLOOR_M
      const box: CutBox = { cut, floorM, reachM, l0: lMin - reachM, l1: lMax + reachM }
      for (let k = Math.floor((aMin - reachM) / CUT_CELL_M); k <= Math.floor((aMax + reachM) / CUT_CELL_M); k++) cells.set(k, [...(cells.get(k) ?? []), box])
    }
  }
  for (const { cut, floorM, reachM, l0: from, l1: to } of cells.get(Math.floor(along / CUT_CELL_M)) ?? []) {
    if (left < from || left > to) continue
    for (let i = 1; i < cut.length; i++) {
      const [a0, l0, y0] = cut[i - 1], [a1, l1, y1] = cut[i], da = (a1 - a0) / 10, dl = (l1 - l0) / 10, a = along - a0 / 10, l = left - l0 / 10
      const f = Math.min(1, Math.max(0, (a * da + l * dl) / Math.max(1e-6, da * da + dl * dl))), d = Math.hypot(a - da * f, l - dl * f)
      if (d < reachM) y = Math.min(y, (y0 + (y1 - y0) * f) / 100 + Math.max(0, d - floorM) / CUT_SLOPE)
    }
  }
  return y
}

/** The fill over a bore, over its rail. The map has no height for a roof that carries tracks across the line. */
export function coverRoof(lateralM: number, coverM = 0): number {
  return COVER_CEILING_M + COVER_M - Math.max(0, Math.abs(lateralM - COVER_MIDDLE_M) - COVER_LEVEL_M - Math.min(coverM, COVER_WIDER_M)) * COVER_GRADE
}

const endOf = (t: Trackside) => t.startM + (t.rows - 1) * t.stepM

/** The outer tracks on the viaduct in metres to the left and right of the line, or null beside it. */
export function viaductTracks(t: TracksideJson, along: number): [number, number] | null {
  const v = t.viaduct
  if (!v || along < v.fromM || along > v.toM) return null
  const u = Math.min(v.left.length - 1.001, (along - v.fromM) / t.stepM), i = Math.floor(u), f = u - i
  return [(v.left[i] * (1 - f) + v.left[i + 1] * f) / 10, (v.right[i] * (1 - f) + v.right[i + 1] * f) / 10]
}

/** Whether the ground is measured there, at least `marginM` before the end of a measured part. */
export function hasTrackside(t: Trackside, pastFoldM: number, marginM = 0): boolean {
  if (pastFoldM < t.startM || pastFoldM > endOf(t) - marginM) return false
  if (t.windows && !t.windows.some(([a, b]) => pastFoldM >= a && pastFoldM <= b - marginM)) return false
  return !t.gap || pastFoldM <= t.gap[0] - marginM || pastFoldM >= t.gap[1]
}

/** Share of the surveyed ground at a point: 0 at the bed and outside the measured stretch. */
export function tracksideShare(t: Trackside, pastFoldM: number, lateralM: number): number {
  const lat = Math.abs(lateralM), far = t.offsets[t.offsets.length - 1]
  const ease = (x: number) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c) }
  if (!hasTrackside(t, pastFoldM)) return 0
  const window = t.windows?.find(([a, b]) => pastFoldM >= a && pastFoldM <= b)
  const before = t.gap && pastFoldM <= t.gap[0], from = window?.[0] ?? (t.gap && !before ? t.gap[1] : t.startM), to = window?.[1] ?? (before ? t.gap![0] : endOf(t))
  const fadeIn = !before && t.fadeM ? t.fadeM : FADE_IN_M, fadeOut = before && t.fadeM ? t.fadeM : FADE_OUT_M
  const side = window?.[2] !== undefined && window[3] !== undefined
    ? ease(Math.min(lateralM - window[2], window[3] - lateralM) / 20)
    : 1 - ease((lat - far) / (t.sideFadeM ?? SIDE_FADE_M))
  const fade = Math.min(fadeOut, (to - from) / 2)
  return side * ease((pastFoldM - from) / fadeIn) * ease((to - pastFoldM) / (window ? fade : fadeOut))
}

/**
 * Terrain height beside the line. `y` is the height without the survey, `railY` the drawn rail,
 * `surveyRailY` the surveyed one. The ground closes over the bore `coverM` metres inside a covered stretch (0 outside).
 * The fill is narrow at the headwall and wider farther in. `secondTrackM` is the distance to the second track, 0 for a single one.
 */
export function applyTrackside(t: Trackside, y: number, pastFoldM: number, lateralM: number, railY: number, surveyRailY: number, coverM: number, secondTrackM = PAIR_M): number {
  const share = tracksideShare(t, pastFoldM, lateralM)
  if (share <= 0) return y
  const lat = Math.abs(lateralM)
  const ground = surveyRailY + tracksideHeight(t, pastFoldM, lateralM)
  if (t.viaduct && pastFoldM > t.viaduct.fromM && pastFoldM < t.viaduct.toM) return y + (ground - y) * share
  const depth = lat < OPENING_OUTER_M ? openingDepth(t, pastFoldM, t.openingMarginM) : null
  if (depth !== null) {
    const u = Math.max(0, (lat - OPENING_HALF_M) / (OPENING_OUTER_M - OPENING_HALF_M))
    return railY + depth + (ground - railY - depth) * u
  }
  if (coverM > 0) {
    const roof = railY + coverRoof(lateralM, coverM)
    return y + (Math.max(roof, ground) - y) * share
  }
  const bed = lateralM > 0 ? bedRightM(secondTrackM) : BED_LEFT_M
  const level = Math.min(y, railY - BED_BELOW_RAIL_M)
  const open = lat <= t.offsets[0] ? level : lat <= bed ? level + (Math.min(ground, level) - level) * ((lat - t.offsets[0]) / (bed - t.offsets[0])) : ground
  return y + (open - y) * share
}

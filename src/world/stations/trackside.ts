/**
 * Ground beside a surveyed line (`trackside` of the terrain file, tools/station-refs/trackside.py). Distances along it are
 * metres past the fold of a reversing station, or metres along from the stop of a through station (negative on the arrival side).
 */
export interface TracksideJson {
  startM: number
  stepM: number
  offsets: number[]
  unitM: number
  /** Streets and streams under the line: [start, end] past the fold and their ground over the rail. */
  openings?: readonly (readonly [number, number, number])[]
  /** Not measured: the yard of a through station that has data on both sides. */
  gap?: readonly [number, number]
}

export interface Trackside extends TracksideJson {
  /** Rows along the line; each row holds the left offsets, then the right ones, over the surveyed rail in `unitM`. */
  h: Int8Array
  rows: number
}

/** The ground under an opening is level across the bridge, then runs into the measured ground. */
const OPENING_HALF_M = 11.5
const OPENING_OUTER_M = 18

/** Full use of the surveyed ground, in metres past the fold and to the side of the line. */
const FADE_IN_M = 300
const FADE_OUT_M = 400
const SIDE_FADE_M = 45
/** Nothing rises above the bed this close to the line. The second track lies on the right. */
const BED_LEFT_M = 7.5
const BED_RIGHT_M = 11.5
const COVER_M = 0.9

export const COVER_CEILING_M = 6.3

export function makeTrackside(meta: TracksideJson, h: Int8Array): Trackside {
  const rows = h.length / (2 * meta.offsets.length)
  if (!Number.isInteger(rows)) throw new Error(`trackside: ${h.length} heights do not fill rows of ${2 * meta.offsets.length}`)
  return { startM: meta.startM, stepM: meta.stepM, offsets: meta.offsets, unitM: meta.unitM, ...(meta.openings ? { openings: meta.openings } : {}), ...(meta.gap ? { gap: meta.gap } : {}), h, rows }
}

export function tracksideFromJson(json: TracksideJson & { h: string }): Trackside {
  return makeTrackside(json, Int8Array.from(atob(json.h), (c) => c.charCodeAt(0)))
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

/** Ground over the rail under a bridge of the line, or null beside one. */
export function openingDepth(t: Trackside, pastFoldM: number): number | null {
  for (const [a, b, depth] of t.openings ?? []) if (pastFoldM > a && pastFoldM < b) return depth
  return null
}

const endOf = (t: Trackside) => t.startM + (t.rows - 1) * t.stepM

/** Whether the ground is measured there, at least `marginM` before the end of a measured part. */
export function hasTrackside(t: Trackside, pastFoldM: number, marginM = 0): boolean {
  if (pastFoldM < t.startM || pastFoldM > endOf(t) - marginM) return false
  return !t.gap || pastFoldM <= t.gap[0] - marginM || pastFoldM >= t.gap[1]
}

/** Share of the surveyed ground at a point: 0 at the bed and outside the measured stretch. */
export function tracksideShare(t: Trackside, pastFoldM: number, lateralM: number): number {
  const lat = Math.abs(lateralM), far = t.offsets[t.offsets.length - 1]
  const ease = (x: number) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c) }
  if (!hasTrackside(t, pastFoldM)) return 0
  const before = t.gap && pastFoldM <= t.gap[0], from = t.gap && !before ? t.gap[1] : t.startM, to = before ? t.gap![0] : endOf(t)
  return ease((pastFoldM - from) / FADE_IN_M) * ease((to - pastFoldM) / FADE_OUT_M) * (1 - ease((lat - far) / SIDE_FADE_M))
}

/**
 * Terrain height beside the line. `y` is the height without the survey, `railY` the drawn rail,
 * `surveyRailY` the surveyed one. Inside a covered stretch (`cover` 0..1) the ground closes over the bore.
 */
export function applyTrackside(t: Trackside, y: number, pastFoldM: number, lateralM: number, railY: number, surveyRailY: number, cover: number): number {
  const share = tracksideShare(t, pastFoldM, lateralM)
  if (share <= 0) return y
  const lat = Math.abs(lateralM)
  const ground = surveyRailY + tracksideHeight(t, pastFoldM, lateralM)
  const depth = lat < OPENING_OUTER_M ? openingDepth(t, pastFoldM) : null
  if (depth !== null) {
    const u = Math.max(0, (lat - OPENING_HALF_M) / (OPENING_OUTER_M - OPENING_HALF_M))
    return railY + depth + (ground - railY - depth) * u
  }
  const roof = railY + COVER_CEILING_M + COVER_M
  const bed = lateralM > 0 ? BED_RIGHT_M : BED_LEFT_M
  const open = lat <= t.offsets[0] ? y : lat <= bed ? y + (Math.min(ground, y) - y) * ((lat - t.offsets[0]) / (bed - t.offsets[0])) : ground
  const covered = Math.max(roof, ground)
  return y + (open + (covered - open) * cover - y) * share
}

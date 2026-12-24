import { resetCrossings } from './crossings'
import { GLOBAL_LOOP_LENGTH_M } from './GlobalRailNetwork'
import type { MeasuredLine } from './measuredLine'
import { gamePast, surveyPast, surveyedLines, type SurveyedLine } from './surveyedRail'
import { TERMINUS_BUFFER_AHEAD_M } from './terminus'

/**
 * The real land beside an open line, as cross-sections over the surveyed rail (tools/station-refs/legscape.py):
 * height, lake, forest and houses. It takes over where the 10 km of the station kit end.
 */
interface LegScape {
  l: SurveyedLine
  stopS: number
  /** Route distance of the point from which `startM` counts. */
  baseS: number
  startM: number
  stepM: number
  unitM: number
  offsets: readonly number[]
  rows: number
  /** Per row: the left offsets, then the right ones. */
  heights: Int16Array
  /** forest share 0..7, houses 0..3 << 3, lake 32 */
  cover: Uint8Array
  /** [from, to, level over the rail at the stop]: where the water plane shows a lake. It would flood lower land outside. */
  lakes: readonly (readonly [number, number, number])[]
  /** `s` is the route distance of the middle, `reachM` the half width of the gorge along the line. */
  gorges: readonly { s: number; reachM: number; depthM: number }[]
}

/** The sides of a gorge go on to here beside the line and then give way to the measured land. */
const GORGE_SIDE_M = 300

const FADE_IN_M = 700
/** Land that starts farther from its first stop than this does not start under a station kit: it comes in as slowly as it goes. */
const OPEN_START_M = 20_000
const FADE_OUT_M = 4_000
/** Past the last row its mountains stay in view through the next stop; only the land near the line gives way before. */
const FAR_HOLD_M = 4_000
const FAR_FROM_M = 700
const FAR_FULL_M = 1_600
/** The bed keeps its own grading up to here; the second track lies on the right. */
const BED_LEFT_M = 9
const BED_RIGHT_M = 13
const BED_FADE_M = 14
const LAKE_COVER = 32
/** Beside houses the line has a wire fence, beside fields a wooden one. */
export const FENCE_MIN_BUILT = 0.3
/** Broken ground on steep slopes. */
const CRAG_FROM_SLOPE = 0.35
const CRAG_MAX_M = 46

function bytes(b64: string): Uint8Array {
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
}

let scapes: LegScape[] | null = null

function allScapes(): LegScape[] {
  return (scapes ??= surveyedLines().flatMap((l) => {
    const d = l.line.scape
    if (!d) return []
    const cover = bytes(d.cover)
    return [{
      l,
      stopS: l.stopS,
      baseS: l.stopS + (l.reversal ? TERMINUS_BUFFER_AHEAD_M : 0),
      startM: d.startM,
      stepM: d.stepM,
      unitM: d.unitM,
      offsets: d.offsets,
      rows: cover.length / (2 * d.offsets.length),
      heights: new Int16Array(bytes(d.heights).buffer),
      cover,
      lakes: d.lakes,
      gorges: (l.line.greatBridges ?? []).map((b) => ({
        s: l.stopS + (l.reversal ? TERMINUS_BUFFER_AHEAD_M : 0) + gamePast(l, b.midM),
        reachM: b.spanM / 2 + Math.max(b.beforeM, b.afterM),
        depthM: b.depthM
      }))
    }]
  }))
}

/** Loads the land that is not part of the first script. Call it before the first terrain is built. */
export async function loadScapes(): Promise<void> {
  await Promise.all(surveyedLines().map(async ({ line }) => {
    if (line.loadScape) line.scape ??= await line.loadScape()
    if (line.loadCrossings) line.crossings ??= await line.loadCrossings()
  }))
  scapes = null
  resetCrossings()
}

const ease = (x: number) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c) }

const hit = { scape: null as LegScape | null, past: 0, share: 0, farShare: 0 }

/** The scape at a route distance with its share there, or a hit without a scape. The result is reused. */
function locate(s: number): typeof hit {
  hit.scape = null
  for (const scape of allScapes()) {
    const past = surveyPast(scape.l, (((s - scape.baseS) % GLOBAL_LOOP_LENGTH_M) + GLOBAL_LOOP_LENGTH_M) % GLOBAL_LOOP_LENGTH_M)
    const end = scape.startM + (scape.rows - 1) * scape.stepM
    if (past <= scape.startM || past >= end + FAR_HOLD_M + FADE_OUT_M) continue
    hit.scape = scape
    hit.past = past
    const start = ease((past - scape.startM) / (scape.startM > OPEN_START_M ? FADE_OUT_M : FADE_IN_M))
    hit.share = start * ease((end - past) / FADE_OUT_M)
    hit.farShare = start * ease((end + FAR_HOLD_M + FADE_OUT_M - past) / FADE_OUT_M)
    break
  }
  return hit
}

/** Share of the measured land at a route distance, 0 on every other line. */
export function legScapeShare(s: number): number {
  const h = locate(s)
  return h.scape ? h.farShare : 0
}

const shareAt = (h: typeof hit, lat: number) => h.share + (h.farShare - h.share) * ease((lat - FAR_FROM_M) / (FAR_FULL_M - FAR_FROM_M))

function column(c: LegScape, lat: number): [number, number] {
  const n = c.offsets.length
  let k = 0
  while (k < n - 2 && lat > c.offsets[k + 1]) k++
  return [k, Math.min(1, Math.max(0, (lat - c.offsets[k]) / (c.offsets[k + 1] - c.offsets[k])))]
}

/** Land over the rail in metres at `lateralM` to the right, smooth along the line. */
function heightAt(c: LegScape, past: number, lateralM: number): { h: number; slope: number } {
  const n = c.offsets.length, lat = Math.abs(lateralM), side = lateralM > 0 ? n : 0
  const [k, u] = column(c, lat)
  const r = Math.min(c.rows - 1, (past - c.startM) / c.stepM), i = Math.floor(r), t = r - i
  const at = (row: number, col: number) => c.heights[Math.min(c.rows - 1, Math.max(0, row)) * 2 * n + side + col] * c.unitM
  const along = (col: number) => {
    const p0 = at(i - 1, col), p1 = at(i, col), p2 = at(i + 1, col), p3 = at(i + 2, col)
    // A tangent no larger than the neighbouring steps keeps a flat lake flat beside a cliff.
    const m = (a: number, b: number) => (a * b <= 0 ? 0 : (2 * a * b) / (a + b))
    const m1 = m(p1 - p0, p2 - p1), m2 = m(p2 - p1, p3 - p2), t2 = t * t, t3 = t2 * t
    return (2 * t3 - 3 * t2 + 1) * p1 + (t3 - 2 * t2 + t) * m1 + (3 * t2 - 2 * t3) * p2 + (t3 - t2) * m2
  }
  const a = along(k), b = along(k + 1)
  return { h: a + (b - a) * u, slope: Math.abs(b - a) / (c.offsets[k + 1] - c.offsets[k]) }
}

/** Samples of the drawn line at even steps, as the terrain projection keeps them. */
export interface LineSamples {
  count: number
  sArr: ArrayLike<number>
  wxArr: ArrayLike<number>
  wzArr: ArrayLike<number>
  rxArr: ArrayLike<number>
  rzArr: ArrayLike<number>
  elevArr: ArrayLike<number>
}

const SPREAD_FROM_M = 380
const SPREAD_FULL_M = 900
const SPREAD_STRIDE = 16

/**
 * Level of the land far from the line. On the inner side of a bend the nearest point of the line jumps from one
 * stretch to another, 10 km along the line where it curls, which would cut a cliff through the hills: every stretch about
 * as near as the nearest one counts.
 */
function spreadLevel(line: LineSamples, dist: number, wx: number, wz: number): number | null {
  const soft = dist * 0.1 + 20
  let sum = 0, total = 0
  for (let i = 0; i < line.count; i += SPREAD_STRIDE) {
    const dx = wx - line.wxArr[i], dz = wz - line.wzArr[i], d = Math.hypot(dx, dz), over = (d - dist) / soft
    if (over > 3) continue
    const { scape, past } = locate(line.sArr[i])
    if (!scape) continue
    const side = dx * line.rxArr[i] + dz * line.rzArr[i] > 0 ? 1 : -1
    const w = Math.exp(-over * over) - Math.exp(-9)
    sum += (line.elevArr[i] + heightAt(scape, past, side * d).h) * w
    total += w
  }
  return total > 0 ? sum / total : null
}

/** The measured land is a mean over 320 m and would fill the gorge under a great bridge: it is cut here, under the bed too. */
function cutGorge(c: LegScape, y: number, s: number, lat: number, trackElev: number): number {
  for (const g of c.gorges) {
    const d = Math.abs(((((s - g.s) % GLOBAL_LOOP_LENGTH_M) + GLOBAL_LOOP_LENGTH_M * 1.5) % GLOBAL_LOOP_LENGTH_M) - GLOBAL_LOOP_LENGTH_M / 2) / g.reachM
    if (d >= 1) continue
    const floor = trackElev - 1.5 - g.depthM * (1 - d ** 1.5)
    return y > floor ? y + (floor - y) * (1 - ease((lat - GORGE_SIDE_M) / GORGE_SIDE_M)) : y
  }
  return y
}

/** World height with the measured land in place of the general one. `tunnel` keeps the hill over a bore. */
export function applyLegScape(y: number, s: number, lateralM: number, trackElev: number, wx: number, wz: number, tunnel: number, line?: LineSamples | null): number {
  const { scape } = locate(s)
  const land = landOfLeg(y, s, lateralM, trackElev, wx, wz, tunnel, line)
  return scape ? cutGorge(scape, land, s, Math.abs(lateralM), trackElev) : land
}

/** Where the line says `steepForest`, the sides next to it are laid back to this slope, so that grass and trees hold them. */
const CUT_SLOPE = 0.7

/** The measured side of the mountain, but no bare wall at the window: it comes in again from 50 m out. */
function layBack(h: number, outM: number): number {
  const most = Math.max(0, outM) * CUT_SLOPE, over = Math.abs(h) - most
  return over > 0 ? Math.sign(h) * (most + over * ease((outM - 50) / 90)) : h
}

function landOfLeg(y: number, s: number, lateralM: number, trackElev: number, wx: number, wz: number, tunnel: number, line?: LineSamples | null): number {
  const { scape, past } = locate(s), lat = Math.abs(lateralM)
  if (!scape) return y
  const share = shareAt(hit, lat)
  if (share <= 0) return y
  const bed = lateralM > 0 ? BED_RIGHT_M : BED_LEFT_M
  const w = share * ease((lat - bed) / BED_FADE_M) * (1 - tunnel * (1 - ease((lat - 60) / 160)))
  if (w <= 0) return y
  const own = heightAt(scape, past, lateralM), slope = own.slope
  const spread = line && lat > SPREAD_FROM_M ? spreadLevel(line, lat, wx, wz) : null
  const measured = spread === null ? own.h : own.h + (spread - trackElev - own.h) * ease((lat - SPREAD_FROM_M) / (SPREAD_FULL_M - SPREAD_FROM_M))
  const h = scape.l.line.steepForest ? layBack(measured, lat - bed) : measured
  const crag = Math.min(CRAG_MAX_M, Math.max(0, slope - CRAG_FROM_SLOPE) * 70) * ease((lat - 60) / 200)
  const rough = crag > 0
    ? (1 - Math.abs(Math.sin(wx * 0.0091 + wz * 0.0067 + 0.8)) * 1.25 + (0.5 - Math.abs(Math.cos(wx * 0.0213 - wz * 0.0177))) * 0.6) * crag
    : 0
  const roll = h > 1 ? Math.sin(wx * 0.013 - wz * 0.011) * Math.cos(wx * 0.007 + wz * 0.0093) * Math.min(3, h * 0.05) : 0
  return y + (trackElev + h + rough + roll - y) * w
}

/** Forest and houses at a point as shares 0..1, or null where no measured land applies. */
export function legScapeCover(s: number, lateralM: number): { forest: number; built: number; lake: boolean; steep?: true } | null {
  const { scape: c, past } = locate(s)
  if (!c || shareAt(hit, Math.abs(lateralM)) < 0.5) return null
  const n = c.offsets.length, [k, u] = column(c, Math.abs(lateralM))
  const r = Math.min(c.rows - 1, (past - c.startM) / c.stepM), i = Math.floor(r), t = r - i
  const side = lateralM > 0 ? n : 0
  let forest = 0, built = 0, lake = 0
  for (const [row, col, w] of [[i, k, (1 - t) * (1 - u)], [i, k + 1, (1 - t) * u], [i + 1, k, t * (1 - u)], [i + 1, k + 1, t * u]] as const) {
    const code = c.cover[Math.min(c.rows - 1, row) * 2 * n + side + col]
    forest += ((code & 7) / 7) * w
    built += (((code >> 3) & 3) / 3) * w
    if (code & LAKE_COVER) lake += w
  }
  return { forest, built, lake: lake > 0.5, steep: c.l.line.steepForest }
}

/** Level of the lake in view, in metres over the rail at the stop: null without a lake, undefined away from a measured line. */
export function legLakeOverStop(s: number): number | null | undefined {
  const { scape, past } = locate(s)
  if (!scape) return undefined
  return scape.lakes.find(([a, b]) => past > a && past < b)?.[2] ?? null
}

/** The measured line whose land is nearest along the route, up to `leadM` before or past it, with the metres along it. */
export function legLineAt(s: number, leadM: number): { line: MeasuredLine; past: number; toGame: (surveyPastM: number) => number } | null {
  let best: ReturnType<typeof legLineAt> = null, near = leadM
  for (const c of allScapes()) {
    const past = (((s - c.baseS) % GLOBAL_LOOP_LENGTH_M) + GLOBAL_LOOP_LENGTH_M) % GLOBAL_LOOP_LENGTH_M
    const land = surveyPast(c.l, past), away = Math.max(c.startM - land, land - c.startM - (c.rows - 1) * c.stepM)
    if (away >= near) continue
    near = away
    best = { line: c.l.line, past, toGame: (m) => gamePast(c.l, m) }
  }
  return best
}

/** Metres along the measured land's line at a route distance, from `leadM` before the land to `leadM` past it, else null. */
export function legScapePast(s: number, leadM: number): number | null {
  return legLineAt(s, leadM)?.past ?? null
}

/** Route distance of the stop at which a measured line starts. */
export function legScapeStopS(s: number): number {
  return locate(s).scape?.stopS ?? s
}

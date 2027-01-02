/**
 * OSM rail ways of a station kit as one track graph laid against the game line.
 *
 * - Stitch: the compiler simplifies each way on its own (2 m), so a branch that starts at an inner node of another way
 *   can end up to 2 m beside it. A way end within `SNAP_M` of another way is moved onto it, the move faded out along
 *   the last `SNAP_FADE_M`, so the two meet.
 * - Cover: where a way runs on the game's ballast, the game draws that track. Drawn pieces shorter than `MIN_RUN_M`
 *   that touch the ballast are dropped (slivers of the same track beside the game line).
 * - Turnout: where a drawn piece runs into the ballast, its last metres bend onto the nearest game track (smootherstep
 *   in lateral offset, so the tangent matches the game track at the join). A short cover between two sides of the line
 *   is a crossing and stays cut.
 * - Level: near the game line the rails sit at the game rail height; farther out the bed follows the analytic terrain,
 *   and its shoulders reach down to the lowest terrain ring, so it never floats.
 * - Ends: every end is a junction, a turnout, a crossing, the kit edge or a real dead end (it gets a buffer stop).
 */
import type { Steps } from '../../core/slicedWork'
import { appendAll } from '../../core/stackSafe'
import { alignKitRailPoint, type KitRailGuide } from './kitRailAlignment'

/** A cross-section of the game line at route distance `s`. A terminus has two branches: arrival 0, departure 1. */
export interface KitLineRow {
  s: number
  branch: number
  x: number
  z: number
  lx: number
  lz: number
  railY: number
  /** Metres to the second track on the right of the departure line. */
  secondTrackM?: number
  /** How much higher that track lies. */
  secondUpM?: number
}

export interface KitTrackPlacer {
  readonly fx: number
  readonly fz: number
  readonly lx: number
  readonly lz: number
  track(x: number, z: number): [number, number]
  ground(x: number, z: number): { low: number; mid: number; high: number }
  line(along: number): { x: number; z: number; lx: number; lz: number; y?: number }
  /** True game rail-top height at `(x, z)` (resolves inbound vs outbound branch on reversing stations). */
  railY?(x: number, z: number, ga: number): number | undefined
  deckY?(along: number, left: number): number | undefined
  /** A siding shares a road underpass or needs its own deck beside a river truss. */
  sidingDeck?(along: number, left: number): 'shared' | 'separate' | undefined
  /** Beside a surveyed line: its rail top and how far the measured ground stands over it. A track there keeps that height. `openM`: metres to a street or stream under the line. */
  surveyed?(x: number, z: number): { railY: number; left: number; over: number; cover: boolean; openM?: number } | null
}

export interface KitTrackExclusion {
  /** A covered street supports the ballast at grade in station coordinates. */
  onSlab?(along: number, left: number): boolean
  tracksAt?(along: number): number[]
  /** Other branches are supplied by the mapped graph, rather than a hub template. */
  nativeBranches?: readonly number[]
  trackEndAlong: number
  rails: { along0: number; along1: number; left: number }[]
  /** Game ballast. `shared` ballast also carries surveyed tracks: only a copy of a game track is left out there. */
  ballast: { along0: number; along1: number; left0: number; left1: number; shared?: boolean }[]
  /** Game turnouts: the lateral offset eases from `left0` at `along0` to `left1` at `along1`. */
  turnouts?: { along0: number; along1: number; left0: number; left1: number }[]
}

/** Lateral offsets of every game track at route distance `ga` from the stop, turnouts included. */
export function gameTracksAt(ex: Pick<KitTrackExclusion, 'trackEndAlong' | 'rails' | 'turnouts' | 'tracksAt'>, ga: number): number[] {
  if (ga >= ex.trackEndAlong) return []
  if (ex.tracksAt) return ex.tracksAt(ga)
  const tracks = ex.rails.filter((r) => ga >= r.along0 && ga <= r.along1).map((r) => r.left)
  for (const t of ex.turnouts ?? []) if (ga > t.along0 && ga < t.along1) tracks.push(t.left0 + (t.left1 - t.left0) * smootherstep((ga - t.along0) / (t.along1 - t.along0)))
  return tracks
}

export type KitTrackEnd = 'junction' | 'turnout' | 'crossing' | 'kit-edge' | 'dead-end' | 'cut'

export interface KitTrackPoint {
  x: number
  z: number
  /** Kit-local height of the bed base (the rails stand `RAIL_STACK_M` above it). */
  y: number
  /** Bed toe height relative to `y` (<= 0: the shoulder reaches the lowest terrain ring). */
  toe: number
  /** Metres along the run. */
  along: number
  /** Game-line coordinates: route distance from the stop and offset left of Track 1. */
  ga: number
  gl: number
  /** Metres over the ground line on a railway bridge. */
  rise?: number
  /** On a bridge over a street or stream, beside the bridge of the line. */
  span?: boolean
  /** Short, single-span deck. Preserve its bed through joint snapping and keep piers out. */
  surveyedSpan?: boolean
  /** Side with a retaining wall: 1 where the direction turned right by 90 degrees points, else -1. */
  wall?: 1 | -1
}

export interface KitTrackRun {
  /** Index of the kit `rails` row it was cut from. */
  way: number
  pts: KitTrackPoint[]
  ends: [KitTrackEnd, KitTrackEnd]
}

export interface KitTrackGraphStats {
  ways: number
  runs: number
  snapped: number
  droppedSlivers: number
  /** Dead ends without a buffer stop, because it would stand in the clearance of a running track. */
  blockedBuffers: number
  ends: Record<KitTrackEnd, number>
  /** Largest distance between a turnout end and its game track centre line (m). */
  maxTurnoutErrM: number
  /** Drawn bed samples that reach onto the game ballast outside a turnout taper. */
  ballastOverlaps: number
}

export interface KitTrackEndPoint { x: number; z: number; y: number; dx: number; dz: number; run?: number; end?: 0 | 1 }

export interface KitTrackGraph {
  runs: KitTrackRun[]
  /** Buffer stops at real dead ends: position, bed base height and the direction the track ends in. */
  buffers: KitTrackEndPoint[]
  /** Where a mapped track goes into a tunnel (`railMouths` of the kit). */
  mouths?: (KitTrackEndPoint & { /** Free width beside the track towards its left and right, up to the clearance of a game track. */ room: [number, number] })[]
  stats: KitTrackGraphStats
}

export const KIT_TRACK_STEP_M = 8
export const BED_TOE_HALF_M = 2.6
/** Bed base to rail top: lift 0.05, bed 0.3, sleeper 0.1, rail 0.17. */
export const RAIL_STACK_M = 0.62
const SNAP_M = 3
/** Past the city disk the terrain grid is far wider than the track step: every second point takes the mean of its neighbours. */
const COARSE_GROUND_FROM_M = 2_000
const SNAP_FADE_M = 16
/** A buffer stop nearer to a running track than this would stand in the way of its trains. */
const BUFFER_GAUGE_M = 3.2
/** A mapped tunnel gets a mouth where the ground behind the track end rises this far. Ramps under a station do not. */
const MOUTH_MIN_RISE_M = 2
const MOUTH_TRACK_CLEAR_M = 2.6
const MOUTH_LINE_CLEAR_M = 6
const MOUTH_STEP_M = 4
const MOUTH_LATER_M = 24
const MOUTH_LOOK_M = [6, 12, 20, 28] as const
const MIN_RUN_M = 30
/** On shared ballast a surveyed track this close to a game track, and running along it, is that game track. */
const SAME_TRACK_M = 2.4
/** On shared ballast a track that crosses a game track stops this far from it. */
const CROSSED_TRACK_M = 3.2
/** Below this slope (about 1:20) a track runs along the game track; the flattest switches diverge at 1:14. */
const SAME_TRACK_SLOPE = 0.05
/** No diamond is steeper than about 1:4: a steeper track passes over or under the game line and stays cut there. */
const LEVEL_CROSSING_SLOPE = 0.25
const CROSSING_MAX_M = 40
const TURNOUT_M_PER_M = 10
const TURNOUT_MIN_M = 24
const TURNOUT_MAX_M = 90
/** A way that already reaches the game track at an angle keeps that angle; this much of it on each side is curved. */
const SWITCH_TANGENT_M = 14
const SWITCH_REACH_M = 1.2
/** A taper that turns more than this in one step was folded by a fork of the game line. */
const FOLD_COS = Math.cos((20 * Math.PI) / 180)
const LEVEL_NEAR_M = 14
const LEVEL_FAR_M = 24
/** Beside a surveyed line a track is level with the rail where the ground differs from it by less than the first value, and on the ground from the second. */
const SURVEYED_LEVEL_M = [0.9, 1.7] as const
const SURVEYED_SMOOTH_PTS = 3
/** The measured rows (10 m) fall towards an opening this far before it. */
const ABUTMENT_M = 30
/** There a deck carries the track where the ground lies this much lower. */
const SPAN_GROUND_M = 1.2
/** A track high beside the line has a retaining wall where the ground at the edge of its bed, towards the line, lies this much lower. */
const WALL_REACH_M = 14
const WALL_RISE_M = 1.2
const WALL_LINE_M = 5.5
const WALL_EDGE_M = 3.3
const WALL_GROUND_M = 1
const SURVEYED_SWITCH_M = 90
/** Rail top of the game line over the ground of its bed. */
const GAME_BED_M = 0.4
/** Railway bridge over the yard: grade of its ramps and height over the ground between them. Estimated, no survey has the decks. */
const DECK_GRADE = 0.04
/** Beside a surveyed line no track is steeper than this, along all tracks that join. The measured ground beside a bank jumps from row to row. */
const TRACK_GRADE = 0.045
const STEEPEST = 0.1
const GRADED_BESIDE_M = 60
const GRADED_ROUNDS = 40
/** Tracks nearer than this share sleepers, where their heights differ less than `TWIN_LEVEL_M`. */
const TWIN_M = 1.9
const TWIN_CELL_M = 12
const TWIN_LEVEL_M = 1.6
const OVER_BORE_M = 9
/** The base of a track lies at most this far in the ground: the ballast then stands clear of it. */
const BED_OVER_GROUND_M = 0.32
/** Ground this far over a track belongs to another track or a road that crosses it. */
const UNDER_OTHER_M = 1.5
/** A track this little below a game line beside it lies level with it, and one this close to it never stands over it. */
const LEVEL_WITH_LINE_M = 0.6
const BESIDE_GAME_TRACK_M = 4.8
const DECK_RISE_M = 9.5
/** A track into a tunnel ends where the ground has risen this far over its bed before the bank, at most this far before the mapped end. */
const MOUTH_GROUND_M = 1.6
const MOUTH_BACK_M = 60
const MOUTH_PAIR_M = 6
const MOUTH_ARRIVAL_M = 5
/** Over a cover with this much ground a track passes above the game line. */
const SURVEYED_ABOVE_M = 4
/** The base of the ballast may lie this far in the ground. */
const SURVEYED_SINK_M = 0.2
/** The bed of a track on a viaduct ends on its deck. */
const DECK_TOE_M = -0.5
/** Minimum separation of the two track beds when easing a dip under a surveyed span. */
const UNDER_SPAN_BED_GAP_M = 5.5
const EDGE_TOL_M = KIT_TRACK_STEP_M * 1.5
/** Two run ends closer than this meet (m). */
export const JOIN_TOL_M = 0.05
/** A junction end left without a partner within this of a game track bends onto it; farther out it is a dead end. */
const JOIN_REACH_M = 40
/** A piece too short to reach the game track at this slope is what is left of a longer track: it is dropped. */
const JOIN_MAX_SLOPE = 0.3
/**
 * A disconnected open end (e.g. an OSM wye/branch whose connecting crossover was simplified or dropped) that lies
 * within `CONVERGE_REACH_M` laterally of a game track and aims directly into the game ballast within `CONVERGE_RAY_M`
 * at a genuine converging turnout angle (`sin >= CONVERGE_MIN_SIN`) is promoted to a smooth turnout onto the line.
 */
const CONVERGE_REACH_M = 18
const CONVERGE_RAY_M = 28
const CONVERGE_MIN_SIN = 0.12

/**
 * Flat kit ground (paving, trackside, roads, rail beds) at kit-local (x, z), `gl` metres left of Track 1. Next to the
 * game line it lies on the analytic terrain, which the near terrain ring draws and the game ballast sits on; out in
 * the city it lies on the highest terrain ring, so no ring pokes through the paving. The blend runs from
 * `KIT_LEVEL_NEAR_M` to `KIT_LEVEL_FAR_M` off the line, so there is no step between the two.
 */
export const KIT_LEVEL_NEAR_M = 12
export const KIT_LEVEL_FAR_M = 96
export function kitFlatY(g: { mid: number; high: number }, gl: number): number {
  const w = smootherstep((Math.abs(gl + 2.1) - KIT_LEVEL_NEAR_M) / (KIT_LEVEL_FAR_M - KIT_LEVEL_NEAR_M))
  return g.mid + (g.high - g.mid) * w
}

const smootherstep = (t: number): number => {
  const u = Math.min(1, Math.max(0, t))
  return u * u * u * (u * (u * 6 - 15) + 10)
}

function nearestOnPolyline(p: [number, number], pts: [number, number][]): { d: number; q: [number, number] } {
  let best = { d: Infinity, q: p }
  for (let j = 1; j < pts.length; j++) {
    const [ax, ay] = pts[j - 1], [bx, by] = pts[j]
    const dx = bx - ax, dy = by - ay
    const t = Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / (dx * dx + dy * dy || 1)))
    const q: [number, number] = [ax + t * dx, ay + t * dy]
    const d = Math.hypot(p[0] - q[0], p[1] - q[1])
    if (d < best.d) best = { d, q }
  }
  return best
}

const boxOf = (w: readonly [number, number][]): [number, number, number, number] => {
  const box: [number, number, number, number] = [Infinity, -Infinity, Infinity, -Infinity]
  for (const [a, l] of w) {
    box[0] = Math.min(box[0], a)
    box[1] = Math.max(box[1], a)
    box[2] = Math.min(box[2], l)
    box[3] = Math.max(box[3], l)
  }
  return box
}

/** Decode kit rail rows (decimetre [along, left] pairs) and snap way ends onto other ways. */
function* stitch(rows: readonly number[][], sourceNodes: boolean, high: ReadonlySet<number>): Steps<{ ways: [number, number][][]; endDegree: number[][]; snapped: number }> {
  const ways = rows.map((r) => {
    const out: [number, number][] = []
    for (let i = 0; i + 1 < r.length; i += 2) out.push([r[i] / 10, r[i + 1] / 10])
    return out
  }).filter((w) => w.length >= 2)
  const key = (p: [number, number]) => `${Math.round(p[0] * 10)},${Math.round(p[1] * 10)}`
  const degree = new Map<string, number>()
  for (const w of ways) w.forEach((p, i) => degree.set(key(p), (degree.get(key(p)) ?? 0) + (i === 0 || i === w.length - 1 ? 1 : 2)))
  yield
  const boxes = ways.map(boxOf)
  let snapped = 0, looked = 0
  const endDegree: number[][] = ways.map(() => [0, 0])
  for (const [wi, w] of ways.entries()) {
    for (const side of [0, 1] as const) {
      const i = side === 0 ? 0 : w.length - 1
      const deg = degree.get(key(w[i])) ?? 1
      endDegree[wi][side] = deg
      if (sourceNodes) continue
      if (deg !== 1) continue
      if (++looked % 32 === 0) yield
      let best = { d: Infinity, q: w[i] }
      const [a, l] = w[i]
      ways.forEach((v, vi) => {
        const box = boxes[vi]
        if (vi === wi || a < box[0] - SNAP_M || a > box[1] + SNAP_M || l < box[2] - SNAP_M || l > box[3] + SNAP_M) return
        const n = nearestOnPolyline(w[i], v)
        if (n.d < best.d && high.has(vi) === high.has(wi)) best = n
      })
      if (best.d > SNAP_M) continue
      const dx = best.q[0] - w[i][0], dy = best.q[1] - w[i][1]
      let s = 0
      for (let k = 0; k < w.length; k++) {
        const j = side === 0 ? k : w.length - 1 - k
        if (k > 0) {
          const jp = side === 0 ? j - 1 : j + 1
          s += Math.hypot(w[j][0] - w[jp][0], w[j][1] - w[jp][1])
        }
        const f = 1 - s / SNAP_FADE_M
        if (f <= 0) break
        w[j] = [w[j][0] + dx * f, w[j][1] + dy * f]
      }
      boxes[wi] = boxOf(w)
      endDegree[wi][side] = 2
      snapped++
    }
  }
  return { ways, endDegree, snapped }
}

function densify(w: [number, number][], step: number): [number, number][] {
  const out: [number, number][] = []
  for (let i = 0; i < w.length - 1; i++) {
    const [a0, l0] = w[i], [a1, l1] = w[i + 1]
    const n = Math.max(1, Math.ceil(Math.hypot(a1 - a0, l1 - l0) / step))
    for (let k = 0; k < n; k++) out.push([a0 + ((a1 - a0) * k) / n, l0 + ((l1 - l0) * k) / n])
  }
  out.push(w[w.length - 1])
  return out
}

/** Where a run end meets segment `i` of another run or one of its neighbours. */
function meetsAt(e: KitTrackPoint, run: readonly KitTrackPoint[], i: number): { a: KitTrackPoint; b: KitTrackPoint; t: number } {
  const j = Math.max(0, Math.min(run.length - 2, i))
  let best = { d: Infinity, a: run[j], b: run[j + 1], t: 0 }
  for (let k = Math.max(0, j - 2); k <= Math.min(run.length - 2, j + 2); k++) {
    const a = run[k], b = run[k + 1], ux = b.x - a.x, uz = b.z - a.z
    const t = Math.max(0, Math.min(1, ((e.x - a.x) * ux + (e.z - a.z) * uz) / (ux * ux + uz * uz || 1)))
    const d = Math.hypot(e.x - a.x - ux * t, e.z - a.z - uz * t)
    if (d < best.d) best = { d, a, b, t }
  }
  return best
}

interface Sample {
  a: number
  l: number
  x: number
  z: number
  ga: number
  gl: number
  s: number
  state: 'draw' | 'cover' | 'out'
}

/**
 * Move perpendicular to the *local* rail. On the return leg of a terminus,
 * ga can be the station-axis projection, while gl is measured normal to a
 * curved departure. Holding ga fixed there shears (even folds) a turnout.
 * The gradient of the signed lateral distance gives the local normal on
 * either branch. Re-evaluate after crossing a path segment boundary.
 */
export function shiftLateral(placer: KitTrackPlacer, x: number, z: number, ga: number, gl: number): [number, number] {
  const h = 0.25
  for (let it = 0; it < 6; it++) {
    const l = placer.track(x, z)[1]
    const error = gl - l
    if (Math.abs(error) < 0.005) break
    const dx = (placer.track(x + h, z)[1] - l) / h
    const dz = (placer.track(x, z + h)[1] - l) / h
    const norm2 = dx * dx + dz * dz
    if (norm2 < 1e-6) {
      const ln = placer.line(ga)
      x += ln.lx * error
      z += ln.lz * error
    } else {
      x += dx * error / norm2
      z += dz * error / norm2
    }
  }
  return [x, z]
}

interface Piece {
  sourceJoins?: [boolean, boolean]
  way: number
  S: Sample[]
  ends: [KitTrackEnd, KitTrackEnd]
  /** Sample beyond each end inside the cover (the way runs on into the game ballast there), if any. */
  next: [Sample | null, Sample | null]
  /** Optional subdivided tangent extension samples (from endP toward `next`) for promoted converging switch mouths. */
  ext?: [Sample[] | null, Sample[] | null]
  /** For junction ends: the other piece and the index of its segment the end meets. */
  link: [{ pc: Piece; i: number } | null, { pc: Piece; i: number } | null]
  /** Built run (after turnouts) and how many points were added before S[0]. */
  run?: KitTrackPoint[]
  offset?: number
}

/**
 * Build the kit's drawn track runs. A generator: it yields every few dozen samples so the kit build stays in its
 * frame budget.
 */
export function* buildKitTrackGraph(rows: readonly number[][], placer: KitTrackPlacer, ex: KitTrackExclusion, maxDistM: number, out: KitTrackGraph, mouths: readonly (readonly [number, number])[] = [], decks: readonly (readonly number[])[] = [], guide: KitRailGuide = [], mainRows: readonly number[] = [], sourceJoins: readonly (readonly [number, number])[] = []): Generator<void, void, void> {
  const stats: KitTrackGraphStats = {
    ways: rows.length,
    runs: 0,
    snapped: 0,
    droppedSlivers: 0,
    blockedBuffers: 0,
    ends: { junction: 0, turnout: 0, crossing: 0, 'kit-edge': 0, 'dead-end': 0, cut: 0 },
    maxTurnoutErrM: 0,
    ballastOverlaps: 0
  }
  out.runs = []
  out.buffers = []
  out.mouths = []
  const isMouth = new Set(mouths.map(([way, end]) => `${way},${end}`))
  out.stats = stats
  // A surveyed short span already has a bed elevation. It needs no estimated ramp or pier.
  const spanBed = new Map(decks.filter(d => d.length === 2).map(([row, cm]) => [row, cm / 100]))
  const deckOf = new Map(decks.filter(d => d.length > 2).map((d) => [d[0], d]))
  const railXY = (a: number, l: number) => guide.length ? alignKitRailPoint(a, l, guide, placer.line) ?? { x: placer.fx * a + placer.lx * l, z: placer.fz * a + placer.lz * l } : { x: placer.fx * a + placer.lx * l, z: placer.fz * a + placer.lz * l }
  const wayLength = new Map<number, number>()
  const deckGround = new Map<number, [number, number]>()
  /** Height of a bridge row over the ground line between the abutments, and the height of that line. */
  const deckAt = (way: number, s: number): { rise: number; base: number } | null => {
    const d = deckOf.get(way)
    if (!d) return null
    let ground = deckGround.get(way)
    if (!ground) {
      const sum = [0, 0, 0, 0]
      for (let i = 3; i + 3 < d.length; i += 4) {
        const p = railXY(d[i] / 10, d[i + 1] / 10), y = placer.ground(p.x, p.z).high
        for (const e of [0, 1]) {
          sum[e] += y * d[i + 2 + e]
          sum[e + 2] += d[i + 2 + e]
        }
      }
      deckGround.set(way, (ground = [sum[0] / sum[2], sum[1] / sum[3]]))
    }
    const len = wayLength.get(way) || 1, at = Math.min(len, Math.max(0, s))
    const ramp = Math.min(d[1] + at, d[2] + len - at) * DECK_GRADE, soft = 1.5
    if (ramp < 0) return null
    const rise = ramp < DECK_RISE_M - soft ? ramp : ramp > DECK_RISE_M + soft ? DECK_RISE_M : ramp - (ramp - DECK_RISE_M + soft) ** 2 / (4 * soft)
    return { rise, base: ground[0] + ((ground[1] - ground[0]) * at) / len }
  }
  const besideLine = (ga: number, gl: number) => ex.ballast.some((b) => ga > b.along0 && ga < b.along1 && gl - BED_TOE_HALF_M < b.left1 + 0.5 && gl + BED_TOE_HALF_M > b.left0 - 0.5)
  const onBallast = (ga: number, gl: number, slope = 0, along = 0) => ex.ballast.some((b) =>
    ga > b.along0 && ga < b.along1 && gl - BED_TOE_HALF_M < b.left1 + 0.5 && gl + BED_TOE_HALF_M > b.left0 - 0.5 &&
    (!b.shared || (slope > LEVEL_CROSSING_SLOPE && gameTracks(ga).some((t) => Math.abs(t - gl) < CROSSED_TRACK_M)) || runsAlong(ga, gl, along)))
  const gameTracks = (ga: number) => gameTracksAt(ex, ga)
  /** A copy of a game track: beside it and with the same lateral slope (a ladder turnout has one of its own). */
  const runsAlong = (ga: number, gl: number, along: number) => {
    const here = gameTracks(ga), next = gameTracks(ga + 1)
    return here.some((t, i) => Math.abs(t - gl) < SAME_TRACK_M && Math.abs(along - (here.length === next.length ? next[i] - t : 0)) < SAME_TRACK_SLOPE)
  }
  const nearestTrack = (ga: number, gl: number): number | null => {
    const t = gameTracks(ga)
    return t.length ? t.reduce((b, x) => (Math.abs(x - gl) < Math.abs(b - gl) ? x : b), t[0]) : null
  }
  /** How fast a way leaves the game track beside it: change of lateral offset per metre. */
  const slopeAt = (S: readonly { x: number; z: number; ga: number; gl: number }[], i: number): number => {
    const p = S[Math.max(0, i - 1)], q = S[Math.min(S.length - 1, i + 1)]
    const d = Math.hypot(q.x - p.x, q.z - p.z)
    return d < 0.1 ? 0 : Math.abs(q.gl - p.gl) / d
  }
  /** The same with its sign, per metre towards the stop. */
  const alongSlope = (S: readonly { x: number; z: number; ga: number; gl: number }[], i: number): number => {
    const v = slopeAt(S, i), p = S[Math.max(0, i - 1)], q = S[Math.min(S.length - 1, i + 1)]
    return (q.gl - p.gl) * (q.ga - p.ga) < 0 ? -v : v
  }
  const above = (p: { x: number; z: number; ga: number }) => {
    const v = placer.surveyed?.(p.x, p.z)
    return Boolean(v?.cover) && v!.over > SURVEYED_ABOVE_M && v!.railY + v!.over > (placer.railY?.(p.x, p.z, p.ga) ?? -Infinity) + GAME_BED_M
  }
  const onBridge = (v: { openM?: number }) => v.openM !== undefined && v.openM < ABUTMENT_M
  const atEdge = (p: Sample) => Math.hypot(p.a, p.l) > maxDistM - EDGE_TOL_M
  // A siding ending under a flyover must not snap to the track overhead.
  const high = new Set(decks.filter((d) => Math.min(d[1], d[2]) * DECK_GRADE >= SURVEYED_ABOVE_M).map((d) => d[0]))
  const { ways, endDegree, snapped } = yield* stitch(rows, guide.length > 0, high)
  stats.snapped = snapped
  let work = 0

  // 1. Pieces: maximal runs of drawn samples along each way, with what lies beyond each end.
  let pieces: Piece[] = []
  const main = new Set(mainRows)
  const joins = new Set(sourceJoins.map(([way,end])=>`${way},${end}`))
  for (let wi = 0; wi < ways.length; wi++) {
    // Source identity owns this correspondence. A later curvature transition
    // must not turn the same VIA running road into a duplicate side track.
    if (main.has(wi)) continue
    const dense = densify(ways[wi], KIT_TRACK_STEP_M)
    const S: Sample[] = []
    let s = 0
    for (let i = 0; i < dense.length; i++) {
      if (++work % 32 === 0) yield
      const [sourceA, sourceL] = dense[i]
      const { x, z } = railXY(sourceA, sourceL)
      const a = x * placer.fx + z * placer.fz, l = x * placer.lx + z * placer.lz
      if (i > 0) s += Math.hypot(x - S[i - 1].x, z - S[i - 1].z)
      const [ga, gl] = placer.track(x, z)
      S.push({ a, l, x, z, ga, gl, s, state: 'draw' })
    }
    wayLength.set(wi, s)
    for (let i = 0; i < S.length; i++) S[i].state = Math.hypot(S[i].a, S[i].l) > maxDistM ? 'out' : !guide.length && onBallast(S[i].ga, S[i].gl, slopeAt(S, i), alongSlope(S, i)) && (!above(S[i]) || runsAlong(S[i].ga, S[i].gl, alongSlope(S, i))) && !((deckAt(wi, S[i].s)?.rise ?? 0) > SURVEYED_ABOVE_M) ? 'cover' : 'draw'
    // A mapped turnout may share the main ballast all the way to the switch.
    // Preserve only its connected taper, still checking the rest for overlaps.
    for (const side of [0, 1] as const) {
      if (guide.length || !joins.has(`${wi},${side}`)) continue
      const end = side ? S.length - 1 : 0
      for (let i = end; S[i]?.state === 'cover' && Math.abs(S[i].s - S[end].s) <= TURNOUT_MAX_M; i += side ? -1 : 1) S[i].state = 'draw'
    }
    for (let i = 0; i < S.length; ) {
      if (S[i].state !== 'draw') {
        i++
        continue
      }
      let j = i
      while (j + 1 < S.length && S[j + 1].state === 'draw') j++
      const i0 = i, i1 = j
      i = j + 1
      const endKind = (side: 0 | 1): [KitTrackEnd, Sample | null] => {
        const k = side === 0 ? i0 : i1
        const n = side === 0 ? i0 - 1 : i1 + 1
        if (n < 0 || n >= S.length) return [joins.has(`${wi},${side}`) ? 'turnout' : atEdge(S[k]) ? 'kit-edge' : endDegree[wi][side] === 1 ? 'dead-end' : 'junction', null]
        if (S[n].state === 'out') return ['kit-edge', null]
        const dir = side === 0 ? -1 : 1
        for (let m = n; m >= 0 && m < S.length; m += dir) {
          if (Math.abs(S[m].s - S[n].s) > CROSSING_MAX_M) break
          if (S[m].state === 'draw') return [Math.sign(S[m].gl) !== Math.sign(S[k].gl) ? 'crossing' : 'turnout', S[n]]
        }
        return ['turnout', S[n]]
      }
      const [e0, n0] = endKind(0)
      const [e1, n1] = endKind(1)
      const piece: Piece = { way: wi, S: S.slice(i0, i1 + 1), ends: [e0, e1], next: [n0, n1], link: [null, null] }
      if (joins.size) piece.sourceJoins = [i0===0&&joins.has(`${wi},0`),i1===S.length-1&&joins.has(`${wi},1`)]
      // Beside a surveyed line the mapped track itself runs on to the switch.
      for (const side of [0, 1] as const) {
        if (piece.ends[side] !== 'turnout' || !piece.next[side]) continue
        const dir = side === 0 ? -1 : 1, from = side === 0 ? i0 : i1, mid: Sample[] = []
        for (let m = from + dir; m >= 0 && m < S.length && S[m].state === 'cover' && Math.abs(S[m].s - S[from].s) < SURVEYED_SWITCH_M && placer.surveyed?.(S[m].x, S[m].z); m += dir) {
          const t = nearestTrack(S[m].ga, S[m].gl)
          if (t !== null && Math.abs(S[m].gl - t) < SWITCH_REACH_M) {
            piece.next[side] = S[m]
            if (mid.length) (piece.ext ??= [null, null])[side] = mid
            break
          }
          mid.push(S[m])
        }
      }
      pieces.push(piece)
    }
  }

  // 2. Topology: drop short pieces with an open end, and check that every junction meets another piece. A junction
  //    whose partner was covered or dropped runs into the ballast (a turnout) or, away from the line, ends (dead end).
  const length = (pc: Piece) => pc.S[pc.S.length - 1].s - pc.S[0].s
  const stubs = new Set<Piece>()
  for (let iter = 0; iter < 6; iter++) {
    const before = pieces.length
    pieces = pieces.filter((pc) => {
      const open = pc.ends.some((e) => e === 'turnout' || e === 'cut' || e === 'crossing')
      if (!guide.length && open && (length(pc) < MIN_RUN_M || stubs.has(pc))) {
        stats.droppedSlivers++
        return false
      }
      return true
    })
    yield
    const G = KIT_TRACK_STEP_M * 2
    const grid = new Map<string, { pc: Piece; a: Sample; b: Sample }[]>()
    for (const pc of pieces)
      for (let i = 1; i < pc.S.length; i++) {
        const a = pc.S[i - 1], b = pc.S[i]
        const k = `${Math.floor((a.x + b.x) / 2 / G)},${Math.floor((a.z + b.z) / 2 / G)}`
        let list = grid.get(k)
        if (!list) grid.set(k, (list = []))
        list.push({ pc, a, b })
      }
    const joined = (pc: Piece, p: Sample): { pc: Piece; i: number } | null => {
      const cx = Math.floor(p.x / G), cz = Math.floor(p.z / G)
      for (let dx = -1; dx <= 1; dx++)
        for (let dz = -1; dz <= 1; dz++)
          for (const o of grid.get(`${cx + dx},${cz + dz}`) ?? []) {
            if (o.pc === pc) continue
            if (nearestOnPolyline([p.x, p.z], [[o.a.x, o.a.z], [o.b.x, o.b.z]]).d < JOIN_TOL_M) return { pc: o.pc, i: o.pc.S.indexOf(o.a) }
          }
      return null
    }
    let changed = pieces.length !== before
    for (const pc of pieces) {
      yield
      for (const side of [0, 1] as const) {
        if (pc.ends[side] === 'junction') {
          const p = pc.S[side === 0 ? 0 : pc.S.length - 1]
          const link = joined(pc, p)
          pc.link[side] = link
          if (link) continue
          const t = nearestTrack(p.ga, p.gl)
          const lat = t === null ? Infinity : Math.abs(p.gl - t)
          if (lat < JOIN_REACH_M && lat > length(pc) * JOIN_MAX_SLOPE) stubs.add(pc)
          pc.ends[side] = lat < JOIN_REACH_M ? 'turnout' : 'dead-end'
          changed = true
          continue
        }
        if (guide.length || pc.ends[side] !== 'dead-end' || pc.S.length < 2 || length(pc) < MIN_RUN_M) continue
        const p = pc.S[side === 0 ? 0 : pc.S.length - 1]
        const q = pc.S[side === 0 ? 1 : pc.S.length - 2]
        const t = nearestTrack(p.ga, p.gl)
        if (t === null) continue
        const lat0 = Math.abs(p.gl - t)
        if (lat0 > CONVERGE_REACH_M || lat0 < 0.5) continue
        const dx = p.x - q.x, dz = p.z - q.z, dl = Math.hypot(dx, dz)
        if (dl < 0.2) continue
        const ux = dx / dl, uz = dz / dl
        const probeD = Math.min(10, CONVERGE_RAY_M)
        const [gaProbe, glProbe] = placer.track(p.x + ux * probeD, p.z + uz * probeD)
        if (Math.abs(gaProbe - p.ga) > probeD * 2.5) continue
        const convSin = (lat0 - Math.abs(glProbe - t)) / probeD
        if (convSin < CONVERGE_MIN_SIN) continue
        let hitD = -1
        for (let d = 2; d <= CONVERGE_RAY_M; d += 2) {
          const [gaH, glH] = placer.track(p.x + ux * d, p.z + uz * d)
          if (Math.abs(gaH - p.ga) > d * 2.5) break
          if (besideLine(gaH, glH)) {
            hitD = d
            break
          }
        }
        if (hitD < 0) continue
        const steps = Math.max(1, Math.ceil(hitD / KIT_TRACK_STEP_M))
        const dirS = side === 0 ? -1 : 1
        const extPts: Sample[] = []
        for (let step = 1; step <= steps; step++) {
          const d = (hitD * step) / steps
          const tx = p.x + ux * d, tz = p.z + uz * d
          const [gaH, glH] = placer.track(tx, tz)
          extPts.push({
            a: tx * placer.fx + tz * placer.fz,
            l: tx * placer.lx + tz * placer.lz,
            x: tx,
            z: tz,
            ga: gaH,
            gl: glH,
            s: p.s + dirS * d,
            state: step === steps ? 'cover' : 'draw'
          })
        }
        pc.ends[side] = 'turnout'
        pc.next[side] = extPts[extPts.length - 1]
        if (extPts.length > 1) {
          if (!pc.ext) pc.ext = [null, null]
          pc.ext[side] = extPts.slice(0, -1)
        }
        changed = true
      }
    }
    if (!changed) break
  }

  // 3. Turnouts, heights and buffer stops.
  const folded = (run: readonly Sample[], side: 0 | 1): boolean => {
    for (let k = 1; k < run.length - 1; k++) {
      const p = run[k]
      if (Math.abs(p.s - run[side === 0 ? 0 : run.length - 1].s) > TURNOUT_MAX_M) continue
      const ax = p.x - run[k - 1].x, az = p.z - run[k - 1].z, bx = run[k + 1].x - p.x, bz = run[k + 1].z - p.z
      if (ax * bx + az * bz < FOLD_COS * Math.hypot(ax, az) * Math.hypot(bx, bz)) return true
    }
    return false
  }
  /** Join a way that ends on the game track at an angle: a parabola from one tangent to the other, node in the middle. */
  const bendAtSwitch = (run: Sample[], side: 0 | 1, target: number): boolean => {
    const at = (k: number) => run[side === 0 ? k : run.length - 1 - k]
    const end = { ...at(0) }
    const T = Math.min(SWITCH_TANGENT_M, Math.abs(at(run.length - 1).s - end.s) * 0.6)
    let far = 1
    while (far < run.length - 1 && Math.abs(at(far).s - end.s) < T) far++
    const q = at(far), reach = Math.abs(q.s - end.s)
    const slope = (q.gl - end.gl) / reach
    if ([-T, T].some((d) => !gameTracks(end.ga + d).some((t) => Math.abs(t - target) < 0.01))) return false
    if (T < 4 || Math.abs(slope) > LEVEL_CROSSING_SLOPE || Math.abs(Math.abs(q.ga - end.ga) - reach) > reach * 0.2) return false
    const shift = target - end.gl
    for (let k = 0; k < run.length; k++) {
      const p = at(k), d = Math.abs(p.s - end.s)
      if (d > SNAP_FADE_M * 2) break
      const base = p.gl + shift * (1 - d / (SNAP_FADE_M * 2))
      const gl = d < T ? target + (slope * (d + T) ** 2) / (4 * T) : base
      ;[p.x, p.z] = shiftLateral(placer, p.x, p.z, p.ga, gl)
      p.ga = placer.track(p.x, p.z)[0]
      p.gl = gl
    }
    const ln = [at(0).x - at(1).x, at(0).z - at(1).z], ll = Math.hypot(ln[0], ln[1]) || 1
    const dir = side === 0 ? -1 : 1
    for (const d of [T / 2, T]) {
      const gl = target + (slope * (T - d) ** 2) / (4 * T)
      const p: Sample = { ...end, s: end.s + dir * d, gl }
      ;[p.x, p.z] = shiftLateral(placer, end.x + (ln[0] / ll) * d, end.z + (ln[1] / ll) * d, end.ga, gl)
      p.ga = placer.track(p.x, p.z)[0]
      if (side === 0) run.unshift(p)
      else run.push(p)
    }
    return true
  }
  for (const pc of pieces) {
    yield
    const ends = pc.ends
    pc.offset = 0
    const run = pc.S.map((p) => ({ ...p }))
    for (const side of [0, 1] as const) {
      if (ends[side] !== 'turnout') continue
      const endP = run[side === 0 ? 0 : run.length - 1]
      const toward = pc.next[side] ?? endP
      const target = nearestTrack(toward.ga, toward.gl)
      if (target === null) {
        ends[side] = 'cut'
        continue
      }
      if (pc.sourceJoins?.[side]) {
        const shift=target-endP.gl
        for(const p of run) {
          const d=Math.abs(p.s-endP.s)
          if(d>SNAP_FADE_M*2) continue
          const gl=p.gl+shift*smootherstep(1-d/(SNAP_FADE_M*2))
          ;[p.x,p.z]=shiftLateral(placer,p.x,p.z,p.ga,gl)
          p.ga=placer.track(p.x,p.z)[0];p.gl=gl
        }
        stats.maxTurnoutErrM=Math.max(stats.maxTurnoutErrM,Math.abs(placer.track(endP.x,endP.z)[1]-target))
        continue
      }
      if (!pc.next[side] && Math.abs(endP.gl - target) < SWITCH_REACH_M && bendAtSwitch(run, side, target)) {
        if (side === 0) pc.offset = 2
        const e = run[side === 0 ? 0 : run.length - 1]
        stats.maxTurnoutErrM = Math.max(stats.maxTurnoutErrM, Math.abs(placer.track(e.x, e.z)[1] - target))
        continue
      }
      const raw = run.map((p) => ({ ...p }))
      const extMid = pc.ext?.[side]?.map((p) => ({ ...p })) ?? []
      const extSpan = pc.next[side] ? Math.abs(pc.next[side]!.s - endP.s) : 0
      const len = Math.min(length(pc) + extSpan, Math.min(TURNOUT_MAX_M, Math.max(TURNOUT_MIN_M, Math.abs(endP.gl - target) * TURNOUT_M_PER_M)))
      const join = { ...(pc.next[side] ?? endP) }
      ;[join.x, join.z] = shiftLateral(placer, join.x, join.z, join.ga, target)
      join.ga = placer.track(join.x, join.z)[0]
      join.gl = target
      if (pc.next[side]) {
        if (side === 0) {
          const prefix = [join, ...extMid.reverse()]
          const prev = run.slice()
          run.length = 0
          appendAll(run, prefix)
          appendAll(run, prev)
          pc.offset = 1 + extMid.length
        } else {
          appendAll(run, extMid)
          run.push(join)
        }
      } else run[side === 0 ? 0 : run.length - 1] = join
      for (const p of run) {
        const d = Math.abs(join.s - p.s)
        if (d > len || p === join) continue
        const w = smootherstep(1 - d / len)
        const gl = p.gl + (target - p.gl) * w
        ;[p.x, p.z] = shiftLateral(placer, p.x, p.z, p.ga, gl)
        p.ga = placer.track(p.x, p.z)[0]
        p.gl = gl
      }
      if (folded(run, side) && !folded(raw, side)) {
        run.length = 0
        appendAll(run, raw)
        if (side === 0) pc.offset = 0
        ends[side] = 'crossing'
        continue
      }
      const [, glBack] = placer.track(join.x, join.z)
      stats.maxTurnoutErrM = Math.max(stats.maxTurnoutErrM, Math.abs(glBack - target))
    }
    for (const e of ends) stats.ends[e]++
    const pts: KitTrackPoint[] = []
    const bed = spanBed.get(pc.way)
    const onSurvey: boolean[] = []
    const overs: number[] = []
    let along = 0
    const ground: { mid: number; high: number; low: number }[] = []
    const groundAt = (k: number) => (ground[k] ??= placer.ground(run[k].x, run[k].z))
    const between = (k: number) => {
      const a = groundAt(k - 1), b = groundAt(k + 1)
      return { low: (a.low + b.low) / 2, mid: (a.mid + b.mid) / 2, high: (a.high + b.high) / 2 }
    }
    for (let k = 0; k < run.length; k++) {
      if (++work % 16 === 0) yield
      const p = run[k]
      if (k > 0) along += Math.hypot(p.x - run[k - 1].x, p.z - run[k - 1].z)
      const g = k % 2 === 1 && k < run.length - 1 && Math.hypot(p.x, p.z) > COARSE_GROUND_FROM_M ? between(k) : groundAt(k)
      const tracks = gameTracks(p.ga)
      const near = tracks.length ? Math.min(...tracks.map((t) => Math.abs(p.gl - t))) : Infinity
      const railY = near < LEVEL_FAR_M ? (placer.railY ? placer.railY(p.x, p.z, p.ga) : placer.line(p.ga).y) : undefined
      const siding = placer.sidingDeck?.(p.ga, p.gl)
      const deck = siding ? placer.line(p.ga).y : placer.deckY?.(p.ga, p.gl)
      const w = deck !== undefined ? 1 : railY === undefined ? 0 : 1 - smootherstep((near - LEVEL_NEAR_M) / (LEVEL_FAR_M - LEVEL_NEAR_M))
      const flat = kitFlatY(g, p.gl)
      let y = w > 0 ? flat + ((deck ?? railY!) - RAIL_STACK_M - flat) * w : flat
      if (w === 0) y = Math.max(y, g.high - BED_OVER_GROUND_M)
      const survey = deck === undefined ? placer.surveyed?.(p.x, p.z) : null
      if (survey) {
        // The bed of the game line is cut free of the bank, and a track in it is level.
        // On the bridge over a street and at its abutments it is level with the line.
        const over = onBridge(survey) ? Math.max(0, survey.over) : Math.min(survey.over, g.high - survey.railY + GAME_BED_M)
        y = survey.railY - RAIL_STACK_M + over * smootherstep((Math.abs(over) - SURVEYED_LEVEL_M[0]) / (SURVEYED_LEVEL_M[1] - SURVEYED_LEVEL_M[0]))
      }
      if (survey && railY !== undefined && railY - RAIL_STACK_M - y > 0 && railY - RAIL_STACK_M - y < LEVEL_WITH_LINE_M) y = railY - RAIL_STACK_M
      if (bed !== undefined) {
        pts.push({ x: p.x, z: p.z, y: bed, span: true, surveyedSpan: true, toe: DECK_TOE_M, along, ga: p.ga, gl: p.gl })
        continue
      }
      const bridge = deckAt(pc.way, p.s)
      if (bridge) y = bridge.base + bridge.rise
      onSurvey.push(Boolean(survey) && !bridge)
      overs.push(survey && !bridge && !onBridge(survey) ? g.high - survey.railY : 0)
      const span = siding === 'separate' || Boolean(survey && !bridge && (survey.openM === 0 || (onBridge(survey) && y - g.low > SPAN_GROUND_M)))
      pts.push({ x: p.x, z: p.z, y, ...(bridge ? { rise: bridge.rise } : {}), ...(span ? { span } : {}), toe: deck !== undefined || (bridge && bridge.rise > 1) || span ? DECK_TOE_M : Math.min(0, g.low - y) - 0.05, along, ga: p.ga, gl: p.gl })
    }
    if (onSurvey.some(Boolean)) {
      const ys = pts.map((p) => p.y)
      pts.forEach((p, k) => {
        if (!onSurvey[k]) return
        const reach = Math.min(SURVEYED_SMOOTH_PTS, k, pts.length - 1 - k)
        let sum = 0
        for (let q = k - reach; q <= k + reach; q++) sum += ys[q]
        const y = Math.max(sum / (2 * reach + 1), groundAt(k).high - SURVEYED_SINK_M)
        p.toe += p.y - y
        p.y = y
        p.toe = Math.min(-0.05, p.toe)
      })
    }
    for (const side of [0, 1] as const) {
      if (ends[side] !== 'dead-end' || !isMouth.has(`${pc.way},${side}`)) continue
      const at = (k: number) => (side === 0 ? k : pts.length - 1 - k), end = pts[at(0)].along
      let level = Infinity, cut = 0
      for (let k = 0; k < pts.length && Math.abs(pts[at(k)].along - end) < MOUTH_BACK_M * 2; k++) level = Math.min(level, overs[at(k)])
      while (cut < pts.length - 2 && overs[at(cut)] > level + MOUTH_GROUND_M && Math.abs(pts[at(cut)].along - end) < MOUTH_BACK_M) cut++
      if (!cut || overs[at(cut)] > level + MOUTH_GROUND_M) continue
      for (let k = cut; k < pts.length && k < cut + SURVEYED_SMOOTH_PTS; k++) pts[at(k)].y = Math.min(pts[at(k)].y, pts[at(Math.min(pts.length - 1, cut + SURVEYED_SMOOTH_PTS))].y)
      if (side === 0) {
        pts.splice(0, cut)
        overs.splice(0, cut)
        pc.offset -= cut
        const from = pts[0].along
        for (const p of pts) p.along -= from
      } else pts.length -= cut
    }
    pc.run = pts
  }

  // 4. Re-stitch: a turnout may have bent a partner away from a junction; move each junction end onto the partner
  //    segment it met (position and height), faded out along the last SNAP_FADE_M, so the join has no gap or step.
  for (let pass = 0; pass < 2; pass++)
    for (const pc of pieces) {
      yield
      for (const side of [0, 1] as const) {
        const link = pc.link[side]
        if (pc.ends[side] !== 'junction' || !link?.pc.run || !pc.run) continue
        const pr = link.pc.run
        const pts = pc.run
        const e = pts[side === 0 ? 0 : pts.length - 1]
        const { a, b, t } = meetsAt(e, pr, link.i + (link.pc.offset ?? 0))
        const qx = a.x + (b.x - a.x) * t, qz = a.z + (b.z - a.z) * t, qy = a.y + (b.y - a.y) * t
        const dx = qx - e.x, dz = qz - e.z, dy = qy - e.y
        if (Math.hypot(dx, dz) < 1e-4 && Math.abs(dy) < 1e-4) continue
        const total = pts[pts.length - 1].along
        const elevatedJoin = high.has(pc.way) || high.has(link.pc.way)
        for (const p of pts) {
          const f = 1 - (side === 0 ? p.along : total - p.along) / SNAP_FADE_M
          if (f <= 0) continue
          p.x += dx * f
          p.z += dz * f
          if (!p.surveyedSpan) p.y += dy * f
          p.toe = p.surveyedSpan || (elevatedJoin && (p.rise ?? 0) > 1) || placer.sidingDeck?.(p.ga, p.gl) || placer.deckY?.(p.ga, p.gl) !== undefined ? DECK_TOE_M : Math.min(0, placer.ground(p.x, p.z).low - p.y) - 0.05
        }
        for (let k = 1; k < pts.length; k++) pts[k].along = pts[k - 1].along + Math.hypot(pts[k].x - pts[k - 1].x, pts[k].z - pts[k - 1].z)
      }
    }
  yield
  if (placer.surveyed || ex.tracksAt) {
    const surveyed = placer.surveyed ?? (() => null)
    const graded = new Set<Piece>()
    for (const pc of pieces) {
      if (pc.run!.some((p) => Math.abs(p.gl) < GRADED_BESIDE_M || surveyed(p.x, p.z))) graded.add(pc)
      yield
    }
    // Grade both approaches with their surveyed span. A yard bridge can cross the
    // lateral grading boundary, leaving one bank to settle independently.
    if (spanBed.size) for (const pc of pieces) {
      for (const link of pc.link) {
        if (link && (spanBed.has(pc.way) || spanBed.has(link.pc.way))) {
          graded.add(pc)
          graded.add(link.pc)
        }
      }
    }
    const eachPoint = function* (at: (p: KitTrackPoint) => number): Steps<Map<Piece, number[]>> {
      const out = new Map<Piece, number[]>()
      for (const pc of graded) {
        const values: number[] = []
        for (const p of pc.run!) {
          values.push(at(p))
          if (values.length % 16 === 0) yield
        }
        out.set(pc, values)
      }
      return out
    }
    const from = new Map([...graded].map((pc) => [pc, pc.run!.map((p) => p.y)]))
    const overBore = (p: KitTrackPoint) => { const v = surveyed(p.x, p.z); return Boolean(v?.cover) && Math.abs(v!.left) < OVER_BORE_M && v!.over > SURVEYED_ABOVE_M }
    // A turnout on a viaduct grades to the deck, even where the terrain drops into an arch.
    const deckBed = (p: KitTrackPoint) => (placer.deckY?.(p.ga, p.gl) ?? -Infinity) - RAIL_STACK_M
    const bore = yield* eachPoint((p) => {
      const bed = deckBed(p)
      if (Number.isFinite(bed)) return bed
      if (p.surveyedSpan) return p.y
      const land = p.rise ? -Infinity : placer.ground(p.x, p.z).high - BED_OVER_GROUND_M
      const above = overBore(p) ? p.y : -Infinity
      return land - p.y > UNDER_OTHER_M ? above : Math.max(above, land)
    })
    const most = yield* eachPoint((p) => {
      const line = gameTracks(p.ga).some((t) => Math.abs(p.gl - t) < BESIDE_GAME_TRACK_M) ? placer.railY?.(p.x, p.z, p.ga) : undefined
      return line === undefined || p.y > line + SURVEYED_ABOVE_M ? Infinity : Math.max(p.y, line - RAIL_STACK_M)
    })
    // Tracks that share sleepers at a switch climb together, or the higher one steps down where they part.
    const segs = new Map<string, { a: KitTrackPoint; b: KitTrackPoint; pts: readonly KitTrackPoint[] }[]>(), cell = (v: number) => Math.floor(v / TWIN_CELL_M)
    for (const pc of graded) pc.run!.forEach((b, k, pts) => {
      if (k === 0) return
      const a = pts[k - 1], key = `${cell((a.x + b.x) / 2)},${cell((a.z + b.z) / 2)}`
      segs.set(key, [...(segs.get(key) ?? []), { a, b, pts }])
    })
    yield
    const twins: { p: KitTrackPoint; a: KitTrackPoint; b: KitTrackPoint; t: number }[] = []
    for (const pc of graded) for (const p of pc.run!) {
      if (++work % 128 === 0) yield
      if (p.rise || Math.abs(p.gl) > GRADED_BESIDE_M) continue
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const { a, b, pts } of segs.get(`${cell(p.x) + i},${cell(p.z) + j}`) ?? []) {
        if (pts === pc.run) continue
        const dx = b.x - a.x, dz = b.z - a.z, t = ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)
        if (t >= 0 && t <= 1 && Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t) < TWIN_M && Math.abs(a.y + (b.y - a.y) * t - p.y) < TWIN_LEVEL_M) twins.push({ p, a, b, t })
      }
    }
    // First cut what stands too high (`up` -1), then fill what lies in the ground or too low beside the roof of the bore (`up` 1).
    for (const up of [-1, 1]) {
      if (up === 1) for (const [pc, least] of bore) pc.run!.forEach((p, k) => { p.y = Math.max(p.y, least[k]) })
      for (let round = 0, moved = true; moved && round < GRADED_ROUNDS; round++) {
        moved = false
        const pull = (p: KitTrackPoint, y: number) => {
          if ((y - p.y) * up <= 0.002) return
          p.y = y
          moved = true
        }
        for (const pc of graded) {
          const pts = pc.run!
          for (let k = 1; k < pts.length; k++) pull(pts[k], pts[k - 1].y - up * (pts[k].along - pts[k - 1].along) * TRACK_GRADE)
          for (let k = pts.length - 2; k >= 0; k--) pull(pts[k], pts[k + 1].y - up * (pts[k + 1].along - pts[k].along) * TRACK_GRADE)
          for (const side of [0, 1] as const) {
            const link = pc.link[side]
            if (pc.ends[side] !== 'junction' || !link?.pc.run || !graded.has(link.pc)) continue
            const e = pts[side === 0 ? 0 : pts.length - 1], { a, b, t } = meetsAt(e, link.pc.run, link.i + (link.pc.offset ?? 0))
            pull(e, a.y + (b.y - a.y) * t)
            const step = e.y - a.y - (b.y - a.y) * t
            pull(a, a.y + step)
            pull(b, b.y + step)
          }
        }
        if (up === 1) for (const { p, a, b, t } of twins) pull(p, a.y + (b.y - a.y) * t)
        if (up === 1) for (const [pc, top] of most) pc.run!.forEach((p, k) => { p.y = Math.min(p.y, top[k]) })
        yield
      }
    }
    // Between the roof of a bore and a game line right after it, the fall is spread over all the way that there is.
    for (const [pc, top] of most) {
      const pts = pc.run!
      const ease = (k: number, from: number) => {
        const floor = overBore(pts[k]) ? pts[k].y : deckBed(pts[k])
        pts[k].y = Math.max(floor, Math.min(pts[k].y, pts[from].y + Math.abs(pts[k].along - pts[from].along) * STEEPEST))
      }
      if (!top.some(Number.isFinite)) continue
      yield
      for (let k = 1; k < pts.length; k++) ease(k, k - 1)
      for (let k = pts.length - 2; k >= 0; k--) ease(k, k + 1)
      const roof = pts.map((p) => (overBore(p) ? p.y : -Infinity))
      const lift = (k: number, from: number) => {
        roof[k] = Math.max(roof[k], roof[from] - Math.abs(pts[k].along - pts[from].along) * STEEPEST)
        if (Math.abs(pts[k].gl) > 1.5 * BESIDE_GAME_TRACK_M) pts[k].y = Math.max(pts[k].y, roof[k])
      }
      for (let k = 1; k < pts.length; k++) lift(k, k - 1)
      for (let k = pts.length - 2; k >= 0; k--) lift(k, k + 1)
    }
    for (const [pc, was] of from) {
      yield
      pc.run!.forEach((p, k) => {
        if (Number.isFinite(deckBed(p))) p.toe = DECK_TOE_M
        else if (!p.span && (p.toe > DECK_TOE_M || !p.rise)) p.toe -= p.y - was[k]
      })
    }
    // The roof carries the ballast. Down to the ground beside the headwall it would hang in the mouth of the bore.
    for (const [pc] of from) for (const p of pc.run!) {
      if (++work % 32 === 0) yield
      if (gameTracks(p.ga).some((t) => Math.abs(p.gl - t) < OVER_BORE_M) && p.y - (placer.railY?.(p.x, p.z, p.ga) ?? Infinity) > SURVEYED_ABOVE_M) p.toe = Math.max(p.toe, DECK_TOE_M)
    }
    for (const [pc] of from) for (const [k, p] of pc.run!.entries()) {
      if (++work % 16 === 0) yield
      const pts = pc.run!, t = nearestTrack(p.ga, p.gl), v = surveyed(p.x, p.z)
      if (p.span || p.rise || t === null || !v || Math.abs(p.gl - t) > WALL_REACH_M || p.y - v.railY < WALL_RISE_M) continue
      if (v.cover) { p.toe = Math.max(p.toe, DECK_TOE_M); continue }
      const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1
      const edge = (f: number) => ({ x: p.x + ((b.z - a.z) / l) * f * WALL_EDGE_M, z: p.z - ((b.x - a.x) / l) * f * WALL_EDGE_M })
      const f = ([1, -1] as const).reduce((m, n) => { const off = (q: { x: number; z: number }) => Math.abs(placer.track(q.x, q.z)[1] - t); return off(edge(n)) < off(edge(m)) ? n : m }), q = edge(f)
      const [ga, gl] = placer.track(q.x, q.z)
      if (p.y - placer.ground(q.x, q.z).low < WALL_GROUND_M || gameTracks(ga).some((m) => Math.abs(gl - m) < WALL_LINE_M)) continue
      p.wall = f
      p.toe = Math.max(p.toe, DECK_TOE_M)
    }
  }

  // Under a surveyed span the ground samples can plunge into the cut between
  // shoulders. Carry the lower bed on the grade between them, keeping the toe
  // on the ground and leaving at least 5.5 m between the two track beds.
  if (spanBed.size) {
    const spans = pieces.flatMap(pc => spanBed.has(pc.way) ? pc.run! : [])
    for (const pc of pieces) {
      const pts = pc.run!
      if (spanBed.has(pc.way) || pts.length < 3) continue
      yield
      const under = (p: KitTrackPoint) => spans.find(q => q.y - p.y > UNDER_SPAN_BED_GAP_M && Math.hypot(p.x - q.x, p.z - q.z) < KIT_TRACK_STEP_M)
      for (let k = 1; k < pts.length - 1; k++) {
        const deck = under(pts[k])
        if (!deck) continue
        const start = k - 1
        while (k < pts.length - 1 && under(pts[k])) k++
        const a = pts[start], b = pts[k]
        for (let j = start + 1; j < k; j++) {
          const p = pts[j], f = (p.along - a.along) / (b.along - a.along || 1)
          const lift = Math.max(0, Math.min(deck.y - UNDER_SPAN_BED_GAP_M, a.y + (b.y - a.y) * f) - p.y)
          p.y += lift
          p.toe -= lift
        }
      }
    }
  }

  // 5. Buffer stops, tunnel mouths and checks. Tracks side by side into one tunnel end at one headwall.
  const intoTunnel = pieces.flatMap((pc) => ([0, 1] as const).filter((side) => pc.ends[side] === 'dead-end' && isMouth.has(`${pc.way},${side}`)).map((side) => ({ pc, side })))
  const headOf = ({ pc, side }: (typeof intoTunnel)[number]) => {
    const pts = pc.run!, a = pts[side === 0 ? 0 : pts.length - 1], b = pts[side === 0 ? 1 : pts.length - 2], l = Math.hypot(a.x - b.x, a.z - b.z) || 1
    return { x: a.x, z: a.z, dx: (a.x - b.x) / l, dz: (a.z - b.z) / l }
  }
  const twin = new Map<Piece, Piece>()
  for (const m of intoTunnel) for (const o of intoTunnel) {
    if (m === o || m.pc.run!.length < 4 || o.pc.run!.length < 4) continue
    const a = headOf(m), b = headOf(o), ahead = (a.x - b.x) * b.dx + (a.z - b.z) * b.dz
    if (a.dx * b.dx + a.dz * b.dz < 0.95 || ahead < 0.5 || ahead > MOUTH_BACK_M || Math.abs((a.x - b.x) * b.dz - (a.z - b.z) * b.dx) > MOUTH_PAIR_M) continue
    twin.set(m.pc, o.pc)
    twin.set(o.pc, m.pc)
    const pts = m.pc.run!, tip = () => pts[m.side === 0 ? 0 : pts.length - 1], over = (p: KitTrackPoint) => (p.x - b.x) * b.dx + (p.z - b.z) * b.dz
    let last = { ...tip() }
    while (pts.length > 3 && over(tip()) > 0) last = m.side === 0 ? pts.shift()! : pts.pop()!
    const p = tip(), f = over(p) / (over(p) - over(last))
    if (f > 0.02) pts[m.side === 0 ? 'unshift' : 'push']({ ...p, x: p.x + (last.x - p.x) * f, z: p.z + (last.z - p.z) * f, y: p.y, along: p.along + (last.along - p.along) * f, ga: p.ga + (last.ga - p.ga) * f, gl: p.gl + (last.gl - p.gl) * f })
    const from = pts[0].along
    for (const q of pts) q.along -= from
  }
  /** The arrival line passes over the end, too low for a tunnel under it. */
  const underArrival = (e: KitTrackEndPoint) => {
    for (let along = -Math.hypot(e.x, e.z) - 60; along < -Math.hypot(e.x, e.z) + 60; along += 6) {
      const p = placer.line(along)
      if (Math.hypot(p.x - e.x, p.z - e.z) < MOUTH_ARRIVAL_M && (p.y ?? 0) - e.y < MOUTH_ARRIVAL_M * 2) return true
    }
    return false
  }
  const mouthRise = (e: KitTrackEndPoint) => Math.max(...MOUTH_LOOK_M.map((m) => placer.ground(e.x + e.dx * m, e.z + e.dz * m).high)) - e.y
  for (const pc of pieces) {
    yield
    const pts = pc.run!
    const ends = pc.ends
    const total = pts[pts.length - 1].along
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i]
      if (ex.onSlab?.(p.x * placer.fx + p.z * placer.fz, p.x * placer.lx + p.z * placer.lz)) {
        p.toe = Math.max(p.toe, DECK_TOE_M)
      }
      const inTaper = ends.some((e, side) => e === 'turnout' && (side === 0 ? p.along : total - p.along) <= TURNOUT_MAX_M + KIT_TRACK_STEP_M)
      if (!inTaper && onBallast(p.ga, p.gl, slopeAt(pts, i), alongSlope(pts, i))) stats.ballastOverlaps++
    }
    for (const side of [0, 1] as const) {
      if (ends[side] !== 'dead-end') continue
      const a = pts[side === 0 ? 0 : pts.length - 1], b = pts[side === 0 ? Math.min(1, pts.length - 1) : Math.max(0, pts.length - 2)]
      const dl = Math.hypot(a.x - b.x, a.z - b.z) || 1
      const end = { x: a.x, z: a.z, y: a.y, dx: (a.x - b.x) / dl, dz: (a.z - b.z) / dl }
      const other = twin.get(pc), beside = other && intoTunnel.find((m) => m.pc === other)
      const rise = Math.max(mouthRise(end), beside ? mouthRise({ ...headOf(beside), y: end.y }) : 0)
      if (isMouth.has(`${pc.way},${side}`) && rise > MOUTH_MIN_RISE_M && !underArrival(end)) {
        // Beside the game line the tunnel starts farther in, where its headwall is clear of the train.
        const clear = () => { const [ga, gl] = placer.track(end.x, end.z), t = nearestTrack(ga, gl); return t === null || Math.abs(gl - t) > MOUTH_LINE_CLEAR_M }
        const add = side === 0 ? 'unshift' : 'push', sign = side === 0 ? -1 : 1
        for (let d = MOUTH_STEP_M; d <= MOUTH_LATER_M && !clear(); d += MOUTH_STEP_M) {
          end.x = a.x + end.dx * d
          end.z = a.z + end.dz * d
          const [ga, gl] = placer.track(end.x, end.z)
          pts[add]({ ...a, x: end.x, z: end.z, along: a.along + sign * d, ga, gl })
        }
        const from = pts[0].along
        for (const q of pts) q.along -= from
        const room: [number, number] = [Infinity, Infinity]
        for (const [i, f] of [[0, 1], [1, -1]] as const) for (const d of [2, 4, 6, 8, 10, 12]) {
          const x = end.x + end.dz * f * d, z = end.z - end.dx * f * d, [ga, gl] = placer.track(x, z), near = nearestTrack(ga, gl)
          if (near !== null && Math.abs(gl - near) < MOUTH_TRACK_CLEAR_M) { room[i] = d - 1; break }
        }
        out.mouths!.push({ ...end, room })
        continue
      }
      const t = nearestTrack(a.ga, a.gl)
      if (t !== null && Math.abs(a.gl - t) < BUFFER_GAUGE_M) {
        stats.blockedBuffers++
        continue
      }
      out.buffers.push({ ...end, run: out.runs.length, end: side })
    }
    out.runs.push({ way: pc.way, pts, ends })
    stats.runs++
  }
}

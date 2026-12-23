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

/** A cross-section of the game line at route distance `s`. A terminus has two branches: arrival 0, departure 1. */
export interface KitLineRow {
  s: number
  branch: number
  x: number
  z: number
  lx: number
  lz: number
  railY: number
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
}

export interface KitTrackExclusion {
  trackEndAlong: number
  rails: { along0: number; along1: number; left: number }[]
  /** Game ballast. `shared` ballast also carries surveyed tracks: only a copy of a game track is left out there. */
  ballast: { along0: number; along1: number; left0: number; left1: number; shared?: boolean }[]
  /** Game turnouts: the lateral offset eases from `left0` at `along0` to `left1` at `along1`. */
  turnouts?: { along0: number; along1: number; left0: number; left1: number }[]
}

/** Lateral offsets of every game track at route distance `ga` from the stop, turnouts included. */
export function gameTracksAt(ex: Pick<KitTrackExclusion, 'trackEndAlong' | 'rails' | 'turnouts'>, ga: number): number[] {
  if (ga >= ex.trackEndAlong) return []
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

export interface KitTrackGraph {
  runs: KitTrackRun[]
  /** Buffer stops at real dead ends: position, bed base height and the direction the track ends in. */
  buffers: { x: number; z: number; y: number; dx: number; dz: number }[]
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
const MIN_RUN_M = 30
/** On shared ballast a surveyed track this close to a game track, and running along it, is that game track. */
const SAME_TRACK_M = 2.4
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
const LEVEL_NEAR_M = 4
const LEVEL_FAR_M = 9
/** The bed of a track on a viaduct ends on its deck. */
const DECK_TOE_M = -0.5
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

/** Decode kit rail rows (decimetre [along, left] pairs) and snap way ends onto other ways. */
function stitch(rows: readonly number[][]): { ways: [number, number][][]; endDegree: number[][]; snapped: number } {
  const ways = rows.map((r) => {
    const out: [number, number][] = []
    for (let i = 0; i + 1 < r.length; i += 2) out.push([r[i] / 10, r[i + 1] / 10])
    return out
  }).filter((w) => w.length >= 2)
  const key = (p: [number, number]) => `${Math.round(p[0] * 10)},${Math.round(p[1] * 10)}`
  const degree = new Map<string, number>()
  for (const w of ways) w.forEach((p, i) => degree.set(key(p), (degree.get(key(p)) ?? 0) + (i === 0 || i === w.length - 1 ? 1 : 2)))
  let snapped = 0
  const endDegree: number[][] = ways.map(() => [0, 0])
  ways.forEach((w, wi) => {
    for (const side of [0, 1] as const) {
      const i = side === 0 ? 0 : w.length - 1
      const deg = degree.get(key(w[i])) ?? 1
      endDegree[wi][side] = deg
      if (deg !== 1) continue
      let best = { d: Infinity, q: w[i] }
      ways.forEach((v, vi) => {
        if (vi === wi) return
        const n = nearestOnPolyline(w[i], v)
        if (n.d < best.d) best = n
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
      endDegree[wi][side] = 2
      snapped++
    }
  })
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
export function* buildKitTrackGraph(rows: readonly number[][], placer: KitTrackPlacer, ex: KitTrackExclusion, maxDistM: number, out: KitTrackGraph): Generator<void, void, void> {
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
  out.stats = stats
  const besideLine = (ga: number, gl: number) => ex.ballast.some((b) => ga > b.along0 && ga < b.along1 && gl - BED_TOE_HALF_M < b.left1 + 0.5 && gl + BED_TOE_HALF_M > b.left0 - 0.5)
  const onBallast = (ga: number, gl: number, slope = 0, along = 0) => ex.ballast.some((b) =>
    ga > b.along0 && ga < b.along1 && gl - BED_TOE_HALF_M < b.left1 + 0.5 && gl + BED_TOE_HALF_M > b.left0 - 0.5 &&
    (!b.shared || slope > LEVEL_CROSSING_SLOPE || runsAlong(ga, gl, along)))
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
  const atEdge = (p: Sample) => Math.hypot(p.a, p.l) > maxDistM - EDGE_TOL_M
  const { ways, endDegree, snapped } = stitch(rows)
  stats.snapped = snapped
  let work = 0

  // 1. Pieces: maximal runs of drawn samples along each way, with what lies beyond each end.
  let pieces: Piece[] = []
  for (let wi = 0; wi < ways.length; wi++) {
    const dense = densify(ways[wi], KIT_TRACK_STEP_M)
    const S: Sample[] = []
    let s = 0
    for (let i = 0; i < dense.length; i++) {
      if (++work % 32 === 0) yield
      const [a, l] = dense[i]
      if (i > 0) s += Math.hypot(a - dense[i - 1][0], l - dense[i - 1][1])
      const x = placer.fx * a + placer.lx * l
      const z = placer.fz * a + placer.lz * l
      const [ga, gl] = placer.track(x, z)
      S.push({ a, l, x, z, ga, gl, s, state: 'draw' })
    }
    for (let i = 0; i < S.length; i++) S[i].state = Math.hypot(S[i].a, S[i].l) > maxDistM ? 'out' : onBallast(S[i].ga, S[i].gl, slopeAt(S, i), alongSlope(S, i)) ? 'cover' : 'draw'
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
        if (n < 0 || n >= S.length) return [atEdge(S[k]) ? 'kit-edge' : endDegree[wi][side] === 1 ? 'dead-end' : 'junction', null]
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
      pieces.push({ way: wi, S: S.slice(i0, i1 + 1), ends: [e0, e1], next: [n0, n1], link: [null, null] })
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
      if (open && (length(pc) < MIN_RUN_M || stubs.has(pc))) {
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
    for (const pc of pieces)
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
        if (pc.ends[side] !== 'dead-end' || pc.S.length < 2 || length(pc) < MIN_RUN_M) continue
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
          run.unshift(join, ...extMid.reverse())
          pc.offset = 1 + extMid.length
        } else {
          run.push(...extMid, join)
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
        run.splice(0, run.length, ...raw)
        if (side === 0) pc.offset = 0
        ends[side] = 'crossing'
        continue
      }
      const [, glBack] = placer.track(join.x, join.z)
      stats.maxTurnoutErrM = Math.max(stats.maxTurnoutErrM, Math.abs(glBack - target))
    }
    for (const e of ends) stats.ends[e]++
    const pts: KitTrackPoint[] = []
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
      const deck = placer.deckY?.(p.ga, p.gl)
      const w = deck !== undefined ? 1 : railY === undefined ? 0 : 1 - smootherstep((near - LEVEL_NEAR_M) / (LEVEL_FAR_M - LEVEL_NEAR_M))
      const flat = kitFlatY(g, p.gl)
      const y = w > 0 ? flat + ((deck ?? railY!) - RAIL_STACK_M - flat) * w : flat
      pts.push({ x: p.x, z: p.z, y, toe: deck !== undefined ? DECK_TOE_M : Math.min(0, g.low - y) - 0.05, along, ga: p.ga, gl: p.gl })
    }
    pc.run = pts
  }

  // 4. Re-stitch: a turnout may have bent a partner away from a junction; move each junction end onto the partner
  //    segment it met (position and height), faded out along the last SNAP_FADE_M, so the join has no gap or step.
  for (let pass = 0; pass < 2; pass++)
    for (const pc of pieces)
      for (const side of [0, 1] as const) {
        const link = pc.link[side]
        if (pc.ends[side] !== 'junction' || !link?.pc.run || !pc.run) continue
        const pr = link.pc.run
        const j = Math.max(0, Math.min(pr.length - 2, link.i + (link.pc.offset ?? 0)))
        const pts = pc.run
        const e = pts[side === 0 ? 0 : pts.length - 1]
        let best = { d: Infinity, k: j, t: 0 }
        for (let k = Math.max(0, j - 2); k <= Math.min(pr.length - 2, j + 2); k++) {
          const a = pr[k], b = pr[k + 1]
          const ux = b.x - a.x, uz = b.z - a.z
          const t = Math.max(0, Math.min(1, ((e.x - a.x) * ux + (e.z - a.z) * uz) / (ux * ux + uz * uz || 1)))
          const d = Math.hypot(e.x - a.x - ux * t, e.z - a.z - uz * t)
          if (d < best.d) best = { d, k, t }
        }
        const a = pr[best.k], b = pr[best.k + 1]
        const qx = a.x + (b.x - a.x) * best.t, qz = a.z + (b.z - a.z) * best.t, qy = a.y + (b.y - a.y) * best.t
        const dx = qx - e.x, dz = qz - e.z, dy = qy - e.y
        if (Math.hypot(dx, dz) < 1e-4 && Math.abs(dy) < 1e-4) continue
        const total = pts[pts.length - 1].along
        for (const p of pts) {
          const f = 1 - (side === 0 ? p.along : total - p.along) / SNAP_FADE_M
          if (f <= 0) continue
          p.x += dx * f
          p.z += dz * f
          p.y += dy * f
          p.toe = placer.deckY?.(p.ga, p.gl) !== undefined ? DECK_TOE_M : Math.min(0, placer.ground(p.x, p.z).low - p.y) - 0.05
        }
        for (let k = 1; k < pts.length; k++) pts[k].along = pts[k - 1].along + Math.hypot(pts[k].x - pts[k - 1].x, pts[k].z - pts[k - 1].z)
      }
  yield

  // 5. Buffer stops and checks.
  for (const pc of pieces) {
    const pts = pc.run!
    const ends = pc.ends
    const total = pts[pts.length - 1].along
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i]
      const inTaper = ends.some((e, side) => e === 'turnout' && (side === 0 ? p.along : total - p.along) <= TURNOUT_MAX_M + KIT_TRACK_STEP_M)
      if (!inTaper && onBallast(p.ga, p.gl, slopeAt(pts, i), alongSlope(pts, i))) stats.ballastOverlaps++
    }
    for (const side of [0, 1] as const) {
      if (ends[side] !== 'dead-end') continue
      const a = pts[side === 0 ? 0 : pts.length - 1], b = pts[side === 0 ? Math.min(1, pts.length - 1) : Math.max(0, pts.length - 2)]
      const dl = Math.hypot(a.x - b.x, a.z - b.z) || 1
      const t = nearestTrack(a.ga, a.gl)
      if (t !== null && Math.abs(a.gl - t) < BUFFER_GAUGE_M) {
        stats.blockedBuffers++
        continue
      }
      out.buffers.push({ x: a.x, z: a.z, y: a.y, dx: (a.x - b.x) / dl, dz: (a.z - b.z) / dl })
    }
    out.runs.push({ way: pc.way, pts, ends })
    stats.runs++
  }
}

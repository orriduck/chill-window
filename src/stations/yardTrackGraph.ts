import { DOUBLE_TRACK_SPACING_M } from '../world/GlobalRailNetwork'

/**
 * Station yard track graph in line coordinates: `z` metres along the line from the stop, `x` metres left of Track 1.
 * Every siding is a straight track that leaves its parent track (Track 2 for the first siding, the next inner siding
 * for the others) through a turnout: an S-curve whose tangent matches both tracks, so rails, bed and sleepers run
 * on without a gap or a kink. The turnouts form a ladder at each throat and stay clear of every platform.
 */

export interface YardLadderInput {
  /** Siding centre lines, inner (next to Track 2) to outer. */
  sidingXs: readonly number[]
  /** Platforms the turnouts must not cross: x and z spans. */
  platforms: readonly { x0: number; x1: number; z0: number; z1: number }[]
  /** Innermost siding extent when no platform needs more: [z at the -z throat, z at the +z throat]. */
  defaultSpan: readonly [number, number]
  /** Dead-end station: every siding runs to the buffers at this z and has no turnout beyond it. */
  terminusEndZ?: number
}

export interface YardSiding {
  x: number
  z0: number
  z1: number
}

export interface YardTurnout {
  /** Index of the parent siding, or -1 for Track 2. */
  parent: number
  /** Index of the siding it feeds. */
  child: number
  /** z where the curve leaves the parent track. */
  zParent: number
  /** z where the curve reaches the siding's straight end (the curve spans zParent..zChild). */
  zChild: number
}

export interface YardTrackGraph {
  sidings: YardSiding[]
  turnouts: YardTurnout[]
}

/** Straight track kept between a turnout landing and the end of its parent siding. */
export const YARD_LADDER_GAP_M = 6
/** Turnout length per metre of lateral shift: smootherstep's steepest slope is 1.875 / 10, about 1:5.3. */
export const YARD_TURNOUT_M_PER_M = 10
export const YARD_TURNOUT_MIN_M = 42
export const YARD_TURNOUT_MAX_M = 90
const PLATFORM_CLEAR_M = 3

/** Turnout length for a lateral shift of `dx` metres. */
export function turnoutLengthM(dx: number): number {
  return Math.min(YARD_TURNOUT_MAX_M, Math.max(YARD_TURNOUT_MIN_M, Math.abs(dx) * YARD_TURNOUT_M_PER_M))
}

export const smootherstep01 = (t: number): number => {
  const u = Math.min(1, Math.max(0, t))
  return u * u * u * (u * (u * 6 - 15) + 10)
}

/**
 * Ladder at one throat (`dir` -1: the -z end, +1: the +z end) in outward distance `u = dir * z`. A siding's straight
 * end `u_k` must clear the platforms its turnout crosses, and its turnout must land on the parent's straight part:
 * `u_parent >= u_k + L_k + gap`. Sidings take the longest straight the ladder allows.
 */
function solveThroat(inp: YardLadderInput, dir: -1 | 1, parentX: readonly number[]): { u: number[]; L: number[] } {
  const n = inp.sidingXs.length
  const L = inp.sidingXs.map((x, k) => turnoutLengthM(x - parentX[k]))
  const own = inp.sidingXs.map((x, k) => {
    const lo = Math.min(x, parentX[k]), hi = Math.max(x, parentX[k])
    let need = -Infinity
    for (const p of inp.platforms) {
      if (p.x1 <= lo || p.x0 >= hi) continue
      need = Math.max(need, (dir > 0 ? p.z1 : -p.z0) + PLATFORM_CLEAR_M)
    }
    return need
  })
  let u0 = dir > 0 ? inp.defaultSpan[1] : -inp.defaultSpan[0]
  let drop = 0
  for (let k = 0; k < n; k++) {
    if (k > 0) drop += L[k] + YARD_LADDER_GAP_M
    u0 = Math.max(u0, own[k] + drop)
  }
  const u = [u0]
  for (let k = 1; k < n; k++) u.push(u[k - 1] - L[k] - YARD_LADDER_GAP_M)
  return { u, L }
}

export function solveYardTrackGraph(inp: YardLadderInput): YardTrackGraph {
  const n = inp.sidingXs.length
  if (!n) return { sidings: [], turnouts: [] }
  const parentX = inp.sidingXs.map((_, k) => (k === 0 ? -DOUBLE_TRACK_SPACING_M : inp.sidingXs[k - 1]))
  const lo = solveThroat(inp, -1, parentX)
  const hi = inp.terminusEndZ === undefined ? solveThroat(inp, 1, parentX) : null
  const sidings: YardSiding[] = []
  const turnouts: YardTurnout[] = []
  const index: number[] = []
  for (let k = 0; k < n; k++) {
    const z0 = -lo.u[k]
    const z1 = hi ? hi.u[k] : inp.terminusEndZ!
    if (z1 - z0 < 20 || (k > 0 && index[k - 1] < 0)) {
      index.push(-1)
      continue
    }
    index.push(sidings.length)
    const me = sidings.length
    const parent = k === 0 ? -1 : index[k - 1]
    sidings.push({ x: inp.sidingXs[k], z0, z1 })
    turnouts.push({ parent, child: me, zParent: z0 - lo.L[k], zChild: z0 })
    if (hi) turnouts.push({ parent, child: me, zParent: z1 + hi.L[k], zChild: z1 })
  }
  return { sidings, turnouts }
}

/** Lateral position of a turnout at `z` (between zParent and zChild); `parentX(z)` is the parent track there. */
export function turnoutXAt(t: YardTurnout, g: YardTrackGraph, z: number, track2X: (z: number) => number): number {
  const px = t.parent < 0 ? track2X(z) : g.sidings[t.parent].x
  const cx = g.sidings[t.child].x
  const s = smootherstep01((z - t.zParent) / (t.zChild - t.zParent))
  return px + (cx - px) * s
}

/** Centre-line samples [z, x] of every yard track (sidings, then turnouts), about `stepM` apart, for geometry and checks. */
export function yardTrackPaths(g: YardTrackGraph, track2X: (z: number) => number, stepM = 2): { kind: 'siding' | 'turnout'; pts: [number, number][] }[] {
  const out: { kind: 'siding' | 'turnout'; pts: [number, number][] }[] = []
  for (const s of g.sidings) {
    const n = Math.max(1, Math.ceil((s.z1 - s.z0) / stepM))
    const pts: [number, number][] = []
    for (let i = 0; i <= n; i++) pts.push([s.z0 + ((s.z1 - s.z0) * i) / n, s.x])
    out.push({ kind: 'siding', pts })
  }
  for (const t of g.turnouts) {
    const n = Math.max(2, Math.ceil(Math.abs(t.zChild - t.zParent) / stepM))
    const pts: [number, number][] = []
    for (let i = 0; i <= n; i++) {
      const z = t.zParent + ((t.zChild - t.zParent) * i) / n
      pts.push([z, turnoutXAt(t, g, z, track2X)])
    }
    out.push({ kind: 'turnout', pts })
  }
  return out
}

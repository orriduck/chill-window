import { GLOBAL_STATIONS } from './GlobalRailNetwork'
import { surveyedLineAt, surveyedSecondTrackDrop } from './surveyedRail'
import { terminusFoldNear, type TerminusFold } from './terminus'
import { evaluateTrack2LateralOffset } from './WorldSpline'

interface Point { worldPos: { x: number; y: number; z: number }; tangent: { x: number; z: number }; flatLeft: { x: number; z: number } }
export interface LinePoints { sampleLocal(s: number): Point; bostonDeparture?: boolean; getRebaseVersion?(): number }

/** Nearer than this to a track at another height, there is no room for the second track. */
const ROOM_M = 3
const LEVEL_M = 0.3
/** Closer than this to the travelled track, it is one track. */
export const ONE_TRACK_M = 0.02
const LOOK_M = 10
/** The two branches of a folded line run beside each other for at most this far. */
export const SHARED_WAY_M = 4_000
const REACH_M = SHARED_WAY_M + 1_000

/** Place of (x, z) at `s` beside the other branch of a folded line: `left` of it, `at` that route distance. */
export function besideBranch(line: LinePoints, fold: TerminusFold, s: number, x: number, z: number): { left: number; at: number; y: number } {
  let at = 2 * fold.foldS - s, left = 0, y = 0
  for (let k = 0; k < 4; k++) {
    const p = line.sampleLocal(s > fold.foldS ? Math.min(at, fold.foldS - 0.3) : Math.max(at, fold.throatS)), dx = x - p.worldPos.x, dz = z - p.worldPos.z
    left = dx * p.flatLeft.x + dz * p.flatLeft.z
    y = p.worldPos.y
    at += dx * p.tangent.x + dz * p.tangent.z
  }
  return { left, at, y }
}

/** Where the right-hand track of a folded line changes: up to `from` metres past the fold it is the other branch, from there on the second track of the branch itself. */
export interface SharedWay { from: number; level: boolean; up: Record<'in' | 'out', number> }
/** Without a survey, the branch that the train does not use takes the height of the other one. */
export const levelledAt = (fold: TerminusFold): boolean => !surveyedLineAt(fold.throatS + 1)
const SWAP_SIDE_M = 0.8
/** The land follows the travelled branch, and a bed 0.2 m lower already lies in it. */
const SWAP_STEP_M = 0.1
const SWAP_M = 100
const ways = new Map<number, { version: number; way: SharedWay | null }>()

/** Null where the branches part before they get in the way of each other. */
export function sharedWay(line: LinePoints, fold: TerminusFold): SharedWay | null {
  const version = line.getRebaseVersion?.() ?? 0, known = ways.get(fold.stationIndex1Based)
  if (known?.version === version) return known.way
  const level = levelledAt(fold)
  let clash = false, from = 0
  for (let s = fold.throatS + LOOK_M; s < fold.throatS + SHARED_WAY_M; s += LOOK_M) {
    const p = line.sampleLocal(s), { left, at, y } = besideBranch(line, fold, s, p.worldPos.x, p.worldPos.z), up = Math.abs(p.worldPos.y - y), own = evaluateTrack2LateralOffset(s), its = evaluateTrack2LateralOffset(at)
    if (up > LEVEL_M && [left + its, left + own, left + its + own].some((d) => Math.abs(d) < ROOM_M)) clash = true
    if (Math.abs(left + own) < SWAP_SIDE_M && Math.abs(left + its) < SWAP_SIDE_M && (level || up < SWAP_STEP_M)) from = s - fold.foldS
  }
  const up = (s: number) => { const p = line.sampleLocal(s); return level ? 0 : besideBranch(line, fold, s, p.worldPos.x, p.worldPos.z).y - p.worldPos.y }
  const way = clash && from ? { from, level, up: { in: up(fold.foldS - from), out: up(fold.foldS + from) } } : null
  ways.set(fold.stationIndex1Based, { version, way })
  return way
}

const reversals = GLOBAL_STATIONS.some((s) => s.reversal !== null)
const ease = (t: number): number => { const c = Math.min(1, Math.max(0, t)); return c * c * c * (c * (c * 6 - 15) + 10) }

export interface SecondTrack { m: number; up: number }

/** The second track on the right of the travelled one: metres to it, and how much higher it lies. Null where there is none. */
export function secondTrackAt(line: LinePoints, s: number): SecondTrack | null {
  if (surveyedSecondTrackDrop(s) > 0) return null
  const m = evaluateTrack2LateralOffset(s), fold = reversals && !line.bostonDeparture ? terminusFoldNear(s, REACH_M) : null, past = fold ? Math.abs(s - fold.foldS) : 0
  if (fold && past > fold.throatS - fold.foldS - 1e-6) {
    const way = sharedWay(line, fold)
    if (way && past < way.from) return null
    if (way && past < way.from + SWAP_M) {
      const p = line.sampleLocal(s), b = besideBranch(line, fold, s, p.worldPos.x, p.worldPos.z), w = ease((past - way.from) / SWAP_M)
      return { m: -b.left + (m + b.left) * w, up: way.up[s > fold.foldS ? 'out' : 'in'] * (1 - w) }
    }
  }
  return m > ONE_TRACK_M ? { m, up: 0 } : null
}

/** Nearer than this to the second track of the travelled branch, a track of the other branch stands in its way. */
export const APART_M = 4

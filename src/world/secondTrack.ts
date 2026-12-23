import { GLOBAL_STATIONS } from './GlobalRailNetwork'
import { surveyedSecondTrackDrop } from './surveyedRail'
import { terminusFoldNear, type TerminusFold } from './terminus'
import { evaluateTrack2LateralOffset } from './WorldSpline'

interface Point { worldPos: { x: number; y: number; z: number }; tangent: { x: number; z: number }; flatLeft: { x: number; z: number } }
export interface LinePoints { sampleLocal(s: number): Point; bostonDeparture?: boolean; getRebaseVersion?(): number }

/** Nearer than this to a track at another height, there is no room for the second track. */
const ROOM_M = 3
const LEVEL_M = 0.3
/** Closer than this to the travelled track, it is one track. */
export const ONE_TRACK_M = 0.02
/** The second track leaves the travelled one over this length. */
const JOIN_M = 120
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

const ends = new Map<number, { version: number; end: number }>()

/** Metres past the fold up to which each branch has one track only: the other branch lies there at another height. */
function oneTrackEnd(line: LinePoints, fold: TerminusFold): number {
  const version = line.getRebaseVersion?.() ?? 0, known = ends.get(fold.stationIndex1Based)
  if (known?.version === version) return known.end
  let end = 0
  for (let s = fold.throatS; s < fold.throatS + SHARED_WAY_M; s += LOOK_M) {
    const p = line.sampleLocal(s), { left, at, y } = besideBranch(line, fold, s, p.worldPos.x, p.worldPos.z)
    if (Math.abs(p.worldPos.y - y) > LEVEL_M && (Math.abs(left + evaluateTrack2LateralOffset(at)) < ROOM_M || Math.abs(left + evaluateTrack2LateralOffset(s)) < ROOM_M || Math.abs(left + evaluateTrack2LateralOffset(at) + evaluateTrack2LateralOffset(s)) < ROOM_M)) end = s + LOOK_M - fold.foldS
  }
  ends.set(fold.stationIndex1Based, { version, end })
  return end
}

const reversals = GLOBAL_STATIONS.some((s) => s.reversal !== null)

/** Metres from the travelled track to the drawn second one on its right, or null where there is none. */
export function secondTrackAt(line: LinePoints, s: number): number | null {
  if (surveyedSecondTrackDrop(s) > 0) return null
  let m = evaluateTrack2LateralOffset(s)
  const fold = reversals && !line.bostonDeparture ? terminusFoldNear(s, REACH_M) : null
  if (fold) {
    const end = oneTrackEnd(line, fold), past = Math.abs(s - fold.foldS)
    if (end && past > fold.throatS - fold.foldS - 1e-6 && past < end + JOIN_M) {
      const t = Math.max(0, (past - end) / JOIN_M)
      m *= t * t * t * (t * (t * 6 - 15) + 10)
    }
  }
  return m > ONE_TRACK_M ? m : null
}

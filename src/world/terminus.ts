import { GLOBAL_LOOP_LENGTH_M, GLOBAL_STATIONS, getStationStopS, type ReversalMode } from './GlobalRailNetwork'
import { sectionStartS } from './openStations'

/**
 * Reversing stations: dead-end termini (`mode === 'terminus'`, e.g. Zürich HB, future Budapest-Keleti) and
 * through-reversal / Keilbahnhof wedge stations (`mode === 'through-reverse'`, e.g. Sargans).
 *
 * Route distance `s` stays monotonic in both modes: past the fold point `foldS` (`stopS + TERMINUS_BUFFER_AHEAD_M`,
 * snapped to the 4 m knot grid) the path retraces the platform track (the "return" range), crosses over to the
 * other main-line track at the throat, then leaves the inbound line in the "junction" range:
 *
 *   s:  ... inbound ... stopS  foldS ── return (mirror of inbound) ── throatS ── junction ── outbound ...
 *
 * Dead-end vs through-reverse split:
 * - `'terminus'`: tracks and platforms terminate at buffer stops ahead of `stopS` (`terminusEndAlong(stopS)` is finite).
 * - `'through-reverse'`: tracks and platforms continue past `stopS` with NO buffer wall (`terminusEndAlong(stopS) === Infinity`),
 *   while still sharing the spline fold (`foldS`), return retrace (`TERMINUS_STUB_M`), and consist reversal.
 *
 * East-end & west-end orientation invariance:
 * Because `s` increases along the inbound direction of travel and every station's local frame aligns `+Z` (`+along`)
 * with its inbound travel bearing, both east-end dead-end termini (arriving eastbound, e.g. Zürich HB) and
 * west-end dead-end termini (arriving westbound, e.g. Budapest-Keleti) place their fold/buffers at `+TERMINUS_BUFFER_AHEAD_M`
 * and reverse out along `-along` with the exact same math.
 */

/** The eight coaches and a power car at each end. */
export const TERMINUS_CAR_COUNT = 10
/** The Boston lines keep the stops that were surveyed for a train of 16 cars. The shorter train stands inside them. */
export const BOSTON_SURVEY_CAR_COUNT = 16
/** Same as `CARRIAGE_PITCH_M` (kept here so the world layer does not load the train builder). */
export const TERMINUS_CAR_PITCH_M = 18.85
/** Stop point to the fold/buffers, clear of the lead car nose (car 1 centre is one pitch ahead of the stop). */
export const TERMINUS_BUFFER_AHEAD_M = 32
/** The crossover to the other track starts this far past the fold, clear of the reversed train. */
export const TERMINUS_CROSSOVER_START_M = 350
export const TERMINUS_CROSSOVER_M = 140
/** Fold point to the end of the crossover: the length of the return range. */
export const TERMINUS_STUB_M = TERMINUS_CROSSOVER_START_M + TERMINUS_CROSSOVER_M
/** After the throat the outbound line follows the inbound line backwards and bends away from it. */
export const TERMINUS_JUNCTION_M = 1400
/** Lateral offset of the other main-line track (right of the inbound direction). */
export const TERMINUS_TRACK_SPACING_M = 4.2

export interface TerminusFold {
  stationIndex1Based: number
  mode: ReversalMode
  stopS: number
  foldS: number
  throatS: number
  junctionEndS: number
}

const BASE_REVERSAL_STATIONS: readonly { idx: number; mode: ReversalMode }[] = GLOBAL_STATIONS
  .filter((st): st is (typeof GLOBAL_STATIONS)[number] & { reversal: ReversalMode } => st.reversal !== null)
  .map((st) => ({ idx: st.index + 1, mode: st.reversal }))

let REVERSAL_STATIONS: readonly { idx: number; mode: ReversalMode }[] = BASE_REVERSAL_STATIONS
const REVERSAL_BY_INDEX = new Map<number, ReversalMode>(BASE_REVERSAL_STATIONS.map((r) => [r.idx, r.mode]))

/** Test-only hook: temporarily override a 1-based station's reversal mode (pass `null` to clear, omit args to reset). */
export function setStationReversalOverrideForTest(stationIndex1Based?: number, mode: ReversalMode | null = null): void {
  if (stationIndex1Based === undefined) {
    REVERSAL_BY_INDEX.clear()
    for (const r of BASE_REVERSAL_STATIONS) REVERSAL_BY_INDEX.set(r.idx, r.mode)
    REVERSAL_STATIONS = BASE_REVERSAL_STATIONS
    return
  }
  const idx = inLapIndex(stationIndex1Based)
  if (mode === null) REVERSAL_BY_INDEX.delete(idx)
  else REVERSAL_BY_INDEX.set(idx, mode)
  REVERSAL_STATIONS = [...REVERSAL_BY_INDEX.entries()].map(([i, m]) => ({ idx: i, mode: m })).sort((a, b) => a.idx - b.idx)
}

function inLapIndex(stationIndex1Based: number): number {
  const n = GLOBAL_STATIONS.length
  return ((((stationIndex1Based - 1) % n) + n) % n) + 1
}

/** Reversal mode of a 1-based station index (`'terminus' | 'through-reverse'`), or `null` for standard through stops. */
export function stationReversalMode(stationIndex1Based: number): ReversalMode | null {
  return REVERSAL_BY_INDEX.get(inLapIndex(stationIndex1Based)) ?? null
}

/** True for any reversing station (`'terminus'` or `'through-reverse'`). */
export function isReversalStationIndex(stationIndex1Based: number): boolean {
  return stationReversalMode(stationIndex1Based) !== null
}

/** True only for dead-end terminus stations (`mode === 'terminus'`). */
export function isTerminusStationIndex(stationIndex1Based: number): boolean {
  return stationReversalMode(stationIndex1Based) === 'terminus'
}

/** The fold sits on the spline's 4 m knot grid so the cusp falls exactly on a knot. */
export const TERMINUS_FOLD_GRID_M = 4

function foldForStop(stationIndex1Based: number, stopS: number, mode: ReversalMode): TerminusFold {
  const foldS = Math.ceil((stopS + TERMINUS_BUFFER_AHEAD_M) / TERMINUS_FOLD_GRID_M) * TERMINUS_FOLD_GRID_M
  const throatS = foldS + TERMINUS_STUB_M
  return { stationIndex1Based, mode, stopS, foldS, throatS, junctionEndS: throatS + TERMINUS_JUNCTION_M }
}

// Each terrain and spline sample checks for folds. Reuse the same three laps
// until the train crosses the loop seam or the test override changes the list.
let cached: { lap: number; stations: typeof REVERSAL_STATIONS; folds: TerminusFold[] } | undefined

function foldsAround(lap: number): TerminusFold[] {
  if (cached?.lap === lap && cached.stations === REVERSAL_STATIONS) return cached.folds
  const folds: TerminusFold[] = []
  for (let k = lap - 1; k <= lap + 1; k++) {
    for (const { idx, mode } of REVERSAL_STATIONS) {
      folds.push(foldForStop(idx, k * GLOBAL_LOOP_LENGTH_M + getStationStopS(idx), mode))
    }
  }
  cached = { lap, stations: REVERSAL_STATIONS, folds }
  return folds
}

/** The reversal fold whose influence (inbound mirror window, return or junction range) contains `s`, if any. */
export function terminusFoldNear(s: number, marginM = TERMINUS_STUB_M + TERMINUS_JUNCTION_M + 4000): TerminusFold | null {
  if (!REVERSAL_STATIONS.length || !Number.isFinite(s)) return null
  const lap = Math.floor(s / GLOBAL_LOOP_LENGTH_M)
  for (const f of foldsAround(lap)) {
    if (s >= f.foldS - marginM && s <= f.junctionEndS + marginM) return f
  }
  return null
}

/** The last reversal fold before `s`, if it lies within `reachM`. */
export function terminusFoldBefore(s: number, reachM: number): TerminusFold | null {
  if (!REVERSAL_STATIONS.length || !Number.isFinite(s)) return null
  const lap = Math.floor(s / GLOBAL_LOOP_LENGTH_M)
  const folds = foldsAround(lap)
  // Stop order is monotonic, so only the nearest earlier fold can be in reach.
  for (let i = 2 * REVERSAL_STATIONS.length - 1; i >= 0; i--) {
    const f = folds[i]
    if (s > f.foldS) return s - f.foldS < reachM ? f : null
  }
  return null
}

/** Reversal fold for any reversing stop (`'terminus'` or `'through-reverse'`), else `null`. */
export function terminusFoldForStop(stationIndex1Based: number, stopS: number): TerminusFold | null {
  const mode = stationReversalMode(stationIndex1Based)
  return mode ? foldForStop(stationIndex1Based, stopS, mode) : null
}

/** True inside the return range, where the path lies on top of the inbound line (and its corridor). */
export function isTerminusReturnS(s: number): boolean {
  const f = terminusFoldNear(s, 0)
  return f !== null && s > f.foldS && s < f.throatS
}

/**
 * Route distance whose corridor (terrain, trees, props, attributes) is drawn at `s`: inside the return range the
 * mirrored inbound distance, elsewhere `s`.
 */
export function canonicalCorridorS(s: number): number {
  const f = terminusFoldNear(s, 0)
  if (f && s > f.foldS && s < f.throatS) return 2 * f.foldS - s
  return s
}

/** Number of station reversals at or before `s`: odd means the consist runs reversed (old tail leading). */
export function terminusReversalsBefore(s: number): number {
  if (!REVERSAL_STATIONS.length || !Number.isFinite(s)) return 0
  const lap = Math.floor(s / GLOBAL_LOOP_LENGTH_M)
  const n = REVERSAL_STATIONS.length
  const folds = foldsAround(lap)
  let count = lap * n
  for (let i = n; i < 2 * n && s > folds[i].foldS; i++) count++
  return count
}

let forwardForTest = false

/** Verification captures only: keep car 1 leading everywhere, so pixel baselines compare places, not consist orientation. */
export function setConsistForwardForTest(on: boolean): void {
  forwardForTest = on
}

/** Counts from the start of the open section, so the parity of the closed stops before it does not turn the train. */
export function isConsistReversedAtS(s: number): boolean {
  return !forwardForTest && Math.abs(terminusReversalsBefore(s) - terminusReversalsBefore(sectionStartS(s))) % 2 === 1
}

/** Lead-car distance just after the reversal at the stop: the old tail car becomes the lead, mirrored past the fold. */
export function terminusDepartureS(f: TerminusFold): number {
  return 2 * f.foldS - (f.stopS - (TERMINUS_CAR_COUNT - 1) * TERMINUS_CAR_PITCH_M)
}

/**
 * Route distances `s` of the inbound line that sit next to the given window once the line folds. Streaming systems
 * extend their window down to this so the inbound line stays loaded while the train is in the return or junction range.
 */
export function terminusWindowMinS(minS: number, maxS: number): number {
  const f = terminusFoldNear((minS + maxS) * 0.5, maxS - minS + TERMINUS_STUB_M + TERMINUS_JUNCTION_M)
  if (!f || maxS <= f.foldS || minS >= f.junctionEndS) return minS
  return Math.min(minS, 2 * f.foldS - Math.min(maxS, f.junctionEndS))
}

/** Route distance from a stop to its spline fold for ANY reversal mode (`'terminus'` or `'through-reverse'`), else Infinity. */
export function reversalFoldAlong(stopS: number): number {
  const f = terminusFoldNear(stopS, 64)
  return f && Math.abs(f.stopS - stopS) < 1 ? f.foldS - stopS : Infinity
}

/**
 * Route distance from a stop to its buffers when the stop is a dead-end terminus (`mode === 'terminus'`), else Infinity.
 * Through-reverse stations (`mode === 'through-reverse'`, e.g. Sargans) return Infinity so through tracks, platforms,
 * and kit corridors continue past the stop without truncation.
 */
export function terminusEndAlong(stopS: number): number {
  const f = terminusFoldNear(stopS, 64)
  return f && f.mode === 'terminus' && Math.abs(f.stopS - stopS) < 1 ? f.foldS - stopS : Infinity
}

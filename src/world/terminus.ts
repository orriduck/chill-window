import { GLOBAL_LOOP_LENGTH_M, GLOBAL_STATIONS, getStationStopS } from './GlobalRailNetwork'

/**
 * Dead-end stations. The line runs into the hall and ends at the buffers. Route distance `s` stays monotonic:
 * past the fold point `foldS` (the buffers) the path retraces the platform track (the "return" range), crosses over
 * to the other main-line track at the throat, then leaves the inbound line in the "junction" range.
 *
 *   s:  ... inbound ... stopS  foldS ── return (mirror of inbound) ── throatS ── junction ── outbound ...
 */

export const TERMINUS_CAR_COUNT = 16
/** Same as `CARRIAGE_PITCH_M` (kept here so the world layer does not load the train builder). */
export const TERMINUS_CAR_PITCH_M = 18.85
/** Stop point to the buffers, clear of the lead car nose (car 1 centre is one pitch ahead of the stop). */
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
  stopS: number
  foldS: number
  throatS: number
  junctionEndS: number
}

const TERMINUS_STATION_INDICES: readonly number[] = GLOBAL_STATIONS.filter((st) => st.isTerminus).map((st) => st.index + 1)

export function hasTerminusStations(): boolean {
  return TERMINUS_STATION_INDICES.length > 0
}

export function isTerminusStationIndex(stationIndex1Based: number): boolean {
  const n = GLOBAL_STATIONS.length
  const inLap = ((((stationIndex1Based - 1) % n) + n) % n) + 1
  return TERMINUS_STATION_INDICES.includes(inLap)
}

/** The fold sits on the spline's 4 m knot grid so the cusp falls exactly on a knot. */
export const TERMINUS_FOLD_GRID_M = 4

function foldForStop(stationIndex1Based: number, stopS: number): TerminusFold {
  const foldS = Math.ceil((stopS + TERMINUS_BUFFER_AHEAD_M) / TERMINUS_FOLD_GRID_M) * TERMINUS_FOLD_GRID_M
  const throatS = foldS + TERMINUS_STUB_M
  return { stationIndex1Based, stopS, foldS, throatS, junctionEndS: throatS + TERMINUS_JUNCTION_M }
}

/** The terminus fold whose influence (inbound mirror window, return or junction range) contains `s`, if any. */
export function terminusFoldNear(s: number, marginM = TERMINUS_STUB_M + TERMINUS_JUNCTION_M + 4000): TerminusFold | null {
  if (!TERMINUS_STATION_INDICES.length || !Number.isFinite(s)) return null
  const lap = Math.floor(s / GLOBAL_LOOP_LENGTH_M)
  for (let k = lap - 1; k <= lap + 1; k++) {
    for (const idx of TERMINUS_STATION_INDICES) {
      const stopS = k * GLOBAL_LOOP_LENGTH_M + getStationStopS(idx)
      const f = foldForStop(idx, stopS)
      if (s >= f.foldS - marginM && s <= f.junctionEndS + marginM) return f
    }
  }
  return null
}

export function terminusFoldForStop(stationIndex1Based: number, stopS: number): TerminusFold | null {
  return isTerminusStationIndex(stationIndex1Based) ? foldForStop(stationIndex1Based, stopS) : null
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

/** Number of terminus reversals at or before `s`: odd means the consist runs reversed (old tail leading). */
export function terminusReversalsBefore(s: number): number {
  if (!TERMINUS_STATION_INDICES.length || !Number.isFinite(s)) return 0
  const lap = Math.floor(s / GLOBAL_LOOP_LENGTH_M)
  let count = lap * TERMINUS_STATION_INDICES.length
  for (const idx of TERMINUS_STATION_INDICES) {
    if (s > foldForStop(idx, lap * GLOBAL_LOOP_LENGTH_M + getStationStopS(idx)).foldS) count++
  }
  return count
}

let forwardForTest = false

/** Verification captures only: keep car 1 leading everywhere, so pixel baselines compare places, not consist orientation. */
export function setConsistForwardForTest(on: boolean): void {
  forwardForTest = on
}

export function isConsistReversedAtS(s: number): boolean {
  return !forwardForTest && terminusReversalsBefore(s) % 2 === 1
}

/** Lead-car distance just after the reversal at the buffers: the old tail car becomes the lead, mirrored past the fold. */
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

/** Route distance from a stop to its buffers when the stop is a terminus, else Infinity. */
export function terminusEndAlong(stopS: number): number {
  const f = terminusFoldNear(stopS, 64)
  return f && Math.abs(f.stopS - stopS) < 1 ? f.foldS - stopS : Infinity
}

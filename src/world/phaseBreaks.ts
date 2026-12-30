import { GLOBAL_LOOP_LENGTH_M } from './GlobalRailNetwork'
import { gamePast, surveyedLines } from './surveyedRail'

/**
 * Neutral sections of the overhead line on open AC track. The train passes them at line speed with its breaker open.
 * [name, metres along the surveyed line]: the mapped place of the equipment, projected on the OpenStreetMap track that the leg follows.
 * The place is real. The exact wire span is not mapped: Gate's reaches from pole C-66 to C-70, and the others take its length.
 * https://en.wikipedia.org/wiki/Amtrak%27s_60_Hz_traction_power_system
 * https://en.wikipedia.org/wiki/Amtrak%27s_25_Hz_traction_power_system
 */
export const PHASE_BREAKS: Readonly<Record<string, readonly (readonly [name: string, surveyM: number])[]>> = {
  'penn-new-haven': [['Gate', 9_056]],
  'new-haven-providence': [
    ['Mill River', 2_145], ['Branford', 11_356], ['Westbrook', 50_077],
    ['New London', 83_071], ['Richmond', 125_734], ['Warwick', 168_854]
  ],
  'providence-boston': [['Norton', 22_048], ['Sharon', 43_574]]
}

export const PHASE_BREAK_HALF_SPAN_M = 160

let centres: number[] | null = null

/** World metres of each break in the first lap. */
export function phaseBreakCentres(): readonly number[] {
  return (centres ??= surveyedLines().flatMap((l) =>
    (PHASE_BREAKS[l.line.id] ?? []).map(([, surveyM]) => (l.startS + gamePast(l, surveyM)) % GLOBAL_LOOP_LENGTH_M)))
}

export function inPhaseBreak(s: number): boolean {
  const lapS = ((s % GLOBAL_LOOP_LENGTH_M) + GLOBAL_LOOP_LENGTH_M) % GLOBAL_LOOP_LENGTH_M
  for (const centre of phaseBreakCentres()) if (Math.abs(lapS - centre) <= PHASE_BREAK_HALF_SPAN_M) return true
  return false
}

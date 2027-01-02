import { GLOBAL_LOOP_LENGTH_M, getStationIndexById, getStationStopS } from './GlobalRailNetwork'
import { MEASURED_LINES } from '../generated/lines'
import { MEASURED_STOPS } from '../generated/stops'
import type { MeasuredLine, MeasuredStop } from './measuredLine'
import { departureProfile, departureProfileHeight, heightAlong, type DepartureProfile } from './railProfile'
import { TERMINUS_FOLD_GRID_M, isReversalStationIndex, terminusFoldForStop } from './terminus'

/** One surveyed line on the route. `past` counts game metres from `startS`: the fold of a reversing station, or the stop of a through station. */
export interface SurveyedLine {
  line: MeasuredLine
  profile: DepartureProfile | null
  reversal: boolean
  stopS: number
  startS: number
  /** `past` at the next stop. */
  lengthM: number
}

let lines: SurveyedLine[] | null = null

export function resetSurveyedLines(): void {
  lines = null
  levels.clear()
  arrivals.clear()
  lifts.clear()
}

export function surveyedLines(): readonly SurveyedLine[] {
  return (lines ??= MEASURED_LINES.map((line) => {
    const index = getStationIndexById(line.from), stopS = getStationStopS(index), reversal = isReversalStationIndex(index)
    const startS = reversal ? terminusFoldForStop(index, stopS)!.foldS : stopS
    return { line, profile: departureProfile(line.from), reversal, stopS, startS, lengthM: loop(getStationStopS(getStationIndexById(line.to)) - startS) }
  }))
}

// Every elevation sample checks the signed distance to each measured line.
// Avoid repeated floating-point remainders within a lap. Keep the addition
// before the subtraction so the old rounding at station boundaries is exact.
function loop(d: number): number {
  const length = GLOBAL_LOOP_LENGTH_M
  const shifted = (d > -length && d < length ? d : d % length) + length
  return shifted < length ? shifted : shifted === 2 * length ? 0 : shifted - length
}

export const pastOf = (l: SurveyedLine, s: number) => loop(s - l.startS)

/** 0..1 with a linear middle: the stretch of the line has no kink and no peak. */
function ramp(x: number): number {
  const e = 0.2, t = Math.min(1, Math.max(0, x)), k = 1 / (1 - e)
  if (t < e) return (k * t * t) / (2 * e)
  if (t > 1 - e) return 1 - (k * (1 - t) * (1 - t)) / (2 * e)
  return k * (t - e / 2)
}

/** A departure that returns to the general grade still needs the far station at its measured distance.
 * Fit the small grid difference in the same interval as the height handoff. */
function distanceFit(l: SurveyedLine) {
  const { arrive, legM, leadM } = l.line
  const fitM = l.profile?.releaseM
  return arrive ?? (legM && fitM ? { surveyM: legM - leadM, fitM } : null)
}

/**
 * The game leg and the surveyed one differ in length. Between `fitM` the survey is stretched or squeezed, so that it starts at one stop
 * and ends at the other. Survey data count from the start: this gives their distance for a distance along the game line.
 */
export function surveyPast(l: SurveyedLine, past: number): number {
  const a = distanceFit(l)
  if (!a || past <= a.fitM[0]) return past
  return past - (l.lengthM - a.surveyM - l.line.leadM) * ramp((past - a.fitM[0]) / (a.fitM[1] - a.fitM[0]))
}

/** The inverse of `surveyPast`. */
export function gamePast(l: SurveyedLine, survey: number): number {
  const a = distanceFit(l)
  if (!a || survey <= a.fitM[0]) return survey
  const longer = l.lengthM - a.surveyM - l.line.leadM
  let lo = survey + Math.min(0, longer), hi = survey + Math.max(0, longer)
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    if (surveyPast(l, mid) < survey) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

/** The surveyed line under a route distance, between its two stops. The fold lies on a grid, so its place shifts by up to one step from lap to lap. */
export function surveyedLineAt(s: number): { l: SurveyedLine; past: number } | null {
  for (const l of surveyedLines()) {
    const past = pastOf(l, s)
    if (l.profile && past > TERMINUS_FOLD_GRID_M && past <= l.lengthM) return { l, past }
  }
  return null
}

/** Metres from the travelled track to the second one on its right, or null where the line keeps the usual spacing. */
export function surveyedSecondTrack(s: number): number | null {
  for (const l of surveyedLines()) {
    const rows = l.line.secondTrack
    if (!rows) continue
    const past = pastOf(l, s)
    if (past <= rows[0][0] || past >= rows[rows.length - 1][0]) continue
    let i = 1
    while (rows[i][0] < past) i++
    const [x0, y0] = rows[i - 1], [x1, y1] = rows[i], w = x1 - x0, t = (past - x0) / w
    const slope = (k: number) => (k < 1 || k > rows.length - 2 ? 0 : (rows[k + 1][1] - rows[k][1]) * (rows[k][1] - rows[k - 1][1]) <= 0 ? 0 : (rows[k + 1][1] - rows[k - 1][1]) / (rows[k + 1][0] - rows[k - 1][0]))
    const m0 = slope(i - 1) * w, m1 = slope(i) * w, t2 = t * t, t3 = t2 * t
    return Math.max(0, (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * y1 + (t3 - t2) * m1)
  }
  return null
}

/** Closer than this the two running tracks are one. */
export const SINGLE_TRACK_M = 1
const UNDER_DEPTH_M = 5
const UNDER_RAMP_M = 4

/** How far the second track is drawn under the rail, where the real one leaves in its own tunnel. */
export function surveyedSecondTrackDrop(s: number): number {
  for (const l of surveyedLines()) {
    const under = l.line.secondTrackUnder
    if (!under) continue
    const past = pastOf(l, s)
    if (past > under[0] && past < under[1]) return UNDER_DEPTH_M * Math.min(1, (past - under[0]) / UNDER_RAMP_M, (under[1] - past) / UNDER_RAMP_M)
  }
  return 0
}

/** The line that arrives at a station with its surveyed height. */
export function arrivalAt(id: string): SurveyedLine | null {
  let l = arrivals.get(id)
  if (l === undefined) arrivals.set(id, (l = surveyedLines().find((x) => x.line.to === id && x.line.arrive && x.profile) ?? null))
  return l
}
const arrivals = new Map<string, SurveyedLine | null>()

const ease = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * t * (t * (t * 6 - 15) + 10) }

/** Platform and yard of a through station: level out to the first distance, on the surveyed grade from the second. */
const LEVEL_M = [320, 2_100] as const

/** A measured stop and its place on the route. */
const stops: { m: MeasuredStop; stopS: number; toM: number }[] = []
let stopsReady = false

interface StopHit { m: MeasuredStop; stopS: number; along: number; toM: number }

function measuredStopAt(s: number): StopHit | null {
  if (!stopsReady) {
    stopsReady = true
    for (const m of MEASURED_STOPS) stops.push({ m, stopS: getStationStopS(getStationIndexById(m.id)), toM: m.fromM + (m.cm.length - 1) * 100 })
  }
  for (const { m, stopS, toM } of stops) {
    const past = loop(s - stopS), along = past > GLOBAL_LOOP_LENGTH_M / 2 ? past - GLOBAL_LOOP_LENGTH_M : past
    if (along > m.fromM - m.easeM[0] && along < toM + m.easeM[1]) return { m, stopS, along, toM }
  }
  return null
}

/** Rail height near a measured stop. The platform track is level out to `STOP_LEVEL_M[0]`. */
function stopElevation({ m, stopS, along, toM }: StopHit, s: number, base: (s: number) => number): number {
  const over = heightAlong(m.cm, along - m.fromM) * ease(...STOP_LEVEL_M, Math.abs(along))
  const y = base(stopS) + m.overM + over
  const w = along < m.fromM ? ease(0, m.easeM[0], m.fromM - along) : ease(0, m.easeM[1], along - toM)
  return y * (1 - w) + base(s) * w
}

const STOP_LEVEL_M = [180, 400] as const

const levels = new Map<string, number>()

/** Rail height at a stop: surveyed where a line arrives with its own height, else that of the general line. */
export function stopLevel(id: string, base: (s: number) => number): number {
  let y = levels.get(id)
  if (y === undefined) {
    const stop = MEASURED_STOPS.find((m) => m.id === id), l = stop ? null : arrivalAt(id)
    const dep = stop || l ? null : surveyedLines().find((s) => s.line.from === id && s.line.startLiftM)
    y = l
      ? l.line.arrive?.railLevelM ?? stopLevel(l.line.from, base) + departureProfileHeight(l.profile!, surveyPast(l, l.lengthM))
      : base(getStationStopS(getStationIndexById(id))) + (stop?.overM ?? dep?.line.startLiftM ?? 0)
    levels.set(id, y)
  }
  return y
}

const HANDOVER_M = 2_500
/** The survey does not rise by exactly what lies between the two stops of the game: the rest goes over `fitM`. */
function meet(l: SurveyedLine, past: number, y: number, rise: number): number {
  const { fitM, surveyM } = l.line.arrive!
  return y + (rise - departureProfileHeight(l.profile!, surveyM)) * ramp((past - fitM[0]) / (fitM[1] - fitM[0]))
}

/** Rail height of a surveyed line, and of the way back to the general line (`base`) after its last stop. */
export function surveyedElevation(s: number, base: (s: number) => number): number {
  const at = surveyedLineAt(s)
  if (at) {
    const { l, past } = at, p = l.profile!
    const start = stopLevel(l.line.from, base)
    let y = start + departureProfileHeight(p, surveyPast(l, past))
    if (!l.reversal) y = start + (y - start) * ease(...LEVEL_M, past)
    const stop = measuredStopAt(s)
    // The measured stop the line leaves keeps its heights to their end.
    if (stop?.m.id === l.line.from && stop.along < stop.toM + HANDOVER_M) {
      if (stop.along <= stop.toM) return stopElevation(stop, s, base)
      const w = ease(stop.toM, stop.toM + HANDOVER_M, stop.along)
      const last = stop.stopS + stop.toM
      y = stopElevation({ ...stop, along: stop.toM }, last, base) * (1 - w) + y * w
    }
    if (l.line.arrive) {
      const end = stopLevel(l.line.to, base)
      if (stop?.m.id === l.line.to) {
        // The measured stop has its own heights: the line has taken them over where they start.
        const w = ease(stop.m.fromM - HANDOVER_M, stop.m.fromM, stop.along)
        if (stop.along >= stop.m.fromM) return stopElevation(stop, s, base)
        if (w > 0) return meet(l, past, y, end - start) * (1 - w) + (end + heightAlong(stop.m.cm, 0)) * w
      }
      if (MEASURED_STOPS.some((m) => m.id === l.line.to)) return meet(l, past, y, end - start)
      // Spread any upstream datum offset across the fitted open line, clear of both platforms.
      if (l.line.arrive.railLevelM != null) y = meet(l, past, y, end - start)
      return end + (y - end) * ease(...LEVEL_M, l.lengthM - past)
    }
    const w = p.releaseM ? ease(p.releaseM[0], p.releaseM[1], past) : 0
    return w > 0 ? y * (1 - w) + base(s) * w : y
  }
  for (const l of surveyedLines()) {
    const a = l.line.arrive, after = pastOf(l, s) - l.lengthM
    if (!a || !l.profile || after < 0 || after > a.easeOutM) continue
    const w = ease(LEVEL_M[0], a.easeOutM, after)
    return stopLevel(l.line.to, base) * (1 - w) + base(s) * w
  }
  for (const l of surveyedLines()) {
    const lift = l.line.startLiftM
    if (!lift || !l.profile) continue
    const past = pastOf(l, s)
    if (past <= TERMINUS_FOLD_GRID_M) return stopLevel(l.line.from, base)
    const before = loop(l.startS - s)
    if (before > 0 && before <= 14_500) {
      const w = ease(10_500, 14_500, before)
      return stopLevel(l.line.from, base) * (1 - w) + base(s) * w
    }
  }
  const stop = measuredStopAt(s)
  return stop ? stopElevation(stop, s, base) : base(s)
}

const LIFT_STEP_M = 16
const lifts = new Map<SurveyedLine, Float32Array>()
const stopLifts = new Map<MeasuredStop, Float32Array>()

/**
 * How far the rail stands over the general line because of an arrival or a measured stop. The general land has fixed levels for rivers and
 * marshes, so it moves up with the rail. Before `fitM` the measured land does not need it.
 */
export function surveyLift(s: number, base: (s: number) => number): number {
  for (const l of surveyedLines()) {
    const a = l.line.arrive
    if (!a || !l.profile) continue
    // A line that leaves a surveyed arrival or startLiftM stop is elevated over the general line from its first metre.
    const past = pastOf(l, s), on = !l.reversal && (arrivalAt(l.line.from) !== null || Boolean(l.line.startLiftM)), fromM = on ? 0 : a.fitM[0]
    if (past <= fromM || past >= l.lengthM + a.easeOutM) continue
    let table = lifts.get(l)
    if (!table) lifts.set(l, (table = new Float32Array(Math.ceil((l.lengthM + a.easeOutM - fromM) / LIFT_STEP_M) + 2).fill(NaN)))
    const at = (i: number) => {
      if (Number.isNaN(table![i])) {
        const p = fromM + i * LIFT_STEP_M, x = l.startS + p
        table![i] = (surveyedElevation(x, base) - base(x)) * (on ? 1 : ease(a.fitM[0], a.fitM[1], p))
      }
      return table![i]
    }
    const u = (past - fromM) / LIFT_STEP_M, i = Math.floor(u)
    return at(i) + (at(i + 1) - at(i)) * (u - i)
  }
  const stop = measuredStopAt(s)
  if (stop) {
    let table = stopLifts.get(stop.m)
    const first = stop.m.fromM - stop.m.easeM[0], u = (stop.along - first) / LIFT_STEP_M, i = Math.floor(u)
    if (!table) stopLifts.set(stop.m, (table = new Float32Array(Math.ceil((stop.toM + stop.m.easeM[1] - first) / LIFT_STEP_M) + 2).fill(NaN)))
    const at = (k: number) => {
      const x = stop.stopS + first + k * LIFT_STEP_M
      if (Number.isNaN(table![k])) table![k] = surveyedElevation(x, base) - base(x)
      return table![k]
    }
    return at(i) + (at(i + 1) - at(i)) * (u - i)
  }
  for (const l of surveyedLines()) {
    const lift = l.line.startLiftM
    if (!lift || !l.profile) continue
    const past = pastOf(l, s)
    if (past <= TERMINUS_FOLD_GRID_M) return lift
    const before = loop(l.startS - s)
    if (before > 0 && before <= 14_500) return lift * (1 - ease(10_500, 14_500, before))
    if (past <= l.lengthM) return Math.max(0, surveyedElevation(s, base) - base(s))
  }
  return 0
}

/** The walls and fences of a kit end this far before its measured ground. */
const EDGES_END_M = 100

/** Beside the measured ground of a line the kit draws the walls and fences, to the end of `trackside` in the line settings. */
export function isThroughTrackside(s: number): boolean {
  const stop = measuredStopAt(s)
  if (stop?.m.trackside && stop.along > stop.m.trackside.fromM && stop.along < stop.m.trackside.toM) return true
  return surveyedLines().some((l) => {
    const t = l.line.arrive?.trackside, along = pastOf(l, s) - l.lengthM
    if (t && along > t.fromM && along < t.toM) return true
    const out = l.line.trackside, past = pastOf(l, s)
    return out !== undefined && past > out.fromM && past < out.toM - EDGES_END_M
  })
}

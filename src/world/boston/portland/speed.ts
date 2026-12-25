import { bostonLimit, SOUTH_S } from '../BostonDeparture'
import { curveSpeeds } from '../../curveSpeed'
import { eastReach, split, westReach, type Leg } from './track'
import { portlandGeometry as rail } from './geometry'
import { portlandStationSites } from './route'

const STEP_M = 10
// The line speed is a choice for the ride, not the real limit: REFERENCES.md, "Boston to Portland line speeds".
export const PORTLAND_MAX_MS = 200 / 3.6
const STEADY_MS = 160 / 3.6
/** The Grand Junction crosses the streets of Cambridge on the level up to here. */
const GRAND_JUNCTION_END_D = 600, GRAND_JUNCTION_MS = 50 / 3.6
const PASSING_REACH_M = 300
/** The train goes faster than the steady speed only where it can hold the top speed this long. */
const FAST_M = 1_500
export const LINE_BRAKE_MPS2 = 0.4
const LINE_PULL_MPS2 = 0.32
const STOP_BRAKE_MPS2 = 0.52

function build(leg: Leg) {
  const start = leg === 'north' ? rail.end : 0
  const count = Math.ceil((rail.stop - start) / STEP_M) + 1
  const margin = 8
  const curves = curveSpeeds(Array.from({ length: count + 2 * margin }, (_, i) =>
    rail.position(leg, start + (i - margin) * STEP_M)), STEP_M)
  const sites = portlandStationSites.filter(site => site.leg === leg)
  const track = Array.from({ length: count }, (_, i) => {
    const d = start + i * STEP_M
    const steady = sites.some(site => Math.abs(d - site.d) < PASSING_REACH_M)
    return Math.min(curves[i + margin], leg === 'north' && d > GRAND_JUNCTION_END_D ? GRAND_JUNCTION_MS : steady ? STEADY_MS : PORTLAND_MAX_MS)
  })

  // A limit holds until the last car is clear of it.
  const back = Math.ceil(eastReach / STEP_M), ahead = Math.ceil(westReach / STEP_M)
  const squared = Float64Array.from(track, (_, i) =>
    Math.min(...track.slice(Math.max(0, i - back), i + ahead + 1)) ** 2)
  for (let i = 0; i < count;) {
    let j = i
    while (j < count && squared[j] > STEADY_MS ** 2) j++
    if (j > i) {
      const spare = (PORTLAND_MAX_MS ** 2 - STEADY_MS ** 2) / 2 * (1 / LINE_BRAKE_MPS2 + 1 / LINE_PULL_MPS2)
      if ((j - i) * STEP_M < FAST_M + spare) squared.fill(STEADY_MS ** 2, i, j)
    }
    i = j + 1
  }
  // Curves and train clearance are shared. Braking and time to go depend on the leading cab.
  const out = envelope(start, squared, leg === 'north')
  // On the way back start braking before the shared Tower 1 throat.
  if (leg === 'west') {
    for (let i = 0; i * STEP_M <= split; i++)
      squared[i] = Math.min(squared[i], (bostonLimit(SOUTH_S - i * STEP_M) / 3.6) ** 2)
  }
  return {
    out,
    back: envelope(start, squared, leg !== 'north'),
  }
}

function envelope(start: number, limits: Float64Array, decreasing: boolean) {
  const squared = limits.slice(), count = squared.length
  const order = Array.from({ length: count }, (_, i) => decreasing ? i : count - 1 - i)
  for (let k = 1; k < count; k++) {
    squared[order[k]] = Math.min(squared[order[k]], squared[order[k - 1]] + 2 * LINE_BRAKE_MPS2 * STEP_M)
  }

  // Seconds left to the stop at the end of the leg, with the pull away from each slow part.
  const pace = squared.slice()
  for (let k = count - 2; k >= 0; k--) {
    pace[order[k]] = Math.min(pace[order[k]], pace[order[k + 1]] + 2 * LINE_PULL_MPS2 * STEP_M)
  }
  for (let k = 0; k < count; k++) pace[order[k]] = Math.min(pace[order[k]], 2 * STOP_BRAKE_MPS2 * k * STEP_M)
  const seconds = new Float64Array(count)
  for (let k = 1; k < count; k++) {
    seconds[order[k]] = seconds[order[k - 1]] +
      2 * STEP_M / (Math.sqrt(pace[order[k]]) + Math.sqrt(pace[order[k - 1]]))
  }
  return { start, count, squared, seconds }
}

const profiles = { west: build('west'), north: build('north') }

function sample(leg: Leg, d: number, values: 'squared' | 'seconds', back: boolean): number {
  const profile = profiles[leg][back ? 'back' : 'out']
  const x = Math.min(profile.count - 1, Math.max(0, (d - profile.start) / STEP_M))
  const i = Math.min(profile.count - 2, Math.floor(x))
  const row = profile[values]
  return row[i] + (row[i + 1] - row[i]) * (x - i)
}

export const portlandLimitMs = (leg: Leg, d: number, back = false): number => Math.sqrt(sample(leg, d, 'squared', back))

export function portlandSecondsLeft(leg: Leg, d: number, speedMs: number, back = false): number {
  const limit = portlandLimitMs(leg, d, back)
  const left = (leg === 'north') !== back ? d - (back ? 0 : rail.end) : rail.stop - d
  if (left <= limit * limit / (2 * STOP_BRAKE_MPS2)) return 2 * left / Math.max(0.5, speedMs)
  return sample(leg, d, 'seconds', back) + Math.max(0, limit - speedMs) ** 2 / (2 * LINE_PULL_MPS2 * limit)
}

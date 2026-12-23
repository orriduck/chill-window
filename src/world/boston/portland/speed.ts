import { bostonLimit, SOUTH_S } from '../BostonDeparture'
import { eastReach, split, westReach, type Leg } from './track'
import { portlandGeometry as rail } from './geometry'
import { portlandStationSites } from './route'

const MPH = 0.44704
const STEP_M = 10
export const PORTLAND_MAX_MS = 79 * MPH
export const LINE_BRAKE_MPS2 = 0.4
const LINE_PULL_MPS2 = 0.32
const STOP_BRAKE_MPS2 = 0.52

type Zone = readonly [from: number, to: number, mph: number]

// Sources and estimates: REFERENCES.md, "Boston to Portland line speeds".
const zones: Record<Leg, readonly Zone[]> = {
  worcester: [
    [split, 2_500, 30],
    [2_500, 34_553, 60],
    [34_553, 69_500, 79],
    [69_500, Infinity, 30],
  ],
  north: [
    [69_500, Infinity, 30],
    [26_900, 69_500, 40],
    [25_500, 26_900, 25],
    [-12_800, 25_500, 40],
    [-14_000, -12_800, 30],
    [-165_200, -14_000, 79],
    [-Infinity, -165_200, 30],
  ],
}
const PASSING_REACH_M = 300
const PASSING_MPH = 60

// The long chord sees the curve: 49 CFR 213.57 with 3 in of cant and 3 in of unbalance.
// The short chord sees the kinks between two map points, which shake the cars.
const chords = [
  { chordM: 50, lateralMps2: 1.04 },
  { chordM: 10, lateralMps2: 1.6 },
]

function build(leg: Leg) {
  const start = leg === 'north' ? rail.end : 0
  const count = Math.ceil((rail.stop - start) / STEP_M) + 1
  const margin = 5
  const points = Array.from({ length: count + 2 * margin }, (_, i) =>
    rail.position(leg, start + (i - margin) * STEP_M))
  const sites = portlandStationSites.filter(site => site.leg === leg)

  const track = Array.from({ length: count }, (_, i) => {
    const d = start + i * STEP_M
    const mph = leg === 'worcester' && d <= split
      ? bostonLimit(SOUTH_S - d) / 1.609344
      : zones[leg].find(([from, to]) => d >= from && d <= to)![2]
    const passing = sites.some(site => Math.abs(d - site.d) < PASSING_REACH_M)
    let limit = Math.min(mph, passing ? PASSING_MPH : Infinity) * MPH
    for (const { chordM, lateralMps2 } of chords) {
      const k = chordM / STEP_M
      const a = points[i + margin - k], b = points[i + margin], c = points[i + margin + k]
      const ax = b.x - a.x, az = b.z - a.z, bx = c.x - b.x, bz = c.z - b.z
      const turn = Math.abs(Math.atan2(ax * bz - az * bx, ax * bx + az * bz))
      limit = Math.min(limit, Math.sqrt(lateralMps2 * chordM / Math.max(turn, 1e-6)))
    }
    return limit
  })

  // A limit holds until the last car is clear of it.
  const back = Math.ceil(eastReach / STEP_M), ahead = Math.ceil(westReach / STEP_M)
  const squared = Float64Array.from(track, (_, i) =>
    Math.min(...track.slice(Math.max(0, i - back), i + ahead + 1)) ** 2)
  const order = Array.from({ length: count }, (_, i) => leg === 'north' ? i : count - 1 - i)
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

const profiles = { worcester: build('worcester'), north: build('north') }

function sample(leg: Leg, d: number, values: 'squared' | 'seconds'): number {
  const profile = profiles[leg]
  const x = Math.min(profile.count - 1, Math.max(0, (d - profile.start) / STEP_M))
  const i = Math.min(profile.count - 2, Math.floor(x))
  const row = profile[values]
  return row[i] + (row[i + 1] - row[i]) * (x - i)
}

export const portlandLimitMs = (leg: Leg, d: number): number => Math.sqrt(sample(leg, d, 'squared'))

export function portlandSecondsLeft(leg: Leg, d: number, speedMs: number): number {
  const limit = portlandLimitMs(leg, d)
  const left = leg === 'north' ? d - rail.end : rail.stop - d
  if (left <= limit * limit / (2 * STOP_BRAKE_MPS2)) return 2 * left / Math.max(0.5, speedMs)
  return sample(leg, d, 'seconds') + Math.max(0, limit - speedMs) ** 2 / (2 * LINE_PULL_MPS2 * limit)
}

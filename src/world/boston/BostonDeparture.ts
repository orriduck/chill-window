import type { Vector3 } from 'three/webgpu'
import { SOUTH, SOUTH_S } from './BostonService'
import { BOSTON_SURVEY_CAR_COUNT, TERMINUS_CAR_PITCH_M as pitch } from '../terminus'
import { COVERS, NODES, POINTS } from '../../generated/lines/providence-boston/approach'

// This branch runs toward decreasing global station chainage. Only its origin
// coincides with a global stop. Never infer membership from a saved distance.
export { SOUTH, SOUTH_S }
export const BUFFER_S = SOUTH_S + 34
export const THROAT_S = BUFFER_S - 466
const consistMid = ((BOSTON_SURVEY_CAR_COUNT - 1) / 2 - 1) * pitch // offsets +1 .. -14, car 16 leads toward Back Bay
const stops = [
  34,
  (NODES[3003747608] + NODES[7105898930]) / 2 - consistMid,
  NODES[905287969] - consistMid
]
export const bostonStops = stops.map((d,i) => ({
  stopS: BUFFER_S - d, stationId: ['boston-south', 'back-bay', 'route-128'][i],
  name: ['Boston South Station', 'Back Bay', 'Route 128'][i]
}))
export const LAST = SOUTH + bostonStops.length - 1
// The fitted GLB ends 1 m short of switch 989097026 with a 0.52 m
// lateral residual. Use the existing rail tangent, not a one-metre dogleg.
const rows = POINTS.filter(p => p[0] <= 466 || p[0] > 468)
const endY = rows[233][3]
/** The height of the platform on the line from Providence: a train that changes to the branch stays level. */
const PLATFORM_Y = 9.421625933333335
/** The rail past the survey of the terminal. */
export const SOUTH_RAIL_Y = PLATFORM_Y + endY
export function bostonTunnel(s: number) {
  const d = BUFFER_S - s
  return COVERS.some(([a,b]) => d >= a && d < b) ? 1 : 0
}
// Wait until the trailing cab clears the restriction. The nominal 10 m
// overhang conservatively includes the 9.84 m nose.
const speedZones = [
  { until: BUFFER_S - NODES[7105898915] - pitch - 10, mph: 10 },
  { until: BUFFER_S - NODES[3003727269] - pitch - 10, mph: 30 },
  { until: -Infinity, mph: 60 }
]
export function bostonLimit(s: number) {
  return speedZones.find(zone => s > zone.until)!.mph * 1.609344
}

// Integrate all remaining zones, or the displayed ETA would jump by minutes
// whenever the rear clears a turnout. Include launch and service braking.
export function bostonEta(s: number, destination: number, speed: number, targetKmh: number) {
  let remaining = 0
  for (const { until, mph } of speedZones) {
    if (s <= destination) break
    if (s <= until) continue
    const end = Math.max(destination, until)
    const distance = s - end
    const cap = Math.min(targetKmh / 3.6, mph * 0.44704)
    const launch = Math.max(0, cap - speed)
    remaining += distance / cap + launch ** 2 / (2 * 0.52 * cap)
    if (end === destination) {
      const brakingDistance = cap ** 2 / (2 * 0.52)
      if (distance < brakingDistance) {
        return Math.round(2 * distance / Math.max(0.42, speed))
      }
      remaining += brakingDistance / cap
    }
    speed = cap
    s = end
  }
  return Math.round(remaining)
}

function bracket(d: number) {
  let a = 0, b = rows.length - 1
  while (b - a > 1) {
    const mid = (a + b) >> 1
    if (rows[mid][0] <= d) a = mid
    else b = mid
  }
  return a
}
export function bostonBank(s: number) {
  const d = BUFFER_S - s
  if (d <= 0 || d >= 466) return 0
  const i = Math.floor(d / 2)
  return -Math.asin(rows[i][4] + (rows[i+1][4]-rows[i][4]) * (d/2-i))
}
export function bostonPosition(s: number, out: Vector3) {
  const d = BUFFER_S - s
  const i = bracket(d)
  const a = rows[i], b = rows[i+1]
  const prev = rows[Math.max(i-1,0)], next = rows[Math.min(i+2,rows.length-1)]
  const h = b[0]-a[0], t = (d-a[0])/h
  function coordinate(axis: number) {
    if (t < 0 || t > 1) return a[axis] + (b[axis]-a[axis])*t // terrain sampling margin only
    // Respect unequal survey intervals. A long following chord must not turn the
    // last two metres of the model toward the next turnout.
    const slope = (b[axis]-a[axis])/h
    const behind = a[0]-prev[0], ahead = next[0]-b[0]
    const m0 = behind ? (slope*behind + (a[axis]-prev[axis])*h/behind)/(behind+h) : slope
    const m1 = ahead ? (slope*ahead + (next[axis]-b[axis])*h/ahead)/(ahead+h) : slope
    return a[axis] + (b[axis]-a[axis])*t*t*(3-2*t) + h*t*(1-t)*((1-t)*m0-t*m1)
  }
  // No grade survey beyond the hero section. Keep its last elevation as a
  // temporary datum rather than substituting the transatlantic profile.
  const y = (a[3] ?? endY)*(1-t) + (b[3] ?? endY)*t
  return out.set(coordinate(2),PLATFORM_Y+y,coordinate(1))
}
export function bostonGeo({x,z}: {x:number; z:number}) {
  const az = 20.321733 * Math.PI / 180, deg = 180 / (Math.PI * 6371008.8)
  return {
    lat: 42.3502374973 + (x*Math.sin(az)+z*Math.cos(az))*deg,
    lon: -71.0559364384 + (z*Math.sin(az)-x*Math.cos(az))*deg/Math.cos(42.3502374973*Math.PI/180)
  }
}

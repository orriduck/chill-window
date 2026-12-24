import { portlandGeometry as rail } from './geometry'
import coast from './coast.json'
import { eastReach, westReach } from './track'

const mph = 0.44704
const limits = coast.spans.map(([, from, speed], i) => ({
  start: rail.junction - Number(from) + eastReach,
  end: rail.junction - Number(coast.spans[i + 1]?.[1] ?? Infinity) - westReach,
  speed: Number(speed) * mph,
}))
// Include both power cars when passing a change in the mapped speed.
export function coastLimit(d: number, shore: boolean, sign: number) {
  if (!shore) return 25 * mph
  let limit = 79 * mph
  for (const { start, end, speed } of limits) {
    const ahead = sign < 0 ? d - start : end - d
    if (speed >= limit || (sign < 0 ? d < end : d > start) && ahead < 0) continue
    limit = Math.min(limit, Math.sqrt(speed * speed + 0.8 * Math.max(0, ahead)))
  }
  return limit
}

export function coastSeconds(d: number, goal: number, shore: boolean) {
  if (!shore) return Math.abs(goal - d) / (25 * mph)
  const lo = Math.min(d, goal), hi = Math.max(d, goal)
  let seconds = 0
  for (const { start, end, speed } of limits)
    seconds += Math.max(0, Math.min(hi, start - eastReach) - Math.max(lo, end + westReach)) / speed
  return seconds
}

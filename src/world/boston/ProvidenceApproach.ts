import { Vector3 } from 'three/webgpu'
import { GLOBAL_LOOP_LENGTH_M } from '../GlobalRailNetwork'
import { surveyPast, surveyedLineAt } from '../surveyedRail'
import { bostonPosition, BUFFER_S, SOUTH_S } from './BostonDeparture'
import { BRUNSWICK_S } from './BostonService'
import { POINTS } from '../../generated/lines/providence-boston/approach'

/** The NEC survey measures from the buffer. The train stops 34 m short of it. */
const entry = BUFFER_S - POINTS[POINTS.length - 1][0]
const buffer = BUFFER_S - SOUTH_S
const a = new Vector3(), b = new Vector3(), p = new Vector3(), q = new Vector3()
const platform = bostonPosition(SOUTH_S, new Vector3())
export const SOUTH_PLATFORM_Y = platform.y

let brunswickPos: ((offsetM: number, out: Vector3) => Vector3) | null = null

/** Registers the Brunswick branch curve when the lazy Portland route loads so the mainline handoff keeps every car on the same rails. */
export function registerBrunswickApproach(fn: (offsetM: number, out: Vector3) => Vector3): void {
  brunswickPos = fn
}

function brunswickBearing(offsetM: number): number {
  brunswickPos!(offsetM - 0.25, p)
  brunswickPos!(offsetM + 0.25, q)
  return Math.atan2(q.x - p.x, q.z - p.z)
}

/** The GLBs share the track 4 survey origin, offset from the train's stopping point. */
export function southOrigin(worldPos: Vector3, left: Vector3): Vector3 {
  return new Vector3(worldPos.x - left.x * platform.x + left.z * platform.z, worldPos.y,
    worldPos.z - left.z * platform.x - left.x * platform.z)
}

function bearing(s: number) {
  bostonPosition(s - 0.25, p)
  bostonPosition(s + 0.25, q)
  return Math.atan2(q.x - p.x, q.z - p.z)
}

export function approachBend(s: number): number | null {
  if (brunswickPos && s >= BRUNSWICK_S - 200 && s <= BRUNSWICK_S + 80) {
    const off = s - BRUNSWICK_S
    const turn = brunswickBearing(off + 2) - brunswickBearing(off - 2)
    return Math.atan2(Math.sin(turn), Math.cos(turn)) / 4
  }
  if (s >= entry && s <= BUFFER_S) {
    const turn = bearing(s + 2) - bearing(s - 2)
    return Math.atan2(Math.sin(turn), Math.cos(turn)) / 4
  }
  const at = surveyedLineAt(s)
  if (!at || !at.l.line.bends) return null
  const { stepM, values } = at.l.line.bends
  const d = surveyPast(at.l, at.past)
  const u = Math.max(0, Math.min(values.length - 1, d / stepM - 1)), i = Math.floor(u)
  return (values[i] + ((values[i + 1] ?? values[i]) - values[i]) * (u - i)) * 1e-6
}

/** Transfer the actual NEC chord and tangent change into the current floating frame, in either direction. */
export function advanceApproach(s: number, h: number, x: number, z: number, theta: number) {
  const local = s % GLOBAL_LOOP_LENGTH_M
  if (brunswickPos && local + h / 2 >= BRUNSWICK_S - 200 && local + h / 2 <= BRUNSWICK_S + 80) {
    const off0 = local - BRUNSWICK_S, off1 = off0 + h
    brunswickPos(off0, a)
    brunswickPos(off1, b)
    const angle = theta - brunswickBearing(off0), c = Math.cos(angle), t = Math.sin(angle)
    const dx = b.x - a.x, dz = b.z - a.z
    return { x: x + dx * c + dz * t, z: z + dz * c - dx * t, theta: angle + brunswickBearing(off1) }
  }
  if (local + h / 2 < entry || local + h / 2 > BUFFER_S) return null
  bostonPosition(local, a)
  bostonPosition(local + h, b)
  const angle = theta - bearing(local), c = Math.cos(angle), t = Math.sin(angle)
  const dx = b.x - a.x, dz = b.z - a.z
  return { x: x + dx * c + dz * t, z: z + dz * c - dx * t, theta: angle + bearing(local + h) }
}

/** Surveyed vertical offsets only in the modelled throat. Match the estimated grade outside it. */
export function approachHeight(s: number, y: number) {
  const d = SOUTH_S - s
  if (d < -buffer || d > 1_000) return y
  const k = Math.min(1, Math.max(0, (1_000 - d) / 568))
  return y + (bostonPosition(s, p).y - platform.y) * k * k * (3 - 2 * k)
}

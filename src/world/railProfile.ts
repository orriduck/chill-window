import { MEASURED_LINES } from '../generated/lines'
import { MEASURED_STOPS } from '../generated/stops'

/** PROFILE_STEP_M of tools/station-refs/lib/railProfile.mjs. */
const RAIL_PROFILE_STEP_M = 100

export interface DepartureProfile {
  /** Past the fold the two lines share one height up to here, where their tracks are 8 m apart. */
  sharedM: number
  /** Length over which the departure line then takes the surveyed height. */
  partM: number
  /** The surveyed height gives way to the general line between these distances past the fold. */
  releaseM?: readonly [number, number]
  /** Distance past the fold minus surveyed distance from the buffer stop. */
  leadM: number
  openSide: -1 | 1 | 0
  /** Up to here past the fold the line runs near or below the general water level. The map draws the lake there. */
  lowM: number
  cm: readonly number[]
  /** [start, end] from the buffer stop. A tunnel inside the shared yard height has no depth and stays open. */
  tunnels: readonly (readonly [number, number])[]
  bridges: readonly (readonly [number, number])[]
}

/** The survey calls the space under a wide road bridge a tunnel too. No hill lies over anything shorter. */
const TUNNEL_MIN_M = 45

let profiles: Record<string, DepartureProfile> | null = null

function profileMap(): Record<string, DepartureProfile> {
  return (profiles ??= Object.fromEntries(
    MEASURED_LINES.flatMap((l) => (l.profile ? [[l.from, { ...l.profile, leadM: l.leadM, openSide: l.openSide }]] : []))
  ))
}

export function resetRailProfiles(): void {
  profiles = null
}

export function hasDepartureProfile(stationId: string): boolean {
  return MEASURED_LINES.some((l) => l.from === stationId && Boolean(l.profile || l.loadProfile))
}

export function departureProfile(stationId: string): DepartureProfile | null {
  return profileMap()[stationId] ?? null
}

/** Real length of a leg, where its line file gives it. */
export const measuredLegM = (from: string, to: string): number | null => MEASURED_LINES.find((l) => l.from === from && l.to === to)?.legM ?? null

/** A through station whose own legs have a measured height near the stop only. */
export const isMeasuredStop = (stationId: string): boolean => MEASURED_STOPS.some((m) => m.id === stationId)

/** True when a measured open line (`legScape`) runs on the `along` side of `stationId` (`along >= 0`: departing `from`, `along < 0`: arriving `to`). */
export const hasMeasuredSide = (stationId: string, along: number): boolean =>
  stationId !== 'boston-south' &&
  MEASURED_LINES.some((l) => (along >= 0 ? l.from === stationId : l.to === stationId) && Boolean(l.scape || l.loadScape))

/** Side with the open view on the surveyed line beside a station: the one that arrives at negative distances, else the one that departs. */
export function openSideAt(stationId: string, along: number): -1 | 1 | 0 {
  return (MEASURED_STOPS.find((m) => m.id === stationId) ?? MEASURED_LINES.find((l) => (along < 0 ? l.to : l.from) === stationId))?.openSide ?? 0
}

/** Surveyed height over the stop in metres, `pastFoldM` past the fold. A cubic B-spline keeps the grade free of kinks. */
export function departureProfileHeight(p: DepartureProfile, pastFoldM: number): number {
  return heightAlong(p.cm, pastFoldM - p.leadM)
}

/** Height in metres `d` metres after the first of `cm`. */
export function heightAlong(cm: readonly number[], d: number): number {
  const u = Math.max(0, d / RAIL_PROFILE_STEP_M)
  const i = Math.floor(u), t = u - i
  const at = (k: number) => cm[Math.min(cm.length - 1, Math.max(0, k))]
  const w0 = (1 - t) ** 3, w1 = 3 * t ** 3 - 6 * t * t + 4, w3 = t ** 3
  return (w0 * at(i - 1) + w1 * at(i) + (6 - w0 - w1 - w3) * at(i + 1) + w3 * at(i + 2)) / 600
}

/** 0..1 inside a surveyed tunnel, over the same ramps as the tunnels of the general line. */
export function departureTunnelFactor(p: DepartureProfile, pastFoldM: number): number {
  const d = pastFoldM - p.leadM
  if (p.releaseM && pastFoldM > p.releaseM[1]) return 0
  let out = 0
  for (const [a, b] of p.tunnels) {
    if (b - a < TUNNEL_MIN_M || a + p.leadM < p.sharedM + p.partM || d < a - 20 || d > b + 20) continue
    out = Math.max(out, ramp(a - 20, a + 12, d) * (1 - ramp(b - 12, b + 20, d)))
  }
  return out
}

/** 0..1 for the height of the hill over a surveyed tunnel, over the same ramps as in a tunnel of the general line. A short tunnel has a lower hill. */
export function departureInnerMassif(p: DepartureProfile, pastFoldM: number): number {
  if (departureTunnelFactor(p, pastFoldM) <= 0) return 0
  const d = pastFoldM - p.leadM
  return Math.max(0, ...p.tunnels.map(([a, b]) => {
    const rise = Math.min(68, (b - a) / 2)
    return d < a || d > b ? 0 : (rise / 68) * ramp(a + 4, a + rise, d) * (1 - ramp(b - rise, b - 4, d))
  }))
}

/**
 * The headwall of a cover stands within 5 m before the surveyed end. The ground closes over the bore one terrain row
 * (6 m) behind it, so its step stays out of sight.
 */
const COVER_STEP_M = 4.5

/** Metres from the nearer end of the closed ground over a surveyed cover, or 0 outside one. */
export function departureCover(p: DepartureProfile, pastFoldM: number): number {
  const d = pastFoldM - p.leadM
  if (p.releaseM && pastFoldM > p.releaseM[1]) return 0
  for (const [a, b] of p.tunnels) {
    if (b - a < TUNNEL_MIN_M || a + p.leadM < p.sharedM + p.partM) continue
    const depth = Math.min(d - a, b - d) - COVER_STEP_M
    if (depth > 0) return depth
  }
  return 0
}

function ramp(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)))
  return t * t * t * (t * (t * 6 - 15) + 10)
}

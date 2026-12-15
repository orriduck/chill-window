import { GLOBAL_LOOP_LENGTH_M, getStationIndexById, getStationStopS } from '../GlobalRailNetwork'

/**
 * Stations that have a surroundings kit (`public/stations/<id>.json`, built by `npm run refs:stations -- kit`).
 * Adding a station: add its id here, run the kit command, then follow docs/landscape/stations/VERIFY.md.
 */
export const STATION_KIT_IDS: readonly string[] = ['zurich-hb']

/** Rings A and B (0–2 km) replace the procedural forest and settlement clusters around a kit station. */
export const STATION_KIT_CITY_RADIUS_M = 2_000
/** Trees thin out over this band outside the city radius instead of stopping at a hard circle. */
export const STATION_KIT_CITY_FADE_M = 300
/** The kit is fetched and built inside this route distance of the stop, and freed beyond the release distance. */
export const STATION_KIT_LOAD_M = 30_000
export const STATION_KIT_RELEASE_M = 32_000

export interface StationKitStop {
  id: string
  stopS: number
}

let stops: StationKitStop[] | null = null

export function stationKitStops(): readonly StationKitStop[] {
  stops ??= STATION_KIT_IDS.map((id) => ({ id, stopS: getStationStopS(getStationIndexById(id)) }))
  return stops
}

export function hasStationKit(id: string): boolean {
  return STATION_KIT_IDS.includes(id)
}

/** Signed route distance from the kit stop nearest to `s` (handles the loop wrap). */
export function alongFromStop(s: number, stopS: number): number {
  const d = s - stopS
  return d - Math.round(d / GLOBAL_LOOP_LENGTH_M) * GLOBAL_LOOP_LENGTH_M
}

/** The kit stop nearest to route distance `s`, with the signed distance from it, or `null` when none is within `rangeM`. */
export function nearestStationKit(s: number, rangeM: number): { id: string; stopS: number; along: number } | null {
  let best: { id: string; stopS: number; along: number } | null = null
  for (const k of stationKitStops()) {
    const along = alongFromStop(s, k.stopS)
    if (Math.abs(along) <= rangeM && (!best || Math.abs(along) < Math.abs(best.along))) best = { id: k.id, stopS: s - along, along }
  }
  return best
}

export type StopWorldPos = (stopS: number) => { x: number; y: number; z: number }

const stopPosCaches = new WeakMap<StopWorldPos, Map<number, { x: number; y: number; z: number }>>()

function stopPosition(stopS: number, stopPos: StopWorldPos): { x: number; y: number; z: number } {
  let cache = stopPosCaches.get(stopPos)
  if (!cache) stopPosCaches.set(stopPos, (cache = new Map()))
  let p = cache.get(stopS)
  if (!p) {
    const w = stopPos(stopS)
    p = { x: w.x, y: w.y, z: w.z }
    cache.set(stopS, p)
  }
  return p
}

/** The land of a kit city is flat at the stop's track height out to this radius, then blends back by the outer one. */
export const STATION_KIT_FLAT_INNER_M = 2_100
export const STATION_KIT_FLAT_OUTER_M = 2_800

/**
 * Real station cities sit on the stop's ground: macro terrain within the flat radius is pulled to the stop's track
 * height so the real buildings, streets and squares stand on level ground. Same inputs as the region plain hook.
 */
export function applyStationKitFlatten(y: number, s: number, wx: number, wz: number, stopPos: StopWorldPos): number {
  const k = nearestStationKit(s, STATION_KIT_FLAT_OUTER_M * 2)
  if (!k) return y
  const p = stopPosition(k.stopS, stopPos)
  const r = Math.hypot(wx - p.x, wz - p.z)
  if (r >= STATION_KIT_FLAT_OUTER_M) return y
  const t = Math.min(1, Math.max(0, (r - STATION_KIT_FLAT_INNER_M) / (STATION_KIT_FLAT_OUTER_M - STATION_KIT_FLAT_INNER_M)))
  const w = 1 - t * t * t * (t * (t * 6 - 15) + 10)
  return y + (p.y - y) * w
}

/**
 * True where a kit station's real city replaces procedural trees and settlements: within the city radius of the
 * stop in a straight line (the kit lays the real map rigidly on the stop). `s` is the route distance of the
 * point (only used to find the stop), `wx`/`wz` its world position. `jitter` in [0, 1) thins the edge band so
 * the forest edge is ragged; pass 0 for the hard inner circle.
 */
export function insideStationKitCity(s: number, wx: number, wz: number, stopPos: StopWorldPos, jitter = 0): boolean {
  const outer = STATION_KIT_CITY_RADIUS_M + STATION_KIT_CITY_FADE_M
  const k = nearestStationKit(s, outer * 2)
  if (!k) return false
  const p = stopPosition(k.stopS, stopPos)
  const r = Math.hypot(wx - p.x, wz - p.z)
  if (r <= STATION_KIT_CITY_RADIUS_M) return true
  if (r >= outer) return false
  return jitter > (r - STATION_KIT_CITY_RADIUS_M) / STATION_KIT_CITY_FADE_M
}

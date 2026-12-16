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

/** Kit city ground sits this far below the rails, level with the top of the ballast. */
export const STATION_KIT_GROUND_BELOW_RAIL_M = 0.4
const FLAT_BED_INNER_M = 8
const FLAT_BED_OUTER_M = 16

/**
 * Real station cities stand on level ground: within the flat radius of a kit stop, terrain more than FLAT_BED_OUTER_M
 * from the line is pulled to the local track height, so streets and squares meet the line without cuttings or
 * embankments. The rail bed itself keeps its grading. `y` is the final terrain height at (wx, wz).
 */
export function applyStationKitFlatten(y: number, s: number, lateralM: number, trackElev: number, wx: number, wz: number, stopPos: StopWorldPos): number {
  const k = nearestStationKit(s, STATION_KIT_FLAT_OUTER_M * 2)
  if (!k) return y
  const p = stopPosition(k.stopS, stopPos)
  const r = Math.hypot(wx - p.x, wz - p.z)
  if (r >= STATION_KIT_FLAT_OUTER_M) return y
  const t = Math.min(1, Math.max(0, (r - STATION_KIT_FLAT_INNER_M) / (STATION_KIT_FLAT_OUTER_M - STATION_KIT_FLAT_INNER_M)))
  const radial = 1 - t * t * t * (t * (t * 6 - 15) + 10)
  const b = Math.min(1, Math.max(0, (Math.abs(lateralM) - FLAT_BED_INNER_M) / (FLAT_BED_OUTER_M - FLAT_BED_INNER_M)))
  const w = radial * b * b * (3 - 2 * b)
  return y + (trackElev - STATION_KIT_GROUND_BELOW_RAIL_M - y) * w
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

/** Built-up cover of the loaded kit city beyond the city radius: 250 m tiles in the stop's straight frame. */
export interface StationKitBuiltUp {
  originX: number
  originZ: number
  fx: number
  fz: number
  lx: number
  lz: number
  tileM: number
  cover: Map<number, number>
  /** Parks and woods inside the city, as rings in the same frame (metres). */
  green: { ring: [number, number][]; a0: number; a1: number; l0: number; l1: number }[]
}

let builtUp: StationKitBuiltUp | null = null
let builtUpVersion = 0

export const builtUpTileKey = (i: number, j: number) => (i + 512) * 1024 + (j + 512)

export function setStationKitBuiltUp(next: StationKitBuiltUp | null): void {
  if (next === builtUp) return
  builtUp = next
  builtUpVersion++
}

let kitTrees: Float64Array | null = null

/** OSM street and park trees of the loaded kit, four numbers each: world x, world z, track s, crown scale. The forest system grows them. */
export function setStationKitTrees(next: Float64Array | null): void {
  if (next === kitTrees) return
  kitTrees = next
  builtUpVersion++
}

export function stationKitTrees(): Float64Array | null {
  return kitTrees
}

/** Closed 360-degree city ring painted from the loaded kit (StationPanorama.ts), seen from the stop. */
export interface StationKitPanorama {
  stopS: number
  albedo: HTMLCanvasElement | OffscreenCanvas
  emissive: HTMLCanvasElement | OffscreenCanvas
  /** Elevation (deg) of the top image row and the image row on the horizon. */
  maxElevDeg: number
  groundV: number
  /** Highest drawn elevation per column (deg). */
  profile: Float32Array
}

let kitPanorama: StationKitPanorama | null = null

export function setStationKitPanorama(next: StationKitPanorama | null): void {
  kitPanorama = next
}

export function stationKitPanorama(): StationKitPanorama | null {
  return kitPanorama
}

export function stationKitBuiltUpVersion(): number {
  return builtUpVersion
}

/** Footprint cover (0..1) of the kit city tile under world (wx, wz); 0 outside every loaded kit. */
export function stationKitBuiltUpCover(wx: number, wz: number): number {
  const b = builtUp
  if (!b) return 0
  const dx = wx - b.originX
  const dz = wz - b.originZ
  const i = Math.floor((dx * b.fx + dz * b.fz) / b.tileM)
  const j = Math.floor((dx * b.lx + dz * b.lz) / b.tileM)
  return b.cover.get(builtUpTileKey(i, j)) ?? 0
}

/** True where the loaded kit city has a park, wood or cemetery: trees may stand there inside the city. */
export function stationKitGreenAt(wx: number, wz: number): boolean {
  const b = builtUp
  if (!b || b.green.length === 0) return false
  const dx = wx - b.originX
  const dz = wz - b.originZ
  const a = dx * b.fx + dz * b.fz
  const l = dx * b.lx + dz * b.lz
  for (const g of b.green) {
    if (a < g.a0 || a > g.a1 || l < g.l0 || l > g.l1) continue
    let inside = false
    const r = g.ring
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      if (r[i][1] > l !== r[j][1] > l && a < ((r[j][0] - r[i][0]) * (l - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) inside = !inside
    }
    if (inside) return true
  }
  return false
}

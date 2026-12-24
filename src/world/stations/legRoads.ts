import type { WorldSurfaceSample } from '../UnifiedWorldSurface'
import type { Leg } from '../boston/portland/track'
import { RING0_MAX_LATERAL_M, RING1_GRID_STEP_M } from '../UnifiedWorldSurface'
import { ROAD_HALF_WIDTH_M, ROAD_MARK_CODE, pushVert, roadLiftM, upTri, type Acc } from './StationKitGeometry'

/** Streets beside an open line. A street is `class + 16 if one way + 32 without paint in a junction, count, gap to the start of the street before (2 bytes), side (2 bytes)`, then steps along and to the right. */
export interface RoadData {
  firstM: number
  alongM: number
  sideM: number
  data: string
  /** Level crossings, in data metres. */
  levelM?: readonly number[]
}

export interface TownRoad {
  /** Class of the station kits: 0 motorway to 10 busway. */
  cls: number
  oneway: boolean
  junction?: boolean
  halfM: number
  /** Metres along the line and metres right of it. */
  points: [past: number, lateralM: number][]
  /** The part of the line that the points cover. */
  from: number
  to: number
}

/** Streets in the order of `from`. No street is longer along the line than the second value. */
export interface TownRoads { roads: TownRoad[]; longestM: number }

export function decodeRoads(d: RoadData, toGame: (dataM: number) => number = (m) => m): TownRoads {
  const b = Uint8Array.from(atob(d.data), (c) => c.charCodeAt(0)), roads: TownRoad[] = []
  const signed = (v: number, bits: number) => (v << (32 - bits)) >> (32 - bits)
  let start = 0
  for (let i = 0; i < b.length;) {
    const cls = b[i] & 15, oneway = (b[i] & 16) > 0, junction = (b[i] & 32) > 0, count = b[i + 1]
    start += b[i + 2] | (b[i + 3] << 8)
    let along = start, side = signed(b[i + 4] | (b[i + 5] << 8), 16)
    i += 6
    const points: TownRoad['points'] = [[toGame(d.firstM + along * d.alongM), side * d.sideM]]
    for (let k = 1; k < count; k++, i += 2) {
      along += signed(b[i], 8)
      side += signed(b[i + 1], 8)
      points.push([toGame(d.firstM + along * d.alongM), side * d.sideM])
    }
    const pasts = points.map((p) => p[0])
    roads.push({ cls, oneway, junction, halfM: ROAD_HALF_WIDTH_M[cls], points, from: Math.min(...pasts), to: Math.max(...pasts) })
  }
  roads.sort((a, c) => a.from - c.from)
  return { roads, longestM: roads.reduce((m, r) => Math.max(m, r.to - r.from), 0) }
}

export function roadsBetween({ roads, longestM }: TownRoads, from: number, to: number): TownRoad[] {
  let lo = 0, hi = roads.length
  while (lo < hi) {
    const m = (lo + hi) >> 1
    if (roads[m].from < from - longestM) lo = m + 1
    else hi = m
  }
  const out: TownRoad[] = []
  for (; lo < roads.length && roads[lo].from < to; lo++) if (roads[lo].to >= from) out.push(roads[lo])
  return out
}

interface RoadGround {
  evaluateWorldSurface(x: number, z: number): Partial<WorldSurfaceSample> & { nearestS: number; lateralM: number }
  sampleGridTriangleHeight(x: number, z: number, step: number, memo?: Map<number, number>): { y: number }
  sampleRing0TriangleHeight?(s: number, lateralM: number, memo?: Map<number, number>, leg?: Leg): { y: number }
}

const STEP_M = 8
const SEAM_M = 24
/** Half width of the ballast of the second leg at a switch. */
const BED_HALF_M = 6

/** Height of the drawn land: the strip beside the line, and the grid outside it. Land of the other leg and the beds of both have none. */
export function roadGround(surface: RoadGround, leg?: Leg): (x: number, z: number) => number {
  const strip = new Map<number, number>(), grid = new Map<number, number>()
  return (x, z) => {
    const at = surface.evaluateWorldSurface(x, z), off = Math.abs(at.lateralM)
    if (at.leg && (at.leg !== leg || off < BED_HALF_M)) return -Infinity
    const near = off <= RING0_MAX_LATERAL_M && surface.sampleRing0TriangleHeight ? surface.sampleRing0TriangleHeight(at.nearestS, at.lateralM, strip, at.leg).y : -Infinity
    return off <= RING0_MAX_LATERAL_M - SEAM_M ? near : Math.max(near, surface.sampleGridTriangleHeight(x, z, RING1_GRID_STEP_M, grid).y)
  }
}

/** Lays one street on the land, in the asphalt and with the markings of the kit streets. */
export function buildTownRoad(acc: Acc, road: TownRoad, world: (past: number, lateralM: number) => { x: number; z: number }, ground: (x: number, z: number) => number, anchor: { x: number; y: number; z: number }, dryM: number): void {
  const ends = road.points.map(([past, side]) => world(past, side)), line: { x: number; z: number }[] = []
  ends.forEach((p, i) => {
    const q = ends[i + 1]
    if (!q) { line.push(p); return }
    const n = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / STEP_M))
    for (let k = 0; k < n; k++) line.push({ x: p.x + ((q.x - p.x) * k) / n, z: p.z + ((q.z - p.z) * k) / n })
  })
  const lift = roadLiftM(road.cls), tint: [number, number, number] = [road.halfM / 16, road.oneway ? 1 : 0, road.junction ? 1 : 0], code = ROAD_MARK_CODE + road.cls
  let along = 0, before: [number, number] | null = null
  line.forEach((p, i) => {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], n = Math.hypot(b.x - a.x, b.z - a.z) || 1
    if (i > 0) along += Math.hypot(p.x - a.x, p.z - a.z)
    const px = ((b.z - a.z) / n) * road.halfM, pz = (-(b.x - a.x) / n) * road.halfM
    const left = ground(p.x + px, p.z + pz), right = ground(p.x - px, p.z - pz), mid = ground(p.x, p.z)
    if (mid < dryM || Math.min(left, right) === -Infinity) { before = null; return }
    // The crown of a hill between the two edges would show through the street.
    const crown = Math.max(0, mid - (left + right) / 2)
    const pair: [number, number] = [
      pushVert(acc, p.x + px - anchor.x, left + crown + lift - anchor.y, p.z + pz - anchor.z, 0, 1, 0, tint, code, road.halfM, along),
      pushVert(acc, p.x - px - anchor.x, right + crown + lift - anchor.y, p.z - pz - anchor.z, 0, 1, 0, tint, code, -road.halfM, along)
    ]
    if (before) {
      upTri(acc, before[0], before[1], pair[1])
      upTri(acc, before[0], pair[1], pair[0])
    }
    before = pair
  })
}

/** Outline of each piece of a street in world x and z. */
export function roadRings(road: TownRoad, from: number, to: number, reachM: number, world: (past: number, lateralM: number) => { x: number; z: number }): number[][] {
  const out: number[][] = []
  for (let i = 1; i < road.points.length; i++) {
    const [a, b] = [road.points[i - 1], road.points[i]]
    if (Math.max(a[0], b[0]) < from || Math.min(a[0], b[0]) > to || Math.min(Math.abs(a[1]), Math.abs(b[1])) > reachM) continue
    const p = world(...a), q = world(...b), n = Math.hypot(q.x - p.x, q.z - p.z) || 1
    const x = ((q.z - p.z) / n) * road.halfM, z = (-(q.x - p.x) / n) * road.halfM
    out.push([p.x + x, p.z + z, q.x + x, q.z + z, q.x - x, q.z - z, p.x - x, p.z - z])
  }
  return out
}

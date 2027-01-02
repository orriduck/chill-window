import { curveRows } from './roadCurve'
import type { WorldSurfaceSample } from '../UnifiedWorldSurface'
import type { Leg } from '../boston/portland/track'
import type { Crossing } from '../crossings'
import type { RoadClearanceSegment } from '../roadClearance'
import { RING0_MAX_LATERAL_M, RING1_GRID_STEP_M } from '../UnifiedWorldSurface'
import { EDGE_CONCRETE_CODE, EDGE_RIB_CODE, EDGE_STONE_CODE, STREET_WALL_COLOUR, ROAD_HALF_WIDTH_M, ROAD_MARK_CODE, SURF_PLAIN, orientTri, pushVert, rgb, roadLiftM, smoothLockedVerticalProfile, upTri, type Acc } from './StationKitGeometry'
import type { HighwayFurnitureCollector, HighwayFurnitureSample } from './highwayFurniture'
import { gradeHighways, type GradeLand } from './highwayGrade'
import { stationKitTerrainVersion } from './stationKits'
import { PointCache } from '../pointCache'
import { finishSteps, type Steps } from '../../core/slicedWork'
import { solveConnectedStreetSteps, type RoadSurfaceTriangle } from './connectedStreetSurfaces'
import { registerSceneryPoint, type SceneryRegistration } from '../sceneryRegistration'

/** Streets beside an open line. A street is `class + 16 if one way + 32 without paint + 64 with a width of its own + 128 if on a bridge, that width in 0.25 m, count, gap to the start of the street before (2 bytes), side (2 bytes)`, then steps along and to the right. */
export interface RoadData {
  registration?: SceneryRegistration
  /** Survey intervals whose streets share a full-width grade/clearance solve. */
  continuousGradesM?: readonly (readonly [number, number])[]
  firstM: number
  alongM: number
  sideM: number
  data: string
  /** Full coordinates across a change of closest rail arm. These are world
   * chords, never interpolated route-coordinate steps: [flags,width/0.25,...past,right]. */
  direct?: readonly (readonly number[])[]
  /** Level crossings, in data metres. */
  levelM?: readonly number[]
  /** Mouths of motorway tunnels: metres along and to the right. */
  portals?: readonly (readonly number[])[]
  /** Noise walls of the motorways: height in 0.1 m, then along and right of each corner in half metres. */
  walls?: readonly (readonly number[])[]
  /** Exit signs of the motorways: metres along and to the right, country, number, name, metres to the exit. */
  exits?: readonly (readonly [number, number, string, string, string, number])[]
  /** Maximum length of an unsized bridge-to-fork connector in this bake. */
  matchBridgeApproachesM?: number
  wallColours?: readonly (readonly [fromM: number, toM: number, colour: number])[]
  /** Measured bridges by `deckKey`: height over the rail in 0.1 m, at even steps from the first to the last point. */
  decks?: Readonly<Record<string, readonly number[]>>
}

/** The two ends of a street in data metres. */
export const deckKey = (points: TownRoad['points']): string => [points[0], points[points.length - 1]].map(p => p.map(v => v.toFixed(1)).join()).join(' ')

export interface NoiseWall { highM: number; points: [past: number, lateralM: number][]; from: number }
export interface ExitSign { past: number; lateralM: number; country: string; ref: string; name: string; aheadM: number }

export interface TownRoad {
  continuousGrade?: boolean
  /** Class of the station kits: 0 motorway to 10 busway, and 11 for a farm track. `oneway` marks a track of earth and grass. */
  cls: number
  oneway: boolean
  junction?: boolean
  bridgeApproachM?: number
  /** True when the OSM way is tagged `bridge=yes` / `viaduct`. */
  bridge?: boolean
  /** Height over the rail of the built deck that the start and the end of this bridge join. The bridges that go on from it pass over the streets. */
  deckM?: readonly [start: number | null, end: number | null]
  /** The measured deck of the whole bridge, also where this street is a part of it. */
  measured?: { points: TownRoad['points']; overRailM: readonly number[] }
  /** A measured approach to a bridge: a bank with walls, not a deck. */
  fill?: boolean
  wallColour?: number
  halfM: number
  /** Metres along the line and metres right of it. */
  points: [past: number, lateralM: number][]
  /** The part of the line that the points cover. */
  from: number
  to: number
}

/** Streets in the order of `from`. No street is longer along the line than the second value. */
export interface TownRoads {
  roads: TownRoad[]
  longestM: number
  /** Level crossings of the map, in metres along the line. */
  levels?: readonly number[]
  portals?: readonly (readonly [past: number, lateralM: number])[]
  walls?: readonly NoiseWall[]
  exits?: readonly ExitSign[]
}

export function decodeRoads(d: RoadData, toGame: (dataM: number) => number = (m) => m): TownRoads {
  const b = Uint8Array.from(atob(d.data), (c) => c.charCodeAt(0)), roads: TownRoad[] = []
  const signed = (v: number, bits: number) => (v << (32 - bits)) >> (32 - bits)
  const place = (past: number, right: number): [number, number] => { const p = registerSceneryPoint(d.registration, past, right); return [toGame(p.past), p.right] }
  const add = (head: number, own: number, data: TownRoad['points']) => {
    const points = data.map(([past, right]) => place(past, right)), deck = d.decks?.[deckKey(data)]
    const cls = head & 15, oneway = Boolean(head & 16), junction = Boolean(head & 32), bridge = Boolean(head & 128)
    const pasts = points.map(p => p[0]), from = Math.min(...pasts), to = Math.max(...pasts)
    const continuousGrade = d.continuousGradesM?.some(([a, b]) => to >= toGame(a) && from <= toGame(b))
    const road: TownRoad = { cls, oneway, junction, bridge, halfM: own || ROAD_HALF_WIDTH_M[cls], points, from, to, ...(continuousGrade ? { continuousGrade } : {}) }
    if (d.matchBridgeApproachesM && junction && !oneway && !bridge && own) road.bridgeApproachM = d.matchBridgeApproachesM
    const wallColour = d.wallColours?.find(([a, b]) => points.every(([past]) => past >= toGame(a) && past <= toGame(b)))?.[2]
    if (wallColour !== undefined) road.wallColour = wallColour
    if (deck && !bridge) road.fill = true
    if (deck) road.measured = { points, overRailM: deck.map((v) => v / 10) }
    roads.push(road)
  }
  let start = 0
  for (let i = 0; i < b.length;) {
    const head = b[i]
    const own = head & 64 ? b[++i] / 8 : 0, count = b[i + 1]
    start += b[i + 2] | (b[i + 3] << 8)
    let along = start, side = signed(b[i + 4] | (b[i + 5] << 8), 16)
    i += 6
    const points: TownRoad['points'] = [[d.firstM + along * d.alongM, side * d.sideM]]
    for (let k = 1; k < count; k++, i += 2) {
      along += signed(b[i], 8)
      side += signed(b[i + 1], 8)
      points.push([d.firstM + along * d.alongM, side * d.sideM])
    }
    add(head, own, points)
  }
  for (const [head, width, ...coords] of d.direct ?? []) add(head, head & 64 ? width / 8 : 0, Array.from({ length: coords.length / 2 }, (_, i) => [coords[2 * i], coords[2 * i + 1]]))
  roads.sort((a, c) => a.from - c.from)
  return { roads, longestM: roads.reduce((m, r) => Math.max(m, r.to - r.from), 0), levels: d.levelM?.map(toGame),
    portals: d.portals?.map(([along, side]) => place(along, side)),
    walls: d.walls?.map(([high, ...at]) => {
      const points = Array.from({ length: at.length / 2 }, (_, i) => place(at[2 * i] * d.alongM, at[2 * i + 1] * d.sideM))
      return { highM: high / 10, points, from: Math.min(...points.map((p) => p[0])) }
    }),
    exits: d.exits?.map(([along, lateralM, country, ref, name, aheadM]) => { const [past, right] = place(along, lateralM); return { past, lateralM: right, country, ref, name, aheadM } })
  }
}

const TWICE_M = 1.5
const BRIDGE_TWICE_M = 2.0
const TWICE_MIN_M = 4
const PIECE_MIN_M = 0.5
const ORPHAN_BRIDGE_MAX_LEN_M = 32

/** True when two road classes can legally transition across a crossing deck or bridge abutment (e.g. motorway<->ramp, primary<->secondary, residential<->primary). */
export function compatibleRoadClass(a: number, b: number): boolean {
  if (a === b || Math.abs(a - b) <= 1) return true
  if (a === 5 || b === 5) return Math.min(a, b) <= 4
  const lo = Math.min(a, b), hi = Math.max(a, b)
  return (lo === 2 && hi === 6) || (lo === 3 && hi === 6)
}

/** Removes degenerate isolated bridge stubs (`len <= 32 m`) that have no continuing road or compatible crossing connection within `DECK_JOIN_M` at either end. */
export function pruneOrphanBridgeStubs(roads: readonly TownRoad[], crossings: readonly Crossing[] = []): TownRoad[] {
  const crossingPts: { cls: number; pt: [number, number] }[] = []
  for (const c of crossings) {
    if (c.kind === 'water' || c.points.length < 2) continue
    if (c.kind === 'over') {
      crossingPts.push(
        { cls: c.cls, pt: [c.points[0].past, c.points[0].lat] },
        { cls: c.cls, pt: [c.points[c.points.length - 1].past, c.points[c.points.length - 1].lat] }
      )
    } else {
      for (const p of c.points) crossingPts.push({ cls: c.cls, pt: [p.past, p.lat] })
    }
  }
  const roadLen = (r: TownRoad): number => {
    let l = 0
    for (let i = 1; i < r.points.length; i++) l += Math.hypot(r.points[i][0] - r.points[i - 1][0], r.points[i][1] - r.points[i - 1][1])
    return l
  }
  const nearAny = (self: TownRoad, pt: [number, number]): boolean => {
    const [px, py] = pt
    for (const c of crossingPts) {
      if (!compatibleRoadClass(c.cls, self.cls)) continue
      if (Math.hypot(c.pt[0] - px, c.pt[1] - py) <= DECK_JOIN_M) return true
    }
    for (const o of roads) {
      if (o === self) continue
      if (o.from > px + DECK_JOIN_M || o.to < px - DECK_JOIN_M) continue
      const o0 = o.points[0], o1 = o.points[o.points.length - 1]
      if (Math.hypot(o0[0] - px, o0[1] - py) <= DECK_JOIN_M || Math.hypot(o1[0] - px, o1[1] - py) <= DECK_JOIN_M) return true
    }
    return false
  }
  return roads.filter((r) => {
    if (!r.bridge || r.points.length < 2) return true
    if (roadLen(r) > ORPHAN_BRIDGE_MAX_LEN_M) return true
    return nearAny(r, r.points[0]) || nearAny(r, r.points[r.points.length - 1])
  })
}

/** A crossing of the line lays its own part of the street. The street gives way there, else it lies in the crossing at another height. */
export function giveWayToCrossings(town: TownRoads, crossings: readonly Crossing[]): TownRoads {
  const own = crossings.filter((c) => c.kind !== 'water')
  const rawRoads = town.roads.flatMap((road) => {
    const near = road.bridge
      ? own.filter((c) => c.kind === 'over' && compatibleRoadClass(c.cls, road.cls) && c.from < road.to + BRIDGE_TWICE_M && c.to > road.from - BRIDGE_TWICE_M)
      : own.filter((c) => c.cls === road.cls && c.from < road.to + TWICE_M && c.to > road.from - TWICE_M)
    if (!near.length) return [road]
    const run = [0]
    for (let i = 1; i < road.points.length; i++) run.push(run[i - 1] + Math.hypot(road.points[i][0] - road.points[i - 1][0], road.points[i][1] - road.points[i - 1][1]))
    const total = run[run.length - 1]
    // A sub-4 m mouth buffer is still owned by the crossing. Requiring its
    // exact shared boundary and full collinear containment preserves genuine
    // short source edges and nearby roads on a separate layer.
    if (!road.bridge && total <= TWICE_MIN_M && near.some(c => c.kind === 'over' && c.boundedApproach &&
      [c.points[0], c.points.at(-1)!].some(e => road.points.some(p => Math.hypot(p[0] - e.past, p[1] - e.lat) < 1e-5)) &&
      road.points.every(([past, lat]) => c.points.some((b, i) => {
        const a = c.points[i - 1]
        if (!a) return false
        const dx = b.past - a.past, dy = b.lat - a.lat, n = Math.hypot(dx, dy)
        const t = ((past - a.past) * dx + (lat - a.lat) * dy) / (n * n)
        return n > 0.01 && t >= -1e-6 && t <= 1 + 1e-6 && Math.abs((past - a.past) * dy - (lat - a.lat) * dx) / n < 0.5
      })))) return []
    const at = (d: number): [number, number, number, number] => {
      const i = Math.max(1, run.findIndex((r) => r >= d)), [a, b] = [road.points[i - 1], road.points[i]], n = run[i] - run[i - 1] || 1, t = (d - run[i - 1]) / n
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, (b[0] - a[0]) / n, (b[1] - a[1]) / n]
    }
    const parts: { from: number; to: number; start?: [number, number]; end?: [number, number] }[] = [{ from: 0, to: total }]
    const tol = road.bridge ? BRIDGE_TWICE_M : TWICE_M
    for (const c of near) {
      const on = (d: number) => {
        const [x, y, ux, uy] = at(d)
        return c.points.some((q, i) => {
          const p = c.points[i - 1]
          if (!p) return false
          const dx = q.past - p.past, dy = q.lat - p.lat, len = Math.hypot(dx, dy)
          if (len < 0.01 || Math.abs(dx * ux + dy * uy) < 0.9 * len) return false
          const t = ((x - p.past) * dx + (y - p.lat) * dy) / (len * len)
          return t >= 0 && t <= 1 && Math.abs((x - p.past) * dy - (y - p.lat) * dx) / len < tol
        })
      }
      for (let d = 0; d <= total; d++) {
        if (!on(d)) continue
        const a = d
        while (d + 1 <= total && on(d + 1)) d++
        if (d - a < TWICE_MIN_M) continue
        const tip = (from: number): [number, number] | undefined => {
          const [x, y] = at(from), p = [c.points[0], c.points[c.points.length - 1]].find((e) => Math.hypot(e.past - x, e.lat - y) < 2 * tol)
          return p && [p.past, p.lat]
        }
        const start = tip(a), end = tip(d), part = parts.find((r) => r.from <= a && r.to >= d)
        if (part) parts.splice(parts.indexOf(part), 1, { ...part, to: a, end: start ?? part.end }, { ...part, from: d, start: end ?? part.start })
      }
    }
    if (parts.length === 1) return [road]
    const minPiece = road.bridge ? TWICE_MIN_M : PIECE_MIN_M
    return parts.filter((r) => r.to - r.from > minPiece).map((r): TownRoad => {
      const [a, b] = [at(r.from), at(r.to)], points: TownRoad['points'] = [r.start ?? [a[0], a[1]], ...road.points.filter((_, i) => run[i] > r.from + PIECE_MIN_M && run[i] < r.to - PIECE_MIN_M), r.end ?? [b[0], b[1]]]
      const pasts = points.map((p) => p[0])
      return { ...road, points, from: Math.min(...pasts), to: Math.max(...pasts) }
    })
  })
  const roads = pruneOrphanBridgeStubs(rawRoads, own)
  return { ...town, roads: roads.sort((a, b) => a.from - b.from) }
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
  /** Height over the rail that the land above a tunnel has at least. */
  coverM?(s: number): number
}

const STEP_M = 8
/** Tighter along-track sampling for wider/higher-class roads so terrain triangle ridges cannot poke through the asphalt. */
const WIDE_STEP_M = 5
const WIDE_HALF_M = 4
const SEAM_M = 24
/** Half width of the ballast of the second leg at a switch. */
const BED_HALF_M = 6
/** Cluster radius for road endpoints sharing an OSM junction node (quantized to 0.5 m in roads.ts). */
const JUNCTION_CLUSTER_M = 1.6
/** Maximum collinear motorway gap (m) bridged when OSM splits a short (< MIN_M) segment at a ramp or overpass. */
const MOTORWAY_GAP_MAX_M = 12.5
/** Maximum distance along two acute-angle diverging arms (e.g. motorway + ramp) to fill the narrow gore wedge. */
const GORE_MAX_LEN_M = 36
/** Stop filling a ramp gore once the clear gap between the facing asphalt edges exceeds this width (m). */
const GORE_MAX_EDGE_GAP_M = 3.2
/** Maximum taper length (m) when a wider motorway segment transitions down to a narrower collinear segment. */
const WIDTH_TAPER_MAX_M = 16

/** The bed of both tracks, as wide as tools/station-refs/legroads.py keeps it free. */
const BED_LEFT_M = 7
const BED_RIGHT_M = 11
/** The land of the bed lies less than this under the rails. In the cut of an underpass it lies lower, over a tunnel higher. */
const BED_LOW_M = 1.5
const BED_HIGH_M = 1
/** Land this high over the rail is the roof of a cover, also in its last metres. */
const OVER_BED_M = 5.5
const CROSSING_REACH_M = 50

/** Whether the land at a place is the bed of the line, where only a level crossing lets a street through. `y` is its height. */
export type OnBed = (x: number, z: number, y: number) => boolean

export function bedOfLine(surface: RoadGround, levels: readonly number[], baseS: number): OnBed {
  return (x, z, y) => {
    const { leg, lateralM: lat, nearestS: s, trackElev: rail } = surface.evaluateWorldSurface(x, z)
    if (leg || rail === undefined || lat < -BED_LEFT_M || lat > BED_RIGHT_M || y < rail - BED_LOW_M || y > rail + BED_HIGH_M) return false
    return !levels.some((m) => Math.abs(baseS + m - s) < CROSSING_REACH_M)
  }
}

export function onRails(surface: RoadGround): (x: number, z: number) => boolean {
  return (x, z) => {
    const { lateralM: lat, trackElev, tunnelFactor = 0, height = -Infinity } = surface.evaluateWorldSurface(x, z)
    return trackElev !== undefined && tunnelFactor < 0.3 && height < trackElev + OVER_BED_M && lat > -BED_LEFT_M && lat < BED_RIGHT_M
  }
}

const ROAD_GROUND_POINTS = 1 << 16

/** Height of the drawn land: the strip beside the line, and the grid outside it. Land of the other leg and the beds of both have none. */
export function roadGround(surface: RoadGround, leg?: Leg): (x: number, z: number) => number {
  const strip = new Map<number, number>(), grid = new Map<number, number>(), known = new PointCache(ROAD_GROUND_POINTS)
  let version = stationKitTerrainVersion()
  const height = (x: number, z: number): number => {
    const at = surface.evaluateWorldSurface(x, z), off = Math.abs(at.lateralM)
    if (at.leg && (at.leg !== leg || (off < BED_HALF_M && !((at.height ?? -Infinity) > (at.trackElev ?? Infinity) + OVER_BED_M)))) return -Infinity
    const near = off <= RING0_MAX_LATERAL_M && surface.sampleRing0TriangleHeight ? surface.sampleRing0TriangleHeight(at.nearestS, at.lateralM, strip, at.leg).y : -Infinity
    const y = off <= RING0_MAX_LATERAL_M - SEAM_M ? near : Math.max(near, surface.sampleGridTriangleHeight(x, z, RING1_GRID_STEP_M, grid).y)
    // A surface street must never slice through the interior of a shallow tunnel bore.
    if ((at.tunnelFactor ?? 0) > 0.3 && off < 9.5 && at.trackElev !== undefined && y < at.trackElev + (surface.coverM?.(at.nearestS) ?? 7.5)) return -Infinity
    return y
  }
  return (x, z) => {
    if (version !== stationKitTerrainVersion()) { version = stationKitTerrainVersion(); known.clear() }
    const hit = known.get(x, z)
    if (hit) return hit[0]
    const y = height(x, z)
    known.set(x, z, y, 0)
    return y
  }
}

/** A street goes over a river or underpass on a deck from abutment to abutment. */
const DECK_OVER_WATER_M = 1.5
const DECK_FROM_M = 9
const DECK_THICK_M = 0.85
const PARAPET_M = 0.95
const PARAPET_THICK_M = 0.3
const DECK_COLOUR = rgb(0xa8a49c)
const DECK_CAP_COLOUR = rgb(0xb8b4ac)
const SOFFIT_COLOUR = rgb(0x64625e)
const PIER_COLOUR = rgb(0x908c84)
/** Minimum deck-surface height over a crossed street (4.0 m headroom + 0.85 m girder). */
const ROAD_BRIDGE_CLEAR_M = 4.85
/** Minimum clearance above water for an OSM road bridge. */
const WATER_BRIDGE_CLEAR_M = 2.6
/** Minimum height above water before emitting bridge soffit/parapets/abutments. */
const BRIDGE_ELEV_MIN_M = 0.45
/** Minimum height above dry ground before emitting an open-underneath bridge deck (below this, sit on a solid retaining wall). */
const BRIDGE_DRY_ELEV_MIN_M = 1.8
/** Minimum height above terrain to place intermediate bridge piers. */
const PIER_MIN_CLEAR_M = 2.2
const PIER_PITCH_M = 20
/** Minimum median clearance (m) preserved between opposing one-way motorway carriageways. */
const MEDIAN_CLEAR_M = 1.6
/** A street that stays longer than this over its river lies beside it on the map. */
const DECK_MAX_M = 260
/** A road this near to a deck over the line goes on from it. */
const DECK_JOIN_M = 14

export interface RoadBridgeProfile {
  dists: number[]
  ys: (number | null)[]
  pts: { x: number; z: number }[]
  totalLen: number
  /** Match the approach height at both dry bank abutments. */
  joinBanks?: boolean
  /** The lower continuation carries both decks on one frame. */
  upperRiseM?: number
  onLowerFrame?: boolean
  /** True when the start or end connects to another bridge segment (no end abutment wall needed there). */
  startBridgeConn: boolean
  endBridgeConn: boolean
  /** The road stands on a wall up to this height, and on a deck over deeper ground. A mapped bridge has none: it is a deck from end to end. */
  fillM?: number
}

export interface RoadWidthProfile {
  leftStart: number
  leftMid: number
  leftEnd: number
  rightStart: number
  rightMid: number
  rightEnd: number
  taperStartM: number
  taperEndM: number
  markHalfM: number
}

interface CrossingSeg {
  ax: number
  az: number
  bx: number
  bz: number
  yA: number
  yB: number
  halfM: number
  water: boolean
}

interface WallOpening {
  /** Fractions along the exposed wall and highest pavement underneath. */
  from: number
  to: number
  y: number
}

export interface RoadTileLayout {
  /** Width to cross before a minor arm reaches the middle of a wider street. */
  mouthHalfM?(road: TownRoad, point: TownRoad['points'][number]): number
  prepareSurfaces?(river: Parameters<typeof layStreet>[4], onBed: OnBed | undefined): Steps
  /** Whether this point of a street is its end or shared with another one: all streets have one height there. */
  isJoint(point: TownRoad['points'][number]): boolean
  /** Keep overlapping pavement fixed even when the other street has no shared node. */
  nearStreet?(road: TownRoad, x: number, z: number, reach: number): boolean
  /** Beside the rails and under a bridge a street keeps the height of the land. */
  keepsLand(x: number, z: number): boolean
  /** Height of the level place where streets meet, off a slope of the land. Null where the land, a bridge or a crossing of the line gives it. */
  jointY(point: TownRoad['points'][number]): number | null
  /** The same places on a crossing, in metres along its street. */
  crossingJoints(c: Crossing): readonly { run: number; y: number; lx?: number; lz?: number }[]
  /** The rows of the streets that are laid. */
  laid: Map<TownRoad, LaidStreet>
  /** Final two-arm miters already close the entire shared cross-section. */
  miteredEnds?: Map<TownRoad, Set<boolean>>
  bridges: Map<TownRoad, RoadBridgeProfile>
  widths: Map<TownRoad, RoadWidthProfile>
  deckAt(road: TownRoad, dist: number): number | null
  isSharedBridgeEdge(road: TownRoad, x: number, z: number, ox: number, oz: number, y: number): boolean
  /** True when a grounded retaining-wall edge faces across the mouth of a joining level/under crossing road. */
  isCrossingMouth?(x: number, z: number, ox: number, oz: number): boolean
  /** Lays the streets that `crossingFloor` and `wallOpenings` read for this wall, a few rows at a time. */
  prepareWall?(road: TownRoad | null, x0: number, z0: number, x1: number, z1: number, lay: (r: TownRoad) => Steps<LaidStreet>): Steps
  /** Highest crossing pavement intersected by this wall, or -Infinity. */
  crossingFloor?(x0: number, z0: number, x1: number, z1: number, footY: number, topY: number): number
  /** Actual intervals occupied by other road surfaces, including tracks and access paths. */
  wallOpenings?(road: TownRoad | null, x0: number, z0: number, x1: number, z1: number, footY: number, topY: number, lay: (r: TownRoad) => LaidStreet): WallOpening[]
  /** True when a highway/ramp edge sits inside or across the mouth of an intersecting/merging road (suppresses blocking guardrails/barriers). */
  isInsideOtherHighway(road: TownRoad, x: number, z: number, y: number, ox?: number, oz?: number): boolean
  junctionDeckY(arms: readonly { road: TownRoad; atEnd: boolean }[]): number | null
  /** All these streets meet in a tunnel. */
  isBored(arms: readonly { road: TownRoad; atEnd: boolean }[]): boolean
  /** How high the walls of all these streets go before a deck takes over. */
  junctionFillM(arms: readonly { road: TownRoad }[]): number
  clearForPier(road: TownRoad | null, x: number, z: number, deckY: number): boolean
  /** True when a non-bridge `cls === 9` service spur terminates at a dangling dead end (mirrors `skipDeadEndService`). */
  isDeadEndService(road: TownRoad): boolean
}

function evalBridgeProfile(p: RoadBridgeProfile, dist: number): number | null {
  const n = p.dists.length
  if (n < 2) return null
  if (dist <= p.dists[0]) return p.ys[0]
  if (dist >= p.dists[n - 1]) return p.ys[n - 1]
  let lo = 0, hi = n - 1
  while (lo + 1 < hi) {
    const m = (lo + hi) >> 1
    if (p.dists[m] <= dist) lo = m
    else hi = m
  }
  const y0 = p.ys[lo], y1 = p.ys[hi]
  if (y0 === null || y1 === null) return null
  if (y0 === -Infinity || y1 === -Infinity) return -Infinity
  const span = p.dists[hi] - p.dists[lo]
  const t = span > 1e-4 ? (dist - p.dists[lo]) / span : 0
  return y0 + (y1 - y0) * t
}

function segIntersectXZ(ax: number, az: number, bx: number, bz: number, cx: number, cz: number, dx: number, dz: number): { t: number; u: number; x: number; z: number } | null {
  const rX = bx - ax, rZ = bz - az, sX = dx - cx, sZ = dz - cz
  const det = rX * sZ - rZ * sX
  if (Math.abs(det) < 1e-6) return null
  const qX = cx - ax, qZ = cz - az
  const t = (qX * sZ - qZ * sX) / det
  const u = (qX * rZ - qZ * rX) / det
  if (t < 0 || t > 1 || u < 0 || u > 1) return null
  return { t, u, x: ax + rX * t, z: az + rZ * t }
}

/** Clip a wall segment to a pavement triangle in plan. The three
 * barycentric weights must stay nonnegative over the surviving interval. */
function wallOverlap(x0: number, z0: number, x1: number, z1: number, tri: RoadSurfaceTriangle): WallOpening | null {
  const [a, b, c] = tri
  const det = (b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0])
  if (Math.abs(det) < 1e-8) return null
  let from = 0, to = 1, y0 = 0, y1 = 0
  for (let i = 0; i < 3; i++) {
    const p = tri[(i + 1) % 3], q = tri[(i + 2) % 3]
    const dx = q[0] - p[0], dz = q[2] - p[2]
    const u = (dx * (z0 - p[2]) - dz * (x0 - p[0])) / det
    const v = (dx * (z1 - p[2]) - dz * (x1 - p[0])) / det
    if (u < 0 && v < 0) return null
    if (u < 0) from = Math.max(from, u / (u - v))
    if (v < 0) to = Math.min(to, u / (u - v))
    if (from >= to) return null
    y0 += u * tri[i][1]
    y1 += v * tri[i][1]
  }
  return { from, to, y: y0 + (y1 - y0) * (y1 > y0 ? to : from) }
}

function closestPointOnPolyline(pts: readonly { x: number; z: number }[], dists: readonly number[], x: number, z: number): { dist: number; along: number; qx: number; qz: number } {
  let bestD2 = Infinity, bestAlong = 0, bqx = pts[0].x, bqz = pts[0].z
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], dx = b.x - a.x, dz = b.z - a.z, len2 = dx * dx + dz * dz
    const t = len2 > 1e-6 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / len2)) : 0
    const qx = a.x + dx * t, qz = a.z + dz * t
    const d2 = (x - qx) * (x - qx) + (z - qz) * (z - qz)
    if (d2 < bestD2) {
      bestD2 = d2
      bestAlong = dists[i] + (dists[i + 1] - dists[i]) * t
      bqx = qx
      bqz = qz
    }
  }
  return { dist: Math.sqrt(bestD2), along: bestAlong, qx: bqx, qz: bqz }
}

interface SolvedRoad { road: TownRoad; pts: { x: number; z: number }[]; dists: number[]; totalLen: number; startCl: number; endCl: number; minX: number; maxX: number; minZ: number; maxZ: number }
/** A deck this little over the land ends there. From the asphalt of a street to that of the viaduct over it, and the steepest way up to that height and down from it. */
const ON_LAND_M = 1.5, OTHER_DECK_M = 3, FILL_M = 15, SLIP_GAP_M = 11, VIADUCT_CLEAR_M = 5.6, VIADUCT_GRADE = 0.06, LANDING_GRADE = 0.09

/** Bridges that go on from a built deck (`deckM`) start at its height and keep clear of each street under them. Gives the heights of one bridge. */
function viaductOver(infos: readonly SolvedRoad[], { pinned, overConn, nodeY }: { pinned: Uint8Array; overConn: Uint8Array; nodeY: Float64Array }, railY: (past: number) => number, ground: (x: number, z: number) => number): ((info: SolvedRoad, dists: readonly number[], ys: number[]) => void) | undefined {
  const chain = new Set(infos.filter((i) => i.road.deckM)), at = new Map<number, SolvedRoad[]>()
  if (!chain.size) return undefined
  for (const i of infos) if (i.road.bridge) for (const c of new Set([i.startCl, i.endCl])) at.set(c, [...(at.get(c) ?? []), i])
  for (const { road, startCl, endCl } of chain) road.deckM!.forEach((h, k) => {
    if (h === null) return
    const c = k ? endCl : startCl
    nodeY[c] = railY(road.points[k ? road.points.length - 1 : 0][0]) + h
    pinned[c] = overConn[c] = 1
  })
  const street = (i: SolvedRoad) => i.road.cls >= 2 && !(i.road.cls === 5 && i.road.oneway), queue = [...chain]
  // A slip road that starts in its own lane starts beside the joint.
  const ends = [...at].map(([c, [i]]) => ({ c, p: i.startCl === c ? i.pts[0] : i.pts[i.pts.length - 1] })), beside = new Map(ends.map(({ c, p }) => [c, ends.filter((e) => e.c !== c && Math.hypot(e.p.x - p.x, e.p.z - p.z) < SLIP_GAP_M).map((e) => e.c)]))
  const armsOf = (c: number) => [c, ...beside.get(c) ?? []].flatMap((e) => at.get(e) ?? [])
  for (const i of queue) for (const c of [i.startCl, i.endCl]) for (const o of armsOf(c)) if (!chain.has(o) && !street(o)) { chain.add(o); queue.push(o) }
  /** Metres along the chain from a set of places on it, for each joint. */
  const reach = (from: readonly [number, number][]): Map<number, number> => {
    const far = new Map(from), todo = from.map(([c]) => c)
    const go = (o: number, d: number) => { if (d < (far.get(o) ?? Infinity)) { far.set(o, d); todo.push(o) } }
    for (let c = todo.shift(); c !== undefined; c = todo.shift()) {
      for (const o of beside.get(c) ?? []) go(o, far.get(c)!)
      for (const i of at.get(c) ?? []) if (chain.has(i)) go(i.startCl === c ? i.endCl : i.startCl, far.get(c)! + i.totalLen)
    }
    return far
  }
  const needs: { info: SolvedRoad; d: number; halfM: number; y: number; far: Map<number, number> }[] = []
  for (const info of chain) for (const under of infos) {
    if (chain.has(under) || under.minX > info.maxX || under.maxX < info.minX || under.minZ > info.maxZ || under.maxZ < info.minZ || [under.startCl, under.endCl].some((c) => c === info.startCl || c === info.endCl)) continue
    for (let i = 0; i + 1 < info.pts.length; i++) for (let j = 0; j + 1 < under.pts.length; j++) {
      const a = info.pts[i], b = info.pts[i + 1], p = under.pts[j], q = under.pts[j + 1], hit = segIntersectXZ(a.x, a.z, b.x, b.z, p.x, p.z, q.x, q.z)
      if (!hit) continue
      const d = info.dists[i] + (info.dists[i + 1] - info.dists[i]) * hit.t, y = Math.max(...[p, hit, q].map(({ x, z }) => ground(x, z)))
      if (Number.isFinite(y)) needs.push({ info, d, halfM: under.road.halfM, y: y + VIADUCT_CLEAR_M, far: reach([[info.startCl, d], [info.endCl, info.totalLen - d]]) })
    }
  }
  const held = [...new Set([...chain].flatMap((i) => [i.startCl, i.endCl]))].filter((c) => pinned[c]).map((c) => ({ y: nodeY[c], far: reach([[c, 0]]) }))
  const along = (far: Map<number, number>, info: SolvedRoad, d: number) => Math.min((far.get(info.startCl) ?? Infinity) + d, (far.get(info.endCl) ?? Infinity) + info.totalLen - d)
  return (info, dists, ys) => {
    if (!chain.has(info)) return
    // Joints side by side have one height before the clearance counts.
    const level = [info.startCl, info.endCl].map((c) => { const all = [c, ...beside.get(c) ?? []].filter((e) => [...at.get(e) ?? []].some((i) => chain.has(i)) && Number.isFinite(nodeY[e])), fixed = all.filter((e) => pinned[e]), list = fixed.length ? fixed : all; return list.reduce((s, e) => s + nodeY[e], 0) / list.length })
    dists.forEach((d, k) => { ys[k] = level[0] + ((level[1] - level[0]) * d) / Math.max(1e-4, info.totalLen) })
    dists.forEach((d, k) => {
      let y = ys[k]
      for (const n of needs) y = Math.max(y, n.y - VIADUCT_GRADE * Math.max(0, (n.info === info ? Math.min(Math.abs(d - n.d), along(n.far, info, d)) : along(n.far, info, d)) - n.halfM - 2))
      for (const p of held) y = Math.min(y, p.y + LANDING_GRADE * along(p.far, info, d))
      ys[k] = y
    })
  }
}

/** Place on a road by metres along it. */
function alongRoad({ road: { points }, dists }: SolvedRoad, d: number): [past: number, lat: number] {
  const i = Math.max(1, Math.min(points.length - 1, dists.findIndex((v) => v >= d))), t = (d - dists[i - 1]) / (dists[i] - dists[i - 1] || 1)
  return [points[i - 1][0] + (points[i][0] - points[i - 1][0]) * t, points[i - 1][1] + (points[i][1] - points[i - 1][1]) * t]
}

/** Height over the rail of a measured bridge at a place on it. */
function measuredAt({ points, overRailM }: NonNullable<TownRoad['measured']>, [past, lat]: readonly [number, number]): number {
  let run = 0, best = Infinity, at = 0
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy), t = Math.max(0, Math.min(1, ((past - a[0]) * dx + (lat - a[1]) * dy) / (len * len || 1))), d = Math.hypot(past - a[0] - dx * t, lat - a[1] - dy * t)
    if (d < best) { best = d; at = run + len * t }
    run += len
  }
  const u = (at / (run || 1)) * (overRailM.length - 1), i = Math.min(overRailM.length - 2, Math.floor(u))
  return overRailM[i] + (overRailM[i + 1] - overRailM[i]) * (u - i)
}

/**
 * Solves connected road bridge deck elevations (from OSM `bridge=yes` tags + carved crossing headroom)
 * and asymmetric split-carriageway width tapers for a tile and its 600 m boundary neighborhood.
 */
export function prepareRoadTileLayout(...args: Parameters<typeof prepareRoadTileLayoutSteps>): RoadTileLayout {
  return finishSteps(prepareRoadTileLayoutSteps(...args))
}

/** The same layout, a few streets at a time. */
export function* prepareRoadTileLayoutSteps(
  roads: readonly TownRoad[],
  world: (past: number, lateralM: number) => { x: number; z: number },
  ground: (x: number, z: number) => number,
  crossings?: readonly Crossing[],
  railY?: (past: number) => number,
  dryM = -Infinity,
  excludePier?: (x: number, z: number) => boolean,
  grade?: Pick<GradeLand, 'cover' | 'water' | 'seen' | 'portals'>,
  /** The middle of a crossing as it is drawn. */
  crossingRows?: (c: Crossing) => readonly ({ x: number; z: number; y: number } | null)[] | undefined,
  onTrack: (x: number, z: number) => boolean = () => false,
  crossingFaces?: (c: Crossing) => readonly RoadSurfaceTriangle[]
): Steps<RoadTileLayout> {
  const atPoint = new Map<string, { road: TownRoad; i: number }[]>(), jointYs = new Map<string, number | null>(), pointKey = (p: TownRoad['points'][number]) => `${p[0]},${p[1]}`
  for (const road of roads) road.points.forEach((p, i) => {
    const key = pointKey(p), list = atPoint.get(key)
    if (list) list.push({ road, i })
    else atPoint.set(key, [{ road, i }])
  })
  const isJoint = (p: TownRoad['points'][number]) => { const at = atPoint.get(pointKey(p)); return at !== undefined && (at.length > 1 || at[0].i === 0 || at[0].i === at[0].road.points.length - 1) }
  // A street from the railway underpass joins its own river bridge at grade.
  // A common endpoint on the graded bank needs no second deck above the street.
  const banks = crossings?.flatMap(c => c.kind === 'water' || c.kind === 'under' ? c.aprons ?? [] : []) ?? []
  const crossingSegs: (CrossingSeg & { cls: number })[] = []
  const overCrossingSegs: CrossingSeg[] = []
  const overBridgeSegs: (CrossingSeg & { cls: number })[] = [], overEnds: { x: number; z: number }[] = []
  const overSegs: CrossingSeg[] = []
  if (crossings && railY) {
    for (const c of crossings) {
      yield
      if (c.kind === 'over' && c.cls <= 5) overEnds.push(...[c.points[0], c.points[c.points.length - 1]].map((p) => world(p.past, p.lat)))
      for (let i = 1; i < c.points.length; i++) {
        const p0 = c.points[i - 1], p1 = c.points[i]
        const w0 = world(p0.past, p0.lat), w1 = world(p1.past, p1.lat)
        const seg: CrossingSeg & { cls: number } = {
          cls: c.cls, ax: w0.x, az: w0.z, bx: w1.x, bz: w1.z,
          yA: railY(p0.past) + p0.h, yB: railY(p1.past) + p1.h,
          halfM: c.halfM, water: c.kind === 'water'
        }
        if (c.kind === 'over') {
          if (c.cls <= 1) overCrossingSegs.push(seg)
          overSegs.push(seg)
          if (c.cls <= 5) overBridgeSegs.push(seg)
        } else {
          crossingSegs.push(seg)
        }
      }
    }
  }

  interface RoadInfo {
    road: TownRoad
    pts: { x: number; z: number }[]
    dists: number[]
    totalLen: number
    startDir: { dx: number; dz: number }
    endDir: { dx: number; dz: number }
    startCl: number
    endCl: number
    minX: number
    maxX: number
    minZ: number
    maxZ: number
  }
  const infos: RoadInfo[] = [], wallRoads: RoadInfo[] = []
  const cellM = 4
  const grid = new Map<string, number[]>()
  const clusters: { x: number; z: number; arms: { info: RoadInfo; atEnd: boolean }[] }[] = []

  const addToCluster = (p: { x: number; z: number }, info: RoadInfo, atEnd: boolean): number => {
    const gx = Math.floor(p.x / cellM), gz = Math.floor(p.z / cellM)
    let best = -1, bestD = JUNCTION_CLUSTER_M
    for (let ox = -1; ox <= 1; ox++) {
      for (let oz = -1; oz <= 1; oz++) {
        const list = grid.get(`${gx + ox},${gz + oz}`)
        if (!list) continue
        for (const ci of list) {
          const cl = clusters[ci]
          const d = Math.hypot(cl.x - p.x, cl.z - p.z)
          if (d < bestD) { bestD = d; best = ci }
        }
      }
    }
    if (best >= 0) {
      const cl = clusters[best]
      const n = cl.arms.length
      cl.x = (cl.x * n + p.x) / (n + 1)
      cl.z = (cl.z * n + p.z) / (n + 1)
      cl.arms.push({ info, atEnd })
      return best
    }
    const ci = clusters.length
    clusters.push({ x: p.x, z: p.z, arms: [{ info, atEnd }] })
    const k = `${gx},${gz}`
    const list = grid.get(k)
    if (list) list.push(ci)
    else grid.set(k, [ci])
    return ci
  }

  let hasExplicitBridge = false
  for (const [n, road] of roads.entries()) {
    if (n % ROADS_PER_STEP === 0) yield
    if (road.points.length < 2) continue
    if (road.cls <= 9 && road.bridge) hasExplicitBridge = true
    const pts = road.points.map(([past, side]) => world(past, side))
    const dists = [0]
    let minX = pts[0].x, maxX = pts[0].x, minZ = pts[0].z, maxZ = pts[0].z
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i], q = pts[i - 1]
      dists.push(dists[i - 1] + Math.hypot(p.x - q.x, p.z - q.z))
      if (p.x < minX) minX = p.x
      if (p.x > maxX) maxX = p.x
      if (p.z < minZ) minZ = p.z
      if (p.z > maxZ) maxZ = p.z
    }
    const totalLen = dists[dists.length - 1]
    if (totalLen < 0.25) continue
    const s0 = sampleAlongPolyline(pts, 0)
    const rev = [...pts].reverse()
    const s1 = sampleAlongPolyline(rev, 0)
    const info: RoadInfo = {
      road, pts, dists, totalLen,
      startDir: { dx: s0.dx, dz: s0.dz },
      endDir: { dx: s1.dx, dz: s1.dz },
      startCl: -1, endCl: -1,
      minX, maxX, minZ, maxZ
    }
    // Unpainted tracks need a notch in a retaining wall too, but must not
    // influence carriageway widths, deck promotion or highway clustering.
    wallRoads.push(info)
    if (road.cls > 9) continue
    info.startCl = addToCluster(pts[0], info, false)
    info.endCl = addToCluster(pts[pts.length - 1], info, true)
    infos.push(info)
  }

  // Promote non-bridge highways/ramps that dip below `dryM` (shoreline water encroachment) into waterfront causeway decks.
  const waterBridgeRoads = new Set<TownRoad>()
  if (Number.isFinite(dryM) && dryM > -1e5) {
    for (const info of infos) {
      if (info.road.bridge) continue
      if (info.road.cls > 1 && !(info.road.cls === 5 && info.road.oneway)) continue
      const nCheck = Math.max(2, Math.ceil(info.totalLen / 16))
      let hasWet = false
      for (let k = 0; k <= nCheck; k++) {
        if (k % ROWS_PER_STEP === 0) yield
        const sp = sampleAlongPolyline(info.pts, (info.totalLen * k) / nCheck)
        const gy = ground(sp.x, sp.z)
        if (Number.isFinite(gy) && gy < dryM + 0.15) { hasWet = true; break }
      }
      if (hasWet) {
        waterBridgeRoads.add(info.road)
        hasExplicitBridge = true
      }
    }
  }

  // 1. Solve connected bridge elevation graph for explicit OSM bridge=yes roads & waterfront highway causeways.
  const bridges = new Map<TownRoad, RoadBridgeProfile>()
  const isBridgeRoad = (r: TownRoad) => Boolean(r.bridge || r.fill || waterBridgeRoads.has(r))
  if (hasExplicitBridge) {
    const isBridgeCl = new Uint8Array(clusters.length)
    const pinned = new Uint8Array(clusters.length)
    const overConn = new Uint8Array(clusters.length)
    const openWaterEnd = new Uint8Array(clusters.length)
    const nodeY = new Float64Array(clusters.length).fill(NaN)
    const adj: { other: number; len: number }[][] = Array.from({ length: clusters.length }, () => [])

    for (const info of infos) {
      if (!isBridgeRoad(info.road)) continue
      isBridgeCl[info.startCl] = 1
      isBridgeCl[info.endCl] = 1
      if (info.startCl !== info.endCl) {
        adj[info.startCl].push({ other: info.endCl, len: info.totalLen })
        adj[info.endCl].push({ other: info.startCl, len: info.totalLen })
      }
    }

    const matchOverCrossingY = (x: number, z: number, minCls: number, realY: number): number | null => {
      if (overBridgeSegs.length === 0 || minCls > 5) return null
      let bestD = DECK_JOIN_M, bestY: number | null = null
      for (const cs of overBridgeSegs) {
        if (!compatibleRoadClass(cs.cls, minCls)) continue
        const dx = cs.bx - cs.ax, dz = cs.bz - cs.az, len2 = dx * dx + dz * dz
        const t = len2 > 1e-6 ? Math.max(0, Math.min(1, ((x - cs.ax) * dx + (z - cs.az) * dz) / len2)) : 0
        const d = Math.hypot(x - (cs.ax + dx * t), z - (cs.az + dz * t))
        const y = cs.yA + (cs.yB - cs.yA) * t
        // Of two decks one over the other, a measured street joins the one at its own height.
        if (d < bestD && !(Math.abs(y - realY) > OTHER_DECK_M)) {
          bestD = d
          bestY = y
        }
      }
      return bestY
    }

    const clusterGround = new Float64Array(clusters.length).fill(NaN)
    /** Height of the measured decks that end at a junction, NaN without one. */
    const measuredY = (ci: number): number => {
      const ys = railY ? clusters[ci].arms.flatMap(({ info: { road }, atEnd }) => { const p = road.points[atEnd ? road.points.length - 1 : 0]; return road.measured ? [railY(p[0]) + measuredAt(road.measured, p)] : [] }) : []
      return ys.reduce((a, b) => a + b, 0) / ys.length
    }
    for (let ci = 0; ci < clusters.length; ci++) {
      if (!isBridgeCl[ci]) continue
      yield
      const cl = clusters[ci]
      const bridgeArms = cl.arms.filter((a) => isBridgeRoad(a.info.road)).length
      const hasLandArm = cl.arms.some((a) => !isBridgeRoad(a.info.road))
      const minBridgeCls = cl.arms.reduce((m, a) => (isBridgeRoad(a.info.road) ? Math.min(m, a.info.road.cls) : m), 9)
      const g = ground(cl.x, cl.z)
      const isDry = Number.isFinite(g) && g > -1e5 && g >= dryM + 0.15
      if (isDry) clusterGround[ci] = g
      // A street that comes from the land and passes under the middle of a deck does not join it.
      const joins = !hasLandArm || cl.arms.some((a) => a.info.road.bridge && a.info.road.cls === 5 && a.info.road.oneway) || overEnds.some((e) => Math.hypot(e.x - cl.x, e.z - cl.z) < DECK_JOIN_M)
      const overY = joins ? matchOverCrossingY(cl.x, cl.z, minBridgeCls, measuredY(ci)) : null
      if (overY !== null && (!isDry || overY > g + 0.6)) {
        pinned[ci] = 1
        overConn[ci] = 1
        nodeY[ci] = overY
      } else if ((hasLandArm || bridgeArms <= 1) && isDry) {
        pinned[ci] = 1
        // Match the flattened side-slope surface height of any landing non-bridge highway arm so bridge abutments
        // never drop vertically below an embankment highway (e.g. Bear Mountain Bridge east approach on Anthony's Nose).
        let pinY = g
        for (const arm of cl.arms) {
          const r = arm.info.road
          if (isBridgeRoad(r) || (r.cls > 1 && !(r.cls === 5 && r.oneway))) continue
          const dir = arm.atEnd ? arm.info.endDir : arm.info.startDir
          const lx = dir.dz, lz = -dir.dx
          const gL = ground(cl.x + lx * r.halfM, cl.z + lz * r.halfM)
          const gR = ground(cl.x - lx * r.halfM, cl.z - lz * r.halfM)
          const highG = Math.max(gL, gR), lowG = Math.min(gL, gR)
          if (Number.isFinite(gL) && Number.isFinite(gR) && highG - lowG > 1.0 && lowG < g - 0.6) {
            const topG = Math.min(Math.max(highG, g), g + 1.8)
            const maxCross = Math.max(0.18, Math.min(0.45, r.halfM * 0.05))
            pinY = Math.max(pinY, topG - maxCross * 0.5)
          }
        }
        nodeY[ci] = pinY
      } else if (!hasLandArm && !isDry) {
        // Open bridge end over water (e.g. I-84, I-287, GWB, Bear Mtn) or wet waterfront causeway joint:
        // never pin to riverbed below dryM; let harmonic relaxation carry the elevated deck height smoothly across.
        if (bridgeArms <= 1) openWaterEnd[ci] = 1
      } else if (isDry) {
        nodeY[ci] = g
      }
    }

    // A measured deck keeps its height where it joins other decks, and comes down to the land of the game at its ends.
    if (railY) for (let ci = 0; ci < clusters.length; ci++) {
      if (!isBridgeCl[ci] || overConn[ci]) continue
      const y = measuredY(ci), arms = clusters[ci].arms
      if (!Number.isFinite(y)) continue
      const lands = arms.some(a => !isBridgeRoad(a.info.road)) && Number.isFinite(clusterGround[ci])
      if (lands && (arms.filter(a => isBridgeRoad(a.info.road)).length < 2 || y - clusterGround[ci] < ON_LAND_M)) continue
      nodeY[ci] = y
      pinned[ci] = 1
    }

    const viaduct = railY ? viaductOver(infos, { pinned, overConn, nodeY }, railY, ground) : undefined

    // Harmonic (inverse-length-weighted) relaxation over interior & open-water bridge junctions.
    for (let iter = 0; iter < 32; iter++) {
      for (let ci = 0; ci < clusters.length; ci++) {
        if (!isBridgeCl[ci] || pinned[ci]) continue
        let num = 0, den = 0
        for (const e of adj[ci]) {
          const oy = nodeY[e.other]
          if (!Number.isFinite(oy)) continue
          const w = 1 / Math.max(1, e.len)
          num += oy * w
          den += w
        }
        if (den > 0) {
          let y = num / den
          // Never let a dry interior bridge junction sink underground below natural cliff/bank crests.
          const cg = clusterGround[ci]
          if (Number.isFinite(cg) && y < cg) y = cg
          nodeY[ci] = y
        }
      }
    }

    // Build per-road bridge profiles with dense crest sampling, crossing headroom & smooth vertical-curve guards.
    for (const info of infos) {
      if (!isBridgeRoad(info.road)) continue
      yield
      const y0 = nodeY[info.startCl], y1 = nodeY[info.endCl]
      if (!Number.isFinite(y0) || !Number.isFinite(y1)) continue
      const { totalLen } = info
      // Subdivide long straight bridge spans to <= 10 m so intermediate terrain crests never poke through deck asphalt.
      const pts: { x: number; z: number }[] = [info.pts[0]]
      const dists: number[] = [0]
      for (let i = 1; i < info.pts.length; i++) {
        const a = info.pts[i - 1], b = info.pts[i], seg = info.dists[i] - info.dists[i - 1]
        const n = Math.max(1, Math.ceil(seg / 10))
        for (let k = 1; k <= n; k++) {
          const t = k / n
          pts.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t })
          dists.push(info.dists[i - 1] + seg * t)
        }
      }
      const ys: number[] = dists.map((d) => y0 + (y1 - y0) * (d / Math.max(1e-4, totalLen)))

      // Check headroom over any crossed underpass/water Crossing along this bridge.
      let maxBoost = 0, boostCenter = totalLen * 0.5
      if (crossingSegs.length > 0) {
        for (let i = 0; i + 1 < pts.length; i++) {
          const a = pts[i], b = pts[i + 1]
          const segMinX = Math.min(a.x, b.x) - 2, segMaxX = Math.max(a.x, b.x) + 2
          const segMinZ = Math.min(a.z, b.z) - 2, segMaxZ = Math.max(a.z, b.z) + 2
          for (const cs of crossingSegs) {
            if (Math.max(cs.ax, cs.bx) < segMinX || Math.min(cs.ax, cs.bx) > segMaxX || Math.max(cs.az, cs.bz) < segMinZ || Math.min(cs.az, cs.bz) > segMaxZ) continue
            const hit = segIntersectXZ(a.x, a.z, b.x, b.z, cs.ax, cs.az, cs.bx, cs.bz)
            if (!hit) continue
            const dHit = dists[i] + (dists[i + 1] - dists[i]) * hit.t
            if (!cs.water && cs.cls === info.road.cls && banks.length) {
              const end = dHit < totalLen / 2 ? 0 : info.road.points.length - 1
              const [past, lat] = info.road.points[end]
              if (Math.min(dHit, totalLen - dHit) < 6 && banks.some(a => Math.hypot(a.past - past, a.lat - lat) <= a.radius)) continue
            }
            const underY = cs.yA + (cs.yB - cs.yA) * hit.u
            const deckHere = y0 + (y1 - y0) * (dHit / Math.max(1e-4, totalLen))
            const req = underY + (cs.water ? WATER_BRIDGE_CLEAR_M : ROAD_BRIDGE_CLEAR_M)
            if (req - deckHere > maxBoost) {
              maxBoost = req - deckHere
              boostCenter = dHit
            }
          }
        }
      }
      if (maxBoost > 0.05 && !grade && !info.road.measured) {
        applyGradeLimitedBridgeBoost(dists, ys, boostCenter, maxBoost)
      }
      const { measured } = info.road
      if (measured && railY) {
        const real = dists.map((d) => { const p = alongRoad(info, d); return railY(p[0]) + measuredAt(measured, p) }), off = [y0 - real[0], y1 - real[real.length - 1]]
        const ease = (o: number, d: number) => Math.sign(o) * Math.max(0, Math.abs(o) - LANDING_GRADE * d)
        real.forEach((y, k) => { const u = dists[k] / Math.max(1e-4, totalLen); ys[k] = y + ease(off[0], dists[k]) * (1 - u) + ease(off[1], totalLen - dists[k]) * u })
      } else viaduct?.(info, dists, ys)
      // Never dip below natural interior centerline terrain crests on any bridge span.
      // (Avoid lifting the whole span to an uphill cliff shoulder, which tents hillside ramps into sharp inverted-V peaks.)
      for (let k = 1; k + 1 < ys.length; k++) {
        if (k % ROWS_PER_STEP === 0) yield
        const g = ground(pts[k].x, pts[k].z)
        if (Number.isFinite(g) && g > ys[k]) ys[k] = g
      }
      // Smooth longitudinal vertical grade on interior points.
      for (let pass = 0; pass < 3; pass++) {
        for (let k = 1; k + 1 < ys.length; k++) {
          const dPrev = dists[k] - dists[k - 1], dNext = dists[k + 1] - dists[k]
          const interp = (ys[k - 1] * dNext + ys[k + 1] * dPrev) / Math.max(1e-4, dPrev + dNext)
          if (interp > ys[k]) ys[k] = interp
        }
      }

      const startBridgeConn = clusters[info.startCl].arms.some((a) => a.info !== info && isBridgeRoad(a.info.road)) || overConn[info.startCl] === 1 || openWaterEnd[info.startCl] === 1
      const endBridgeConn = clusters[info.endCl].arms.some((a) => a.info !== info && isBridgeRoad(a.info.road)) || overConn[info.endCl] === 1 || openWaterEnd[info.endCl] === 1
      bridges.set(info.road, { dists, ys, pts, totalLen, startBridgeConn, endBridgeConn, ...(info.road.fill ? { fillM: FILL_M } : {}) })
    }
  } else if (crossingSegs.length > 0) {
    // Fallback for un-rebaked lines without OSM bit-7 bridge tags: span motorways/ramps cleanly over deep carved crossing trenches.
    for (const info of infos) {
      if (info.road.cls > 1 && !(info.road.cls === 5 && info.road.oneway)) continue
      const { pts, dists, totalLen } = info
      if (totalLen < 24) continue
      yield
      const spans: { d0: number; d1: number; y0: number; y1: number }[] = []
      for (let i = 0; i + 1 < pts.length; i++) {
        const a = pts[i], b = pts[i + 1]
        for (const cs of crossingSegs) {
          const hit = segIntersectXZ(a.x, a.z, b.x, b.z, cs.ax, cs.az, cs.bx, cs.bz)
          if (!hit) continue
          const dHit = dists[i] + (dists[i + 1] - dists[i]) * hit.t
          const gCross = ground(hit.x, hit.z)
          const d0 = Math.max(0, dHit - 42), d1 = Math.min(totalLen, dHit + 42)
          const p0 = sampleAlongPolyline(pts, d0), p1 = sampleAlongPolyline(pts, d1)
          const y0 = ground(p0.x, p0.z), y1 = ground(p1.x, p1.z)
          if (Number.isFinite(gCross) && Number.isFinite(y0) && Number.isFinite(y1) && Math.min(y0, y1) - gCross >= 2.5) {
            spans.push({ d0, d1, y0, y1 })
          }
        }
      }
      if (spans.length === 0) continue
      // Sample finely along polyline so bridge spans stay crisp.
      const sDists: number[] = [], sPts: { x: number; z: number }[] = [], sYs: (number | null)[] = []
      const n = Math.max(2, Math.ceil(totalLen / 6))
      for (let k = 0; k <= n; k++) {
        const d = (totalLen * k) / n
        const sp = sampleAlongPolyline(pts, d)
        let dy: number | null = null
        for (const s of spans) {
          if (d >= s.d0 && d <= s.d1) {
            const t = (d - s.d0) / Math.max(1e-4, s.d1 - s.d0)
            const y = s.y0 + (s.y1 - s.y0) * t
            dy = dy === null ? y : Math.max(dy, y)
          }
        }
        sDists.push(d)
        sPts.push({ x: sp.x, z: sp.z })
        sYs.push(dy)
      }
      bridges.set(info.road, { dists: sDists, ys: sYs, pts: sPts, totalLen, startBridgeConn: false, endBridgeConn: false })
    }
  }

  if (grade) {
    const ends = (crossings ?? []).filter((c) => c.kind !== 'water').flatMap((c) => [c.points[0], c.points[c.points.length - 1]].map((p) => world(p.past, p.lat)))
    yield* gradeHighways(infos, clusters.length, { ground, dryM, ends, unders: crossingSegs.filter((c) => !c.water), ...grade }, bridges)
  }

  // An extract can clip both levels at the same point over water. They
  // share a frame there, not a road junction. Carry each bearing height
  // out from the crossing instead of merging the levels at the clip.
  const stacked = crossings?.filter(c => c.upperDeckRiseM) ?? []
  for (const c of stacked) {
    if (!c.upperDeckRiseM || !railY) continue
    for (const end of [c.points[0], c.points[c.points.length - 1]]) {
      const lowerY = railY(end.past) + end.h
      const continuation = (y: number) => {
        for (const [road, profile] of bridges) {
          if (!road.bridge || road.cls !== c.cls) continue
          for (const i of [0, road.points.length - 1]) {
            const [past, side] = road.points[i]
            if (Math.hypot(past - end.past, side - end.lat) > 7) continue
            const start = i === 0, h = profile.ys[start ? 0 : profile.ys.length - 1]
            const far = profile.pts[start ? profile.pts.length - 1 : 0]
            if (h !== null && Math.abs(h - y) < 0.5 && ground(far.x, far.z) < dryM) return { profile, h, far, start }
          }
        }
      }
      const lower = continuation(lowerY), upper = continuation(lowerY + c.upperDeckRiseM)
      if (!lower || !upper || Math.hypot(lower.far.x - upper.far.x, lower.far.z - upper.far.z) > 3) continue
      // Opposing carriageways rest on the same transverse frame.
      const bearings = stacked.flatMap(o => [o.points[0], o.points[o.points.length - 1]])
        .filter(p => Math.hypot(p.past - end.past, p.lat - end.lat) < 2 * DECK_JOIN_M)
      const commonY = bearings.reduce((sum, p) => sum + railY(p.past) + p.h, 0) / bearings.length
      for (const { profile, start, h } of [lower, upper]) {
        profile.ys = profile.dists.map(d => h + (commonY - lower.h) * Math.min(1, (start ? d : profile.totalLen - d) / 12))
      }
      lower.profile.upperRiseM = upper.h - lower.h
      upper.profile.onLowerFrame = true
    }
  }

  // 2. Asymmetric median preservation (one-way) & collinear width-step tapers (all cls <= 1 motorways/trunks).
  const widths = new Map<TownRoad, RoadWidthProfile>()
  const highways = infos.filter((inf) => inf.road.cls <= 1 || (inf.road.continuousGrade && inf.road.cls <= 8))
  const onewayHighways = highways.filter((inf) => inf.road.cls <= 1 && inf.road.oneway)
  for (const info of highways) {
    const half = info.road.halfM
    let leftMid = half, rightMid = half
    if (info.road.oneway && half > 6.0) {
      const midSample = sampleAlongPolyline(info.pts, info.totalLen * 0.5)
      const lx = midSample.dz, lz = -midSample.dx
      for (const other of onewayHighways) {
        if (other === info) continue
        const reach = half + other.road.halfM + 2.5
        if (midSample.x < other.minX - reach || midSample.x > other.maxX + reach || midSample.z < other.minZ - reach || midSample.z > other.maxZ + reach) continue
        const dot = midSample.dx * other.startDir.dx + midSample.dz * other.startDir.dz
        if (dot > -0.65) continue // Must be opposing carriageway.
        const cp = closestPointOnPolyline(other.pts, other.dists, midSample.x, midSample.z)
        if (cp.dist >= half + other.road.halfM + MEDIAN_CLEAR_M) continue
        const avail = Math.max(4.5, Math.min(half, cp.dist - other.road.halfM - MEDIAN_CLEAR_M))
        const sideSign = (cp.qx - midSample.x) * lx + (cp.qz - midSample.z) * lz
        if (sideSign > 0) leftMid = Math.min(leftMid, avail)
        else rightMid = Math.min(rightMid, avail)
      }
    }

    let leftStart = leftMid, rightStart = rightMid, taperStartM = 0
    let leftEnd = leftMid, rightEnd = rightMid, taperEndM = 0

    const matchEnd = (clIdx: number, outDir: { dx: number; dz: number }): number | null => {
      let narrow: number | null = null
      for (const arm of clusters[clIdx].arms) {
        if (arm.info === info || arm.info.road.cls !== info.road.cls) continue
        const aDir = arm.atEnd ? arm.info.endDir : arm.info.startDir
        if (outDir.dx * aDir.dx + outDir.dz * aDir.dz > -0.85) continue
        if (arm.info.road.halfM < Math.max(leftMid, rightMid) - 0.4) {
          narrow = narrow === null ? arm.info.road.halfM : Math.min(narrow, arm.info.road.halfM)
        }
      }
      return narrow
    }

    const nStart = matchEnd(info.startCl, info.startDir)
    if (nStart !== null) {
      leftStart = Math.min(leftMid, nStart)
      rightStart = Math.min(rightMid, nStart)
      taperStartM = Math.min(WIDTH_TAPER_MAX_M, info.totalLen * 0.6)
    }
    const nEnd = matchEnd(info.endCl, info.endDir)
    if (nEnd !== null) {
      leftEnd = Math.min(leftMid, nEnd)
      rightEnd = Math.min(rightMid, nEnd)
      taperEndM = Math.min(WIDTH_TAPER_MAX_M, info.totalLen * 0.6)
    }

    if (leftMid !== half || rightMid !== half || taperStartM > 0 || taperEndM > 0) {
      widths.set(info.road, {
        leftStart, leftMid, leftEnd,
        rightStart, rightMid, rightEnd,
        taperStartM, taperEndM,
        markHalfM: Math.min(leftMid, rightMid)
      })
    }
  }

  const bridgeList: { info: RoadInfo; profile: RoadBridgeProfile }[] = []
  const deadEndServices = new Set<TownRoad>()
  const nearRoadCrossing = (p: { x: number; z: number }): boolean => {
    for (const cs of crossingSegs) {
      if (cs.water) continue
      const dx = cs.bx - cs.ax, dz = cs.bz - cs.az, len2 = dx * dx + dz * dz
      const t = len2 > 1e-6 ? Math.max(0, Math.min(1, ((p.x - cs.ax) * dx + (p.z - cs.az) * dz) / len2)) : 0
      if (Math.hypot(p.x - (cs.ax + dx * t), p.z - (cs.az + dz * t)) <= cs.halfM + 6.0) return true
    }
    return false
  }
  for (const info of infos) {
    const profile = bridges.get(info.road)
    if (profile) bridgeList.push({ info, profile })
    if (info.road.cls === 9 && !info.road.bridge) {
      const startOpen = clusters[info.startCl].arms.length <= 1 && !nearRoadCrossing(info.pts[0])
      const endOpen = clusters[info.endCl].arms.length <= 1 && !nearRoadCrossing(info.pts[info.pts.length - 1])
      if (startOpen || endOpen) deadEndServices.add(info.road)
    }
  }

  const keepsLand = (x: number, z: number) => onTrack(x, z) || overSegs.some((s) => {
    const dx = s.bx - s.ax, dz = s.bz - s.az, t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / (dx * dx + dz * dz || 1)))
    return Math.hypot(x - s.ax - dx * t, z - s.az - dz * t) < s.halfM + UNDER_DECK_M && s.yA + (s.yB - s.yA) * t - ground(x, z) > UNDER_DECK_M
  })
  /** The points of a street that lie so near to this one that they are the same place. */
  const cells = new Map<string, string[]>(), cellOf = (key: string) => key.split(',').map((v) => Math.floor(Number(v) / JUNCTION_CLUSTER_M))
  for (const [key, [{ road, i }]] of atPoint) if (isJoint(road.points[i])) { const cell = cellOf(key).join(), list = cells.get(cell); if (list) list.push(key); else cells.set(cell, [key]) }
  const samePlace = (start: string): string[] => {
    const out = [start]
    for (const key of out) {
      const [a, b] = cellOf(key), [x, y] = key.split(',').map(Number)
      for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) for (const o of cells.get(`${a + i},${b + j}`) ?? []) {
        const [u, v] = o.split(',').map(Number)
        if (!out.includes(o) && Math.hypot(u - x, v - y) < JUNCTION_CLUSTER_M) out.push(o)
      }
    }
    return out
  }
  type Arm = { line: { x: number; z: number }[]; halfM: number }
  const armsAt = (list: readonly { road: TownRoad; i: number }[]) => list.flatMap(({ road, i }) => [-1, 1].flatMap((step): Arm[] => {
    const line: Arm['line'] = []
    for (let k = i, reach = 0; road.points[k] && reach < NOTCH_REACH_M; k += step) {
      const q = world(...road.points[k]), last = line[line.length - 1]
      if (last) reach += Math.hypot(q.x - last.x, q.z - last.z)
      line.push(q)
    }
    return line.length < 2 ? [] : [{ line, halfM: road.halfM }]
  }))
  const levelJoint = (p: { x: number; z: number }, arms: readonly Arm[]): number | null => {
    const land = ground(p.x, p.z)
    if (!Number.isFinite(land)) return null
    let y = land
    for (const { line, halfM } of arms) {
      const { dx, dz } = sampleAlongPolyline(line, 0), long = line.reduce((sum, q, k) => sum + (k ? Math.hypot(q.x - line[k - 1].x, q.z - line[k - 1].z) : 0), 0)
      for (const side of [-1, 1]) y = Math.max(y, ground(p.x + dz * side * halfM, p.z - dx * side * halfM) - halfM * STREET_FALL)
      for (let d = STEP_M / 2; d <= Math.min(long, NOTCH_REACH_M); d += STEP_M / 2) {
        const q = sampleAlongPolyline(line, d)
        y = Math.max(y, ground(q.x, q.z) - d * STREET_GRADE)
      }
    }
    return Math.min(y, land + STREET_RAISE_M)
  }
  // A crossing and the streets that end on it meet at one height.
  const laidByCrossing = (crossings ?? []).filter((c) => c.kind !== 'water').map((c) => {
    const line = c.points.map((q) => world(q.past, q.lat)), dists = [0]
    for (let i = 1; i < line.length; i++) dists.push(dists[i - 1] + Math.hypot(line[i].x - line[i - 1].x, line[i].z - line[i - 1].z))
    return { c, line, dists, reachM: Math.max(c.halfM, JUNCTION_CLUSTER_M) }
  })
  const crossingUnder = (p: { x: number; z: number }) => laidByCrossing.find(({ line, dists, reachM }) => closestPointOnPolyline(line, dists, p.x, p.z).dist < reachM)
  const crossingJoints = new Map<Crossing, { run: number; y: number }[]>()
  const jointsOn = (c: Crossing) => {
    if (c.kind === 'over') return c.points.flatMap((p, i) => {
      if (i !== 0 && i !== c.points.length - 1) return []
      const w = world(p.past, p.lat)
      for (const road of roads) {
        if (!road.continuousGrade || road.cls !== c.cls) continue
        const known = layout.laid.get(road)
        for (const end of [0, 1]) {
          const r = end ? known?.samples.at(-1) : known?.samples[0]
          if (!r || Math.hypot(r.x - w.x, r.z - w.z) > 0.02) continue
          const q = world(c.points[i ? i - 1 : 1].past, c.points[i ? i - 1 : 1].lat)
          const len = Math.hypot(q.x - w.x, q.z - w.z), sign = end ? -1 : 1
          if (len < 0.01 || (r.ux * (q.x - w.x) + r.uz * (q.z - w.z)) * sign / len > -0.9) continue
          const flip = (i === 0) !== (end === 0) ? 1 : -1
          return [{ run: p.run, y: (r.left + r.right) / 2 + r.crown, lx: r.lx * flip, lz: r.lz * flip }]
        }
      }
      return []
    })
    const known = crossingJoints.get(c), way = laidByCrossing.find((l) => l.c === c)
    if (known || !way) return known ?? []
    const out: { run: number; y: number }[] = [], { line, dists, reachM } = way
    crossingJoints.set(c, out)
    const seen = new Set<string>(), ends = [0, line.length - 1].map((i) => {
      const p = line[i]
      const list: { road: TownRoad; i: number }[] = []
      const [pastEnd, latEnd] = [c.points[i].past, c.points[i].lat]
      for (const [key, entries] of atPoint) {
        const [past, lat] = entries[0].road.points[entries[0].i]
        if (Math.abs(past - pastEnd) > reachM || Math.abs(lat - latEnd) > reachM) continue
        const q = world(past, lat)
        if (Math.hypot(q.x - p.x, q.z - p.z) < reachM) {
          for (const e of entries) list.push(e)
          seen.add(key)
        }
      }
      return { p, list }
    })
    const places = [...atPoint].flatMap(([key, [{ road, i }]]) => {
      const [past, lat] = road.points[i]
      if (seen.has(key) || past < c.from - reachM || past > c.to + reachM || !isJoint([past, lat])) return []
      const p = world(past, lat)
      if (closestPointOnPolyline(line, dists, p.x, p.z).dist >= reachM) return []
      const same = samePlace(key)
      for (const k of same) seen.add(k)
      return [{ p, list: same.flatMap((k) => atPoint.get(k)!) }]
    })
    for (const { p, list } of [...ends.filter((e) => !places.some((q) => Math.hypot(q.p.x - e.p.x, q.p.z - e.p.z) < JUNCTION_CLUSTER_M)), ...places]) {
      if (keepsLand(p.x, p.z) || list.some(({ road }) => bridges.has(road))) continue
      const { along } = closestPointOnPolyline(line, dists, p.x, p.z), k = Math.max(1, dists.findIndex((d) => d >= along)), at = sampleAlongPolyline(line, along)
      const y = levelJoint(at, [...armsAt(list), { line: [at, ...line.slice(k)], halfM: c.halfM }, { line: [at, ...line.slice(0, k).reverse()], halfM: c.halfM }].filter((arm) => arm.line.length > 1))
      if (y !== null) out.push({ run: c.points[k - 1].run + ((c.points[k].run - c.points[k - 1].run) * (along - dists[k - 1])) / (dists[k] - dists[k - 1] || 1), y })
    }
    return out
  }
  /** Height of the street of a crossing where another one ends on it. */
  const crossingY = (p: { x: number; z: number }): number | null => {
    const at = crossingUnder(p), rows = at && crossingRows?.(at.c), land = ground(p.x, p.z)
    let best = Infinity, y: number | null = null
    for (let i = 1; rows && i < rows.length; i++) {
      const [a, b] = [rows[i - 1], rows[i]]
      if (!a || !b) continue
      const dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t)
      if (d < best) { best = d; y = a.y + (b.y - a.y) * t }
    }
    return y !== null && y - land < NOTCH_RAISE_M ? y : null
  }

  // Lazily built world-space carriageway segments for level/under crossings (used to suppress blocking retaining walls).
  type WallBlockSeg = { ax: number; az: number; bx: number; bz: number; yA: number; yB: number; halfM: number }
  type WallBlockCrossing = { minX: number; maxX: number; minZ: number; maxZ: number; segs: WallBlockSeg[] }
  let wallBlockCrossings: WallBlockCrossing[] | null = null
  const getWallBlockCrossings = (): WallBlockCrossing[] => wallBlockCrossings ?? finishSteps(wallBlockCrossingSteps())
  const wallBlockCrossingSteps = function* (): Steps<WallBlockCrossing[]> {
    const found: WallBlockCrossing[] = []
    for (const { c, line } of laidByCrossing) {
      yield
      if ((c.kind !== 'level' && c.kind !== 'under') || line.length < 2) continue
      const rows = crossingRows?.(c)
      const pts: { x: number; z: number; y: number }[] = []
      if (rows) {
        for (const r of rows) if (r && Number.isFinite(r.y)) pts.push(r)
      } else if (railY) {
        for (let i = 0; i < c.points.length; i++) {
          const p = c.points[i], w = line[i]
          pts.push({ x: w.x, z: w.z, y: railY(p.past) + p.h })
        }
      }
      if (pts.length < 2) continue
      const pad = c.halfM + 1.0
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity
      const segs: WallBlockSeg[] = []
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i]
        minX = Math.min(minX, a.x, b.x)
        maxX = Math.max(maxX, a.x, b.x)
        minZ = Math.min(minZ, a.z, b.z)
        maxZ = Math.max(maxZ, a.z, b.z)
        segs.push({ ax: a.x, az: a.z, bx: b.x, bz: b.z, yA: a.y, yB: b.y, halfM: c.halfM })
      }
      found.push({ minX: minX - pad, maxX: maxX + pad, minZ: minZ - pad, maxZ: maxZ + pad, segs })
    }
    return (wallBlockCrossings ??= found)
  }

  /** True when the box of a street touches the wall from (x0, z0) to (x1, z1). */
  const besideWall = (inf: RoadInfo, x0: number, z0: number, x1: number, z1: number): boolean => {
    const wp = widths.get(inf.road), pad = (wp ? Math.max(wp.leftMid, wp.rightMid, inf.road.halfM) : inf.road.halfM) + 0.5
    return Math.max(x0, x1) >= inf.minX - pad && Math.min(x0, x1) <= inf.maxX + pad && Math.max(z0, z1) >= inf.minZ - pad && Math.min(z0, z1) <= inf.maxZ + pad
  }

  const solvedJoints = new Map<string, number>()
  const layout: RoadTileLayout = {
    bridges,
    widths,
    laid: new Map(),
    keepsLand,
    jointY(point) {
      const solved = solvedJoints.get(pointKey(point))
      if (solved !== undefined) return solved
      const key = pointKey(point), known = jointYs.get(key)
      if (known !== undefined) return known
      const same = samePlace(key), list = same.flatMap((k) => atPoint.get(k) ?? []), p = world(...point)
      const free = isJoint(point) && !list.some(({ road }) => bridges.has(road)) && !keepsLand(p.x, p.z), y = !free ? null : crossingUnder(p) ? crossingY(p) : levelJoint(p, armsAt(list))
      for (const k of same) jointYs.set(k, y)
      return y
    },
    crossingJoints: jointsOn,
    isCrossingMouth(x, z, ox, oz) {
      for (const { c, line } of laidByCrossing) {
        if ((c.kind !== 'level' && c.kind !== 'under') || line.length < 2) continue
        for (const [ei, ai] of [[0, 1], [line.length - 1, line.length - 2]] as const) {
          const e = line[ei], a = line[ai]
          const len = Math.hypot(a.x - e.x, a.z - e.z)
          if (len < 0.1) continue
          const dx = (a.x - e.x) / len, dz = (a.z - e.z) / len
          if (ox * dx + oz * dz <= 0.35) continue
          const rx = x - e.x, rz = z - e.z
          const along = rx * dx + rz * dz
          const across = Math.abs(-rx * dz + rz * dx)
          if (along >= -0.5 && along <= 6.0 && across <= c.halfM + 1.1) return true
        }
      }
      return false
    },
    *prepareWall(road, x0, z0, x1, z1, lay) {
      if (!wallBlockCrossings) yield* wallBlockCrossingSteps()
      for (const inf of wallRoads) if (inf.road !== road && !layout.laid.has(inf.road) && besideWall(inf, x0, z0, x1, z1)) yield* lay(inf.road)
    },
    crossingFloor(x0, z0, x1, z1, footY, topY) {
      let floor = -Infinity
      const wMinX = Math.min(x0, x1), wMaxX = Math.max(x0, x1)
      const wMinZ = Math.min(z0, z1), wMaxZ = Math.max(z0, z1)
      const mx = (x0 + x1) * 0.5, mz = (z0 + z1) * 0.5
      for (const entry of getWallBlockCrossings()) {
        if (wMaxX < entry.minX || wMinX > entry.maxX || wMaxZ < entry.minZ || wMinZ > entry.maxZ) continue
        for (const s of entry.segs) {
          const hit = segIntersectXZ(x0, z0, x1, z1, s.ax, s.az, s.bx, s.bz)
          if (hit) {
            const cy = s.yA + (s.yB - s.yA) * hit.u
            if (footY < cy + 0.5 && topY > cy - 0.1) floor = Math.max(floor, cy)
            continue
          }
          const dx = s.bx - s.ax, dz = s.bz - s.az, len2 = dx * dx + dz * dz || 1
          const reach = s.halfM + 0.55
          for (const [px, pz] of [[mx, mz], [x0, z0], [x1, z1]] as const) {
            const u = Math.max(0, Math.min(1, ((px - s.ax) * dx + (pz - s.az) * dz) / len2))
            if (Math.hypot(px - (s.ax + dx * u), pz - (s.az + dz * u)) <= reach) {
              const cy = s.yA + (s.yB - s.yA) * u
              if (footY < cy + 0.5 && topY > cy - 0.1) floor = Math.max(floor, cy)
            }
          }
        }
      }
      return floor
    },
    mouthHalfM(road, point) {
      let half = 0
      for (const { road: other } of atPoint.get(pointKey(point)) ?? []) {
        if (other.cls <= 5 && other.halfM > road.halfM && !bridges.has(other)) half = Math.max(half, other.halfM)
      }
      return half
    },
    wallOpenings(road, x0, z0, x1, z1, footY, topY, lay) {
      const wMinX = Math.min(x0, x1), wMaxX = Math.max(x0, x1)
      const wMinZ = Math.min(z0, z1), wMaxZ = Math.max(z0, z1)
      const cuts: WallOpening[] = []
      for (const inf of wallRoads) {
        if (inf.road === road || !besideWall(inf, x0, z0, x1, z1)) continue
        const otherLaid = lay(inf.road)
        const liftOther = roadLiftM(inf.road.cls)
        const samples = otherLaid.samples
        for (let i = 1; i < samples.length; i++) {
          const a = samples[i - 1], b = samples[i]
          if (!a || !b) continue
          const rPad = Math.max(a.halfL, a.halfR, b.halfL, b.halfR) + 0.25
          if (wMaxX < Math.min(a.x, b.x) - rPad || wMinX > Math.max(a.x, b.x) + rPad || wMaxZ < Math.min(a.z, b.z) - rPad || wMinZ > Math.max(a.z, b.z) + rPad) continue
          const alx = a.x + a.lx * a.halfL, alz = a.z + a.lz * a.halfL
          const arx = a.x - a.lx * a.halfR, arz = a.z - a.lz * a.halfR
          const blx = b.x + b.lx * b.halfL, blz = b.z + b.lz * b.halfL
          const brx = b.x - b.lx * b.halfR, brz = b.z - b.lz * b.halfR
          // Clip against the same diagonal and crossfall used for the asphalt.
          // A midpoint probe can miss both edges of a narrow skew approach.
          const al = [alx, a.left + a.crown + liftOther, alz] as const
          const ar = [arx, a.right + a.crown + liftOther, arz] as const
          const bl = [blx, b.left + b.crown + liftOther, blz] as const
          const br = [brx, b.right + b.crown + liftOther, brz] as const
          for (const tri of [[al, ar, br], [al, br, bl]]) {
            const cut = wallOverlap(x0, z0, x1, z1, tri)
            // Adjacent carriageways often share the same outer edge. Only
            // an access path may land a little above the low-side shoulder.
            const ceiling = inf.road.cls > 9 ? topY + 0.5 : topY - 0.08
            if (cut && cut.y > footY - 0.05 && cut.y < ceiling) cuts.push(cut)
          }
        }
      }
      return cuts
    },
    deckAt(road, dist) {
      const p = bridges.get(road)
      return p ? evalBridgeProfile(p, dist) : null
    },
    isSharedBridgeEdge(road, x, z, ox, oz, y) {
      // Probe slightly outside the edge: an interior seam between two joining/parallel bridge decks
      // steps into another bridge deck's interior, whereas a true outer bridge edge steps into open air.
      const px = x + ox * 0.65, pz = z + oz * 0.65
      for (const b of bridgeList) {
        if (b.info.road === road) continue
        const wp = widths.get(b.info.road)
        const maxH = wp ? Math.max(wp.leftMid, wp.rightMid) : b.info.road.halfM
        const reach = maxH + 0.5
        if (px < b.info.minX - reach || px > b.info.maxX + reach || pz < b.info.minZ - reach || pz > b.info.maxZ + reach) continue
        const cp = closestPointOnPolyline(b.profile.pts, b.profile.dists, px, pz)
        if (cp.dist > maxH + 0.25) continue
        const otherY = evalBridgeProfile(b.profile, cp.along)
        if (otherY !== null && Math.abs(otherY - y) < 1.8) return true
      }
      return false
    },
    isInsideOtherHighway(road, x, z, y, ox = 0, oz = 0) {
      const isRamp = road.cls === 5 && road.oneway
      if (!isRamp && road.cls > 1) return false
      const px = x + ox * 0.55, pz = z + oz * 0.55
      for (const cs of overCrossingSegs) {
        const dx = cs.bx - cs.ax, dz = cs.bz - cs.az, len2 = dx * dx + dz * dz
        const t = len2 > 1e-6 ? Math.max(0, Math.min(1, ((px - cs.ax) * dx + (pz - cs.az) * dz) / len2)) : 0
        const d = Math.hypot(px - (cs.ax + dx * t), pz - (cs.az + dz * t))
        if (d <= cs.halfM + 1.0) {
          const otherY = cs.yA + (cs.yB - cs.yA) * t
          if (Math.abs(otherY - y) < 3.5) return true
        }
      }
      for (const inf of infos) {
        if (inf.road === road) continue
        // Ramps suppress edges inside/facing highways or joining ramps/secondaries; highways suppress edges across joining ramps/secondaries (cls <= 5).
        if (inf.road.cls > 5) continue
        // Skip collinear same-class continuations (their outer edge continues our outer edge!).
        const wp = widths.get(inf.road)
        const maxH = wp ? Math.max(wp.leftMid, wp.rightMid) : inf.road.halfM
        const reach = maxH + (isRamp ? 0.9 : 0.75)
        if (px < inf.minX - reach || px > inf.maxX + reach || pz < inf.minZ - reach || pz > inf.maxZ + reach) continue
        const cp = closestPointOnPolyline(inf.pts, inf.dists, px, pz)
        if (cp.dist > reach) continue
        // For same-class continuation touching only at the shared tip, require the probe to step clearly *into* the other carriageway's body (not just touch its cap).
        if (!isRamp && inf.road.cls === road.cls && (cp.along < 0.8 || cp.along > inf.totalLen - 0.8)) continue
        const otherBridge = bridges.get(inf.road)
        const otherY = otherBridge ? evalBridgeProfile(otherBridge, cp.along) : ground(cp.qx, cp.qz)
        if (otherY !== null && Number.isFinite(otherY) && Math.abs(otherY - y) < 2.8) return true
      }
      return false
    },
    junctionDeckY(arms) {
      let best: number | null = null
      for (const a of arms) {
        const p = bridges.get(a.road)
        if (!p) continue
        const y = a.atEnd ? p.ys[p.ys.length - 1] : p.ys[0]
        if (y !== null && y > -Infinity) best = best === null ? y : Math.max(best, y)
      }
      return best
    },
    isBored: (arms) => arms.length > 0 && arms.every((a) => { const ys = bridges.get(a.road)?.ys; return ys !== undefined && ys[a.atEnd ? ys.length - 1 : 0] === -Infinity }),
    junctionFillM(arms) {
      const fills = arms.map((a) => bridges.get(a.road)?.fillM).filter((m) => m !== undefined)
      return fills.length ? Math.max(...fills) : BRIDGE_DRY_ELEV_MIN_M
    },
    isJoint,
    nearStreet(road, x, z, reach) {
      for (const inf of infos) {
        if (inf.road === road) continue
        // A side street can end halfway between two rows on this chord.
        const pad = Math.hypot(reach + inf.road.halfM, STEP_M / 2)
        if (x < inf.minX - pad || x > inf.maxX + pad || z < inf.minZ - pad || z > inf.maxZ + pad) continue
        const near = closestPointOnPolyline(inf.pts, inf.dists, x, z)
        if (near.dist >= pad) continue
        if (near.dist < reach + inf.road.halfM) return true
        // A shared end already has an exact, immovable row. Apply the
        // between-row margin only to approaches without such a pin.
        const end = near.along === 0 ? inf.road.points[0] : near.along === inf.totalLen ? inf.road.points.at(-1) : null
        if (!end || !atPoint.get(pointKey(end))?.some(arm => arm.road === road)) return true
      }
      return false
    },
    isDeadEndService: (road) => deadEndServices.has(road),
    clearForPier(road, x, z, deckY) {
      if (excludePier?.(x, z)) return false
      for (const cs of crossingSegs) {
        const dx = cs.bx - cs.ax, dz = cs.bz - cs.az, len2 = dx * dx + dz * dz
        const t = len2 > 1e-6 ? Math.max(0, Math.min(1, ((x - cs.ax) * dx + (z - cs.az) * dz) / len2)) : 0
        const d = Math.hypot(x - (cs.ax + dx * t), z - (cs.az + dz * t))
        if (d < cs.halfM + 2.2) return false
      }
      for (const cs of overSegs) {
        const dx = cs.bx - cs.ax, dz = cs.bz - cs.az, len2 = dx * dx + dz * dz
        const t = len2 > 1e-6 ? Math.max(0, Math.min(1, ((x - cs.ax) * dx + (z - cs.az) * dz) / len2)) : 0
        const d = Math.hypot(x - (cs.ax + dx * t), z - (cs.az + dz * t))
        if (d < cs.halfM + 2.2) {
          const csY = cs.yA + (cs.yB - cs.yA) * t
          if (deckY - csY > 2.0) return false
        }
      }
      for (const inf of infos) {
        if (inf.road === road) continue
        const reach = inf.road.halfM + 2.0
        if (x < inf.minX - reach || x > inf.maxX + reach || z < inf.minZ - reach || z > inf.maxZ + reach) continue
        const cp = closestPointOnPolyline(inf.pts, inf.dists, x, z)
        if (cp.dist < reach) {
          const bp = bridges.get(inf.road)
          const roadY = bp ? evalBridgeProfile(bp, cp.along) : ground(cp.qx, cp.qz)
          if (roadY !== null && Number.isFinite(roadY) && deckY - roadY > 2.0) return false
        }
      }
      return true
    }
  }
  if (roads.some((r) => r.continuousGrade)) layout.prepareSurfaces = function* (river, onBed) {
    layout.prepareSurfaces = undefined
    const selected = roads.filter((r) => r.continuousGrade && r.cls <= 8)
    const laid: { road: TownRoad; surface: LaidStreet }[] = []
    for (const road of selected) {
      laid.push({ road, surface: yield* layStreetSteps(road, world, ground, dryM, river, layout, onBed) })
    }
    const taperAcrossShortContinuations = (seed: TownRoad, atEnd: boolean, half: number) => {
      const pending = [{ road: seed, atEnd, distance: 0 }], seen = new Set<TownRoad>()
      while (pending.length) {
        const entry = pending.pop()!
        if (seen.has(entry.road)) continue
        seen.add(entry.road)
        const surface = layout.laid.get(entry.road), tip = entry.atEnd ? surface?.samples.at(-1) : surface?.samples[0]
        if (!surface || !tip) continue
        for (const r of surface.samples) if (r) {
          const t = Math.max(0, 1 - (entry.distance + Math.abs(r.along - tip.along)) / 25)
          r.halfL += (half - r.halfL) * t; r.halfR += (half - r.halfR) * t
        }
        const distance = entry.distance + surface.totalLen
        if (distance >= 25) continue
        const farEnd = !entry.atEnd, far = farEnd ? surface.samples.at(-1) : surface.samples[0]
        const point = entry.road.points[farEnd ? entry.road.points.length - 1 : 0]
        const at = atPoint.get(pointKey(point)) ?? []
        const ends = at.filter(e => e.i === 0 || e.i === e.road.points.length - 1)
        if (!far || ends.length !== 2) continue
        for (const e of ends) {
          if (e.road === entry.road || e.road.cls !== seed.cls || e.road.oneway !== seed.oneway) continue
          const nextEnd = e.i !== 0, next = nextEnd ? layout.laid.get(e.road)?.samples.at(-1) : layout.laid.get(e.road)?.samples[0]
          if (!next || Math.abs(far.left - next.left) > 0.1) continue
          const dot = (far.ux * next.ux + far.uz * next.uz) * (farEnd ? -1 : 1) * (nextEnd ? -1 : 1)
          if (dot < -0.98) pending.push({ road: e.road, atEnd: nextEnd, distance })
        }
      }
    }
    // A mapped bridge approach can end exactly at a road's source node.
    // Preserve its final asphalt level and cross-section in the road solve.
    // The coincidence and opposing tangents reject nearby parallel decks.
    for (const { road, surface } of laid) for (const end of [0, 1] as const) {
      const row = end ? surface.samples.at(-1) : surface.samples[0]
      if (!row) continue
      for (const c of crossings ?? []) {
        if (c.kind !== 'over' || c.cls !== road.cls) continue
        for (const ei of [0, c.points.length - 1]) {
          const e = c.points[ei], q = c.points[ei ? ei - 1 : 1], p = world(e.past, e.lat), inside = world(q.past, q.lat)
          const n = Math.hypot(inside.x - p.x, inside.z - p.z)
          if (n < 0.01 || Math.hypot(row.x - p.x, row.z - p.z) > 0.02) continue
          const dx = (inside.x - p.x) / n, dz = (inside.z - p.z) / n, sign = end ? -1 : 1
          if ((row.ux * dx + row.uz * dz) * sign > -0.9) continue
          const profile = crossingRows?.(c), level = ei ? profile?.at(-1) : profile?.[0]
          if (!level || Math.abs(level.y - row.left) > 2) continue
          row.deck = Math.max(row.deck ?? -Infinity, level.y)
          row.lx = -dz * sign; row.lz = dx * sign
          taperAcrossShortContinuations(road, Boolean(end), c.halfM)
        }
      }
    }
    // A sustained climb that would require more than a street wall of fill
    // can use a steeper approach in both solves. Leave short links and decks
    // at 5% and stay below the 7% bridge approach limit.
    const motorwayGrade = 0.05, hillGrade = 0.065
    const grades = new Map<TownRoad, number>(), hillEnds = new Set<string>()
    for (const { road, surface } of laid) {
      const a = surface.samples[0], b = surface.samples.at(-1)
      let grade = road.cls <= 1 ? motorwayGrade : STREET_GRADE
      if (road.cls <= 1 && !road.bridge && a && b && surface.totalLen >= NOTCH_REACH_M) {
        const rise = Math.abs(a.groundY - b.groundY)
        if (Number.isFinite(rise) && rise > grade * surface.totalLen + STREET_RAISE_M) {
          grade = hillGrade
          hillEnds.add(pointKey(road.points[0]))
          hillEnds.add(pointKey(road.points.at(-1)!))
        }
      }
      grades.set(road, grade)
    }
    const lower = (crossings ?? []).flatMap((c) => crossingFaces?.(c) ?? [])
    yield* solveConnectedStreetSteps(laid.map(({ road, surface }) => ({ samples: surface.samples, lift: roadLiftM(road.cls), bridge: Boolean(road.bridge), grade: grades.get(road)! })), ground, lower)
    // A steep approach can no longer supply an incidental lift to the bridge.
    // Include the asphalt of ordinary streets crossing under it, just as for a
    // mapped railway underpass. A shared endpoint is a junction, not a crossing.
    const spans = laid.filter(({ road }) => road.bridge && road.cls <= 1 && (hillEnds.has(pointKey(road.points[0])) || hillEnds.has(pointKey(road.points.at(-1)!))))
    const covered = new Set<TownRoad>()
    for (const { road: over, surface: bridge } of spans) for (const { road, surface } of laid) {
      if (covered.has(road) || road.bridge || road.cls <= 1 || road.from > over.to || road.to < over.from) continue
      if (road.points.some(p => pointKey(p) === pointKey(over.points[0]) || pointKey(p) === pointKey(over.points.at(-1)!))) continue
      yield
      const under = surface.samples
      const crosses = bridge.samples.some((b, i, rows) => {
        const a = rows[i - 1]
        return a && b && under.some((d, j) => {
          const c = under[j - 1]
          return c && d && segIntersectXZ(a.x, a.z, b.x, b.z, c.x, c.z, d.x, d.z)
        })
      })
      if (!crosses) continue
      covered.add(road)
      const edge = (s: Sample, off: number): [number, number, number] => [s.x + s.lx * off, s.left + roadLiftM(road.cls), s.z + s.lz * off]
      for (let i = 1; i < under.length; i++) {
        const a = under[i - 1], b = under[i]
        if (!a || !b) continue
        const al = edge(a, a.halfL), ar = edge(a, -a.halfR), bl = edge(b, b.halfL), br = edge(b, -b.halfR)
        lower.push([al, ar, br], [al, br, bl])
      }
    }
    // A curved two-arm butt joint cannot use two independent square caps:
    // their uncovered outside corner becomes a low apron and a visible step.
    // Share the bisecting cross-section, with a gradual width transition.
    const mitered = layout.miteredEnds = new Map<TownRoad, Set<boolean>>()
    for (const cluster of clusters) {
      if (cluster.arms.length !== 2) continue
      const [a, b] = cluster.arms
      if (a.info.road.cls !== b.info.road.cls || !a.info.road.continuousGrade || !b.info.road.continuousGrade) continue
      const sa = layout.laid.get(a.info.road), sb = layout.laid.get(b.info.road)
      const ra = a.atEnd ? sa?.samples.at(-1) : sa?.samples[0], rb = b.atEnd ? sb?.samples.at(-1) : sb?.samples[0]
      if (!ra || !rb || Math.hypot(ra.x - rb.x, ra.z - rb.z) > 1e-5 || Math.abs(ra.left - rb.left) > 0.002) continue
      const da = a.atEnd ? -1 : 1, db = b.atEnd ? -1 : 1
      const ax = ra.ux * da, az = ra.uz * da, bx = rb.ux * db, bz = rb.uz * db
      if (ax * bx + az * bz > (a.info.road.cls <= 1 ? -0.98 : -0.7)) continue
      if (Math.abs(ra.halfL - ra.halfR) > 0.01 || Math.abs(rb.halfL - rb.halfR) > 0.01) continue
      const n = Math.hypot(ax - bx, az - bz), ux = (ax - bx) / n, uz = (az - bz) / n, scale = 1 / (ux * ax + uz * az)
      const half = Math.min(ra.halfL, ra.halfR, rb.halfL, rb.halfR)
      const previous = a.atEnd ? sa?.samples.at(-2) : sa?.samples[1], next = b.atEnd ? sb?.samples.at(-2) : sb?.samples[1]
      const extension = half * Math.sqrt(Math.max(0, scale * scale - 1)) + 0.2
      if (!previous || !next || Math.hypot(previous.x - ra.x, previous.z - ra.z) <= extension || Math.hypot(next.x - rb.x, next.z - rb.z) <= extension) continue
      for (const [arm, surface, row, sign] of [[a, sa!, ra, da], [b, sb!, rb, -db]] as const) {
        for (const r of surface.samples) if (r) {
          const t = Math.max(0, 1 - Math.abs(r.along - row.along) / 25)
          r.halfL = Math.min(r.halfL, r.halfL + (half - r.halfL) * t)
          r.halfR = Math.min(r.halfR, r.halfR + (half - r.halfR) * t)
        }
        row.lx = uz * scale * sign; row.lz = -ux * scale * sign
        const ends = mitered.get(arm.info.road) ?? new Set<boolean>(); ends.add(arm.atEnd); mitered.set(arm.info.road, ends)
      }
    }
    if (mitered.size || hillEnds.size) {
      // A miter shortens the inner edge. Limit the actual two triangle slopes,
      // rather than reusing the longer centreline run as the grade distance.
      const copies = laid.map(({ road, surface }) => ({ road, samples: surface.samples.map(r => r && ({ ...r, deck: r.left })) }))
      const connections: NonNullable<Parameters<typeof solveConnectedStreetSteps>[5]>[number][] = []
      // Keep opposing carriageways together on the bank. Bound the height
      // difference across a narrow median, allowing for longitudinal stagger.
      const approachM = ROAD_BRIDGE_CLEAR_M / motorwayGrade
      const hills = copies.filter(({ road }) => road.oneway && road.cls <= 1 && (grades.get(road) === hillGrade ||
        spans.some(({ road: span }) => road.from <= span.to + approachM && road.to >= span.from - approachM)))
      for (const { road, samples } of hills) for (const other of copies) {
        if (!other.road.oneway || other.road.cls !== road.cls || road === other.road || road.from > other.road.to + 25 || road.to < other.road.from - 25) continue
        yield
        for (const a of samples) if (a) {
          for (const b of other.samples) {
            if (!b || a.ux * b.ux + a.uz * b.uz > -0.95) continue
            const dx = b.x - a.x, dz = b.z - a.z, along = Math.abs(dx * a.ux + dz * a.uz)
            if (along > WIDE_STEP_M || Math.abs(dx * a.lx + dz * a.lz) > road.halfM + other.road.halfM + 3) continue
            connections.push({ a, b, distance: along + 2, grade: grades.get(road)! })
          }
        }
      }
      const distanceToLine = (x: number, z: number, a: { x: number; z: number }, b: { x: number; z: number }) => Math.abs((b.x - a.x) * (z - a.z) - (b.z - a.z) * (x - a.x)) / Math.hypot(b.x - a.x, b.z - a.z)
      for (const { road, samples } of copies) if (mitered.has(road)) for (let i = 1; i < samples.length; i++) {
        const a = samples[i - 1], b = samples[i]
        if (!a || !b) continue
        const al = { x: a.x + a.lx * a.halfL, z: a.z + a.lz * a.halfL }, ar = { x: a.x - a.lx * a.halfR, z: a.z - a.lz * a.halfR }
        const bl = { x: b.x + b.lx * b.halfL, z: b.z + b.lz * b.halfL }, br = { x: b.x - b.lx * b.halfR, z: b.z - b.lz * b.halfR }
        const distance = Math.min(distanceToLine(br.x, br.z, al, ar), distanceToLine(al.x, al.z, bl, br))
        if (Number.isFinite(distance)) connections.push({ a, b, distance, grade: grades.get(road)! })
      }
      yield* solveConnectedStreetSteps(copies.map(({ road, samples }) => ({ samples, lift: roadLiftM(road.cls), bridge: Boolean(road.bridge), grade: grades.get(road)! })), ground, lower, 4, 0.85, connections)
      copies.forEach(({ samples }, i) => samples.forEach((r, k) => {
        const original = laid[i].surface.samples[k]
        if (r && original) { original.left = r.left; original.right = r.right; original.crown = r.crown; if (original.deck !== null) original.deck = r.left }
      }))
    }
    for (const { road, surface } of laid) {
      const rows = surface.samples.filter((r): r is Sample => r !== null)
      if (!rows.length) continue
      for (const point of road.points) {
        const p = world(...point), near = rows.reduce((a, b) => Math.hypot(a.x - p.x, a.z - p.z) < Math.hypot(b.x - p.x, b.z - p.z) ? a : b)
        if (Math.hypot(near.x - p.x, near.z - p.z) < 0.1) solvedJoints.set(pointKey(point), near.left)
      }
      const profile = bridges.get(road)
      if (!profile) continue
      profile.ys = profile.dists.map((d) => {
        const i = Math.max(1, rows.findIndex((r) => r.along >= d)), a = rows[i - 1] ?? rows[0], b = rows[i] ?? rows[rows.length - 1]
        const t = Math.max(0, Math.min(1, (d - a.along) / (b.along - a.along || 1)))
        return a.left + (b.left - a.left) * t
      })
    }
  }
  return layout
}

/** Height of the street on its decks for each point, null on land, and -Infinity where it is left out. */
export function decks(line: readonly { x: number; z: number }[], ground: (x: number, z: number) => number, river: (x: number, z: number) => { out: number; y: number } | null, stepM = STEP_M): (number | null)[] {
  const spots = line.map((p) => river(p.x, p.z)), out: (number | null)[] = line.map(() => null)
  for (let i = 0; i < line.length; i++) {
    if (!((spots[i]?.out ?? 1) < 0.5)) continue
    let a = i, b = i
    while (b + 1 < line.length && (spots[b + 1]?.out ?? Infinity) < DECK_FROM_M) b++
    while (a > 0 && (spots[a - 1]?.out ?? Infinity) < DECK_FROM_M) a--
    const run = Math.hypot(line[b].x - line[a].x, line[b].z - line[a].z), top = Math.max(...spots.slice(a, b + 1).map((s) => s!.y)) + DECK_OVER_WATER_M
    const y0 = Math.max(top, ground(line[a].x, line[a].z)), y1 = Math.max(top, ground(line[b].x, line[b].z))
    for (let k = a; k <= b; k++) out[k] = run > DECK_MAX_M || (b - a) * stepM > run * 1.6 + 30 ? -Infinity : y0 + ((y1 - y0) * (k - a)) / Math.max(1, b - a)
    i = b
  }
  return out
}

/** Fall across a street, and the steepest climb along it, where the land allows more. */
const STREET_FALL = 0.06
const STREET_GRADE = 0.08
/** Maximum approach easing grade on explicit OSM bridges lifted over a crossing/creek. */
const BRIDGE_APPROACH_GRADE = 0.07

/**
 * Applies a grade-limited (<= 0.07) linear/parabolic vertical curve boost around `boostCenter`
 * while keeping both bridge endpoints pinned, preventing steep ski-jump humps on short 20–50 m spans.
 */
export function applyGradeLimitedBridgeBoost(
  dists: readonly number[],
  ys: number[],
  boostCenter: number,
  maxBoost: number,
  maxGrade = BRIDGE_APPROACH_GRADE
): void {
  const n = ys.length
  if (n < 3 || maxBoost <= 0.05) return
  const totalLen = dists[n - 1] - dists[0]
  if (totalLen <= 1e-4) return
  const baseSlope = (ys[n - 1] - ys[0]) / totalLen
  const effGrade = Math.max(maxGrade, Math.abs(baseSlope))
  const upGrade = Math.max(0.01, effGrade - Math.max(0, baseSlope))
  const downGrade = Math.max(0.01, effGrade - Math.max(0, -baseSlope))
  const boost = new Float64Array(n)
  for (let k = 1; k + 1 < n; k++) {
    const d = dists[k] - dists[0]
    const rem = dists[n - 1] - dists[k]
    const off = Math.max(0, Math.abs(dists[k] - boostCenter) - 8)
    const tent = Math.max(0, maxBoost - off * maxGrade)
    boost[k] = Math.min(tent, d * upGrade, rem * downGrade)
  }
  // 2 passes of distance-weighted parabolic rounding at the crest and approach toes (never increases max grade).
  for (let pass = 0; pass < 2; pass++) {
    const next = boost.slice()
    for (let k = 1; k + 1 < n; k++) {
      const dPrev = dists[k] - dists[k - 1]
      const dNext = dists[k + 1] - dists[k]
      const span = dPrev + dNext
      if (span <= 1e-4) continue
      const interp = (boost[k - 1] * dNext + boost[k + 1] * dPrev) / span
      next[k] = 0.5 * boost[k] + 0.5 * interp
    }
    for (let k = 1; k + 1 < n; k++) boost[k] = next[k]
  }
  // Strict forward/backward grade guard on the resulting boost so non-uniform sampling never exceeds effGrade.
  for (let k = 1; k + 1 < n; k++) {
    const span = dists[k] - dists[k - 1]
    if (span > 1e-4) boost[k] = Math.min(boost[k], boost[k - 1] + upGrade * span)
  }
  for (let k = n - 2; k >= 1; k--) {
    const span = dists[k + 1] - dists[k]
    if (span > 1e-4) boost[k] = Math.min(boost[k], boost[k + 1] + downGrade * span)
  }
  for (let k = 1; k + 1 < n; k++) ys[k] += boost[k]
}
/** A street on a slope stands on a wall up to this high at its middle. */
const STREET_RAISE_M = 2
/** Over a short notch in the land, beside a wall or a portal, a street goes level on a higher wall. */
const NOTCH_REACH_M = 24
const NOTCH_RAISE_M = 4
const STREET_NOTCH = { reachM: NOTCH_REACH_M, raiseM: NOTCH_RAISE_M }
/** A service street or track that climbs more than this runs over a cliff of the land: it stops there. A rest shorter than CLIFF_REST_M goes too. */
const CLIFF_CLASS = 9
const CLIFF_GRADE = 0.7
const CLIFF_REST_M = 12
/** So far beside and over a street a deck covers it. */
const UNDER_DECK_M = 2
/** Longest hole in the land under one edge that a street goes over. */
const HOLE_M = 14
export const STREET_WALL_FROM_M = 0.25
export const STREET_WALL_FOOT_M = 0.5

export interface StreetRow { along: number; halfL: number; halfR: number; left: number; right: number; crown: number; deck: number | null }

/** How far the land lies under an even street between the two sides of a notch, for each row. */
function notches(run: readonly StreetRow[], level: readonly number[]): number[] {
  return run.map((r, i) => {
    const rim = (step: 1 | -1) => {
      let top = -Infinity
      for (let k = i + step; run[k] && Math.abs(run[k].along - r.along) <= NOTCH_REACH_M; k += step) top = Math.max(top, level[k] - Math.abs(run[k].along - r.along) * STREET_GRADE)
      return top
    }
    return Math.min(rim(1), rim(-1)) - level[i]
  })
}

/** Leaves out the parts of a service street that run over a cliff. */
function dropCliffs(rows: (StreetRow | null)[]): void {
  const level = rows.map((r) => (r && r.deck === null ? (r.left + r.right) / 2 + r.crown : NaN)), steep = new Set<number>()
  for (let i = 1; i < rows.length; i++) {
    const p = rows[i - 1], q = rows[i]
    if (p && q && Math.abs(level[i] - level[i - 1]) > CLIFF_GRADE * (q.along - p.along)) steep.add(i - 1).add(i)
  }
  if (!steep.size) return
  for (const i of steep) rows[i] = null
  for (let a = 0; a < rows.length; a++) {
    if (!rows[a]) continue
    let b = a
    while (rows[b + 1]) b++
    if (rows[b]!.along - rows[a]!.along < CLIFF_REST_M) rows.fill(null, a, b + 1)
    a = b
  }
}

/** Lifts a street off a slope until it lies nearly level across and climbs evenly. It never goes under the land. `joints` are the places along it with a height of their own, null for the land. With `climbs` it goes on into its climb to a bridge. */
export function levelStreet(rows: readonly (StreetRow | null)[], joints: readonly { along: number; y: number | null }[], climbs = false): void {
  for (let a = 0; a < rows.length; a++) {
    if (!rows[a] || rows[a]!.deck !== null) continue
    let b = a
    while (b + 1 < rows.length && rows[b + 1] && rows[b + 1]!.deck === null) b++
    const run = rows.slice(a, b + 1) as StreetRow[], level = run.map((r) => (r.left + r.right) / 2 + r.crown), last = run.length - 1
    const prevDeck = a > 0 && rows[a - 1] && rows[a - 1]!.deck !== null ? rows[a - 1]! : null
    const nextDeck = b + 1 < rows.length && rows[b + 1] && rows[b + 1]!.deck !== null ? rows[b + 1]! : null
    const openStart = (climbs && Boolean(rows[a - 1])) || prevDeck !== null
    const openEnd = (climbs && Boolean(rows[b + 1])) || nextDeck !== null
    const half = run.map((r) => Math.abs(r.left - r.right) / 2), flat = run.map((r) => ((r.halfL + r.halfR) * STREET_FALL) / 2)
    const fixed = run.map((r, i) => {
      const joint = joints.find((j) => Math.abs(j.along - r.along) < 0.1)
      return joint ? Math.max(0, (joint.y ?? level[i]) - level[i]) : (i === 0 && !openStart) || (i === last && !openEnd) ? 0 : null
    })
    const even = level.map((y, i) => y + (fixed[i] ?? 0)), notch = notches(run, level)
    if (prevDeck && fixed[0] === null) {
      const deckY = (prevDeck.left + prevDeck.right) / 2 + prevDeck.crown
      even[0] = Math.max(even[0], deckY - Math.abs(run[0].along - prevDeck.along) * STREET_GRADE)
    }
    if (nextDeck && fixed[last] === null) {
      const deckY = (nextDeck.left + nextDeck.right) / 2 + nextDeck.crown
      even[last] = Math.max(even[last], deckY - Math.abs(nextDeck.along - run[last].along) * STREET_GRADE)
    }
    for (let i = 1; i < run.length; i++) even[i] = Math.max(even[i], even[i - 1] - (run[i].along - run[i - 1].along) * STREET_GRADE)
    for (let i = last - 1; i >= 0; i--) even[i] = Math.max(even[i], even[i + 1] - (run[i + 1].along - run[i].along) * STREET_GRADE)
    const hasAdjDeck = prevDeck !== null || nextDeck !== null
    const raise = run.map((r, i) => {
      if (fixed[i] !== null) return fixed[i]!
      const maxRaise = Math.max(STREET_RAISE_M, Math.min(NOTCH_RAISE_M, hasAdjDeck ? Math.max(notch[i], even[i] - level[i]) : notch[i]))
      return Math.min(maxRaise, Math.max(even[i] - level[i], half[i] - flat[i] - r.crown, (half[i] - flat[i]) / 2, 0))
    })
    // No part may climb more than the land does there, or more than an even street.
    const slack = (i: number, k: number) => {
      const d = run[Math.max(i, k)].along - run[Math.min(i, k)].along, rise = level[i] - level[k]
      return Math.max(d * STREET_GRADE, Math.abs(rise)) - rise
    }
    for (let i = 1; i < run.length; i++) if (fixed[i] === null) raise[i] = Math.min(raise[i], raise[i - 1] + slack(i, i - 1))
    for (let i = last - 1; i >= 0; i--) if (fixed[i] === null) raise[i] = Math.min(raise[i], raise[i + 1] + slack(i, i + 1))
    run.forEach((r, i) => {
      const fall = Math.min(half[i], Math.max(flat[i], half[i] - r.crown - raise[i], half[i] - 2 * raise[i])) * Math.sign(r.left - r.right)
      r.left = level[i] + raise[i] + fall
      r.right = level[i] + raise[i] - fall
      r.crown = 0
    })
    a = b
  }
}

/** The wall under the edge of a street that stands off the land, in the masonry of the kit streets. */
export function streetWall(acc: Acc, a: readonly number[], b: readonly number[], footA: number, footB: number, alongA: number, alongB: number, ox: number, oz: number, wallColour = STREET_WALL_COLOUR): void {
  if (!Number.isFinite(a[1]) || !Number.isFinite(b[1]) || !Number.isFinite(footA) || !Number.isFinite(footB)) return
  const colour = rgb(wallColour), feet = [Math.min(a[1], footA), Math.min(b[1], footB)]
  const v = ([[a, a[1], 0], [b, b[1], 1], [b, feet[1], 1], [a, feet[0], 0]] as const).map(([p, y, end]) => pushVert(acc, p[0], y, p[2], ox, 0, oz, colour, EDGE_STONE_CODE, end ? alongB : alongA, y - feet[end]))
  orientTri(acc, v[0], v[1], v[2], [ox, 0, oz])
  orientTri(acc, v[0], v[2], v[3], [ox, 0, oz])
}

/** Retain both wings of a partly obstructed edge. Keep the coping exactly
 * on the asphalt vertices, stopping it with the wall at each opening. */
function retainingWall(acc: Acc, a: readonly number[], b: readonly number[], footA: number, footB: number, alongA: number, alongB: number, ox: number, oz: number, cuts: WallOpening[], cls: number, colour?: number): void {
  const mix = (x: number, y: number, t: number) => x + (y - x) * t
  const point = (t: number) => a.map((v, i) => mix(v, b[i], t))
  const length = Math.hypot(b[0] - a[0], b[2] - a[2])
  const wing = (start: number, end: number) => {
    if ((end - start) * length < 0.05) return
    const p = point(start), q = point(end), bottomP = mix(footA, footB, start), bottomQ = mix(footA, footB, end)
    if (cls <= 5 && Math.min(p[1] - bottomP, q[1] - bottomQ) > STREET_WALL_FOOT_M + 1) {
      // A flush precast coping band. Its lower seam shares both endpoints
      // with the stone face, even where the next panel changes direction.
      const cap = (v: number[], down: number) => pushVert(acc, v[0], v[1] - down, v[2], ox, 0, oz, DECK_CAP_COLOUR, SURF_PLAIN)
      const v = [cap(p, 0), cap(q, 0), cap(q, 0.22), cap(p, 0.22)]
      orientTri(acc, v[0], v[1], v[2], [ox, 0, oz])
      orientTri(acc, v[0], v[2], v[3], [ox, 0, oz])
      p[1] -= 0.22
      q[1] -= 0.22
    }
    streetWall(acc, p, q, bottomP, bottomQ, mix(alongA, alongB, start), mix(alongA, alongB, end), ox, oz, colour)
  }
  let done = 0
  for (const cut of cuts.sort((p, q) => p.from - q.from)) {
    wing(done, cut.from)
    done = Math.max(done, cut.to)
  }
  wing(done, 1)
}

interface Sample {
  x: number
  z: number
  ux: number
  uz: number
  lx: number
  lz: number
  halfL: number
  halfR: number
  left: number
  right: number
  crown: number
  /** Land under both edges. */
  feet: [number, number]
  along: number
  deck: number | null
  groundY: number
  elevated: boolean
}

const ROWS_PER_STEP = 8
const ROADS_PER_STEP = 8
/** A row of a built street reads the land only where it has a wall. */
const WALL_ROWS_PER_STEP = 16

interface LaidStreet {
  /** Sample index of each surveyed vertex. */
  pins: number[]
  /** A row each few metres, null where the street is left out. */
  samples: (Sample | null)[]
  /** Rows in a tunnel. */
  bored: Set<number>
  totalLen: number
}

/** The rows of a street on the land or on a bridge deck. */
function layStreet(...args: Parameters<typeof layStreetSteps>): LaidStreet {
  return args[5]?.laid.get(args[0]) ?? finishSteps(layStreetSteps(...args))
}

/** The same rows, laid a few at a time. `layStreet` finds them in the layout after that. */
export function* layStreetSteps(road: TownRoad, world: (past: number, lateralM: number) => { x: number; z: number }, ground: (x: number, z: number) => number, dryM: number, river?: (x: number, z: number) => { out: number; y: number } | null, layout?: RoadTileLayout, onBed?: OnBed): Steps<LaidStreet> {
  if (layout?.prepareSurfaces) {
    yield* layout.prepareSurfaces(river, onBed)
  }
  const known = layout?.laid.get(road)
  if (known) return known
  const stepM = road.halfM >= WIDE_HALF_M ? WIDE_STEP_M : STEP_M
  const ends = road.points.map(([past, side]) => world(past, side)), line: { x: number; z: number }[] = []
  const pins: number[] = []
  ends.forEach((p, i) => {
    pins.push(line.length)
    const q = ends[i + 1]
    if (!q) { line.push(p); return }
    const n = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / stepM))
    for (let k = 0; k < n; k++) line.push({ x: p.x + ((q.x - p.x) * k) / n, z: p.z + ((q.z - p.z) * k) / n })
  })
  let totalLen = 0
  for (let i = 1; i < line.length; i++) totalLen += Math.hypot(line[i].x - line[i - 1].x, line[i].z - line[i - 1].z)
  const widthProfile = layout?.widths.get(road)
  const bridgeProfile = layout?.bridges.get(road)
  const halfAt = (d: number): [number, number] => {
    if (!widthProfile) return [road.halfM, road.halfM]
    let hl = widthProfile.leftMid, hr = widthProfile.rightMid
    if (widthProfile.taperStartM > 0 && d < widthProfile.taperStartM) {
      const t = d / widthProfile.taperStartM
      hl = widthProfile.leftStart + (hl - widthProfile.leftStart) * t
      hr = widthProfile.rightStart + (hr - widthProfile.rightStart) * t
    }
    const rem = totalLen - d
    if (widthProfile.taperEndM > 0 && rem < widthProfile.taperEndM) {
      const t = rem / widthProfile.taperEndM
      hl = widthProfile.leftEnd + (hl - widthProfile.leftEnd) * t
      hr = widthProfile.rightEnd + (hr - widthProfile.rightEnd) * t
    }
    return [hl, hr]
  }
  const over = river ? decks(line, ground, river) : null
  const wide = road.halfM >= WIDE_HALF_M
  const elevM = bridgeProfile?.fillM ?? BRIDGE_DRY_ELEV_MIN_M, bored = new Set<number>()
  const samples: (Sample | null)[] = [], holes = new Map<number, Pick<Sample, 'x' | 'z' | 'ux' | 'uz' | 'lx' | 'lz' | 'halfL' | 'halfR' | 'along'>>()
  let along = 0
  for (let i = 0; i < line.length; i++) {
    if (i % ROWS_PER_STEP === 0) yield
    const p = line[i]
    const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], n = Math.hypot(b.x - a.x, b.z - a.z) || 1
    if (i > 0) along += Math.hypot(p.x - line[i - 1].x, p.z - line[i - 1].z)
    const ux = (b.x - a.x) / n, uz = (b.z - a.z) / n
    const lx = uz, lz = -ux
    const [halfL, halfR] = halfAt(along)
    const bridgeDeck = layout?.deckAt(road, along) ?? null
    let riverDeck = over?.[i] ?? null
    if (bridgeProfile?.joinBanks && riverDeck !== null && bridgeDeck !== null) {
      // Ease freeboard back to the mapped abutment heights over dry ground.
      const { ys } = bridgeProfile
      const start = ys[0] ?? Infinity, end = ys[ys.length - 1] ?? Infinity
      riverDeck = Math.min(riverDeck, start + 0.08 * along, end + 0.08 * (totalLen - along))
    }
    const deck = bridgeDeck !== null && riverDeck !== null ? Math.max(bridgeDeck, riverDeck) : (bridgeDeck ?? riverDeck)
    if (deck === -Infinity) { if (bridgeDeck === -Infinity) bored.add(i); samples.push(null); continue }
    const gMid = ground(p.x, p.z)
    // Under a bridge of the line the edge of a street can reach into the abutment, where the bed lies on top.
    const edgeAt = (off: number) => { const x = p.x + lx * off, z = p.z + lz * off, y = ground(x, z); return y > gMid && onBed?.(x, z, y) ? gMid : y }
    const gLeft = edgeAt(halfL), gRight = edgeAt(-halfR)
    if (deck !== null) {
      if (deck < dryM) { samples.push(null); continue }
      const clear = Number.isFinite(gMid) ? deck - gMid : 10
      const overWater = !Number.isFinite(gMid) || gMid < dryM + 0.5
      // On a slope the outer edge stands higher than the middle.
      const outer = bridgeProfile?.fillM === undefined ? clear : Math.max(clear, ...[gLeft, gRight].filter(Number.isFinite).map((g) => deck - g))
      const elevated = overWater ? clear > BRIDGE_ELEV_MIN_M : outer > elevM
      const maxCross = Math.max(0.18, Math.min(0.45, Math.max(halfL, halfR) * 0.05))
      const crossBlend = !elevated && Number.isFinite(gMid) && Number.isFinite(gLeft) && Number.isFinite(gRight)
        ? Math.max(0, Math.min(1, 1 - clear / BRIDGE_DRY_ELEV_MIN_M))
        : 0
      const clampCross = (delta: number) => Math.max(-maxCross * 0.5, Math.min(maxCross * 0.5, delta))
      let left = deck + (crossBlend > 0 ? clampCross((gLeft - gMid) * crossBlend) : 0)
      let right = deck + (crossBlend > 0 ? clampCross((gRight - gMid) * crossBlend) : 0)
      let crown = 0
      // Gently clear modest uphill terrain crests on interior samples while keeping the bridge deck laterally level
      // (skip pinned land-abutment endpoints so they stay flush with the joining approach road instead of stepping up).
      const isPinnedLandEnd = (i === 0 && !bridgeProfile?.startBridgeConn) || (i === line.length - 1 && !bridgeProfile?.endBridgeConn)
      const upExcess = isPinnedLandEnd ? 0 : Math.max(
        Number.isFinite(gLeft) && gLeft - deck <= 1.6 ? gLeft - left : 0,
        Number.isFinite(gRight) && gRight - deck <= 1.6 ? gRight - right : 0
      )
      if (upExcess > 0) {
        left += upExcess
        right += upExcess
      }
      if (Number.isFinite(gMid) && gMid > (left + right) * 0.5) crown = gMid - (left + right) * 0.5
      samples.push({ x: p.x, z: p.z, ux, uz, lx, lz, halfL, halfR, left, right, crown, feet: [Number.isFinite(gLeft) ? gLeft : left, Number.isFinite(gRight) ? gRight : right], along, deck, groundY: gMid, elevated })
      continue
    }
    if (gMid < dryM || onBed?.(p.x, p.z, gMid) || Math.min(gLeft, gRight) === -Infinity) {
      if (gMid >= dryM && !onBed?.(p.x, p.z, gMid)) holes.set(i, { x: p.x, z: p.z, ux, uz, lx, lz, halfL, halfR, along })
      samples.push(null)
      continue
    }
    // The crown of a hill between the two edges (or at quarter-width on wide carriageways) would show through the street.
    const isHighway = road.cls <= 1 || (road.cls === 5 && road.oneway)
    let crown = Math.max(0, gMid - (gLeft + gRight) / 2)
    if (wide) {
      const midL = edgeAt(halfL * 0.5), midR = edgeAt(-halfR * 0.5)
      if (midL > -Infinity) crown = Math.max(crown, midL - (0.75 * gLeft + 0.25 * gRight))
      if (midR > -Infinity) crown = Math.max(crown, midR - (0.25 * gLeft + 0.75 * gRight))
    }
    let finalL = gLeft, finalR = gRight
    const highG = Math.max(gLeft, gRight), lowG = Math.min(gLeft, gRight)
    if (isHighway && highG - lowG > 1.0 && lowG < gMid - 0.6) {
      // On highway/ramp embankments & cliffside shelves where one shoulder falls sharply toward a rail bed or valley,
      // keep the carriageway laterally level instead of banking sideways (syr-km233 I-90, Bear Mtn Goat Trail),
      // while capping uplift to <= 1.8 m above centerline so sheer uphill rock-cut cliffs never launch the road into the air.
      const topG = Math.min(Math.max(highG, gMid), gMid + 1.8)
      const maxCross = Math.max(0.18, Math.min(0.45, Math.max(halfL, halfR) * 0.05))
      const clampedLow = Math.max(topG - maxCross, lowG)
      finalL = gLeft >= gRight ? topG : clampedLow
      finalR = gRight >= gLeft ? topG : clampedLow
      crown = 0
    } else if (wide && isHighway && highG - lowG > 1.5 && lowG < gMid - 1.0) {
      const maxGround = Math.min(Math.max(highG, gMid), gMid + 1.8)
      crown = Math.min(crown, Math.max(0, maxGround - Math.min(highG, maxGround) + 0.15))
    }
    samples.push({ x: p.x, z: p.z, ux, uz, lx, lz, halfL, halfR, left: finalL, right: finalR, crown, feet: [gLeft, gRight], along, deck: null, groundY: gMid, elevated: false })
  }
  // Beside a cover of the line an edge can lie over a hole in the land: the street goes on over a short one.
  for (const i of holes.keys()) {
    let b = i
    while (holes.has(b + 1)) b++
    const p = samples[i - 1], q = samples[b + 1]
    if (!p || !q || p.deck !== null || q.deck !== null || q.along - p.along > HOLE_M) continue
    for (let k = i; k <= b; k++) {
      const at = holes.get(k)!, t = (at.along - p.along) / (q.along - p.along), mix = (u: number, v: number) => u + (v - u) * t
      const left = mix(p.left, q.left), right = mix(p.right, q.right)
      samples[k] = { ...at, left, right, crown: mix(p.crown, q.crown), feet: [left, right], deck: null, groundY: mix(p.groundY, q.groundY), elevated: false }
    }
  }
  if (layout) {
    const joints: { along: number; y: number | null }[] = samples.flatMap((s) => (s && layout.keepsLand(s.x, s.z) ? { along: s.along, y: null } : []))
    let d = 0
    ends.forEach((p, i) => {
      if (i > 0) d += Math.hypot(p.x - ends[i - 1].x, p.z - ends[i - 1].z)
      if (layout.isJoint(road.points[i])) joints.push({ along: d, y: layout.jointY(road.points[i]) })
    })
    const hasDeck = samples.some((s) => s !== null && s.deck !== null)
    levelStreet(samples, joints, bridgeProfile?.fillM !== undefined || hasDeck)
  }
  // Smooth residual sawtooth oscillations introduced by raw DEM spikes on non-bridge terrain roads BEFORE midBumps
  // so ridge/centroid terrain-clearance uplift is never erased by vertical smoothing, locking exact heights at
  // endpoints, deck abutments, and road joints so zero gaps or floating ends appear.
  {
    const lockedIdx = new Set<number>()
    if (layout) {
      let d = 0
      ends.forEach((p, i) => {
        if (i > 0) d += Math.hypot(p.x - ends[i - 1].x, p.z - ends[i - 1].z)
        if (layout.isJoint(road.points[i])) {
          const hit = samples.findIndex((s) => s !== null && Math.abs(s.along - d) < 0.1)
          if (hit >= 0) lockedIdx.add(hit)
        }
      })
    }
    let runStart = -1
    for (let i = 0; i <= samples.length; i++) {
      const s = i < samples.length ? samples[i] : null
      const freeRun = s !== null && s.deck === null && !s.elevated
      if (freeRun && runStart < 0) runStart = i
      else if (!freeRun && runStart >= 0) {
        const runLen = i - runStart
        if (runLen >= 3) {
          const rAlong = new Array<number>(runLen)
          const rY = new Array<number>(runLen)
          const rFloor = new Array<number>(runLen)
          const rLocked = new Array<boolean>(runLen)
          for (let k = 0; k < runLen; k++) {
            const idx = runStart + k
            const st = samples[idx]!
            rAlong[k] = st.along
            rY[k] = (st.left + st.right) * 0.5 + st.crown
            rFloor[k] = st.groundY
            rLocked[k] =
              k === 0 ||
              k === runLen - 1 ||
              lockedIdx.has(idx) ||
              Boolean(layout?.keepsLand(st.x, st.z)) ||
              (idx > 0 && samples[idx - 1]?.deck != null) ||
              (idx + 1 < samples.length && samples[idx + 1]?.deck != null)
          }
          const rOrig = rY.slice()
          smoothLockedVerticalProfile(rAlong, rY, rLocked, STREET_GRADE, rFloor, STREET_NOTCH)
          for (let k = 0; k < runLen; k++) {
            if (rLocked[k]) continue
            const dy = rY[k] - rOrig[k]
            if (Math.abs(dy) < 1e-4) continue
            const st = samples[runStart + k]!
            st.left += dy
            st.right += dy
          }
        }
        runStart = -1
      }
    }
  }
  // Check the ground along each segment at endpoints, quarter-points (center + edges + wide quarter-widths),
  // and triangle centroids AFTER levelStreet and vertical smoothing so neither intermediate Ring0 terrain
  // triangle ridges nor cross-slope/grade flattening can let terrain poke through asphalt (mirrors legCrossings.ts #765).
  // Accumulate per-vertex max bump cleanly (never += across segments), capping edge-ridge uplift to gMid + 1.8 m
  // for ALL road classes so single-triangle bank spikes never launch roads.
  const midBumps = new Float64Array(samples.length)
  for (let i = 1; i < samples.length; i++) {
    if (i % ROWS_PER_STEP === 0) yield
    const prev = samples[i - 1], cur = samples[i]
    if (!prev || !cur || (prev.elevated && cur.elevated)) continue
    let bump = 0
    let gMid05 = NaN
    const checkQuarters = wide || Math.max(prev.halfL + prev.halfR, cur.halfL + cur.halfR) >= 5.0
    for (const t of [0, 0.25, 0.5, 0.75, 1] as const) {
      const mx = prev.x + (cur.x - prev.x) * t, mz = prev.z + (cur.z - prev.z) * t
      const prevMidY = (prev.left + prev.right) * 0.5 + prev.crown
      const curMidY = (cur.left + cur.right) * 0.5 + cur.crown
      const segCenterY = prevMidY + (curMidY - prevMidY) * t
      const gMid = ground(mx, mz)
      if (t === 0.5) gMid05 = gMid
      if (gMid > segCenterY && !onBed?.(mx, mz, gMid)) bump = Math.max(bump, gMid - segCenterY)
      const rawLx = prev.lx + (cur.lx - prev.lx) * t, rawLz = prev.lz + (cur.lz - prev.lz) * t
      const lLen = Math.hypot(rawLx, rawLz) || 1
      const lx = rawLx / lLen, lz = rawLz / lLen
      const halfL = prev.halfL + (cur.halfL - prev.halfL) * t, halfR = prev.halfR + (cur.halfR - prev.halfR) * t
      const prevLeftY = prev.left + prev.crown, curLeftY = cur.left + cur.crown
      const prevRightY = prev.right + prev.crown, curRightY = cur.right + cur.crown
      const segLeftY = prevLeftY + (curLeftY - prevLeftY) * t
      const segRightY = prevRightY + (curRightY - prevRightY) * t
      const gEdgeL = ground(mx + lx * halfL, mz + lz * halfL)
      if (gEdgeL > segLeftY && !onBed?.(mx + lx * halfL, mz + lz * halfL, gEdgeL)) {
        const limL = Number.isFinite(gMid) ? Math.min(gEdgeL, gMid + 1.8) : gEdgeL
        bump = Math.max(bump, limL - segLeftY)
      }
      const gEdgeR = ground(mx - lx * halfR, mz - lz * halfR)
      if (gEdgeR > segRightY && !onBed?.(mx - lx * halfR, mz - lz * halfR, gEdgeR)) {
        const limR = Number.isFinite(gMid) ? Math.min(gEdgeR, gMid + 1.8) : gEdgeR
        bump = Math.max(bump, limR - segRightY)
      }
      if (checkQuarters) {
        const gQL = ground(mx + lx * halfL * 0.5, mz + lz * halfL * 0.5)
        const segQL = 0.5 * (segCenterY + segLeftY)
        if (gQL > segQL && !onBed?.(mx + lx * halfL * 0.5, mz + lz * halfL * 0.5, gQL)) {
          const limQL = Number.isFinite(gMid) ? Math.min(gQL, gMid + 1.8) : gQL
          bump = Math.max(bump, limQL - segQL)
        }
        const gQR = ground(mx - lx * halfR * 0.5, mz - lz * halfR * 0.5)
        const segQR = 0.5 * (segCenterY + segRightY)
        if (gQR > segQR && !onBed?.(mx - lx * halfR * 0.5, mz - lz * halfR * 0.5, gQR)) {
          const limQR = Number.isFinite(gMid) ? Math.min(gQR, gMid + 1.8) : gQR
          bump = Math.max(bump, limQR - segQR)
        }
      }
    }
    // Check both rendered triangle centroids ((L0,R0,R1) and (L0,R1,L1)) plus the shared quad diagonal midpoint
    // so steep opposing cross-slopes cannot sag the flat diagonal below Ring0 terrain.
    const l0x = prev.x + prev.lx * prev.halfL, l0z = prev.z + prev.lz * prev.halfL, l0y = prev.left + prev.crown
    const r0x = prev.x - prev.lx * prev.halfR, r0z = prev.z - prev.lz * prev.halfR, r0y = prev.right + prev.crown
    const l1x = cur.x + cur.lx * cur.halfL, l1z = cur.z + cur.lz * cur.halfL, l1y = cur.left + cur.crown
    const r1x = cur.x - cur.lx * cur.halfR, r1z = cur.z - cur.lz * cur.halfR, r1y = cur.right + cur.crown
    for (const [tx, tz, ty] of [
      [(l0x + r0x + r1x) / 3, (l0z + r0z + r1z) / 3, (l0y + r0y + r1y) / 3],
      [(l0x + r1x + l1x) / 3, (l0z + r1z + l1z) / 3, (l0y + r1y + l1y) / 3],
      [(l0x + r1x) * 0.5, (l0z + r1z) * 0.5, (l0y + r1y) * 0.5]
    ] as const) {
      const gTri = ground(tx, tz)
      if (gTri > ty && !onBed?.(tx, tz, gTri)) {
        const limTri = Number.isFinite(gMid05) ? Math.min(gTri, gMid05 + 1.8) : gTri
        bump = Math.max(bump, limTri - ty)
      }
    }
    if (bump > 0) {
      if (bump > midBumps[i - 1]) midBumps[i - 1] = bump
      if (bump > midBumps[i]) midBumps[i] = bump
    }
  }
  for (let i = 0; i < samples.length; i++) {
    if (samples[i] && samples[i]!.deck === null && midBumps[i] > 0) samples[i]!.crown += midBumps[i]
  }
  // An access track joins the near edge of the main road, not just its
  // centre node. Ease the last climb back to the next fixed sample without
  // moving a surveyed joint, deck end, rail crossing or the main road.
  if (road.cls > 9 && !road.bridge && layout?.mouthHalfM) for (const step of [1, -1]) {
    const end = step === 1 ? 0 : samples.length - 1, tip = samples[end]
    const half = layout.mouthHalfM(road, step === 1 ? road.points[0] : road.points.at(-1)!)
    if (!half || !tip || tip.deck !== null || layout.keepsLand(tip.x, tip.z)) continue
    const level = (r: Sample) => (r.left + r.right) / 2 + r.crown
    let last = end
    for (let j = end + step; samples[j]; j += step) {
      const r = samples[j]!
      last = j
      const pin = pins.indexOf(j)
      if (r.deck !== null || layout.keepsLand(r.x, r.z) || (pin >= 0 && layout.isJoint(road.points[pin])) || Math.abs(r.along - tip.along) > NOTCH_REACH_M) break
    }
    const tail = samples[last]!, run = Math.abs(tail.along - tip.along)
    const reach = half + road.halfM
    const rise = level(tip) - level(tail)
    if (run <= reach || rise <= run * STREET_GRADE || rise > (run - reach) * CLIFF_GRADE) continue
    // Follow the downhill crossfall to the inside edge of the turning
    // track so the unpaved surface does not run over the traffic lanes.
    const rim = level(tip) - (half - road.halfM) * STREET_FALL
    for (let j = end + step; j !== last; j += step) {
      const r = samples[j]!, d = Math.abs(r.along - tip.along)
      const y = rim + (level(tail) - rim) * Math.max(0, d - reach) / (run - reach)
      r.crown += Math.max(0, Math.min(y - level(r), NOTCH_RAISE_M + r.groundY - level(r)))
    }
  }
  if (road.cls >= CLIFF_CLASS) dropCliffs(samples)
  const laid = { samples, bored, totalLen, pins }
  layout?.laid.set(road, laid)
  return laid
}

/** Height of the middle of a street that lies on the land, `dist` along it. Null on a bridge and where the street is left out. */
function laidY({ samples }: LaidStreet, dist: number, side = 0): number | null {
  const i = samples.findIndex((s) => s !== null && s.along >= dist - 0.01), q = samples[i], p = samples[i - 1] ?? q
  if (!p || !q || p.deck !== null || q.deck !== null) return null
  const y = (s: Sample) => (s.left + s.right) / 2 + ((s.left - s.right) / 2) * side + s.crown, t = q === p ? 0 : (dist - p.along) / (q.along - p.along)
  return y(p) + (y(q) - y(p)) * t
}

/** Keep retaining walls, cuts, abutments and steep banks on their surveyed footprint. */
function pavementRows(road: TownRoad, laid: LaidStreet, layout?: RoadTileLayout): (Sample | null)[] {
  const { samples, pins } = laid
  if (road.junction || road.bridge || road.cls >= 8 || pins.length < 3 || laid.bored.size || layout?.bridges.has(road)) return samples
  return curveRows(samples, pins, road.halfM, 0.6, s => s,
    i => !!layout?.isJoint(road.points[i]),
    s => Math.max(s.left - s.feet[0], s.right - s.feet[1], s.crown) < STREET_WALL_FROM_M
      && (s.along === 0 || s.along === laid.totalLen || !layout?.nearStreet?.(road, s.x, s.z, Math.max(s.halfL, s.halfR) + 0.6)),
    (a, b, mix) => ({
      ...a, along: mix(a.along, b.along), halfL: mix(a.halfL, b.halfL), halfR: mix(a.halfR, b.halfR),
      left: mix(a.left, b.left), right: mix(a.right, b.right), crown: mix(a.crown, b.crown),
      feet: [mix(a.feet[0], b.feet[0]), mix(a.feet[1], b.feet[1])]
    }),
    s => { s.lx = s.uz; s.lz = -s.ux })
}

/** The whole street at once. */
export function buildTownRoad(...args: Parameters<typeof buildTownRoadSteps>): void {
  finishSteps(buildTownRoadSteps(...args))
}

/** Lays one street on the land (or on an elevated bridge deck), in the asphalt and with the markings of the kit streets. */
export function* buildTownRoadSteps(acc: Acc, road: TownRoad, world: (past: number, lateralM: number) => { x: number; z: number }, ground: (x: number, z: number) => number, anchor: { x: number; y: number; z: number }, dryM: number, river?: (x: number, z: number) => { out: number; y: number } | null, layout?: RoadTileLayout, onBed?: OnBed, furniture?: HighwayFurnitureCollector, portals?: TownRoads['portals']): Steps {
  if (furniture && layout?.isDeadEndService(road)) return
  const laid = layStreet(road, world, ground, dryM, river, layout, onBed), bridgeProfile = layout?.bridges.get(road)
  const { bored, totalLen } = laid, samples = pavementRows(road, laid, layout)
  const lay = (r: TownRoad) => layStreet(r, world, ground, dryM, river, layout, onBed)
  const laySteps = (r: TownRoad) => layStreetSteps(r, world, ground, dryM, river, layout, onBed)
  const lift = roadLiftM(road.cls), code = ROAD_MARK_CODE + road.cls
  // Only span a gap between two openings if the entire gap stays high.
  // Keep the pending edges as indices into the existing asphalt batch.
  const pending: [number, number, number, number][] = []
  let spanning = false
  let before: [number, number] | null = null
  const wantHw = Boolean(furniture && (road.cls <= 1 || (road.cls === 5 && road.oneway) || bridgeProfile))
  let hwRun: HighwayFurnitureSample[] = []
  const flushHw = () => {
    if (hwRun.length >= 2) furniture!.addRun(hwRun)
    hwRun = []
  }
  for (let i = 0; i < samples.length; i++) {
    if (i % WALL_ROWS_PER_STEP === 0) yield
    const s = samples[i]
    if (!s) { before = null; spanning = false; pending.length = 0; if (wantHw) flushHw(); continue }
    const ly = s.left + s.crown + lift - anchor.y
    const ry = s.right + s.crown + lift - anchor.y
    const lx = s.x + s.lx * s.halfL - anchor.x, lz = s.z + s.lz * s.halfL - anchor.z
    const rx = s.x - s.lx * s.halfR - anchor.x, rz = s.z - s.lz * s.halfR - anchor.z
    // Keep tint.x (halfW/16) and centered span.x synchronized with physical tapered/asymmetric half-widths.
    const localHalf = Math.min(16, (s.halfL + s.halfR) * 0.5)
    const rowTint: [number, number, number] = [localHalf / 16, road.oneway ? 1 : 0, road.junction ? 1 : 0]
    const pair: [number, number] = [
      pushVert(acc, lx, ly, lz, 0, 1, 0, rowTint, code, localHalf, s.along),
      pushVert(acc, rx, ry, rz, 0, 1, 0, rowTint, code, -localHalf, s.along)
    ]
    let sharedL = false, sharedR = false
    if (before) {
      upTri(acc, before[0], before[1], pair[1])
      upTri(acc, before[0], pair[1], pair[0])
      const prev = samples[i - 1]!
      const lowEdge = Math.min(ly, ry, acc.pos[before[0] * 3 + 1], acc.pos[before[1] * 3 + 1]) + anchor.y
      const retained = !s.elevated && !prev.elevated
      let opening = false, clear = true
      if (retained) for (const k of [0, 1] as const) {
        const [y0, y1] = k === 0 ? [prev.left, s.left] : [prev.right, s.right], sign = k === 0 ? 1 : -1
        if (Math.max(y0 + prev.crown - prev.feet[k], y1 + s.crown - s.feet[k]) < STREET_WALL_FROM_M) continue
        const hPrev = k === 0 ? prev.halfL : prev.halfR
        const hCur = k === 0 ? s.halfL : s.halfR
        const x0 = prev.x + prev.lx * hPrev * sign, z0 = prev.z + prev.lz * hPrev * sign
        const x1 = s.x + s.lx * hCur * sign, z1 = s.z + s.lz * hCur * sign
        const ex = (x0 + x1) * 0.5, ez = (z0 + z1) * 0.5
        const footMin = Math.min(prev.feet[k], s.feet[k]) - STREET_WALL_FOOT_M
        const topMax = Math.max(y0 + prev.crown, y1 + s.crown) + lift
        if (layout?.prepareWall) yield* layout.prepareWall(road, x0, z0, x1, z1, laySteps)
        const floor = layout?.crossingFloor?.(x0, z0, x1, z1, footMin, topMax) ?? -Infinity
        const cuts = layout?.wallOpenings?.(road, x0, z0, x1, z1, footMin, topMax, lay) ?? []
        const highest = cuts.reduce((y, c) => Math.max(y, c.y), floor)
        // Suppressing a wall must not leave bare asphalt over a lower street.
        // Only use a full-depth slab where four metres stay clear below it.
        if (Number.isFinite(highest) && lowEdge - highest >= 4 + DECK_THICK_M) {
          deckSide(acc, before[k], pair[k], before[1 - k], true)
          opening = true
          continue
        }
        if (Number.isFinite(highest)) clear = false
        if (Number.isFinite(floor) || layout?.isCrossingMouth?.(ex, ez, s.lx * sign, s.lz * sign)) continue
        const at = (v: number) => acc.pos.slice(3 * v, 3 * v + 3)
        retainingWall(acc, at(before[k]), at(pair[k]), prev.feet[k] - STREET_WALL_FOOT_M - anchor.y, s.feet[k] - STREET_WALL_FOOT_M - anchor.y, prev.along, s.along, s.lx * sign, s.lz * sign, cuts, road.cls, road.wallColour)
      }
      if (opening && clear) {
        for (const edge of pending) deckSoffit(acc, ...edge)
        pending.length = 0
        deckSoffit(acc, before[0], before[1], pair[1], pair[0])
        spanning = true
      } else if (spanning && retained && clear && lowEdge - Math.max(prev.groundY, s.groundY) >= 4 + DECK_THICK_M) {
        pending.push([before[0], before[1], pair[1], pair[0]])
      } else {
        spanning = false
        pending.length = 0
      }
      if (s.elevated || prev.elevated) {
        deckSoffit(acc, before[0], before[1], pair[1], pair[0])
        for (const k of [0, 1]) {
          const sign = k === 0 ? 1 : -1
          const hPrev = k === 0 ? prev.halfL : prev.halfR
          const hCur = k === 0 ? s.halfL : s.halfR
          const ex = ((prev.x + prev.lx * hPrev * sign) + (s.x + s.lx * hCur * sign)) * 0.5
          const ez = ((prev.z + prev.lz * hPrev * sign) + (s.z + s.lz * hCur * sign)) * 0.5
          const ey = ((k === 0 ? prev.left : prev.right) + (k === 0 ? s.left : s.right)) * 0.5
          const ox = (prev.lx + s.lx) * 0.5 * sign, oz = (prev.lz + s.lz) * 0.5 * sign
          const onLen = Math.hypot(ox, oz) || 1
          const isShared = Boolean(layout?.isSharedBridgeEdge(road, ex, ez, ox / onLen, oz / onLen, ey))
          if (k === 0) sharedL = isShared
          else sharedR = isShared
          if (isShared) continue
          // On US highway/trunk/ramp bridges where real profiled F-shape Jersey barriers or guardrails sit flush on the deck edge,
          // render the thick concrete girder fascia only (no boxy flat parapet clashing with profiled barriers!).
          deckSide(acc, before[k], pair[k], before[1 - k], furniture?.style === 'us' && (road.cls <= 1 || (road.cls === 5 && road.oneway)))
        }
      }
    }
    if (wantHw) {
      if (layout && (road.cls <= 1 || (road.cls === 5 && road.oneway))) {
        const yL = s.left + s.crown, yR = s.right + s.crown
        if (!sharedL && layout.isInsideOtherHighway(road, s.x + s.lx * s.halfL, s.z + s.lz * s.halfL, yL, s.lx, s.lz)) sharedL = true
        if (!sharedR && layout.isInsideOtherHighway(road, s.x - s.lx * s.halfR, s.z - s.lz * s.halfR, yR, -s.lx, -s.lz)) sharedR = true
        // Suppress orphaned guardrail shards on tiny grounded at-grade junction slices inside multi-arm intersections.
        if (!s.elevated && road.junction && totalLen < 7.5) {
          sharedL = true
          sharedR = true
        }
      }
      hwRun.push({
        lx, ly, lz,
        rx, ry, rz,
        lg: s.feet[0] - anchor.y,
        rg: s.feet[1] - anchor.y,
        elevated: s.elevated,
        sharedL,
        sharedR,
        cls: road.cls,
        oneway: road.oneway,
        along: s.along
      })
    }
    before = pair
  }
  if (wantHw) flushHw()

  // The mouths of the tunnels: where the road goes into a spur of the land, and where the map has a tunnel.
  for (const i of bored) for (const step of [-1, 1] as const) if (samples[i - step]) emitPortal(acc, samples[i - step]!, step, ground, anchor)
  if (portals?.length && (road.cls <= 1 || (road.cls === 5 && road.oneway))) for (const [i, k, step] of [[0, 0, -1], [road.points.length - 1, samples.length - 1, 1]] as const) {
    const [past, side] = road.points[i], s = samples[k]
    if (s && portals.some((p) => Math.abs(p[0] - past) < PORTAL_NEAR_M && Math.abs(p[1] - side) < PORTAL_NEAR_M)) emitPortal(acc, s, step, ground, anchor)
  }

  // Emit bridge abutments and clear-span concrete piers for elevated highway/road bridge runs.
  if (bridgeProfile) {
    let i = 0
    while (i < samples.length) {
      if (!samples[i]?.elevated) { i++; continue }
      const a = i
      while (i + 1 < samples.length && samples[i + 1]?.elevated) i++
      const b = i
      const sa = samples[a]!, sb = samples[b]!
      const abutStart = a > 0 && samples[a - 1]?.deck != null ? samples[a - 1]! : sa
      const abutEnd = b < samples.length - 1 && samples[b + 1]?.deck != null ? samples[b + 1]! : sb
      const abutClear = (s: Sample, dir: -1 | 1) => {
        if (!layout) return true
        const deckY = (s.left + s.right) * 0.5
        const ring = abutmentWorldRing(s, dir)
        const probes = [
          { x: (ring[0].x + ring[2].x) * 0.5, z: (ring[0].z + ring[2].z) * 0.5 },
          { x: (ring[0].x + ring[3].x) * 0.5, z: (ring[0].z + ring[3].z) * 0.5 },
          { x: (ring[1].x + ring[2].x) * 0.5, z: (ring[1].z + ring[2].z) * 0.5 },
          ...ring
        ]
        if (!probes.every((p) => layout.clearForPier(road, p.x, p.z, deckY))) return false
        // A skew road may cut between two corner probes of a wide abutment.
        return ring.every((p, j) => {
          const q = ring[(j + 1) % ring.length]
          return !layout.wallOpenings?.(road, p.x, p.z, q.x, q.z, -Infinity, deckY - DECK_THICK_M, lay).length
            && !Number.isFinite(layout.crossingFloor?.(p.x, p.z, q.x, q.z, -Infinity, deckY - DECK_THICK_M))
        })
      }
      if ((a > 0 || !bridgeProfile.startBridgeConn) && abutClear(abutStart, -1)) {
        emitAbutment(acc, abutStart, -1, ground, anchor)
      }
      if ((b < samples.length - 1 || !bridgeProfile.endBridgeConn) && abutClear(abutEnd, 1)) {
        emitAbutment(acc, abutEnd, 1, ground, anchor)
      }
      const spanLen = sb.along - sa.along
      if (spanLen >= 18 && !bridgeProfile.onLowerFrame) {
        const count = Math.max(1, Math.floor((spanLen - 10) / PIER_PITCH_M))
        for (let p = 1; p <= count; p++) {
          const targetAlong = sa.along + (spanLen * p) / (count + 1)
          // Try target station first, then nudge ±6/±10 m if blocked by a crossed street (e.g. Kings Highway).
          let chosen: Sample | null = null
          for (const nudge of [0, 6, -6, 10, -10]) {
            const d = targetAlong + nudge
            if (d < sa.along + 5 || d > sb.along - 5) continue
            let bestS = sa, bestDiff = Infinity
            for (let k = a; k <= b; k++) {
              const sk = samples[k]!
              const diff = Math.abs(sk.along - d)
              if (diff < bestDiff) { bestDiff = diff; bestS = sk }
            }
            const deckY = (bestS.left + bestS.right) * 0.5
            if (!Number.isFinite(bestS.groundY) || deckY - bestS.groundY < PIER_MIN_CLEAR_M) continue
            const wideSpan = bestS.halfL + bestS.halfR >= 7
            const offsets = wideSpan ? [bestS.halfL - 1.4, -(bestS.halfR - 1.4)] : [0]
            if (offsets.every((off) => layout!.clearForPier(road, bestS.x + bestS.lx * off, bestS.z + bestS.lz * off, deckY))) {
              chosen = bestS
              break
            }
          }
          if (chosen) emitBridgePiers(acc, chosen, ground, anchor, bridgeProfile.upperRiseM)
        }
      }
      i = b + 1
    }
  }
}

interface RoadArm {
  road: TownRoad
  atEnd: boolean
  pts: { x: number; z: number }[]
  /** Unit direction pointing away from the endpoint along the road. */
  dx: number
  dz: number
  /** Past distance along the rail for tile ownership filtering. */
  past: number
  /** Total polyline length (m). */
  len: number
}

function sampleAlongPolyline(pts: readonly { x: number; z: number }[], dist: number): { x: number; z: number; dx: number; dz: number } {
  let rem = Math.max(0, dist)
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], seg = Math.hypot(b.x - a.x, b.z - a.z)
    if (seg < 1e-4) continue
    if (rem <= seg || i + 2 === pts.length) {
      const t = Math.min(1, rem / seg)
      return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, dx: (b.x - a.x) / seg, dz: (b.z - a.z) / seg }
    }
    rem -= seg
  }
  const last = pts[pts.length - 1]
  return { x: last.x, z: last.z, dx: 1, dz: 0 }
}

function convexHullXZ<P extends { x: number; z: number }>(points: readonly P[]): P[] {
  if (points.length <= 3) return [...points]
  const sorted = [...points].sort((a, b) => a.x - b.x || a.z - b.z)
  const cross = (o: P, a: P, b: P) =>
    (a.x - o.x) * (b.z - o.z) - (a.z - o.z) * (b.x - o.x)
  const lower: P[] = []
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 1e-4) lower.pop()
    lower.push(p)
  }
  const upper: P[] = []
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i]
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 1e-4) upper.pop()
    upper.push(p)
  }
  lower.pop()
  upper.pop()
  return [...lower, ...upper]
}

function* emitApronPolygon(
  acc: Acc,
  /** `y`: height of the street that ends there, where it is not the land. */
  hull: readonly { x: number; z: number; y?: number | null }[],
  cls: number,
  halfM: number,
  liftOffset: number,
  ground: (x: number, z: number) => number,
  anchor: { x: number; y: number; z: number },
  dryM: number,
  fixedY?: number | null,
  skipCrown = false,
  armEntries?: readonly { x: number; z: number; dx: number; dz: number }[],
  fillM = BRIDGE_DRY_ELEV_MIN_M,
  wallColour = STREET_WALL_COLOUR,
  layout?: RoadTileLayout,
  lay?: (road: TownRoad) => LaidStreet,
  laySteps?: (road: TownRoad) => Steps<LaidStreet>
): Steps {
  if (hull.length < 3) return
  let cx = 0, cz = 0
  for (const p of hull) { cx += p.x; cz += p.z }
  cx /= hull.length
  cz /= hull.length
  const laid = fixedY == null ? hull.flatMap((p) => p.y ?? []) : []
  const cy = fixedY ?? Math.max(ground(cx, cz), laid.length === hull.length ? laid.reduce((a, b) => a + b) / laid.length : -Infinity)
  if (cy < dryM || cy === -Infinity) return
  const ys = hull.map((p) => fixedY ?? p.y ?? ground(p.x, p.z))
  if (ys.some((y) => y < dryM || y === -Infinity)) return
  let crown = 0
  if (fixedY == null && !skipCrown) {
    for (let i = 0; i < hull.length; i++) {
      const mx = (cx + hull[i].x) * 0.5, mz = (cz + hull[i].z) * 0.5
      const g = ground(mx, mz)
      if (g > -Infinity) crown = Math.max(crown, g - (cy + ys[i]) * 0.5)
      const j = (i + 1) % hull.length
      const ex = (hull[i].x + hull[j].x) * 0.5, ez = (hull[i].z + hull[j].z) * 0.5
      const ge = ground(ex, ez)
      if (ge > -Infinity) crown = Math.max(crown, ge - (ys[i] + ys[j]) * 0.5)
    }
  }
  const lift = roadLiftM(cls) + liftOffset + crown
  const tint: [number, number, number] = [Math.min(1, halfM / 16), 0, 1]
  const code = ROAD_MARK_CODE + cls
  const midV = pushVert(acc, cx - anchor.x, cy + lift - anchor.y, cz - anchor.z, 0, 1, 0, tint, code, 0, 0)
  const rim = hull.map((p, i) => pushVert(acc, p.x - anchor.x, ys[i] + lift - anchor.y, p.z - anchor.z, 0, 1, 0, tint, code, 0, 0))
  for (let i = 0; i < rim.length; i++) upTri(acc, midV, rim[i], rim[(i + 1) % rim.length])
  if (fixedY != null || laid.length) {
    const gCenter = ground(cx, cz)
    const overWater = !Number.isFinite(gCenter) || gCenter < dryM + 0.5
    const isElev = fixedY != null && (overWater ? fixedY - gCenter > BRIDGE_ELEV_MIN_M : fixedY - gCenter > fillM)
    if (isElev) {
      const sMid = pushVert(acc, cx - anchor.x, cy - DECK_THICK_M - anchor.y, cz - anchor.z, 0, -1, 0, SOFFIT_COLOUR, SURF_PLAIN)
      const sRim = hull.map((p, i) => pushVert(acc, p.x - anchor.x, ys[i] - DECK_THICK_M - anchor.y, p.z - anchor.z, 0, -1, 0, SOFFIT_COLOUR, SURF_PLAIN))
      for (let i = 0; i < sRim.length; i++) orientTri(acc, sMid, sRim[i], sRim[(i + 1) % sRim.length], [0, -1, 0])
    } else {
      // Seal outer perimeter retaining walls of grounded/retained highway junction aprons so 0.5 m endpoint gaps never slice walls open.
      let alongAccum = 0
      for (let i = 0; i < hull.length; i++) {
        const j = (i + 1) % hull.length
        const a = hull[i], b = hull[j]
        const edgeLen = Math.hypot(b.x - a.x, b.z - a.z)
        if (edgeLen < 0.2) continue
        const ex = (a.x + b.x) * 0.5, ez = (a.z + b.z) * 0.5
        let ox = (b.z - a.z) / edgeLen, oz = -(b.x - a.x) / edgeLen
        if (ox * (ex - cx) + oz * (ez - cz) < 0) { ox = -ox; oz = -oz }
        if (armEntries && armEntries.some((arm) => ox * arm.dx + oz * arm.dz > 0.72 && Math.hypot(ex - arm.x, ez - arm.z) < halfM + 2.5)) {
          alongAccum += edgeLen
          continue
        }
        const gA = ground(a.x, a.z), gB = ground(b.x, b.z)
        if (!Number.isFinite(gA) || !Number.isFinite(gB)) { alongAccum += edgeLen; continue }
        if (Math.max(ys[i] - gA, ys[j] - gB) < STREET_WALL_FROM_M) { alongAccum += edgeLen; continue }
        const pA = [a.x - anchor.x, ys[i] + lift - anchor.y, a.z - anchor.z] as const
        const pB = [b.x - anchor.x, ys[j] + lift - anchor.y, b.z - anchor.z] as const
        const foot = Math.min(gA, gB) - STREET_WALL_FOOT_M, top = Math.max(ys[i], ys[j]) + lift
        if (!Number.isFinite(layout?.crossingFloor?.(a.x, a.z, b.x, b.z, foot, top))) {
          if (laySteps && layout?.prepareWall) yield* layout.prepareWall(null, a.x, a.z, b.x, b.z, laySteps)
          const cuts = lay && layout?.wallOpenings?.(null, a.x, a.z, b.x, b.z, foot, top, lay)
          retainingWall(acc, pA, pB, gA - STREET_WALL_FOOT_M - anchor.y, gB - STREET_WALL_FOOT_M - anchor.y, alongAccum, alongAccum + edgeLen, ox, oz, cuts ?? [], cls, wallColour)
        }
        alongAccum += edgeLen
      }
    }
  }
}

function emitStripBetween(
  acc: Acc,
  leftPts: readonly { x: number; z: number; y?: number | null }[],
  rightPts: readonly { x: number; z: number; y?: number | null }[],
  cls: number,
  halfM: number,
  liftOffset: number,
  ground: (x: number, z: number) => number,
  anchor: { x: number; y: number; z: number },
  dryM: number
): void {
  const n = Math.min(leftPts.length, rightPts.length)
  if (n < 2) return
  const rows: { lx: number; lz: number; ly: number; rx: number; rz: number; ry: number; crown: number; elevated: boolean }[] = []
  for (let i = 0; i < n; i++) {
    const lp = leftPts[i], rp = rightPts[i]
    const onDeck = lp.y != null || rp.y != null
    const ly = lp.y ?? rp.y ?? ground(lp.x, lp.z)
    const ry = rp.y ?? lp.y ?? ground(rp.x, rp.z)
    const gMid = ground((lp.x + rp.x) * 0.5, (lp.z + rp.z) * 0.5)
    const my = onDeck ? (ly + ry) * 0.5 : gMid
    if (Math.min(ly, ry, my) < dryM || Math.min(ly, ry, my) === -Infinity) return
    const crown = onDeck ? 0 : Math.max(0, my - (ly + ry) * 0.5)
    const elevated = onDeck && Number.isFinite(gMid) && my - gMid > BRIDGE_ELEV_MIN_M
    rows.push({ lx: lp.x, lz: lp.z, ly, rx: rp.x, rz: rp.z, ry, crown, elevated })
  }
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1], b = rows[i]
    if (a.elevated || b.elevated) continue
    const mx = (a.lx + a.rx + b.lx + b.rx) * 0.25, mz = (a.lz + a.rz + b.lz + b.rz) * 0.25
    const segY = ((a.ly + a.ry) * 0.5 + a.crown + (b.ly + b.ry) * 0.5 + b.crown) * 0.5
    let bump = Math.max(0, ground(mx, mz) - segY)
    const elx = (a.lx + b.lx) * 0.5, elz = (a.lz + b.lz) * 0.5
    const erx = (a.rx + b.rx) * 0.5, erz = (a.rz + b.rz) * 0.5
    bump = Math.max(bump, ground(elx, elz) - ((a.ly + a.crown + b.ly + b.crown) * 0.5))
    bump = Math.max(bump, ground(erx, erz) - ((a.ry + a.crown + b.ry + b.crown) * 0.5))
    if (bump > 0) {
      a.crown += bump
      b.crown += bump
    }
  }
  const lift = roadLiftM(cls) + liftOffset
  const tint: [number, number, number] = [Math.min(1, halfM / 16), 0, 1]
  const code = ROAD_MARK_CODE + cls
  let prev: [number, number] | null = null
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i]
    const pair: [number, number] = [
      pushVert(acc, r.lx - anchor.x, r.ly + r.crown + lift - anchor.y, r.lz - anchor.z, 0, 1, 0, tint, code, 0, 0),
      pushVert(acc, r.rx - anchor.x, r.ry + r.crown + lift - anchor.y, r.rz - anchor.z, 0, 1, 0, tint, code, 0, 0)
    ]
    if (prev) {
      upTri(acc, prev[0], prev[1], pair[1])
      upTri(acc, prev[0], pair[1], pair[0])
      if (r.elevated || rows[i - 1].elevated) deckSoffit(acc, prev[0], prev[1], pair[1], pair[0])
    }
    prev = pair
  }
}

/** Every junction at once. */
export function buildTownRoadJunctions(...args: Parameters<typeof buildTownRoadJunctionsSteps>): void {
  finishSteps(buildTownRoadJunctionsSteps(...args))
}

/**
 * Seals open-line road junctions, motorway/ramp split gores, width-step transitions, T-junction stubs, and
 * short collinear motorway gaps (from OSM `< MIN_M` splits) so terrain grass triangles never poke through seams.
 */
export function* buildTownRoadJunctionsSteps(
  acc: Acc,
  roads: readonly TownRoad[],
  fromM: number,
  toM: number,
  world: (past: number, lateralM: number) => { x: number; z: number },
  ground: (x: number, z: number) => number,
  anchor: { x: number; y: number; z: number },
  dryM: number,
  river?: (x: number, z: number) => { out: number; y: number } | null,
  layout?: RoadTileLayout
): Steps {
  const paved: { road: TownRoad; pts: { x: number; z: number }[]; len: number; minX: number; maxX: number; minZ: number; maxZ: number }[] = []
  const arms: RoadArm[] = []
  for (const [n, road] of roads.entries()) {
    if (n % ROADS_PER_STEP === 0) yield
    if (road.cls > 9 || road.points.length < 2) continue
    const pts = road.points.map(([past, side]) => world(past, side))
    let len = 0, minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i]
      if (p.x < minX) minX = p.x
      if (p.x > maxX) maxX = p.x
      if (p.z < minZ) minZ = p.z
      if (p.z > maxZ) maxZ = p.z
      if (i > 0) len += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z)
    }
    if (len < 0.5) continue
    paved.push({ road, pts, len, minX, maxX, minZ, maxZ })
    const startDir = sampleAlongPolyline(pts, 0)
    arms.push({ road, atEnd: false, pts, dx: startDir.dx, dz: startDir.dz, past: road.points[0][0], len })
    const rev = [...pts].reverse()
    const endDir = sampleAlongPolyline(rev, 0)
    arms.push({ road, atEnd: true, pts: rev, dx: endDir.dx, dz: endDir.dz, past: road.points[road.points.length - 1][0], len })
  }

  // Cluster endpoints sharing a junction node (within JUNCTION_CLUSTER_M).
  const cellM = 4
  const grid = new Map<string, number[]>()
  const cellKey = (x: number, z: number) => `${Math.floor(x / cellM)},${Math.floor(z / cellM)}`
  const clusters: { x: number; z: number; past: number; arms: RoadArm[] }[] = []
  for (const [n, arm] of arms.entries()) {
    if (n % (ROADS_PER_STEP * 4) === 0) yield
    const p = arm.pts[0]
    if (river && (river(p.x, p.z)?.out ?? Infinity) < DECK_FROM_M) continue
    const gx = Math.floor(p.x / cellM), gz = Math.floor(p.z / cellM)
    let best = -1, bestD = JUNCTION_CLUSTER_M
    for (let ox = -1; ox <= 1; ox++) {
      for (let oz = -1; oz <= 1; oz++) {
        const list = grid.get(`${gx + ox},${gz + oz}`)
        if (!list) continue
        for (const ci of list) {
          const c = clusters[ci]
          const d = Math.hypot(c.x - p.x, c.z - p.z)
          if (d < bestD) { bestD = d; best = ci }
        }
      }
    }
    if (best >= 0) {
      const c = clusters[best]
      const n = c.arms.length
      c.x = (c.x * n + p.x) / (n + 1)
      c.z = (c.z * n + p.z) / (n + 1)
      c.past = (c.past * n + arm.past) / (n + 1)
      c.arms.push(arm)
    } else {
      const ci = clusters.length
      clusters.push({ x: p.x, z: p.z, past: arm.past, arms: [arm] })
      const k = cellKey(p.x, p.z)
      const list = grid.get(k)
      if (list) list.push(ci)
      else grid.set(k, [ci])
    }
  }

  const owned = (past: number) => past >= fromM && past < toM
  const laySteps = (r: TownRoad) => layStreetSteps(r, world, ground, dryM, river, layout)
  const armY = (a: RoadArm, d: number, side: 1 | -1) => (layout ? laidY(layStreet(a.road, world, ground, dryM, river, layout), a.atEnd ? a.len - d : d, a.atEnd ? -side : side) : null)
  const openMotorwayEnds: { clusterIdx: number; arm: RoadArm }[] = []

  // Helper: follow collinear same-class continuations past short junction-marked stubs (e.g. 6.5 m `j=1` slices).
  const chainArm = (startArm: RoadArm, maxLen: number): { pts: { x: number; z: number }[]; segs: { road: TownRoad; atEnd: boolean; d0: number; len: number }[] } => {
    const out = [...startArm.pts]
    const segs: { road: TownRoad; atEnd: boolean; d0: number; len: number }[] = [{ road: startArm.road, atEnd: startArm.atEnd, d0: 0, len: startArm.len }]
    let total = startArm.len
    let cur = startArm
    const seenRoads = new Set<TownRoad>([cur.road])
    while (total < maxLen) {
      const tip = out[out.length - 1]
      const prev = out[out.length - 2]
      const seg = Math.hypot(tip.x - prev.x, tip.z - prev.z) || 1
      const ux = (tip.x - prev.x) / seg, uz = (tip.z - prev.z) / seg
      const gx = Math.floor(tip.x / cellM), gz = Math.floor(tip.z / cellM)
      let nextArm: RoadArm | null = null
      let bestDot = 0.88
      for (let ox = -1; ox <= 1; ox++) {
        for (let oz = -1; oz <= 1; oz++) {
          const list = grid.get(`${gx + ox},${gz + oz}`)
          if (!list) continue
          for (const ci of list) {
            const cl = clusters[ci]
            if (Math.hypot(cl.x - tip.x, cl.z - tip.z) > JUNCTION_CLUSTER_M) continue
            for (const cand of cl.arms) {
              if (seenRoads.has(cand.road) || cand.road.cls !== startArm.road.cls) continue
              const dot = cand.dx * ux + cand.dz * uz
              if (dot > bestDot) { bestDot = dot; nextArm = cand }
            }
          }
        }
      }
      if (!nextArm) break
      seenRoads.add(nextArm.road)
      for (let k = 1; k < nextArm.pts.length; k++) out.push(nextArm.pts[k])
      segs.push({ road: nextArm.road, atEnd: nextArm.atEnd, d0: total, len: nextArm.len })
      total += nextArm.len
      cur = nextArm
    }
    return { pts: out, segs }
  }

  const deckAlongChain = (segs: readonly { road: TownRoad; atEnd: boolean; d0: number; len: number }[], d: number): number | null => {
    if (!layout) return null
    for (const s of segs) {
      if (d <= s.d0 + s.len + 0.01) {
        const local = Math.max(0, Math.min(s.len, d - s.d0))
        return layout.deckAt(s.road, s.atEnd ? s.len - local : local)
      }
    }
    const last = segs[segs.length - 1]
    return last ? layout.deckAt(last.road, last.atEnd ? 0 : last.len) : null
  }

  const armEndHalves = (arm: RoadArm): [number, number] => {
    const wp = layout?.widths.get(arm.road)
    if (!wp) return [arm.road.halfM, arm.road.halfM]
    // Arm points AWAY from the endpoint; if atEnd=true, arm's left is road's right!
    return arm.atEnd ? [wp.rightEnd, wp.leftEnd] : [wp.leftStart, wp.rightStart]
  }

  for (let ci = 0; ci < clusters.length; ci++) {
    const c = clusters[ci]
    // The clipped ends of superposed spans have no shared junction apron.
    if (c.arms.length === 2 && c.arms.some(a => layout?.bridges.get(a.road)?.onLowerFrame)
      && c.arms.some(a => layout?.bridges.get(a.road)?.upperRiseM)) continue
    const mArms = c.arms.filter((a) => a.road.cls <= 1)
    if (mArms.length === 1) openMotorwayEnds.push({ clusterIdx: ci, arm: mArms[0] })
    if (c.arms.length === 1) continue
    if (!owned(c.past)) continue
    yield
    if (c.arms.length === 2 && c.arms.every(a => layout?.miteredEnds?.get(a.road)?.has(a.atEnd))) continue

    let minCls = 9, maxHalf = 0
    for (const a of c.arms) {
      if (a.road.cls < minCls) minCls = a.road.cls
      if (a.road.halfM > maxHalf) maxHalf = a.road.halfM
    }
    if (layout?.isBored(c.arms)) continue
    const clusterDeckY = layout?.junctionDeckY(c.arms) ?? null

    // 1. Acute-angle split/merge gore fill (e.g. motorway carriageway + diverging/merging ramp).
    for (let i = 0; i < c.arms.length; i++) {
      for (let j = i + 1; j < c.arms.length; j++) {
        const a = c.arms[i], b = c.arms[j]
        const dot = a.dx * b.dx + a.dz * b.dz
        if (dot <= 0.35) continue // Not an acute split/merge (< ~70 deg).
        // Only gore-fill when at least one arm is a motorway/trunk/primary/ramp (cls <= 5).
        if (Math.min(a.road.cls, b.road.cls) > 5) continue
        const chA = chainArm(a, GORE_MAX_LEN_M), chB = chainArm(b, GORE_MAX_LEN_M)
        const ptsA = chA.pts, ptsB = chB.pts
        let lenA = 0, lenB = 0
        for (let k = 1; k < ptsA.length; k++) lenA += Math.hypot(ptsA[k].x - ptsA[k - 1].x, ptsA[k].z - ptsA[k - 1].z)
        for (let k = 1; k < ptsB.length; k++) lenB += Math.hypot(ptsB[k].x - ptsB[k - 1].x, ptsB[k].z - ptsB[k - 1].z)
        const maxLen = Math.min(GORE_MAX_LEN_M, lenA, lenB)
        if (maxLen < 2) continue
        const leftPts: { x: number; z: number; y?: number | null }[] = []
        const rightPts: { x: number; z: number; y?: number | null }[] = []
        const step = 3.0
        for (let d = 0; d <= maxLen; d += step) {
          const sa = sampleAlongPolyline(ptsA, d), sb = sampleAlongPolyline(ptsB, d)
          const centerDist = Math.hypot(sb.x - sa.x, sb.z - sa.z)
          const edgeGap = centerDist - (a.road.halfM + b.road.halfM)
          if (d > 0 && edgeGap > GORE_MAX_EDGE_GAP_M) break
          leftPts.push({ x: sa.x, z: sa.z, y: deckAlongChain(chA.segs, d) })
          rightPts.push({ x: sb.x, z: sb.z, y: deckAlongChain(chB.segs, d) })
        }
        if (leftPts.length >= 2) {
          emitStripBetween(acc, leftPts, rightPts, Math.min(a.road.cls, b.road.cls), Math.max(a.road.halfM, b.road.halfM), -0.0045, ground, anchor, dryM)
        }
      }
    }

    // 2. Fallback width-step taper (only when layout did not already taper the wide arm cleanly in buildTownRoad).
    for (let i = 0; i < c.arms.length; i++) {
      for (let j = i + 1; j < c.arms.length; j++) {
        const a = c.arms[i], b = c.arms[j]
        if (a.road.cls > 2 || b.road.cls > 2 || a.road.cls !== b.road.cls) continue
        const dot = a.dx * b.dx + a.dz * b.dz
        if (dot > -0.85) continue // Must be collinear opposing continuation.
        const diff = Math.abs(a.road.halfM - b.road.halfM)
        if (diff < 0.75) continue
        const narrow = a.road.halfM < b.road.halfM ? a : b
        const wide = narrow === a ? b : a
        if (layout?.widths.has(wide.road)) continue
        const chN = chainArm(narrow, WIDTH_TAPER_MAX_M)
        const narrowPts = chN.pts
        let narrowLen = 0
        for (let k = 1; k < narrowPts.length; k++) narrowLen += Math.hypot(narrowPts[k].x - narrowPts[k - 1].x, narrowPts[k].z - narrowPts[k - 1].z)
        const taperLen = Math.min(WIDTH_TAPER_MAX_M, narrowLen * 0.75)
        if (taperLen < 2) continue
        const leftPts: { x: number; z: number; y?: number | null }[] = []
        const rightPts: { x: number; z: number; y?: number | null }[] = []
        const steps = Math.max(2, Math.ceil(taperLen / 4))
        for (let k = 0; k <= steps; k++) {
          const t = k / steps
          const s = sampleAlongPolyline(narrowPts, t * taperLen)
          const h = wide.road.halfM + (narrow.road.halfM - wide.road.halfM) * t
          const y = deckAlongChain(chN.segs, t * taperLen)
          leftPts.push({ x: s.x + s.dz * h, z: s.z - s.dx * h, y })
          rightPts.push({ x: s.x - s.dz * h, z: s.z + s.dx * h, y })
        }
        emitStripBetween(acc, leftPts, rightPts, narrow.road.cls, wide.road.halfM, -0.004, ground, anchor, dryM)
      }
    }

    // 3. Convex junction polygon apron for bends, width jumps, wide-road seams, and multi-arm (deg >= 3) intersections.
    let needsCap = c.arms.length >= 3
    let collinearSeam = false
    if (!needsCap && c.arms.length === 2) {
      const a = c.arms[0], b = c.arms[1]
      const dot = a.dx * b.dx + a.dz * b.dz
      const [aL, aR] = armEndHalves(a), [bL, bR] = armEndHalves(b)
      const effDiff = Math.abs((aL + aR) - (bL + bR)) * 0.5
      collinearSeam = dot < -0.95 && effDiff < 0.5
      needsCap = maxHalf >= WIDE_HALF_M || dot > -0.985 || effDiff >= 0.5
    }
    if (needsCap) {
      const cornerPts: { x: number; z: number; y: number | null }[] = []
      // A full-width bridge forks into two one-way carriageways. Carry its
      // outside edges to the separated arms instead of pinching at the node.
      const stem = c.arms.length === 3 && c.arms.find(a => a.road.bridgeApproachM && a.road.halfM === maxHalf)
      const fork = stem && c.arms.every(a => a === stem || (a.road.oneway && a.road.cls === stem.road.cls)) &&
        chainArm(stem, stem.road.bridgeApproachM!).segs.some(s => s.road.bridge && s.road.halfM === maxHalf)
      for (const a of c.arms) {
        if (layout) yield* laySteps(a.road)
        const p0 = a.pts[0]
        const [hL, hR] = armEndHalves(a)
        cornerPts.push({ x: p0.x + a.dz * hL, z: p0.z - a.dx * hL, y: armY(a, 0, 1) }, { x: p0.x - a.dz * hR, z: p0.z + a.dx * hR, y: armY(a, 0, -1) })
        const taper = fork && a.road.oneway
        // Keep multi-arm intersections crisp and road-aligned rather than ballooning into circular convex blobs.
        // Only sample further back when flaring a highway bridge fork or sealing a narrow 2-arm bend.
        const step = taper ? maxHalf * 1.5 : c.arms.length >= 3 ? Math.min(0.45, a.len * 0.15) : Math.min(0.9, a.len * 0.2)
        if (step > 0.25) {
          const s = sampleAlongPolyline(taper ? chainArm(a, step).pts : a.pts, step)
          cornerPts.push({ x: s.x + s.dz * hL, z: s.z - s.dx * hL, y: armY(a, step, 1) }, { x: s.x - s.dz * hR, z: s.z + s.dx * hR, y: armY(a, step, -1) })
        }
      }
      // On a flat ground abutment seam, follow ground cross-slope 2.5 cm underneath so flat deck height never clips white stripes;
      // on a steep side-slope where the landing highway itself sits on a retaining wall, keep `clusterDeckY` so the apron never dives down the wall!
      const hull = convexHullXZ(cornerPts)
      const onRetainedSlope = clusterDeckY != null && hull.some((p) => {
        const g = ground(p.x, p.z)
        return Number.isFinite(g) && clusterDeckY - g >= STREET_WALL_FROM_M
      })
      const isAbutmentSeam = collinearSeam && c.arms.some((a) => !a.road.bridge) && !onRetainedSlope
      const armEntries = c.arms.map((a) => ({ x: a.pts[0].x, z: a.pts[0].z, dx: a.dx, dz: a.dz }))
      yield* emitApronPolygon(acc, hull, minCls, maxHalf, collinearSeam ? -0.025 : -0.005, ground, anchor, dryM, isAbutmentSeam ? null : clusterDeckY, collinearSeam, armEntries, layout?.junctionFillM(c.arms), c.arms.find((a) => a.road.wallColour !== undefined)?.road.wallColour, layout, r => layStreet(r, world, ground, dryM, river, layout), laySteps)
    }
  }

  // 4. Bridge short collinear motorway/trunk gaps (<= MOTORWAY_GAP_MAX_M) caused by OSM < MIN_M splits.
  const bridged = new Set<number>()
  for (let i = 0; i < openMotorwayEnds.length; i++) {
    if (bridged.has(i)) continue
    const a = openMotorwayEnds[i].arm
    const pa = a.pts[0]
    let bestJ = -1, bestDist = MOTORWAY_GAP_MAX_M
    for (let j = i + 1; j < openMotorwayEnds.length; j++) {
      if (bridged.has(j)) continue
      const b = openMotorwayEnds[j].arm
      if (b.road === a.road || b.road.cls !== a.road.cls) continue
      const pb = b.pts[0]
      const dx = pb.x - pa.x, dz = pb.z - pa.z, dist = Math.hypot(dx, dz)
      if (dist <= JUNCTION_CLUSTER_M || dist > bestDist) continue
      const ux = dx / dist, uz = dz / dist
      // Outward arm directions point AWAY from the gap, so -dirA and -dirB should face across the gap.
      if (-(a.dx * ux + a.dz * uz) < 0.88 || (b.dx * ux + b.dz * uz) < 0.88) continue
      // Lateral misalignment between the two centerlines must be small.
      const lat = Math.abs(dx * -a.dz + dz * a.dx)
      if (lat > 2.5) continue
      bestDist = dist
      bestJ = j
    }
    if (bestJ >= 0) {
      bridged.add(i)
      bridged.add(bestJ)
      const b = openMotorwayEnds[bestJ].arm
      const midPast = (a.past + b.past) * 0.5
      if (!owned(midPast)) continue
      const pa0 = a.pts[0], pb0 = b.pts[0]
      const steps = Math.max(2, Math.ceil(bestDist / 4))
      const leftPts: { x: number; z: number }[] = []
      const rightPts: { x: number; z: number }[] = []
      const dx = pb0.x - pa0.x, dz = pb0.z - pa0.z, n = Math.hypot(dx, dz) || 1
      const lx = dz / n, lz = -dx / n
      for (let k = 0; k <= steps; k++) {
        const t = k / steps
        const cx = pa0.x + dx * t, cz = pa0.z + dz * t
        const h = a.road.halfM + (b.road.halfM - a.road.halfM) * t
        leftPts.push({ x: cx + lx * h, z: cz + lz * h })
        rightPts.push({ x: cx - lx * h, z: cz - lz * h })
      }
      emitStripBetween(acc, leftPts, rightPts, a.road.cls, Math.max(a.road.halfM, b.road.halfM), -0.002, ground, anchor, dryM)
    }
  }

  // 5. T-junction / near-road snap: extend single unmatched paved road endpoints that stop just shy of a crossing carriageway.
  const bridgedArms = new Set<RoadArm>()
  for (const idx of bridged) bridgedArms.add(openMotorwayEnds[idx].arm)
  for (const c of clusters) {
    if (c.arms.length !== 1 || !owned(c.past)) continue
    yield
    const arm = c.arms[0]
    if (bridgedArms.has(arm)) continue
    const p = arm.pts[0]
    // Direction extending forward past the stub end is (-arm.dx, -arm.dz).
    const fx = -arm.dx, fz = -arm.dz
    let bestTarget: { x: number; z: number; cls: number; halfM: number; road: TownRoad; dist: number } | null = null
    let bestD = Infinity
    for (const other of paved) {
      if (other.road === arm.road) continue
      // Never T-snap a loose stub across grass onto a limited-access motorway/trunk or across mismatched bridge/ground levels.
      if (other.road.cls <= 1) continue
      if (Boolean(arm.road.bridge) !== Boolean(other.road.bridge)) continue
      const maxReach = other.road.halfM + 4.8
      if (p.x < other.minX - maxReach || p.x > other.maxX + maxReach || p.z < other.minZ - maxReach || p.z > other.maxZ + maxReach) continue
      const yArm = layout?.deckAt(arm.road, arm.atEnd ? arm.len : 0) ?? ground(p.x, p.z)
      let accDist = 0
      for (let k = 0; k + 1 < other.pts.length; k++) {
        const a = other.pts[k], b = other.pts[k + 1]
        const abx = b.x - a.x, abz = b.z - a.z, len2 = abx * abx + abz * abz
        const abLen = Math.sqrt(len2)
        if (len2 < 0.25) { accDist += abLen; continue }
        const t = Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.z - a.z) * abz) / len2))
        const qx = a.x + abx * t, qz = a.z + abz * t
        const dx = qx - p.x, dz = qz - p.z, d = Math.hypot(dx, dz)
        if (d < 0.3 || d > maxReach || d >= bestD) { accDist += abLen; continue }
        // Target must lie generally ahead of the stub end (not behind or sideways onto a parallel carriageway).
        if ((dx * fx + dz * fz) / d < 0.65) { accDist += abLen; continue }
        const yOther = ground(qx, qz)
        if (Number.isFinite(yArm) && Number.isFinite(yOther) && Math.abs(yArm - yOther) > 1.8) { accDist += abLen; continue }
        const parallel = Math.abs((fx * abx + fz * abz) / abLen) > 0.88
        if (parallel && arm.road.cls === other.road.cls && arm.road.cls <= 1) { accDist += abLen; continue }
        bestD = d
        bestTarget = { x: qx, z: qz, cls: other.road.cls, halfM: other.road.halfM, road: other.road, dist: accDist + abLen * t }
        accDist += abLen
      }
    }
    if (bestTarget) {
      const dx = bestTarget.x - p.x, dz = bestTarget.z - p.z, n = Math.hypot(dx, dz) || 1
      const lx = dz / n, lz = -dx / n
      const h0 = arm.road.halfM, h1 = Math.min(arm.road.halfM * 1.35, Math.max(arm.road.halfM, bestTarget.halfM))
      const laidArm = layout?.laid.get(arm.road)
      const laidOther = layout?.laid.get(bestTarget.road)
      const y0 = laidArm ? laidY(laidArm, arm.atEnd ? arm.len : 0) : null
      const y1 = laidOther ? laidY(laidOther, bestTarget.dist) : null
      const yStart = y0 ?? y1
      const yEnd = y1 ?? y0
      emitStripBetween(
        acc,
        [{ x: p.x + lx * h0, z: p.z + lz * h0, y: yStart }, { x: bestTarget.x + lx * h1, z: bestTarget.z + lz * h1, y: yEnd }],
        [{ x: p.x - lx * h0, z: p.z - lz * h0, y: yStart }, { x: bestTarget.x - lx * h1, z: bestTarget.z - lz * h1, y: yEnd }],
        Math.min(arm.road.cls, bestTarget.cls),
        Math.max(h0, h1),
        -0.005,
        ground,
        anchor,
        dryM
      )
    }
  }
}

/** Underside soffit quad of an elevated bridge deck segment. */
function deckSoffit(acc: Acc, a0: number, a1: number, b1: number, b0: number): void {
  const at = (i: number) => acc.pos.slice(3 * i, 3 * i + 3)
  const v = [a0, a1, b1, b0].map((idx) => {
    const c = at(idx)
    return pushVert(acc, c[0], c[1] - DECK_THICK_M, c[2], 0, -1, 0, SOFFIT_COLOUR, SURF_PLAIN)
  })
  orientTri(acc, v[0], v[1], v[2], [0, -1, 0])
  orientTri(acc, v[0], v[2], v[3], [0, -1, 0])
}

/** Edge girder beam and 3D concrete parapet wall beside an elevated bridge deck from vertex `a` to `b`. `across` lies on the opposite edge. */
function deckSide(acc: Acc, a: number, b: number, across: number, girderOnly = false): void {
  const at = (i: number) => acc.pos.slice(3 * i, 3 * i + 3), p = at(a), q = at(b), o = at(across), n = Math.hypot(p[0] - o[0], p[2] - o[2]) || 1
  const ox = (p[0] - o[0]) / n, oz = (p[2] - o[2]) / n
  const topH = girderOnly ? 0.02 : PARAPET_M
  // Outer girder fascia (+ parapet wall when no profiled Jersey barrier owns the edge).
  const outer = [[p, -DECK_THICK_M], [q, -DECK_THICK_M], [q, topH], [p, topH]].map(([c, up]) =>
    pushVert(acc, (c as number[])[0], (c as number[])[1] + (up as number), (c as number[])[2], ox, 0, oz, DECK_COLOUR, EDGE_CONCRETE_CODE)
  )
  orientTri(acc, outer[0], outer[1], outer[2], [ox, 0, oz])
  orientTri(acc, outer[0], outer[2], outer[3], [ox, 0, oz])
  if (girderOnly) return
  // Parapet top cap (PARAPET_THICK_M wide inward).
  const cap = [
    pushVert(acc, p[0], p[1] + PARAPET_M, p[2], 0, 1, 0, DECK_CAP_COLOUR, SURF_PLAIN),
    pushVert(acc, q[0], q[1] + PARAPET_M, q[2], 0, 1, 0, DECK_CAP_COLOUR, SURF_PLAIN),
    pushVert(acc, q[0] - ox * PARAPET_THICK_M, q[1] + PARAPET_M, q[2] - oz * PARAPET_THICK_M, 0, 1, 0, DECK_CAP_COLOUR, SURF_PLAIN),
    pushVert(acc, p[0] - ox * PARAPET_THICK_M, p[1] + PARAPET_M, p[2] - oz * PARAPET_THICK_M, 0, 1, 0, DECK_CAP_COLOUR, SURF_PLAIN)
  ]
  upTri(acc, cap[0], cap[1], cap[2])
  upTri(acc, cap[0], cap[2], cap[3])
  // Inner parapet face facing the traffic lane.
  const inner = [[p, 0], [q, 0], [q, PARAPET_M], [p, PARAPET_M]].map(([c, up]) =>
    pushVert(acc, (c as number[])[0] - ox * PARAPET_THICK_M, (c as number[])[1] + (up as number), (c as number[])[2] - oz * PARAPET_THICK_M, -ox, 0, -oz, DECK_COLOUR, SURF_PLAIN)
  )
  orientTri(acc, inner[0], inner[1], inner[2], [-ox, 0, -oz])
  orientTri(acc, inner[0], inner[2], inner[3], [-ox, 0, -oz])
}

/** Emits a solid rectangular concrete prism (bridge abutment or pier column). */
function emitBox(acc: Acc, ring: readonly { x: number; z: number }[], y0: number, y1: number, colour: [number, number, number], code: number): void {
  if (y1 <= y0 + 0.05) return
  for (let i = 0; i < 4; i++) {
    const a = ring[i], b = ring[(i + 1) % 4]
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1
    const nx = (b.z - a.z) / len, nz = -(b.x - a.x) / len
    const v = [
      pushVert(acc, a.x, y0, a.z, nx, 0, nz, colour, code),
      pushVert(acc, b.x, y0, b.z, nx, 0, nz, colour, code),
      pushVert(acc, b.x, y1, b.z, nx, 0, nz, colour, code),
      pushVert(acc, a.x, y1, a.z, nx, 0, nz, colour, code)
    ]
    orientTri(acc, v[0], v[1], v[2], [nx, 0, nz])
    orientTri(acc, v[0], v[2], v[3], [nx, 0, nz])
  }
}

function abutmentWorldRing(
  s: { x: number; z: number; ux: number; uz: number; lx: number; lz: number; halfL: number; halfR: number },
  intoEmbankmentDir: -1 | 1
) {
  // Embed 4.2 m back into the embankment/rock-cut slope and keep front flush so no wing corner slices proud.
  const tFront = -intoEmbankmentDir * 0.1
  const tBack = intoEmbankmentDir * 4.2
  return [
    { x: s.x + s.ux * tFront + s.lx * s.halfL, z: s.z + s.uz * tFront + s.lz * s.halfL },
    { x: s.x + s.ux * tBack + s.lx * s.halfL, z: s.z + s.uz * tBack + s.lz * s.halfL },
    { x: s.x + s.ux * tBack - s.lx * s.halfR, z: s.z + s.uz * tBack - s.lz * s.halfR },
    { x: s.x + s.ux * tFront - s.lx * s.halfR, z: s.z + s.uz * tFront - s.lz * s.halfR }
  ]
}

function emitAbutment(
  acc: Acc,
  s: { x: number; z: number; ux: number; uz: number; lx: number; lz: number; halfL: number; halfR: number; left: number; right: number },
  intoEmbankmentDir: -1 | 1,
  ground: (x: number, z: number) => number,
  anchor: { x: number; y: number; z: number }
): void {
  const deckY = (s.left + s.right) * 0.5
  const worldRing = abutmentWorldRing(s, intoEmbankmentDir)
  // Sample centerline, shoulders, AND all 4 abutment box corners (+ front midpoint) so steep V-notch slopes never leave a floating bottom edge.
  const gSamples = [
    ground(s.x, s.z),
    ground(s.x + s.lx * s.halfL, s.z + s.lz * s.halfL),
    ground(s.x - s.lx * s.halfR, s.z - s.lz * s.halfR),
    ...worldRing.map((p) => ground(p.x, p.z)),
    ground((worldRing[0].x + worldRing[3].x) * 0.5, (worldRing[0].z + worldRing[3].z) * 0.5)
  ].filter(Number.isFinite)
  if (!gSamples.length) return
  const lowG = Math.min(...gSamples)
  if (deckY - lowG < 0.35) return
  const ring = worldRing.map((p) => ({ x: p.x - anchor.x, z: p.z - anchor.z }))
  emitBox(acc, ring, lowG - 2.2 - anchor.y, deckY - 0.15 - anchor.y, PIER_COLOUR, EDGE_CONCRETE_CODE)
}

export const PORTAL_NEAR_M = 5
const PORTAL_HIGH_M = 5.4
const PORTAL_DEEP_M = 6
/** Below the road the mouth goes down to the land, but no deeper than this: at the end of a deck it hangs in the rock. */
const PORTAL_FOOT_M = 3
/** On a slope the mouth stands on a base down to the land, on a high viaduct it hangs with the deck. */
const PORTAL_BASE_M = 10
const PORTAL_WALL_M = 1.1
const PORTAL_DARK = rgb(0x101112)

/** The concrete mouth of a motorway tunnel at a road sample. `into` is the way into the hill along the road. */
export function emitPortal(acc: Acc, s: { x: number; z: number; ux: number; uz: number; lx: number; lz: number; halfL: number; halfR: number; left: number; right: number }, into: -1 | 1, ground: (x: number, z: number) => number, anchor: { x: number; y: number; z: number }): void {
  const at = (along: number, off: number) => ({ x: s.x + s.ux * along * into + s.lx * off, z: s.z + s.uz * along * into + s.lz * off })
  const left = s.halfL + 0.7, right = -s.halfR - 0.7, road = Math.max(s.left, s.right) - anchor.y
  const land = [at(-1, left + 1), at(-1, right - 1), at(PORTAL_DEEP_M, left), at(PORTAL_DEEP_M, right)].map((p) => ground(p.x, p.z)).filter(Number.isFinite)
  const foot = Math.min(...land, s.left, s.right) - anchor.y - 1, low = road - foot < PORTAL_BASE_M ? foot : road - PORTAL_FOOT_M
  const box = (a0: number, a1: number, b0: number, b1: number, y0: number, y1: number, colour: [number, number, number], code: number) => {
    const ring = [at(a0, b0), at(a1, b0), at(a1, b1), at(a0, b1)].map((p) => ({ x: p.x - anchor.x, z: p.z - anchor.z }))
    emitBox(acc, ring, y0, y1, colour, code)
    const v = ring.map((p) => pushVert(acc, p.x, y1, p.z, 0, 1, 0, colour, SURF_PLAIN))
    upTri(acc, v[0], v[1], v[2])
    upTri(acc, v[0], v[2], v[3])
  }
  const top = road + PORTAL_HIGH_M
  box(0.3, PORTAL_DEEP_M, right - PORTAL_WALL_M, left + PORTAL_WALL_M, low, top + 0.9, PIER_COLOUR, EDGE_CONCRETE_CODE)
  box(0.2, 0.5, right, left, road - 0.4, top, PORTAL_DARK, SURF_PLAIN)
  box(-1.2, 0.35, left, left + PORTAL_WALL_M, low, top + 1.3, DECK_COLOUR, EDGE_CONCRETE_CODE)
  box(-1.2, 0.35, right - PORTAL_WALL_M, right, low, top + 1.3, DECK_COLOUR, EDGE_CONCRETE_CODE)
  box(-1.2, 0.35, right, left, top, top + 1.3, DECK_COLOUR, EDGE_CONCRETE_CODE)
}

function emitBridgePiers(
  acc: Acc,
  s: { x: number; z: number; ux: number; uz: number; lx: number; lz: number; halfL: number; halfR: number; left: number; right: number },
  ground: (x: number, z: number) => number,
  anchor: { x: number; y: number; z: number },
  upperRiseM?: number
): void {
  const deckY = (s.left + s.right) * 0.5
  const soffitY = deckY - DECK_THICK_M - anchor.y
  const rectRing = (cx: number, cz: number, hAlong: number, hAcross: number) => [
    { x: cx - s.ux * hAlong + s.lx * hAcross - anchor.x, z: cz - s.uz * hAlong + s.lz * hAcross - anchor.z },
    { x: cx + s.ux * hAlong + s.lx * hAcross - anchor.x, z: cz + s.uz * hAlong + s.lz * hAcross - anchor.z },
    { x: cx + s.ux * hAlong - s.lx * hAcross - anchor.x, z: cz + s.uz * hAlong - s.lz * hAcross - anchor.z },
    { x: cx - s.ux * hAlong - s.lx * hAcross - anchor.x, z: cz - s.uz * hAlong - s.lz * hAcross - anchor.z }
  ]
  const emitCappedBox = (ring: readonly { x: number; z: number }[], y0: number, y1: number, colour: [number, number, number], code: number, topCap = true, botCap = false) => {
    emitBox(acc, ring, y0, y1, colour, code)
    if (topCap && y1 > y0 + 0.05) {
      const vt = ring.map((p) => pushVert(acc, p.x, y1, p.z, 0, 1, 0, colour, SURF_PLAIN))
      upTri(acc, vt[0], vt[1], vt[2])
      upTri(acc, vt[0], vt[2], vt[3])
    }
    if (botCap && y1 > y0 + 0.05) {
      const vb = ring.map((p) => pushVert(acc, p.x, y0, p.z, 0, -1, 0, SOFFIT_COLOUR, SURF_PLAIN))
      orientTri(acc, vb[0], vb[2], vb[1], [0, -1, 0])
      orientTri(acc, vb[0], vb[3], vb[2], [0, -1, 0])
    }
  }
  if (upperRiseM) {
    const bearing = soffitY, top = bearing + upperRiseM
    const steel = (a: number, b: number, bottom: number, high: number) => {
      const ring = [[-0.55, a], [0.55, a], [0.55, b], [-0.55, b]].map(([d, off]) => ({
        x: s.x + s.ux * d + s.lx * off - anchor.x, z: s.z + s.uz * d + s.lz * off - anchor.z
      }))
      emitCappedBox(ring, bottom, high, SOFFIT_COLOUR, EDGE_RIB_CODE, true, true)
    }
    steel(-s.halfR - 0.55, -s.halfR - 0.05, bearing, top)
    steel(s.halfL + 0.05, s.halfL + 0.55, bearing, top)
    for (const h of [bearing, top]) steel(-s.halfR - 0.6, s.halfL + 0.6, h - 0.4, h + 0.1)
  }
  const wideSpan = s.halfL + s.halfR >= 7
  const offsets = wideSpan ? [s.halfL - 1.5, -(s.halfR - 1.5)] : [0]
  const halfAlong = wideSpan ? 0.75 : 0.8
  const halfAcross = wideSpan ? 0.85 : 0.95
  const capH = 0.72
  let anyPlaced = false
  let minCapBot = Infinity
  for (const off of offsets) {
    const cx = s.x + s.lx * off, cz = s.z + s.lz * off
    const gy = ground(cx, cz)
    if (!Number.isFinite(gy) || deckY - DECK_THICK_M - gy < 1.0) continue
    anyPlaced = true
    const y0 = gy - 1.8 - anchor.y
    const spanH = soffitY - y0
    const localCapH = Math.min(capH, spanH * 0.28)
    // Extend footing collar ~0.45 m above terrain grade while keeping the base embedded 1.8 m below.
    const localFootH = Math.min(2.25, spanH * 0.34)
    const shaftTop = soffitY - localCapH + 0.08
    minCapBot = Math.min(minCapBot, soffitY - localCapH)
    // Stepped footing collar firmly embedded below terrain/waterbed.
    if (localFootH >= 0.4) {
      emitCappedBox(rectRing(cx, cz, halfAlong + 0.34, halfAcross + 0.34), y0, y0 + localFootH, PIER_COLOUR, EDGE_CONCRETE_CODE, true, false)
    }
    // Solid proportioned pier shaft.
    emitCappedBox(rectRing(cx, cz, halfAlong, halfAcross), y0 + localFootH - 0.05, shaftTop, PIER_COLOUR, EDGE_CONCRETE_CODE, false, false)
  }
  // Continuous pier cap / hammerhead bent beam seated directly under the deck soffit.
  if (anyPlaced && Number.isFinite(minCapBot)) {
    const capAlong = halfAlong + 0.24
    const capLeft = s.halfL - 0.35
    const capRight = s.halfR - 0.35
    const midOff = (capLeft - capRight) * 0.5
    const capAcross = Math.max(halfAcross + 0.4, (capLeft + capRight) * 0.5)
    const cx = s.x + s.lx * midOff, cz = s.z + s.lz * midOff
    emitCappedBox(rectRing(cx, cz, capAlong, capAcross), minCapBot, soffitY + 0.14, DECK_COLOUR, EDGE_CONCRETE_CODE, true, true)
  }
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

/**
 * Extracts drawn paved road centerline segments near the railway corridor so trackside fences
 * can skip road pavement without clipping elevated viaducts overhead.
 */
export function* roadFenceSteps(
  roads: readonly TownRoad[],
  from: number,
  world: (past: number, lateralM: number) => { x: number; z: number },
  ground: (x: number, z: number) => number,
  layout: RoadTileLayout,
  maxLateralM = 28
): Steps<RoadClearanceSegment[]> {
  const out: RoadClearanceSegment[] = []
  for (const [n, road] of roads.entries()) {
    if (n % ROADS_PER_STEP === 0) yield
    if (road.from < from || road.halfM < 1.5 || road.cls === 8 || layout.isDeadEndService(road)) continue
    const bp = layout.bridges.get(road)
    let along = 0, q = world(road.points[0][0], road.points[0][1])
    for (let i = 1; i < road.points.length; i++) {
      const a = road.points[i - 1], b = road.points[i], p = q
      q = world(b[0], b[1])
      const segLen = Math.hypot(q.x - p.x, q.z - p.z)
      if (Math.min(Math.abs(a[1]), Math.abs(b[1])) <= maxLateralM && segLen > 1e-3) {
        const yA = bp ? evalBridgeProfile(bp, along) : ground(p.x, p.z)
        const yB = bp ? evalBridgeProfile(bp, along + segLen) : ground(q.x, q.z)
        if (yA !== null && yB !== null && Number.isFinite(yA) && Number.isFinite(yB)) {
          out.push({ ax: p.x, az: p.z, bx: q.x, bz: q.z, yA, yB, halfM: road.halfM })
        }
      }
      along += segLen
    }
  }
  return out
}

import { junctionPaintGaps, box, orientTri, pushSkirtVert, pushVert, rgb, ROAD_MARK_CODE, ROAD_ZEBRA_CODE, SURF_PLAIN, type Acc, type StationKitData } from './StationKitGeometry'
import { cutHole } from './groundCut'
import { buildPikeEdge, pikeEdge, southBayCut, southBayFacing } from '../boston/SouthBayCut'
import { levelAt, type LevelGround } from './levelGround'

/**
 * A road interchange at its surveyed levels (tools/station-refs/roadlevels.py): decks on piers, roads in cuttings, tunnel mouths and
 * the land between them. The pack bake calls it, so the game loads finished meshes. Heights are metres over the rail of the stop.
 */
export interface RoadLevels {
  id: string
  attribution: string
  /** Pitch of the piers. */
  pierM: number
  ground: { v: number[]; t: number[]; k: string }
  /** [class, 1 one-way + 2 bridge + 4 a street under the bridges that is drawn elsewhere + 8 footway, half width, along, left, height, ...] */
  roads: number[][]
  /** [along, left, degrees into the tunnel, half width, road, land over the tunnel] */
  mouths: number[][]
  /** Retaining walls [along, left, foot, top, along and left of the way to the high side, ...], then 1 for a wall that ends above the land behind it. */
  walls: number[][]
  /** Roofs over a covered line [along, left, unit way to its left, rail, top of the roof, 1 if the left side is open, 1 if the right side is, ...]. */
  covers: number[][]
}

/** Height of the land over the rail of the stop at `[along, left]`, null where nothing tells it. */
export type LandHeight = (a: number, l: number) => number | null

export interface LevelFrame { fx: number; fz: number; lx: number; lz: number }

const LAND = [0x8b8778, 0x707a4e, 0x5b5c5e, 0x7f786d].map(rgb)
const CONCRETE = rgb(0x938f86)
const CONCRETE_CAP = rgb(0xa39f95)
const PIER = rgb(0x88847c)
const SOFFIT = rgb(0x63625e)
const SOFFIT_STEEL = rgb(0x4b5356)
const GIRDER_STEEL = rgb(0x4c5d63)
const GIRDER_CONCRETE = rgb(0x7c7870)
const DARK = rgb(0x121315)

const SLAB_M = 0.5
const GIRDER_M = 1.55
const GIRDER_INSET_M = 1.2
const PARAPET_M = 1.05
const PARAPET_THICK_M = 0.32
/** The girder gets thinner before it takes room from the train or from the road below. */
const TRAIN_CLEAR_M = 6.1
const ROAD_CLEAR_M = 4.6
const STRADDLE_RAIL_CLEAR_M = TRAIN_CLEAR_M
const STRADDLE_EDGE_CLEAR_M = 0.8
const STRADDLE_COL_HU = 0.88
const STRADDLE_COL_HV = 0.85
const STRADDLE_CAP_HU = 1.05
const STRADDLE_MAX_HALF_M = 28
/** A beam sticks out of the deck no more than this, unless the span without it is longer than a steel girder carries. */
const STRADDLE_OUT_M = 2.5
const GIRDER_SPAN_M = 45
const SKEW_LEAST = 0.35
/** Service roads. Ends at the height of the plain are the edge of the survey. */
const YARD_CLASS = 6
const YARD_LEAST_Y = 0.5
const YARD_LEAST_M = 15
const YARD_TURN_M = 8
const SKEW_PITCH_M = 5
const SKEW_COL_M = 0.45
const TRACK_HALF_M = 3.7
/** Two road edges this close in height are one surface: no parapet between them. */
const SAME_SURFACE_M = 1.1
/** Narrow parallel gaps between highway-class elevated decks are sealed flush with no double parapets. */
const PARALLEL_SLIT_MAX_M = 1.55
const BIT_M = 1
const SHORT_EDGE_M = 14
/** Two roads that meet at more than this angle (sine) have a junction there: the parapet stays open. */
const JUNCTION_SIN = 0.5
/** Paint repeats every 9 m, and the baked distance along a road holds 655 m. */
const PAINT_RESET_M = 540
const CELL_M = 24
const DECK_PART_M = 12
const MOUTH_CLEAR_M = 5
const BORE_BAY_M = 4
const BORE_MOST_M = 36
const BORE_FADE_M = 9
const BORE_TILE = rgb(0xa9a698)
const BORE_ROAD = rgb(0x4a4b4c)
const BORE_LAMP = rgb(0xe9dcb8)
const WALL_HALF_M = 0.3
const WALL_CAP_M = 0.7
const VERGE_M = 2.6
/** The land shader puts its dark grain on level ground only. */
const STEEP_SHADE = 0.45
/** Walls of a cover beside the line, as in roadlevels.py. */
const COVER_LEFT_M = 3.9
const COVER_RIGHT_M = 8.2
const COVER_WALL_M = 0.6
const COVER_SLAB_M = 0.45
const ARCADE_SILL_M = 1.7
const ARCADE_BEAM_M = 1.5
const ARCADE_PITCH_M = 4

type P3 = [number, number, number]
export interface Road { cls: number; oneway: boolean; bridge: boolean; lower?: boolean; foot?: boolean; half: number; pts: P3[]; side: [number, number][]; run: number[] }
interface Cover { road: Road; segment: number; y: number; off: number; ua: number; ul: number }

/**
 * Clamp abrupt LiDAR edge drops and unphysical upward/downward grade spikes across bridge and approach segments
 * while keeping shared road junctions flush. Non-bridge endpoints remain strictly pinned so bridge-to-street joins
 * stay continuous; bridge-only junctions synchronize to the max incident elevation so under-bridge clearances never shrink.
 */
export function clampBridgeElevations(roads: Road[]): void {
  const endKey = (p: P3) => `${Math.round(p[0] * 5)},${Math.round(p[1] * 5)}`
  const endpointGroups = new Map<string, { road: Road; idx: number }[]>()
  for (const r of roads) {
    if (!r.pts.length) continue
    for (const idx of [0, r.pts.length - 1]) {
      const k = endKey(r.pts[idx])
      let list = endpointGroups.get(k)
      if (!list) endpointGroups.set(k, (list = []))
      list.push({ road: r, idx })
    }
  }
  const bridgeEndKeys = new Set<string>()
  // Equalize tiny (< 1.0 m) bridge-to-bridge endpoint mismatches (e.g. LiDAR edge-drop outliers at deck seams).
  const pinnedKeys = new Set<string>()
  for (const [k, list] of endpointGroups) {
    if (list.some((e) => e.road.bridge)) bridgeEndKeys.add(k)
    if (list.some((e) => !e.road.bridge)) {
      pinnedKeys.add(k)
      continue
    }
    if (list.length > 1) {
      let lo = Infinity, hi = -Infinity
      for (const e of list) {
        const y = e.road.pts[e.idx][2]
        if (y < lo) lo = y
        if (y > hi) hi = y
      }
      if (hi - lo > 0.05 && hi - lo < 1.0) {
        for (const e of list) e.road.pts[e.idx][2] = hi
      }
    }
  }
  const isPinned = (r: Road, i: number) => {
    if (i !== 0 && i !== r.pts.length - 1) return false
    const k = endKey(r.pts[i])
    return pinnedKeys.has(k) || (endpointGroups.get(k)?.length ?? 0) <= 1
  }
  const isBridgeOrApproach = (r: Road) =>
    r.bridge || (r.pts.length >= 2 && (bridgeEndKeys.has(endKey(r.pts[0])) || bridgeEndKeys.has(endKey(r.pts[r.pts.length - 1]))))
  const maxGradeOf = (r: Road) => (r.cls <= 1 ? 0.08 : r.cls <= 7 ? 0.10 : 0.14)

  // First pass: clamp isolated single-vertex upward AND downward LiDAR spikes on all bridge & approach segments
  // before directional sweeps so upward outliers get pulled down instead of lifting neighboring vertices.
  for (let spikePass = 0; spikePass < 3; spikePass++) {
    for (const r of roads) {
      if (!isBridgeOrApproach(r) || r.pts.length < 3) continue
      const maxGrade = maxGradeOf(r)
      for (let i = 1; i + 1 < r.pts.length; i++) {
        const dPrev = r.run[i] - r.run[i - 1]
        const dNext = r.run[i + 1] - r.run[i]
        if (dPrev <= 0.05 || dNext <= 0.05) continue
        const yPrev = r.pts[i - 1][2], yNext = r.pts[i + 1][2], y = r.pts[i][2]
        const maxPrev = maxGrade * dPrev, maxNext = maxGrade * dNext
        if (y - yPrev > maxPrev && y - yNext > maxNext) {
          r.pts[i][2] = Math.min(yPrev + maxPrev, yNext + maxNext)
        } else if (yPrev - y > maxPrev && yNext - y > maxNext) {
          r.pts[i][2] = Math.max(yPrev - maxPrev, yNext - maxNext)
        }
      }
    }
  }

  for (let pass = 0; pass < 4; pass++) {
    for (const r of roads) {
      if (!isBridgeOrApproach(r) || r.pts.length < 3) continue
      const maxGrade = maxGradeOf(r)
      for (let i = 1; i < r.pts.length; i++) {
        if (isPinned(r, i)) continue
        const span = r.run[i] - r.run[i - 1]
        if (span <= 0.05) continue
        const maxRise = maxGrade * span
        if (r.pts[i - 1][2] - r.pts[i][2] > maxRise) r.pts[i][2] = r.pts[i - 1][2] - maxRise
      }
      for (let i = r.pts.length - 2; i >= 0; i--) {
        if (isPinned(r, i)) continue
        const span = r.run[i + 1] - r.run[i]
        if (span <= 0.05) continue
        const maxRise = maxGrade * span
        if (r.pts[i + 1][2] - r.pts[i][2] > maxRise) r.pts[i][2] = r.pts[i + 1][2] - maxRise
      }
    }
    // Keep bridge-only junctions synchronized at their highest incident elevation across passes.
    for (const [k, list] of endpointGroups) {
      if (pinnedKeys.has(k) || list.length < 2) continue
      let lo = Infinity, hi = -Infinity
      for (const e of list) {
        const y = e.road.pts[e.idx][2]
        if (y < lo) lo = y
        if (y > hi) hi = y
      }
      if (hi - lo > 0.01) {
        for (const e of list) e.road.pts[e.idx][2] = hi
      }
    }
  }
}

function decode(row: number[]): Road {
  const pts: P3[] = []
  for (let i = 3; i + 2 < row.length; i += 3) pts.push([row[i], row[i + 1], row[i + 2]])
  const run = [0]
  for (let i = 1; i < pts.length; i++) run.push(run[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
  const bridge = (row[1] & 2) > 0
  const side = pts.map((_, i): [number, number] => {
    const p = pts[Math.max(0, i - 1)], q = pts[Math.min(pts.length - 1, i + 1)], d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
    return [-(q[1] - p[1]) / d, (q[0] - p[0]) / d]
  })
  return { cls: row[0], oneway: (row[1] & 1) > 0, bridge, lower: (row[1] & 4) > 0, foot: (row[1] & 8) > 0, half: row[2], pts, side, run }
}

/** The roads with their edges. Two pieces of one street share the edge line where they meet, so no wedge opens in a bend. */
export function decodeRoads(rows: number[][]): Road[] {
  const roads = rows.map(decode)
  const ends = new Map<string, { road: Road; i: number; out: number }[]>()
  for (const road of roads) for (const i of [0, road.pts.length - 1]) {
    const [a, l] = road.pts[i], key = `${Math.round(a * 20)},${Math.round(l * 20)}`
    if (!ends.has(key)) ends.set(key, [])
    ends.get(key)!.push({ road, i, out: i ? 1 : -1 })
  }
  for (const pair of ends.values()) {
    if (pair.length !== 2 || pair[0].road.half !== pair[1].road.half) continue
    const [p, q] = pair, turn = p.out === q.out ? -1 : 1
    const u = p.road.side[p.i], v = q.road.side[q.i]
    const a = u[0] + v[0] * turn, l = u[1] + v[1] * turn, sq = a * a + l * l
    if (sq < 3) continue
    p.road.side[p.i] = [a * 2 / sq, l * 2 / sq]
    q.road.side[q.i] = [a * 2 * turn / sq, l * 2 * turn / sq]
  }
  return roads
}

/** A yard road that ends free gets a cross piece to turn on. A free piece too short to drive on goes away. */
function closeYardRoads(rows: number[][]): number[][] {
  const roads = rows.map(decode), out: number[][] = []
  const off = (a: number, l: number, r: Road) => Math.min(...r.pts.slice(1).map((q, i) => {
    const p = r.pts[i], da = q[0] - p[0], dl = q[1] - p[1], t = Math.max(0, Math.min(1, ((a - p[0]) * da + (l - p[1]) * dl) / (da * da + dl * dl || 1)))
    return Math.hypot(a - p[0] - da * t, l - p[1] - dl * t) - r.half
  }))
  for (const [k, r] of roads.entries()) {
    const free = r.cls < YARD_CLASS || r.bridge || r.lower ? [] : [0, r.pts.length - 1].filter((i) => r.pts[i][2] > YARD_LEAST_Y && !roads.some((o) => o !== r && off(r.pts[i][0], r.pts[i][1], o) < 2))
    if (free.length && r.run[r.run.length - 1] < YARD_LEAST_M) continue
    out.push(rows[k])
    for (const i of free) {
      const [a, l, y] = r.pts[i], p = r.pts[i ? i - 1 : 1], n = Math.hypot(a - p[0], l - p[1]), ua = (a - p[0]) / n, ul = (l - p[1]) / n
      const [ca, cl] = [a - ua * r.half, l - ul * r.half]
      out.push([r.cls, 0, r.half, ca - ul * YARD_TURN_M, cl + ua * YARD_TURN_M, y, ca, cl, y, ca + ul * YARD_TURN_M, cl - ua * YARD_TURN_M, y])
    }
  }
  return out
}

const bits = (r: Road, i: number) => Math.max(1, Math.ceil((r.run[i] - r.run[i - 1]) / BIT_M))

/** Roads over and under a point, with their height there and the distance outside their edge. */
function roadIndex(roads: Road[]): (a: number, l: number, reach: number) => Cover[] {
  const cells = new Map<string, Set<number>>(), key = (a: number, l: number) => `${Math.floor(a / CELL_M)},${Math.floor(l / CELL_M)}`
  const segs: [Road, number][] = []
  for (const r of roads) for (let i = 1; i < r.pts.length; i++) {
    const n = Math.ceil((r.run[i] - r.run[i - 1]) / 8) || 1, id = segs.push([r, i]) - 1
    for (let k = 0; k <= n; k++) for (const u of [-1, 0, 1]) for (const v of [-1, 0, 1]) {
      const at = key(r.pts[i - 1][0] + ((r.pts[i][0] - r.pts[i - 1][0]) * k) / n + u * CELL_M, r.pts[i - 1][1] + ((r.pts[i][1] - r.pts[i - 1][1]) * k) / n + v * CELL_M)
      if (!cells.has(at)) cells.set(at, new Set())
      cells.get(at)!.add(id)
    }
  }
  return (a, l, reach) => {
    const best = new Map<Road, Cover>()
    for (const id of cells.get(key(a, l)) ?? []) {
      const [road, i] = segs[id], p = road.pts[i - 1], q = road.pts[i], da = q[0] - p[0], dl = q[1] - p[1]
      const f = Math.min(1, Math.max(0, ((a - p[0]) * da + (l - p[1]) * dl) / (da * da + dl * dl || 1)))
      const off = Math.hypot(a - p[0] - da * f, l - p[1] - dl * f) - road.half
      if (off < reach && off < (best.get(road)?.off ?? Infinity)) best.set(road, { road, segment: i, y: p[2] + (q[2] - p[2]) * f, off, ua: da / (Math.hypot(da, dl) || 1), ul: dl / (Math.hypot(da, dl) || 1) })
    }
    return [...best.values()]
  }
}

export function* buildRoadLevels(data: RoadLevels, frame: LevelFrame, levels: LevelGround | LandHeight, tracks: readonly (readonly (readonly number[])[])[], acc: Acc, decks: Acc = acc, free: (x: number, z: number, deckY: number) => boolean = () => true): Generator<void, void, void> {
  const world = (a: number, l: number): [number, number] => [frame.fx * a + frame.lx * l, frame.fz * a + frame.lz * l]
  const landAt: LandHeight = typeof levels === 'function' ? levels : (a, l) => levelAt(levels, a, l)
  const boston = data.id === 'boston-south'
  if (boston) data = southBayCut(data, tracks)
  const roads = decodeRoads(closeYardRoads(data.roads))
  clampBridgeElevations(roads)
  const drawn = roadIndex(roads), rails = trackIndex(tracks)
  const bores = data.mouths.map((mouth) => boreOf(mouth, landAt, drawn, rails))
  const inBores = boreIndex(bores, roads)
  const over: typeof drawn = (a, l, reach) => { const all = drawn(a, l, reach); return [...all, ...inBores(a, l, reach).filter((c) => !all.some((o) => o.road === c.road))] }
  data = { ...data, ground: bores.reduce((mesh, { plot }) => plot ? cutHole(mesh, plot) : mesh, data.ground) }
  const meshGround = groundMeshIndex(data.ground)
  yield* land(data, world, acc)

  /** Depth of a bridge deck at `[a, l, y]`: thinned over rails, lower roads, or close ground to keep clearances. */
  const deckDepth = (r: Road, [a, l, y]: P3): number => {
    let d = SLAB_M + GIRDER_M
    for (const c of over(a, l, 6)) if (c.road !== r && c.y < y - 3) d = Math.min(d, y - c.y - ROAD_CLEAR_M)
    const rail = rails(a, l, Math.max(r.half, DECK_PART_M) + 4), ground = landAt(a, l)
    if (rail !== null) d = Math.min(d, y - rail - TRAIN_CLEAR_M)
    if (ground !== null) d = Math.min(d, y - ground - 0.2)
    return Math.max(0.35, d)
  }

  const quad = (p: P3[], n: [number, number, number], c: [number, number, number], target = acc) => {
    const at = p.map(([a, l, y]) => { const [x, z] = world(a, l); return pushSkirtVert(target, x, y, z, ...n, c) })
    orientTri(target, at[0], at[1], at[2], n)
    orientTri(target, at[0], at[2], at[3], n)
  }
  const normal = (a: number, l: number, up = 0): [number, number, number] => { const [x, z] = world(a, l); return [x, up, z] }

  // Precompute unified per-road bridge deck depths across the entire polyline and synchronize shared
  // bridge-only junction endpoints so adjacent segments never create soffit spikes or sky gaps (B02/B10).
  const roadEndKey = (p: P3) => `${Math.round(p[0] * 5)},${Math.round(p[1] * 5)}`
  const bridgeDepths = new Map<Road, number[]>()
  const junctionDepths = new Map<string, number>()
  for (const r of roads) {
    if (!r.bridge) continue
    const ds = r.pts.map((p) => deckDepth(r, p))
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 1; i < ds.length; i++) {
        const maxStep = Math.max(0.28, (r.run[i] - r.run[i - 1]) * 0.14)
        ds[i] = Math.max(ds[i - 1] - maxStep, Math.min(ds[i - 1] + maxStep, ds[i]))
      }
      for (let i = ds.length - 2; i >= 0; i--) {
        const maxStep = Math.max(0.28, (r.run[i + 1] - r.run[i]) * 0.14)
        ds[i] = Math.max(ds[i + 1] - maxStep, Math.min(ds[i + 1] + maxStep, ds[i]))
      }
    }
    bridgeDepths.set(r, ds)
    for (const idx of [0, r.pts.length - 1]) {
      const k = roadEndKey(r.pts[idx])
      junctionDepths.set(k, Math.min(junctionDepths.get(k) ?? Infinity, ds[idx]))
    }
  }
  for (const [r, ds] of bridgeDepths) {
    for (const idx of [0, r.pts.length - 1]) {
      const synced = junctionDepths.get(roadEndKey(r.pts[idx]))
      if (synced !== undefined && synced < ds[idx]) ds[idx] = synced
    }
  }

  const joined = new Set<Road>()
  const roadLift = (r: Road) => r.cls * 0.003 + (r.bridge ? 0.012 : 0)
  for (const r of roads) {
    yield
    const lift = roadLift(r)
    const barrier = !r.lower && (r.bridge || r.cls === 0)
    if (!barrier) continue
    const vDepths = bridgeDepths.get(r)
    const edges: Record<number, boolean[][]> = { [1]: openEdge(r, 1), [-1]: openEdge(r, -1) }

    for (let i = 1; i < r.pts.length; i++) {
      const p = r.pts[i - 1], q = r.pts[i], len = r.run[i] - r.run[i - 1], n = bits(r, i)
      const at = (k: number, off: number, up: number): P3 => {
        const f = k / n, sa = r.side[i - 1][0] * (1 - f) + r.side[i][0] * f, sl = r.side[i - 1][1] * (1 - f) + r.side[i][1] * f
        return [p[0] + (q[0] - p[0]) * f + sa * off, p[1] + (q[1] - p[1]) * f + sl * off, p[2] + (q[2] - p[2]) * f + up]
      }
      const along: [number, number] = [(q[0] - p[0]) / (len || 1), (q[1] - p[1]) / (len || 1)]
      const out = [-along[1], along[0]]
      for (const f of [1, -1]) {
        const open = (k: number) => edges[f][i][k]
        for (let k = 0; k < n;) {
          if (!open(k)) { k++; continue }
          let e = k + 1
          while (e < n && open(e)) e++
          const w = r.half * f, inner = (r.half - PARAPET_THICK_M) * f, low = r.bridge ? -SLAB_M : -0.2
          if (boston && f === -1 && r.cls === 0 && !r.bridge && pikeEdge(r.pts[0])) {
            buildPikeEdge(acc, quad, world, (t, inset, up) => at(k + (e - k) * t, w + inset, up),
              normal(-out[0], -out[1]), len * (e - k) / n)
            k = e
            continue
          }
          quad([at(k, w, low), at(e, w, low), at(e, w, PARAPET_M), at(k, w, PARAPET_M)], normal(out[0] * f, out[1] * f), CONCRETE)
          quad([at(k, inner, 0), at(e, inner, 0), at(e, inner, PARAPET_M), at(k, inner, PARAPET_M)], normal(-out[0] * f, -out[1] * f), CONCRETE)
          quad([at(k, inner, PARAPET_M), at(e, inner, PARAPET_M), at(e, w, PARAPET_M), at(k, w, PARAPET_M)], [0, 1, 0], CONCRETE_CAP)
          // Seal exposed parapet ends at width transitions and ramp openings (B02/B10).
          quad([at(k, inner, 0), at(k, w, 0), at(k, w, PARAPET_M), at(k, inner, PARAPET_M)], normal(-along[0], -along[1]), CONCRETE)
          quad([at(e, w, 0), at(e, inner, 0), at(e, inner, PARAPET_M), at(e, w, PARAPET_M)], normal(along[0], along[1]), CONCRETE)
          k = e
        }
        slitEdge(r, i, f, at(0, r.half * f, lift), at(n, r.half * f, lift))
      }
      if (!r.bridge) continue
      const parts = Math.max(1, Math.ceil(len / DECK_PART_M)), g = Math.max(1, r.half - GIRDER_INSET_M)
      const isSteelGirder = r.cls <= 1
      const girderCol = isSteelGirder ? GIRDER_STEEL : GIRDER_CONCRETE
      const soffitCol = isSteelGirder ? SOFFIT_STEEL : SOFFIT
      // Pin segment-boundary depths to the road-wide smoothed & junction-synced vertex depths (B02/B10).
      const dStart = vDepths![i - 1], dEnd = vDepths![i]
      const depths = Array.from({ length: parts + 1 }, (_, k) => {
        if (k === 0) return dStart
        if (k === parts) return dEnd
        return Math.min(dStart + (dEnd - dStart) * (k / parts), deckDepth(r, at((k * n) / parts, 0, 0)))
      })
      // Smooth interior part depths without moving pinned segment ends so no thin soffit spikes appear (B02/B10).
      const partStepM = len / parts
      const maxPartDelta = Math.max(0.25, partStepM * 0.14)
      for (let k = 1; k < parts; k++) {
        depths[k] = Math.max(depths[k - 1] - maxPartDelta, Math.min(depths[k - 1] + maxPartDelta, depths[k]))
      }
      for (let k = parts - 1; k >= 1; k--) {
        depths[k] = Math.max(depths[k + 1] - maxPartDelta, Math.min(depths[k + 1] + maxPartDelta, depths[k]))
      }
      for (let k = 0; k < parts; k++) {
        const a = (k * n) / parts, b = ((k + 1) * n) / parts
        const da = depths[k], db = depths[k + 1]
        const sA = Math.min(SLAB_M, da), sB = Math.min(SLAB_M, db)
        quad([at(a, r.half, -sA), at(a, -r.half, -sA), at(b, -r.half, -sB), at(b, r.half, -sB)], [0, -1, 0], soffitCol)
        if (Math.max(da, db) > SLAB_M + 0.05) {
          quad([at(a, g, -da), at(a, -g, -da), at(b, -g, -db), at(b, g, -db)], [0, -1, 0], girderCol)
          for (const f of [1, -1]) quad([at(a, g * f, -da), at(b, g * f, -db), at(b, g * f, -0.08), at(a, g * f, -0.08)], normal(out[0] * f, out[1] * f), girderCol)
        }
        // Close bridge slab & girder cross-section ends so adjacent width/depth changes never show sky gaps (B10).
        if (i === 1 && k === 0) {
          quad([at(a, r.half, -sA), at(a, -r.half, -sA), at(a, -r.half, 0), at(a, r.half, 0)], normal(-along[0], -along[1]), soffitCol)
          if (da > SLAB_M + 0.05) quad([at(a, g, -da), at(a, -g, -da), at(a, -g, -sA), at(a, g, -sA)], normal(-along[0], -along[1]), girderCol)
        }
        if (i === r.pts.length - 1 && k === parts - 1) {
          quad([at(b, -r.half, -sB), at(b, r.half, -sB), at(b, r.half, 0), at(b, -r.half, 0)], normal(along[0], along[1]), soffitCol)
          if (db > SLAB_M + 0.05) quad([at(b, -g, -db), at(b, g, -db), at(b, g, -sB), at(b, -g, -sB)], normal(along[0], along[1]), girderCol)
        }
      }
    }
    if (r.bridge) {
      piers(r)
      for (const i of [0, r.pts.length - 1]) abutment(r, i)
    }
  }

  const gaps = junctionPaintGaps(boston ? roads.filter(r => r.cls <= 4 && (!r.bridge || r.cls >= 2)) : [], r => r.half)
  // Keep a single pavement on the grade. At #117S the two receiving arms
  // meet under the viaduct, with different headings and slopes. Paint the
  // crosswalks in their own ribbons so a flat overlay cannot cut the slope.
  const atLanding = (r: Road, p: P3) => boston && r.cls === 2 && r.half === 8 && Math.hypot(p[0] + 815.1, p[1] - 129) < 0.1
  const landing = roads.find(r => atLanding(r, r.pts[0]))
  for (const r of roads) {
    if (r.lower) continue
    if (r.foot) { footway(r); continue }
    const lift = roadLift(r), surface = joined.has(r) ? decks : acc
    const half = Math.min(16, r.half)
    const bridgeArm = r === landing
    const streetArm = !r.bridge && atLanding(r, r.pts[r.pts.length - 1])
    const runs = gaps.get(r) ?? []
    if (boston && r.cls === 2 && Math.hypot(r.pts[0][0] + 816.33, r.pts[0][1] - 152.88) < 0.1 && r.half === 8) {
      runs.push([0, r.run.at(-1)!])
    }
    // Stop before the parapets, with a clear gap to the first lane dash.
    if (bridgeArm) runs.push([0, 16])
    const zebraStart = bridgeArm ? 3.7 : streetArm ? 0 : null
    const zebraEnd = zebraStart === null ? null : zebraStart + 3.2
    const boundaries = new Set([zebraStart, zebraEnd, ...runs.flat()])
    let base = 0
    for (let i = 1; i < r.pts.length; i++) {
      const start = r.run[i - 1], end = r.run[i]
      if (end <= start) continue
      const cuts = [start, end]
      for (const d of boundaries) if (d !== null && d > start && d < end) cuts.push(d)
      cuts.sort((a, b) => a - b)
      for (let k = 1; k < cuts.length; k++) {
        const mid = (cuts[k - 1] + cuts[k]) / 2
        const zebra = zebraStart !== null && zebraEnd !== null && mid >= zebraStart && mid < zebraEnd
        const plain = streetArm || (!r.bridge && atLanding(r, r.pts[0])) || runs.some(([a, b]) => mid >= a && mid < b)
        // Duplicate boundary rows when the paint changes. The baker zeros
        // junction spans, so interpolating into them pinches the lane lines.
        const row = (d: number) => {
          const f = (d - start) / (end - start)
          const mix = (a: number, b: number) => a + f * (b - a)
          const p = r.pts[i - 1], q = r.pts[i], u = r.side[i - 1]
          // Use the same end section across the skew join to close the inside wedge.
          const v = streetArm && d === r.run.at(-1) && landing ? landing.side[0] : r.side[i]
          const tint: P3 = [half / 16, r.oneway ? 1 : 0, plain && !zebra ? 1 : 0]
          return [1, -1].map(sign => {
            const [x, z] = world(mix(p[0], q[0]) + mix(u[0], v[0]) * r.half * sign, mix(p[1], q[1]) + mix(u[1], v[1]) * r.half * sign)
            return pushVert(surface, x, mix(p[2], q[2]) + lift, z, 0, 1, 0, tint,
              zebra ? ROAD_ZEBRA_CODE : ROAD_MARK_CODE + r.cls, half * sign, d - (zebra ? zebraStart : base))
          })
        }
        const a = row(cuts[k - 1]), b = row(cuts[k])
        orientTri(surface, a[0], a[1], b[1], [0, 1, 0])
        orientTri(surface, a[0], b[1], b[0], [0, 1, 0])
      }
      if (end - base >= PAINT_RESET_M) base += PAINT_RESET_M
    }
  }

  function footway(r: Road): void {
    for (let i = 1; i < r.pts.length; i++) {
      const at = (j: number, sign: number): P3 => [r.pts[j][0] + r.side[j][0] * r.half * sign, r.pts[j][1] + r.side[j][1] * r.half * sign, r.pts[j][2] + roadLift(r)]
      quad([at(i - 1, 1), at(i - 1, -1), at(i, -1), at(i, 1)], [0, 1, 0], CONCRETE_CAP)
    }
  }

  /** For each bit of each segment: does this edge need a parapet? Short changes are noise of two edges that touch. */
  function openEdge(r: Road, f: number): boolean[][] {
    const all: { open: boolean; junction: boolean; inside: boolean; len: number }[] = [], rows: number[][] = [[]]
    const reach = r.cls <= 1 ? PARALLEL_SLIT_MAX_M : 0.45
    const isBusApproach = boston && r.cls === 9 && r.half === 2.6
    // Bus floor diagonal west edge 3->4: [-66.13, -57.94] -> [-129.65, 23.95].
    const insideBusFloorEdge = (a: number, l: number) => {
      const aEdge = -129.65 + (l - 23.95) * (-66.13 - -129.65) / (-57.94 - 23.95)
      return l >= 10 && l <= 31 && a >= aEdge - 0.5
    }
    for (let i = 1; i < r.pts.length; i++) {
      const n = bits(r, i)
      rows.push(Array.from({ length: n }, (_, k) => {
        const u = (k + 0.5) / n
        const [a, l, y] = [0, 1, 2].map((c) => r.pts[i - 1][c] + (r.pts[i][c] - r.pts[i - 1][c]) * u)
        // Interpolate the segment side normal so curved ramps probe the actual deck edge (B02/B10/B11).
        const sa = r.side[i - 1][0] * (1 - u) + r.side[i][0] * u
        const sl = r.side[i - 1][1] * (1 - u) + r.side[i][1] * u
        const ea = a + sa * r.half * f, el = l + sl * r.half * f
        // Suppress dangling ramp parapet stubs where bus approaches enter the elevated bus floor slab.
        if (isBusApproach && insideBusFloorEdge(ea, el)) {
          return all.push({ open: false, junction: true, inside: true, len: (r.run[i] - r.run[i - 1]) / n }) - 1
        }
        const beside = over(ea, el, reach).filter((c) =>
          c.road !== r &&
          (Math.abs(c.y - y) < SAME_SURFACE_M || (r.cls <= 1 && c.road.cls <= 1 && c.off < 0.65 && Math.abs(c.y - y) < SAME_SURFACE_M + 0.45)) &&
          (c.off < 0.45 || (r.cls <= 1 && c.road.cls <= 1 && (c.road.bridge || c.road.cls === 0) && Math.abs(c.ua * sa + c.ul * sl) <= JUNCTION_SIN))
        )
        return all.push({
          open: !beside.length,
          junction: beside.some((c) => Math.abs(c.ua * sa + c.ul * sl) > JUNCTION_SIN),
          inside: beside.some((c) => c.off < -0.2),
          len: (r.run[i] - r.run[i - 1]) / n
        }) - 1
      }))
    }
    for (const want of [false, true]) for (let k = 0; k < all.length;) {
      let e = k, len = 0
      while (e < all.length && all[e].open === all[k].open) len += all[e++].len
      if (all[k].open === want && len < SHORT_EDGE_M && k > 0 && e < all.length && !all.slice(k, e).some((bit) => bit.junction || (want === false && bit.inside))) for (let m = k; m < e; m++) all[m].open = !want
      k = e
    }
    return rows.map((row) => row.map((k) => all[k].open))
  }

  // Join the actual offset polylines. A centreline distance minus half-width
  // misses curved edges by enough to tilt the whole face of a narrow slit.
  function slitEdge(r: Road, i: number, f: number, p: P3, q: P3): void {
    const da = q[0] - p[0], dl = q[1] - p[1], length = Math.hypot(da, dl)
    if (length < 0.01) return
    const na = -dl * f / length, nl = da * f / length
    const reach = r.cls <= 1 ? PARALLEL_SLIT_MAX_M : 0.55
    const at = (u: number): P3 => [p[0] + da * u, p[1] + dl * u, p[2] + (q[2] - p[2]) * u]
    const edge = (other: Road, j: number, sign: number): P3 => {
      const [a, l, y] = other.pts[j], [sa, sl] = other.side[j]
      return [a + sa * sign * other.half, l + sl * sign * other.half, y + roadLift(other)]
    }
    const n = bits(r, i)
    for (let k = 0; k < n; k++) {
      const [a, l, y] = at((k + 0.5) / n)
      const beside = over(a, l, reach + 0.1).filter(c => {
        if (c.road === r || (!c.road.bridge && c.road.cls !== 0) ||
            Math.abs(c.y - y) > SAME_SURFACE_M + 0.05 || Math.abs(c.ua * na + c.ul * nl) > JUNCTION_SIN) return false
        // A continuation behind the end of this bit can be closer than
        // the facing edge. Its rounded search radius is not pavement.
        const v = c.road.pts[c.segment - 1], w = c.road.pts[c.segment]
        return (c.segment > 1 || (a - v[0]) * c.ua + (l - v[1]) * c.ul >= 0) &&
          (c.segment < c.road.pts.length - 1 || (a - w[0]) * c.ua + (l - w[1]) * c.ul <= 0)
      })
      if (!beside.length) continue
      const closest = beside.reduce((best, c) => c.off < best.off ? c : best)
      const other = closest.road
      if (roads.indexOf(r) >= roads.indexOf(other) || closest.off < -0.1) continue
      const sign = da * closest.ua + dl * closest.ul > 0 ? -f : f
      const maxGap = other.cls <= 1 ? reach : 0.55
      // Split at every vertex of either side, even if it falls inside a one-metre bit.
      const station = (v: P3) => ((v[0] - p[0]) * da + (v[1] - p[1]) * dl) / (length * length)
      for (let j = Math.max(1, closest.segment - 1); j <= Math.min(other.pts.length - 1, closest.segment + 1); j++) {
        const v = edge(other, j - 1, sign), w = edge(other, j, sign)
        const s = station(v), t = station(w)
        let start = Math.max(k / n, Math.min(s, t)), end = Math.min((k + 1) / n, Math.max(s, t))
        if (end <= start) continue
        const across = (u: number): P3 => {
          const h = (u - s) / (t - s)
          return [v[0] + (w[0] - v[0]) * h, v[1] + (w[1] - v[1]) * h, v[2] + (w[2] - v[2]) * h]
        }
        const gap = (u: number) => {
          const x = at(u), z = across(u)
          return (z[0] - x[0]) * na + (z[1] - x[1]) * nl
        }
        const mid = (start + end) / 2, width = gap(mid)
        if (width < 0.02 || width > maxGap || Math.abs(at(mid)[2] - across(mid)[2]) > SAME_SURFACE_M + 0.02) continue
        const g0 = gap(start), g1 = gap(end)
        if (g0 < 0) start += (end - start) * -g0 / (g1 - g0)
        if (g1 < 0) end -= (end - start) * -g1 / (g0 - g1)
        const highwayDecks = r.bridge && other.bridge && r.cls <= 1 && other.cls <= 1
        if (highwayDecks) {
          joined.add(r)
          joined.add(other)
        }
        // Narrow tapers change crossfall rapidly even along a straight edge.
        const parts = Math.max(1, Math.ceil(Math.abs(gap(end) - gap(start)) / (0.08 * width)))
        const slitTarget = highwayDecks ? decks : acc
        const slitTint: [number, number, number] = [0.5 / 16, 0, 1]
        for (let h = 0; h < parts; h++) {
          const u = start + (end - start) * h / parts, b = start + (end - start) * (h + 1) / parts
          const row = [at(u), at(b), across(b), across(u)]
          const sv = row.map(([a, l, y]) => {
            const [x, z] = world(a, l)
            return pushVert(slitTarget, x, y, z, 0, 1, 0, slitTint, ROAD_MARK_CODE + r.cls, 0, 0)
          })
          orientTri(slitTarget, sv[0], sv[1], sv[2], [0, 1, 0])
          orientTri(slitTarget, sv[0], sv[2], sv[3], [0, 1, 0])
          quad(row.map(([a, l, y]) => [a, l, y - SLAB_M]), [0, -1, 0], SOFFIT)
        }
      }
    }
  }

  function spot(r: Road, run: number): { a: number; l: number; y: number; ua: number; ul: number } {
    let i = 1
    while (i + 1 < r.pts.length && r.run[i] < run) i++
    const p = r.pts[i - 1], q = r.pts[i], len = r.run[i] - r.run[i - 1] || 1, f = (run - r.run[i - 1]) / len
    return { a: p[0] + (q[0] - p[0]) * f, l: p[1] + (q[1] - p[1]) * f, y: p[2] + (q[2] - p[2]) * f, ua: (q[0] - p[0]) / len, ul: (q[1] - p[1]) / len }
  }

  function pierGroundAt(a: number, l: number, fallback: number): number {
    const footSamples = [
      landAt(a, l),
      meshGround(a, l),
      meshGround(a - 0.6, l - 0.6),
      meshGround(a + 0.6, l - 0.6),
      meshGround(a - 0.6, l + 0.6),
      meshGround(a + 0.6, l + 0.6)
    ].filter((v): v is number => v !== null)
    return footSamples.length ? Math.min(...footSamples) : fallback
  }

  function tryStraddleBent(r: Road, run: number, most: number): boolean {
    const c = spot(r, run)
    const ground = landAt(c.a, c.l) ?? meshGround(c.a, c.l)
    if (ground === null) return false
    const d = deckDepth(r, [c.a, c.l, c.y])
    const top = c.y - d
    if (top - ground < 2.2) return false

    // Find lower roads / rails blocking the center or deck edges so we align the bent
    // perpendicular to the dominant lower road (minimizing clear span across it).
    // Only roads >= 3.0 m below count as lower carriageways; adjacent parallel ramps
    // within 3 m are same-level neighbors, not traffic passing underneath.
    const blocking = over(c.a, c.l, r.half + 2.2).filter((o) => o.road !== r && o.y < c.y - 3.0 && o.y > ground - 1.5)
    let dirA = -c.ul, dirL = c.ua
    if (blocking.length) {
      const dom = blocking.reduce((best, o) => (o.road.half > best.road.half ? o : best))
      dirA = -dom.ul
      dirL = dom.ua
    }
    // Keep bent tangent roughly aligned with the deck direction for consistent orientation.
    if (dirA * -c.ul + dirL * c.ua < 0) {
      dirA = -dirA
      dirL = -dirL
    }
    const tanA = dirL, tanL = -dirA
    const colReach = STRADDLE_EDGE_CLEAR_M + STRADDLE_COL_HV
    const railReach = TRACK_HALF_M + STRADDLE_EDGE_CLEAR_M + STRADDLE_COL_HV

    const isColClear = (pa: number, pl: number): boolean => {
      const g = landAt(pa, pl) ?? meshGround(pa, pl)
      if (g === null) return false
      if (rails(pa, pl, railReach) !== null || !free(...world(pa, pl), c.y)) return false
      if (over(pa, pl, colReach).some((o) => o.road !== r && o.y < c.y - 3.0 && o.y > g - 1.5)) return false
      return true
    }

    const deckProj = Math.abs(dirA * -c.ul + dirL * c.ua) * r.half + Math.abs(dirA * c.ua + dirL * c.ul) * 1.2
    const reach = Math.min(STRADDLE_MAX_HALF_M, deckProj + most)
    const searchSide = (sign: 1 | -1): number | null => {
      for (let dist = 1.0; dist <= reach; dist += 0.5) {
        const pa = c.a + dirA * sign * dist
        const pl = c.l + dirL * sign * dist
        if (isColClear(pa, pl)) return sign * dist
      }
      return null
    }

    const leftOff = searchSide(-1)
    const rightOff = searchSide(1)
    if (leftOff === null || rightOff === null) return false

    // Compute the crossbeam extent so it covers both columns and the upper deck overhang.
    const beamMin = Math.min(leftOff - STRADDLE_COL_HV, -Math.max(1.4, deckProj - 0.5))
    const beamMax = Math.max(rightOff + STRADDLE_COL_HV, Math.max(1.4, deckProj - 0.5))

    // Enforce vertical clearance under the crossbeam cap over every spanned road and rail track.
    // If the crossbeam must pass past a closely neighboring parallel ramp (within 3.0 m vertically),
    // lower capTop cleanly beneath that neighbor's soffit instead of slicing across its asphalt.
    let minCapBot = ground + 1.2
    let capTop = Math.min(top + 0.45, c.y - SLAB_M - 0.05)
    const spanSteps = Math.max(2, Math.ceil((beamMax - beamMin) / 1.5))
    for (let s = 0; s <= spanSteps; s++) {
      const off = beamMin + ((beamMax - beamMin) * s) / spanSteps
      const pa = c.a + dirA * off, pl = c.l + dirL * off
      const railY = rails(pa, pl, TRACK_HALF_M)
      if (railY !== null) minCapBot = Math.max(minCapBot, railY + STRADDLE_RAIL_CLEAR_M)
      for (const o of over(pa, pl, 0.2)) {
        if (o.road === r || o.y <= ground - 1.5) continue
        if (o.y < c.y - 3.0) {
          minCapBot = Math.max(minCapBot, o.y + ROAD_CLEAR_M)
        } else if (o.y < capTop + 0.25) {
          capTop = Math.min(capTop, o.y - SLAB_M - 0.15)
        }
      }
    }

    if (capTop - minCapBot < 0.45) return false
    const capH = Math.min(1.15, Math.max(0.45, capTop - minCapBot))
    const capBot = Math.max(minCapBot, capTop - capH)

    const [tx, tz] = world(tanA, tanL)
    for (const off of [leftOff, rightOff]) {
      const pa = c.a + dirA * off, pl = c.l + dirL * off
      const [x, z] = world(pa, pl)
      const baseG = pierGroundAt(pa, pl, ground)
      const footY = baseG - 1.4
      const colTop = capBot + 0.12
      const footH = Math.min(1.05, Math.max(0, (colTop - footY) * 0.28))
      if (footH >= 0.35) box(acc, x, z, tx, tz, 1.16, STRADDLE_COL_HV + 0.28, footY, footY + footH, PIER, SURF_PLAIN)
      box(acc, x, z, tx, tz, STRADDLE_COL_HU, STRADDLE_COL_HV, footY + Math.max(0, footH - 0.05), colTop, PIER, SURF_PLAIN)
    }

    // If capTop was tucked below a neighboring parallel deck, add stub risers from the beam
    // up to our own deck soffit so the upper deck visually bears solidly on the crossbeam.
    if (capTop < top - 0.12) {
      const riserTop = Math.min(top + 0.04, c.y - SLAB_M - 0.05)
      for (const roff of r.half < 5.6 ? [0] : [-r.half * 0.5, r.half * 0.5]) {
        const ra = c.a + dirA * roff, rl = c.l + dirL * roff
        const [rx, rz] = world(ra, rl)
        box(acc, rx, rz, tx, tz, STRADDLE_COL_HU * 0.9, 0.72, capTop - 0.05, riserTop, PIER, SURF_PLAIN)
      }
    }

    const beamMid = (beamMin + beamMax) * 0.5
    const beamHalf = (beamMax - beamMin) * 0.5
    const [bx, bz] = world(c.a + dirA * beamMid, c.l + dirL * beamMid)
    box(acc, bx, bz, tx, tz, STRADDLE_CAP_HU, beamHalf, capBot, capTop, PIER, SURF_PLAIN)
    // Emit underside soffit face so looking up from the lower road shows a solid concrete beam.
    const capPt = (du: number, dv: number): P3 => [
      c.a + tanA * du + dirA * (beamMid + dv),
      c.l + tanL * du + dirL * (beamMid + dv),
      capBot
    ]
    quad(
      [capPt(STRADDLE_CAP_HU, beamHalf), capPt(STRADDLE_CAP_HU, -beamHalf), capPt(-STRADDLE_CAP_HU, -beamHalf), capPt(-STRADDLE_CAP_HU, beamHalf)],
      [0, -1, 0],
      SOFFIT
    )
    return true
  }

  /** Columns in one row between two lower roads, along these roads and no wider than the deck: the pier of a skew bridge. */
  function trySkewPier(r: Road, run: number, clear: number): boolean {
    const c = spot(r, run), ground = landAt(c.a, c.l) ?? meshGround(c.a, c.l)
    if (ground === null) return false
    const top = c.y - deckDepth(r, [c.a, c.l, c.y])
    const lower = over(c.a, c.l, 14).filter((o) => o.road !== r && o.y < c.y - 3 && o.y > ground - 2.5)
    if (top - ground < 2.2 || !lower.length) return false
    const { ua, ul } = lower.reduce((best, o) => (o.road.half > best.road.half ? o : best)), sin = Math.abs(ua * c.ul - ul * c.ua)
    if (sin < SKEW_LEAST) return false
    const half = (r.half - 0.7) / sin, count = Math.max(1, Math.ceil((2 * half) / SKEW_PITCH_M)), steps = Math.ceil(half * 2)
    for (let i = 0; i <= steps; i++) {
      const u = -half + (2 * half * i) / steps, a = c.a + ua * u, l = c.l + ul * u
      if (rails(a, l, TRACK_HALF_M + 0.5) !== null || over(a, l, clear).some((o) => o.road !== r && o.y < c.y - 0.5 && o.y > ground - 2.5) || !free(...world(a, l), c.y)) return false
    }
    const [tx, tz] = world(ua, ul), capH = Math.min(1, Math.max(0.5, (top - ground) * 0.2))
    for (let i = 0; i < count; i++) {
      const u = -half + (2 * half * (i + 0.5)) / count, a = c.a + ua * u, l = c.l + ul * u, [x, z] = world(a, l)
      box(acc, x, z, tx, tz, SKEW_COL_M, SKEW_COL_M, pierGroundAt(a, l, ground) - 1.4, top - capH + 0.1, PIER, SURF_PLAIN)
    }
    const [x, z] = world(c.a, c.l)
    box(acc, x, z, tx, tz, half, SKEW_COL_M + 0.1, top - capH, Math.min(top + 0.04, c.y - 0.12), PIER, SURF_PLAIN)
    return true
  }

  function piers(r: Road): void {
    const total = r.run[r.run.length - 1], count = Math.floor(total / data.pierM + 0.5), pitch = total / Math.max(1, count)
    const offsets = r.half < 5.6 ? [0] : r.half < 9.5 ? [-0.52, 0.52] : [-0.68, 0, 0.68]
    let last = 0
    for (let k = 0; k < count; k++) {
      let placed = false
      const next = (k + 1.5) * pitch
      let tooLow = false
      for (const slide of [0, 3, -3, 6, -6, 9, -9, 12, -12]) {
        const run = (k + 0.5) * pitch + slide
        if (run < 4 || run > total - 4) continue
        const c = spot(r, run), ground = landAt(c.a, c.l) ?? meshGround(c.a, c.l)
        if (ground === null) continue
        const d = deckDepth(r, [c.a, c.l, c.y])
        const top = c.y - d
        if (top - ground < 2.2) { tooLow = true; break }
        const feet = offsets.map((o) => [c.a - c.ul * o * r.half, c.l + c.ua * o * r.half])
        // Check both the columns (with footing clearance) and the cap center against any lower deck (B05).
        const pierPoints = [...feet, [c.a, c.l]]
        const blocksLowerDeck = pierPoints.some(([a, l]) =>
          rails(a, l, TRACK_HALF_M) !== null || !free(...world(a, l), c.y) ||
          over(a, l, 2.2).some((o) => o.road !== r && o.y < c.y - 0.5 && o.y > ground - 1.5)
        )
        if (blocksLowerDeck) continue
        const capH = Math.min(1.2, Math.max(0.55, (top - ground) * 0.45))
        const [tx, tz] = world(c.ua, c.ul)
        for (const [a, l] of feet) {
          const [x, z] = world(a, l)
          const baseG = pierGroundAt(a, l, ground)
          const footY = baseG - 1.4
          const colTop = top - capH + 0.1
          const footH = Math.min(1.05, Math.max(0, (colTop - footY) * 0.28))
          const hAcross = offsets.length > 1 ? 0.85 : 1.2
          if (footH >= 0.35) box(acc, x, z, tx, tz, 1.16, hAcross + 0.28, footY, footY + footH, PIER, SURF_PLAIN)
          box(acc, x, z, tx, tz, 0.88, hAcross, footY + Math.max(0, footH - 0.05), colTop, PIER, SURF_PLAIN)
        }
        const [x, z] = world(c.a, c.l)
        box(acc, x, z, tx, tz, 1.05, Math.max(1.4, r.half - 0.85), top - capH, Math.min(top + 0.04, c.y - 0.12), PIER, SURF_PLAIN)
        placed = true
        last = run
        break
      }
      // A median holds a pier where it is no wider than its barrier.
      if (!placed && !tooLow) for (const clear of [SKEW_COL_M + 0.1, 0]) for (let slide = 0; !placed && Math.abs(slide) <= pitch / 2; slide = slide > 0 ? -slide : 0.5 - slide) {
        const run = (k + 0.5) * pitch + slide
        placed = run > 4 && run < total - 4 && trySkewPier(r, run, clear)
        if (placed) last = run
      }
      if (!placed && !tooLow) {
        for (const slide of [0, 4, -4, 8, -8, 12, -12]) {
          const run = (k + 0.5) * pitch + slide
          if (run < 4 || run > total - 4) continue
          if (tryStraddleBent(r, run, Math.min(next, total) - last > GIRDER_SPAN_M ? STRADDLE_MAX_HALF_M : STRADDLE_OUT_M)) { last = run; break }
        }
      }
    }
  }

  function abutment(r: Road, i: number): void {
    const [a, l, y] = r.pts[i], inward = i ? -1 : 1, s = spot(r, i ? r.run[i] : 0)
    if (over(a, l, 0.5).some((c) => c.road !== r && c.road.bridge && Math.abs(c.y - y) < SAME_SURFACE_M)) return
    const at = [a + s.ua * inward * 0.6, l + s.ul * inward * 0.6]
    const footSamples = [-r.half, 0, r.half]
      .map((o) => landAt(at[0] - s.ul * o, at[1] + s.ua * o))
      .filter((v): v is number => v !== null)
    const inwardGround = landAt(at[0] + s.ua * inward * 5, at[1] + s.ul * inward * 5)
    const ground = footSamples.length ? Math.min(...footSamples) : inwardGround
    if (ground === null || y - ground < 0.8) return
    const footBase = inwardGround !== null ? Math.min(ground, inwardGround) : ground
    // Over a covered line the wall of the cover carries the deck; never drop an abutment across any track envelope.
    const steps = Math.max(1, Math.ceil((r.half * 2) / 1.5))
    for (let k = 0; k <= steps; k++) {
      const o = -r.half + (r.half * 2 * k) / steps
      const pa = at[0] - s.ul * o, pl = at[1] + s.ua * o
      if (rails(pa, pl, TRACK_HALF_M) !== null) return
      if (over(pa, pl, 1.0).some((c) => c.road !== r && c.y < y - 0.5 && c.y > footBase)) return
    }
    const [x, z] = world(at[0], at[1]), [tx, tz] = world(s.ua, s.ul)
    box(acc, x, z, tx, tz, 0.9, r.half, footBase - 1.5, y - 0.06, PIER, SURF_PLAIN)
  }

  /** Splits the top edge of a wall where a street goes over it: a cap or a parapet there would stand in the roadway. */
  function underStreets(p: P3, q: P3, part: (f0: number, f1: number, road: number | null) => void): void {
    const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1])))
    const road = Array.from({ length: n }, (_, k) => {
      const [a, l, top] = p.map((v, c) => v + ((q[c] - v) * (k + 0.5)) / n), hit = over(a, l, 0).filter((c) => Math.abs(c.y - top) < 1.5)
      return hit.length ? Math.min(...hit.map((c) => c.y)) : null
    })
    for (let k = 0; k < n;) {
      let e = k + 1
      while (e < n && (road[e] === null) === (road[k] === null)) e++
      part(k / n, e / n, road[k] === null ? null : Math.min(...road.slice(k, e).map((y) => y!)))
      k = e
    }
  }

  for (const w of data.walls) for (let i = 6; i + 5 < w.length; i += 6) {
    const from = w.slice(i - 6, i), to = w.slice(i, i + 6), len = Math.hypot(to[0] - from[0], to[1] - from[1])
    // [2] foot, [3] top, [4], [5] the way to the high side. A verge closes the gap between the wall and the land behind it.
    const at = (e: number[], off: number, up: number): P3 => [e[0] + e[4] * off, e[1] + e[5] * off, up]
    const part = (f0: number, f1: number, road: number | null) => {
      const [p, q] = [f0, f1].map((f) => from.map((v, c) => v + (to[c] - v) * f)), n = [p[4], p[5]]
      const cap = w[w.length - 1] ? WALL_CAP_M : 0.05, [pt, qt] = [p, q].map((e) => road === null ? e[3] + cap : Math.min(e[3], road - 0.1))
      const face = [at(p, -WALL_HALF_M, p[2] - 0.8), at(q, -WALL_HALF_M, q[2] - 0.8), at(q, -WALL_HALF_M, qt), at(p, -WALL_HALF_M, pt)]
      const front = normal(-n[0], -n[1])
      if (boston && pt > p[2] && qt > q[2]) southBayFacing(quad, face, front)
      else quad(face, front, PIER)
      if (road !== null) return
      quad([at(p, WALL_HALF_M, p[3] - 0.2), at(q, WALL_HALF_M, q[3] - 0.2), at(q, WALL_HALF_M, qt), at(p, WALL_HALF_M, pt)], normal(n[0], n[1]), CONCRETE)
      quad([at(p, -WALL_HALF_M, pt), at(q, -WALL_HALF_M, qt), at(q, WALL_HALF_M, qt), at(p, WALL_HALF_M, pt)], [0, 1, 0], CONCRETE)
      const vergeClear = (e: number[]): number => {
        const top = e[3]
        for (let off = WALL_HALF_M; off <= VERGE_M + 1e-6; off += 0.1) {
          const o = Math.min(off, VERGE_M)
          const [a, l] = at(e, o, top)
          if (over(a, l, 0.05).some((c) => Math.abs(c.y - top) < 0.85)) return o - 0.1
        }
        return VERGE_M
      }
      const segLen = Math.hypot(q[0] - p[0], q[1] - p[1])
      const vSteps = Math.max(1, Math.ceil(segLen))
      for (let s = 0; s < vSteps; s++) {
        const sp = p.map((v, c) => v + (q[c] - v) * (s / vSteps))
        const sq = p.map((v, c) => v + (q[c] - v) * ((s + 1) / vSteps))
        const sm = p.map((v, c) => v + (q[c] - v) * ((s + 0.5) / vSteps))
        const maxW = Math.min(VERGE_M, vergeClear(sp), vergeClear(sm), vergeClear(sq))
        if (maxW < WALL_HALF_M + 0.1) continue
        quad([at(sp, WALL_HALF_M, sp[3] - 0.03), at(sq, WALL_HALF_M, sq[3] - 0.03), at(sq, maxW, sq[3] - 0.03), at(sp, maxW, sp[3] - 0.03)], [0, 1, 0], LAND[0])
      }
      for (const [e, t, f] of [[p, pt, -1], [q, qt, 1]] as const) {
        if (boston && (f === -1 ? i > 6 || f0 > 0 : i + 12 < w.length || f1 < 1)) continue
        quad([at(e, -WALL_HALF_M, e[3] - 0.2), at(e, WALL_HALF_M, e[3] - 0.2), at(e, WALL_HALF_M, t), at(e, -WALL_HALF_M, t)], normal(((to[0] - from[0]) / len) * f, ((to[1] - from[1]) / len) * f), CONCRETE)
      }
    }
    underStreets([from[0], from[1], from[3]], [to[0], to[1], to[3]], part)
  }

  for (const row of data.covers) {
    const rows = Array.from({ length: row.length / 8 }, (_, i) => row.slice(i * 8, i * 8 + 8))
    const at = (p: number[], off: number, y: number): P3 => [p[0] + p[2] * off, p[1] + p[3] * off, y]
    let run = 0
    for (let i = 1; i < rows.length; i++) {
      const p = rows[i - 1], q = rows[i], len = Math.hypot(q[0] - p[0], q[1] - p[1])
      const lines = { left: COVER_LEFT_M, right: -COVER_RIGHT_M }
      quad([at(p, lines.left, p[5]), at(q, lines.left, q[5]), at(q, lines.right, q[5]), at(p, lines.right, p[5])], [0, 1, 0], LAND[0])
      quad([at(p, lines.left, p[5] - COVER_SLAB_M), at(q, lines.left, q[5] - COVER_SLAB_M), at(q, lines.right, q[5] - COVER_SLAB_M), at(p, lines.right, p[5] - COVER_SLAB_M)], [0, -1, 0], SOFFIT)
      for (const [f, off, open] of [[1, lines.left, p[6]], [-1, lines.right, p[7]]]) {
        const n = normal(p[2] * f, p[3] * f), back = normal(-p[2] * f, -p[3] * f)
        if (!open) { quad([at(p, off, p[4] - 0.8), at(q, off, q[4] - 0.8), at(q, off, q[5]), at(p, off, p[5])], back, PIER); continue }
        for (const [o, way] of [[off, n], [off - COVER_WALL_M * f, back]] as const) quad([at(p, o, p[4] - 0.8), at(q, o, q[4] - 0.8), at(q, o, q[4] + ARCADE_SILL_M), at(p, o, p[4] + ARCADE_SILL_M)], way, PIER)
        underStreets(at(p, off, p[5]), at(q, off, q[5]), (f0, f1, road) => {
          const [a, b] = [f0, f1].map((k) => p.map((v, c) => v + (q[c] - v) * k)), up = (e: number[]) => road === null ? e[5] + PARAPET_M : Math.min(e[5], road - 0.1)
          for (const [o, way] of [[off, n], [off - COVER_WALL_M * f, back]] as const) quad([at(a, o, a[5] - ARCADE_BEAM_M), at(b, o, b[5] - ARCADE_BEAM_M), at(b, o, up(b)), at(a, o, up(a))], way, PIER)
          if (road === null) quad([at(a, off, up(a)), at(b, off, up(b)), at(b, off - COVER_WALL_M * f, up(b)), at(a, off - COVER_WALL_M * f, up(a))], [0, 1, 0], CONCRETE)
        })
        quad([at(p, off, p[4] + ARCADE_SILL_M), at(q, off, q[4] + ARCADE_SILL_M), at(q, off - COVER_WALL_M * f, q[4] + ARCADE_SILL_M), at(p, off - COVER_WALL_M * f, p[4] + ARCADE_SILL_M)], [0, 1, 0], CONCRETE)
        for (let d = Math.ceil(run / ARCADE_PITCH_M) * ARCADE_PITCH_M; d < run + len; d += ARCADE_PITCH_M) {
          const k = (d - run) / len, c = [0, 1].map((e) => p[e] + (q[e] - p[e]) * k + p[e + 2] * (off - (COVER_WALL_M / 2) * f)), [x, z] = world(c[0], c[1]), [tx, tz] = world((q[0] - p[0]) / len, (q[1] - p[1]) / len)
          box(acc, x, z, tx, tz, 0.35, COVER_WALL_M / 2 - 0.02, p[4] + ARCADE_SILL_M - 0.1, p[5] + (q[5] - p[5]) * k - ARCADE_BEAM_M + 0.1, CONCRETE, SURF_PLAIN)
        }
      }
      run += len
    }
    for (const [i, f] of [[0, -1], [rows.length - 1, 1]]) {
      const p = rows[i], q = rows[i ? i - 1 : 1], len = Math.hypot(q[0] - p[0], q[1] - p[1]), [x, z] = world(p[0] + (p[2] * (COVER_LEFT_M - COVER_RIGHT_M)) / 2, p[1] + (p[3] * (COVER_LEFT_M - COVER_RIGHT_M)) / 2)
      const [tx, tz] = world((f * (p[0] - q[0])) / len, (f * (p[1] - q[1])) / len)
      const street = over(p[0] + (p[2] * (COVER_LEFT_M - COVER_RIGHT_M)) / 2, p[1] + (p[3] * (COVER_LEFT_M - COVER_RIGHT_M)) / 2, 2).some((c) => Math.abs(c.y - p[5]) < 1.5)
      box(acc, x, z, tx, tz, 0.4, (COVER_LEFT_M + COVER_RIGHT_M) / 2, p[5] - COVER_SLAB_M - 0.02, p[5] + (street ? 0.02 : PARAPET_M), PIER, SURF_PLAIN)
    }
  }

  for (const { mouth: [a, l, , half, y, top, through], ua, ul, deep } of bores) {
    const [tx, tz] = world(ua, ul), wide = half + 0.05
    const lintel = Math.max(top + 0.7, y + MOUTH_CLEAR_M + 0.9)
    for (const f of [1, -1]) {
      const [x, z] = world(a - ul * f * (half + 0.45), l + ua * f * (half + 0.45))
      box(acc, x, z, tx, tz, 1.6, 0.45, y - 1, lintel, PIER, SURF_PLAIN)
    }
    const [x, z] = world(a, l)
    box(acc, x, z, tx, tz, 1.6, half + 0.1, y + MOUTH_CLEAR_M, lintel, PIER, SURF_PLAIN)
    const at = (d: number, f: number, up: number): P3 => [a + ua * d - ul * wide * f, l + ul * d + ua * wide * f, y + up]
    // The daylight fades within the bore. A row of lamps runs along the ceiling.
    const dim = (c: [number, number, number], d: number) => c.map((v, i) => DARK[i] + (v - DARK[i]) * Math.exp(-Math.max(0, d) / BORE_FADE_M)) as [number, number, number]
    for (let d = -1.6; d < deep; ) {
      const e = Math.min(deep, d + (d < 0 ? 1.6 : BORE_BAY_M)), mid = (d + e) / 2
      if (d < 0 || !through) quad([at(d, 1, MOUTH_CLEAR_M), at(d, -1, MOUTH_CLEAR_M), at(e, -1, MOUTH_CLEAR_M), at(e, 1, MOUTH_CLEAR_M)], [0, -1, 0], dim(SOFFIT, mid))
      if (d >= 0 && !through) {
        quad([at(d, 1, 0.01), at(d, -1, 0.01), at(e, -1, 0.01), at(e, 1, 0.01)], [0, 1, 0], dim(BORE_ROAD, mid))
        for (const f of [1, -1]) quad([at(d, f * 1.06, -1), at(e, f * 1.06, -1), at(e, f * 1.06, top - y), at(d, f * 1.06, top - y)], normal(-ul * f, ua * f), PIER)
        for (const f of [1, -1]) quad([at(d, f, 0), at(e, f, 0), at(e, f, MOUTH_CLEAR_M), at(d, f, MOUTH_CLEAR_M)], normal(ul * f, -ua * f), dim(BORE_TILE, mid))
        for (const f of [0.45, -0.45]) quad([at(d + 0.8, f - 0.03, MOUTH_CLEAR_M - 0.04), at(d + 0.8, f + 0.03, MOUTH_CLEAR_M - 0.04), at(e - 0.8, f + 0.03, MOUTH_CLEAR_M - 0.04), at(e - 0.8, f - 0.03, MOUTH_CLEAR_M - 0.04)], [0, -1, 0], BORE_LAMP)
      }
      d = e
    }
    // The land over the bore. It goes down under a street.
    if (deep > 1) for (let d = 1.5; d < deep; d += BORE_BAY_M) for (let f = -1.08; f < 1; f += 0.54) {
      const e = Math.min(deep, d + BORE_BAY_M), g = f + 0.54, cells = [[d, f], [e, f], [e, g], [d, g], [(d + e) / 2, (f + g) / 2]]
      const streets = cells.flatMap(([u, s]) => over(a + ua * u - ul * half * s, l + ul * u + ua * half * s, 0.4).filter((c) => Math.abs(c.y - top) < 1).map((c) => c.y))
      const up = Math.min(top, ...streets.map((v) => v - 0.35)) - y
      quad([at(d, g, up), at(d, f, up), at(e, f, up), at(e, g, up)], [0, 1, 0], LAND[0])
    }
    if (!through) quad([at(deep, 1, -0.4), at(deep, -1, -0.4), at(deep, -1, MOUTH_CLEAR_M + 0.1), at(deep, 1, MOUTH_CLEAR_M + 0.1)], normal(-ua, -ul), DARK)
  }
}

interface Bore { mouth: number[]; ua: number; ul: number; deep: number; plot: [number, number][] | null }
/** How far a road can go on behind its tunnel mouth before the land gets too low or another road or a track crosses. */
/** The roads go on in their bores, so that no pier stands on a lane behind a mouth. */
function boreIndex(bores: readonly Bore[], roads: readonly Road[]): ReturnType<typeof roadIndex> {
  const runs = bores.flatMap((bore) => {
    if (!bore.plot) return []
    const [a, l] = bore.mouth
    return roads.flatMap((road) => [0, road.pts.length - 1].filter((i) => Math.hypot(road.pts[i][0] - a, road.pts[i][1] - l) < 2).map((i) => ({ ...bore, road, segment: Math.max(1, i) }))).slice(0, 1)
  })
  return (a, l, reach) => runs.flatMap(({ mouth, ua, ul, deep, road, segment }) => {
    const da = a - mouth[0], dl = l - mouth[1], along = da * ua + dl * ul, off = Math.abs(dl * ua - da * ul) - mouth[3]
    return along > 0 && along < deep && off < reach ? [{ road, segment, y: mouth[4], off, ua, ul }] : []
  })
}

function boreOf(mouth: number[], landAt: LandHeight, over: ReturnType<typeof roadIndex>, rails: ReturnType<typeof trackIndex>): Bore {
  const [a, l, deg, half, y, top] = mouth, ua = Math.cos((deg * Math.PI) / 180), ul = Math.sin((deg * Math.PI) / 180)
  // The survey smears the slope behind the mouth over some 12 m: the roof of the bore takes its place.
  const free = (d: number) => {
    const row = [-1, -0.5, 0, 0.5, 1].map((f): [number, number] => [a + ua * d - ul * half * f, l + ul * d + ua * half * f])
    const land = row.map(([pa, pl]) => landAt(pa, pl) ?? top).sort((p, q) => p - q)[2]
    return (d < 3 * BORE_BAY_M || land > top - 2.5) && row.every(([pa, pl]) => {
      const rail = rails(pa, pl, TRACK_HALF_M)
      return (rail === null || rail > top + 1 || rail < y - 7) && over(pa, pl, -0.2).every((c) => c.y > y + MOUTH_CLEAR_M + 0.8 || c.y < y - 6 || (d < 3 * BORE_BAY_M && Math.abs(c.y - y) < 0.6))
    })
  }
  let deep = 0
  while (deep < BORE_MOST_M && free(deep + BORE_BAY_M / 2) && free(deep + BORE_BAY_M)) deep += BORE_BAY_M
  if (deep < 2 * BORE_BAY_M || top < y + MOUTH_CLEAR_M - 1.5) return { mouth, ua, ul, deep: 0.9, plot: null }
  const corner = (d: number, f: number): [number, number] => [a + ua * d - ul * (half + 0.4) * f, l + ul * d + ua * (half + 0.4) * f]
  return { mouth, ua, ul, deep, plot: [corner(-1.4, 1), corner(-1.4, -1), corner(deep, -1), corner(deep, 1)] }
}

/** Lowest rendered ground-mesh height at `(a, l)` from the post-`SouthBayCut` triangles, else null. */
function groundMeshIndex({ v, t }: RoadLevels['ground']): (a: number, l: number) => number | null {
  const cellM = 16
  const cells = new Map<string, number[]>()
  const key = (i: number, j: number) => `${i},${j}`
  for (let i = 0; i < t.length; i += 3) {
    const a0 = v[t[i] * 3], l0 = v[t[i] * 3 + 1]
    const a1 = v[t[i + 1] * 3], l1 = v[t[i + 1] * 3 + 1]
    const a2 = v[t[i + 2] * 3], l2 = v[t[i + 2] * 3 + 1]
    const x0 = Math.floor(Math.min(a0, a1, a2) / cellM), x1 = Math.floor(Math.max(a0, a1, a2) / cellM)
    const z0 = Math.floor(Math.min(l0, l1, l2) / cellM), z1 = Math.floor(Math.max(l0, l1, l2) / cellM)
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
      const k = key(x, z)
      let list = cells.get(k)
      if (!list) cells.set(k, (list = []))
      list.push(i)
    }
  }
  return (a, l) => {
    const list = cells.get(key(Math.floor(a / cellM), Math.floor(l / cellM)))
    if (!list) return null
    let low = Infinity
    for (const i of list) {
      const a0 = v[t[i] * 3], l0 = v[t[i] * 3 + 1], y0 = v[t[i] * 3 + 2]
      const a1 = v[t[i + 1] * 3], l1 = v[t[i + 1] * 3 + 1], y1 = v[t[i + 1] * 3 + 2]
      const a2 = v[t[i + 2] * 3], l2 = v[t[i + 2] * 3 + 1], y2 = v[t[i + 2] * 3 + 2]
      const det = (l1 - l2) * (a0 - a2) + (a2 - a1) * (l0 - l2)
      if (Math.abs(det) < 1e-6) continue
      const u = ((l1 - l2) * (a - a2) + (a2 - a1) * (l - l2)) / det
      const w = ((l2 - l0) * (a - a2) + (a0 - a2) * (l - l2)) / det
      const s = 1 - u - w
      if (u >= -1e-4 && w >= -1e-4 && s >= -1e-4) {
        const y = u * y0 + w * y1 + s * y2
        if (y < low) low = y
      }
    }
    return low < Infinity ? low : null
  }
}

/** Height of the highest track within `reach`, else null. */
function trackIndex(tracks: readonly (readonly (readonly number[])[])[]): (a: number, l: number, reach: number) => number | null {
  const cells = new Map<string, [number, number, number][]>(), key = (i: number, j: number) => `${i},${j}`
  for (const t of tracks) for (let i = 1; i < t.length; i++) {
    const n = Math.max(1, Math.ceil(Math.hypot(t[i][0] - t[i - 1][0], t[i][1] - t[i - 1][1]) / 2))
    for (let k = 0; k <= n; k++) {
      const p = [0, 1, 2].map((c) => t[i - 1][c] + ((t[i][c] - t[i - 1][c]) * k) / n) as [number, number, number], at = key(Math.floor(p[0] / 20), Math.floor(p[1] / 20))
      if (!cells.has(at)) cells.set(at, [])
      cells.get(at)!.push(p)
    }
  }
  return (a, l, reach) => {
    let y: number | null = null
    const i = Math.floor(a / 20), j = Math.floor(l / 20)
    for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) for (const p of cells.get(key(i + u, j + v)) ?? []) {
      if (Math.hypot(p[0] - a, p[1] - l) < reach) y = Math.max(y ?? -Infinity, p[2])
    }
    return y
  }
}

/** Coarse ground tiles straddling the survey edge can cover a street even
 * when all four corners are clear. Check the actual junction pavement against
 * the tile planes before quantization. Never move the carriageway or decks. */
export function clearJunctionGround(acc: Acc, from: number, end: number): void {
  const { pos, idx, tint, nrm } = acc
  const cells = new Map<number, number[]>(), drops = new Map<number, number>()
  const cell = (x: number, z: number) => Math.floor(x / 24) * 65536 + Math.floor(z / 24)
  for (let i = from; i < end; i += 3) {
    const v = idx[i]
    if (Math.round(tint[4 * v + 3] * 255) !== SURF_PLAIN || nrm[3 * v + 1] < 0.9) continue
    const [a, b, c] = idx.slice(i, i + 3).map(k => k * 3)
    const xs = [pos[a], pos[b], pos[c]], zs = [pos[a + 2], pos[b + 2], pos[c + 2]]
    // Only the ground grids, never narrow edging.
    if (Math.max(...xs) - Math.min(...xs) < 3 || Math.max(...zs) - Math.min(...zs) < 3) continue
    for (let x = Math.min(...xs); x <= Math.max(...xs) + 24; x += 24) {
      for (let z = Math.min(...zs); z <= Math.max(...zs) + 24; z += 24) {
        const key = cell(x, z), list = cells.get(key) ?? []
        list.push(i)
        cells.set(key, list)
      }
    }
  }
  const probe = (x: number, y: number, z: number) => {
    for (const i of cells.get(cell(x, z)) ?? []) {
      const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3
      const dx = x - pos[a], dz = z - pos[a + 2]
      const bx = pos[b] - pos[a], bz = pos[b + 2] - pos[a + 2]
      const cx = pos[c] - pos[a], cz = pos[c + 2] - pos[a + 2]
      const det = bx * cz - bz * cx
      if (Math.abs(det) < 1e-6) continue
      const u = (dx * cz - dz * cx) / det, v = (dz * bx - dx * bz) / det
      if (u < 0 || v < 0 || u + v > 1) continue
      const dy = pos[a + 1] * (1 - u - v) + pos[b + 1] * u + pos[c + 1] * v - y
      if (dy < -0.04 || dy > 2.4) continue
      for (const k of [a, b, c]) drops.set(k, Math.max(drops.get(k) ?? 0, dy + 0.08))
    }
  }
  // Include approaches on the same coarse tile as the junction. A single
  // 66 m square can hide the last 20 m of an otherwise clear approach.
  const nearJunction = new Set<number>()
  for (let i = end; i < idx.length; i++) {
    const v = idx[i]
    if (tint[v * 4 + 2] !== 1 || tint[v * 4] < 0.1 || tint[v * 4 + 3] * 255 < ROAD_MARK_CODE) continue
    for (const x of [-24, 0, 24]) for (const z of [-24, 0, 24]) nearJunction.add(cell(pos[3 * v] + x, pos[3 * v + 2] + z))
  }
  for (let i = end; i < idx.length; i += 3) {
    const j = idx[i] * 4, code = Math.round(tint[j + 3] * 255)
    if (code < ROAD_MARK_CODE || code > ROAD_MARK_CODE + 4 || tint[j] < 0.1 || !nearJunction.has(cell(pos[idx[i] * 3], pos[idx[i] * 3 + 2]))) continue
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3
    for (let u = 0; u <= 1; u += 0.25) for (let v = 0; v <= 1 - u; v += 0.25) {
      const at = (k: number) => pos[a + k] * (1 - u - v) + pos[b + k] * u + pos[c + k] * v
      probe(at(0), at(1), at(2))
    }
  }
  for (const [k, dy] of drops) pos[k + 1] -= dy
}

/** The surveyed land, smooth. The retaining walls stand in front of its steps. */
function* land({ ground: { v, t, k } }: RoadLevels, world: (a: number, l: number) => [number, number], acc: Acc): Generator<void, void, void> {
  const at = Array.from({ length: v.length / 3 }, (_, i) => { const [x, z] = world(v[i * 3], v[i * 3 + 1]); return [x, v[i * 3 + 2], z] })
  const sum = at.map(() => [0, 0, 0]), flat: [number, number, number][] = []
  for (let i = 0; i < t.length; i += 3) {
    const [p, q, r] = [at[t[i]], at[t[i + 1]], at[t[i + 2]]]
    const e = [0, 1, 2].map((c) => q[c] - p[c]), f = [0, 1, 2].map((c) => r[c] - p[c])
    let n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]
    if (n[1] < 0) n = n.map((c) => -c)
    const len = Math.hypot(...n) || 1
    flat.push(n.map((c) => c / len) as [number, number, number])
    for (const id of [t[i], t[i + 1], t[i + 2]]) n.forEach((c, u) => { sum[id][u] += c })
  }
  const kinds = landKinds(t, k), paint = at.map(() => [0, 0, 0, 0])
  for (let i = 0; i < t.length; i += 3) {
    for (const id of [t[i], t[i + 1], t[i + 2]]) {
      LAND[kinds[i / 3]].forEach((c, u) => { paint[id][u] += c })
      paint[id][3]++
    }
  }
  const known = new Map<number, number>()
  for (let i = 0; i < t.length; i += 3) {
    if (i % 6000 === 0) yield
    const ids = [0, 1, 2].map((c) => {
      const id = t[i + c]
      if (known.has(id)) return known.get(id)!
      const s = sum[id], len = Math.hypot(...s) || 1, n = s.map((x) => x / len) as [number, number, number]
      const shade = STEEP_SHADE + (1 - STEEP_SHADE) * Math.min(1, Math.max(0, (n[1] - 0.6) / 0.35))
      const made = pushSkirtVert(acc, at[id][0], at[id][1], at[id][2], n[0], n[1], n[2], paint[id].slice(0, 3).map((c) => c / paint[id][3] * shade) as [number, number, number])
      known.set(id, made)
      return made
    })
    orientTri(acc, ids[0], ids[1], ids[2], flat[i / 3])
  }
}

/** The kind of each land triangle. One under a street takes the kind of the land beside it, or it shows as teeth along the kerb. */
function landKinds(t: number[], k: string): number[] {
  const UNDER_STREET = 2, kinds = Array.from(k, Number), at = new Map<number, number[]>()
  t.forEach((id, i) => { const list = at.get(id); if (list) list.push(Math.floor(i / 3)); else at.set(id, [Math.floor(i / 3)]) })
  let edge = kinds.flatMap((kind, i) => kind === UNDER_STREET ? [] : [i])
  while (edge.length) {
    const next: number[] = []
    for (const i of edge) for (const id of t.slice(i * 3, i * 3 + 3)) for (const j of at.get(id)!) {
      if (kinds[j] !== UNDER_STREET) continue
      kinds[j] = kinds[i]
      next.push(j)
    }
    edge = next
  }
  return kinds
}

/** Parts of the flat streets of a kit that lie outside the surveyed levels. */
export function streetsOutside(roads: StationKitData['roads'], levels: LevelGround): StationKitData['roads'] {
  const inside = (a: number, l: number) => levelAt(levels, a, l) !== null
  return roads.flatMap((row) => {
    const pts: [number, number][] = []
    for (let i = 3; i + 1 < row.length; i += 2) pts.push([row[i] / 10, row[i + 1] / 10])
    if (!pts.some(([a, l], i) => inside(a, l) || (i > 0 && inside((a + pts[i - 1][0]) / 2, (l + pts[i - 1][1]) / 2)))) return [row]
    const out: number[][] = []
    let cur: number[] = []
    const close = () => { if (cur.length > 3) out.push([row[0], row[1] & ~1, row[2], ...cur]); cur = [] }
    pts.forEach(([a, l], i) => {
      const n = i ? Math.max(1, Math.ceil(Math.hypot(a - pts[i - 1][0], l - pts[i - 1][1]) / 2)) : 1
      for (let k = 1; k <= n; k++) {
        const f = k / n, pa = i ? pts[i - 1][0] + (a - pts[i - 1][0]) * f : a, pl = i ? pts[i - 1][1] + (l - pts[i - 1][1]) * f : l
        if (inside(pa, pl)) { close(); continue }
        const p = [Math.round(pa * 10), Math.round(pl * 10)]
        if (k === n || !cur.length || inside(pa + ((a - pa) / (n - k || 1)), pl + ((l - pl) / (n - k || 1)))) cur.push(...p)
      }
    })
    close()
    return out
  })
}

/** Takes the flat ground of a kit out of the surveyed part. Triangles over the rim stay. */
export function dropInsideLevels(acc: Acc, from: number, frame: LevelFrame, levels: LevelGround): void {
  const inside = (i: number) => {
    const x = acc.pos[i * 3], z = acc.pos[i * 3 + 2]
    return levelAt(levels, frame.fx * x + frame.fz * z, frame.lx * x + frame.lz * z) !== null
  }
  const kept = acc.idx.slice(0, from)
  for (let i = from; i < acc.idx.length; i += 3) if (![0, 1, 2].every((k) => inside(acc.idx[i + k]))) kept.push(acc.idx[i], acc.idx[i + 1], acc.idx[i + 2])
  acc.idx.length = 0
  for (const i of kept) acc.idx.push(i)
}

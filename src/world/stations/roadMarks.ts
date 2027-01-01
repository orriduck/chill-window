import type { Crossing } from '../crossings'
import type { RoadData, TownRoad, TownRoads } from './legRoads'
import type { PhotoPaint } from './roadPhoto'
import { EDGE_OFF, PHOTO_TINT, computeRoadMarkingLayout, type RoadLanes, type RoadMarkRule } from './roadMarkingRules'

/**
 * Plans the paint of the streets beside an open line from the map and the rule of the country.
 * The road material draws the lines along a street. The plan says where they stop, and adds the marks that stand at one place:
 * stop and yield lines, crossings, turn arrows, islands, and the wedge between a motorway and its ramp.
 */
export const MARK_NODE = { crossing: 0, stop: 1, yield: 2, signals: 3 } as const
/** What the map says about the paint, from tools/station-refs/roadMarks.mjs. */
export interface RoadMarkData {
  /** `roadsKey` of the streets that the rows count. */
  roads: string
  /** Number of the street, its lanes with, against and for both (0 or 1), and the turns of each lane from the left, with and against. */
  lanes: readonly (readonly [road: number, along: number, against: number, shared: number, turns?: string, turnsBack?: string])[]
  /** Kind, metres along the line, metres right of it, and 1 for an island in the crossing. */
  nodes: readonly (readonly [kind: number, past: number, right: number, island?: number])[]
}
export interface RoadMarkNode { kind: number; past: number; lateralM: number; island: boolean }

/** Green of the tint of a strip: white, the yellow of crossings, the yellow between the directions, and that one as a double line. */
export const STRIP_TINT = { white: 0.24, crossing: 0.3, centre: 0.38, twin: 0.46 } as const
export type MarkKind = 'line' | 'stop' | 'yield' | 'crossing' | 'arrow' | 'hatch' | 'dash' | 'island'
export interface RoadMark {
  kind: MarkKind
  road: TownRoad | Crossing
  /** Distance along the street, for the height of its deck. */
  d: number
  /** Convex pieces in world x and z. */
  pieces: { x: number; z: number }[][]
  /** Crossing: metres across and along for each corner of each piece. */
  span?: [number, number][][]
  halfM?: number
  /** One line of the photo along the middle of the pieces. */
  strip?: { widthM: number; tint: number }
}
/** Blue of the tint from one distance along the street to the next. */
export type RoadPaint = { from: number; to: number; tint: number }[]
/**
 * A stretch of a street where its lanes open or close, so that each line meets the line of the next piece. `across` are the lines of the
 * street in metres left of its middle, from the right edge. `a` and `b` are where they lie at both ends, as a share of the width from the right.
 */
export interface RoadTaper { from: number; to: number; halfM: number; across: readonly number[]; a: readonly number[]; b: readonly number[]; lanes?: RoadLanes; sidesA: Sides; sidesB: Sides }
/** Metres from the middle of a street to its left and its right edge. */
type Sides = readonly [left: number, right: number]
export interface RoadMarkPlan { paint: Map<TownRoad | Crossing, RoadPaint>; marks: RoadMark[]; tapers: Map<TownRoad | Crossing, RoadTaper[]>; bends: Map<TownRoad | Crossing, RoadBend> }
/** The cut that two pieces of one street share where they meet: left of the street, longer than 1 in a bend. */
export interface RoadBend { start?: Pt; end?: Pt }

interface Pt { x: number; z: number }
/** A street of the data inside a longer one. `flip` where it runs the other way. */
interface Part { road: TownRoad | Crossing; from: number; len: number; flip: boolean }
interface Line { parts: Part[]; cls: number; half: number; oneway: boolean; lanes?: RoadLanes; turns?: readonly [string, string]; photo: boolean; pts: Pt[]; run: number[]; len: number; bridge: boolean; deck: boolean }
/** One way out of a junction. `way` is 1 where the street leads away from it. */
interface Arm { line: Line; way: 1 | -1; d0: number; ux: number; uz: number }
/** A piece of a street on its way out of a junction, between two distances from it. */
interface Way { line: Line; way: 1 | -1; d0: number; from: number; to: number }

/** Lines are drawn up to this class. */
const LINED = 4
const PATH = 8, SERVICE = 9, LINK = 5, LAST_CLS = 10
const JOINT_M = 2.5, NODE_M = 1.6, SAME_NODE_M = 0.3, CELL_M = 8
const SNAP_M = 4.8
const CORNER_M = 1.5
const MOST_GAP_M = 24
/** Streets this straight to each other are one way through a junction. */
const THROUGH = -0.82
/** A ramp leaves at less than this angle. */
const ACUTE = 0.86
/** How far a way out of a junction is followed, and the longest street inside one. */
const WAY_M = 70, INSIDE_M = 30
/** A lane opens or closes over this length. */
const TAPER_M = 24
/** The edge line lies this far in from the kerb, as in the road material. */
const EDGE_LINE_M = 0.45
const SIGNAL_M = 14, NODE_ON_ARM_M = 30, NODE_ASIDE_M = 4
const EDGE_IN_M = 0.3
const ARROW_M = 5, ARROWS_AT_M = [3, 24], ARROW_LANE_M = 2.6
const GORE_M = 90, GORE_OPEN_M = 0.25, GORE_WIDE_M = 4.5
const LEVEL_STOP_M = 7.5
const ISLAND_M = [1.5, 7]
/** Widths in the photo from which a yellow line is a double one, and a line a wide one. */
const TWIN_M = 0.33, WIDE_M = 0.55
/** A strip follows the height of the street in pieces this long. */
const STRIP_STEP_M = 6

/** Changes when the streets change, so that old rows are never laid on new streets. */
export function roadsKey(d: RoadData): string {
  let h = 2166136261
  const text = d.data + JSON.stringify(d.direct ?? [])
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return (h >>> 0).toString(36)
}

/** Lays the rows of the map on the streets. Rows of other streets count for nothing. */
export function withRoadMarks(town: TownRoads, data: RoadData, marks: RoadMarkData, toGame: (m: number) => number): TownRoads {
  if (marks.roads !== roadsKey(data)) return town
  const rows = new Map(marks.lanes.map((r) => [r[0], r]))
  for (const road of town.roads) {
    const r = road.id === undefined ? undefined : rows.get(road.id)
    if (!r) continue
    if (r[1]) road.lanes = [r[1], r[2], r[3] === 1]
    if (r[4] || r[5]) road.turns = [r[4] ?? '', r[5] ?? '']
  }
  return { ...town, markNodes: marks.nodes.map(([kind, past, lateralM, island]) => ({ kind, past: toGame(past), lateralM, island: island === 1 })) }
}

/** The deck of a crossing has the lanes of the street that it carries on. */
export function crossingLanes(crossings: readonly Crossing[], roads: readonly TownRoad[]): void {
  const ends = new Map<string, { road: TownRoad; start: boolean }[]>(), key = (past: number, lateral: number) => `${Math.round(past / 3)},${Math.round(lateral / 3)}`
  for (const road of roads) if (road.lanes) for (const start of [true, false]) {
    const k = key(...road.points[start ? 0 : road.points.length - 1])
    ends.set(k, [...ends.get(k) ?? [], { road, start }])
  }
  for (const c of crossings) for (const first of [true, false]) {
    const p = c.points[first ? 0 : c.points.length - 1], x = Math.round(p.past / 3), z = Math.round(p.lat / 3)
    const hit = c.lanes ? undefined : [-1, 0, 1].flatMap((i) => [-1, 0, 1].flatMap((j) => ends.get(`${x + i},${z + j}`) ?? [])).find(({ road }) => road.cls === c.cls && road.oneway === c.oneway)
    if (!hit) continue
    const [along, against, shared] = hit.road.lanes!
    // Two streets that both start here run away from each other.
    c.lanes = hit.start === first && !c.oneway ? [against, along, shared] : [along, against, shared]
  }
}

/** Where the two directions of a street part, in metres to the left of its middle. */
export function centreOf(half: number, oneway: boolean, lanes?: RoadLanes): number {
  return oneway || !lanes ? 0 : -half + (lanes[0] / (lanes[0] + lanes[1] + (lanes[2] ? 1 : 0))) * 2 * half
}

const at = ({ pts, run, len }: Line, d: number): { x: number; z: number; ux: number; uz: number } => {
  const t = Math.min(len, Math.max(0, d))
  let i = 1
  while (i < run.length - 1 && run[i] < t) i++
  const a = pts[i - 1], b = pts[i], n = run[i] - run[i - 1] || 1, k = (t - run[i - 1]) / n
  return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, ux: (b.x - a.x) / n, uz: (b.z - a.z) / n }
}
/** A point `d` metres along a street and `left` metres beside its middle. */
const off = (line: Line, d: number, left: number): Pt => { const p = at(line, d); return { x: p.x + p.uz * left, z: p.z - p.ux * left } }
function nearest(line: Line, p: Pt): { d: number; off: number } {
  let best = { d: 0, off: Infinity }
  for (let i = 1; i < line.pts.length; i++) {
    const a = line.pts[i - 1], dx = line.pts[i].x - a.x, dz = line.pts[i].z - a.z, n = dx * dx + dz * dz || 1
    const t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.z - a.z) * dz) / n)), off = Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z)
    if (off < best.off) best = { d: line.run[i - 1] + t * Math.sqrt(n), off }
  }
  return best
}

class Grid<T> {
  private readonly cells = new Map<string, T[]>()
  constructor(private readonly size: number) {}
  add(p: Pt, v: T): void { const k = `${Math.floor(p.x / this.size)},${Math.floor(p.z / this.size)}`, l = this.cells.get(k); if (l) l.push(v); else this.cells.set(k, [v]) }
  all(): Iterable<T[]> { return this.cells.values() }
  near(p: Pt): T[] {
    const x = Math.floor(p.x / this.size), z = Math.floor(p.z / this.size)
    return [-1, 0, 1].flatMap((i) => [-1, 0, 1].flatMap((j) => this.cells.get(`${x + i},${z + j}`) ?? []))
  }
}

export function planRoadMarks(roads: readonly TownRoad[], crossings: readonly Crossing[], nodes: readonly RoadMarkNode[] | undefined, world: (past: number, lateralM: number) => Pt, rule: RoadMarkRule, photo?: PhotoPaint): RoadMarkPlan {
  const lines = joined(linesOf(roads, crossings, world)), plan: RoadMarkPlan = { paint: new Map(), marks: [], tapers: new Map(), bends: new Map() }
  const tints = new Map<Line, RoadPaint>(), onLine = new Map<Line, { kind: number; d: number; island: boolean }[]>()
  const spans = new Grid<Line>(40)
  for (const line of lines) {
    const seen = new Set<string>()
    for (let d = 0; d <= line.len + 20; d += 20) { const p = at(line, d), k = `${Math.floor(p.x / 40)},${Math.floor(p.z / 40)}`; if (!seen.has(k)) { seen.add(k); spans.add(p, line) } }
  }
  const signals: Pt[] = []
  for (const n of nodes ?? []) {
    const p = world(n.past, n.lateralM)
    if (n.kind === MARK_NODE.signals) { signals.push(p); continue }
    let best: { line: Line; d: number; off: number } | null = null
    for (const line of spans.near(p)) {
      if (line.cls > 7) continue
      const hit = nearest(line, p)
      if (hit.off < (best?.off ?? NODE_ASIDE_M)) best = { line, ...hit }
    }
    if (best) onLine.set(best.line, [...onLine.get(best.line) ?? [], { kind: n.kind, d: best.d, island: n.island }])
  }
  const signalAt = new Grid<Pt>(SIGNAL_M + 12)
  for (const s of signals) signalAt.add(s, s)
  const taken = new Grid<{ p: Pt; line: Line }>(CELL_M)
  const turnOff = (line: Line, from: number, to: number, tint = 1) => {
    const a = Math.max(0, Math.min(from, to)), b = Math.min(line.len, Math.max(from, to))
    if (b - a < 0.05) return
    const list = tints.get(line)
    if (list) list.push({ from: a, to: b, tint }); else tints.set(line, [{ from: a, to: b, tint }])
  }
  const used = new Set<object>(), shapes = new Map<Line, RoadTaper[]>()

  const junctions = junctionsOf(lines), next = new Map<string, Arm>(), end = (line: Line, last: boolean) => `${ids.get(line)},${last}`, ids = new Map(lines.map((l, i) => [l, i]))
  // One street in several pieces is one way into a junction.
  for (const [a, b] of junctions.filter((j) => j.length === 2)) if (a.line.cls === b.line.cls && a.line.oneway === b.line.oneway && a.ux * b.ux + a.uz * b.uz < -0.5) for (const [u, v] of [[a, b], [b, a]]) next.set(end(u.line, u.way < 0), v)
  for (const line of lines) for (const p of line.parts.slice(1)) bend({ line, way: -1, d0: p.from, ...away(line, p.from, -1) }, { line, way: 1, d0: p.from, ...away(line, p.from, 1) })
  // First the shape of the streets, then the marks that lie on it.
  for (const arms of junctions) junction(arms, true)
  for (const arms of junctions) junction(arms, false)
  // Short pieces inside a junction that no street goes on through stay bare.
  for (const line of lines) if (line.len < INSIDE_M && line.parts.every((p) => 'junction' in p.road && p.road.junction)) turnOff(line, 0, line.len)
  for (const [line, list] of onLine) for (const n of list) if (n.kind === MARK_NODE.crossing && !used.has(n)) { used.add(n); crossing(line, n.d, n.island) }
  for (const line of lines) if (line.deck) levelStops(line, line.parts[0].road as Crossing)
  for (const [line, list] of tints) for (const p of flatten(list)) for (const { road, from, len, flip } of line.parts) {
    const a = Math.max(0, p.from - from), b = Math.min(len, p.to - from)
    if (b - a < 0.02) continue
    const own = flip ? { from: len - b, to: len - a, tint: p.tint === EDGE_OFF.left ? EDGE_OFF.right : p.tint === EDGE_OFF.right ? EDGE_OFF.left : p.tint } : { from: a, to: b, tint: p.tint }
    plan.paint.set(road, [...plan.paint.get(road) ?? [], own].sort((u, v) => u.from - v.from))
  }
  for (const line of lines) if (line.photo) for (const { road, len } of line.parts) { plan.paint.set(road, [{ from: 0, to: len, tint: PHOTO_TINT }]); plan.tapers.delete(road) }
  if (photo) layPhoto(photo)
  return plan

  /** The street under a place in the photo: the camera sees a deck before the street below it. */
  function under(p: Pt): { line: Line; d: number } | null {
    let best: { line: Line; d: number; cost: number } | null = null
    for (const line of spans.near(p)) {
      if (line.cls === PATH) continue
      const hit = nearest(line, p), cost = hit.off / line.half - (line.bridge || line.deck ? 2 : 0)
      if (hit.off < line.half + 0.2 && cost < (best?.cost ?? Infinity)) best = { line, d: hit.d, cost }
    }
    return best
  }
  function layPhoto(paint: PhotoPaint): void {
    const place = ([past, lateral]: readonly [number, number]): Pt => world(past, lateral)
    for (const l of paint.lines) {
      const twin = l.yellow && rule.doubleCentre && !l.dashM && l.widthM > TWIN_M, widthM = twin ? 0.11 : l.widthM > WIDE_M ? 0.3 : 0.13, half = twin ? 0.36 : widthM / 2 + 0.1
      const strip = { widthM, tint: twin ? STRIP_TINT.twin : l.yellow ? (rule.doubleCentre ? STRIP_TINT.centre : STRIP_TINT.crossing) : STRIP_TINT.white }
      for (const [a, b] of strokesOf(l.points.map(place), l.dashM, l.gapM)) {
        const hit = under({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 })
        if (!hit) continue
        const corner = (p: Cut, side: number): Pt => ({ x: p.x + p.nx * side * half, z: p.z + p.nz * side * half })
        put(hit.line, hit.d, { kind: 'line', strip, pieces: [[corner(a, 1), corner(a, -1), corner(b, -1), corner(b, 1)]], span: [[[half, 10], [-half, 10], [-half, 10], [half, 10]]] }, true)
      }
    }
    for (const c of paint.crossings) {
      const a = place(c.ends[0]), b = place(c.ends[1]), wide = Math.hypot(b.x - a.x, b.z - a.z), hit = under({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 })
      if (!hit || wide < 1) continue
      const ux = (b.x - a.x) / wide, uz = (b.z - a.z) / wide, n = Math.max(2, Math.ceil(wide)), pieces: Pt[][] = [], span: [number, number][][] = [], halfM = wide / 2 + 0.2
      for (let i = 0; i < n; i++) for (const [k0, k1] of [[-0.5, 0], [0, 0.5]]) {
        const l0 = -halfM + (2 * halfM * i) / n, l1 = -halfM + (2 * halfM * (i + 1)) / n, corners = [[k0, l0], [k0, l1], [k1, l1], [k1, l0]]
        pieces.push(corners.map(([k, l]) => ({ x: (a.x + b.x) / 2 + ux * l - uz * k * c.deepM, z: (a.z + b.z) / 2 + uz * l + ux * k * c.deepM })))
        span.push(corners.map(([k, l]) => [l, (k + 0.5) * 3.2]))
      }
      put(hit.line, hit.d, { kind: 'crossing', pieces, span, halfM: halfM + 0.1 }, true)
    }
    for (const r of paint.arrows) {
      const a = place(r.tail), b = place(r.tip), n = Math.hypot(b.x - a.x, b.z - a.z) || 1, hit = under({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 })
      if (!hit) continue
      const { line, d } = hit, p = at(line, d), ux = (b.x - a.x) / n, uz = (b.z - a.z) / n, mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }, left = (mid.x - p.x) * p.uz - (mid.z - p.z) * p.ux
      const along = line.oneway || left < centreOf(line.half, false, line.lanes), way = (ux * p.ux + uz * p.uz > 0) === along ? 1 : -1, lanes = line.lanes ? (along ? line.lanes[0] : line.lanes[1]) : 0
      const said = line.turns?.[along ? 0 : 1]?.split('|') ?? [], [lo, hi] = laneSide(line, along ? -1 : 1), share = (along ? hi - left : left - lo) / (hi - lo)
      const turn = (said.length === lanes && said[Math.floor(share * lanes)]) || r.turn
      for (const piece of arrowPieces(turn)) put(line, d, { kind: 'arrow', pieces: [piece.map(([k, l]) => ({ x: mid.x + way * (ux * (k - 2.5) + uz * l), z: mid.z + way * (uz * (k - 2.5) - ux * l) }))] }, true)
    }
  }

  function put(line: Line, d: number, mark: Omit<RoadMark, 'road' | 'd'>, fromPhoto = false): void {
    if (line.photo && !fromPhoto) return
    const { road, from, len, flip } = line.parts.find((p) => d <= p.from + p.len) ?? line.parts[line.parts.length - 1], own = Math.min(len, Math.max(0, d - from))
    plan.marks.push({ ...mark, road, d: flip ? len - own : own })
  }

  function waysOut(a: Arm): Way[] {
    const out: Way[] = [], seen = new Set<Line>()
    let here: Arm | undefined = a, from = 0
    while (here && from < WAY_M && !seen.has(here.line)) {
      const len = here.way > 0 ? here.line.len - here.d0 : here.d0
      out.push({ line: here.line, way: here.way, d0: here.d0, from, to: from + len })
      seen.add(here.line)
      from += len
      here = next.get(end(here.line, here.way > 0))
    }
    return out
  }
  function openWay(ways: readonly Way[], from: number, to: number): void {
    for (const w of ways) if (w.to > from && w.from < to) turnOff(w.line, w.d0 + w.way * (Math.max(from, w.from) - w.from), w.d0 + w.way * (Math.min(to, w.to) - w.from))
  }

  function junction(arms: Arm[], shaping: boolean): void {
    const cars = arms.filter((a) => a.line.cls !== PATH)
    if (cars.length < 2) return
    if (cars.length === 2) {
      if (shaping) goOn(cars[0], cars[1]); else laneDrop(cars[0], cars[1])
      return
    }
    const p = at(cars[0].line, cars[0].d0), widest = Math.max(...cars.map((a) => a.line.half))
    const lights = signalAt.near(p).some((s) => Math.hypot(s.x - p.x, s.z - p.z) < SIGNAL_M + widest)
    let through: [Arm, Arm] | null = null, score = Infinity
    for (const [i, a] of cars.entries()) for (const b of cars.slice(i + 1)) {
      const dot = a.ux * b.ux + a.uz * b.uz, s = (a.line.cls + b.line.cls) * 4 + Math.abs(a.line.cls - b.line.cls) * 8 + dot
      if (dot < THROUGH && s < score) { score = s; through = [a, b] }
    }
    const main = through ? Math.max(through[0].line.cls, through[1].line.cls) : -1
    const side = cars.filter((a) => !through?.includes(a))
    const ramps = side.filter((a) => through && (main <= 1 || a.line.cls === LINK) && a.line.oneway && through.some((t) => t.ux * a.ux + t.uz * a.uz > ACUTE))
    if (!shaping) for (const r of ramps) wedge(r, through!.find((t) => t.ux * r.ux + t.uz * r.uz > ACUTE)!)
    const fork = !through && cars.length === 3 && cars.every((a) => a.line.cls <= LINK)
    if (fork) {
      for (const [i, a] of cars.entries()) for (const b of cars.slice(i + 1)) if (a.ux * b.ux + a.uz * b.uz > ACUTE) { if (!shaping) wedge(a, b); return }
    }
    // One street parts into its two carriageways.
    const split = !lights && cars.length === 3 && cars.filter((a) => a.line.oneway).length === 2 && cars.every((a) => a.line.cls <= 4)
    if (split) {
      const [a, b] = cars.filter((c) => c.line.oneway)
      if (a.way === -b.way && a.ux * b.ux + a.uz * b.uz > 0.7) { if (shaping) part(a, b, cars.find((c) => !c.line.oneway)!); return }
    }
    const rest = side.filter((a) => !ramps.includes(a))
    if (!rest.length && ramps.length) { if (shaping) goOn(through![0], through![1]); return }
    // The line of a main street goes on past a small one, and past the foot of a T.
    const keeps = Boolean(through) && !lights && (cars.length === 3 || rest.every((a) => a.line.cls > main || a.line.cls === SERVICE))
    if (shaping) { if (keeps) goOn(through![0], through![1]); return }
    for (const a of cars) {
      if (ramps.includes(a)) continue
      const isMain = through?.includes(a) ?? false, ways = waysOut(a), room = ways[ways.length - 1].to
      if (keeps && isMain) {
        for (const b of rest) mouth(a, ways, b)
        mapped(a, ways, 0, null, cars, lights)
        continue
      }
      const gap = clearOf(a, cars.filter((b) => !ramps.includes(b)))
      // Between the two carriageways of one junction nothing stops.
      if (lights && room < INSIDE_M && litAt(ways[ways.length - 1])) { openWay(ways, 0, room); continue }
      openWay(ways, 0, Math.min(gap, room))
      const car = a.line.cls <= 7
      mapped(a, ways, gap, !car ? null : lights ? 'stop' : keeps ? (main <= rule.minorFromCls ? rule.minor : null) : a.line.cls <= 4 && rule.minor === 'stop' ? 'stop' : null, cars, lights)
    }
  }

  /** The edge line of a main street opens where a small one runs into it. */
  function mouth(a: Arm, ways: readonly Way[], b: Arm): void {
    const cross = b.ux * a.uz - b.uz * a.ux, sin = Math.abs(cross), cos = a.ux * b.ux + a.uz * b.uz
    if (sin < 0.3) return
    const reach = (b.line.half + a.line.half * Math.max(0, cos)) / sin + 0.6
    for (const w of ways) if (w.from < reach) turnOff(w.line, w.d0, w.d0 + w.way * (Math.min(reach, w.to) - w.from), (w.way > 0) === (cross > 0) ? EDGE_OFF.left : EDGE_OFF.right)
  }

  function litAt(w: Way): boolean {
    const p = at(w.line, w.way > 0 ? w.line.len : 0)
    return signalAt.near(p).some((s) => Math.hypot(s.x - p.x, s.z - p.z) < SIGNAL_M + w.line.half)
  }

  /** Crossing, line and arrows on one way into a junction. `byRule` is the line that the country asks for. */
  function mapped(a: Arm, ways: readonly Way[], gap: number, byRule: 'stop' | 'yield' | null, cars: readonly Arm[], lights: boolean): void {
    const room = ways[ways.length - 1].to, far = Math.min(NODE_ON_ARM_M, Math.max(room * 0.6, 6))
    const here = ways.flatMap((w) => (onLine.get(w.line) ?? []).map((n) => ({ n, at: w.from + (n.d - w.d0) * w.way })).filter(({ n, at: d }) => !used.has(n) && d > w.from - 0.01 && d > 0.5 && d < far))
    const place = (d: number) => { const w = ways.find((k) => d <= k.to) ?? ways[ways.length - 1]; return { line: w.line, way: w.way, d: w.d0 + w.way * (d - w.from) } }
    let edge = gap
    const walk = here.find(({ n }) => n.kind === MARK_NODE.crossing), guess = !nodes && lights && a.line.cls <= 4 && cars.length > 3
    if ((walk || guess) && room > gap + rule.crossingM + 1) {
      const d = Math.max(walk ? walk.at : 0, gap + rule.crossingM / 2 + 0.3), p = place(d)
      if (walk) used.add(walk.n)
      if (crossing(p.line, p.d, walk?.n.island ?? false)) edge = d + rule.crossingM / 2 + rule.stopBackM
    }
    if (a.line.oneway && a.way > 0) return
    const sign = here.find(({ n }) => n.kind === MARK_NODE.stop || n.kind === MARK_NODE.yield)
    if (sign) used.add(sign.n)
    const what = sign ? (sign.n.kind === MARK_NODE.stop ? 'stop' : 'yield') : byRule, back = edge + 0.4
    if (!what || room < back + rule.stopM + 2) return
    const p = place(back + rule.stopM / 2)
    bar(p.line, p.d, p.way, what)
    openWay(ways, 0, back)
    arrows(a, place, back + rule.stopM, room, cars)
  }

  /** Right half of the street for who drives toward the junction, as metres left of the middle. */
  function laneSide(line: Line, way: 1 | -1): [number, number] {
    const edge = line.half - EDGE_IN_M
    if (line.oneway) return [-edge, edge]
    const c = centreOf(line.half, false, line.lanes), shared = line.lanes?.[2] ? (2 * line.half) / (line.lanes[0] + line.lanes[1] + 1) : 0
    return way < 0 ? [-edge, c - 0.15] : [c + shared + 0.15, edge]
  }

  function bar(line: Line, d: number, way: 1 | -1, what: 'stop' | 'yield'): void {
    const [lo, hi] = laneSide(line, way), pieces: Pt[][] = []
    const quad = (l0: number, l1: number, half: number) => pieces.push([beside(line, d - half, l0), beside(line, d - half, l1), beside(line, d + half, l1), beside(line, d + half, l0)])
    if (what === 'stop') { const n = Math.max(1, Math.ceil((hi - lo) / 2)); for (let i = 0; i < n; i++) quad(lo + ((hi - lo) * i) / n, lo + ((hi - lo) * (i + 1)) / n, rule.stopM / 2) }
    else if (rule.yield === 'dashes') for (let l = lo; l + 0.45 <= hi; l += 0.75) quad(l, l + 0.5, rule.stopM / 2)
    // The tip points at the driver, away from the junction.
    else for (let l = lo; l + 0.45 <= hi; l += 0.75) pieces.push([beside(line, d - way * 0.35, l), beside(line, d - way * 0.35, l + 0.5), beside(line, d + way * 0.35, l + 0.25)])
    if (pieces.length) put(line, d, { kind: what, pieces })
  }

  function crossing(line: Line, wish: number, island: boolean): boolean {
    // A street comes in pieces, and a crossing lies on one of them.
    const half = rule.crossingM / 2, d = Math.min(line.len - half - 0.1, Math.max(half + 0.1, wish)), p = at(line, d)
    if (d < half || line.half < 1.6) return false
    if (taken.near(p).some((t) => Math.hypot(t.p.x - p.x, t.p.z - p.z) < rule.crossingM + 1)) return false
    taken.add(p, { p, line })
    const w = line.half - 0.1, n = Math.max(2, Math.ceil(w)), pieces: Pt[][] = [], span: [number, number][][] = []
    for (let i = 0; i < n; i++) for (const [k0, k1] of [[-half, 0], [0, half]]) {
      const l0 = -w + (2 * w * i) / n, l1 = -w + (2 * w * (i + 1)) / n, corners = [[k0, l0], [k0, l1], [k1, l1], [k1, l0]]
      pieces.push(corners.map(([k, l]) => beside(line, d + k, l)))
      // The stripes of the material are as long as its crossing of 3.25 m.
      span.push(corners.map(([k, l]) => [l, ((k + half) / rule.crossingM) * 3.2]))
    }
    put(line, d, { kind: 'crossing', pieces, span, halfM: line.half })
    turnOff(line, d - half - 0.3, d + half + 0.3)
    if (island && !line.oneway && line.half > 4) {
      const c = centreOf(line.half, false, line.lanes), [wide, long] = ISLAND_M
      for (const s of [-1, 1]) if (d + s * (half + long) > 0 && d + s * (half + long) < line.len) put(line, d + s * (half + long / 2), { kind: 'island', pieces: [[[0, -1], [0, 1], [1, 0.5], [1, -0.5]].map(([k, l]) => beside(line, d + s * (half + 0.3 + k * long * 0.5), c + (l * wide) / 2))] })
    }
    return true
  }

  function arrows(a: Arm, place: (d: number) => { line: Line; way: 1 | -1; d: number }, back: number, room: number, cars: readonly Arm[]): void {
    for (const step of ARROWS_AT_M) {
      const d = back + step
      if (room < d + ARROW_M + (step === ARROWS_AT_M[0] ? 2 : 12)) break
      const { line, way, d: tail } = place(d + ARROW_M), toward = way < 0, lanes = line.lanes ? (toward ? line.lanes[0] : line.lanes[1]) : 0
      const said = line.turns?.[toward ? 0 : 1]?.split('|') ?? []
      let turns = said.length === lanes ? said : []
      if (!turns.length && lanes >= 2) {
        // Nobody goes straight on at the end of a street.
        const out = cars.filter((b) => b !== a).map((b) => ({ dot: -(a.ux * b.ux + a.uz * b.uz), turn: a.uz * b.ux - a.ux * b.uz }))
        if (out.length === 2 && out.every((w) => Math.abs(w.dot) < 0.5) && out[0].turn * out[1].turn < 0) turns = Array.from({ length: lanes }, (_, i) => (i === 0 ? 'left' : i === lanes - 1 ? 'right' : ''))
      }
      const [lo, hi] = laneSide(line, way), width = (hi - lo) / lanes
      if (!turns.some(Boolean) || width < ARROW_LANE_M) continue
      for (const [i, turn] of turns.entries()) {
        // Lanes count from the left of the driver.
        const l = toward ? hi - width * (i + 0.5) : lo + width * (i + 0.5), flip = toward ? 1 : -1
        for (const piece of arrowPieces(turn)) put(line, tail, { kind: 'arrow', pieces: [piece.map(([k, left]) => beside(line, tail - way * k, l + flip * left))] })
      }
    }
  }

  /** Two pieces of one street. */
  function goOn(a: Arm, b: Arm): void { join(a, b); bend(a, b) }
  function away(line: Line, d: number, way: 1 | -1): { ux: number; uz: number } {
    const p = at(line, d + way * 0.01)
    return { ux: p.ux * way, uz: p.uz * way }
  }

  /** Both pieces end on the line that halves their angle, so that no edge jumps in a bend. */
  function bend(a: Arm, b: Arm): void {
    const arms = [a, b].map((arm) => {
      const { ux, uz } = away(arm.line, arm.d0, arm.way), part = arm.line.parts.find((p) => Math.abs((arm.way > 0 ? p.from : p.from + p.len) - arm.d0) < 0.05)
      return { ux, uz, part, half: arm.line.half, room: part ? Math.min(part.len, 5) : 0, deck: arm.line.deck, p: at(arm.line, arm.d0), start: part && (arm.way > 0) !== part.flip }
    }), [u, v] = arms
    if (u.deck !== v.deck) { squareTo(u.deck ? b : a, u.deck ? a : b); return }
    if (u.deck || !u.part || !v.part || Math.hypot(u.p.x - v.p.x, u.p.z - v.p.z) > 0.05) return
    const dot = u.ux * v.ux + u.uz * v.uz
    if (dot > -0.5 || dot < -0.99999) return
    const n = Math.hypot(u.ux - v.ux, u.uz - v.uz), bx = (u.ux - v.ux) / n, bz = (u.uz - v.uz) / n, scale = 1 / (bx * u.ux + bz * u.uz)
    if (Math.min(u.half, v.half) * Math.sqrt(scale * scale - 1) > Math.min(u.room, v.room) * 0.7) return
    for (const [k, arm] of arms.entries()) {
      // Left of the way from the second piece to the first one, turned for a street that runs against it.
      const sign = (k === 0) === arm.start ? 1 : -1, own = plan.bends.get(arm.part!.road) ?? {}
      own[arm.start ? 'start' : 'end'] = { x: bz * scale * sign, z: -bx * scale * sign }
      plan.bends.set(arm.part!.road, own)
    }
  }

  /** Where two pieces of one street differ in width or lanes, both close to the lanes that they share. A deck keeps its own, and its street comes to it. */
  function join(a: Arm, b: Arm): void {
    if (a.ux * b.ux + a.uz * b.uz > THROUGH || a.line.oneway !== b.line.oneway || Math.max(a.line.cls, b.line.cls) > 7) return
    for (const [own, other] of [[a, b], [b, a]]) {
      const { line } = own, last = own.way < 0, deck = other.line.deck, mine = lanesOf(line), theirs = lanesOf(other.line), lined = line.cls <= LINED && other.line.cls <= LINED
      const next: RoadLanes = !lined ? mine : other.way === own.way ? [theirs[1], theirs[0], theirs[2]] : theirs, half = deck ? other.line.half : Math.min(line.half, other.line.half)
      const common: RoadLanes = [Math.min(mine[0], next[0]), Math.min(mine[1], next[1]), mine[2] && next[2]]
      if (Math.abs(line.half - half) < 0.05 && common.join() === mine.join() && !(deck && next.join() !== mine.join())) continue
      if (deck && common.join() === mine.join()) taper(own, [half, half], next, linesAcross(line, half, next), sharedLines(next, mine, line.oneway, !last).map((i) => linesAcross(line, line.half, mine)[i]), half)
      else taper(own, [half, half], mine, sharedLines(mine, common, line.oneway, last).map((i) => linesAcross(line, half, common)[i]), linesAcross(line, line.half, mine), line.half)
    }
  }

  /** One street parts into two carriageways: both start on its middle, so that the centre line opens into their inner edges. */
  function part(a: Arm, b: Arm, whole: Arm): void {
    const spot = (arm: Arm, d: number) => at(arm.line, arm.d0 + arm.way * d), room = Math.min(GORE_M, ...[a, b].map((arm) => (arm.way < 0 ? arm.d0 : arm.line.len - arm.d0) * 0.5)), steps = [0]
    const apart = (d: number) => { const p = spot(a, d), q = spot(b, d); return Math.hypot(p.x - q.x, p.z - q.z) / 2 }, whole2 = Math.max(a.line.half, b.line.half)
    while (steps[steps.length - 1] + 4 < room && apart(steps[steps.length - 1]) < whole2) steps.push(steps[steps.length - 1] + 4)
    if (steps.length < 2) return
    for (const arm of [a, b]) {
      const { half } = arm.line, lanes = lanesOf(arm.line), outer = (d: number) => whole.line.half + (half - whole.line.half) * Math.min(1, d / TAPER_M)
      shape(arm, lanes, half, steps.map((d, i) => { const sides: Sides = i === steps.length - 1 ? [half, half] : [Math.max(0.2, Math.min(half, apart(d) - 0.05)), outer(d)]; return { d, sides, rows: linesAcross(arm.line, (sides[0] + sides[1]) / 2, lanes) } }))
      squareTo(arm, whole)
    }
  }

  /** The last row of a street stands square to the street that it comes from. */
  function squareTo(own: Arm, other: Arm): void {
    const piece = own.line.parts.find((p) => Math.abs((own.way > 0 ? p.from : p.from + p.len) - own.d0) < 0.05), u = away(own.line, own.d0, own.way), v = away(other.line, other.d0, other.way), dot = u.ux * v.ux + u.uz * v.uz
    if (!piece || own.line.deck || Math.abs(dot) < 0.7) return
    const sign = Math.sign(dot) * own.way * (piece.flip ? -1 : 1), start = (own.way > 0) !== piece.flip
    plan.bends.set(piece.road, { ...plan.bends.get(piece.road), [start ? 'start' : 'end']: { x: v.uz * sign, z: -v.ux * sign } })
  }

  /** `near` are the lines at the joint and `far` those of the street itself, both in metres left of the middle of the asphalt there. */
  function taper(own: Arm, sides: Sides, lanes: RoadLanes, near: readonly number[], far: readonly number[], halfM: number): void {
    const { line } = own, len = Math.min(TAPER_M, (own.way < 0 ? own.d0 : line.len - own.d0) * 0.5)
    shape(own, lanes, halfM, [{ d: 0, sides, rows: near }, { d: len, sides: [line.half, line.half], rows: far }])
  }

  /** Each row says how wide the street is at a distance from the joint and where its lines lie. */
  function shape(own: Arm, lanes: RoadLanes, halfM: number, rows: readonly { d: number; sides: Sides; rows: readonly number[] }[]): void {
    const { line } = own, last = own.way < 0
    if (line.deck || rows[rows.length - 1].d < 1 || (own.d0 > NODE_M && own.d0 < line.len - NODE_M)) return
    const across = linesAcross(line, halfM, lanes), share = (x: number, [l, r]: Sides) => Math.min(1, Math.max(0, x / (l + r) + 0.5))
    const all = rows.map((row) => ({ at: own.d0 + own.way * row.d, sides: row.sides, rows: row.rows.map((x) => share(x, row.sides)) }))
    if (last) all.reverse()
    const mix = (u: readonly number[], v: readonly number[], k: number) => u.map((x, i) => x + (v[i] - x) * k), turn = ([l, r]: Sides): Sides => [r, l], back = (q: readonly number[]) => q.map((x) => 1 - x).reverse()
    for (let n = 1; n < all.length; n++) {
      const [p, q] = [all[n - 1], all[n]], zone: RoadTaper = { from: p.at, to: q.at, halfM, lanes, across, a: p.rows, b: q.rows, sidesA: p.sides, sidesB: q.sides }
      shapes.set(line, [...shapes.get(line) ?? [], zone])
      for (const { road, from, len: long, flip } of line.parts) {
        const t0 = Math.max(0, zone.from - from), t1 = Math.min(long, zone.to - from)
        if (t1 - t0 < 0.05) continue
        const at = (d: number) => { const k = (d + from - zone.from) / (zone.to - zone.from), [l, r] = mix(zone.sidesA, zone.sidesB, k); return { rows: mix(zone.a, zone.b, k), sides: [l, r] as Sides } }, [u, v] = [at(t0), at(t1)]
        const piece: RoadTaper = flip ? { from: long - t1, to: long - t0, halfM, lanes: [lanes[1], lanes[0], lanes[2]], across: across.map((x) => -x).reverse(), a: back(v.rows), b: back(u.rows), sidesA: turn(v.sides), sidesB: turn(u.sides) } : { from: t0, to: t1, halfM, lanes, across, a: u.rows, b: v.rows, sidesA: u.sides, sidesB: v.sides }
        plan.tapers.set(road, [...plan.tapers.get(road) ?? [], piece].sort((a, b) => a.from - b.from))
      }
    }
  }

  /** A point of a street by its usual width, moved with the lanes where they open or close. */
  function beside(line: Line, d: number, left: number): Pt {
    const zone = shapes.get(line)?.find((z) => d >= z.from && d <= z.to)
    if (!zone) return off(line, d, left)
    const k = (d - zone.from) / (zone.to - zone.from), rows = zone.a.map((v, i) => v + (zone.b[i] - v) * k), [l, r] = [0, 1].map((i) => zone.sidesA[i] + (zone.sidesB[i] - zone.sidesA[i]) * k), x = (left * zone.halfM) / line.half
    let i = 1
    while (i < zone.across.length - 1 && zone.across[i] < x) i++
    const a = zone.across[i - 1], t = (x - a) / (zone.across[i] - a || 1)
    return off(line, d, (rows[i - 1] + (rows[i] - rows[i - 1]) * t) * (l + r) - r)
  }

  function lanesOf(line: Line): RoadLanes {
    if (line.lanes) return line.lanes
    const { lanes } = computeRoadMarkingLayout({ cls: line.cls, halfW: line.half, oneway: line.oneway, doubleCentreRule: rule.doubleCentre })
    return line.oneway ? [lanes, 0, false] : [lanes / 2, lanes / 2, false]
  }

  /** Every line across a street from its right edge, with the kerbs. */
  function linesAcross({ cls, oneway }: Line, half: number, lanes: RoadLanes): number[] {
    const { paved, laneW } = computeRoadMarkingLayout({ cls, halfW: half, oneway, doubleCentreRule: rule.doubleCentre, known: lanes }), n = lanes[0] + lanes[1] + (lanes[2] ? 1 : 0)
    const edge = cls === 0 && oneway ? Math.min(half, paved) : half - EDGE_LINE_M
    return [-half, -edge, ...Array.from({ length: n - 1 }, (_, i) => (i + 1) * laneW - paved), edge, half]
  }

  /** The lane that ends gets two arrows that point to the next one. */
  function laneDrop(a: Arm, b: Arm): void {
    if (a.ux * b.ux + a.uz * b.uz > THROUGH || a.line.cls !== b.line.cls || a.line.oneway !== b.line.oneway) return
    for (const [from, to] of [[a, b], [b, a]]) {
      const before = lanesInto(from), after = lanesInto({ ...to, way: -to.way as 1 | -1 })
      if (!before || !after || before <= after || (from.line.oneway && from.way > 0)) continue
      const { line } = from, room = from.way > 0 ? line.len - from.d0 : from.d0, [lo, hi] = laneSide(line, from.way), width = (hi - lo) / before, flip = from.way < 0 ? 1 : -1
      for (const d of [12, 40]) if (room > d + ARROW_M + 2) {
        const tail = from.d0 + from.way * (d + ARROW_M), l = from.way < 0 ? lo + width / 2 : hi - width / 2
        for (const piece of arrowPieces('merge_to_left')) put(line, tail, { kind: 'arrow', pieces: [piece.map(([k, left]) => beside(line, tail - from.way * k, l + flip * left))] })
      }
    }
  }

  /** Between a main road and its ramp: the edge line opens to wide dashes, then the wedge starts. */
  function wedge(ramp: Arm, main: Arm): void {
    const ways = new Map([ramp, main].map((a) => [a, waysOut(a)])), room = Math.min(GORE_M, ...[...ways.values()].map((w) => w[w.length - 1].to))
    const place = (a: Arm, d: number) => { const list = ways.get(a)!, w = list.find((k) => d <= k.to) ?? list[list.length - 1]; return { ...w, d: w.d0 + w.way * (d - w.from) } }
    // Left and right are those of the first piece, whichever way the next one is drawn.
    const spot = (a: Arm, d: number) => { const w = place(a, d), p = at(w.line, w.d), s = w.way * a.way; return { x: p.x, z: p.z, ux: p.ux * s, uz: p.uz * s, half: w.line.half } }
    const on = (a: Arm, d: number, left: number) => { const p = spot(a, d); return { x: p.x + p.uz * left, z: p.z - p.ux * left } }
    // Side of the main road where the ramp lies, in its own left.
    const far = spot(ramp, Math.min(room, 30)), m = spot(main, Math.min(room, 30))
    const side = Math.sign((far.x - m.x) * m.uz - (far.z - m.z) * m.ux) || 1, inner = Math.sign((m.x - far.x) * far.uz - (m.z - far.z) * far.ux) || -side
    const gapAt = (d: number) => { const n = spot(main, d), p = on(main, d, side * n.half), q = on(ramp, d, inner * spot(ramp, d).half); return ((q.x - p.x) * n.uz - (q.z - p.z) * n.ux) * side }
    let open = 0
    while (open < room && gapAt(open) < GORE_OPEN_M) open += 1
    const openEdge = (a: Arm, s: number) => { for (const w of ways.get(a)!) if (w.from < open) turnOff(w.line, w.d0, w.d0 + w.way * (Math.min(open, w.to) - w.from), s * w.way * a.way < 0 ? EDGE_OFF.right : EDGE_OFF.left) }
    openEdge(main, side)
    openEdge(ramp, inner)
    const [wide, line, gap] = rule.rampDash, edge = side * (main.line.half - 0.45)
    for (let d = 1; d + line < open; d += line + gap) put(main.line, main.d0 + main.way * d, { kind: 'dash', pieces: [[on(main, d, edge - wide / 2), on(main, d, edge + wide / 2), on(main, d + line, edge + wide / 2), on(main, d + line, edge - wide / 2)]] })
    if (!rule.hatchPitchM) return
    for (let d = open + 2; d + 2 < room && gapAt(d) < GORE_WIDE_M; d += rule.hatchPitchM) {
      const w = gapAt(d)
      if (w < 0.8) continue
      const p = (t: number, k: number) => { const a = on(main, d + k, side * main.line.half), b = on(ramp, d + k, inner * ramp.line.half); return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t } }
      put(main.line, main.d0 + main.way * d, { kind: 'hatch', pieces: [[p(0.05, 0), p(0.5, 1), p(0.5, 1.7), p(0.05, 0.7)], [p(0.5, 1), p(0.95, 0), p(0.95, 0.7), p(0.5, 1.7)]] })
    }
  }

  function levelStops(line: Line, c: Crossing): void {
    const mid = line.run[c.mid]
    if (c.kind !== 'level' || c.cls > 7 || line.half < 1.6) return
    const p = at(line, mid), rail = world(c.points[c.mid].past + 1, 0), zero = world(c.points[c.mid].past, 0)
    const sin = Math.max(0.35, Math.abs((rail.x - zero.x) * p.uz - (rail.z - zero.z) * p.ux)), back = LEVEL_STOP_M / sin + line.half * Math.sqrt(1 - Math.min(1, sin) ** 2)
    for (const way of [1, -1] as const) {
      const d = mid + way * back
      if ((line.oneway && way > 0) || d < 1 || d > line.len - 1) continue
      bar(line, d, way, 'stop')
    }
  }
}

/** For each line of a street the line of the joint that it runs into. A lane that ends closes at the kerb, a new one opens beside the middle. */
function sharedLines(own: RoadLanes, joint: RoadLanes, oneway: boolean, last: boolean): number[] {
  const side = (n: number, k: number, ends: boolean) => Array.from({ length: n + 1 }, (_, i) => (ends ? Math.max(0, i - (n - k)) : Math.min(i, k)))
  const right = side(own[0], joint[0], last || oneway), left = side(own[1], joint[1], !last), middle = joint[0] + (joint[2] ? 1 : 0), all = middle + joint[1]
  const rows = oneway ? right : [...right, ...(own[2] ? left : left.slice(0, -1)).map((i) => all - i).reverse()]
  return [0, ...rows.map((i) => i + 1), all + 2]
}

const lanesInto = ({ line, way }: Pick<Arm, 'line' | 'way'>): number => (line.lanes ? (way < 0 ? line.lanes[0] : line.lanes[1]) : 0)

function linesOf(roads: readonly TownRoad[], crossings: readonly Crossing[], world: (past: number, lateralM: number) => Pt): Line[] {
  const out: Line[] = []
  const add = (road: TownRoad | Crossing, half: number, pts: Pt[], deck: boolean, bridge: boolean) => {
    const run = [0]
    for (let i = 1; i < pts.length; i++) run.push(run[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z))
    const len = run[run.length - 1]
    if (len > 0.5) out.push({ parts: [{ road, from: 0, len, flip: false }], cls: road.cls, half, oneway: road.oneway, lanes: road.lanes, turns: 'turns' in road ? road.turns : undefined, photo: 'photo' in road && road.photo === true, pts, run, len, bridge, deck })
  }
  for (const r of roads) if (r.cls <= LAST_CLS) add(r, r.halfM, r.points.map(([p, l]) => world(p, l)), false, Boolean(r.bridge))
  for (const c of crossings) if (c.kind !== 'water' && c.cls <= LAST_CLS) add(c, c.halfM, c.points.map((p) => world(p.past, p.lat)), true, c.kind === 'over')
  return out
}

/** The data cut a street at each of its tags. Pieces that carry the same paint become one street again. */
function joined(lines: readonly Line[]): Line[] {
  const grid = new Grid<{ line: Line; p: Pt }>(4), out: Line[] = [], done = new Set<Line>()
  for (const line of lines) if (line.cls !== PATH) for (const p of line.pts) grid.add(p, { line, p })
  /** The one piece that goes on from the end of a street, when it is the same street. */
  const after = (line: Line, last: boolean, own: Set<Line>): Line | null => {
    const p = line.pts[last ? line.pts.length - 1 : 0], [other, more] = new Set(grid.near(p).filter((o) => !own.has(o.line) && Math.hypot(o.p.x - p.x, o.p.z - p.z) < NODE_M).map((o) => o.line))
    if (!other || more || line.cls === PATH || line.deck || other.deck || done.has(other)) return null
    const [a, b] = [other.pts[0], other.pts[other.pts.length - 1]].map((q) => Math.hypot(q.x - p.x, q.z - p.z) < SAME_NODE_M)
    if (a === b) return null
    const next = (last ? b : a) ? turned(other) : other
    if (next !== other && line.oneway) return null
    if (next.cls !== line.cls || next.half !== line.half || next.oneway !== line.oneway || next.bridge !== line.bridge || next.photo !== line.photo || next.lanes?.join() !== line.lanes?.join()) return null
    const u = at(line, last ? line.len : 0), v = at(next, last ? 0 : next.len)
    if (u.ux * v.ux + u.uz * v.uz < 0.5) return null
    done.add(other)
    own.add(other)
    return next
  }
  for (const first of lines) {
    if (done.has(first)) continue
    done.add(first)
    let line = first
    const own = new Set([first])
    for (const last of [true, false]) for (let next = after(line, last, own); next; next = after(line, last, own)) line = last ? chain(line, next) : chain(next, line)
    out.push(line)
  }
  return out
}
function turned(line: Line): Line {
  const { len, lanes, turns } = line
  return { ...line, pts: [...line.pts].reverse(), run: line.run.map((d) => len - d).reverse(), lanes: lanes && [lanes[1], lanes[0], lanes[2]], turns: turns && [turns[1], turns[0]], parts: line.parts.map((p) => ({ ...p, from: len - p.from - p.len, flip: !p.flip })).reverse() }
}
const chain = (a: Line, b: Line): Line => ({ ...a, pts: [...a.pts, ...b.pts.slice(1)], run: [...a.run, ...b.run.slice(1).map((d) => d + a.len)], len: a.len + b.len, turns: a.turns || b.turns ? [b.turns?.[0] || a.turns?.[0] || '', a.turns?.[1] || b.turns?.[1] || ''] : undefined, parts: [...a.parts, ...b.parts.map((p) => ({ ...p, from: p.from + a.len }))] })

/** Streets that meet in one point, each with its ways out. */
function junctionsOf(lines: readonly Line[]): Arm[][] {
  interface Entry { line: Line; d: number; p: Pt; end: boolean }
  const grid = new Grid<Entry>(4), entries: Entry[] = []
  for (const line of lines) line.pts.forEach((p, i) => { const e = { line, d: line.run[i], p, end: i === 0 || i === line.pts.length - 1 }; entries.push(e); grid.add(p, e) })
  const done = new Set<Entry>(), out: Arm[][] = [], segments = new Grid<{ line: Line; i: number }>(24), met = new Set<string>(), ids = new Map(lines.map((l, i) => [l, i]))
  for (const line of lines) for (let i = 1; i < line.pts.length; i++) for (let d = line.run[i - 1]; ; d = Math.min(line.run[i], d + 20)) { segments.add(at(line, d), { line, i }); if (d >= line.run[i]) break }
  const sameAs = (e: Entry) => grid.near(e.p).filter((o) => !done.has(o) && (o === e || (o.line !== e.line && Math.hypot(o.p.x - e.p.x, o.p.z - e.p.z) < (e.end || o.end ? NODE_M : SAME_NODE_M) && (e.end || o.end || o.line.bridge === e.line.bridge))))
  const pair = (a: Line, b: Line) => { const [i, j] = [ids.get(a)!, ids.get(b)!]; return i < j ? `${i},${j}` : `${j},${i}` }
  // A street that stops just short of another one runs into it.
  const runsInto = new Map<Entry, Entry>()
  for (const e of entries) {
    if (!e.end || e.line.bridge || e.line.cls === PATH || sameAs(e).length > 1) continue
    const [own] = armsOf(e)
    let best: { line: Line; d: number; off: number } | null = null
    for (const line of own ? new Set(segments.near(e.p).map((s) => s.line)) : []) {
      if (line === e.line || line.bridge || line.cls <= 1 || line.cls === PATH) continue
      const hit = nearest(line, e.p), q = at(line, hit.d)
      if (hit.off > line.half + SNAP_M || hit.off >= (best?.off ?? Infinity)) continue
      if (hit.off > 0.3 && ((q.x - e.p.x) * -own.ux + (q.z - e.p.z) * -own.uz) / hit.off < 0.65) continue
      best = { line, ...hit }
    }
    if (best) runsInto.set(e, { line: best.line, d: best.d, p: at(best.line, best.d), end: false })
  }
  for (const [e, { line, d }] of runsInto) {
    // At a joint of the other street it meets all that meet there.
    const last = d > line.len / 2, near = last ? line.len - d < JOINT_M : d < JOINT_M
    if (near) { e.p = line.pts[last ? line.pts.length - 1 : 0]; grid.add(e.p, e); runsInto.delete(e) }
  }
  for (const e of entries.sort((a, b) => Number(b.end) - Number(a.end))) {
    if (done.has(e)) continue
    const same = [...new Set(sameAs(e))], into = same.map((o) => runsInto.get(o)).find(Boolean), arms = [...same, ...(into ? [into] : [])].flatMap(armsOf)
    for (const o of same) done.add(o)
    for (const a of arms) for (const b of arms) if (a.line !== b.line) met.add(pair(a.line, b.line))
    if (arms.length > 1) out.push(arms)
  }
  // Two streets that cross between their points.
  for (const list of segments.all()) for (const [n, a] of list.entries()) for (const b of list.slice(n + 1)) {
    if (a.line === b.line || a.line.bridge || b.line.bridge || a.line.cls === PATH || b.line.cls === PATH || Math.min(a.line.cls, b.line.cls) <= 1 || met.has(pair(a.line, b.line))) continue
    const [p, q, r, t] = [a.line.pts[a.i - 1], a.line.pts[a.i], b.line.pts[b.i - 1], b.line.pts[b.i]], ux = q.x - p.x, uz = q.z - p.z, vx = t.x - r.x, vz = t.z - r.z, c = ux * vz - uz * vx
    if (Math.abs(c) < 0.3 * Math.hypot(ux, uz) * Math.hypot(vx, vz)) continue
    const f = ((r.x - p.x) * vz - (r.z - p.z) * vx) / c, g = ((r.x - p.x) * uz - (r.z - p.z) * ux) / c
    if (f < 0 || f > 1 || g < 0 || g > 1) continue
    met.add(pair(a.line, b.line))
    out.push([...armsOf({ line: a.line, d: a.line.run[a.i - 1] + f * Math.hypot(ux, uz) }), ...armsOf({ line: b.line, d: b.line.run[b.i - 1] + g * Math.hypot(vx, vz) })])
  }
  return out

  function armsOf({ line, d }: { line: Line; d: number }): Arm[] {
    return ([1, -1] as const).filter((way) => (way > 0 ? line.len - d : d) > 0.5).map((way) => {
      const p = at(line, d), q = at(line, d + way * Math.min(8, way > 0 ? line.len - d : d)), n = Math.hypot(q.x - p.x, q.z - p.z) || 1
      return { line, way, d0: d, ux: (q.x - p.x) / n, uz: (q.z - p.z) / n }
    })
  }
}

/** How far out the edges of the other streets reach into this one. */
function clearOf(a: Arm, cars: readonly Arm[]): number {
  let gap = 0
  for (const b of cars) {
    if (b === a) continue
    const cos = a.ux * b.ux + a.uz * b.uz, sin = Math.abs(a.ux * b.uz - a.uz * b.ux)
    if (sin < 0.3) continue
    gap = Math.max(gap, (b.line.half + a.line.half * Math.max(0, cos)) / sin)
  }
  const room = a.way > 0 ? a.line.len - a.d0 : a.d0
  return Math.min(MOST_GAP_M, room, (gap || a.line.half) + CORNER_M)
}

/** One value from place to place: no lines at all beats a missing edge line. */
interface Cut extends Pt { nx: number; nz: number }
/** A line cut into its dashes, and into short pieces that bend with it. */
function strokesOf(pts: readonly Pt[], dashM: number, gapM: number): [Cut, Cut][] {
  const run = [0], out: [Cut, Cut][] = []
  for (let i = 1; i < pts.length; i++) run.push(run[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z))
  const len = run[run.length - 1], normals = pts.map((_, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], n = Math.hypot(b.x - a.x, b.z - a.z) || 1; return { nx: (b.z - a.z) / n, nz: -(b.x - a.x) / n } })
  const cut = (d: number): Cut => { let i = 1; while (i < run.length - 1 && run[i] < d) i++; const k = Math.min(1, Math.max(0, (d - run[i - 1]) / (run[i] - run[i - 1] || 1))), a = pts[i - 1], b = pts[i], [u, v] = [normals[i - 1], normals[i]]; return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, nx: u.nx + (v.nx - u.nx) * k, nz: u.nz + (v.nz - u.nz) * k } }
  const stroke = (from: number, to: number) => { const marks = [from, ...run.filter((d) => d > from + 0.3 && d < to - 0.3), to]; for (let i = 1; i < marks.length; i++) { const n = Math.max(1, Math.ceil((marks[i] - marks[i - 1]) / STRIP_STEP_M)); for (let k = 0; k < n; k++) out.push([cut(marks[i - 1] + ((marks[i] - marks[i - 1]) * k) / n), cut(marks[i - 1] + ((marks[i] - marks[i - 1]) * (k + 1)) / n)]) } }
  if (!dashM) stroke(0, len)
  else for (let d = 0; d < len - 0.3; d += dashM + gapM) stroke(d, Math.min(len, d + dashM))
  return out
}

function flatten(list: RoadPaint): RoadPaint {
  const cuts = [...new Set(list.flatMap((r) => [r.from, r.to]))].sort((a, b) => a - b), out: RoadPaint = []
  for (let i = 1; i < cuts.length; i++) {
    const [from, to] = [cuts[i - 1], cuts[i]], over = list.filter((r) => r.from <= from + 1e-6 && r.to >= to - 1e-6)
    if (!over.length || to - from < 0.02) continue
    const tint = Math.max(...over.map((r) => r.tint)), both = over.some((r) => r.tint === EDGE_OFF.left) && over.some((r) => r.tint === EDGE_OFF.right) ? 1 : tint, last = out[out.length - 1]
    if (last && last.tint === both && from - last.to < 0.02) last.to = to
    else out.push({ from, to, tint: both })
  }
  return out
}

/** Arrow of 5 m in convex pieces: metres ahead of its tail toward the junction, metres to the left of the driver. */
export function arrowPieces(turn: string): [number, number][][] {
  const ways = new Set(turn.split(';').map((t) => (/merge_to_left/.test(t) ? 'merge' : /reverse/.test(t) ? 'left' : /left/.test(t) ? 'left' : /right/.test(t) ? 'right' : /through/.test(t) ? 'through' : '')).filter(Boolean))
  if (!ways.size) return []
  const out: [number, number][][] = [], s = 0.09
  if (ways.has('merge')) return [[[0, -s], [0, s], [1.6, s], [1.6, -s]], [[1.6, -s], [1.6, s], [3.6, 0.9 + s], [3.6, 0.9 - s]], [[3.1, 1.35], [3.5, 0.45], [5, 1.5]]]
  out.push([[0, -s], [0, s], [ways.has('through') ? 3.1 : 3, s], [ways.has('through') ? 3.1 : 3, -s]])
  if (ways.has('through')) out.push([[3.1, 0.4], [3.1, -0.4], [5, 0]])
  for (const [way, k] of [['left', 1], ['right', -1]] as const) if (ways.has(way)) {
    const d = ways.has('through') ? 1.6 : 3
    out.push([[d, 0], [d + 0.35, 0], [d + 0.75, k * 0.65], [d + 0.4, k * 0.65]], [[d - 0.05, k * 0.62], [d + 1.2, k * 0.62], [d + 0.6, k * 1.35]])
  }
  return out
}

import type { Crossing } from '../crossings'
import type { RoadData, TownRoad, TownRoads } from './legRoads'
import { EDGE_OFF, type RoadLanes, type RoadMarkRule } from './roadMarkingRules'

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

export type MarkKind = 'stop' | 'yield' | 'crossing' | 'arrow' | 'hatch' | 'dash' | 'island'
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
}
/** Blue of the tint from one distance along the street to the next. */
export type RoadPaint = { from: number; to: number; tint: number }[]
export interface RoadMarkPlan { paint: Map<TownRoad | Crossing, RoadPaint>; marks: RoadMark[] }

interface Pt { x: number; z: number }
interface Line { road: TownRoad | Crossing; cls: number; half: number; oneway: boolean; lanes?: RoadLanes; turns?: readonly [string, string]; pts: Pt[]; run: number[]; len: number; bridge: boolean; deck: boolean }
/** One way out of a junction. `way` is 1 where the street leads away from it. */
interface Arm { line: Line; way: 1 | -1; d0: number; ux: number; uz: number }
/** A piece of a street on its way out of a junction, between two distances from it. */
interface Way { line: Line; way: 1 | -1; d0: number; from: number; to: number }

const PATH = 8, SERVICE = 9, LINK = 5, LAST_CLS = 10
const NODE_M = 1.6, SAME_NODE_M = 0.3, CELL_M = 8
const SNAP_M = 4.8
const CORNER_M = 1.5
const MOST_GAP_M = 24
/** Streets this straight to each other are one way through a junction. */
const THROUGH = -0.82
/** A ramp leaves at less than this angle. */
const ACUTE = 0.86
/** How far a way out of a junction is followed, and the longest street inside one. */
const WAY_M = 70, INSIDE_M = 30
const SIGNAL_M = 14, NODE_ON_ARM_M = 30, NODE_ASIDE_M = 4
const EDGE_IN_M = 0.3
const ARROW_M = 5, ARROWS_AT_M = [3, 24], ARROW_LANE_M = 2.6
const GORE_M = 90, GORE_OPEN_M = 0.25, GORE_WIDE_M = 4.5
const LEVEL_STOP_M = 7.5
const ISLAND_M = [1.5, 7]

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
const beside = (line: Line, d: number, left: number): Pt => { const p = at(line, d); return { x: p.x + p.uz * left, z: p.z - p.ux * left } }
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
  near(p: Pt): T[] {
    const x = Math.floor(p.x / this.size), z = Math.floor(p.z / this.size)
    return [-1, 0, 1].flatMap((i) => [-1, 0, 1].flatMap((j) => this.cells.get(`${x + i},${z + j}`) ?? []))
  }
}

export function planRoadMarks(roads: readonly TownRoad[], crossings: readonly Crossing[], nodes: readonly RoadMarkNode[] | undefined, world: (past: number, lateralM: number) => Pt, rule: RoadMarkRule): RoadMarkPlan {
  const lines = linesOf(roads, crossings, world), plan: RoadMarkPlan = { paint: new Map(), marks: [] }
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
  const used = new Set<object>()

  const junctions = junctionsOf(lines), next = new Map<string, Arm>(), end = (line: Line, last: boolean) => `${ids.get(line)},${last}`, ids = new Map(lines.map((l, i) => [l, i]))
  // One street in several pieces is one way into a junction.
  for (const [a, b] of junctions.filter((j) => j.length === 2)) if (a.line.cls === b.line.cls && a.line.oneway === b.line.oneway && a.ux * b.ux + a.uz * b.uz < -0.5) for (const [u, v] of [[a, b], [b, a]]) next.set(end(u.line, u.way < 0), v)
  for (const arms of junctions) junction(arms)
  for (const [line, list] of onLine) for (const n of list) if (n.kind === MARK_NODE.crossing && !used.has(n)) { used.add(n); crossing(line, n.d, n.island) }
  for (const line of lines) if (line.deck && (line.road as Crossing).kind === 'level') levelStops(line)
  for (const [line, list] of tints) plan.paint.set(line.road, flatten(list))
  return plan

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

  function junction(arms: Arm[]): void {
    const cars = arms.filter((a) => a.line.cls !== PATH)
    if (cars.length < 2) return
    if (cars.length === 2) { laneDrop(cars[0], cars[1]); return }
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
    for (const r of ramps) wedge(r, through!.find((t) => t.ux * r.ux + t.uz * r.uz > ACUTE)!)
    const fork = !through && cars.length === 3 && cars.every((a) => a.line.cls <= LINK)
    if (fork) {
      for (const [i, a] of cars.entries()) for (const b of cars.slice(i + 1)) if (a.ux * b.ux + a.uz * b.uz > ACUTE) { wedge(a, b); return }
    }
    const rest = side.filter((a) => !ramps.includes(a))
    if (!rest.length && ramps.length) return
    // The line of a main street goes on past a small one, and past the foot of a T.
    const keeps = Boolean(through) && !lights && (cars.length === 3 || rest.every((a) => a.line.cls > main || a.line.cls === SERVICE))
    for (const a of cars) {
      if (ramps.includes(a)) continue
      const isMain = through?.includes(a) ?? false, ways = waysOut(a), room = ways[ways.length - 1].to
      if (keeps && isMain) { mapped(a, ways, 0, null, cars, lights); continue }
      const gap = clearOf(a, cars.filter((b) => !ramps.includes(b)))
      // Between the two carriageways of one junction nothing stops.
      if (lights && room < INSIDE_M && litAt(ways[ways.length - 1])) { openWay(ways, 0, room); continue }
      openWay(ways, 0, Math.min(gap, room))
      const car = a.line.cls <= 7
      mapped(a, ways, gap, !car ? null : lights ? 'stop' : keeps ? (main <= rule.minorFromCls ? rule.minor : null) : a.line.cls <= 4 && rule.minor === 'stop' ? 'stop' : null, cars, lights)
    }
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
    if (pieces.length) plan.marks.push({ kind: what, road: line.road, d, pieces })
  }

  function crossing(line: Line, d: number, island: boolean): boolean {
    const half = rule.crossingM / 2, p = at(line, d)
    if (d < half || d > line.len - half || line.half < 1.6) return false
    if (taken.near(p).some((t) => Math.hypot(t.p.x - p.x, t.p.z - p.z) < rule.crossingM + 1)) return false
    taken.add(p, { p, line })
    const w = line.half - 0.1, n = Math.max(2, Math.ceil(w)), pieces: Pt[][] = [], span: [number, number][][] = []
    for (let i = 0; i < n; i++) for (const [k0, k1] of [[-half, 0], [0, half]]) {
      const l0 = -w + (2 * w * i) / n, l1 = -w + (2 * w * (i + 1)) / n, corners = [[k0, l0], [k0, l1], [k1, l1], [k1, l0]]
      pieces.push(corners.map(([k, l]) => beside(line, d + k, l)))
      // The stripes of the material are as long as its crossing of 3.25 m.
      span.push(corners.map(([k, l]) => [l, ((k + half) / rule.crossingM) * 3.2]))
    }
    plan.marks.push({ kind: 'crossing', road: line.road, d, pieces, span, halfM: line.half })
    turnOff(line, d - half - 0.3, d + half + 0.3)
    if (island && !line.oneway && line.half > 4) {
      const c = centreOf(line.half, false, line.lanes), [wide, long] = ISLAND_M
      for (const s of [-1, 1]) if (d + s * (half + long) > 0 && d + s * (half + long) < line.len) plan.marks.push({ kind: 'island', road: line.road, d: d + s * (half + long / 2), pieces: [[[0, -1], [0, 1], [1, 0.5], [1, -0.5]].map(([k, l]) => beside(line, d + s * (half + 0.3 + k * long * 0.5), c + (l * wide) / 2))] })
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
        for (const piece of arrowPieces(turn)) plan.marks.push({ kind: 'arrow', road: line.road, d: tail, pieces: [piece.map(([k, left]) => beside(line, tail - way * k, l + flip * left))] })
      }
    }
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
        for (const piece of arrowPieces('merge_to_left')) plan.marks.push({ kind: 'arrow', road: line.road, d: tail, pieces: [piece.map(([k, left]) => beside(line, tail - from.way * k, l + flip * left))] })
      }
    }
  }

  /** Between a main road and its ramp: the edge line opens to wide dashes, then the wedge starts. */
  function wedge(ramp: Arm, main: Arm): void {
    const room = Math.min(GORE_M, ramp.way > 0 ? ramp.line.len - ramp.d0 : ramp.d0, main.way > 0 ? main.line.len - main.d0 : main.d0)
    const on = (a: Arm, d: number, left: number) => beside(a.line, a.d0 + a.way * d, left)
    // Side of the main road where the ramp lies, in its own left.
    const far = at(ramp.line, ramp.d0 + ramp.way * Math.min(room, 30)), m = at(main.line, main.d0 + main.way * Math.min(room, 30))
    const side = Math.sign((far.x - m.x) * m.uz - (far.z - m.z) * m.ux) || 1, o = at(ramp.line, ramp.d0 + ramp.way * Math.min(room, 30)), inner = Math.sign((m.x - far.x) * o.uz - (m.z - far.z) * o.ux) || -side
    const gapAt = (d: number) => { const p = on(main, d, side * main.line.half), q = on(ramp, d, inner * ramp.line.half), n = at(main.line, main.d0 + main.way * d); return ((q.x - p.x) * n.uz - (q.z - p.z) * n.ux) * side }
    let open = 0
    while (open < room && gapAt(open) < GORE_OPEN_M) open += 1
    const off = (a: Arm, s: number) => turnOff(a.line, a.d0, a.d0 + a.way * open, s < 0 ? EDGE_OFF.right : EDGE_OFF.left)
    off(main, side)
    off(ramp, inner)
    const [wide, line, gap] = rule.rampDash, edge = side * (main.line.half - 0.45)
    for (let d = 1; d + line < open; d += line + gap) plan.marks.push({ kind: 'dash', road: main.line.road, d: main.d0 + main.way * d, pieces: [[on(main, d, edge - wide / 2), on(main, d, edge + wide / 2), on(main, d + line, edge + wide / 2), on(main, d + line, edge - wide / 2)]] })
    if (!rule.hatchPitchM) return
    for (let d = open + 2; d + 2 < room && gapAt(d) < GORE_WIDE_M; d += rule.hatchPitchM) {
      const w = gapAt(d)
      if (w < 0.8) continue
      const p = (t: number, k: number) => { const a = on(main, d + k, side * main.line.half), b = on(ramp, d + k, inner * ramp.line.half); return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t } }
      plan.marks.push({ kind: 'hatch', road: main.line.road, d: main.d0 + main.way * d, pieces: [[p(0.05, 0), p(0.5, 1), p(0.5, 1.7), p(0.05, 0.7)], [p(0.5, 1), p(0.95, 0), p(0.95, 0.7), p(0.5, 1.7)]] })
    }
  }

  function levelStops(line: Line): void {
    const c = line.road as Crossing, mid = line.run[c.mid]
    if (c.cls > 7 || line.half < 1.6) return
    const p = at(line, mid), rail = world(c.points[c.mid].past + 1, 0), zero = world(c.points[c.mid].past, 0)
    const sin = Math.max(0.35, Math.abs((rail.x - zero.x) * p.uz - (rail.z - zero.z) * p.ux)), back = LEVEL_STOP_M / sin + line.half * Math.sqrt(1 - Math.min(1, sin) ** 2)
    for (const way of [1, -1] as const) {
      const d = mid + way * back
      if ((line.oneway && way > 0) || d < 1 || d > line.len - 1) continue
      bar(line, d, way, 'stop')
    }
  }
}

const lanesInto = ({ line, way }: Pick<Arm, 'line' | 'way'>): number => (line.lanes ? (way < 0 ? line.lanes[0] : line.lanes[1]) : 0)

function linesOf(roads: readonly TownRoad[], crossings: readonly Crossing[], world: (past: number, lateralM: number) => Pt): Line[] {
  const out: Line[] = []
  const add = (road: TownRoad | Crossing, half: number, pts: Pt[], deck: boolean, bridge: boolean) => {
    const run = [0]
    for (let i = 1; i < pts.length; i++) run.push(run[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z))
    const len = run[run.length - 1]
    if (len > 0.5) out.push({ road, cls: road.cls, half, oneway: road.oneway, lanes: road.lanes, turns: 'turns' in road ? road.turns : undefined, pts, run, len, bridge, deck })
  }
  for (const r of roads) if (r.cls <= LAST_CLS) add(r, r.halfM, r.points.map(([p, l]) => world(p, l)), false, Boolean(r.bridge))
  for (const c of crossings) if (c.kind !== 'water' && c.cls <= LAST_CLS) add(c, c.halfM, c.points.map((p) => world(p.past, p.lat)), true, c.kind === 'over')
  return out
}

/** Streets that meet in one point, each with its ways out. */
function junctionsOf(lines: readonly Line[]): Arm[][] {
  interface Entry { line: Line; d: number; p: Pt; end: boolean }
  const grid = new Grid<Entry>(4), entries: Entry[] = []
  for (const line of lines) line.pts.forEach((p, i) => { const e = { line, d: line.run[i], p, end: i === 0 || i === line.pts.length - 1 }; entries.push(e); grid.add(p, e) })
  const done = new Set<Entry>(), out: Arm[][] = [], segments = new Grid<{ line: Line; d: number }>(24)
  for (const line of lines) for (let d = 0; d <= line.len; d += 12) segments.add(at(line, d), { line, d })
  for (const e of entries.sort((a, b) => Number(b.end) - Number(a.end))) {
    if (done.has(e)) continue
    const same = grid.near(e.p).filter((o) => !done.has(o) && (o === e || (o.line !== e.line && Math.hypot(o.p.x - e.p.x, o.p.z - e.p.z) < (e.end || o.end ? NODE_M : SAME_NODE_M) && (e.end || o.end || o.line.bridge === e.line.bridge))))
    const arms = same.flatMap(armsOf)
    if (same.length === 1 && e.end && !e.line.bridge && e.line.cls !== PATH) {
      // A street that stops just short of another one runs into it.
      const [own] = armsOf(e)
      let best: { line: Line; d: number; off: number } | null = null
      for (const line of new Set(segments.near(e.p).map((s) => s.line))) {
        if (line === e.line || line.bridge || line.cls <= 1 || line.cls === PATH) continue
        const hit = nearest(line, e.p), q = at(line, hit.d)
        if (hit.off > line.half + SNAP_M || hit.off >= (best?.off ?? Infinity) || hit.d < 2 || hit.d > line.len - 2) continue
        if (hit.off > 0.3 && ((q.x - e.p.x) * -own.ux + (q.z - e.p.z) * -own.uz) / hit.off < 0.65) continue
        best = { line, ...hit }
      }
      if (best) arms.push(...armsOf({ line: best.line, d: best.d }))
    }
    for (const o of same) done.add(o)
    if (arms.length > 1) out.push(arms)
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

import type { RoadBridgeProfile, TownRoad } from './legRoads'
import type { Steps } from '../../core/slicedWork'

/**
 * Heights of the motorways, trunk roads and their ramps beside a line, and of the streets that a bridge lifts over them.
 *
 * The land of a mountain valley is coarse, and a road that lies on it goes up and down like a roller coaster. A real motorway climbs a few per cent.
 * This gives each one an even height: on a wall over low ground, on a viaduct over deep ground, and through a spur of the land that is too high for it.
 */
export interface GradeRoad {
  road: TownRoad
  pts: { x: number; z: number }[]
  dists: number[]
  totalLen: number
  /** Index of the joint at each end. */
  startCl: number
  endCl: number
  minX: number
  maxX: number
  minZ: number
  maxZ: number
}

export interface GradeLand {
  /** Height of the drawn land, or -Infinity where a street cannot lie on it. */
  ground: (x: number, z: number) => number
  /** Lowest height of a street over a tunnel of the line, or -Infinity. */
  cover: (x: number, z: number) => number
  /** Lowest height of a street over a river, or -Infinity on land. */
  water: (x: number, z: number) => number
  dryM: number
  /** Mouths of mapped tunnels. */
  portals?: readonly { x: number; z: number }[]
  /** Ends of the streets of crossings.ts. They lie on the land. */
  ends: readonly { x: number; z: number }[]
  /** Pieces of the ways that go under the line, with their height at both ends. */
  unders?: readonly { ax: number; az: number; bx: number; bz: number; yA: number; yB: number; halfM: number; cls: number }[]
  /** The land under each road, from tile to tile. */
  seen: WeakMap<TownRoad, GradeSample[]>
}

export interface GradeSample { d: number; x: number; z: number; /** Highest land across the road. */ g: number; /** On a bridge or over water: the land does not hold the road. */ free: boolean }

/** Steepest climb: motorway and trunk road, ramp, street to a bridge. */
const MAIN_GRADE = 0.05
const RAMP_GRADE = 0.08
const STREET_GRADE = 0.09
const PIN_GRADE = 0.16
/** Where the land itself climbs more than that, a mountain road does so too. */
const HILL_GRADE = 0.085
const HILL_FROM_M = 2.5
const SAMPLE_M = 10
/** A spur of the land this far over an even road is a tunnel. */
const SPUR_M = 7
const SPUR_SHOWN_M = 0.3
const SHALLOW_M = 3
/** Near a mapped tunnel the hill starts earlier in the game than on the map: the road goes in where the land rises. */
const PORTAL_SPUR_M = 1.5
const PORTAL_REACH_M = 160
/** Between two mouths a shorter piece in the open is left out. */
const OPENING_M = 30
/** From the asphalt of one road to that of the road over it. */
const OVER_ROAD_M = 5.4
const OVER_WET_M = 0.6
/** The same over a path and over a street that go on under the line, and how far their cutting reaches beside them. */
const OVER_PATH_M = 3
const OVER_STREET_M = 4.6
const PATH_CLASS = 9
const CUTTING_M = 5
/** Over higher ground the road stands on a viaduct, over lower ground on a wall. */
export const VIADUCT_FROM_M = 4.2
const BRIDGE_FROM_M = 0.45
const PIN_REACH_M = 6
const SWEEPS = 60
const LINK_GAP_M = 2
/** The median of a motorway. */
const MEDIAN_GAP_M = 4
const PARALLEL = 0.94
/** On a steep slope one carriageway stands over the other. */
const LINK_FALL_M = 3.5
const LINK_CELL_M = 26
const FAIR_ROUNDS = 40

const isMain = (r: TownRoad) => r.cls <= 1
const isRamp = (r: TownRoad) => r.cls === 5 && r.oneway
const gradeOf = (r: TownRoad) => (isMain(r) ? MAIN_GRADE : isRamp(r) ? RAMP_GRADE : STREET_GRADE)

/** A sample reads the land up to nine times. */
const SAMPLES_PER_STEP = 6

function* samplesOf(r: GradeRoad, land: GradeLand): Steps<GradeSample[]> {
  const known = land.seen.get(r.road)
  if (known) return known
  const out: GradeSample[] = [], { pts, dists, road } = r
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], len = dists[i + 1] - dists[i], n = Math.max(1, Math.ceil(len / SAMPLE_M))
    const ox = len > 1e-4 ? ((b.z - a.z) / len) * road.halfM : 0, oz = len > 1e-4 ? (-(b.x - a.x) / len) * road.halfM : 0
    for (let k = i === 0 ? 0 : 1; k <= n; k++) {
      if (out.length % SAMPLES_PER_STEP === 0) yield
      const x = a.x + ((b.x - a.x) * k) / n, z = a.z + ((b.z - a.z) * k) / n
      const wet = land.water(x, z), top = Math.max(land.cover(x, z), land.cover(x + ox, z + oz), land.cover(x - ox, z - oz))
      let g = Math.max(land.ground(x, z), land.ground(x + ox, z + oz), land.ground(x - ox, z - oz), top)
      if (g < land.dryM + OVER_WET_M) g = land.dryM + OVER_WET_M
      const free = (Boolean(road.bridge) || wet > -Infinity) && top === -Infinity
      out.push({ d: dists[i] + (len * k) / n, x, z, g: free && wet > g ? wet : g, free })
    }
  }
  land.seen.set(road, out)
  return out
}

function hit(a: GradeRoad, b: GradeRoad): { da: number; db: number; x: number; z: number }[] {
  if (a.minX > b.maxX || a.maxX < b.minX || a.minZ > b.maxZ || a.maxZ < b.minZ) return []
  const out: { da: number; db: number; x: number; z: number }[] = []
  for (let i = 0; i + 1 < a.pts.length; i++) for (let j = 0; j + 1 < b.pts.length; j++) {
    const p = a.pts[i], q = a.pts[i + 1], u = b.pts[j], v = b.pts[j + 1]
    const rx = q.x - p.x, rz = q.z - p.z, sx = v.x - u.x, sz = v.z - u.z, det = rx * sz - rz * sx
    if (Math.abs(det) < 1e-6) continue
    const t = ((u.x - p.x) * sz - (u.z - p.z) * sx) / det, w = ((u.x - p.x) * rz - (u.z - p.z) * rx) / det
    if (t < 0 || t > 1 || w < 0 || w > 1) continue
    out.push({ da: a.dists[i] + (a.dists[i + 1] - a.dists[i]) * t, db: b.dists[j] + (b.dists[j + 1] - b.dists[j]) * w, x: p.x + rx * t, z: p.z + rz * t })
  }
  return out
}

const heightAt = (s: readonly GradeSample[], y: ArrayLike<number>, d: number): number => {
  let i = 1
  while (i + 1 < s.length && s[i].d < d) i++
  const t = Math.min(1, Math.max(0, (d - s[i - 1].d) / Math.max(1e-4, s[i].d - s[i - 1].d)))
  return y[i - 1] + (y[i] - y[i - 1]) * t
}

/** One road with a value for each of its samples. Its two ends share the values of the joints. */
interface Strand { r: GradeRoad; s: GradeSample[]; grade: number; /** Steeper parts: the grade from each sample to the next. */ hill?: Float64Array }

/** Two places beside each other on two roads: strand and sample of both. */
type Link = readonly [number, number, number, number]

/** Carriageways and ramps side by side lie on one bank or one deck. */
function sideBySide(net: readonly Strand[], crossing: ReadonlySet<string>): Link[] {
  const cells = new Map<string, [number, number][]>(), out: Link[] = [], cell = (v: number) => Math.floor(v / LINK_CELL_M)
  net.forEach(({ s }, k) => s.forEach((q, i) => { const key = `${cell(q.x)},${cell(q.z)}`, l = cells.get(key); if (l) l.push([k, i]); else cells.set(key, [[k, i]]) }))
  const way = net.map(({ s }) => s.map((_, i) => { const a = s[Math.max(0, i - 1)], b = s[Math.min(s.length - 1, i + 1)], n = Math.hypot(b.x - a.x, b.z - a.z) || 1; return { x: (b.x - a.x) / n, z: (b.z - a.z) / n } }))
  net.forEach(({ r, s }, k) => s.forEach((q, i) => {
    const best = new Map<number, [number, number]>(), u = way[k][i]
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const [o, j] of cells.get(`${cell(q.x) + a},${cell(q.z) + b}`) ?? []) {
      if (o <= k || crossing.has(`${k},${o}`)) continue
      const p = net[o].s[j], v = way[o][j]
      if (!q.free && !p.free && Math.abs(p.g - q.g) > LINK_FALL_M) continue
      const dx = p.x - q.x, dz = p.z - q.z, ahead = Math.abs(dx * u.x + dz * u.z), gap = Math.abs(dx * u.z - dz * u.x) - r.road.halfM - net[o].r.road.halfM
      const pair = isMain(r.road) && isMain(net[o].r.road) && Math.abs(u.x * v.x + u.z * v.z) > PARALLEL
      if (ahead <= SAMPLE_M / 2 + 0.5 && gap < (pair ? MEDIAN_GAP_M : LINK_GAP_M) && ahead < (best.get(o)?.[1] ?? Infinity)) best.set(o, [j, ahead])
    }
    for (const [o, [j]] of best) out.push([k, i, o, j])
  }))
  return out
}

/** Spreads heights over the net: up (`sign` 1) no place lies more than the grade below its neighbour, down (-1) none lies more above it. */
function spread(net: readonly Strand[], own: readonly Float64Array[], joint: Float64Array, sign: 1 | -1, links: readonly Link[]): void {
  const better = (a: number, b: number) => (sign > 0 ? a > b + 1e-3 : a < b - 1e-3)
  for (let sweep = 0; sweep < SWEEPS; sweep++) {
    let moved = false
    for (let q = 0; q < net.length; q++) {
      const { r, s, grade, hill } = net[sweep % 2 ? net.length - 1 - q : q], v = own[sweep % 2 ? net.length - 1 - q : q], last = s.length - 1
      if (better(joint[r.startCl], v[0])) v[0] = joint[r.startCl]
      if (better(joint[r.endCl], v[last])) v[last] = joint[r.endCl]
      for (let i = 1; i <= last; i++) { const c = v[i - 1] - sign * (hill?.[i - 1] ?? grade) * (s[i].d - s[i - 1].d); if (better(c, v[i])) v[i] = c }
      for (let i = last - 1; i >= 0; i--) { const c = v[i + 1] - sign * (hill?.[i] ?? grade) * (s[i + 1].d - s[i].d); if (better(c, v[i])) v[i] = c }
      if (better(v[0], joint[r.startCl])) { joint[r.startCl] = v[0]; moved = true }
      if (better(v[last], joint[r.endCl])) { joint[r.endCl] = v[last]; moved = true }
    }
    for (const [k, i, o, j] of links) {
      if (better(own[k][i], own[o][j])) { own[o][j] = own[k][i]; moved = true }
      else if (better(own[o][j], own[k][i])) { own[k][i] = own[o][j]; moved = true }
    }
    if (!moved) return
  }
}

/** Even heights for the highways among `roads`, written over `bridges`. `joints` is the number of joints. */
export function* gradeHighways(roads: readonly GradeRoad[], joints: number, land: GradeLand, bridges: Map<TownRoad, RoadBridgeProfile>): Steps {
  // Ramps count from a motorway on, as far as they go in one direction.
  const main = new Set(roads.filter((r) => isMain(r.road))), arms: GradeRoad[][] = Array.from({ length: joints }, () => [])
  if (!main.size) return
  for (const r of roads) { arms[r.startCl].push(r); if (r.endCl !== r.startCl) arms[r.endCl].push(r) }
  const queue = [...main]
  for (const r of queue) for (const c of [r.startCl, r.endCl]) for (const o of arms[c]) if (isRamp(o.road) && !main.has(o)) { main.add(o); queue.push(o) }
  const net: Strand[] = []
  for (const r of main) {
    const s = yield* samplesOf(r, land)
    if (s.length > 1) net.push({ r, s, grade: gradeOf(r.road) })
  }
  yield

  // Where a ramp meets a street, and where a crossing of the line goes on, the road lies on the land.
  const pins = new Map<number, number>()
  for (const { r, s } of net) for (const [c, at] of [[r.startCl, s[0]], [r.endCl, s[s.length - 1]]] as const) {
    const street = arms[c].some((o) => !main.has(o)) && !arms[c].some((o) => isMain(o.road))
    if (street || land.ends.some((e) => Math.hypot(e.x - at.x, e.z - at.z) < PIN_REACH_M)) pins.set(c, Math.max(pins.get(c) ?? -Infinity, at.g))
  }

  // Bridges over other roads.
  const lifted: { over: GradeRoad; under: GradeRoad; da: number; db: number; x: number; z: number }[] = []
  for (const over of roads) if (over.road.bridge) for (const under of roads) {
    if (under === over || under.road.bridge || !(main.has(over) || main.has(under))) continue
    if ([under.startCl, under.endCl].some((c) => c === over.startCl || c === over.endCl)) continue
    for (const h of hit(over, under)) lifted.push({ over, under, ...h })
  }

  const spans: { over: GradeRoad; da: number; y: number; halfM: number }[] = []
  for (const u of land.unders ?? []) {
    const way: GradeRoad = { road: { cls: u.cls, oneway: false, halfM: u.halfM, points: [], from: 0, to: 0 }, pts: [{ x: u.ax, z: u.az }, { x: u.bx, z: u.bz }], dists: [0, 1], totalLen: 1, startCl: -1, endCl: -1, minX: Math.min(u.ax, u.bx), maxX: Math.max(u.ax, u.bx), minZ: Math.min(u.az, u.bz), maxZ: Math.max(u.az, u.bz) }
    for (const over of roads) if (over.road.bridge) for (const h of hit(over, way)) spans.push({ over, da: h.da, y: u.yA + (u.yB - u.yA) * h.db + (u.cls >= PATH_CLASS ? OVER_PATH_M : OVER_STREET_M), halfM: u.halfM + CUTTING_M })
  }

  const crossing = new Set<string>()
  net.forEach((a, k) => net.forEach((b, o) => {
    if (o <= k || [a.r.startCl, a.r.endCl].some((c) => c === b.r.startCl || c === b.r.endCl)) return
    if (hit(a.r, b.r).length) crossing.add(`${k},${o}`)
  }))
  yield
  const links = sideBySide(net, crossing)
  const mouths = land.portals ?? [], entrance = net.map(({ s }) => [s[0], s[s.length - 1]].map((q) => mouths.some((p) => Math.hypot(p.x - q.x, p.z - q.z) < PIN_REACH_M)))
  const toMouth = new Float64Array(joints).fill(Infinity)
  net.forEach(({ r }, k) => { if (entrance[k][0]) toMouth[r.startCl] = 0; if (entrance[k][1]) toMouth[r.endCl] = 0 })
  for (let moved = true; moved;) {
    moved = false
    for (const { r } of net) for (const [a, b] of [[r.startCl, r.endCl], [r.endCl, r.startCl]]) if (toMouth[a] + r.totalLen < Math.min(toMouth[b], PORTAL_REACH_M)) { toMouth[b] = toMouth[a] + r.totalLen; moved = true }
  }
  const spurOf = net.map(({ r, s }) => s.map((q) => (Math.min(toMouth[r.startCl] + q.d, toMouth[r.endCl] + r.totalLen - q.d) < PORTAL_REACH_M ? PORTAL_SPUR_M : SPUR_M)))

  let ys: Float64Array[] = [], tunnel: boolean[][] = []
  for (let round = 0; round < 2; round++) {
    yield
    const floor = net.map(({ r, s }) => {
      const need = new Float64Array(s.length).fill(-Infinity)
      for (const l of lifted) if (l.over === r) {
        const k = net.findIndex((n) => n.r === l.under), y = k >= 0 && ys[k] ? heightAt(net[k].s, ys[k], l.db) : land.ground(l.x, l.z)
        if (Number.isFinite(y)) s.forEach((q, i) => { if (Math.abs(q.d - l.da) < Math.max(SAMPLE_M, l.under.road.halfM + 2)) need[i] = Math.max(need[i], y + OVER_ROAD_M) })
      }
      for (const u of spans) if (u.over === r) s.forEach((q, i) => { if (Math.abs(q.d - u.da) < Math.max(SAMPLE_M, u.halfM)) need[i] = Math.max(need[i], u.y) })
      return need
    })
    const holds = net.map(({ s }) => s.map((q) => !q.free))
    tunnel = net.map(({ s }) => s.map(() => false))
    for (const n of net) n.hill = undefined
    for (let pass = 0; pass < 6; pass++) {
      yield
      const field = (sign: 1 | -1) => {
        const none = -sign * Infinity, joint = new Float64Array(joints).fill(none)
        const own = net.map(({ s }, k) => Float64Array.from(s, (q, i) => (holds[k][i] ? q.g : none)))
        for (const [c, y] of pins) joint[c] = y
        spread(net, own, joint, sign, links)
        return own
      }
      const high = field(1), low = field(-1)
      const joint = new Float64Array(joints).fill(-Infinity)
      ys = net.map(({ s }, k) => Float64Array.from(s, (q, i) => {
        const even = Number.isFinite(high[k][i]) && Number.isFinite(low[k][i]) ? (high[k][i] + low[k][i]) / 2 : q.g
        // A bridge that the map draws along a slope rests on it.
        return Math.max(even, floor[k][i], q.free && (!net[k].r.road.bridge || q.g - even < spurOf[k][i]) ? q.g : -Infinity)
      }))
      const even = ys.map((y) => y.slice())
      if (pass === 0) {
        let steep = false
        net.forEach((n, k) => {
          const off = (i: number) => holds[k][i] && spurOf[k][i] === SPUR_M && Math.abs(n.s[i].g - even[k][i]) > HILL_FROM_M
          if (n.grade >= HILL_GRADE || !n.s.some((_, i) => off(i))) return
          n.hill = Float64Array.from(n.s, (_, i) => (off(i) || (i + 1 < n.s.length && off(i + 1)) ? HILL_GRADE : n.grade))
          steep = true
        })
        if (steep) continue
      }
      if (pass < 5) {
        let spurs = 0
        const spur = (k: number, i: number) => net[k].s[i].g - even[k][i] > spurOf[k][i]
        // The upper carriageway on a slope stands in the open while the lower one does.
        const beside = new Set(links.flatMap(([k, i, o, j]) => (spur(k, i) === spur(o, j) ? [] : [`${k},${i}`, `${o},${j}`])))
        net.forEach(({ s }, k) => s.forEach((q, i) => {
          if (!holds[k][i] || !spur(k, i) || land.cover(q.x, q.z) > -Infinity || (q.g - even[k][i] < SPUR_M && beside.has(`${k},${i}`))) return
          holds[k][i] = false
          tunnel[k][i] = true
          spurs++
        }))
        if (spurs) continue
      }
      // The land may not stand over the road: it goes up to it, but for the spurs.
      net.forEach(({ s }, k) => s.forEach((q, i) => { if (holds[k][i] || (tunnel[k][i] && q.g - ys[k][i] <= spurOf[k][i] / 2)) ys[k][i] = Math.max(ys[k][i], q.g) }))
      spread(net, ys, joint, 1, links)
      break
    }
    // Next to a street the road comes down to it.
    const cap = new Float64Array(joints).fill(Infinity), top = net.map(({ s }) => new Float64Array(s.length).fill(Infinity))
    for (const [c, y] of pins) cap[c] = y
    spread(net.map((n) => ({ ...n, grade: PIN_GRADE, hill: undefined })), top, cap, -1, links)
    net.forEach(({ s }, k) => s.forEach((q, i) => { ys[k][i] = Math.max(Math.min(ys[k][i], top[k][i]), holds[k][i] ? q.g : -Infinity) }))
  }

  yield
  fair()

  // A bridge that ends at a mapped mouth goes into the hill as soon as the land stands over it.
  net.forEach(({ r, s }, k) => s.forEach((q, i) => { if (r.road.bridge && spurOf[k][i] === PORTAL_SPUR_M && q.g - ys[k][i] > PORTAL_SPUR_M) tunnel[k][i] = true }))
  openShallow()

  const joint = new Float64Array(joints).fill(-Infinity)
  net.forEach(({ r, s }, k) => {
    const y = ys[k], out: number[] = Array.from(y, (v, i) => (tunnel[k][i] && s[i].g - v > SPUR_SHOWN_M ? -Infinity : v))
    for (let a = 0; a < out.length; a++) {
      if (out[a] === -Infinity) continue
      let b = a
      while (b + 1 < out.length && out[b + 1] > -Infinity) b++
      const mouth = (end: 0 | 1) => (end ? (b + 1 < out.length ? true : entrance[k][1]) : a > 0 ? true : entrance[k][0])
      if (s[b].d - s[a].d < OPENING_M && mouth(0) && mouth(1)) out.fill(-Infinity, a, b + 1)
      a = b
    }
    joint[r.startCl] = Math.max(joint[r.startCl], y[0])
    joint[r.endCl] = Math.max(joint[r.endCl], y[y.length - 1])
    put(r, s, out)
  })
  yield
  yield* liftStreets()

  // An end wall stands where a deck meets the land, not where another deck goes on.
  const inAir = (o: GradeRoad, c: number) => {
    const p = bridges.get(o.road)
    if (!p) return Boolean(o.road.bridge)
    const end = c === o.startCl ? 0 : p.ys.length - 1, y = p.ys[end], at = p.pts[end], g = land.ground(at.x, at.z)
    return y !== null && Number.isFinite(y) && (!Number.isFinite(g) || y - g > (o.road.bridge ? BRIDGE_FROM_M : VIADUCT_FROM_M))
  }
  for (const r of roads) {
    const p = bridges.get(r.road)
    if (!p) continue
    p.startBridgeConn = arms[r.startCl].some((o) => o !== r && inAir(o, r.startCl))
    p.endBridgeConn = arms[r.endCl].some((o) => o !== r && inAir(o, r.endCl))
  }

  /** Takes the kinks out of the heights: the road bends up and down as slowly as the land under it lets it. */
  function fair(): void {
    const low = net.map(({ r, s }, k) => s.map((q, i) => {
      const over = lifted.some((l) => l.over === r && Math.abs(q.d - l.da) < Math.max(SAMPLE_M, l.under.road.halfM + 2)) || spans.some((u) => u.over === r && Math.abs(q.d - u.da) < Math.max(SAMPLE_M, u.halfM))
      const under = over ? ys[k][i] : -Infinity
      return tunnel[k][i] ? under : Math.max(under, Math.min(ys[k][i], q.g))
    }))
    const ends: [number, number, number][][] = Array.from({ length: joints }, () => [])
    net.forEach(({ r, s }, k) => { ends[r.startCl].push([k, 0, 1]); ends[r.endCl].push([k, s.length - 1, s.length - 2]) })
    for (let round = 0; round < FAIR_ROUNDS; round++) {
      net.forEach(({ s }, k) => {
        const y = ys[k]
        for (let i = 1; i + 1 < s.length; i++) {
          const a = s[i].d - s[i - 1].d, b = s[i + 1].d - s[i].d
          y[i] = Math.max(low[k][i], (y[i] + (y[i - 1] * b + y[i + 1] * a) / Math.max(1e-4, a + b)) / 2)
        }
      })
      ends.forEach((at, c) => {
        if (at.length < 2 || pins.has(c)) return
        const y = Math.max(...at.map(([k, i]) => low[k][i]), at.reduce((sum, [k, i, next]) => sum + (ys[k][i] + ys[k][next]) / 2, 0) / at.length)
        for (const [k, i] of at) ys[k][i] = y
      })
      for (const [k, i, o, j] of links) {
        const y = (ys[k][i] + ys[o][j]) / 2
        ys[k][i] = Math.max(low[k][i], y)
        ys[o][j] = Math.max(low[o][j], y)
      }
    }
  }

  /** A tunnel that lies just under the land all the way is no tunnel: the road goes over that land. */
  function openShallow(): void {
    const reach = net.map(({ s }) => new Uint8Array(s.length)), at: [number, 0 | 1][][] = Array.from({ length: joints }, () => [])
    net.forEach(({ r }, k) => { at[r.startCl].push([k, 0]); at[r.endCl].push([k, 1]) })
    net.forEach((_, from) => tunnel[from].forEach((bored, first) => {
      if (!bored || reach[from][first]) return
      const all: [number, number][] = [[from, first]]
      reach[from][first] = 1
      const add = (k: number, i: number) => { if (tunnel[k][i] && !reach[k][i]) { reach[k][i] = 1; all.push([k, i]) } }
      for (const [k, i] of all) {
        const { r, s } = net[k]
        if (i > 0) add(k, i - 1)
        if (i + 1 < s.length) add(k, i + 1)
        for (const [c, on] of [[r.startCl, i === 0], [r.endCl, i === s.length - 1]] as const) if (on) for (const [o, end] of at[c]) add(o, end ? net[o].s.length - 1 : 0)
      }
      if (all.some(([k, i]) => net[k].s[i].g - ys[k][i] > SHALLOW_M)) return
      for (const [k, i] of all) { tunnel[k][i] = false; ys[k][i] = Math.max(ys[k][i], net[k].s[i].g) }
    }))
  }

  function put(r: GradeRoad, s: readonly GradeSample[], ys: (number | null)[]): void {
    bridges.set(r.road, { dists: s.map((q) => q.d), ys, pts: s.map(({ x, z }) => ({ x, z })), totalLen: r.totalLen, startBridgeConn: false, endBridgeConn: false, fillM: r.road.bridge ? undefined : VIADUCT_FROM_M })
  }

  /** The streets that go over a highway or meet one that stands higher than the land: they climb to it, as far back as that takes. */
  function* liftStreets(): Steps {
    const need = new Map<GradeRoad, { d: number; y: number }[]>(), at = new Float64Array(joints).fill(-Infinity), work: number[] = []
    const ask = (r: GradeRoad, d: number, y: number) => { const l = need.get(r); if (l) l.push({ d, y }); else need.set(r, [{ d, y }]) }
    const raise = (c: number, y: number) => { if (y > at[c] + 0.05) { at[c] = y; work.push(c) } }
    const climb = (r: GradeRoad, d: number, y: number) => {
      raise(r.startCl, y - STREET_GRADE * d)
      raise(r.endCl, y - STREET_GRADE * (r.totalLen - d))
    }
    for (const l of lifted) if (!main.has(l.over)) {
      const k = net.findIndex((n) => n.r === l.under), y = (k >= 0 ? heightAt(net[k].s, ys[k], l.db) : -Infinity) + OVER_ROAD_M
      if (!Number.isFinite(y)) continue
      const half = l.under.road.halfM + 1
      for (const d of [Math.max(0, l.da - half), Math.min(l.over.totalLen, l.da + half)]) { ask(l.over, d, y); climb(l.over, d, y) }
    }
    for (const u of spans) if (!main.has(u.over)) for (const d of [Math.max(0, u.da - u.halfM), u.da, Math.min(u.over.totalLen, u.da + u.halfM)]) { ask(u.over, d, u.y); climb(u.over, d, u.y) }
    for (let c = 0; c < joints; c++) if (joint[c] > -Infinity && arms[c].some((o) => !main.has(o)) && !pins.has(c)) raise(c, joint[c])
    const reached = new Set<GradeRoad>(need.keys())
    for (let n = 0; work.length && n < 4000; n++) {
      const c = work.pop()!, y = at[c]
      for (const r of arms[c]) {
        if (main.has(r)) continue
        const p = r.pts[c === r.startCl ? 0 : r.pts.length - 1], g = land.ground(p.x, p.z)
        if (Number.isFinite(g) && y <= g + 0.05 && !r.road.bridge) continue
        reached.add(r)
        raise(c === r.startCl ? r.endCl : r.startCl, y - STREET_GRADE * r.totalLen)
      }
    }
    for (const r of reached) {
      const s = yield* samplesOf(r, land), was = bridges.get(r.road), asked = [...(need.get(r) ?? []), { d: 0, y: at[r.startCl] }, { d: r.totalLen, y: at[r.endCl] }]
      let any = false
      const out = s.map((q) => {
        const y = Math.max(...asked.map((a) => a.y - STREET_GRADE * Math.abs(a.d - q.d))), old = was ? heightAt(s0(was), was.ys as number[], q.d) : -Infinity
        if (r.road.bridge) { any = true; return Math.max(y, Number.isFinite(old) ? old : q.g) }
        if (y <= q.g + 0.02) return null
        any = true
        return y
      })
      // The first sample on the land is the foot of the climb.
      if (any) put(r, s, out.map((y, i) => y ?? (out[i - 1] != null || out[i + 1] != null ? s[i].g : null)))
    }
  }
}

const s0 = (p: RoadBridgeProfile): GradeSample[] => p.dists.map((d, i) => ({ d, x: p.pts[i].x, z: p.pts[i].z, g: 0, free: false }))

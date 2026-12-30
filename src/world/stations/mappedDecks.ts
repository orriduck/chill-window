import * as THREE from 'three/webgpu'
import { kitFlatY } from './kitTrackGraph'
import { kitWater, orientTri, pushSkirtVert, ringContains, upTri, type Acc, type KitPlacer, type StationKitData } from './StationKitGeometry'

type Point = [number, number]
type Colour = [number, number, number]

/** What a road on or beside a mapped deck must tell and take. */
export interface DeckRoad {
  surveyed?: boolean
  pts: Point[]
  bands: { half: number }[]
  dyAt?: (s: number, totalLen: number) => number
  /** Absolute observed/engineered surface, already solved with its approaches. */
  heightAt?: (s: number, totalLen: number) => number
  floorAt?: (s: number, totalLen: number) => number
  isBridge?: boolean
  isRailBridge?: boolean
  noBallastCut?: boolean
  joined?: readonly [boolean, boolean]
  /** Height of the mapped deck that carries this piece: the road is only paint on it. */
  deckY?: (a: number, l: number) => number
}

export interface MappedDeck {
  surveyed?: boolean
  ring: Point[]
  contains(a: number, l: number): boolean
  y(a: number, l: number): number
  /** Direction of travel over the deck. */
  axis: Point
  knots: number[]
  /** Where a road comes on: place on the rim, half width along the rim, and whether it is a bridge outside too. */
  gates: { at: Point; half: number; bridge: boolean }[]
}

const STEP_M = 4
const GRADE = 0.06
const BLEND_MIN_M = 12
const KNOT_TOL_M = 0.03
/** The slab lies this far under the road, so the paint wins the depth test. */
const SLAB_UNDER_M = 0.06
export const MAPPED_DECK_DEPTH_M = 0.8
const DEPTH_M = MAPPED_DECK_DEPTH_M
const PARAPET_H_M = 0.85
const PARAPET_W_M = 0.3
const PARAPET_DROP_M = 0.65
const RIM_STEP_M = 10
/** A soffit nearer to dry ground than this rests on a wall. */
const BANK_GAP_M = 3
const PIER_STEP_M = 28
const PIER_ACROSS_M = 9
const PIER_HALF_M = 0.5
const PIER_MIN_M = 0.8

/** A road that ends this near to the rim comes on there. */
const RIM_REACH_M = 1.5
const JUNCTION_REACH_M = 16
const TAPER_M = 45
const TAPER_MIN_M = 1.5
const STRAIGHT_M = 1

const lerp = (p: Point, q: Point, t: number): Point => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]
const dist = (p: Point, q: Point) => Math.hypot(q[0] - p[0], q[1] - p[1])

function dense(pts: Point[]): Point[] {
  const out: Point[] = [pts[0]]
  for (let i = 1; i < pts.length; i++) {
    const n = Math.max(1, Math.ceil(dist(pts[i - 1], pts[i]) / STEP_M))
    for (let k = 1; k <= n; k++) out.push(lerp(pts[i - 1], pts[i], k / n))
  }
  return out
}

function offRing(ring: Point[], p: Point): number {
  return Math.min(...ring.map((a, i) => {
    const b = ring[(i + 1) % ring.length], da = b[0] - a[0], dl = b[1] - a[1]
    return dist(p, lerp(a, b, Math.max(0, Math.min(1, ((p[0] - a[0]) * da + (p[1] - a[1]) * dl) / (da * da + dl * dl || 1)))))
  }))
}

const lengthOf = (pts: Point[]) => pts.reduce((s, p, i) => (i ? s + dist(pts[i - 1], p) : 0), 0)

/** Upper hull: straight between high points, so a deck never sags with the ground under it. */
function hull(rows: Point[]): Point[] {
  const out: Point[] = []
  for (const r of rows) {
    while (out.length > 1) {
      const p = out[out.length - 2], q = out[out.length - 1]
      if (q[1] - p[1] - ((r[1] - p[1]) * (q[0] - p[0])) / (r[0] - p[0]) > KNOT_TOL_M) break
      out.pop()
    }
    out.push(r)
  }
  return out
}

/** The mapped bridge outlines of a station, each at the height of the roads it carries. */
export function mappedDecks(kit: StationKitData, placer: KitPlacer, roads: readonly DeckRoad[]): MappedDeck[] {
  const flat = ([a, l]: Point) => {
    const x = placer.fx * a + placer.lx * l, z = placer.fz * a + placer.lz * l
    return kitFlatY(placer.ground(x, z), placer.track(x, z)[1])
  }
  return (kit.decks ?? []).flatMap((row) => {
    const ring: Point[] = []
    for (let i = 0; i + 1 < row.length; i += 2) ring.push([row[i] / 10, row[i + 1] / 10])
    const on: { at: Point; y: number }[] = []
    let surveyed = false
    let ua = 0, ul = 0
    for (const road of roads) {
      if (road.pts.length < 2) continue
      const pts = dense(road.pts), long = lengthOf(pts)
      if (!pts.some(([a, l]) => ringContains(ring, a, l))) continue
      surveyed ||= road.heightAt !== undefined
      let s = 0
      pts.forEach((p, i) => {
        if (i) s += dist(pts[i - 1], p)
        if (!ringContains(ring, p[0], p[1]) && ((i > 0 && i < pts.length - 1) || offRing(ring, p) > RIM_REACH_M)) return
        const dy = Math.max(0, road.dyAt?.(s, long) ?? 0)
        on.push({ at: p, y: road.heightAt?.(s, long) ?? (road.floorAt ? Math.max(flat(p), road.floorAt(s, long) + dy) : flat(p) + dy) })
        const q = pts[i + 1] ?? pts[i - 1], way = pts[i + 1] ? 1 : -1, da = (q[0] - p[0]) * way, dl = (q[1] - p[1]) * way, side = da * ua + dl * ul < 0 ? -1 : 1
        ua += da * side
        ul += dl * side
      })
    }
    if (on.length < 2) return []
    const n = Math.hypot(ua, ul) || 1, axis: Point = [ua / n, ul / n], along = ([a, l]: Point) => a * axis[0] + l * axis[1]
    const bins = new Map<number, Point>()
    for (const { at, y } of on) {
      const s = along(at), key = Math.round(s / STEP_M), old = bins.get(key)
      if (!old || y > old[1]) bins.set(key, [s, y])
    }
    // From the height of the streets at both ends a deck climbs no more than a road can.
    const rows = [...bins.values()].sort((p, q) => p[0] - q[0]), first = rows[0], last = rows[rows.length - 1]
    const line = surveyed ? rows.map(p => [...p] as Point) : hull(rows.map(([s, y]) => [s, Math.min(y, first[1] + GRADE * (s - first[0]), last[1] + GRADE * (last[0] - s))]))
    if (surveyed) {
      // Raise a continuous envelope; clipping a crest to its two end heights
      // would undo the rail-clearance constraint of the observed road.
      for (let i = 1; i < line.length; i++) line[i][1] = Math.max(line[i][1], line[i - 1][1] - 0.08 * (line[i][0] - line[i - 1][0]))
      for (let i = line.length - 2; i >= 0; i--) line[i][1] = Math.max(line[i][1], line[i + 1][1] - 0.08 * (line[i + 1][0] - line[i][0]))
    }
    const y = (a: number, l: number) => {
      const s = along([a, l])
      let i = 1
      while (i < line.length - 1 && line[i][0] < s) i++
      const p = line[i - 1], q = line[i]
      if (!q) return p[1]
      return p[1] + (q[1] - p[1]) * Math.max(0, Math.min(1, (s - p[0]) / (q[0] - p[0] || 1)))
    }
    return [{ ring, surveyed, contains: (a: number, l: number) => ringContains(ring, a, l), y, axis, knots: line.map((p) => p[0]), gates: [] }]
  })
}

/** Cuts the roads at the rims of the decks: on a deck a road is paint, beside it the road comes up to the deck without a step. */
export function layOnDecks<T extends DeckRoad>(decks: readonly MappedDeck[], roads: readonly T[], placer: KitPlacer): T[] {
  if (decks.length === 0) return [...roads]
  const flat = ([a, l]: Point) => {
    const x = placer.fx * a + placer.lx * l, z = placer.fz * a + placer.lz * l
    return kitFlatY(placer.ground(x, z), placer.track(x, z)[1])
  }
  return roads.flatMap((road) => {
    if (road.pts.length < 2) return [road]
    const pts = dense(road.pts), long = lengthOf(pts)
    let chainage = 0
    const stationAt = pts.map((p, i) => { if (i) chainage += dist(pts[i - 1], p); return chainage })
    const deckAt = ([a, l]: Point, s = 0) => decks.find(d => d.contains(a, l) && (!road.heightAt || Math.abs(road.heightAt(s, long) - d.y(a, l)) < 1.5)) ?? null
    const on = pts.map((p, i) => deckAt(p, stationAt[i]))
    if (!on.some(Boolean)) return [road]
    const half = Math.max(...road.bands.map((b) => b.half))
    for (const [i, joined] of [[0, road.joined?.[0]], [pts.length - 1, road.joined?.[1]]] as const) {
      const p = pts[i], q = pts[Math.abs(i - 1)], n = dist(p, q) || 1, ahead = (m: number): Point => [p[0] + ((p[0] - q[0]) * m) / n, p[1] + ((p[1] - q[1]) * m) / n]
      if (on[i] !== on[Math.abs(i - 1)]) continue
      // A junction cuts its streets back: the road goes on over the rim in its own direction.
      let reach = 0
      while (on[i] && reach < JUNCTION_REACH_M && deckAt(ahead(reach), stationAt[i]) === on[i]) reach++
      const deck = reach > 0 && reach < JUNCTION_REACH_M ? on[i] : decks.find((d) => offRing(d.ring, p) < RIM_REACH_M)
      deck?.gates.push({ at: ahead(reach < JUNCTION_REACH_M ? reach : 0), half, bridge: Boolean(road.isBridge && joined) })
    }
    const runs: { deck: MappedDeck | null; pts: Point[]; from: number }[] = [{ deck: on[0], pts: [pts[0]], from: 0 }]
    let s = 0
    for (let i = 1; i < pts.length; i++) {
      if (on[i] !== on[i - 1]) {
        let lo = 0, hi = 1
        for (let k = 0; k < 12; k++) {
          const t = (lo + hi) / 2
          if (deckAt(lerp(pts[i - 1], pts[i], t), stationAt[i - 1] + (stationAt[i] - stationAt[i - 1]) * t) === on[i - 1]) lo = t
          else hi = t
        }
        const rim = lerp(pts[i - 1], pts[i], hi), long0 = dist(pts[i - 1], pts[i]) || 1
        const dir: Point = [(pts[i][0] - pts[i - 1][0]) / long0, (pts[i][1] - pts[i - 1][1]) / long0]
        runs[runs.length - 1].pts.push(rim)
        for (const [deck, other] of [[on[i - 1], on[i]], [on[i], on[i - 1]]]) deck?.gates.push({ at: rim, half: half / Math.max(0.35, Math.abs(dir[0] * deck.axis[0] + dir[1] * deck.axis[1])), bridge: other !== null || Boolean(road.isBridge) })
        runs.push({ deck: on[i], pts: [rim], from: s + long0 * hi })
      }
      s += dist(pts[i - 1], pts[i])
      runs[runs.length - 1].pts.push(pts[i])
    }
    return runs.filter((run) => run.pts.length > 1 && lengthOf(run.pts) > 0.2).map((run) => {
      const i = runs.indexOf(run)
      if (run.deck) return { ...road, pts: run.pts, noBallastCut: true, isBridge: false, isRailBridge: false, dyAt: undefined, floorAt: undefined, heightAt: undefined, joined: undefined, deckY: run.deck.y }
      const own = lengthOf(run.pts), dy = (q: number) => Math.max(0, road.dyAt?.(run.from + q, long) ?? 0)
      const height = (p: Point, q: number) => road.heightAt?.(run.from + q, long) ?? (road.floorAt ? Math.max(flat(p), road.floorAt(run.from + q, long) + dy(q)) : flat(p) + dy(q))
      const step = [runs[i - 1], runs[i + 1]].map((next, end) => {
        const p = run.pts[end ? run.pts.length - 1 : 0]
        return next?.deck ? next.deck.y(p[0], p[1]) - height(p, end ? own : 0) : 0
      })
      const fade = (up: number, q: number) => up * Math.max(0, 1 - q / Math.min(own, Math.max(BLEND_MIN_M, Math.abs(up) / GRADE)))
      return {
        ...road,
        pts: run.pts,
        ...(road.heightAt ? { heightAt: (q: number) => road.heightAt!(run.from + q, long) + fade(step[0], q) + fade(step[1], own - q) } : {}),
        ...(road.dyAt || step.some((up) => Math.abs(up) > 0.01) ? { dyAt: (q: number) => dy(q) + fade(step[0], q) + fade(step[1], own - q) } : {}),
        ...(road.floorAt ? { floorAt: (q: number) => road.floorAt!(run.from + q, long) } : {}),
        joined: [Boolean(runs[i - 1]) || Boolean(road.joined?.[0]), Boolean(runs[i + 1]) || Boolean(road.joined?.[1])] as const
      }
    })
  })
}

/** Where the road behind a motorway deck is narrower than the deck, the shoulders run out over a slant and not as a square step. */
function taperEnds(deck: MappedDeck): MappedDeck {
  // One edge per end: a gate and the corner must lie on the same edge.
  const ring = [...deck.ring]
  for (let i = ring.length - 1; i >= 0 && ring.length > 4; i--) if (offRing([ring[(i + ring.length - 1) % ring.length], ring[(i + 1) % ring.length]], ring[i]) < STRAIGHT_M) ring.splice(i, 1)
  const cut = ring.flatMap((p, i) => {
    const before = ring[(i + ring.length - 1) % ring.length], after = ring[(i + 1) % ring.length]
    for (const [end, side] of [[before, after], [after, before]]) {
      const long = dist(p, end), run = dist(p, side), across = Math.abs(((end[0] - p[0]) * deck.axis[0] + (end[1] - p[1]) * deck.axis[1]) / (long || 1))
      if (across > 0.7 || run < TAPER_M * 1.5) continue
      const free = deck.gates.flatMap((g) => {
        const t = ((g.at[0] - p[0]) * (end[0] - p[0]) + (g.at[1] - p[1]) * (end[1] - p[1])) / (long || 1)
        return dist(g.at, lerp(p, end, t / long)) < RIM_REACH_M && t > -1 && t < long + 1 ? [t - g.half - PARAPET_W_M] : []
      })
      const gap = Math.min(...free)
      if (!Number.isFinite(gap) || gap < TAPER_MIN_M) return [p]
      const slant = [lerp(p, end, gap / long), lerp(p, side, TAPER_M / run)]
      return end === before ? slant : slant.reverse()
    }
    return [p]
  })
  return { ...deck, ring: cut, contains: (a, l) => ringContains(cut, a, l) }
}

/** Slabs of the mapped decks: paving, rim, parapets over water and drops, walls on the banks, piers. */
export function* buildMappedDecks(decks: readonly MappedDeck[], kit: StationKitData, placer: KitPlacer, acc: Acc, opts: { paving(deck: MappedDeck): Colour; concrete: Colour; soffit: Colour; taper(deck: MappedDeck): boolean; blocked(x: number, z: number): boolean }): Generator<void, void, void> {
  const water = kitWater(kit)
  const world = ([a, l]: Point): Point => [placer.fx * a + placer.lx * l, placer.fz * a + placer.lz * l]
  for (const mapped of decks) {
    const deck = opts.taper(mapped) ? taperEnds(mapped) : mapped
    const along = ([a, l]: Point) => a * deck.axis[0] + l * deck.axis[1]
    const top = ([a, l]: Point) => deck.y(a, l) - (deck.surveyed ? 0.002 : SLAB_UNDER_M)
    const paving = opts.paving(deck)
    const cuts = deck.knots.slice(1, -1)
    for (let k = 0; k <= cuts.length; k++) {
      let part = deck.ring
      for (const [edge, side] of [[cuts[k - 1], 1], [cuts[k], -1]] as const) {
        if (edge === undefined) continue
        part = part.flatMap((p, i) => {
          const q = part[(i + 1) % part.length], sp = (along(p) - edge) * side, sq = (along(q) - edge) * side
          return [...(sp >= 0 ? [p] : []), ...(sp >= 0 !== sq >= 0 ? [lerp(p, q, sp / (sp - sq))] : [])]
        })
      }
      if (part.length < 3) continue
      const tris = THREE.ShapeUtils.triangulateShape(part.map((p) => new THREE.Vector2(...p)), [])
      const up = part.map((p) => { const [x, z] = world(p); return pushSkirtVert(acc, x, top(p), z, 0, 1, 0, paving) })
      const down = part.map((p) => { const [x, z] = world(p); return pushSkirtVert(acc, x, deck.y(...p) - DEPTH_M, z, 0, -1, 0, opts.soffit) })
      for (const [i, j, m] of tris) {
        upTri(acc, up[i], up[j], up[m])
        orientTri(acc, down[i], down[j], down[m], [0, -1, 0])
      }
      yield
    }

    const quad = (p: Point, q: Point, p0: number, p1: number, q0: number, q1: number, n: [number, number, number]) => {
      const [px, pz] = world(p), [qx, qz] = world(q)
      const v = [[px, p0, pz], [qx, q0, qz], [qx, q1, qz], [px, p1, pz]].map(([x, y, z]) => pushSkirtVert(acc, x, y, z, ...n, opts.concrete))
      orientTri(acc, v[0], v[1], v[2], n)
      orientTri(acc, v[0], v[2], v[3], n)
    }
    for (let i = 0; i < deck.ring.length; i++) {
      const a = deck.ring[i], b = deck.ring[(i + 1) % deck.ring.length], long = dist(a, b)
      if (long < 0.05) continue
      const dir: Point = [(b[0] - a[0]) / long, (b[1] - a[1]) / long]
      let out: Point = [dir[1], -dir[0]]
      const mid = lerp(a, b, 0.5)
      if (deck.contains(mid[0] + out[0] * 0.2, mid[1] + out[1] * 0.2)) out = [-out[0], -out[1]]
      const gates = deck.gates.flatMap((g) => {
        const t = (g.at[0] - a[0]) * dir[0] + (g.at[1] - a[1]) * dir[1], off = Math.abs((g.at[0] - a[0]) * out[0] + (g.at[1] - a[1]) * out[1])
        return off < RIM_REACH_M && t > -0.5 && t < long + 0.5 ? [{ from: t - g.half - PARAPET_W_M, to: t + g.half + PARAPET_W_M, bridge: g.bridge }] : []
      })
      const stops = [0, long, ...gates.flatMap((g) => [g.from, g.to]), ...deck.knots.map((s) => (s - along(a)) / (along(b) - along(a) || Infinity) * long)].filter((t) => t >= 0 && t <= long)
      for (let t = RIM_STEP_M; t < long; t += RIM_STEP_M) stops.push(t)
      stops.sort((x, y) => x - y)
      const n: [number, number, number] = [placer.fx * out[0] + placer.lx * out[1], 0, placer.fz * out[0] + placer.lz * out[1]], back: [number, number, number] = [-n[0], 0, -n[2]]
      for (let k = 1; k < stops.length; k++) {
        if (stops[k] - stops[k - 1] < 0.02) continue
        const p = lerp(a, b, stops[k - 1] / long), q = lerp(a, b, stops[k] / long), c = lerp(p, q, 0.5), beside: Point = [c[0] + out[0], c[1] + out[1]]
        if (decks.some((d) => d !== mapped && d.contains(...beside))) continue
        const gate = gates.find((g) => (stops[k] + stops[k - 1]) / 2 > g.from && (stops[k] + stops[k - 1]) / 2 < g.to)
        const [x, z] = world(beside), low = placer.ground(x, z).low, wet = water.contains(...beside), gap = deck.y(...c) - DEPTH_M - low
        const wall = !wet && gap > -DEPTH_M && (gap < BANK_GAP_M || (gate && !gate.bridge)) && !opts.blocked(x, z)
        const [p0, q0] = [p, q].map((e) => (wall ? low - 0.5 : deck.y(...e) - DEPTH_M))
        quad(p, q, p0, top(p), q0, top(q), n)
        if (gate || !(wet || gap + DEPTH_M > PARAPET_DROP_M)) continue
        const pi: Point = [p[0] - out[0] * PARAPET_W_M, p[1] - out[1] * PARAPET_W_M], qi: Point = [q[0] - out[0] * PARAPET_W_M, q[1] - out[1] * PARAPET_W_M]
        quad(p, q, top(p), top(p) + PARAPET_H_M, top(q), top(q) + PARAPET_H_M, n)
        quad(pi, qi, top(p), top(p) + PARAPET_H_M, top(q), top(q) + PARAPET_H_M, back)
        const cap = ([[p, p], [q, q], [qi, q], [pi, p]] as const).map(([e, h]) => { const [ex, ez] = world(e); return pushSkirtVert(acc, ex, top(h) + PARAPET_H_M, ez, 0, 1, 0, opts.concrete) })
        upTri(acc, cap[0], cap[1], cap[2])
        upTri(acc, cap[0], cap[2], cap[3])
      }
      if ((i & 7) === 7) yield
    }

    const side: Point = [-deck.axis[1], deck.axis[0]], across = deck.ring.map((p) => p[0] * side[0] + p[1] * side[1]), s = deck.ring.map(along)
    const s0 = Math.min(...s), s1 = Math.max(...s)
    const rows = Math.floor((s1 - s0) / PIER_STEP_M)
    for (let r = 0; r < rows; r++) for (let q = Math.min(...across) + PIER_ACROSS_M / 2; q < Math.max(...across); q += PIER_ACROSS_M) {
      const at = s0 + ((r + 0.5) * (s1 - s0)) / rows, p: Point = [deck.axis[0] * at + side[0] * q, deck.axis[1] * at + side[1] * q]
      if (![[-1.5, -1.5], [1.5, -1.5], [1.5, 1.5], [-1.5, 1.5]].every(([u, v]) => deck.contains(p[0] + u, p[1] + v))) continue
      const [x, z] = world(p), foot = placer.ground(x, z).low, head = deck.y(...p) - DEPTH_M
      if (head - foot < PIER_MIN_M || opts.blocked(x, z)) continue
      const box = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([u, v]): Point => [p[0] + (deck.axis[0] * u + side[0] * v) * PIER_HALF_M, p[1] + (deck.axis[1] * u + side[1] * v) * PIER_HALF_M])
      box.forEach((e, i) => {
        const f = box[(i + 1) % 4], m = lerp(e, f, 0.5), o: Point = [(m[0] - p[0]) / PIER_HALF_M, (m[1] - p[1]) / PIER_HALF_M]
        quad(e, f, foot - 0.5, head, foot - 0.5, head, [placer.fx * o[0] + placer.lx * o[1], 0, placer.fz * o[0] + placer.lz * o[1]])
      })
    }
    yield
  }
}

const TOWER_ALONG_M = 3.2
const TOWER_ACROSS_M = 1.8
const TOWER_SIDES = 16
const TOWER_FOOT_M = 3
/** Share of the tower over the deck where the lowest and the highest cable leave it. */
const CABLE_LOW = 0.5
const CABLE_HIGH = 0.95
const CABLE_FIRST_M = 16
const CABLE_W_M = 0.28
/** A cable meets the deck this far inside its rim, and a tower holds each deck this near to it. */
const CABLE_IN_M = 0.7
const TOWER_REACH_M = 12
const TOWER_COLOUR: Colour = [0.62, 0.61, 0.58]
const CABLE_COLOUR: Colour = [0.72, 0.73, 0.73]

function cable(acc: Acc, a: THREE.Vector3, b: THREE.Vector3): void {
  const run = b.clone().sub(a).normalize(), side = new THREE.Vector3(-run.z, 0, run.x).normalize(), up = new THREE.Vector3().crossVectors(side, run).normalize()
  for (const [n, t] of [[side, up], [up, side]]) for (const sign of [-1, 1]) {
    const v = ([[a, -1], [b, -1], [b, 1], [a, 1]] as const).map(([p, w]) => {
      const q = p.clone().addScaledVector(n, (sign * CABLE_W_M) / 2).addScaledVector(t, (w * CABLE_W_M) / 2)
      return pushSkirtVert(acc, q.x, q.y, q.z, n.x * sign, n.y * sign, n.z * sign, CABLE_COLOUR)
    })
    orientTri(acc, v[0], v[1], v[2], [n.x * sign, n.y * sign, n.z * sign])
    orientTri(acc, v[0], v[2], v[3], [n.x * sign, n.y * sign, n.z * sign])
  }
}

/** Towers and cables of a cable-stayed bridge: a tower beside a deck holds its rim, a tower between two decks holds both. */
export function* buildStays(decks: readonly MappedDeck[], kit: StationKitData, placer: KitPlacer, acc: Acc): Generator<void, void, void> {
  const stays = kit.stays
  if (!stays) return
  const at = ([a, l]: Point, y: number) => new THREE.Vector3(placer.fx * a + placer.lx * l, y, placer.fz * a + placer.lz * l)
  /** Metres from a point sideways to the deck, null when the deck is not there. */
  const toDeck = (deck: MappedDeck, [a, l]: Point, side: Point, reach: number) => {
    for (let s = 0; s <= reach; s += 0.2) if (deck.contains(a + side[0] * s, l + side[1] * s)) return s
    return null
  }
  for (let i = 0; i + 1 < stays.towers.length; i += 2) {
    const tower: Point = [stays.towers[i] / 10, stays.towers[i + 1] / 10]
    const held = decks.flatMap((deck) => [1, -1].flatMap((sign) => {
      const side: Point = [-deck.axis[1] * sign, deck.axis[0] * sign]
      return toDeck(deck, tower, side, TOWER_REACH_M) === null ? [] : [{ deck, side }]
    }))
    if (!held.length) continue
    const { axis } = held[0].deck, over = Math.max(...held.map(({ deck }) => deck.y(...tower))), head = over + stays.aboveM
    const foot = placer.ground(at(tower, 0).x, at(tower, 0).z).low - TOWER_FOOT_M
    const rim = Array.from({ length: TOWER_SIDES }, (_, k) => {
      const t = (k / TOWER_SIDES) * Math.PI * 2, u = Math.cos(t), v = Math.sin(t)
      const place = (du: number, dv: number): Point => [axis[0] * du - axis[1] * dv, axis[1] * du + axis[0] * dv]
      const [da, dl] = place(u * TOWER_ALONG_M, v * TOWER_ACROSS_M), n = at(place(u / TOWER_ALONG_M, v / TOWER_ACROSS_M), 0).normalize()
      return { p: [tower[0] + da, tower[1] + dl] as Point, n }
    })
    const ring = [foot, head].map((y) => rim.map(({ p, n }) => { const w = at(p, y); return pushSkirtVert(acc, w.x, w.y, w.z, n.x, 0, n.z, TOWER_COLOUR) }))
    const cap = rim.map(({ p }) => { const w = at(p, head); return pushSkirtVert(acc, w.x, w.y, w.z, 0, 1, 0, TOWER_COLOUR) })
    rim.forEach(({ n }, k) => {
      const m = (k + 1) % TOWER_SIDES, out: [number, number, number] = [n.x, 0, n.z]
      orientTri(acc, ring[0][k], ring[0][m], ring[1][m], out)
      orientTri(acc, ring[0][k], ring[1][m], ring[1][k], out)
      if (k > 0 && k < TOWER_SIDES - 1) upTri(acc, cap[0], cap[k], cap[k + 1])
    })
    for (const { deck, side } of held) for (const way of [-1, 1]) for (let c = 0; c < stays.cables; c++) {
      const share = c / Math.max(1, stays.cables - 1), run = way * (CABLE_FIRST_M + (stays.reachM - CABLE_FIRST_M) * share)
      const beside: Point = [tower[0] + deck.axis[0] * run - side[0] * TOWER_REACH_M, tower[1] + deck.axis[1] * run - side[1] * TOWER_REACH_M]
      const s = toDeck(deck, beside, side, TOWER_REACH_M * 3)
      if (s === null) continue
      const end: Point = [beside[0] + side[0] * (s + CABLE_IN_M), beside[1] + side[1] * (s + CABLE_IN_M)]
      cable(acc, at([tower[0] + deck.axis[0] * way * TOWER_ALONG_M * 0.8, tower[1] + deck.axis[1] * way * TOWER_ALONG_M * 0.8], over + stays.aboveM * (CABLE_LOW + (CABLE_HIGH - CABLE_LOW) * share)), at(end, deck.y(...end)))
    }
    yield
  }
}

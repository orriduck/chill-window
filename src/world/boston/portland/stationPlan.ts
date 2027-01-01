import { platformSites, type PlatformSite } from '../../stations/northeastKit'
import { buildBusCourt, buildTrainWalk, PORTLAND_ENTRANCE } from './busCourt'
import { buildPlatformEntry, type PlatformEntry } from './platformEntry'
import type { Group } from 'three/webgpu'
import { buildStreetSpan, type StreetSpan } from './streetSpan'
import { trackMaterials, type TrackPathPoint } from '../../trackGeometry'
import { LineJoins } from '../../lineJoins'
import { trackMeshSteps } from '../../trackMeshes'
import {
  IRON, PartMesher, bench, car, contains, cupola, lamp, pitchedRoof, rectangles, windows,
  type Point, type Rect, type RoofStyle, type Surface,
} from './stationParts'

type BuildingKind = 'works' | 'garage' | 'house' | 'shed' | 'church' | 'plant' | 'office' | 'flats' | 'shop' | 'depot' | 'roof' | 'canopy'
interface Building {
  p: number[]; kind: BuildingKind; h: number
  /** OSM way represented in the station's optional Blender frontage model. */
  frontage?: number; walk?: boolean
  wall?: Surface; color?: string; roof?: string; roofColor?: string; eave?: number; cupolas?: number; gable?: string; post?: string
  /** Height of the underside of a building over the tracks. */
  base?: number
  /** Height of a corner tower, or a second smaller storey under its own roof. */
  tower?: number; tier?: boolean
}
type Part =
  | { part: 'shelter'; side: 1 | -1; from: number; to: number; width: number; roof: string; color: string; post?: string; entry?: PlatformEntry }
  | { part: 'trackFence'; from: number; to: number }
  | { part: 'roundSign'; side: 1 | -1; at: number }
  | { part: 'backFence'; side: 1 | -1 }
  /** `ends` are the tower centres, in metres to the left of the track. */
  | Footbridge
interface Footbridge { part: 'footbridge'; at: number; ends: [number, number]; style: 'solid' | 'mesh'; tower: string; frame: string; stairs?: boolean; depths?: [number, number] }
export interface StationPlan {
  source: string; high: boolean; singleTrack?: boolean; estimated?: boolean
  /** Depth of the walls below the rail where the ground is not level. */
  plinth?: number
  buildings: Building[]; parts: Part[]
  /** Hall over both tracks and the platform at the right, in metres along the line. */
  hall?: [number, number]
  roads: { p: number[]; w: number; main?: boolean; crossing?: boolean; h?: number[]; bridge?: boolean; span?: StreetSpan }[]
  paths: number[][]; parking: number[][]; water: number[][]; tracks: number[][]; fences: number[][]
  platforms: { p: number[]; line?: boolean }[]
  /** Platforms that the map does not show as an outline. */
  decks?: { side: 1 | -1; from: number; to: number; width: number }[]
}
/** One row per metre along the line: x, z and the unit direction to the left of increasing game distance. */
export type RailRow = readonly [x: number, z: number, lx: number, lz: number]

const TRACK_2 = -4.2
/** Half of the swept width of a train is 1.62 m. */
export const PLATFORM_EDGE_M = 1.72
export const PLATFORM_HIGH_M = 0.96
export const PLATFORM_LOW_M = 0.2
const GROUND = -0.2
/** Inside faces of the covered cut. They meet the cover on the open line. */
/** Before `land`, in metres along the line, the ground and Dartmouth Street lie on a lower roof (`coverLand` in route.ts). */
const HALL = { north: 3.45, south: -12.2, height: 6.8, land: 39.2, landHeight: 5.45 }
const REACH_M = 138
const NEAR_M = 70
const TRACK_STEP_M = 8
/** A mapped track nearer to a running track than this is that track. */
const LINE_COPY_M = 3.3
/** Length of the switch that leads a side track onto the line. */
const JOIN_M = 40
const HOUSE = ['#e9e6dc', '#d8d5c8', '#b9c2c6', '#dcd2ae', '#8fa1ad', '#a9b39a', '#f0eee8', '#8c3f35', '#c7b79a']
const BRICK = ['#8a4636', '#9a5341', '#7b4034', '#a0644c']
const PALE = ['#c9c4b8', '#b7b9b8', '#d6d1c4', '#a5a7a6']

const points = (p: readonly number[]): Point[] => Array.from({ length: p.length / 2 }, (_, i) => [p[2 * i], p[2 * i + 1]])
const hash = (a: number, b: number) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v) }
const pick = <T,>(list: readonly T[], seed: number): T => list[Math.floor(seed * list.length) % list.length]

/** Builds one station from its layout. `rail[0]` is `firstAlong` metres from the site. */
export function buildStation(name: string, plan: StationPlan, rail: readonly RailRow[], firstAlong: number): Group {
  const steps = stationSteps(name, plan, rail, firstAlong)
  for (;;) {
    const step = steps.next()
    if (step.done) return step.value
  }
}

/** Metres along and left of the running line for points of a model, and back. */
function railFrame(rail: readonly RailRow[], firstAlong: number) {
  function toRail(x: number, z: number): { along: number; left: number } {
    let best = Infinity, k = 0
    for (let i = 0; i < rail.length; i += 4) {
      const d = (rail[i][0] - x) ** 2 + (rail[i][1] - z) ** 2
      if (d < best) { best = d; k = i }
    }
    for (let i = Math.max(0, k - 3), end = Math.min(rail.length - 1, k + 3); i <= end; i++) {
      const d = (rail[i][0] - x) ** 2 + (rail[i][1] - z) ** 2
      if (d < best) { best = d; k = i }
    }
    const r = rail[k]
    return { along: firstAlong + k, left: (x - r[0]) * r[2] + (z - r[1]) * r[3] }
  }
  function fromRail(along: number, left: number): Point {
    const f = Math.min(rail.length - 1.001, Math.max(0, along - firstAlong)), i = Math.floor(f), t = f - i, a = rail[i], b = rail[i + 1]
    const lx = a[2] + (b[2] - a[2]) * t, lz = a[3] + (b[3] - a[3]) * t
    return [a[0] + (b[0] - a[0]) * t + lx * left, a[1] + (b[1] - a[1]) * t + lz * left]
  }
  return { toRail, fromRail }
}

/** Adds the yard and branch tracks of a station to its model. A mapped track that lies on a running track is left out, and one that reaches it gets a switch. */
export function* addSideTracks(station: Group, name: string, tracks: readonly (readonly number[])[], rail: readonly RailRow[], firstAlong: number, siteS: number, clear: (x: number, z: number) => boolean = () => true, singleTrack = false): Generator<void> {
  const track2 = singleTrack ? 0 : TRACK_2
  const lastAlong = firstAlong + rail.length - 1, { toRail, fromRail } = railFrame(rail, firstAlong)
  const onLine = ([x, z]: Point) => { const { left } = toRail(x, z); return Math.min(Math.abs(left), Math.abs(left - track2)) <= LINE_COPY_M }
  /** Leads a side track from its last point `b` onto the nearer running track, in the direction it comes from `a`. */
  function joinLine(a: Point, b: Point): Point[] {
    const p = toRail(...a), q = toRail(...b), way = Math.sign(q.along - p.along), run = Math.abs(q.along - p.along)
    const target = Math.abs(q.left) < Math.abs(q.left - track2) ? 0 : track2, off = q.left - target
    if (!way || q.along + way * JOIN_M > lastAlong - 1 || q.along + way * JOIN_M < firstAlong + 1) return []
    const slope = Math.max(-0.12, Math.min(0.12, run > 1 ? (q.left - p.left) / run : 0))
    return Array.from({ length: JOIN_M / 4 }, (_, i) => {
      const t = (i + 1) / (JOIN_M / 4), left = target + off * (2 * t ** 3 - 3 * t ** 2 + 1) + slope * JOIN_M * (t ** 3 - 2 * t ** 2 + t)
      return fromRail(q.along + way * JOIN_M * t, left)
    })
  }

  // Yard and branch tracks. The game draws the two running tracks itself.
  const sideTracks: TrackPathPoint[][] = []
  for (const track of tracks) {
    yield
    const row = points(track), steps: Point[] = []
    row.forEach(([x, z], i) => {
      const [px, pz] = row[Math.max(0, i - 1)], n = Math.ceil(Math.hypot(x - px, z - pz) / TRACK_STEP_M)
      for (let k = 1; k < n; k++) steps.push([px + (x - px) * k / n, pz + (z - pz) * k / n])
      steps.push([x, z])
    })
    let piece: Point[] = [], from = 0
    const close = (to: number) => {
      if (piece.length > 1) {
        const before = from > 0 && onLine(steps[from - 1]) ? joinLine(piece[1], piece[0]) : [], after = to < steps.length && onLine(steps[to]) ? joinLine(piece[piece.length - 2], piece[piece.length - 1]) : []
        sideTracks.push([...before.reverse(), ...piece, ...after].map(([x, z]) => [x, 0, z]))
      }
      piece = []
    }
    steps.forEach(([x, z], i) => {
      if (onLine([x, z]) || !clear(x, z)) { close(i); return }
      if (!piece.length) from = i
      piece.push([x, z])
    })
    close(steps.length)
  }
  if (sideTracks.length) {
    const joins = new LineJoins(), side = yield* trackMeshSteps(name, sideTracks, trackMaterials('timber'), { joins, fixedFromS: siteS + firstAlong, fixed: (singleTrack ? [0] : [0, track2]).map((left) => rail.filter((_, i) => i % 6 === 0).map(([x, z, lx, lz]): TrackPathPoint => [x + lx * left, 0, z + lz * left])) })
    station.userData.joins = joins
    station.add(side.ballast, side.bed, side.rail!, side.sleepers!)
  }
}

/** Repeated track and road parts between stops. Dimensions are millimetres in
 * the tile frame. A bend shares the outer edge of each end with the next part. */
export interface CorridorPlan {
  colours: string[]
  beams: number[][]
  /** The walls of the open cut and the mouth of the cover (tools/station-refs/portland/westLand.mjs). */
  cut?: number[][]
}

export function* corridorSteps(name: string, plan: CorridorPlan): Generator<void, Group> {
  const m = new PartMesher()
  for (const [i, row] of [...plan.beams, ...plan.cut ?? []].entries()) {
    const [colour, x, z, u, v, a, b, width, h, ex, ez, eu, ev, baseY] = row
    const scale = width / (2 * Math.hypot(u - x, v - z))
    const nx = (z - v) * scale, nz = (u - x) * scale
    const ax = (ex ?? x + nx) - x, az = (ez ?? z + nz) - z
    const bx = (eu ?? u + nx) - u, bz = (ev ?? v + nz) - v
    const corner = (px: number, py: number, pz: number): [number, number, number] => [px / 1000, py / 1000, pz / 1000]
    const ring = (y: number) => [
      corner(x - ax, a + y, z - az), corner(x + ax, a + y, z + az),
      corner(u + bx, b + y, v + bz), corner(u - bx, b + y, v - bz)
    ]
    const lo = baseY !== undefined ? [
      corner(x - ax, baseY, z - az), corner(x + ax, baseY, z + az),
      corner(u + bx, baseY, v + bz), corner(u - bx, baseY, v - bz)
    ] : ring(-h / 2)
    const hi = ring(h / 2), paint = plan.colours[colour]
    m.quad('paint', hi[0], hi[1], hi[2], hi[3], paint)
    m.quad('paint', lo[3], lo[2], lo[1], lo[0], paint)
    for (let j = 0; j < 4; j++) {
      const k = (j + 1) % 4
      m.quad('paint', lo[j], lo[k], hi[k], hi[j], paint)
    }
    if (i % 64 === 63) yield
  }
  return m.build(name)
}

/** The same work in small steps, so that a moving train keeps its frame rate. */
export function* stationSteps(name: string, plan: StationPlan, rail: readonly RailRow[], firstAlong: number, siteS = 0, frontage?: Group, groundAt?: (along: number, left: number) => number, inUnderpass?: (along: number, left: number) => boolean, clearRoad?: (x: number, z: number) => boolean, landAt?: (along: number, left: number) => number): Generator<void, Group> {
  const track2 = plan.singleTrack ? 0 : TRACK_2
  const portland = name === 'r2-portland-transportation-center'
  const plinth = plan.plinth ?? 1.2
  const m = new PartMesher()
  const lastAlong = firstAlong + rail.length - 1, { toRail, fromRail } = railFrame(rail, firstAlong)
  const direction = (along: number): Point => {
    const r = rail[Math.min(rail.length - 1, Math.max(0, Math.round(along - firstAlong)))]
    return [-r[3], r[2]]
  }
  const gap = (left: number) => Math.min(Math.abs(left), Math.abs(left - track2))
  const inReach = (x: number, z: number) => {
    const { along, left } = toRail(x, z)
    return Math.abs(left) < REACH_M && along > firstAlong && along < lastAlong
  }

  // Platforms first: the paths, fences and cars keep off them.
  type Deck = { side: 1 | -1; from: number; to: number; inner: number; outer: number }
  const decks: Deck[] = [], walks: number[][] = []
  const addDeck = (deck: Deck) => {
    const same = decks.findIndex(d => d.side === deck.side && d.from < deck.to + 1 && d.to > deck.from - 1)
    if (same < 0) { decks.push(deck); return }
    const [d] = decks.splice(same, 1)
    addDeck({ ...deck, from: Math.min(d.from, deck.from), to: Math.max(d.to, deck.to), outer: Math.abs(d.outer) > Math.abs(deck.outer) ? d.outer : deck.outer })
  }
  const top = plan.high ? PLATFORM_HIGH_M : PLATFORM_LOW_M
  for (const { p, line } of plan.platforms) {
    const at = points(p).map(([x, z]) => toRail(x, z))
    const near = at.reduce((a, b) => gap(b.left) < gap(a.left) ? b : a)
    if (gap(near.left) > 7) {
      if (!line && at.every(q => Math.abs(q.left) < REACH_M)) solid(points(p), 'asphalt_platform', '#8f8d86', top)
      continue
    }
    const side = at.reduce((sum, q) => sum + q.left, 0) > 0 ? 1 : -1, inner = side > 0 ? PLATFORM_EDGE_M : track2 - PLATFORM_EDGE_M
    const lefts = at.map(q => Math.abs(q.left)).sort((a, b) => a - b)
    const width = line ? 3.6 : Math.min(7, Math.max(2.6, lefts[Math.floor(lefts.length * 0.8)] - lefts[Math.floor(lefts.length * 0.2)]))
    const from = Math.max(firstAlong + 2, Math.min(...at.map(q => q.along))), to = Math.min(lastAlong - 2, Math.max(...at.map(q => q.along)))
    if (to - from > 8) addDeck({ side, from, to, inner, outer: inner + side * width })
  }
  for (const { side, from, to, width } of plan.decks ?? []) {
    const inner = side > 0 ? PLATFORM_EDGE_M : track2 - PLATFORM_EDGE_M
    addDeck({ side, from, to, inner, outer: inner + side * width })
  }
  function accessFor(side: number) {
    const shelter = plan.parts.find(p => p.part === 'shelter' && p.side === side && p.entry)
    return shelter?.part === 'shelter' ? shelter.entry : undefined
  }
  function solid(ring: Point[], surface: Surface, side: string, y: number): void {
    const r = orient(ring)
    m.cap(surface, r, y)
    r.forEach((q, i) => m.wall('paint', q, r[(i + 1) % r.length], GROUND - 0.6, y, side))
  }
  const furniture: PlatformSite[] = []
  for (const d of decks) {
    yield
    const steps = Math.max(1, Math.round((d.to - d.from) / 6)), s = d.side
    const y = top
    const access = accessFor(s)
    const bays = portland && s < 0 ? plan.buildings.filter(b => b.walk) : []
    const joint = (i: number) => {
      const a = d.from + (d.to - d.from) * i / steps
      if (!bays.length || Math.abs(a - PORTLAND_ENTRANCE) > 6) return a
      return PORTLAND_ENTRANCE + (a <= PORTLAND_ENTRANCE ? -4 : 4)
    }
    if (access) walks.push(...buildPlatformEntry(m, fromRail, access, d.outer, y, GROUND))
    for (let i = 0; i < steps; i++) {
      const a = joint(i), b = joint(i + 1)
      const strip = (surface: Surface, l0: number, l1: number, h: number, hex?: string) =>
        m.cap(surface, [fromRail(a, l0), fromRail(b, l0), fromRail(b, l1), fromRail(a, l1)], h, hex)
      strip('paint', d.inner, d.inner + s * 0.12, y, '#c4c0b6')
      strip('paint', d.inner + s * 0.12, d.inner + s * 0.72, y + 0.01, '#d9a92c')
      strip(plan.hall ? 'paint' : 'asphalt_platform', d.inner + s * 0.72, d.outer, y, plan.hall ? '#4a4845' : undefined)
      const face = (left: number, flip: boolean) => {
        const p = fromRail(a, left), q = fromRail(b, left)
        if (flip) m.wall('paint', q, p, GROUND - 0.6, y, '#aaa69c')
        else m.wall('paint', p, q, GROUND - 0.6, y, '#aaa69c')
      }
      face(d.inner, s > 0)
      face(d.outer, s < 0)
      if (bays.length && a <= PORTLAND_ENTRANCE && b > PORTLAND_ENTRANCE) {
        walks.push(...buildTrainWalk(m, bays, [fromRail(a, d.outer), fromRail(b, d.outer)], GROUND, top))
        const post = fromRail(a, d.outer - s * 0.12)
        m.bar('paint', [post[0], y, post[1]], [post[0], y + 1.075, post[1]], 0.05, IRON)
      } else if (plan.high && !plan.hall && !access) {
        const railL = d.outer - s * 0.12
        const post = fromRail(a, railL)
        m.bar('paint', [post[0], y, post[1]], [post[0], y + 1.075, post[1]], 0.05, IRON)
        for (const h of [0.55, 1.05]) {
          const p = fromRail(a, railL), q = fromRail(b, railL)
          m.bar('paint', [p[0], y + h, p[1]], [q[0], y + h, q[1]], 0.05, IRON)
        }
      }
    }
    if (plan.high && !plan.hall && !access) {
      const end = fromRail(d.to, d.outer - s * 0.12)
      m.bar('paint', [end[0], y, end[1]], [end[0], y + 1.075, end[1]], 0.05, IRON)
    }
    for (const [along, flip] of [[d.from, s > 0], [d.to, s < 0]] as const) {
      const p = fromRail(along, d.inner), q = fromRail(along, d.outer)
      if (flip) m.wall('paint', p, q, GROUND - 0.6, y, '#aaa69c')
      else m.wall('paint', q, p, GROUND - 0.6, y, '#aaa69c')
    }
    for (let a = d.from + 9; a < d.to - 4; a += 22) {
      // The gabled canopy has its own lights and posts.
      if (portland && a + 9 > -69 && a < -37) continue
      if (access && a + 9 > access.opening[0] && a < access.rampEnd) continue
      const back = d.outer - s * 0.35, [x, z] = fromRail(a, back), r = rail[Math.round(a - firstAlong)]
      if (!plan.hall) lamp(m, x, y, z, [-r[2] * s, -r[3] * s])
      const u = direction(a)
      if (Math.round(a / 22) % 2) { const [bx, bz] = fromRail(a + 7, back - s * 0.2); bench(m, bx, y, bz, s > 0 ? u : [-u[0], -u[1]]) }
      else {
        const [bx, bz] = fromRail(a + 6, back)
        for (const l of [-1.1, 1.1]) m.box('paint', bx + u[0] * l, y, bz + u[1] * l, u, 0.08, 2.52, 0.08, IRON)
        m.signBoard(bx, y + 1.88, bz, u, 2.4, 0.60, 0.06, IRON)
      }
    }
    const raisedStart = Math.abs(d.from) > Math.abs(d.to) ? d.from + 6 : d.to - 20
    if (!plan.hall) furniture.push(...platformSites(d.from, d.to, d.inner, d.outer, y, fromRail, a =>
      !(access && a > access.opening[0] - 2 && a < access.rampEnd + 2) &&
      !(portland && Math.abs(a - PORTLAND_ENTRANCE) < 7) &&
      !plan.parts.some(p => p.part === 'shelter' && p.side === s && a > p.from - 2 && a < p.to + 2) &&
      (plan.high || d.to - d.from <= 90 || a < raisedStart - 2 || a > raisedStart + 16)))
    // A low platform has one short high part for step-free boarding.
    if (!plan.high && d.to - d.from > 90) {
      const a = raisedStart, u = direction(a + 7), c = fromRail(a + 7, d.inner + s * 1.5)
      m.box('paint', c[0], y, c[1], u, 14, PLATFORM_HIGH_M - y, 2.6, '#b3aea2')
      for (const h of [0.5, 1]) {
        const p = fromRail(a, d.inner + s * 2.75), q = fromRail(a + 14, d.inner + s * 2.75)
        m.bar('paint', [p[0], PLATFORM_HIGH_M + h, p[1]], [q[0], PLATFORM_HIGH_M + h, q[1]], 0.05, IRON)
      }
    }
  }
  const onDeck = (along: number, left: number, spare = 0.4) => decks.some(d =>
    along > d.from - spare && along < d.to + spare && left > Math.min(d.inner, d.outer) - spare && left < Math.max(d.inner, d.outer) + spare)

  function ribbon(row: Point[], width: number, y: (i: number) => number, surface: Surface, hex: string | undefined, keep: (x: number, z: number, y: number) => boolean, clearWidth = width, skirt = false): void {
    const cw = clearWidth / 2
    const gAt = (x: number, z: number) => {
      const { along, left } = toRail(x, z)
      return groundAt!(along, left)
    }
    const drape = (x: number, h: number, z: number): [number, number, number] => {
      if (!landAt) return [x, h, z]
      const { along, left } = toRail(x, z)
      return [x, Math.max(h, landAt(along, left) + h - GROUND), z]
    }
    for (let i = 1; i < row.length; i++) {
      const [p, q] = [row[i - 1], row[i]], length = Math.hypot(q[0] - p[0], q[1] - p[1]), parts = Math.max(1, Math.ceil(length / (landAt ? 2 : 6)))
      if (length < 0.2) continue
      const u: Point = [(q[0] - p[0]) / length, (q[1] - p[1]) / length], w = width / 2
      const ok: boolean[] = Array.from({ length: parts }, (_, k) => {
        const at = (t: number): Point => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]
        const a = at(k / parts), b = at((k + 1) / parts), mid = at((k + 0.5) / parts)
        const ymin = Math.min(y(i - 1) + (y(i) - y(i - 1)) * k / parts, y(i - 1) + (y(i) - y(i - 1)) * (k + 1) / parts)
        return keep(mid[0], mid[1], ymin)
          && keep(a[0], a[1], ymin)
          && keep(b[0], b[1], ymin)
          && keep(a[0] - u[1] * cw, a[1] + u[0] * cw, ymin)
          && keep(a[0] + u[1] * cw, a[1] - u[0] * cw, ymin)
          && keep(b[0] - u[1] * cw, b[1] + u[0] * cw, ymin)
          && keep(b[0] + u[1] * cw, b[1] - u[0] * cw, ymin)
      })
      for (let k = 0; k < parts; k++) {
        if (!ok[k]) continue
        const at = (t: number): Point => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]
        const a = at(k / parts), b = at((k + 1) / parts)
        const ya = y(i - 1) + (y(i) - y(i - 1)) * k / parts, yb = y(i - 1) + (y(i) - y(i - 1)) * (k + 1) / parts
        const oa = k > 0 && ok[k - 1] ? 0.15 : 0
        const ob = k < parts - 1 && ok[k + 1] ? 0.15 : 0
        const corners = [
          drape(a[0] - u[0] * oa - u[1] * w, ya, a[1] - u[1] * oa + u[0] * w), drape(b[0] + u[0] * ob - u[1] * w, yb, b[1] + u[1] * ob + u[0] * w),
          drape(b[0] + u[0] * ob + u[1] * w, yb, b[1] + u[1] * ob - u[0] * w), drape(a[0] - u[0] * oa + u[1] * w, ya, a[1] - u[1] * oa - u[0] * w)
        ] as const
        // No road lies on the face of the cut.
        if (landAt && Math.max(...corners.map(c => c[1])) - Math.min(...corners.map(c => c[1])) > 1.2) continue
        m.quad(surface, corners[0], corners[1], corners[2], corners[3], hex)
        if (skirt && groundAt) {
          const al: Point = [a[0] - u[1] * w, a[1] + u[0] * w]
          const bl: Point = [b[0] - u[1] * w, b[1] + u[0] * w]
          const br: Point = [b[0] + u[1] * w, b[1] - u[0] * w]
          const ar: Point = [a[0] + u[1] * w, a[1] - u[0] * w]
          const gAL = gAt(al[0], al[1]), gBL = gAt(bl[0], bl[1]), gBR = gAt(br[0], br[1]), gAR = gAt(ar[0], ar[1])
          const skirtEdge = (p: Point, q: Point, g0: number, g1: number, topY: number, drop: number) => {
            if (drop > 0.4) m.wall('stone', p, q, Math.min(g0, g1) - 1.2, topY, '#8b867d')
            else if (drop > 0.02) m.wall('paint', p, q, Math.min(g0, g1) - 0.15, topY, hex ?? '#8b867d')
          }
          skirtEdge(al, bl, gAL, gBL, Math.max(ya, yb), Math.max(ya - gAL, yb - gBL))
          skirtEdge(br, ar, gBR, gAR, Math.max(ya, yb), Math.max(ya - gAR, yb - gBR))
          if (k === 0 || !ok[k - 1]) skirtEdge(ar, al, gAL, gAR, ya, ya - Math.min(gAL, gAR))
          if (k === parts - 1 || !ok[k + 1]) skirtEdge(bl, br, gBL, gBR, yb, yb - Math.min(gBL, gBR))
        }
      }
    }
  }

  /** Driveways and car park lanes are no street. */
  const lanes = plan.roads.filter(r => r.w > 6 && !r.h?.some(v => v > 0.4)).map(r => points(r.p))
  const nearRoad = (x: number, z: number) => lanes.some(row => row.some(([a, b], i) => {
    if (!i) return false
    const [c, d] = row[i - 1], ex = a - c, ez = b - d, t = Math.min(1, Math.max(0, ((x - c) * ex + (z - d) * ez) / (ex * ex + ez * ez || 1)))
    return Math.hypot(c + ex * t - x, d + ez * t - z) < 9
  }))

  const lots = plan.parking.map(points)
  const buildings = plan.buildings.map(b => ({ ...b, ring: orient(points(b.p)) }))
  for (const b of buildings) {
    // Keep the depot behind the outer edge of its platform.
    if (b.kind === 'depot' || b.kind === 'roof' && b.roof) {
      const at = b.ring.map(([x, z]) => toRail(x, z)), s = at.reduce((sum, q) => sum + q.left, 0) > 0 ? 1 : -1
      const from = Math.min(...at.map(q => q.along)), to = Math.max(...at.map(q => q.along))
      const edge = decks.filter(d => d.side === s && d.from < to && d.to > from).reduce((most, d) => Math.max(most, d.outer * s), s > 0 || plan.singleTrack ? 3.6 : 7.8)
      const move = edge + 0.5 - Math.min(...at.map(q => q.left * s))
      if (move > 0 && move < 16) {
        const u = direction((from + to) / 2)
        b.ring = b.ring.map(([x, z]): Point => [x + u[1] * s * move, z - u[0] * s * move])
      }
    }
  }
  const inBuilding = (x: number, z: number) => buildings.some(b => b.kind !== 'roof' && b.kind !== 'canopy' && contains(b.ring, x, z))
  const clearOfRail = (x: number, z: number, spare: number, reach = REACH_M, over = false) => {
    const { along, left } = toRail(x, z)
    if (plan.hall && !(over && along < HALL.land) && along > plan.hall[0] - 250 && left < HALL.north + spare && left > HALL.south - spare) return false
    if (over && plan.hall && along < HALL.land) return true
    return Math.abs(left) < reach && along > firstAlong && along < lastAlong && gap(left) > spare && !(left < 0 && left > track2) && !onDeck(along, left)
  }

  if (portland) {
    walks.push(buildBusCourt(m, GROUND))
    // Thompson's Point freight apron between the two pairs of stub sidings.
    for (const [inner, outer] of [[6.7, 8.6], [14.6, 17.1]]) {
      const strip = [fromRail(-150, inner), fromRail(-39, inner), fromRail(-39, outer), fromRail(-150, outer)]
      m.cap('stone', strip, GROUND + 0.035, '#8e877d')
      walks.push(strip.flat())
    }
  }
  for (const lot of lots) {
    yield
    // The far edge of the Portland commuter lot is 158 m off the line.
    // Preserve the whole polygon around the mapped aisles, including the corner.
    const eastLot = portland && contains(lot, -80, 30)
    if (!lot.every(([x, z]) => clearOfRail(x, z, 2.6, eastLot ? 160 : REACH_M))) continue
    if (clearRoad && lot.some(([x, z]) => clearRoad(x, z))) continue
    const ring = orient(lot), lotY = GROUND + 0.05
    m.cap('asphalt_platform', ring, lotY)
    if (groundAt) {
      let lowest = GROUND - 0.6
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i], b = ring[(i + 1) % ring.length]
        for (const [x, z] of [a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]] as Point[]) {
          const { along, left } = toRail(x, z)
          lowest = Math.min(lowest, groundAt(along, left) - 1.2)
        }
      }
      const cx = ring.reduce((s, q) => s + q[0], 0) / ring.length
      const cz = ring.reduce((s, q) => s + q[1], 0) / ring.length
      const cr = toRail(cx, cz)
      lowest = Math.min(lowest, groundAt(cr.along, cr.left) - 1.2)
      if (lowest < GROUND - 0.6) {
        ring.forEach((q, i) => m.wall('stone', q, ring[(i + 1) % ring.length], lowest, lotY, '#8b867d'))
      }
    }
    park(ring, eastLot)
  }
  function park(lot: Point[], eastLot: boolean): void {
    const clearAisles = eastLot || name === 'r2-freeport' || name === 'r2-brunswick'
    const aisles = clearAisles ? plan.roads.map(r => ({ row: points(r.p), half: r.w / 2 })) : []
    // Bound a 2.7 x 5 m stall with its circumcircle, including the stripe.
    const onAisle = (x: number, z: number) => aisles.some(({ row, half }) => row.some(([a, b], i) => {
      if (!i) return false
      const [c, d] = row[i - 1], dx = a - c, dz = b - d
      const t = Math.min(1, Math.max(0, ((x - c) * dx + (z - d) * dz) / (dx * dx + dz * dz || 1)))
      return Math.hypot(c + t * dx - x, d + t * dz - z) < half + 2.85
    }))
    let u: Point = [1, 0], longest = 0
    lot.forEach(([x, z], i) => { const [a, b] = lot[(i + 1) % lot.length], l = Math.hypot(a - x, b - z); if (l > longest) { longest = l; u = [(a - x) / l, (b - z) / l] } })
    const v: Point = [u[1], -u[0]], us = lot.map(([x, z]) => x * u[0] + z * u[1]), vs = lot.map(([x, z]) => x * v[0] + z * v[1])
    let cars = 0
    for (let row = Math.min(...vs) + 3, n = 0; row < Math.max(...vs) - 2; row += n++ % 2 ? 6 + 5.2 : 5.2) {
      for (let l = Math.min(...us) + 2; l < Math.max(...us) - 1.4; l += 2.7) {
        const at = (a: number, b: number): Point => [u[0] * a + v[0] * b, u[1] * a + v[1] * b], [x, z] = at(l, row)
        if (!contains(lot, ...at(l - 1.4, row - 2.5)) || !contains(lot, ...at(l + 1.4, row + 2.5)) || inBuilding(x, z)) continue
        if (clearAisles && (onAisle(x, z) || !contains(lot, ...at(l + 1.4, row - 2.5)) || !contains(lot, ...at(l - 1.4, row + 2.5)))) continue
        const [sx, sz] = at(l - 1.35, row)
        m.cap('paint', [[-0.05, -2.4], [0.05, -2.4], [0.05, 2.4], [-0.05, 2.4]].map(([a, b]): Point => [sx + u[0] * a + v[0] * b, sz + u[1] * a + v[1] * b]), GROUND + 0.07, '#d8d8d2')
        const seed = hash(x, z)
        if (seed < 0.5 && cars < 34) { car(m, x, GROUND + 0.05, z, v, seed * 2); cars++ }
      }
    }
  }

  for (const road of plan.roads) {
    yield
    const row = points(road.p), h = road.h, lift = (i: number) => GROUND + 0.09 + (h?.[i] ?? 0)
    if (road.span) {
      buildStreetSpan(m, row, road.w, lift(0), road.span)
      continue
    }
    // Thompsons Point Road crosses both tracks at grade. A single inset
    // slab carries the road through the flangeway, below the rail heads.
    if (road.crossing) {
      ribbon(row, road.w, () => -0.045, 'asphalt_platform', undefined, inReach)
      continue
    }
    const raised = h?.some(v => v > 0.4)
    const keep = raised
      ? (x: number, z: number, y: number) => inReach(x, z) && (y > 6.25 || clearOfRail(x, z, 4.5))
      : (x: number, z: number) => {
          if (!clearOfRail(x, z, 2.75, REACH_M, true) || inBuilding(x, z)) return false
          if (clearRoad?.(x, z)) return false
          if (inUnderpass) {
            const { along, left } = toRail(x, z)
            if (inUnderpass(along, left)) return false
          }
          return true
        }
    ribbon(row, road.w, lift, 'asphalt_platform', undefined, keep, road.w, !raised)
    if (road.main) ribbon(row, 0.16, i => lift(i) + 0.02, 'paint', '#c9a233', keep, road.w)
    if (!raised) continue
    let open: boolean | undefined
    for (let i = 1; i < row.length; i++) {
      const [p, q] = [row[i - 1], row[i]], length = Math.hypot(q[0] - p[0], q[1] - p[1])
      if (length < 0.5 || !inReach((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)) continue
      const u: Point = [(q[0] - p[0]) / length, (q[1] - p[1]) / length], w = road.w / 2 + 0.3, parts = Math.ceil(length / 5)
      for (let k = 0; k < parts; k++) {
        const a: Point = [p[0] + u[0] * length * k / parts, p[1] + u[1] * length * k / parts], b: Point = [p[0] + u[0] * length * (k + 1) / parts, p[1] + u[1] * length * (k + 1) / parts]
        const ya = lift(i - 1) + (lift(i) - lift(i - 1)) * k / parts, yb = lift(i - 1) + (lift(i) - lift(i - 1)) * (k + 1) / parts
        const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, near = gap(toRail(mx, mz).left), was = open
        if (Math.max(ya, yb) < 0.5 || !keep(mx, mz, Math.min(ya, yb))) { open = undefined; continue }
        // I-295 also spans the parallel siding and the path behind it.
        open = (portland && road.bridge && near < 12 + w) || near < (road.bridge ? 9 : 5) || !clearOfRail(mx, mz, w + 6)
        // The closed end of each approach, and the beams between the two.
        if (was !== undefined && was !== open && gap(toRail(...a).left) > w * 0.5 + 2.4) {
          const [f, g]: Point[] = [1, -1].map(s => [a[0] + u[1] * w * s, a[1] - u[0] * w * s])
          m.wall('stone', f, g, GROUND - 0.6, ya, '#9c978b')
          m.wall('stone', g, f, GROUND - 0.6, ya, '#9c978b')
        }
        if (open && Math.min(ya, yb) > 6.6) for (const s of [-0.9, -0.3, 0.3, 0.9]) {
          const o = w * s
          m.bar('paint', [a[0] + u[1] * o, ya - 0.95, a[1] - u[0] * o], [b[0] + u[1] * o, yb - 0.95, b[1] - u[0] * o], 0.34, '#5f6e5b')
        }
        for (const s of [1, -1]) {
          const A: Point = [a[0] + u[1] * w * s, a[1] - u[0] * w * s], B: Point = [b[0] + u[1] * w * s, b[1] - u[0] * w * s]
          const [f, g, yf, yg] = s > 0 ? [A, B, ya, yb] : [B, A, yb, ya], foot = (y: number) => open ? Math.max(y - 1.05, Math.min(5.6, y - 0.8)) : GROUND - 0.6
          m.quad('stone', [g[0], foot(yg), g[1]], [f[0], foot(yf), f[1]], [f[0], yf + 0.02, f[1]], [g[0], yg + 0.02, g[1]], open ? '#6f7f6a' : '#9c978b')
          m.bar('paint', [A[0], ya + 0.95, A[1]], [B[0], yb + 0.95, B[1]], 0.1, '#6f7f6a')
          m.bar('paint', [A[0], ya, A[1]], [A[0], ya + 0.95, A[1]], 0.1, '#6f7f6a')
        }
        if (open) m.quad('paint', [a[0] + u[1] * w, ya - 0.8, a[1] - u[0] * w], [b[0] + u[1] * w, yb - 0.8, b[1] - u[0] * w], [b[0] - u[1] * w, yb - 0.8, b[1] + u[0] * w], [a[0] - u[1] * w, ya - 0.8, a[1] + u[0] * w], '#55594f')
      }
    }
  }
  for (const path of plan.paths) {
    if (portland && path.at(-2) === plan.platforms[0].p[2] && path.at(-1) === plan.platforms[0].p[3]) continue
    ribbon(points(path), 1.6, () => GROUND + 0.07, 'paint', '#76746d', (x, z) => clearOfRail(x, z, 2.4) && !inBuilding(x, z) && !lots.some(lot => contains(lot, x, z)), 1.6, true)
  }

  function fenceRow(row: Point[], y: number, h: number, keep = (_x: number, _z: number) => true): void {
    for (let i = 1; i < row.length; i++) {
      const [p, q] = [row[i - 1], row[i]], n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 2.6))
      for (let k = 0; k < n; k++) {
        const a: Point = [p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n], b: Point = [p[0] + (q[0] - p[0]) * (k + 1) / n, p[1] + (q[1] - p[1]) * (k + 1) / n]
        if (!keep(...a) || !keep(...b)) continue
        m.box('paint', a[0], y - 0.3, a[1], [1, 0], 0.07, h + 0.3, 0.07, IRON)
        for (const f of [0.12, 0.55, 0.98]) m.bar('paint', [a[0], y + h * f, a[1]], [b[0], y + h * f, b[1]], 0.035, IRON)
      }
    }
  }
  for (const fence of plan.fences) {
    yield
    const row = points(fence)
    if (row.some(([x, z]) => Math.abs(toRail(x, z).left) < NEAR_M)) fenceRow(row, GROUND, 1.3, (x, z) => clearOfRail(x, z, 2.4))
  }

  for (const b of buildings) {
    yield
    // Retain the footprint for paths, cars and vegetation even with custom walls.
    if (b.walk || (frontage && b.frontage)) continue
    const at = b.ring.map(([x, z]) => toRail(x, z)), closest = at.reduce((x, y) => gap(y.left) < gap(x.left) ? y : x)
    // Keep complete footprints that straddle the end of the playable
    // line. The depot neighbour lies just past the last sampled rail row.
    if (portland) {
      if (!b.ring.every(([x, z]) => Math.hypot(x, z) < 245) || Math.abs(closest.left) > REACH_M) continue
    } else if (at.some(q => Math.abs(q.left) > REACH_M || q.along <= firstAlong + 1 || q.along >= lastAlong - 1)) continue
    if (b.kind === 'canopy' || b.kind === 'roof') {
      const from = Math.min(...at.map(q => q.along)), to = Math.max(...at.map(q => q.along))
      const lefts = at.map(q => q.left), width = Math.max(...lefts) - Math.min(...lefts)
      if (gap(closest.left) < 8 && to - from > width) {
        canopy({ side: lefts.reduce((sum, l) => sum + l, 0) > 0 ? 1 : -1, from, to, width: Math.min(5, width), roof: b.roof ?? 'gable', color: b.color ?? '#5b626a', post: b.post ?? '#33383d' })
      } else if (b.roof && gap(closest.left) > 1.8) pavilion(b)
      else if (clearOfRail(...b.ring[0], 2.4)) freeRoof(b.ring, b.h, b.color ?? '#d5d5d0')
      continue
    }
    if (!b.base && at.some(q => gap(q.left) < 3.4 || q.left < 0 && q.left > track2) || !b.base && at.some(q => onDeck(q.along, q.left, 0))) continue
    house(b, Math.abs(closest.left) < NEAR_M)
  }

  function freeRoof(ring: Point[], h: number, color: string): void {
    m.cap('paint', ring, h + 0.3, color)
    m.cap('paint', ring, h, '#c5c5bf', true)
    ring.forEach((q, i) => m.wall('paint', q, ring[(i + 1) % ring.length], h, h + 0.3, color))
    const cx = ring.reduce((s, q) => s + q[0], 0) / ring.length, cz = ring.reduce((s, q) => s + q[1], 0) / ring.length
    for (const [x, z] of ring.length > 8 ? ring.filter((_, i) => i % 3 === 0) : ring) m.box('paint', x + (cx - x) * 0.12, GROUND, z + (cz - z) * 0.12, [1, 0], 0.2, h - GROUND, 0.2, '#8a8f93')
  }

  /** Hipped or gabled roof on posts, over a raised floor. `color` closes the core with walls. */
  function pavilion(b: Building & { ring: Point[] }): void {
    const [r] = rectangles(b.ring, true), L = r.length / 2 - 0.5, W = r.width / 2 - 0.5
    const at = (l: number, w: number): Point => [r.x + r.u[0] * l - r.u[1] * w, r.z + r.u[1] * l + r.u[0] * w]
    pitchedRoof(m, { ...r, length: r.length - 1, width: r.width - 1 }, b.h, { shape: b.roof === 'gable' ? 'gable' : 'hip', pitch: 0.62, eave: 0.6, color: b.roofColor, wall: 'siding', wallColor: b.post ?? '#6b5a48', trim: '#e2ded4' })
    m.box('paint', r.x, GROUND - 0.4, r.z, r.u, r.length - 0.6, top + 0.42 - GROUND, r.width - 0.6, '#aaa69c')
    const n = Math.max(1, Math.round(L / 2))
    for (let i = 0; i <= n; i++) for (const w of [-W, W]) {
      const [x, z] = at(-L + 2 * L * i / n, w)
      m.box('paint', x, top, z, r.u, 0.24, b.h - top, 0.24, b.post ?? '#6b5a48')
    }
    if (!b.color) return
    const ring = [at(-L * 0.55, -W * 0.6), at(L * 0.55, -W * 0.6), at(L * 0.55, W * 0.6), at(-L * 0.55, W * 0.6)]
    ring.forEach((q, i) => {
      const next = ring[(i + 1) % 4]
      m.wall(b.wall ?? 'siding', q, next, top, b.h, b.color)
      windows(m, q, next, top, { width: 0.9, height: 1.2, pitch: 2.2, sill: 0.9, frame: '#e2ded4', detail: true })
    })
  }

  /** A side without a street: few openings, a loading door, pipes and vents. */
  function rear(b: Building, q: Point, next: Point, length: number, out: Point, wall: Surface, seed: number, s: { floors: number; floorH: number; base: number; frame: string; detail: boolean }): void {
    const u: Point = [(next[0] - q[0]) / length, (next[1] - q[1]) / length], at = (l: number, off = 0): Point => [q[0] + u[0] * l + out[0] * off, q[1] + u[1] * l + out[1] * off]
    const pitch = 4.6 + 3 * (seed * 7 % 1), slots = Math.floor((length - 1.6) / pitch), size = pick([[1, 0.8], [0.9, 1.3], [1.5, 0.9]], seed * 13 % 1)
    // Older sheds have a painted or rendered lower part.
    if (wall !== 'siding' && seed > 0.45) m.wall('paint', at(0, 0.04), at(length, 0.04), s.base + GROUND - 0.1, s.base + 1.1 + seed, pick(['#8f8b82', '#a39e92', '#6f7376', '#7c6b5c'], seed * 23 % 1))
    for (let i = 0; i < slots; i++) {
      const l = length / 2 + (i - (slots - 1) / 2) * pitch, a = at(l - size[0] / 2 - 0.4), c = at(l + size[0] / 2 + 0.4)
      for (let f = 0; f < s.floors; f++) {
        const r = hash(seed * 91 + i, f + 3)
        if (f === 0 && b.kind === 'works' && r > 0.72 && s.floorH > 2.7) {
          const [x, z] = at(l, 0.02), H = Math.min(3, s.floorH - 0.4)
          m.box('paint', x, s.base + GROUND, z, u, 3.2, H, 0.12, '#565b5e')
          m.box('paint', x, s.base + GROUND, z, u, 2.9, H - 0.15, 0.2, pick(['#a9adab', '#7d8a90', '#b7b2a4'], r * 31 % 1))
          continue
        }
        if (r > (f ? 0.6 : 0.34)) continue
        windows(m, a, c, s.base + f * s.floorH, { width: size[0], height: Math.min(size[1], s.floorH - 1.9), pitch: size[0], sill: 1.5, frame: s.frame, detail: s.detail && f < 3 })
      }
    }
    if (!s.detail || length < 8) return
    for (let k = 1; k < slots; k += Math.ceil(13 / pitch)) {
      const [x, z] = at(length / 2 + (k - slots / 2) * pitch, 0.12)
      m.box('paint', x, GROUND, z, u, 0.13, b.h - GROUND, 0.13, '#5f6467')
    }
    const [x, z] = at(length * (0.3 + 0.4 * seed), 0.45)
    if (clearOfRail(x, z, 3)) m.box('paint', x, GROUND, z, u, 1.5, 1.2, 0.8, '#9aa09f')
  }

  function house(b: Building & { ring: Point[] }, detail: boolean): void {
    const [cx, cz] = b.ring.reduce((s, q) => [s[0] + q[0] / b.ring.length, s[1] + q[1] / b.ring.length], [0, 0]), seed = hash(cx, cz)
    const small = b.kind === 'house' || b.kind === 'shed'
    const wall: Surface = b.wall ?? (b.kind === 'garage' ? 'paint' : small || b.kind === 'church' ? 'siding' : b.kind === 'plant' || b.kind === 'works' && seed > 0.72 ? 'siding' : seed < 0.5 ? 'brick' : seed < 0.62 ? 'paint' : 'stone')
    const color = b.color ?? pick(small || b.kind === 'church' ? HOUSE : wall === 'brick' ? BRICK : PALE, seed * 5 % 1), trim = small && color === '#f0eee8' ? '#c9cdd0' : '#ece9e1'
    const rects = b.kind === 'plant' || b.kind === 'garage' || b.kind === 'office' || b.kind === 'flats' ? [] : rectangles(b.ring, b.roof !== undefined)
    const pitched = rects.length > 0 && b.roof !== 'flat' && (small || b.kind === 'depot' || b.kind === 'church' || rects.every(r => r.width < 12) && seed > 0.5)
    const h = b.h, wallTop = pitched ? h : h + 0.5
    b.ring.forEach((q, i) => m.wall(wall, q, b.ring[(i + 1) % b.ring.length], b.base ?? GROUND - plinth, wallTop, color))
    if (b.base) m.cap('paint', b.ring, b.base, '#77756f', true)
    const base = b.base ?? 0, floors = Math.max(1, Math.floor((h - base - 0.2) / 2.8)), floorH = (h - base - 0.1) / floors
    const trade = b.kind === 'shop' || b.kind === 'works'
    const panes = pick([{ width: 1.4, height: 1.6, pitch: 3, sill: 0.8 }, { width: 1, height: 1.9, pitch: 2.3, sill: 0.6 }, { width: 2.3, height: 1.3, pitch: 3.9, sill: 0.95 }, { width: 1.2, height: 1.2, pitch: 4.4, sill: 1 }], seed * 11 % 1)
    const frame = trade ? pick([trim, '#3c4043', '#5b4a3c', '#dcd8cc'], seed * 17 % 1) : trim
    const style = {
      garage: { width: 6.6, height: 1.3, pitch: 7.4, sill: 1.05 },
      house: { width: 0.95, height: 1.4, pitch: 2.9, sill: 0.8 }, shed: { width: 0.8, height: 0.8, pitch: 5, sill: 1.1 }, church: { width: 1, height: 3.4, pitch: 3.6, sill: 1.6 },
      plant: { width: 2.2, height: 1, pitch: 6.5, sill: 1.6 }, office: { width: 2.2, height: 1.9, pitch: 2.7, sill: 0.7 }, flats: { width: 1.3, height: 1.5, pitch: 3.2, sill: 0.8 },
      shop: panes, works: panes, depot: { width: 1.2, height: 1.9, pitch: 2.7, sill: 0.7 },
    }[b.kind as Exclude<BuildingKind, 'roof' | 'canopy'>]
    const tall = b.kind === 'church' ? 1 : floors
    const faces = b.ring.map((q, i) => {
      const next = b.ring[(i + 1) % b.ring.length], length = Math.hypot(next[0] - q[0], next[1] - q[1])
      const out: Point = [(next[1] - q[1]) / length, (q[0] - next[0]) / length], x = (q[0] + next[0]) / 2, z = (q[1] + next[1]) / 2
      return { q, next, length, out, street: trade && length > 5 && nearRoad(x + out[0] * 9, z + out[1] * 9) }
    })
    if (trade && !faces.some(f => f.street)) {
      const far = (f: (typeof faces)[number]) => f.length < 5 ? -1 : Math.abs(toRail((f.q[0] + f.next[0]) / 2 + f.out[0] * 3, (f.q[1] + f.next[1]) / 2 + f.out[1] * 3).left)
      faces.reduce((x, y) => far(y) > far(x) ? y : x).street = true
    }
    faces.forEach(({ q, next, length, street, out }, i) => {
      if (length < 2.4 || b.kind === 'shed' && length < 5) return
      if (trade && !street) { rear(b, q, next, length, out, wall, hash(seed + i, cz), { floors, floorH, base, frame, detail }); return }
      if (trade && detail && length > 7) m.wall('paint', [q[0] + out[0] * 0.05, q[1] + out[1] * 0.05], [next[0] + out[0] * 0.05, next[1] + out[1] * 0.05], base + floorH - 0.35, base + floorH, frame)
      for (let f = 0; f < tall; f++) {
        const ground = f === 0 && b.kind === 'shop' && length > 7
        windows(m, q, next, base + f * floorH, ground
          ? { width: 2.6, height: Math.min(2, floorH - 1), pitch: 3.4, sill: 0.45, frame: '#3a3f44', detail }
          : { ...style, height: Math.min(style.height, floorH - style.sill - 0.35), frame, detail: detail && f < 3 }, f === 0 && !base && b.kind !== 'garage' && length > 6 ? Math.floor(length / style.pitch / 2) : -1)
      }
    })
    if (!pitched) {
      m.cap('paint', b.ring, h, pick(['#4b4e50', '#6b6d6c', '#595a58'], seed * 3 % 1))
      b.ring.forEach((q, i) => {
        const n = b.ring[(i + 1) % b.ring.length]
        m.wall('paint', n, q, h, wallTop, '#8a8780')
        m.bar('paint', [q[0], wallTop, q[1]], [n[0], wallTop, n[1]], 0.26, wall === 'brick' ? '#c9c2b2' : '#77797a')
      })
      const top = rects[0]
      if (top && top.width > 9) m.box('paint', top.x, h, top.z, top.u, 3, 1.3, 2, '#a7aaab')
      return
    }
    const roof: RoofStyle = { shape: b.roof === 'hip' || !b.roof && seed > 0.8 ? 'hip' : 'gable', pitch: b.kind === 'church' ? 1.1 : b.kind === 'depot' ? 0.55 : 0.75, eave: b.eave ?? 0.4, color: b.roofColor, wall, wallColor: color, trim }
    const tops = rects.map(r => pitchedRoof(m, r, h, roof)), main = rects[0]
    if (b.kind === 'church') {
      const end = main.length / 2 - 1.8, x = main.x + main.u[0] * end, z = main.z + main.u[1] * end
      m.box(wall, x, GROUND, z, main.u, 3.6, h + 6, 3.6, color)
      pitchedRoof(m, { x, z, u: main.u, length: 3.6, width: 3.6 }, h + 5.8, { ...roof, shape: 'hip', pitch: 3.2, eave: 0.15 })
    } else if (b.kind === 'house' && main.length > 7) {
      m.box('brick', main.x + main.u[0] * main.length * 0.22 + main.u[1] * 0.6, tops[0] - 1.4, main.z + main.u[1] * main.length * 0.22 - main.u[0] * 0.6, main.u, 0.7, 2.1, 0.6, '#7d4436')
    }
    if (b.gable) {
      // The entrance gable is on the face that looks away from the track.
      const { left } = toRail(main.x, main.z), out = main.u
      const v: Point = [out[1], -out[0]], away = Math.sign(toRail(main.x + v[0] * 5, main.z + v[1] * 5).left - left) * Math.sign(left)
      const reach = main.width / 2 - 1, r: Rect = { x: main.x + v[0] * away * reach, z: main.z + v[1] * away * reach, u: v, length: main.width / 2 + 5, width: 10 }
      pitchedRoof(m, r, h, { ...roof, shape: 'gable', wall: 'siding', wallColor: b.gable })
      const face: Point[] = [-1, 1].map(side => [r.x + v[0] * away * (r.length / 2 - 1.5) + out[0] * 4 * side * away, r.z + v[1] * away * (r.length / 2 - 1.5) + out[1] * 4 * side * away])
      m.wall('paint', face[1], face[0], GROUND, h, IRON)
      windows(m, face[1], face[0], GROUND, { width: 1.35, height: h - 0.6, pitch: 1.5, sill: 0.25, frame: IRON, detail: true })
      for (const l of [-4.6, 4.6]) m.box('brick', r.x + v[0] * away * (r.length / 2 - 0.4) + out[0] * l, GROUND, r.z + v[1] * away * (r.length / 2 - 0.4) + out[1] * l, v, 0.6, h - GROUND, 0.6, color)
    }
    if (b.tower) {
      const l = main.length * 0.12, w = main.width / 2 - 1.2, x = main.x + main.u[0] * l + main.u[1] * w, z = main.z + main.u[1] * l - main.u[0] * w, lit = b.tower - 2.4
      m.box(wall, x, GROUND, z, main.u, 4, lit - GROUND, 4, color)
      m.box('window_glow', x, lit, z, main.u, 3.3, 2, 3.3)
      for (const a of [-1.7, 1.7]) for (const d of [-1.7, 1.7]) m.box('paint', x + main.u[0] * a + main.u[1] * d, lit, z + main.u[1] * a - main.u[0] * d, main.u, 0.3, 2, 0.3, trim)
      pitchedRoof(m, { x, z, u: main.u, length: 3.8, width: 3.8 }, lit + 2, { ...roof, shape: 'hip', pitch: 0.5, eave: 0.7 })
    }
    if (b.tier) {
      const r: Rect = { ...main, length: main.length * 0.62, width: main.width * 0.62 }, y = h + 0.4, H = 3
      m.box(wall, r.x, y, r.z, r.u, r.length, H, r.width, color)
      const at = (l: number, w: number): Point => [r.x + r.u[0] * l + r.u[1] * w, r.z + r.u[1] * l - r.u[0] * w], L = r.length / 2, W = r.width / 2
      const ring = [at(-L, W), at(L, W), at(L, -W), at(-L, -W)]
      ring.forEach((q, i) => windows(m, q, ring[(i + 1) % 4], y, { width: 1.1, height: 0.6, pitch: 1.8, sill: 1.9, frame: trim, detail: true }))
      tops[0] = pitchedRoof(m, r, y + H, { ...roof, eave: 1.1, pitch: 0.4 })
    }
    for (let i = 0; i < (b.cupolas ?? 0); i++) {
      const l = main.length * ((i + 0.5) / (b.cupolas ?? 1) - 0.5)
      cupola(m, main.x + main.u[0] * l, tops[0] - 0.7, main.z + main.u[1] * l, main.u, b.gable ?? '#e6e1d4')
    }
  }

  function canopy(c: { side: 1 | -1; from: number; to: number; width: number; roof: string; color: string; post: string; entry?: PlatformEntry }): void {
    const s = c.side, half = c.width / 2, y = top + 3
    const inner = c.entry ? c.entry.walk - c.width : s > 0 ? PLATFORM_EDGE_M + .35 : track2 - PLATFORM_EDGE_M - .35
    const mid = inner + s * half
    const profile = c.roof === 'vault' ? [[-1, 0.15], [-0.4, 0.62], [0.3, 0.66], [1, 0.1]] : c.roof === 'gable' ? [[-1, 0], [0, 0.95], [1, 0]] : c.roof === 'butterfly' ? [[-1, 0.6], [0, 0], [1, 0.6]] : [[-1, 0.12], [1, 0.12]]
    const n = Math.max(1, Math.round((c.to - c.from) / 5.5))
    for (let i = 0; i <= n; i++) {
      const a = c.from + (c.to - c.from) * i / n
      if (i < n) {
        const b = c.from + (c.to - c.from) * (i + 1) / n
        for (let k = 1; k < profile.length; k++) {
          const [l0, h0] = profile[k - 1], [l1, h1] = profile[k]
          const P = (al: number, l: number, h: number, d: number) => { const [x, z] = fromRail(al, mid + l * half); return [x, y + h + d, z] as const }
          m.quad('paint', P(a, l0, h0, 0.12), P(b, l0, h0, 0.12), P(b, l1, h1, 0.12), P(a, l1, h1, 0.12), c.color)
          m.quad('paint', P(a, l0, h0, 0), P(a, l1, h1, 0), P(b, l1, h1, 0), P(b, l0, h0, 0), '#8d8f8e')
        }
        for (const l of [-1, 1]) {
          const [p, q] = [fromRail(a, mid + l * half), fromRail(b, mid + l * half)], h = l < 0 ? profile[0][1] : profile.at(-1)![1]
          m.bar('paint', [p[0], y + h, p[1]], [q[0], y + h, q[1]], 0.2, c.post)
        }
      }
      if (c.entry && c.roof === 'gable' && (i === 0 || i === n)) {
        const [x, z] = fromRail(a, mid)
        const [ax, az] = fromRail(a, mid - half), [bx, bz] = fromRail(a, mid + half)
        // Close the two ends of the gable above the end beams.
        const ends = [[ax, y, az], [bx, y, bz]] as const
        m.tri('paint', ends[i === 0 ? 1 : 0], ends[i === 0 ? 0 : 1], [x, y + .95, z], c.post)
      }
      if (i === n && !c.entry) continue
      let post = c.entry ? a : a + (c.to - c.from) / n / 2
      if (c.entry && post > c.entry.opening[0] && post < c.entry.opening[1]) post = c.entry.opening[1] + .35
      if (portland && Math.abs(post - PORTLAND_ENTRANCE) < 4) post = PORTLAND_ENTRANCE + 4
      for (const l of c.entry ? [-.86, .86] : c.width > 3.4 ? [-0.1, 0.62] : [0.5]) {
        const [x, z] = fromRail(post, mid + s * l * half), u = direction(post)
        const base = c.entry && l > 0 ? GROUND : top
        m.box('paint', x, base, z, u, .2, c.entry ? y + .08 - base : 3.25, .2, c.post)
        if (c.entry && l > 0) m.box('paint', x, base, z, u, .48, .72, .48, '#b0ada6')
      }
      const [p, q] = [fromRail(post, mid - half * 0.95), fromRail(post, mid + half * 0.95)]
      m.bar('paint', [p[0], y + 0.05, p[1]], [q[0], y + 0.05, q[1]], 0.16, c.post)
      const [lx, lz] = fromRail(post, mid)
      m.box('lamp_glow', lx, y - 0.1, lz, direction(post), 1.2, 0.06, 0.16)
    }
  }

  function footbridge(c: Footbridge): void {
    const u = direction(c.at), deck = 6.3, size = c.style === 'solid' ? 3 : 5.4, depthOf = (i: number) => c.depths?.[i] ?? size
    for (const [i, left] of c.ends.entries()) {
      const [x, z] = fromRail(c.at, left), s = i ? -1 : 1
      if (c.style === 'solid') {
        m.box('paint', x, GROUND - 0.6, z, u, 3, 10.4 - GROUND, 3, c.tower)
        for (const h of [3.4, 6.2, 9]) m.box('paint', x, h, z, u, 3.03, 0.06, 3.03, '#77746c')
        m.box('paint', x, top + 0.02, z, u, 1.7, 2.5, 3.04, IRON)
        m.box('window_glow', x, top + 0.02, z, u, 1.5, 2.3, 3.08)
        m.box('paint', x, top, z, u, 0.08, 2.4, 3.12, IRON)
      } else {
        const depth = depthOf(i), half = size / 2 - 0.15, out = depth / 2 - 0.15
        m.box('paint', x, GROUND - 0.6, z, u, size + 0.2, 1.4, depth + 0.2, '#a29d92')
        for (const l of [-half, 0, half]) for (const w of [-out, out]) {
          const [px, pz] = fromRail(c.at + l, left + w)
          m.box('paint', px, GROUND, pz, u, 0.28, 10 - GROUND, 0.28, c.frame)
        }
        for (const h of [0.8, 3.5, deck, 9.6]) {
          for (const w of [-out, out]) m.bar('paint', [x + u[0] * -half + u[1] * w, h, z + u[1] * -half - u[0] * w], [x + u[0] * half + u[1] * w, h, z + u[1] * half - u[0] * w], 0.22, c.frame)
          for (const l of [-half, half]) m.bar('paint', [x + u[0] * l + u[1] * -out, h, z + u[1] * l + u[0] * out], [x + u[0] * l + u[1] * out, h, z + u[1] * l - u[0] * out], 0.22, c.frame)
        }
        m.box('paint', x, 0.8, z, u, size - 0.5, 8.2, depth - 0.5, c.tower)
        m.box('paint', x, 10, z, u, size + 1.6, 0.3, depth + Math.min(1.6, depth * 0.2), '#4d5358')
      }
      if (c.stairs) flight(c, left, s, deck)
    }
    const [high, low] = c.ends[0] > c.ends[1] ? [0, 1] : [1, 0], L0 = c.ends[high] - depthOf(high) / 2, L1 = c.ends[low] + depthOf(low) / 2, bays = Math.max(2, Math.round((L0 - L1) / 2.4))
    for (const w of [-1.3, 1.3]) {
      const P = (t: number, y: number) => { const [x, z] = fromRail(c.at + w, L0 + (L1 - L0) * t); return [x, y, z] as const }
      for (const y of [deck, deck + 1.1, deck + 2.7]) m.bar('paint', P(0, y), P(1, y), 0.18, c.frame)
      for (let k = 0; k <= bays; k++) {
        m.bar('paint', P(k / bays, deck), P(k / bays, deck + 2.7), 0.12, c.frame)
        if (k < bays) m.bar('paint', P(k / bays, k % 2 ? deck + 2.7 : deck), P((k + 1) / bays, k % 2 ? deck : deck + 2.7), 0.1, c.frame)
      }
    }
    const [x, z] = fromRail(c.at, (L0 + L1) / 2), across: Point = [u[1], -u[0]], span = L0 - L1
    m.box('paint', x, deck - 0.3, z, across, span, 0.3, 2.7, '#8e928f')
    m.box('paint', x, deck + 2.75, z, across, span, 0.12, 2.9, '#c3c9cc')
  }

  /** Closed stairs with side beams, rails and a roof, from the bridge deck to the platform. */
  function flight(c: Footbridge, left: number, s: number, deck: number): void {
    const from = c.at + 1.5 * s, run = 11.5, steps = 34, y0 = top, half = 1.05
    const P = (t: number, w: number, y: number) => { const [x, z] = fromRail(from + run * t * s, left + w); return [x, y, z] as const }
    const line = (t: number) => deck + (y0 - deck) * t
    const quad = (a: readonly [number, number, number], b: readonly [number, number, number], d: readonly [number, number, number], e: readonly [number, number, number], hex: string) => {
      m.quad('paint', a, b, d, e, hex)
      m.quad('paint', e, d, b, a, hex)
    }
    for (let k = 0; k < steps; k++) {
      const t0 = k / steps, t1 = (k + 1) / steps, y = line(t1), up = line(t0)
      quad(P(t0, -half, y), P(t1, -half, y), P(t1, half, y), P(t0, half, y), '#a8a49a')
      quad(P(t0, -half, y), P(t0, half, y), P(t0, half, up), P(t0, -half, up), '#8b877e')
    }
    quad(P(0, -half, line(0) - 0.45), P(1, -half, y0 - 0.1), P(1, half, y0 - 0.1), P(0, half, line(0) - 0.45), '#7d7a73')
    for (const w of [-half, half]) {
      quad(P(0, w, line(0) - 0.5), P(1, w, line(1) - 0.2), P(1, w, line(1) + 0.18), P(0, w, line(0) + 0.18), c.frame)
      for (const h of [0.6, 1.05]) m.bar('paint', P(0, w, line(0) + h), P(1, w, line(1) + h), 0.07, c.frame)
      for (let k = 0; k <= 8; k++) m.bar('paint', P(k / 8, w, line(k / 8)), P(k / 8, w, line(k / 8) + (k % 4 ? 1.05 : 2.6)), 0.08, c.frame)
      for (const t of [0.5, 0.98]) {
        const [x, , z] = P(t, w, 0)
        m.box('paint', x, GROUND, z, direction(c.at), 0.16, line(t) - GROUND, 0.16, c.frame)
      }
    }
    quad(P(0, -half - 0.2, line(0) + 2.6), P(1, -half - 0.2, line(1) + 2.6), P(1, half + 0.2, line(1) + 2.6), P(0, half + 0.2, line(0) + 2.6), '#cfd5d8')
  }

  if (plan.hall) {
    // One bay more laps over the first ring of the cover.
    const from = plan.hall[0] - 9, to = plan.hall[1], n = Math.round((to - from) / 9), { north, south } = HALL, deck = decks[0]
    const row = (left: number) => Array.from({ length: n + 1 }, (_, i) => fromRail(from + (to - from) * i / n, left))
    const N = row(north), S = row(south), roofN = row(north + 0.4), roofS = row(south - 0.4)
    const both = (p: Point, q: Point, y0: number, y1: number, hex: string) => { m.wall('paint', p, q, y0, y1, hex); m.wall('paint', q, p, y0, y1, hex) }
    const band = row(south + 0.06)
    for (const [i, end] of [[1, -7.65], [n, -7.65]] as const) both(fromRail(from + (to - from) * i / n, end), S[i], GROUND - 0.6, i > 1 ? HALL.height : HALL.landHeight, '#8b8880')
    for (let i = 0; i < n; i++) {
      yield
      const a = from + (to - from) * i / n, mid = a + (to - from) / n / 2, u = direction(mid), across: Point = [u[1], -u[0]]
      const low = mid < HALL.land, [height, thick, beam] = low ? [HALL.landHeight, 0.2, 0] : [HALL.height, 0.5, 0.75]
      both(N[i], N[i + 1], GROUND - 0.6, height, '#8b8880')
      both(S[i], S[i + 1], GROUND - 0.6, height, '#8b8880')
      m.wall('paint', band[i], band[i + 1], 1.9, 2.5, '#6b2f2c')
      m.wall('paint', band[i + 1], band[i], 1.9, 2.5, '#6b2f2c')
      for (const l of [-3, 0, 3]) for (const left of [north - 0.02, south + 0.02]) {
        const [jx, jz] = fromRail(mid + l, left)
        m.box('paint', jx, GROUND, jz, u, 0.07, height - GROUND, 0.06, '#5f5c55')
      }
      m.cap('paint', [N[i], N[i + 1], S[i + 1], S[i]], height, '#5d5b57', true)
      if (low) {
        m.cap('asphalt_platform', [N[i], N[i + 1], S[i + 1], S[i]], GROUND - 0.04)
        if (a + (to - from) / n > HALL.land) both(N[i + 1], S[i + 1], height, HALL.height, '#8b8880')
      }
      m.cap('paint', [roofN[i], roofN[i + 1], roofS[i + 1], roofS[i]], height + thick, '#8d8a82')
      for (const [p, q] of [[roofN[i], roofN[i + 1]], [roofS[i + 1], roofS[i]]]) m.wall('paint', p, q, height, height + thick, '#8d8a82')
      const [bx, bz] = fromRail(mid, (north + south) / 2)
      if (beam) m.box('paint', bx, height - beam, bz, across, north - south, beam, 0.7, '#6d6a64')
      if (deck && mid > deck.from + 2 && mid < deck.to - 2) {
        const [cx, cz] = fromRail(mid, (deck.inner + deck.outer) / 2 - 0.4)
        m.box('paint', cx, top, cz, u, 0.75, height - top - beam + 0.05, 0.75, '#77736b')
        m.box('paint', cx, top, cz, u, 0.79, 1.1, 0.79, '#5b2a26')
        for (const left of [deck.inner - 0.9, deck.outer + 0.9]) for (const l of [-2.6, 2.6]) {
          const [x, z] = fromRail(mid + l, left)
          m.box('lamp_glow', x, 4.55, z, u, 2.6, 0.09, 0.22)
          for (const e of [-1, 1]) m.box('paint', x + u[0] * e, 4.64, z + u[1] * e, u, 0.04, height - 4.64, 0.04, IRON)
        }
      }
      for (const h of [3.3, 3.55, 4.1]) m.box('paint', ...fromRail(mid, north - 0.09).flatMap((v, k) => k ? [h, v] : [v]) as [number, number, number], u, (to - from) / n, 0.09, 0.1, '#4a4844')
      const [x, z] = fromRail(mid, north - 0.08)
      m.box('lamp_glow', x, 2.6, z, u, 0.9, 0.16, 0.12)
    }
  }

  for (const part of plan.parts) {
    if (part.part === 'footbridge') footbridge(part)
    else if (part.part === 'shelter') canopy({ post: '#33383d', ...part })
    else if (part.part === 'backFence') {
      for (const d of decks.filter(q => q.side === part.side)) {
        const opening = accessFor(d.side)?.opening
        const runs = opening ? [[d.from, opening[0]], [opening[1], d.to]] : [[d.from, d.to]]
        for (const [start, end] of runs) {
          const row: Point[] = []
          for (let a = start; a <= end; a += 6) row.push(fromRail(a, d.outer - d.side * .1))
          if (opening && (end - start) % 6) row.push(fromRail(end, d.outer - d.side * .1))
          fenceRow(row, top, opening ? 1.14 : 1.7)
          if (opening) {
            const [x, z] = row.at(-1)!
            m.box('paint', x, top, z, [1, 0], .07, 1.14, .07, IRON)
          }
        }
      }
    }
    else if (part.part === 'trackFence') {
      const row: Point[] = []
      for (let a = Math.max(firstAlong, part.from); a <= Math.min(lastAlong, part.to); a += 6) row.push(fromRail(a, track2 / 2))
      fenceRow(row, 0, 1.15)
    } else {
      const deck = decks.find(d => d.side === part.side), [x, z] = fromRail(part.at, (deck?.outer ?? part.side * 5) - part.side * 0.5), u = direction(part.at)
      m.box('paint', x, top, z, u, 0.1, 3.2, 0.1, IRON)
      for (let k = 0; k < 12; k++) {
        const a = k / 6 * Math.PI, b = (k + 1) / 6 * Math.PI, P = (t: number) => [x + u[0] * Math.cos(t) * 0.5, top + 3.6 + Math.sin(t) * 0.5, z + u[1] * Math.cos(t) * 0.5] as const, c = [x, top + 3.6, z] as const
        m.tri('paint', c, P(a), P(b), '#f4f4f0')
        m.tri('paint', c, P(b), P(a), '#f4f4f0')
      }
      m.box('paint', x, top + 3.72, z, u, 0.56, 0.13, 0.05, '#16181a')
      m.box('paint', x, top + 3.3, z, u, 0.13, 0.45, 0.05, '#16181a')
    }
  }
  const station = m.build(name)
  if (frontage) station.add(frontage)
  // The surveyed siding continues beyond the last passenger stop. Keep it
  // through the grade crossing and up to the next mapped tangent.
  const sideClear = (x: number, z: number) => clearOfRail(x, z, LINE_COPY_M)
    || (portland && toRail(x, z).along === lastAlong && Math.hypot(x, z) < 175 && toRail(x, z).left > LINE_COPY_M)
  yield* addSideTracks(station, name, plan.tracks, rail, firstAlong, siteS, sideClear, plan.singleTrack)
  station.userData.platformSites = furniture
  station.userData.decks = decks.map(d => {
    const steps = Math.max(1, Math.round((d.to - d.from) / 6))
    const innerEdge = Array.from({ length: steps + 1 }, (_, i) => fromRail(d.from + (d.to - d.from) * i / steps, d.inner))
    const outerEdge = Array.from({ length: steps + 1 }, (_, i) => fromRail(d.to - (d.to - d.from) * i / steps, d.outer))
    return [...innerEdge, ...outerEdge].flat()
  }).concat(walks)
  return station
}

/** The outline with its outside on the right of each edge. */
function orient(ring: Point[]): Point[] {
  const area = ring.reduce((sum, [x, z], i) => { const [a, b] = ring[(i + 1) % ring.length]; return sum + x * b - a * z }, 0)
  return area > 0 ? ring : ring.toReversed()
}

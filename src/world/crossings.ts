import { GLOBAL_LOOP_LENGTH_M } from './GlobalRailNetwork'
import { gamePast, surveyPast, surveyedLines, type SurveyedLine } from './surveyedRail'
import { TERMINUS_BUFFER_AHEAD_M } from './terminus'
import { evaluateElevation } from './WorldSpline'
import { sceneryFromGame, registerSceneryPoint, type SceneryRegistration } from './sceneryRegistration'

/**
 * Streets, paths and streams that cross a measured line (tools/station-refs/legcrossings.py), with their surveyed height over the rail.
 * The land follows them here: a cut down to a street under the line, a bank up to a bridge. src/world/stations/legCrossings.ts builds the rest.
 */
type PavingEnd = readonly [past: number, right: number, surfaceOverRail: number, paintRun: number]

export interface CrossingData {
  registration?: SceneryRegistration
  /** Mapped bank paths that stay outside the source water polygon. */
  riverBankPaths?: readonly number[]
  /** Open-span crossings whose approach fill ends at the abutment plane. */
  boundedApproaches?: readonly number[]
  /** Extend the interpolated banks beyond short survey clips in high relief. */
  valleyBanks?: boolean
  /** Survey centre and bank run beyond the water edge for deep gorges. */
  waterBanks?: readonly (readonly [number, number])[]
  /** Historical water/bridge-surface proxies, [survey centre, water over bridge surface]. */
  waterLevels?: readonly (readonly [number, number])[]
  /** Crossing, unrounded half width and the cut ends of the baked station street. */
  stationJoins?: readonly (readonly [number, number, PavingEnd, PavingEnd])[]
  /** Byte offset and absolute quantized start, for gaps beyond the 16-bit delta. */
  starts?: readonly (readonly [number, number])[]
  firstM: number
  alongM: number
  sideM: number
  heightM: number
  halfM: number
  data: string
  /** Crossing centre and both ends in survey metres for bridges wider than the byte offsets. */
  wideSpans?: readonly (readonly number[])[]
  /** Survey ranges where one rail deck crosses streets at different angles. */
  skewPierClearance?: readonly (readonly number[])[]
  /** Survey ranges where the approach also crosses a river on a road bridge. */
  bridgeApproaches?: readonly (readonly number[])[]
  /** Places with room for a pier: metres along the line, then metres to the right of it. */
  piers?: readonly (readonly number[])[]
  legs?: readonly (readonly number[])[]
  /** Two superposed roadways on one frame, lower and upper crossing centres in survey metres. */
  doubleDecks?: readonly (readonly [number, number])[]
  /** Crossing, flat half width, outer half width, then triples of past, right and relative elevation. */
  approachGrades?: readonly (readonly number[])[]
  /** Road bench in coarse terrain: flat and outer radii, then triples of survey distance, right, height over rail. */
  roadGrades?: readonly (readonly number[])[]
  /** Benches that reach the verge, one terrain column beyond the ballast. */
  vergeGrades?: readonly (readonly number[])[]
  /** Survey centres where a high bank continues across the road deck. */
  continuousDecks?: readonly number[]
  /** Path bridge and end with a graded approach instead of steps. */
  trailLandings?: readonly (readonly [number, 0 | 1])[]
  /** Survey intervals with open column bents instead of solid pier walls. */
  columnBents?: readonly (readonly number[])[]
  /** Bridges with tracks of a station beside the line, on or under them: metres along the line, then the sides (-1 left, 1 right). */
  yards?: readonly (readonly number[])[]
  /** Survey metre, shared rail deck left edge, optional limit of separate siding spans. */
  yardDecks?: readonly (readonly [number, number, number?])[]
  /** Metres along the line and right of it, degrees from the line into the tunnel, half the width, index in `MOUTHS`. */
  mouths?: readonly (readonly number[])[]
  /** Crossing, intersection centre (past, right), relative grade, flat and outer radii, optional parapet opening (past, right, radius). */
  aprons?: readonly (readonly number[])[]
  /** Crossing, deck end and depth of an elevated building entrance. */
  entrances?: readonly (readonly number[])[]
}

export type CrossingKind = 'over' | 'under' | 'level' | 'water'

export interface Crossing {
  riverBankPath?: boolean
  boundedApproach?: boolean
  /** False when registration puts this mapped street wholly beside the rail. */
  crossesRail?: boolean
  kind: CrossingKind
  /** Class of the station kits, or `PATH_CLS` for a path. */
  cls: number
  halfM: number
  oneway: boolean
  /** Pavement on the side of the lower and of the higher distance. */
  pave: readonly [boolean, boolean]
  /** Stairs behind the first and the last point. */
  stairs: readonly [boolean, boolean]
  /** Metres along the game line, metres right of it, height over the rail there, and metres along the street. */
  points: readonly CrossingPoint[]
  /** Points at the line and at the two ends of the deck. */
  mid: number
  lo: number
  hi: number
  /** Surveyed ends of the railway bridge over it, in metres along the line from the crossing. */
  span: readonly [number, number] | null
  skewPierClearance?: boolean
  bridgeApproach?: boolean
  stationJoin?: readonly [PavingEnd, PavingEnd]
  from: number
  to: number
  /** A foot tunnel that comes out in the open on one side only: 1 on the right of the line, -1 on the left. */
  low: -1 | 1 | null
  /** How far beside it the land follows: farther where it lies deep, so that the bank reaches the top. */
  reachM: number
  valleyBank?: boolean
  /** Sides of the line where the piers of a bridge stand. The builder places them itself without this. */
  piers?: readonly number[]
  /** The same for a plain bridge over the tracks of a station. */
  legs?: readonly number[]
  continuousDeck?: boolean
  columnBent?: boolean
  upperDeckRiseM?: number
  approachGrades?: { flat: number; radius: number; points: { past: number; lat: number; h: number }[] }[]
  /** Sides where other tracks of a station lie beside the line, on the same bridge or under it. */
  yard?: readonly number[]
  yardDeckLeftM?: number
  sidingLimitM?: number
  aprons?: { past: number; lat: number; h: number; flat: number; radius: number; mouth?: [number, number, number] }[]
  entrance?: { end: number; depth: number }
}
export interface CrossingPoint { past: number; lat: number; h: number; run: number }

const MOUTHS = ['street', 'stairs'] as const
/** The end of a tunnel that crosses the line or runs beside it: a mouth in the slope, or a stair house. */
export interface TunnelMouth { past: number; lat: number; turn: number; halfM: number; kind: (typeof MOUTHS)[number] }

export const PATH_CLS = 11
const KINDS: readonly CrossingKind[] = ['over', 'under', 'level', 'water']
const HEAD_BYTES = 15

export function decodeCrossings(d: CrossingData, toGame: (dataM: number) => number = (m) => m, deferRegistration = false): Crossing[] {
  const b = Uint8Array.from(atob(d.data), (c) => c.charCodeAt(0)), view = new DataView(b.buffer), out: Crossing[] = []
  const starts = new Map(d.starts)
  let start = 0
  for (let i = 0; i < b.length;) {
    const head = b[i], count = b[i + 3], [mid, lo, hi] = [b[i + 4], b[i + 5], b[i + 6]]
    const span: [number, number] = [view.getInt8(i + 7) * d.alongM, view.getInt8(i + 8) * d.alongM]
    start = starts.get(i) ?? start + view.getUint16(i + 9, true)
    let along = start, side = view.getInt16(i + 11, true), h = view.getInt16(i + 13, true), run = 0
    const points: CrossingPoint[] = [{ past: toGame(d.firstM + along * d.alongM), lat: side * d.sideM, h: h * d.heightM, run }]
    const cls = b[i + 1], halfM = b[i + 2] * d.halfM
    i += HEAD_BYTES
    for (let k = 1; k < count; k++, i += 3) {
      along += view.getInt8(i)
      side += view.getInt8(i + 1)
      h += view.getInt8(i + 2)
      const p = { past: toGame(d.firstM + along * d.alongM), lat: side * d.sideM, h: h * d.heightM }, q = points[k - 1]
      run += Math.hypot(p.past - q.past, p.lat - q.lat)
      points.push({ ...p, run })
    }
    const kind = KINDS[head & 3], stairs: [boolean, boolean] = [(head & 64) > 0, (head & 128) > 0]
    const low = kind !== 'under' || stairs[0] === stairs[1] ? null : points[stairs[0] ? hi : lo].lat > points[mid].lat ? 1 : -1
    const pasts = points.map((p) => p.past)
    const lats = points.map((p) => p.lat)
    const degeneratePath = cls === PATH_CLS && kind !== 'water' && Math.max(...lats) - Math.min(...lats) < 0.5
    const reach = kind === 'under' || kind === 'water' ? Math.min(DEEP_REACH_M, Math.max(REACH_M, halfM + VERGE_M - points[mid].h / BANK_GRADE)) : REACH_M
    const valleyBank = d.valleyBanks && kind === 'water'
    out.push({
      valleyBank,
      kind, cls, halfM, oneway: (head & 4) > 0, pave: [(head & 8) > 0, (head & 16) > 0], stairs, low,
      points, mid, lo, hi, span: span[0] || span[1] ? span : null, from: Math.min(...pasts), to: Math.max(...pasts),
      crossesRail: degeneratePath ? false : undefined,
      reachM: valleyBank ? halfM + Math.max(100, (15 - points[mid].h) * 2) : reach + (kind === 'under' ? CUT_FADE_M : 0)
    })
  }
  for (const [m, left, limit] of d.yardDecks ?? []) {
    const c = out.find(o => (o.kind === 'under' || o.kind === 'water') && Math.abs(o.points[o.mid].past - toGame(m)) < 1)
    if (!c) throw new Error(`Missing yard crossing at ${m}`)
    c.yardDeckLeftM = left
    c.sidingLimitM = limit
  }
  for (const [m, half, a, b] of d.stationJoins ?? []) {
    const c = out.find(o => o.kind === 'level' && Math.abs(o.points[o.mid].past - toGame(m)) < 1)
    if (!c || !(a[1] < 0 && b[1] > 0 && half > 0)) throw new Error(`Invalid station road join at ${m}`)
    const end = ([past, lat, h, run]: PavingEnd): PavingEnd => [toGame(past), lat, h, run]
    c.stationJoin = [end(a), end(b)]
    c.halfM = half
  }
  for (const [a, b] of d.columnBents ?? []) {
    const start = toGame(a), end = toGame(b)
    for (const c of out) if (c.kind === 'over' && c.points[c.mid].past >= start && c.points[c.mid].past <= end) c.columnBent = true
  }
  const bridgeAt = (m: number) => out.find(c => c.kind === 'over' && Math.abs(c.points[c.mid].past - toGame(m)) < 1)
  for (const m of d.boundedApproaches ?? []) {
    const c = bridgeAt(m)
    if (!c) throw new Error(`Missing bounded road approach at ${m}`)
    c.boundedApproach = true
  }
  for (const [m, end] of d.trailLandings ?? []) {
    const c = bridgeAt(m)
    if (!c || c.cls !== PATH_CLS) throw new Error(`Missing path bridge at ${m}`)
    const stairs: [boolean, boolean] = [...c.stairs]
    stairs[end] = false
    c.stairs = stairs
  }
  for (const m of d.continuousDecks ?? []) {
    const c = bridgeAt(m)
    if (!c) throw new Error(`Missing overbridge at ${m}`)
    c.continuousDeck = true
  }
  for (const [start, end] of d.skewPierClearance ?? []) {
    for (const c of out) if (c.kind === 'under' && c.points[c.mid].past >= toGame(start) && c.points[c.mid].past <= toGame(end)) c.skewPierClearance = true
  }
  for (const [start, end] of d.bridgeApproaches ?? []) {
    for (const c of out) if ((c.kind === 'under' || c.kind === 'level') && c.points[c.mid].past >= toGame(start) && c.points[c.mid].past <= toGame(end)) c.bridgeApproach = true
  }
  for (const [m, past, lat, h, flat, radius, x, z, width] of d.aprons ?? []) {
    const c = bridgeAt(m) ?? out.find(o => (o.kind === 'under' || o.kind === 'water') && Math.abs(o.points[o.mid].past - toGame(m)) < 1)
    if (!c) throw new Error(`Missing road junction crossing at ${m}`)
    c.aprons ??= []
    c.aprons.push({ past: toGame(past), lat, h, flat, radius, mouth: width ? [toGame(x), z, width] : undefined })
    c.from = Math.min(c.from, toGame(past) - radius)
    c.to = Math.max(c.to, toGame(past) + radius)
  }
  for (const [m, flat, radius, ...v] of d.approachGrades ?? []) {
    const c = bridgeAt(m)
    if (!c || v.length < 6 || v.length % 3 || radius <= flat) throw new Error(`Invalid approach grade at ${m}`)
    const points = Array.from({ length: v.length / 3 }, (_, i) => ({ past: toGame(v[i * 3]), lat: v[i * 3 + 1], h: v[i * 3 + 2] }))
    if (points.some((p, i) => i > 0 && p.lat <= points[i - 1].lat)) throw new Error(`Unordered approach profile at ${m}`)
    c.approachGrades ??= []
    c.approachGrades.push({ flat, radius, points })
    for (const p of points) {
      c.from = Math.min(c.from, p.past - radius)
      c.to = Math.max(c.to, p.past + radius)
    }
  }
  for (const [m, end, depth] of d.entrances ?? []) {
    const c = bridgeAt(m)
    if (!c || c.cls < PATH_CLS) throw new Error(`Missing pedestrian bridge at ${m}`)
    c.entrance = { end, depth }
  }
  for (const m of d.riverBankPaths ?? []) {
    const c = out.find(c => c.kind !== 'water' && Math.abs(c.points[c.mid].past - toGame(m)) < 1)
    if (!c) throw new Error(`Missing mapped bank path at ${m}`)
    c.riverBankPath = true
  }
  for (const [m, run] of d.waterBanks ?? []) {
    const c = out.find(o => o.kind === 'water' && Math.abs(o.points[o.mid].past - toGame(m)) < 1)
    if (!c || run <= 0) throw new Error(`Invalid river bank at ${m}`)
    c.reachM = Math.max(c.reachM, c.halfM + run)
  }
  for (const [m, level] of d.waterLevels ?? []) {
    const c = out.find(c => c.kind === 'water' && Math.abs(c.points[c.mid].past - toGame(m)) < 1)
    if (!c) throw new Error(`Missing water-level reference at ${m}`)
    const delta = level - c.points[c.mid].h
    c.points = c.points.map(p => ({ ...p, h: p.h + delta }))
  }
  if (!deferRegistration) registerCrossingGeometry(out, d, toGame)
  return out
}

function registerCrossingGeometry(list: Crossing[], data: CrossingData, toGame: (m: number) => number): void {
  if (!data.registration) return
  const place = (past: number, lat: number) => sceneryFromGame(data.registration, toGame, past, lat)
  for (const c of list) {
    const middle = c.points[c.mid].past
    let run = 0
    c.points = c.points.map((q, i, ps) => {
      const p = place(q.past, q.lat)
      if (i) { const prev = place(ps[i - 1].past, ps[i - 1].lat); run += Math.hypot(p.past - prev.past, p.right - prev.right) }
      return { past: p.past, lat: p.right, h: q.h + p.dy, run }
    })
    if (c.span) { const at = c.points[c.mid].past; c.span = c.span.map(s => place(middle + s, 0).past - at) as [number, number] }
    if (c.stationJoin) c.stationJoin = c.stationJoin.map(([s, l, h, run]) => { const p = place(s, l); return [p.past, p.right, h + p.dy, run] }) as unknown as typeof c.stationJoin
    c.approachGrades = c.approachGrades?.map(g => ({ ...g, points: g.points.map(q => { const p = place(q.past, q.lat); return { past: p.past, lat: p.right, h: q.h + p.dy } }).sort((a, b) => a.lat - b.lat) }))
    c.aprons = c.aprons?.map(a => { const p = place(a.past, a.lat), m = a.mouth && place(a.mouth[0], a.mouth[1]); return { ...a, past: p.past, lat: p.right, h: a.h + p.dy, mouth: m ? [m.past, m.right, a.mouth![2]] : undefined } })
    c.piers = c.piers?.map(lat => place(middle, lat).right)
    c.legs = c.legs?.map(lat => place(middle, lat).right)
    c.from = Math.min(place(c.from, 0).past, c.span ? c.points[c.mid].past + c.span[0] : Infinity, ...c.points.map(p => p.past), ...(c.aprons ?? []).map(p => p.past - p.radius), ...(c.approachGrades ?? []).flatMap(g => g.points.map(p => p.past - g.radius)))
    c.to = Math.max(place(c.to, 0).past, c.span ? c.points[c.mid].past + c.span[1] : -Infinity, ...c.points.map(p => p.past), ...(c.aprons ?? []).map(p => p.past + p.radius), ...(c.approachGrades ?? []).flatMap(g => g.points.map(p => p.past + g.radius)))
    const lats = c.points.map(p => p.lat)
    const degeneratePath = c.cls === PATH_CLS && c.kind !== 'water' && Math.max(...lats) - Math.min(...lats) < 0.5
    c.crossesRail = !degeneratePath && Math.min(...lats) <= c.halfM + BED_RIGHT_M && Math.max(...lats) >= -c.halfM - BED_LEFT_M
    if (c.kind === 'over' && c.crossesRail) {
      const spanMin = Math.min(c.points[c.lo].lat, c.points[c.hi].lat)
      const spanMax = Math.max(c.points[c.lo].lat, c.points[c.hi].lat)
      // If registration moved the railway outside the baked abutment indices,
      // re-center mid/lo/hi on the actual crossing so the open span clears both
      // tracks instead of seating an abutment wall on the line.
      if (spanMin > -BED_LEFT_M || spanMax < BED_RIGHT_M) {
        let bestMid = c.mid, bestD = Infinity
        c.points.forEach((p, i) => {
          const d = Math.abs(p.lat)
          if (d < bestD) { bestD = d; bestMid = i }
        })
        let lo = bestMid, hi = bestMid
        if (c.points[0].lat > c.points[c.points.length - 1].lat) {
          while (lo > 0 && c.points[lo].lat < BED_RIGHT_M) lo--
          while (hi < c.points.length - 1 && c.points[hi].lat > -BED_LEFT_M) hi++
        } else {
          while (lo > 0 && c.points[lo].lat > -BED_LEFT_M) lo--
          while (hi < c.points.length - 1 && c.points[hi].lat < BED_RIGHT_M) hi++
        }
        c.mid = bestMid
        c.lo = lo
        c.hi = hi
      }
    }
  }
}

/** Beside the line the bed keeps its own shape, from the left track to the second one on the right. */
export const BED_LEFT_M = 8.5
export const BED_RIGHT_M = 12.7
/** Level ground beside a street, wide enough for the rows of the land mesh, and the grade of the bank behind it. */
const VERGE_M = 4
const BANK_GRADE = 0.75
export const WATER_DEPTH_M = 1.3
/** The land takes its own height again over this distance at the far end of a street. */
const FADE_M = 45
/** The ground under a bridge of the line goes on behind the front of the abutment, out of sight. */
const BEHIND_FRONT_M = 4
const CELL_M = 64
// Two terrain rows beyond the graded road. Include them in the spatial index.
const CUT_FADE_M = 12
// Three terrain rows from the outer deck to the undisturbed water polygon.
const YARD_BANK_FADE_M = 18
const REACH_M = 34
const DEEP_REACH_M = 75

/** A street under the line stays this far over the lake beside it. The one water plane of the game would flood a lower one. */
const DRY_STREET_M = 0.35

function keepDry(l: SurveyedLine, baseS: number, list: readonly Crossing[]): void {
  for (const c of list) {
    if (c.kind !== 'under') continue
    const at = surveyPast(l, c.points[c.mid].past), lake = l.line.scape?.lakes.find(([a, b]) => at > a && at < b)
    if (!lake) continue
    const floor = evaluateElevation(l.stopS) + lake[2] + DRY_STREET_M
    for (const p of c.points as CrossingPoint[]) p.h = Math.max(p.h, floor - evaluateElevation(baseS + p.past))
  }
}

export interface LineCrossings { baseS: number; lengthM: number; list: Crossing[]; mouths: TunnelMouth[]; cells: Map<number, Crossing[]> }
interface RoadGrade {
  verge: boolean
  flat: number
  radius: number
  points: { past: number; lat: number; h: number }[]
}

function indexRoadGrades(data: CrossingData, line: SurveyedLine) {
  const cells = new Map<number, RoadGrade[]>()
  for (const verge of [false, true]) for (const [flat, radius, ...v] of (verge ? data.vergeGrades : data.roadGrades) ?? []) {
    if (flat < 0 || radius <= flat || v.length < 6 || v.length % 3) throw new Error(`Invalid road grade on ${line.line.id}`)
    const points = Array.from({ length: v.length / 3 }, (_, i) => { const p = registerSceneryPoint(data.registration, v[i * 3], v[i * 3 + 1]); return { past: gamePast(line, p.past), lat: p.right, h: v[i * 3 + 2] + p.dy } })
    const pasts = points.map(p => p.past), grade = { flat, radius, points, verge }
    for (let k = Math.floor((Math.min(...pasts) - radius) / CELL_M); k <= Math.floor((Math.max(...pasts) + radius) / CELL_M); k++) {
      cells.set(k, [...(cells.get(k) ?? []), grade])
    }
  }
  return cells
}

// At a bend, use the nearest point on the whole centreline. Blending each
// segment independently would produce a hump where their shoulders overlap.
function gradeRoad(y: number, past: number, lat: number, railY: number, grades: RoadGrade[]) {
  // The verge ends at the first terrain vertex outside the two ballast shoulders.
  // Keep the inner columns at -4, 0, 4 and 7.5 m untouched.
  if (lat > -7.5 && lat < 11.5) return y
  for (const { flat, radius, points, verge } of grades) {
    if (!verge && lat > -BED_LEFT_M && lat < BED_RIGHT_M) continue
    let best = radius, h = 0
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i], dp = b.past - a.past, dl = b.lat - a.lat
      const t = Math.min(1, Math.max(0, ((past - a.past) * dp + (lat - a.lat) * dl) / Math.max(1e-6, dp * dp + dl * dl)))
      const d = Math.hypot(past - a.past - dp * t, lat - a.lat - dl * t)
      if (d < best) { best = d; h = a.h + (b.h - a.h) * t }
    }
    if (best < radius) y += (railY + h - y) * ease((radius - best) / (radius - flat))
  }
  return y
}

interface IndexedLine { grades?: Map<number, RoadGrade[]>; data: CrossingData; at: LineCrossings }
let lines: IndexedLine[] | null = null

function all(): IndexedLine[] {
  return (lines ??= surveyedLines().flatMap((l) => {
    const data = l.line.crossings
    if (!data) return []
    const baseS = l.stopS + (l.reversal ? TERMINUS_BUFFER_AHEAD_M : 0), toGame = (m: number) => gamePast(l, m), list = decodeCrossings(data, toGame, true), cells = new Map<number, Crossing[]>()
    for (const [past, a, b] of data.wideSpans ?? []) {
      const middle = gamePast(l, past)
      const c = list.find(c => (c.kind === 'water' || c.kind === 'under') && Math.abs(c.points[c.mid].past - middle) < 0.5)
      if (!c) throw new Error(`No mapped crossing on ${l.line.id} at ${past} m`)
      const start = gamePast(l, a), end = gamePast(l, b)
      c.span = [start - c.points[c.mid].past, end - c.points[c.mid].past]
      c.from = Math.min(c.from, start)
      c.to = Math.max(c.to, end)
    }
    for (const [past, ...piers] of data.piers ?? []) for (const c of list) if (c.kind === 'over' && Math.abs(c.points[c.mid].past - gamePast(l, past)) < 3) c.piers = piers
    for (const [past, ...legs] of data.legs ?? []) for (const c of list) if (c.kind === 'over' && Math.abs(c.points[c.mid].past - gamePast(l, past)) < 3) c.legs = legs
    for (const [lowerM, upperM] of data.doubleDecks ?? []) {
      // Rounded pier keys alone cannot separate decks less than three metres apart.
      const deck = (m: number) => list.find(c => c.kind === 'over' && Math.abs(c.points[c.mid].past - gamePast(l, m)) < 0.25)
      const lower = deck(lowerM), upper = deck(upperM)
      const legs = data.legs?.find(([m, ...sites]) => Math.abs(m - lowerM) <= 0.5 && sites.length)
      if (!lower || !upper || !legs || upper.points[upper.mid].h - lower.points[lower.mid].h < 5.5) {
        throw new Error(`Invalid double deck on ${l.line.id} at ${lowerM} m`)
      }
      lower.legs = legs.slice(1)
      lower.columnBent = true
      lower.upperDeckRiseM = upper.points[upper.mid].h - lower.points[lower.mid].h
      upper.legs = [] // Upper bearings rest on the lower deck's side posts.
    }
    for (const [past, ...sides] of data.yards ?? []) for (const c of list) if (c.kind !== 'level' && Math.abs(c.points[c.mid].past - gamePast(l, past)) < 3) c.yard = sides
    registerCrossingGeometry(list, data, toGame)
    keepDry(l, baseS, list)
    for (const c of list) for (let k = Math.floor((c.from - c.reachM) / CELL_M); k <= Math.floor((c.to + c.reachM) / CELL_M); k++) cells.set(k, [...(cells.get(k) ?? []), c])
    const mouths = (data.mouths ?? []).map(([past, lat, turn, halfM, kind]): TunnelMouth => { const p = registerSceneryPoint(data.registration, past, lat); return { past: toGame(p.past), lat: p.right, turn: (turn * Math.PI) / 180 - p.turn, halfM, kind: MOUTHS[kind] } })
    return [{ data, grades: (data.roadGrades || data.vergeGrades) && indexRoadGrades(data, l), at: { baseS, lengthM: l.lengthM, list, mouths, cells } }]
  }))
}

/** Call it when the data of a line has loaded. */
export function resetCrossings(): void {
  lines = null
}

export const mouthsOf = (data: CrossingData | undefined): readonly TunnelMouth[] => (data && all().find((l) => l.data === data)?.at.mouths) || []
export const crossingsOf = (data: CrossingData | undefined): readonly Crossing[] => (data && all().find((l) => l.data === data)?.at.list) || []

function near(s: number): { past: number; list: readonly Crossing[]; grades?: RoadGrade[] } | null {
  for (const { at, grades } of all()) {
    const past = (((s - at.baseS) % GLOBAL_LOOP_LENGTH_M) + GLOBAL_LOOP_LENGTH_M) % GLOBAL_LOOP_LENGTH_M
    if (past > at.lengthM) continue
    const cell = Math.floor(past / CELL_M), list = at.cells.get(cell), road = grades?.get(cell)
    if (list || road) return { past, list: list ?? [], grades: road }
  }
  return null
}

const ease = (x: number) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c) }

/** Where a street lies at a distance to the side of the line, near the line. */
export function crossingAt(c: Crossing, lat: number): { past: number; h: number } {
  const p = c.points, up = p[p.length - 1].lat > p[0].lat || p[c.hi].lat > p[c.lo].lat
  let i = Math.min(p.length - 2, c.mid)
  while (i > 0 && (up ? p[i].lat > lat : p[i].lat < lat)) i--
  while (i < p.length - 2 && (up ? p[i + 1].lat < lat : p[i + 1].lat > lat)) i++
  const a = p[i], b = p[i + 1], d = b.lat - a.lat, t = Math.abs(d) < 0.01 ? 0 : Math.min(1.5, Math.max(-0.5, (lat - a.lat) / d))
  return { past: a.past + (b.past - a.past) * t, h: a.h + (b.h - a.h) * t }
}

/** How many metres of the line one metre across the street takes. */
export function crossingSkew(c: Crossing): number {
  const a = c.points[Math.max(0, Math.min(c.lo, c.mid - 1))], b = c.points[Math.min(c.points.length - 1, Math.max(c.hi, c.mid + 1))]
  return Math.min(3, Math.hypot(b.past - a.past, b.lat - a.lat) / Math.max(0.1, Math.abs(b.lat - a.lat)))
}

const FRONT_M = 0.9
/** The two fronts of the abutments of a railway bridge, in metres along the line from the street. */
export function openingOf(c: Crossing): [number, number] {
  const half = (c.halfM + FRONT_M) * crossingSkew(c)
  return c.span ? [Math.min(-half, c.span[0]), Math.max(half, c.span[1])] : [-half, half]
}

/** The track graph samples every 8 m. Carry a full shoulder past the
 * abutment and across the cut behind it, even on a skew approach. */
export function sidingDeckAt(s: number, left: number, margin?: number): CrossingKind | 'separate' | undefined {
  const at = near(s)
  if (!at) return
  for (const c of at.list) {
    if (!c.yardDeckLeftM || left < -BED_RIGHT_M || left > (c.sidingLimitM ?? c.yardDeckLeftM)) continue
    const [a, b] = openingOf(c)
    const d = at.past - crossingAt(c, -left).past
    const shoulder = margin ?? (BEHIND_FRONT_M + 8 + Math.max(0, -c.points[c.mid].h) / BANK_GRADE)
    if (d >= a - shoulder && d <= b + shoulder) {
      if (c.sidingLimitM !== undefined && Math.abs(left) > c.yardDeckLeftM) return 'separate'
      return c.kind
    }
  }
}

/** Height of the land with the streets that cross the line cut in or banked up. */
export function applyCrossings(y: number, s: number, lat: number, railY: number): number {
  const at = near(s)
  if (!at) return y
  const ground = applyCrossingsList(y, at.past, lat, railY, at.list)
  return at.grades ? gradeRoad(ground, at.past, lat, railY, at.grades) : ground
}

/** Shared terrain grading for any list of crossings around `past` (used by both measured lines and Portland/Maine coast). */
export function applyCrossingsList(y: number, past: number, lat: number, railY: number, list: readonly Crossing[]): number {
  const inBed = lat > -BED_LEFT_M && lat < BED_RIGHT_M
  let low = -Infinity, high = Infinity
  for (const c of list) {
    if (past < c.from - c.reachM || past > c.to + c.reachM) continue
    if (c.low && (inBed || Math.sign(lat) !== c.low)) continue
    const cut = c.kind === 'under' || c.kind === 'water', deep = c.kind === 'water' ? WATER_DEPTH_M : 0
    // At High Falls the surveyed channel ends inside the outer siding.
    // Keep the full opening clear across the deck, then blend back to the
    // station riverbanks without projecting the falls across the yard.
    if (deep && c.yardDeckLeftM) {
      const beyond = Math.max(-lat - c.yardDeckLeftM, lat - BED_RIGHT_M, 0)
      if (beyond >= YARD_BANK_FADE_M) continue
      const [a, b] = openingOf(c), channel = crossingAt(c, lat)
      const d = past - channel.past
      if (d > a - BEHIND_FRONT_M && d < b + BEHIND_FRONT_M) {
        const bed = railY + channel.h - deep
        high = Math.min(high, bed + (y - bed) * ease(beyond / YARD_BANK_FADE_M))
      }
      continue
    }
    if (inBed) {
      if (!cut || c.crossesRail === false) continue
      const o = openingOf(c), street = crossingAt(c, lat)
      // Meanders sharing one viaduct have a single pair of square
      // abutments. Translating each opening by its own skew cuts the
      // approach fill behind the first abutment on the second track.
      const centre = c.valleyBank && c.span ? c.points[c.mid].past : street.past
      if (past > centre + o[0] - BEHIND_FRONT_M && past < centre + o[1] + BEHIND_FRONT_M) high = Math.min(high, railY + street.h - deep)
      continue
    }
    const p = c.points, end = p[p.length - 1].run
    // No bank up to a deck that still crosses tracks: its abutment is a wall.
    if (c.kind === 'over' && c.yard?.includes(Math.sign(lat)) && (lat - p[c.lo].lat) * (lat - p[c.hi].lat) < 0) continue
    let best = Infinity, h = 0, run = 0
    for (let i = 0; i + 1 < p.length; i++) {
      if (c.kind === 'over' && i >= c.lo && i < c.hi) continue
      const a = p[i], b = p[i + 1], dp = b.past - a.past, dl = b.lat - a.lat
      const t = Math.min(1, Math.max(0, ((past - a.past) * dp + (lat - a.lat) * dl) / Math.max(1e-6, dp * dp + dl * dl)))
      const d = Math.hypot(past - a.past - dp * t, lat - a.lat - dl * t)
      if (d < best) { best = d; h = a.h + (b.h - a.h) * t; run = a.run + (b.run - a.run) * t }
    }
    // Skipping deck segments alone is insufficient: the approach's endpoint
    // can still bank up the ground backwards under an open, elevated span.
    // Keep fill on the approach side of its abutment, on the same source path.
    if (c.kind === 'over' && c.boundedApproach) {
      let deckBest = Infinity, deckRun = 0
      for (let i = c.lo; i < c.hi; i++) {
        const a = p[i], b = p[i + 1], dp = b.past - a.past, dl = b.lat - a.lat
        const t = Math.min(1, Math.max(0, ((past - a.past) * dp + (lat - a.lat) * dl) / Math.max(1e-6, dp * dp + dl * dl)))
        const distance = Math.hypot(past - a.past - dp * t, lat - a.lat - dl * t)
        if (distance < deckBest) { deckBest = distance; deckRun = a.run + (b.run - a.run) * t }
      }
      if (deckBest + 1e-6 < best && deckRun > p[c.lo].run + 1e-4 && deckRun < p[c.hi].run - 1e-4) continue
    }
    if (best > c.reachM) continue
    const mid = p[c.mid].run, left = run < mid ? run : end - run
    const arm = c.kind === 'over' ? (run < mid ? p[c.lo].run : end - p[c.hi].run) : (run < mid ? mid : end - mid)
    // A clipped water trace is not the end of the valley. Round its ends
    // with the same radial bank as its sides, avoiding a vertical shelf
    // where the nearest point switches between two bends of a stream.
    if (c.valleyBank) {
      const out = Math.max(0, best - c.halfM)
      const bed = railY + h - deep + out * 0.58
      high = Math.min(high, bed + Math.max(0, y - bed) * ease(2 * out / (c.reachM - c.halfM) - 1))
      continue
    }
    const w = ease(left / Math.min(FADE_M, Math.max(1, arm * 0.7))), level = y + (railY + h - deep - y) * w
    let bank = Math.max(0, best - c.halfM - (deep ? 0 : VERGE_M)) * BANK_GRADE
    // Preserve the approach on low ground. Where the cliff rises faster
    // than the bank can climb, start returning to it a fade width earlier.
    if (c.kind === 'under' && best > c.reachM - 2 * CUT_FADE_M) {
      const reach = c.reachM - CUT_FADE_M
      const cliff = ease((y - railY) / (reach * BANK_GRADE) - 1)
      const residual = Math.abs(y - level) - bank
      if (residual <= 0) continue
      bank += residual * ease(cliff + (best - reach) / CUT_FADE_M)
    }
    // On a high bank the ordinary 75 m cut ends before it reaches land.
    // Return any residual height gradually across the outer half of the bank.
    if (deep && c.reachM > DEEP_REACH_M) {
      const t = (best - c.halfM) / (c.reachM - c.halfM)
      bank += Math.max(0, y - level - bank) * ease(2 * t - 1)
    }
    if (!deep) low = Math.max(low, level - bank)
    high = Math.min(high, level + bank)
  }
  let result = Math.min(Math.max(y, low), high)
  // A side street arriving on a bridge shares the approach's grade across its whole width.
  if (!inBed) for (const c of list) if (c.aprons) for (const a of c.aprons) {
    if (lat * a.lat <= 0) continue
    const distance = Math.hypot(past - a.past, lat - a.lat)
    if (distance < a.radius) result += (railY + a.h - result) * ease((a.radius - distance) / (a.radius - a.flat))
  }
  // The road beyond a bridge can remain several metres above the coarse terrain.
  // Use the surveyed transverse profile only between its abutment and the end of the fill.
  if (!inBed) for (const c of list) if (c.approachGrades) for (const { points, flat, radius } of c.approachGrades) {
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i]
      if (lat < a.lat || lat > b.lat) continue
      const t = (lat - a.lat) / (b.lat - a.lat)
      const distance = Math.abs(past - (a.past + t * (b.past - a.past)))
      if (distance < radius) result += (railY + a.h + t * (b.h - a.h) - result) * ease((radius - distance) / (radius - flat))
      break
    }
  }
  return result
}

/** Whether a fence or railing beside the line has a gap here: a level crossing, or a bridge of the line with its own railing. */
export function crossingBreaksFence(s: number): boolean {
  const at = near(s)
  return at !== null && crossingBreaksFenceInList(at.past, at.list)
}

export function crossingBreaksFenceInList(past: number, list: readonly Crossing[]): boolean {
  return list.some((c) => {
    if (c.kind === 'over' || c.low || c.crossesRail === false) return false
    const [a, b] = c.kind === 'level' ? [-1, 1].map((f) => f * (c.halfM + 1.5) * crossingSkew(c)) : openingOf(c)
    return [-BED_LEFT_M, BED_RIGHT_M].some((lat) => { const d = past - crossingAt(c, lat).past; return d > a - 2 && d < b + 2 })
  })
}

type PortlandCrossingLeg = 'coast' | 'north'
const portlandCrossings = new Map<PortlandCrossingLeg, { list: Crossing[]; cells: Map<number, Crossing[]> }>()
let portlandCrossingsVer = 0

export function portlandCrossingsVersion(): number {
  return portlandCrossingsVer
}

/** Registers lazily-loaded Portland/Maine coast crossings for terrain grading, fence breaks, and deduplication. */
export function registerPortlandCrossings(leg: PortlandCrossingLeg, data: CrossingData, toGame: (m: number) => number): Crossing[] {
  const existing = portlandCrossings.get(leg)
  if (existing) return existing.list
  const list = decodeCrossings(data, toGame)
  for (const [past, a, b] of data.wideSpans ?? []) {
    const middle = toGame(past), c = list.find((o) => (o.kind === 'under' || o.kind === 'water') && Math.abs(o.points[o.mid].past - middle) < 0.5)
    if (!c) continue
    const start = toGame(a), end = toGame(b)
    c.span = [start - c.points[c.mid].past, end - c.points[c.mid].past]
    c.from = Math.min(c.from, start)
    c.to = Math.max(c.to, end)
  }
  const cells = new Map<number, Crossing[]>()
  for (const c of list) for (let k = Math.floor((c.from - c.reachM) / CELL_M); k <= Math.floor((c.to + c.reachM) / CELL_M); k++) cells.set(k, [...(cells.get(k) ?? []), c])
  portlandCrossings.set(leg, { list, cells })
  portlandCrossingsVer++
  return list
}

export function portlandCrossingsOf(leg: PortlandCrossingLeg): readonly Crossing[] {
  return portlandCrossings.get(leg)?.list ?? []
}

export function applyPortlandCrossings(y: number, leg: PortlandCrossingLeg, past: number, lat: number, railY: number): number {
  const list = portlandCrossings.get(leg)?.cells.get(Math.floor(past / CELL_M))
  return list ? applyCrossingsList(y, past, lat, railY, list) : y
}

export function portlandCrossingBreaksFence(leg: PortlandCrossingLeg, past: number): boolean {
  const list = portlandCrossings.get(leg)?.cells.get(Math.floor(past / CELL_M))
  return list ? crossingBreaksFenceInList(past, list) : false
}

export function portlandHasCrossing(leg: PortlandCrossingLeg, past: number, kind: CrossingKind, marginM = 18): boolean {
  const list = portlandCrossings.get(leg)?.cells.get(Math.floor(past / CELL_M))
  return Boolean(list?.some((c) => c.kind === kind && Math.abs(c.points[c.mid].past - past) < marginM))
}

const MAST_CLEAR_M = 1.5
/** Sides of the line where the legs of a portal stand. */
const MAST_LEGS_M = [-2.85, 7.05]
/** Whether a portal of the overhead line has room here: not in a deck, and not on the street of a level crossing. */
export function roomForMast(s: number): boolean {
  const at = near(s)
  return !at || (deckOverLine(s) >= MAST_CLEAR_M && !at.list.some((c) =>
    c.crossesRail !== false && c.kind === 'level' && MAST_LEGS_M.some((lat) => Math.abs(at.past - crossingAt(c, lat).past) < (c.halfM + 0.5) * crossingSkew(c))))
}

/** Length (m) of the railway bridge under the train, 0 where the line lies on the ground. */
export function bridgeUnderLine(s: number): number {
  const at = near(s)
  let lengthM = 0
  for (const c of at?.list ?? []) if (c.crossesRail !== false && (c.kind === 'under' || c.kind === 'water')) {
    const [from, to] = openingOf(c), d = at!.past - crossingAt(c, 0).past
    if (d >= from && d <= to) lengthM = Math.max(lengthM, to - from)
  }
  return lengthM
}

/** Metres along the line to the nearest deck over it, 0 below one. */
export function deckOverLine(s: number): number {
  let d = Infinity
  for (const c of near(s)?.list ?? []) if (c.crossesRail !== false && c.kind === 'over') {
    const half = (c.halfM + 2) * crossingSkew(c), at = near(s)!.past
    const a = crossingAt(c, -2).past, b = crossingAt(c, 6).past
    d = Math.min(d, Math.max(0, Math.min(a, b) - half - at, at - Math.max(a, b) - half))
  }
  return d
}

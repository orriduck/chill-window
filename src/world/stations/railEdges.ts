import { decodeKitRoad, orientTri, pushVert, rgb, EDGE_CONCRETE_CODE, EDGE_HEDGE_CODE, EDGE_HEDGE_LEAF_CODE, EDGE_RIB_CODE, EDGE_STONE_CODE, SURF_PLAIN, type Acc, type KitPlacer, type StationKitData } from './StationKitGeometry'
import { hasTrackside, openingDepth, viaductTracks, type Trackside } from './trackside'

/**
 * What stands between a surveyed line and the land beside it. The kind follows from the measured ground and the
 * houses nearby: a wall at the foot of a cutting with a fence and trees on its rim, a noise wall where houses
 * stand level with the line, a rail on posts elsewhere.
 */
export interface EdgeStyle {
  bankWallM: number
  tallWallM: number
  noiseWallM: number
  noiseWallColour: number
  /** Noise wall on the side with the open view: it stays under the sill of the window. */
  openNoiseWallM: number
  rimTreePitchM: number
}

/** Swiss main line, after cab views of the Zürich lake line. */
export const SWISS_EDGES: EdgeStyle = { bankWallM: 1.5, tallWallM: 4.2, noiseWallM: 2, noiseWallColour: 0x565e62, openNoiseWallM: 1.1, rimTreePitchM: 11 }

/** Red-brown on the side of the tracks, as cab views show it on both sides of Innsbruck Hbf. */
export const NOISE_RED = 0x552a25

/** Heights estimated from photos of the Innsbruck viaduct; the colour is from cab views. */
export const AUSTRIAN_EDGES: EdgeStyle = { bankWallM: 1.5, tallWallM: 4.2, noiseWallM: 2.2, noiseWallColour: NOISE_RED, openNoiseWallM: 1.1, rimTreePitchM: 14 }

/** Estimated low, grey retaining walls with sparse boreal cover at the Cartier ore yard. */
const CARTIER_EDGES: EdgeStyle = { bankWallM: 1.3, tallWallM: 3.6, noiseWallM: 1.8, noiseWallColour: 0x696966, openNoiseWallM: 1, rimTreePitchM: 17 }

/** By `country` of the station. A country with a surveyed line needs its own entry, after cab views of that line. */
const EDGE_STYLES: Record<string, EdgeStyle> = { Switzerland: SWISS_EDGES, Austria: AUSTRIAN_EDGES, Canada: CARTIER_EDGES }

export function edgeStyleOf(country: string): EdgeStyle {
  const style = EDGE_STYLES[country]
  if (!style) throw new Error(`railEdges.ts: add an EdgeStyle for ${country}`)
  return style
}

export type EdgeKind = 'none' | 'bank' | 'noise' | 'rail'

const ROW_M = 10
export const EDGE_CHUNK_M = 1_200
/** Clear of the masts of the game line, and of the bed of a surveyed track. */
const GAME_TRACK_CLEAR_M = 5.2
const KIT_TRACK_CLEAR_M = 3.4
const TRACK_REACH_M = 24
const BANK_NEAR_M = 1.6
const BANK_FAR_M = 3.2
const HOUSE_REACH_M = 40
const MIN_RUN_ROWS = 6
const RIM_MIN_M = 3
const RIM_REACH_M = 40
/** Terrain columns beside the line; a wall on one of them stands at the foot of the bank. */
const TERRAIN_COLUMNS_M = [7.5, 11.5, 18, 28]
const FOOT_RISE_M = 0.7
const FOOT_REACH_M = 7

/** Kind of edge for ground `near` (6 m behind the edge) and `far` (14 m behind it) over the rail. */
export function edgeKind(near: number, far: number, houses: boolean): EdgeKind {
  if (near > BANK_NEAR_M || far > BANK_FAR_M) return 'bank'
  return houses && near > -3.5 ? 'noise' : 'rail'
}

/** Where the wall of a bank stands: the last terrain column still level with the bed, never nearer than `clear`. */
export function footOf(over: (lat: number) => number, clear: number): number {
  let foot = clear
  for (const lat of TERRAIN_COLUMNS_M) if (lat > clear && lat <= clear + FOOT_REACH_M && over(lat) < FOOT_RISE_M) foot = lat
  return foot
}

/** Top of the wall of a bank, from the ground `behind` it: a low wall under a gentle slope, up to `tallWallM` under a steep one. */
export function wallTop(behind: (m: number) => number, style: EdgeStyle): number {
  const slope = (behind(6) - behind(0)) / 6, steep = Math.min(1, Math.max(0, (slope - 0.6) / 0.4))
  return Math.min(style.tallWallM, Math.max(style.bankWallM, behind(1.2 + 2.3 * steep) + 0.35))
}

/** Runs shorter than `minRows` take the kind of the run before them. Gaps (`none`) stay. */
export function mergeShortRuns(kinds: EdgeKind[], minRows: number): EdgeKind[] {
  const out = [...kinds]
  for (let i = 0; i < out.length; ) {
    let j = i
    while (j < out.length && out[j] === out[i]) j++
    if (out[i] !== 'none' && j - i < minRows && i > 0 && out[i - 1] !== 'none') out.fill(out[i - 1], i, j)
    i = j
  }
  return out
}

interface EdgeRow { past: number; x: number; z: number; y: number; rx: number; rz: number; open: boolean }

class PointGrid {
  private readonly cells = new Map<string, number[]>()
  constructor(private readonly size: number) {}
  add(x: number, z: number, r = 0): void {
    const k = `${Math.floor(x / this.size)},${Math.floor(z / this.size)}`
    const list = this.cells.get(k)
    if (list) list.push(x, z, r)
    else this.cells.set(k, [x, z, r])
  }
  within(x: number, z: number, reach: number): boolean {
    const n = Math.ceil(reach / this.size), cx = Math.floor(x / this.size), cz = Math.floor(z / this.size)
    for (let i = cx - n; i <= cx + n; i++) for (let j = cz - n; j <= cz + n; j++) {
      const list = this.cells.get(`${i},${j}`)
      if (list) for (let k = 0; k < list.length; k += 3) if (Math.hypot(list[k] - x, list[k + 1] - z) < reach + list[k + 2]) return true
    }
    return false
  }
}

function pointsAlong(flat: readonly number[], offset: number, step: number, visit: (a: number, l: number) => void): void {
  for (let i = offset; i + 3 < flat.length; i += 2) {
    const a = flat[i] / 10, l = flat[i + 1] / 10, da = flat[i + 2] / 10 - a, dl = flat[i + 3] / 10 - l
    const n = Math.max(1, Math.ceil(Math.hypot(da, dl) / step))
    for (let k = 0; k <= n; k++) visit(a + (da * k) / n, l + (dl * k) / n)
  }
}

const hash = (n: number) => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v) }

/** Rows every `ROW_M`, and one more just before each end of a cover: a wall runs on to the headwall, which hides that row. */
export function rowsToCovers(first: number, last: number, covered: (pastFoldM: number) => boolean): number[] {
  const out: number[] = []
  for (let past = first; past <= last; past += ROW_M) {
    out.push(past)
    if (past + ROW_M > last || covered(past) === covered(past + ROW_M)) continue
    let lo = past, hi = past + ROW_M
    const inside = covered(lo)
    while (hi - lo > 0.05) { const mid = (lo + hi) / 2; if (covered(mid) === inside) lo = mid; else hi = mid }
    const end = inside ? hi : lo
    if (end - past > 0.5 && past + ROW_M - end > 0.5) out.push(end)
  }
  return out
}

/** Builds the edges into one accumulator per stretch of `EDGE_CHUNK_M` and returns the trees of the rims as [along, left] in decimetres. */
export function buildRailEdges(kit: StationKitData, placer: KitPlacer, side: Trackside, covered: (pastFoldM: number) => boolean, chunkOf: (index: number) => Acc, style: EdgeStyle, openSide: (pastFoldM: number) => -1 | 1 | 0): number[] {
  const first = side.startM, last = side.startM + (side.rows - 1) * side.stepM - 100
  const rows: EdgeRow[] = []
  /** The yard tracks still fan out in front of a viaduct: an edge there would cross them. */
  const yardEnd = (past: number) => side.gap !== undefined && side.viaduct !== undefined && past > side.gap[1] - 1 && past < side.viaduct.fromM
  for (const past of rowsToCovers(first, last, covered)) {
    const p = placer.departure!(past)
    rows.push({ past, x: p.x, z: p.z, y: p.y, rx: -p.lx, rz: -p.lz, open: hasTrackside(side, past, 100) && !covered(past) && openingDepth(side, past) === null && viaductTracks(side, past) === null && !yardEnd(past) })
  }
  const toWorld = (a: number, l: number): [number, number] => [placer.fx * a + placer.lx * l, placer.fz * a + placer.lz * l]
  const houses = new PointGrid(20), roads = new PointGrid(20)
  for (const ring of [kit.b, kit.c, kit.d, kit.e]) for (const row of ring ?? []) pointsAlong([...row, row[1], row[2]], 1, 8, (a, l) => houses.add(...toWorld(a, l)))
  for (const row of kit.roads) {
    const dec = decodeKitRoad(row)
    pointsAlong(row, dec.coordOffset, 4, (a, l) => roads.add(...toWorld(a, l), dec.halfWidthM))
  }

  const outer = [rows.map(() => 0), rows.map(() => 0)]
  const near = new Map<string, number[]>()
  rows.forEach((r, i) => { const k = `${Math.floor(r.x / 40)},${Math.floor(r.z / 40)}`; near.set(k, [...(near.get(k) ?? []), i]) })
  for (const rail of kit.rails ?? []) pointsAlong(rail, 0, 5, (a, l) => {
    const [x, z] = toWorld(a, l)
    let best = -1, bestD = TRACK_REACH_M + 2
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const k of near.get(`${Math.floor(x / 40) + i},${Math.floor(z / 40) + j}`) ?? []) {
      const d = Math.hypot(rows[k].x - x, rows[k].z - z)
      if (d < bestD) { bestD = d; best = k }
    }
    if (best < 0) return
    const r = rows[best], lat = (x - r.x) * r.rx + (z - r.z) * r.rz
    if (lat < 0) outer[0][best] = Math.max(outer[0][best], -lat)
    else outer[1][best] = Math.max(outer[1][best], lat)
  })

  const trees: number[] = []
  for (const s of [0, 1]) {
    const sign = s ? 1 : -1
    const own = GAME_TRACK_CLEAR_M + (s ? 4.2 : 0)
    const tracks = outer[s]
    const edge = rows.map((_, i) => {
      let m = 0
      for (let k = Math.max(0, i - 3); k <= Math.min(rows.length - 1, i + 3); k++) m = Math.max(m, tracks[k])
      return Math.max(own, m + KIT_TRACK_CLEAR_M)
    })
    const eased = edge.map((_, i) => { let v = 0, n = 0; for (let k = Math.max(0, i - 3); k <= Math.min(rows.length - 1, i + 3); k++) { v += edge[k]; n++ } return Math.max(v / n, tracks[i] ? tracks[i] + KIT_TRACK_CLEAR_M - 0.5 : own) })
    const at = (i: number, lat: number): [number, number] => [rows[i].x + rows[i].rx * lat * sign, rows[i].z + rows[i].rz * lat * sign]
    const over = (i: number, lat: number) => placer.ground(...at(i, lat)).mid - rows[i].y
    const kinds = mergeShortRuns(rows.map((r, i) => {
      if (!r.open || eased[i] > TRACK_REACH_M) return 'none'
      return edgeKind(over(i, eased[i] + 6), over(i, eased[i] + 14), houses.within(...at(i, eased[i] + 12), HOUSE_REACH_M - 12))
    }), MIN_RUN_ROWS)
    const noiseTop = (k: number) => (openSide(rows[k].past) === sign ? style.openNoiseWallM : style.noiseWallM)
    const raw = rows.map((_, i) => (kinds[i] === 'bank' ? footOf((lat) => over(i, lat), eased[i]) : eased[i]))
    const foot = raw.map((_, i) => { let v = 0, n = 0; for (let k = Math.max(0, i - 2); k <= Math.min(rows.length - 1, i + 2); k++) { v += Math.min(raw[k], raw[i] + 1); n++ } return Math.max(v / n, eased[i]) })
    const strips = new StripSet(chunkOf)
    const point = (i: number, lat: number, lo: number, hi: number): StripPoint => {
      const [x, z] = at(i, lat)
      return { x, z, base: rows[i].y, lo, hi, u: (rows[i].past - first) % EDGE_CHUNK_M }
    }

    for (let i = 0; i + 1 < rows.length; i++) {
      const kind = kinds[i]
      if (kind === 'none' || kinds[i + 1] === 'none') continue
      // A short span can lie entirely between neighbouring edge samples.
      if (side.openingMarginM && side.openings?.some(([a, b]) => rows[i].past < b && rows[i + 1].past > a)) continue
      const chunk = Math.floor((rows[i].past - first) / EDGE_CHUNK_M)
      const both = (f: (k: number) => StripPoint): [StripPoint, StripPoint] => {
        const p = f(i), q = f(i + 1)
        if (q.u < p.u) q.u += EDGE_CHUNK_M
        return [p, q]
      }
      const low = (k: number) => Math.min(over(k, foot[k]), 0) - 0.5
      if (kind === 'bank') {
        const top = (k: number) => wallTop((lat) => over(k, foot[k] + lat), style)
        const tall = Math.max(top(i), top(i + 1)) > TALL_WALL_M
        strips.add('bank', tall ? 1 : 0, chunk, i, both((k) => point(k, foot[k], low(k), top(k))), (acc, pts) => bankWall(acc, pts, sign, tall))
      } else if (kind === 'noise' && !roads.within(...at(i, foot[i]), 1)) {
        strips.add('noise', 0, chunk, i, both((k) => point(k, foot[k], low(k), noiseTop(k))), (acc, pts) => noiseWall(acc, pts, sign, style.noiseWallColour))
      } else if (kind === 'rail') {
        strips.add('rail', 0, chunk, i, both((k) => { const g = over(k, foot[k]); return point(k, foot[k], g, g + RAIL_TOP_M) }), (acc, pts) => pipeRail(acc, pts, RAIL_COLOUR))
        const patch = Math.floor(i / 4)
        if (hash(patch * 2 + s) > 0.45 && !roads.within(...at(i, foot[i] + 1.6), 2)) {
          strips.add('shrubs', patch, chunk, i, both((k) => { const g = over(k, foot[k] + 1.4); return point(k, foot[k] + 1.4, g, g + 0.7 + hash(k + 9) * 0.8) }), (acc, pts) => hedge(acc, pts, 1.5))
        }
      }
      if (kind !== 'bank') continue
      const rim = [i, i + 1].map((k) => rimOf((lat) => over(k, lat), foot[k] + 3))
      if (!rim[0] || !rim[1] || Math.abs(rim[0] - rim[1]) > 7) continue
      const ra = at(i, rim[0]), rb = at(i + 1, rim[1])
      const mid: [number, number] = [(ra[0] + rb[0]) / 2, (ra[1] + rb[1]) / 2]
      if (roads.within(...ra, 0.8) || roads.within(...rb, 0.8) || roads.within(...mid, 0.8) || houses.within(...mid, 3)) continue
      const onRim = (h: (k: number) => number) => both((k) => { const lat = rim[k - i], g = over(k, lat); return point(k, lat, g, g + h(k)) })
      if (s) strips.add('rim', 0, chunk, i, onRim((k) => 1.05 + 0.3 * hash(k)), (acc, pts) => hedge(acc, pts, 0.9))
      else strips.add('rim', 0, chunk, i, onRim(() => 1.7), (acc, pts) => panelFence(acc, pts))
      if (hash(rows[i].past + s * 7) < ROW_M / style.rimTreePitchM) {
        const t = at(i, rim[0] + 2 + hash(i + 3) * 1.5)
        if (!roads.within(...t, 1) && !houses.within(...t, 4)) trees.push(Math.round((t[0] * placer.fx + t[1] * placer.fz) * 10), Math.round((t[0] * placer.lx + t[1] * placer.lz) * 10))
      }
    }
    strips.flush()
  }
  return trees
}

/** Distance from the track at which a bank reaches its top, or 0 without a real rim. */
export function rimOf(over: (lat: number) => number, from: number): number {
  const h: number[] = []
  for (let lat = from; lat <= RIM_REACH_M; lat += 2) h.push(over(lat))
  const top = Math.max(...h)
  if (top < RIM_MIN_M) return 0
  const k = h.findIndex((v, i) => v > top - 1.2 && (i + 1 >= h.length || h[i + 1] - v < 0.7))
  return k < 0 ? 0 : from + k * 2
}

type P3 = [number, number, number]

const TALL_WALL_M = 2.6
const RAIL_TOP_M = 1.05
const RAIL_COLOUR = 0x5a5048
const POST_PITCH_M = 3

/** A point of a strip: `lo` and `hi` are heights over the rail `base`, `u` runs along the line. */
export interface StripPoint { x: number; z: number; base: number; lo: number; hi: number; u: number }

const STRIP_MAX_M = 40
const STRIP_SIDE_TOL_M = 0.16
const STRIP_HEIGHT_TOL_M = 0.2

/** Drops the points that a straight piece passes within the tolerances. */
export function simplifyStrip(pts: StripPoint[]): StripPoint[] {
  const fits = (i: number, j: number) => {
    const a = pts[i], b = pts[j]
    for (let k = i + 1; k < j; k++) {
      const p = pts[k], t = (p.u - a.u) / (b.u - a.u)
      if (Math.hypot(a.x + (b.x - a.x) * t - p.x, a.z + (b.z - a.z) * t - p.z) > STRIP_SIDE_TOL_M) return false
      for (const h of ['lo', 'hi'] as const) if (Math.abs(a.base + a[h] + (b.base + b[h] - a.base - a[h]) * t - p.base - p[h]) > STRIP_HEIGHT_TOL_M) return false
    }
    return true
  }
  const out = [pts[0]]
  for (let i = 0; i < pts.length - 1; ) {
    let j = i + 1
    while (j + 1 < pts.length && pts[j + 1].u - pts[i].u <= STRIP_MAX_M && fits(i, j + 1)) j++
    out.push(pts[j])
    i = j
  }
  return out
}

/** Joins the pieces of each kind of edge into strips that share their points. */
class StripSet {
  private readonly open = new Map<string, { key: string; chunk: number; row: number; pts: StripPoint[]; emit: (acc: Acc, pts: StripPoint[]) => void }>()
  constructor(private readonly chunkOf: (index: number) => Acc) {}
  add(kind: string, variant: number, chunk: number, row: number, [a, b]: [StripPoint, StripPoint], emit: (acc: Acc, pts: StripPoint[]) => void): void {
    const key = `${variant}:${chunk}`, held = this.open.get(kind)
    if (held && held.key === key && held.row === row) {
      held.pts.push(b)
      held.row = row + 1
      return
    }
    if (held) held.emit(this.chunkOf(held.chunk), simplifyStrip(held.pts))
    this.open.set(kind, { key, chunk, row: row + 1, pts: [a, b], emit })
  }
  flush(): void {
    for (const held of this.open.values()) held.emit(this.chunkOf(held.chunk), simplifyStrip(held.pts))
    this.open.clear()
  }
}

/** Right-hand normal of the strip at each point. */
function normals(pts: StripPoint[]): [number, number][] {
  return pts.map((_, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], len = Math.hypot(b.x - a.x, b.z - a.z) || 1
    return [-(b.z - a.z) / len, (b.x - a.x) / len]
  })
}

/** One face along a strip between two lines, each at a side offset and a height over the rail. `out` and `up` make the normal. */
function band(acc: Acc, pts: StripPoint[], from: [number, (p: StripPoint) => number], to: [number, (p: StripPoint) => number], out: number, up: number, colour: number, code: number, v?: [number, number]): void {
  const nrm = normals(pts), c = rgb(colour), len = Math.hypot(out, up)
  let prev: [number, number] | null = null
  pts.forEach((p, i) => {
    const [nx, nz] = nrm[i], y0 = from[1](p), y1 = to[1](p), n: P3 = [(nx * out) / len, up / len, (nz * out) / len]
    const put = (off: number, y: number, t: number) => pushVert(acc, p.x + nx * off, p.base + y, p.z + nz * off, ...n, c, code, p.u, t)
    const cur: [number, number] = [put(from[0], y0, v ? v[0] : y0), put(to[0], y1, v ? v[1] : y1)]
    if (prev) {
      orientTri(acc, prev[0], cur[0], cur[1], n)
      orientTri(acc, prev[0], cur[1], prev[1], n)
    }
    prev = cur
  })
}

/** `side` is the side of the line the wall stands on; its face looks back at the track. */
function bankWall(acc: Acc, pts: StripPoint[], side: number, tall: boolean): void {
  const f = -side, top = (p: StripPoint) => p.hi
  band(acc, pts, [f * 0.2, (p) => p.lo], [f * 0.2, top], f, 0, tall ? 0x8b8880 : 0x5f5c55, tall ? EDGE_CONCRETE_CODE : EDGE_STONE_CODE)
  coping(acc, pts, f, 0.27, top)
}

function coping(acc: Acc, pts: StripPoint[], f: number, half: number, y: (p: StripPoint) => number): void {
  band(acc, pts, [f * half, y], [f * half, (p) => y(p) + 0.14], f, 0, 0xa09c93, EDGE_CONCRETE_CODE)
  band(acc, pts, [f * half, (p) => y(p) + 0.14], [-f * half, (p) => y(p) + 0.14], 0, 1, 0xa09c93, EDGE_CONCRETE_CODE, [2, 2.4])
}

function noiseWall(acc: Acc, pts: StripPoint[], side: number, colour: number): void {
  for (const f of [-side, side]) {
    band(acc, pts, [f * 0.15, (p) => p.lo], [f * 0.15, () => 0.1], f, 0, 0x8b8880, EDGE_CONCRETE_CODE)
    band(acc, pts, [f * 0.07, () => 0.1], [f * 0.07, (p) => p.hi], f, 0, colour, EDGE_RIB_CODE)
  }
  band(acc, pts, [-0.07, (p) => p.hi], [0.07, (p) => p.hi], 0, 1, colour, EDGE_CONCRETE_CODE, [2, 2.1])
}

function panelFence(acc: Acc, pts: StripPoint[]): void {
  for (const f of [1, -1]) band(acc, pts, [f * 0.04, (p) => p.lo - 0.4], [f * 0.04, (p) => p.hi], f, 0, 0x8a8f92, EDGE_RIB_CODE)
}

/** Two pipes on posts. The pipes and posts have three faces: enough for 5 cm of steel. */
function pipeRail(acc: Acc, pts: StripPoint[], colour: number): void {
  for (const h of [0.5, RAIL_TOP_M]) for (const f of [1, -1]) band(acc, pts, [f * 0.03, (p) => p.lo + h - 0.06], [0, (p) => p.lo + h], f, 0.5, colour, SURF_PLAIN)
  const c = rgb(colour)
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], len = Math.hypot(b.x - a.x, b.z - a.z) || 1, n = Math.max(1, Math.round(len / POST_PITCH_M))
    for (let k = 0; k < n; k++) {
      const t = k / n, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, y = a.base + a.lo + (b.base + b.lo - a.base - a.lo) * t
      for (let m = 0; m < 3; m++) {
        const q = [m, m + 1].map((e) => [x + Math.cos((e * Math.PI * 2) / 3) * 0.045, z + Math.sin((e * Math.PI * 2) / 3) * 0.045])
        const w = ((m + 0.5) * Math.PI * 2) / 3, nn: P3 = [Math.cos(w), 0, Math.sin(w)]
        const v = [[q[0], y - 0.3], [q[1], y - 0.3], [q[1], y + RAIL_TOP_M], [q[0], y + RAIL_TOP_M]].map(([xz, h]) => pushVert(acc, (xz as number[])[0], h as number, (xz as number[])[1], ...nn, c, SURF_PLAIN))
        orientTri(acc, v[0], v[1], v[2], nn)
        orientTri(acc, v[0], v[2], v[3], nn)
      }
    }
  }
}

/** The railing of a raised road, between two points with their road heights. */
export function railing(acc: Acc, a: [number, number], b: [number, number], ground: [number, number], colour: number): void {
  pipeRail(acc, [{ x: a[0], z: a[1], base: ground[0], lo: 0, hi: RAIL_TOP_M, u: 0 }, { x: b[0], z: b[1], base: ground[1], lo: 0, hi: RAIL_TOP_M, u: Math.hypot(b[0] - a[0], b[1] - a[1]) }], colour)
}

/** Short, independently turned foliage rosettes share the existing edge batch. */
function hedge(acc: Acc, pts: StripPoint[], width: number): void {
  const ns = normals(pts), c = rgb(HEDGE_COLOUR)
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], len = Math.hypot(b.x - a.x, b.z - a.z)
    if (len < 0.001) continue
    const count = Math.max(1, Math.ceil(len / 3.8)), pitch = len / count
    const tx = (b.x - a.x) / (len || 1), tz = (b.z - a.z) / (len || 1)
    const slope = (b.base + b.lo - a.base - a.lo) / (len || 1)
    for (let k = 0; k < count; k++) {
      const t = (k + 0.5) / count, u = a.u + (b.u - a.u) * t
      const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t
      const y = a.base + a.lo + (b.base + b.lo - a.base - a.lo) * t
      const h = a.hi - a.lo + (b.hi - b.lo - a.hi + a.lo) * t
      const nx = ns[i][0] + (ns[i + 1][0] - ns[i][0]) * t, nz = ns[i][1] + (ns[i + 1][1] - ns[i][1]) * t
      const seed = x * 0.731 + z * 1.173
      const pos = (along: number, left: number, up: number): P3 => [x + tx * along + nx * left, y + up + slope * along, z + tz * along + nz * left]
      const put = (p: P3, n: P3, shade: number, code = EDGE_HEDGE_CODE, uv: [number, number] = [u, p[1] - y]) => pushVert(acc, ...p, ...n, c.map((v) => v * shade) as P3, code, ...uv)
      const card = (centre: P3, radii: P3, yaw: number, tilt: number, roll: number, key: number) => {
        const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(tilt), sp = Math.sin(tilt), cr = Math.cos(roll), sr = Math.sin(roll)
        const turn = ([a, b, c]: P3): P3 => {
          const rx = a * cr - b * sr, ry = a * sr + b * cr
          const py = ry * cp - c * sp, pz = ry * sp + c * cp
          return [rx * cy + pz * sy, py, pz * cy - rx * sy]
        }
        const unit: P3[] = [[-1, -1, 0], [1, -1, 0], [0.85, 1, 0], [-0.85, 1, 0]]
        const corners = unit.map((p) => {
          const v = turn(p)
          return pos(centre[0] + v[0] * radii[0], centre[2] + v[2] * radii[2], centre[1] + v[1] * radii[1])
        })
        const normal = (p: P3): P3 => {
          const v = turn(p), ax = v[0] / radii[0], ay = v[1] / radii[1], az = v[2] / radii[2]
          const n: P3 = [tx * ax + nx * az, ay, tz * ax + nz * az], size = Math.hypot(...n)
          return n.map((v) => v / size) as P3
        }
        const face = normal([0, 0, 1])
        const wide = Math.hypot(...corners[1].map((v, j) => v - corners[0][j])) * 3.5
        const tall = Math.hypot(...corners[3].map((v, j) => v - corners[0][j])) * 3.5
        const angle = hash(key + 31) * Math.PI * 2, cs = Math.cos(angle), sn = Math.sin(angle)
        const du = hash(key + 17) * 4, dv = hash(key + 29) * 4
        const uv = [[0, 0], [wide, 0], [wide, tall], [0, tall]].map(([u, v]) => [u * cs - v * sn + du, u * sn + v * cs + dv] as [number, number])
        const shade = 0.78 + hash(key + 9) * 0.28
        const v = corners.map((p, j) => put(p, normal([unit[j][0] * 0.35, unit[j][1] * 0.42, 1]), shade * (j < 2 ? 0.7 : 1), EDGE_HEDGE_LEAF_CODE, uv[j]))
        orientTri(acc, v[0], v[1], v[2], face)
        orientTri(acc, v[0], v[2], v[3], face)
      }
      // Dense interlocking branch masses sit behind the small outer leaf sprays.
      const core = rgb(0x172219), stagger = (hash(seed + 71) - 0.5) * 0.22
      const body: P3[] = [
        [-pitch * 0.6, h * (0.62 + hash(seed + 72) * 0.14), width * (-0.1 + stagger)],
        [pitch * 0.6, h * (0.61 + hash(seed + 73) * 0.15), width * (0.1 + stagger)],
        [-pitch * 0.67, -0.12, width * (0.25 + stagger)],
        [pitch * 0.67, -0.12, width * (-0.25 + stagger)]
      ].map(([along, up, left]) => [along * 0.8, up > 0 ? up * 0.725 : up, left * 0.625] as P3)
      const bodyVert = body.map(([along, up, left], j) => {
        const n: P3 = [tx * along / pitch + nx * left / width, j < 2 ? 0.8 : -0.12, tz * along / pitch + nz * left / width], size = Math.hypot(...n)
        return pushVert(acc, ...pos(along, left, up), ...n.map((v) => v / size) as P3, core, EDGE_HEDGE_CODE, u + along, up)
      })
      const centre3 = body.reduce((a, p) => a.map((v, j) => v + p[j]) as P3, [0, 0, 0] as P3).map((v) => v * 0.75)
      for (const face of [[0, 1, 2], [0, 3, 1], [0, 2, 3], [1, 3, 2]]) {
        const n = face.map((j) => body[j]).reduce((a, p) => a.map((v, j) => v + p[j]) as P3, [0, 0, 0] as P3).map((v, j) => v - centre3[j])
        orientTri(acc, bodyVert[face[0]], bodyVert[face[1]], bodyVert[face[2]], [tx * n[0] + nx * n[2], n[1] + slope * n[0], tz * n[0] + nz * n[2]])
      }
      // Each puff has its own full-circle yaw and crossed faces; no face follows the strip.
      for (let puff = 0; puff < 2; puff++) {
        const key = seed + puff * 53, yaw = hash(key + 2) * Math.PI * 2
        const centre: P3 = [(puff - 0.5) * pitch * 0.92 + (hash(key + 3) - 0.5) * 0.3, h * (0.38 + hash(key + 4) * 0.1), (hash(key + 5) - 0.5) * 0.3]
        const radii = [pitch * (0.35 + hash(key + 6) * 0.08), h * (0.66 + hash(key + 7) * 0.12), width * (0.38 + hash(key + 8) * 0.12)].map((v) => v * 1.2) as P3
        for (let face = 0; face < (puff === 0 || hash(seed + 20) > 0.5 ? 2 : 1); face++) {
          const f = key + face * 19
          card(centre, radii, yaw + face * (Math.PI / 2 + (hash(f + 10) - 0.5) * 0.5), (hash(f + 11) - 0.5) * Math.PI * 50 / 180, (hash(f + 12) - 0.5) * Math.PI * 40 / 180, f)
        }
      }
      const shoot = hash(seed + 13) < 0.28
      if (shoot) card([(hash(seed + 14) - 0.5) * pitch * 0.4, h * 1.02, (hash(seed + 15) - 0.5) * 0.3],
        [0.17 + hash(seed + 16) * 0.12, 0.22, width * 0.18],
        hash(seed + 17) * Math.PI * 2, (hash(seed + 18) - 0.5) * Math.PI * 50 / 180, (hash(seed + 19) - 0.5) * Math.PI * 40 / 180, seed + 101)
      if (k % 3 === 0) {
        const n: P3 = [0, 1, 0], side = hash(seed + 16) < 0.5 ? -1 : 1
        const debris = [put(pos(-0.1, side * width * 0.44, 0.012), n, 0.6), put(pos(0.13, side * width * 0.44, 0.012), n, 0.6), put(pos(0, side * width * 0.49, 0.025), n, 0.6)]
        orientTri(acc, debris[0], debris[1], debris[2], n)
      }
    }
  }
}

const HEDGE_COLOUR = 0x39492a

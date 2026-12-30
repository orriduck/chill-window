/** One sleeper layout for every track in the world: main line, station yards and kit rail beds. */
export const SLEEPER_PITCH_M = 0.6
export const SLEEPER_WIDTH_M = 0.26
export const SLEEPER_HALF_LENGTH_M = 1.3
export const SLEEPER_FILL = SLEEPER_WIDTH_M / SLEEPER_PITCH_M

/**
 * One ballast section for every track: a flat trough that holds the sleepers, a raised shoulder past their ends, then
 * the slope down. Offsets are metres from the track centre; the shoulder stands level with the sleeper tops.
 */
export const BALLAST_TROUGH_HALF_M = 1.36
export const BALLAST_SHOULDER_IN_M = 1.55
export const BALLAST_SHOULDER_OUT_M = 1.95
export const BALLAST_SHOULDER_RISE_M = 0.08

/**
 * The one shape of every track beside the running lines: station yards, station kits, the stops to Portland and
 * Boston South. Heights are metres from the rail top. Nothing else may draw its own sleepers, ballast or rails
 * (`trackShape.test.ts`).
 */
export const GAUGE_HALF_M = 0.7175
export const TRACK_BED_Y = -0.2
export const TRACK_SLEEPER_TOP_Y = -0.11
/** Half width of the ballast at its foot. */
export const TRACK_FOOT_HALF_M = 2.6
const FOOT_Y = -0.55
export const RAIL_HEAD_HALF_M = 0.036
const RAIL_HEIGHT_M = 0.16
const RAIL_FOOT_HALF_M = 0.075
const RAIL_FOOT_Y = TRACK_SLEEPER_TOP_Y + 0.025
export const SLEEPER_BOX_H_M = 0.12

type V3 = [number, number, number]
type Four<T> = [T, T, T, T]

/** A point of a track: `y` is the rail top, (px, pz) the unit direction to positive `across`, `toeY` the foot of the ballast, `cant` the rise per metre across. */
export interface TrackNode { x: number; y: number; z: number; px: number; pz: number; along: number; toeY: number; cant?: number }
/** A rail-top point of a path, with its cant. */
export type TrackPathPoint = readonly [x: number, y: number, z: number, cant?: number]
export type TrackPart = 'bed' | 'shoulder' | 'railHead' | 'railFoot' | 'railSide' | 'railSeat'
/** Takes a face with a normal per corner; `uv` is [across, along] in metres. */
export interface TrackSink { quad(part: TrackPart, corners: Four<V3>, normals: Four<V3>, uv: Four<[number, number]>): void }

function band(sink: TrackSink, part: TrackPart, p: TrackNode, q: TrackNode, a0: number, y0: number | null, a1: number, y1: number | null): void {
  const at = (n: TrackNode, a: number, y: number | null): V3 => [n.x + n.px * a, y === null ? n.toeY : n.y + y + a * (n.cant ?? 0), n.z + n.pz * a]
  const p0 = at(p, a0, y0), p1 = at(p, a1, y1), q1 = at(q, a1, y1), q0 = at(q, a0, y0)
  const up = (n: TrackNode, lo: V3, hi: V3): V3 => {
    const slope = (hi[1] - lo[1]) / (a1 - a0), l = Math.hypot(slope, 1)
    return [(-n.px * slope) / l, 1 / l, (-n.pz * slope) / l]
  }
  const np = up(p, p0, p1), nq = up(q, q0, q1)
  sink.quad(part, [p0, p1, q1, q0], [np, np, nq, nq], [[a0, p.along], [a1, p.along], [a1, q.along], [a0, q.along]])
}

/** Both rails between two points: head, web and foot. */
export function emitTrackRails(p: TrackNode, q: TrackNode, sink: TrackSink, centres: readonly number[] = [-GAUGE_HALF_M, GAUGE_HALF_M]): void {
  for (const c of centres) {
    band(sink, 'railHead', p, q, c - RAIL_HEAD_HALF_M, 0, c + RAIL_HEAD_HALF_M, 0)
    band(sink, 'railFoot', p, q, c - RAIL_FOOT_HALF_M, RAIL_FOOT_Y, c + RAIL_FOOT_HALF_M, RAIL_FOOT_Y)
    for (const s of [-1, 1]) {
      const at = (n: TrackNode, y: number): V3 => [n.x + n.px * (c + s * RAIL_HEAD_HALF_M), n.y + y + (c + s * RAIL_HEAD_HALF_M) * (n.cant ?? 0), n.z + n.pz * (c + s * RAIL_HEAD_HALF_M)]
      const np: V3 = [p.px * s, 0, p.pz * s], nq: V3 = [q.px * s, 0, q.pz * s]
      sink.quad('railSide', [at(p, -RAIL_HEIGHT_M), at(p, 0), at(q, 0), at(q, -RAIL_HEIGHT_M)], [np, np, nq, nq], [[c, p.along], [c, p.along], [c, q.along], [c, q.along]])
    }
  }
}

/** Points of a path with their directions and lengths. `path` holds rail-top points. */
export function trackNodes(path: readonly TrackPathPoint[]): TrackNode[] {
  let along = 0
  return path.map(([x, y, z, cant = 0], i) => {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1
    if (i > 0) along += Math.hypot(x - a[0], z - a[2])
    return { x, y, z, px: (b[2] - a[2]) / l, pz: -(b[0] - a[0]) / l, along, toeY: y + FOOT_Y, cant }
  })
}

/** Order of the three corners that turns their front to `n`. */
export function facesNormal(a: V3, b: V3, c: V3, n: V3): boolean {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]
  return (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2] >= 0
}

export const SLEEPER_POSE = 8
export const SLEEPER_CELL_M = 24
/** Sleepers as poses: x, top y, z, sin and cos of the heading, length and height as a share of the shared box, cant. */
export class SleeperPoses {
  readonly data: number[] = []
  get count(): number { return this.data.length / SLEEPER_POSE }

  /** (px, pz) points along the sleeper. */
  add(x: number, topY: number, z: number, px: number, pz: number, halfLengthM = SLEEPER_HALF_LENGTH_M, heightM = SLEEPER_BOX_H_M, cant = 0): void {
    this.data.push(x, topY, z, -pz, px, halfLengthM / SLEEPER_HALF_LENGTH_M, heightM / SLEEPER_BOX_H_M, cant)
  }
}

/** Sleepers sorted by the cell they lie in. */
export interface SleeperGrid { src: Float32Array; cells: { i: number; j: number; from: number; to: number; min: [number, number, number]; max: [number, number, number] }[] }

export function sleeperGrid(data: readonly number[]): SleeperGrid {
  const total = data.length / SLEEPER_POSE, src = new Float32Array(data.length), lists = new Map<number, { i: number; j: number; list: number[] }>()
  for (let k = 0; k < total; k++) {
    const i = Math.floor(data[k * SLEEPER_POSE] / SLEEPER_CELL_M), j = Math.floor(data[k * SLEEPER_POSE + 2] / SLEEPER_CELL_M), key = i * 65_536 + j, known = lists.get(key)
    if (known) known.list.push(k)
    else lists.set(key, { i, j, list: [k] })
  }
  let at = 0
  const cells = [...lists.values()].map(({ i, j, list }) => {
    const from = at, min: [number, number, number] = [Infinity, Infinity, Infinity], max: [number, number, number] = [-Infinity, -Infinity, -Infinity]
    for (const k of list) {
      for (let e = 0; e < SLEEPER_POSE; e++) src[at * SLEEPER_POSE + e] = data[k * SLEEPER_POSE + e]
      for (let e = 0; e < 3; e++) { min[e] = Math.min(min[e], data[k * SLEEPER_POSE + e]); max[e] = Math.max(max[e], data[k * SLEEPER_POSE + e]) }
      at++
    }
    return { i, j, from, to: at, min, max }
  })
  return { src, cells }
}

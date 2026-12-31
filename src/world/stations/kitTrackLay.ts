import { networkSwitches } from '../../stations/trackSwitches'
import { emitTurnoutHardware, switchGear, type TurnoutPartKind } from '../../stations/turnoutHardware'
import { STEEL_GAP, STEEL_PLATE, SleeperPoses, facesNormal, sleeperGrid, sleeperPitch, type SleeperGrid, type TrackNode, type TrackSink } from '../trackSection'
import { TrackNetwork, type NetTrack } from '../trackNetwork'
import { trackJoints } from '../railJoints'
import type { SleeperKind } from '../trackside/sleepers'
import { yardGroundMap } from './yardGroundMap'

/** Tint alpha code of the ballast bed under a track; `span` is [across, along] in metres. */
export const RAIL_BED_CODE = 8
/** Tint alpha code of 3D rail steel (vertex colour, metallic). */
export const RAIL_STEEL_CODE = 9
const PLAIN_CODE = 3
/** 3D rails past this from the line are thinner than a pixel. */
const RAIL_3D_MAX_M = 150
/** Web and foot of a rail are smaller than a pixel past this from the line. */
const FINE_RAIL_MAX_M = 40
/** Past this from the line the trough and the ridges of the ballast are thinner than a pixel. */
const PLAIN_BED_FROM_M = 150
/** The parts of a switch are smaller than a pixel past this from the line. */
const SWITCH_MAX_M = 80
/** Solid sleepers past this from the line are out of reach of every camera. */
const SLEEPER_3D_MAX_M = 300
const BED_TINT = 0x6a6660
const RAIL_RUST = 0x7a6252
const RAIL_HEAD = 0xc9ced2
const BOX_BODY = 0x81888c
const BOX_LID = 0x9fa6a9
const ROD = 0x6b6f74
const PLATE = 0x4a3f38
const GAP = 0x14110f
const TIE = 0x4a4039
const RED = 0xa3271d
const WHITE = 0xdedcd4
const NODE = 8
/** Parts that no wheel polishes: the steel code would make their tops shine like a rail. */
const DULL: ReadonlySet<TurnoutPartKind> = new Set(['box', 'rod', 'plate', 'timber', 'red', 'white'])

/** All tracks of a kit as flat numbers, so that a worker can lay them. The first `fixed` tracks are drawn elsewhere. */
export interface KitTrackInput {
  counts: number[]
  fixed: number
  /** x, y, z, px, pz, along, toeY, cant of every node. */
  nodes: Float64Array
  /** Metres from the line, for every node that is not of a fixed track. */
  beside: Float32Array
  sleepers: boolean
  /** Side tracks of this kind; without it the pitch is the common one and no joints are laid. */
  kind?: SleeperKind
  /** Route distance where the fixed tracks count from. */
  fromS?: number
  country?: string
  /** For every node: 1 where the track lies on the ground. Then the result holds the map of the ground around the tracks. */
  onGround?: Uint8Array
  /** Width of the pieces of the beds and of the rails; no width: one piece. */
  bedCells?: GridCells
  railCells?: GridCells
}
export interface GridCells { chunkM: number; far?: { fromM: number; chunkM: number } }
/** One mesh: positions, normals, colour with the surface code in alpha, and `span`. */
export interface TrackPiece { key: number; pos: Float32Array; nrm: Float32Array; tint: Uint8Array; span: Float32Array; idx: Uint32Array }
export interface KitTrackResult {
  beds: TrackPiece[]
  rails: TrackPiece[]
  sleepers: SleeperGrid
  /** Track, distance along it, side: places where a track shares the sleepers of a fixed one. */
  joins: Float64Array
  /** Track, distance along it, side: the frogs of the switches on a fixed track. */
  switches: Float64Array
  /** Rail-top height of every node that is not of a fixed track. */
  heights: Float64Array
  bedM: number
  rail3dM: number
  sites: number
  siteTris: number
  ground?: Uint8Array<ArrayBuffer>
}

export type KitTrackOptions = Pick<KitTrackInput, 'sleepers' | 'onGround' | 'bedCells' | 'railCells'>

export function packKitTracks(tracks: readonly NetTrack[], fixed: number, beside: readonly number[], rest: KitTrackOptions): KitTrackInput {
  const counts = tracks.map((t) => t.nodes.length), nodes = new Float64Array(counts.reduce((a, b) => a + b, 0) * NODE)
  let o = 0
  for (const t of tracks) for (const n of t.nodes) { nodes.set([n.x, n.y, n.z, n.px, n.pz, n.along, n.toeY, n.cant ?? 0], o); o += NODE }
  return { counts, fixed, nodes, beside: Float32Array.from(beside), ...rest }
}

export function unpackKitTracks({ counts, fixed, nodes }: KitTrackInput): NetTrack[] {
  let o = 0
  return counts.map((count, i) => ({
    fixed: i < fixed,
    nodes: Array.from({ length: count }, (): TrackNode => { const n = { x: nodes[o], y: nodes[o + 1], z: nodes[o + 2], px: nodes[o + 3], pz: nodes[o + 4], along: nodes[o + 5], toeY: nodes[o + 6], cant: nodes[o + 7] }; o += NODE; return n })
  }))
}

export function gridKey(x: number, z: number, { chunkM, far }: GridCells): number {
  const isFar = far !== undefined && x * x + z * z > far.fromM * far.fromM, cell = isFar ? far.chunkM : chunkM
  return ((Math.round(x / cell) + 4096) * 8192 + Math.round(z / cell) + 4096) * 2 + (isFar ? 1 : 0)
}

/** Side tracks in the way of their country: closer ties and bolted rails in North America, welded rails elsewhere. */
function furnished(input: KitTrackInput): NetTrack[] {
  const { kind, fromS } = input, tracks = unpackKitTracks(input)
  if (kind) for (const t of tracks) {
    t.pitchM = sleeperPitch(kind)
    if (t.fixed) t.fromS = fromS
    else t.joints = trackJoints(kind === 'timber' ? 'jointed' : 'welded', kind, t.nodes[0].along, t.nodes[t.nodes.length - 1].along)
  }
  return tracks
}

type V3 = [number, number, number]

class FaceBuffer {
  private n = 0
  private i = 0
  private pos = new Float32Array(3 * 4096)
  private nrm = new Float32Array(3 * 4096)
  private tint = new Uint8Array(4 * 4096)
  private span = new Float32Array(2 * 4096)
  private idx = new Uint32Array(6 * 1024)

  private grow(): void {
    const twice = <T extends Float32Array | Uint8Array | Uint32Array>(a: T): T => { const b = new (a.constructor as new (n: number) => T)(a.length * 2); b.set(a); return b }
    this.pos = twice(this.pos); this.nrm = twice(this.nrm); this.tint = twice(this.tint); this.span = twice(this.span); this.idx = twice(this.idx)
  }

  /** `flat` faces turn up; the others turn to their normal. */
  quad(v: readonly V3[], nrm: (k: number) => V3, colour: number, code: number, span: (k: number) => readonly [number, number], flat: boolean): void {
    if (this.n + 4 > this.pos.length / 3 || this.i + 6 > this.idx.length) this.grow()
    const o = this.n
    for (let k = 0; k < 4; k++) {
      const p = v[k], m = nrm(k), s = span(k), a = (o + k) * 3, t = (o + k) * 4, u = (o + k) * 2
      this.pos[a] = p[0]; this.pos[a + 1] = p[1]; this.pos[a + 2] = p[2]
      this.nrm[a] = m[0]; this.nrm[a + 1] = m[1]; this.nrm[a + 2] = m[2]
      this.tint[t] = colour >> 16; this.tint[t + 1] = (colour >> 8) & 255; this.tint[t + 2] = colour & 255; this.tint[t + 3] = code
      this.span[u] = s[0]; this.span[u + 1] = s[1]
    }
    this.n += 4
    for (const [b, c] of [[1, 2], [2, 3]]) {
      const front = flat ? (v[b][2] - v[0][2]) * (v[c][0] - v[0][0]) - (v[b][0] - v[0][0]) * (v[c][2] - v[0][2]) >= 0 : facesNormal(v[0], v[b], v[c], nrm(0))
      this.idx[this.i++] = o
      this.idx[this.i++] = o + (front ? b : c)
      this.idx[this.i++] = o + (front ? c : b)
    }
  }

  done(key: number): TrackPiece {
    const { n } = this
    return { key, pos: this.pos.slice(0, n * 3), nrm: this.nrm.slice(0, n * 3), tint: this.tint.slice(0, n * 4), span: this.span.slice(0, n * 2), idx: this.idx.slice(0, this.i) }
  }
}

class Pieces {
  private readonly at = new Map<number, FaceBuffer>()
  constructor(private readonly cells?: GridCells) {}
  for(v: readonly V3[]): FaceBuffer {
    const key = this.cells ? gridKey((v[0][0] + v[2][0]) / 2, (v[0][2] + v[2][2]) / 2, this.cells) : 0
    let b = this.at.get(key)
    if (!b) this.at.set(key, b = new FaceBuffer())
    return b
  }
  done(): TrackPiece[] { return [...this.at].map(([key, b]) => b.done(key)) }
}

/** Beds, rails, sleepers and switches of a kit. It needs nothing of the page, so it runs in a worker or, in steps, beside the frames. */
export function* layKitTracks(input: KitTrackInput): Generator<void, KitTrackResult, void> {
  const { fixed, beside } = input, tracks = furnished(input), net = new TrackNetwork(tracks)
  yield
  const beds = new Pieces(input.bedCells), steel = input.railCells ? new Pieces(input.railCells) : beds, poses = new SleeperPoses(), joins: number[] = []
  const first: number[] = []
  for (let t = fixed, o = 0; t < tracks.length; t++) { first[t] = o; o += tracks[t].nodes.length }
  const sinkOf = (to: Pieces): TrackSink => ({
    quad(part, v, n, uv) {
      const bed = part === 'bed' || part === 'shoulder'
      to.for(v).quad(v, (k) => n[k], bed ? BED_TINT : part === 'railHead' ? RAIL_HEAD : part === 'railSeat' || uv[0][0] === STEEL_PLATE ? PLATE : uv[0][0] === STEEL_GAP ? GAP : RAIL_RUST, bed ? RAIL_BED_CODE : RAIL_STEEL_CODE, (k) => uv[k], n[0][1] > 0.5)
    }
  })
  const bedSink = sinkOf(beds), railSink = sinkOf(steel), coarseSink: TrackSink = { ...railSink, coarse: true }
  let lineM = 0, at = 0, last = -1, bedM = 0, rail3dM = 0
  yield* net.lay({
    laid: ({ track, p, q }) => {
      const { nodes } = tracks[track]
      if (track !== last) { last = track; at = 0 }
      while (at + 2 < nodes.length && nodes[at + 1].along <= p.along) at++
      lineM = Math.min(beside[first[track] + at], beside[first[track] + at + 1])
      bedM += q.along - p.along
    },
    joined: (track, along, left) => { joins.push(track, along, left ? 1 : 0) },
    sink: () => bedSink,
    plain: () => lineM > PLAIN_BED_FROM_M,
    rails: ({ p, q }) => {
      if (lineM >= RAIL_3D_MAX_M) return null
      rail3dM += q.along - p.along
      return lineM < FINE_RAIL_MAX_M ? railSink : coarseSink
    },
    sleepers: input.sleepers ? (track) => (track < fixed || lineM < SLEEPER_3D_MAX_M ? poses : null) : undefined
  })
  const sites = networkSwitches(net, (track, n) => beside[first[track] + (n === tracks[track].nodes[0] ? 0 : tracks[track].nodes.length - 1)] < SWITCH_MAX_M, input.country ? (on) => switchGear(input.country!, input.kind === 'concrete', on < fixed) : undefined)
  const switches = Float64Array.from(sites.filter((site) => site.on < fixed).flatMap((site) => [site.on, site.onAlong, site.branchSign]))
  let siteTris = 0
  for (const site of sites) {
    yield
    siteTris += emitTurnoutHardware(site, {
      quad(a, b, c, d, n, part) {
        const top = n[1] > 0.5, v = [a, b, c, d], up: V3 = top ? [0, 1, 0] : n
        const colour = part === 'box' ? BOX_BODY : part === 'box-lid' ? BOX_LID : part === 'rod' ? ROD : part === 'timber' ? TIE : part === 'red' ? RED : part === 'white' ? WHITE : part === 'plate' ? PLATE : top ? RAIL_HEAD : RAIL_RUST
        beds.for(v).quad(v, () => up, colour, DULL.has(part) ? PLAIN_CODE : RAIL_STEEL_CODE, (k) => [v[k][1], v[k][1]], top)
      }
    })
  }
  yield
  const heights = new Float64Array(beside.length)
  for (let t = fixed, o = 0; t < tracks.length; t++) for (const n of tracks[t].nodes) heights[o++] = n.y
  const sleepers = sleeperGrid(poses.data)
  const ground = input.onGround && (yield* yardGroundMap(groundPaths(input)))
  yield
  return { ground, beds: beds.done(), rails: steel === beds ? [] : steel.done(), sleepers, joins: Float64Array.from(joins), switches, heights, bedM, rail3dM, sites: sites.length, siteTris }
}

function groundPaths({ counts, nodes, onGround }: KitTrackInput): Float64Array[] {
  let o = 0
  return counts.map((count) => {
    const path = new Float64Array(count * 2).fill(NaN)
    for (let i = 0; i < count; i++, o++) if (onGround![o]) { path[i * 2] = nodes[o * NODE]; path[i * 2 + 1] = nodes[o * NODE + 2] }
    return path
  })
}

export function trackBuffers({ beds, rails, sleepers, joins, switches, heights, ground }: KitTrackResult): ArrayBuffer[] {
  return [...[...beds, ...rails].flatMap((p) => [p.pos, p.nrm, p.tint, p.span, p.idx]), sleepers.src, joins, switches, heights, ...(ground ? [ground] : [])].map((a) => a.buffer as ArrayBuffer)
}

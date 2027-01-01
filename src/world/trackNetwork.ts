import { emitRailJoint, type RailJoint } from './railJoints'
import { BALLAST_SHOULDER_IN_M, BALLAST_SHOULDER_OUT_M, BALLAST_SHOULDER_RISE_M, BALLAST_TROUGH_HALF_M, GAUGE_HALF_M, SLEEPER_HALF_LENGTH_M, SLEEPER_PITCH_M, SLEEPER_WIDTH_M, STEEL_PLATE, TRACK_BED_Y, TRACK_FOOT_HALF_M, TRACK_SLEEPER_TOP_Y, type SleeperPoses, type TrackNode, type TrackSink, emitTrackRails } from './trackSection'

/**
 * All tracks of one place as one surface. The phase of a track counts sleepers: one is `SLEEPER_PITCH_M` in it, whatever the track's own pitch is.
 * Each track lays only the ground that is nearer to it than to another track,
 * and both sides give the border the same height, so beds never overlap or leave a gap. Where two tracks are too near
 * for two rows of sleepers, the track of the higher rank carries both on long ones. `fixed` tracks are drawn elsewhere
 * (the running lines); the others join them. Rules and sources: `.agents/skills/track-tool/SKILL.md`.
 */
export interface NetTrack {
  nodes: TrackNode[]
  fixed?: boolean
  /** Order among the tracks that are not fixed: the lowest carries the shared sleepers. Without it the longest does. */
  rank?: number
  /** The track goes on past both ends, with sleepers at the multiples of the pitch. */
  anchored?: boolean
  /** Distance of the sleepers, by default `SLEEPER_PITCH_M`. */
  pitchM?: number
  /** Distance along the whole line where `along` is 0: the sleepers stand at the multiples of the pitch from the start of the line. */
  fromS?: number
  /** Places where two lengths of rail meet, in order along each rail. */
  joints?: readonly RailJoint[]
  /** A track drawn elsewhere shares the sleepers here: no raised shoulder on this side. */
  flat?(along: number, left: boolean): boolean
}
export interface NetSpan { track: number; p: TrackNode; q: TrackNode }

/** Centre lines nearer than this share their sleepers. */
export const SHARED_SLEEPER_M = 2.7
const CROWN_Y = TRACK_BED_Y + BALLAST_SHOULDER_RISE_M
/** Run of the shoulder for one metre of fall. */
const SLOPE = 1.5
const FOOT_MAX_M = 6
const FOOT_GAP_M = 0.2
/** Free ground between two shoulders: filled up to the first width, a full "V" from the second. */
const FILL_M = 0.8
const OPEN_M = 1.6
const REACH_M = 8
const CELL_M = 8
const PLACE_M = 6
/** Two centre lines this near are one track, mapped twice. */
const SAME_M = 0.03
/** Offsets between two tracks where the shape of the ballast between them changes. */
const KNOTS_M = [SAME_M, 2 * BALLAST_TROUGH_HALF_M, 2 * BALLAST_SHOULDER_IN_M, 2 * BALLAST_SHOULDER_OUT_M, 2 * BALLAST_SHOULDER_OUT_M + FILL_M, 2 * BALLAST_SHOULDER_OUT_M + (FILL_M + OPEN_M) / 2, 2 * BALLAST_SHOULDER_OUT_M + OPEN_M]
/** Beds of tracks this far above each other do not meet. */
const LEVELS_M = 2.5
const MIN_COS = 0.6
/** A track that shares sleepers with a higher one takes its height; the change fades out along the track. */
const LEVEL_MAX_M = 0.8
/** Adjacent tracks only share a single rigid flat sleeper when their rail levels match closely. */
const SHARED_SLEEPER_MAX_DY_M = 0.12
/** Between two points where another track is this near, the height is looked up every metre. */
const LEVEL_LOOK_M = 5
const LEVEL_FADE_M = 24
const LEVEL_GRADE = 0.015
const RAIL_CLEAR_M = 0.078
/** Half the length of a joint. */
const JOINT_CLEAR_M = 0.6
const EPS_M = 0.01
/** Steel plate under a rail on a long sleeper. */
const PLATE_M = 0.01
const PLATE_HALF_M = 0.1
/** Beds of equal height lap this far at their border, so no crack shows where two bends differ. */
const LAP_M = 0.015

/** `a` is the offset across, `d` the same as the higher track of the two measures it; `along` is the foot on the other track. */
interface Hit { track: number; a: number; d: number; along: number; y: number; cant: number; cos: number; dir: number; turn: number }

const smooth = (t: number): number => { const c = Math.min(1, Math.max(0, t)); return c * c * (3 - 2 * c) }
const cellKey = (i: number, j: number): number => (i + 65_536) * 131_072 + (j + 65_536)
const stretch = ({ pitchM = SLEEPER_PITCH_M }: NetTrack): number => SLEEPER_PITCH_M / pitchM
export const lerpNode = (p: TrackNode, q: TrackNode, t: number): TrackNode => {
  const m = (a: number, b: number) => a + (b - a) * t, px = m(p.px, q.px), pz = m(p.pz, q.pz), l = Math.hypot(px, pz) || 1
  return { x: m(p.x, q.x), y: m(p.y, q.y), z: m(p.z, q.z), px: px / l, pz: pz / l, along: m(p.along, q.along), toeY: m(p.toeY, q.toeY), cant: m(p.cant ?? 0, q.cant ?? 0) }
}

/** Height of the ballast over the rail top, `d` metres from the centre of its track. */
const sectionY = (d: number): number =>
  d <= BALLAST_TROUGH_HALF_M ? TRACK_BED_Y : d >= BALLAST_SHOULDER_IN_M ? CROWN_Y : TRACK_BED_Y + (BALLAST_SHOULDER_RISE_M * (d - BALLAST_TROUGH_HALF_M)) / (BALLAST_SHOULDER_IN_M - BALLAST_TROUGH_HALF_M)

export class TrackNetwork {
  private heightsResolved=false
  private readonly cells = new Map<number, number[]>()
  private readonly segs: { track: number; i: number }[] = []
  private readonly flat: number[] = []
  private readonly rank: number[]
  /** Pieces of equal sleeper phase per track: along the track from `from`, the phase is `at + (along - from) * scale`. */
  private readonly phases: { from: number; at: number; scale: number }[][]

  constructor(readonly tracks: readonly NetTrack[]) {
    const length = (t: NetTrack) => t.nodes.at(-1)!.along - t.nodes[0].along
    const order = tracks.map((_, i) => i).sort((a, b) => Number(!!tracks[b].fixed) - Number(!!tracks[a].fixed) || (tracks[a].rank ?? 0) - (tracks[b].rank ?? 0) || length(tracks[b]) - length(tracks[a]) || a - b)
    this.rank = []
    order.forEach((t, r) => { this.rank[t] = r })
    this.phases = tracks.map((t) => [{ from: t.nodes[0].along, at: this.start(t, t.nodes[0].along), scale: stretch(t) }])
    tracks.forEach((t, track) => {
      for (let i = 1; i < t.nodes.length; i++) {
        const p = t.nodes[i - 1], q = t.nodes[i], id = this.segs.push({ track, i }) - 1
        this.flat.push(p.x, p.z, q.x, q.z)
        const i1 = Math.floor((Math.max(p.x, q.x) + REACH_M) / CELL_M), j1 = Math.floor((Math.max(p.z, q.z) + REACH_M) / CELL_M)
        const dx = q.x - p.x, dz = q.z - p.z, len = Math.hypot(dx, dz) || 1
        for (let a = Math.floor((Math.min(p.x, q.x) - REACH_M) / CELL_M); a <= i1; a++) for (let b = Math.floor((Math.min(p.z, q.z) - REACH_M) / CELL_M); b <= j1; b++) {
          const cx = (a + 0.5) * CELL_M - p.x, cz = (b + 0.5) * CELL_M - p.z
          if (Math.abs(cx * dz - cz * dx) / len > REACH_M + CELL_M * Math.SQRT1_2) continue
          const list = this.cells.get(cellKey(a, b))
          if (list) list.push(id)
          else this.cells.set(cellKey(a, b), [id])
        }
      }
    })
  }

  private start(t: NetTrack, along: number): number { return (along + (t.fromS ?? 0)) * stretch(t) }

  /** True when track `a` carries the shared sleepers of the two. */
  above(a: number, b: number): boolean { return this.rank[a] < this.rank[b] }

  private readonly found = new Map<number, Hit[]>()
  private foundFor = -1
  /** The same as `hits`, kept while one track is laid. */
  private seen(track: number, n: TrackNode): Hit[] {
    if (track !== this.foundFor) { this.found.clear(); this.foundFor = track }
    let out = this.found.get(n.along)
    if (!out) this.found.set(n.along, out = this.hits(track, n))
    return out
  }

  /** Every other track that crosses the line across `n`, by its offset from `n`. */
  hits(track: number, n: TrackNode, reachM = REACH_M): Hit[] {
    const out: Hit[] = []
    for (const id of this.cells.get(cellKey(Math.floor(n.x / CELL_M), Math.floor(n.z / CELL_M))) ?? []) {
      // Along the track of `n` (fx, fz) = (-pz, px).
      const o = id * 4, u0 = (this.flat[o + 1] - n.z) * n.px - (this.flat[o] - n.x) * n.pz, u1 = (this.flat[o + 3] - n.z) * n.px - (this.flat[o + 2] - n.x) * n.pz
      if ((u0 > 0) === (u1 > 0)) continue
      const s = this.segs[id]
      if (s.track === track) continue
      const nodes = this.tracks[s.track].nodes, p = nodes[s.i - 1], q = nodes[s.i]
      const t = u0 / (u0 - u1), a = (p.x + (q.x - p.x) * t - n.x) * n.px + (p.z + (q.z - p.z) * t - n.z) * n.pz
      const y = p.y + (q.y - p.y) * t, cos = Math.abs(u1 - u0) / (Math.hypot(q.x - p.x, q.z - p.z) || 1)
      const levels = this.tracks[s.track].fixed || this.tracks[track]?.fixed || Math.abs(a) < SHARED_SLEEPER_M ? LEVEL_MAX_M : LEVELS_M
      if (Math.abs(a) > reachM || Math.abs(y - n.y) > levels || cos < MIN_COS) continue
      const foot = this.rank[s.track] < this.rank[track]
      const cant = ((p.cant ?? 0) + ((q.cant ?? 0) - (p.cant ?? 0)) * t) * (p.px * n.px + p.pz * n.pz)
      out.push({ track: s.track, a, d: foot ? a * cos : a, along: foot ? this.foot(s.track, s.i, n.x, n.z) : p.along + (q.along - p.along) * t, y, cant, cos, dir: Math.sign(u1 - u0), turn: (Math.sign(u1 - u0) * ((q.x - p.x) * n.px + (q.z - p.z) * n.pz)) / (Math.hypot(q.x - p.x, q.z - p.z) || 1) })
    }
    return out.length > 1 ? out.sort((a, b) => a.a - b.a) : out
  }

  /** How far along track `track` the foot of (x, z) lies, measured on its segment `i`. */
  private foot(track: number, i: number, x: number, z: number): number {
    const p = this.tracks[track].nodes[i - 1], q = this.tracks[track].nodes[i], dx = q.x - p.x, dz = q.z - p.z
    return p.along + ((q.along - p.along) * ((x - p.x) * dx + (z - p.z) * dz)) / (dx * dx + dz * dz || 1)
  }

  /** The tracks on one sleeper with `track` at `n`, from side to side: the first of the row ranks highest. */
  group(track: number, n: TrackNode, hits = this.hits(track, n), maxDy = SHARED_SLEEPER_MAX_DY_M): { owner: Hit; lo: number; hi: number; all: Hit[] } {
    const self: Hit = { track, a: 0, d: 0, along: n.along, y: n.y, cant: n.cant ?? 0, cos: 1, dir: 1, turn: 0 }, all = [self]
    let lo = 0, hi = 0
    for (const h of hits) if (h.a >= 0) { if (h.d - hi >= SHARED_SLEEPER_M) break; if (Math.abs(h.y - n.y) > maxDy) break; hi = h.d; all.push(h) }
    for (let i = hits.length - 1; i >= 0; i--) if (hits[i].a < 0) { if (lo - hits[i].d >= SHARED_SLEEPER_M) break; if (Math.abs(hits[i].y - n.y) > maxDy) break; lo = hits[i].d; all.push(hits[i]) }
    return { owner: all.reduce((a, b) => (this.rank[b.track] < this.rank[a.track] ? b : a)), lo, hi, all }
  }

  private owner(track: number, n: TrackNode): Hit {
    const hits = this.seen(track, n)
    return hits.length ? this.group(track, n, hits).owner : { track, a: 0, d: 0, along: n.along, y: n.y, cant: n.cant ?? 0, cos: 1, dir: 1, turn: 0 }
  }

  phase(track: number, along: number): number {
    const list = this.phases[track]
    let k = list.length - 1
    while (k > 0 && list[k].from > along) k--
    return list[k].at + (along - list[k].from) * list[k].scale
  }

  /** Nodes of a track with one more at each place where the shape beside another track changes: its end, the last long sleeper, the edges of the ballast. */
  private refine(track: number, ends: readonly (readonly [number, number])[]): TrackNode[] {
    const { nodes } = this.tracks[track], out = [nodes[0]]
    for (let i = 1; i < nodes.length; i++) {
      const p = nodes[i - 1], q = nodes[i], len = q.along - p.along
      if (len < 1e-3) continue
      const cuts: number[] = [], e = EPS_M / len
      for (const [x, z] of ends) {
        const t = ((x - p.x) * (q.x - p.x) + (z - p.z) * (q.z - p.z)) / (len * len)
        if (t * len > 0.05 && (1 - t) * len > 0.05 && Math.hypot(x - p.x - (q.x - p.x) * t, z - p.z - (q.z - p.z) * t) < 2 * BALLAST_SHOULDER_OUT_M + OPEN_M) cuts.push(t)
      }
      const parts = [0, ...cuts.sort((a, b) => a - b), 1]
      let alone = true
      for (let k = 1; k < parts.length; k++) {
        const t0 = parts[k - 1] + e, t1 = parts[k] - e
        if (t1 <= t0) continue
        const from = this.seen(track, lerpNode(p, q, t0)), to = this.seen(track, lerpNode(p, q, t1))
        if (from.length || to.length) alone = false
        for (const h of from) {
          const o = to.find((m) => m.track === h.track)
          if (o && Math.abs(o.a - h.a) > 1e-4) for (const knot of KNOTS_M) for (const side of [-knot, knot]) {
            const t = (side - h.a) / (o.a - h.a)
            if (t > 0 && t < 1) cuts.push(t0 + (t1 - t0) * t)
          }
        }
      }
      if (!alone) {
        cuts.sort((a, b) => a - b)
        const own = (t: number) => this.group(track, lerpNode(p, q, t)).owner.track, at = [e, ...cuts, 1 - e]
        for (let k = 1; k < at.length; k++) {
          let a = at[k - 1], b = at[k]
          const oa = own(a)
          if (oa === own(b)) continue
          for (let it = 0; it < 9; it++) { const m = (a + b) / 2; if (own(m) === oa) a = m; else b = m }
          cuts.push(b)
        }
      }
      let last = 0
      for (const t of cuts.sort((a, b) => a - b)) if ((t - last) * len > 0.03 && (1 - t) * len > 0.03) { out.push(lerpNode(p, q, t)); last = t }
      out.push(q)
    }
    return out
  }

  private level(track: number): void {
    const { nodes } = this.tracks[track], fixed: { along: number; by: number }[] = []
    const look = (n: TrackNode, hits: Hit[]) => {
      const { owner } = this.group(track, n, hits, LEVEL_MAX_M)
      if (owner.track !== track && Math.abs(owner.y - n.y) < LEVEL_MAX_M) fixed.push({ along: n.along, by: owner.y - n.y })
    }
    const close = (hits: Hit[]) => hits.some((h) => Math.abs(h.a) < LEVEL_LOOK_M)
    let from: Hit[] = []
    nodes.forEach((n, i) => {
      const to = this.hits(track, n), p = nodes[i - 1]
      if (p && (close(from) || close(to))) for (let m = Math.ceil(n.along - p.along) - 1, k = 1; k <= m; k++) { const at = lerpNode(p, n, k / (m + 1)); look(at, this.hits(track, at)) }
      const end = i === 0 || i === nodes.length - 1 ? this.meets(track, n) : null
      if (end && Math.abs(end.y - n.y) < LEVEL_MAX_M) fixed.push({ along: n.along, by: end.y - n.y })
      else look(n, to)
      from = to
    })
    if (!fixed.some((f) => Math.abs(f.by) > 1e-3)) return
    let k = 0
    for (const n of nodes) {
      while (k < fixed.length && fixed[k].along < n.along - 1e-6) k++
      const near = [fixed[k - 1], fixed[k]].filter(Boolean).map((f) => ({ by: f.by, w: 1 - smooth(Math.abs(f.along - n.along) / Math.max(LEVEL_FADE_M, Math.abs(f.by) / LEVEL_GRADE)) }))
      const sum = near.reduce((a, f) => a + f.w, 0)
      n.y += near.reduce((a, f) => a + f.by * f.w, 0) / Math.max(1, sum)
    }
  }

  /** The end of the highest track that meets the end `n` of a lower one. */
  private meets(track: number, n: TrackNode): TrackNode | null {
    let best: TrackNode | null = null, rank = this.rank[track]
    for (const id of this.cells.get(cellKey(Math.floor(n.x / CELL_M), Math.floor(n.z / CELL_M))) ?? []) {
      const { track: o } = this.segs[id], nodes = this.tracks[o].nodes
      if (this.rank[o] < rank) for (const e of [nodes[0], nodes[nodes.length - 1]]) if (Math.hypot(e.x - n.x, e.z - n.z) < 0.1) { best = e; rank = this.rank[o] }
    }
    return best
  }

  /** Phase at the end `n` of a track that goes on in a higher one. */
  private joint(track: number, n: TrackNode, forward: boolean): number | undefined {
    for (const id of this.cells.get(cellKey(Math.floor(n.x / CELL_M), Math.floor(n.z / CELL_M))) ?? []) {
      const { track: o, i } = this.segs[id], nodes = this.tracks[o].nodes
      if (this.rank[o] >= this.rank[track] || (i !== 1 && i !== nodes.length - 1)) continue
      for (const e of [nodes[0], nodes[nodes.length - 1]]) {
        const cos = e.px * n.px + e.pz * n.pz
        if (Math.hypot(e.x - n.x, e.z - n.z) < 0.1 && Math.abs(cos) > 0.97 && (cos > 0) === ((e === nodes[0]) === forward)) return Math.sign(cos) * this.phase(o, e.along)
      }
    }
    return undefined
  }

  /** Lets the sleepers of a track go on from the long ones it leaves; the rest of a pitch is shared out over the way to the next. */
  private setPhases(track: number, nodes: readonly TrackNode[]): void {
    const free: { from: number; to: number; a?: number; b?: number }[] = []
    let open: (typeof free)[number] | null = null
    for (let i = 1; i < nodes.length; i++) {
      const p = nodes[i - 1], q = nodes[i], len = q.along - p.along, mid = this.owner(track, lerpNode(p, q, 0.5))
      if (mid.track === track) {
        if (!open) free.push(open = { from: p.along, to: q.along })
        open.to = q.along
      } else {
        if (open) open.b = this.ownerPhase(track, lerpNode(p, q, EPS_M / len), mid)
        const next = nodes[i + 1]
        if (next && this.owner(track, lerpNode(q, next, 0.5)).track === track) {
          free.push(open = { from: q.along, to: q.along, a: this.ownerPhase(track, lerpNode(p, q, 1 - EPS_M / len), mid) })
          continue
        }
        open = null
      }
    }
    if (free.length) {
      const first = free[0], last = free[free.length - 1]
      if (first.from === nodes[0].along) first.a ??= this.joint(track, nodes[0], false) ?? (this.tracks[track].anchored ? this.start(this.tracks[track], first.from) : undefined)
      if (last.to === nodes[nodes.length - 1].along) last.b ??= this.joint(track, nodes[nodes.length - 1], true) ?? (this.tracks[track].anchored ? this.start(this.tracks[track], last.to) : undefined)
    }
    if (free.length) this.phases[track] = free.map(({ from, to, a, b }) => {
      const k = stretch(this.tracks[track]), len = (to - from) * k
      if (a === undefined) return { from, at: b === undefined ? this.start(this.tracks[track], from) : b - len, scale: k }
      const rest = b === undefined || len < 12 ? 0 : b - a - len, turn = rest - Math.round(rest / SLEEPER_PITCH_M) * SLEEPER_PITCH_M
      return { from, at: a, scale: len > 0 ? k * (1 + turn / len) : k }
    })
  }

  private ownerPhase(track: number, n: TrackNode, mid: Hit): number {
    const o = this.group(track, n).all.find((h) => h.track === mid.track) ?? mid
    return o.dir * this.phase(o.track, o.along)
  }

  /** Resolve the very same final rail heights before a road crossing or the
   * track meshes read them. Repeated readers must not apply levelling twice. */
  resolveHeights():void {
    if(this.heightsResolved) return
    const order=this.tracks.map((_,i)=>i).sort((a,b)=>this.rank[a]-this.rank[b])
    for(const track of order) if(!this.tracks[track].fixed) this.level(track)
    this.foundFor=-1
    this.heightsResolved=true
  }

  /** Lays the beds, rails and sleepers of every track that is not fixed. */
  *lay(out: { sink(span: NetSpan): TrackSink | null; rails?(span: NetSpan): TrackSink | null; sleepers?(track: number, n: TrackNode): SleeperPoses | null; laid?(span: NetSpan): void; /** A long sleeper of a fixed track, at `along`, on its left or right side. */ joined?(track: number, along: number, left: boolean): void; plain?(span: NetSpan): boolean }): Generator<void, void, void> {
    let work = 0
    const ends = this.tracks.filter((t) => !t.fixed).flatMap(({ nodes }) => [nodes[0], nodes.at(-1)!].map((n) => [n.x, n.z] as const))
    const endCells = new Map<number, (readonly [number, number])[]>()
    for (const e of ends) { const k = cellKey(Math.floor(e[0] / 64), Math.floor(e[1] / 64)); endCells.set(k, [...(endCells.get(k) ?? []), e]) }
    const order = this.tracks.map((_, i) => i).sort((a, b) => this.rank[a] - this.rank[b])
    // A shared bearer reads every member's final rail seats. Levelling a
    // neighbour after the higher-ranked track has emitted that bearer leaves
    // stale raised seats and a slope based on geometry that no longer exists.
    this.resolveHeights()
    for (const track of order) {
      const { nodes: raw, fixed } = this.tracks[track]
      if (fixed) {
        if (out.sleepers) for (let i = 1; i < raw.length; i++) {
          if (++work % 48 === 0) yield
          this.layRow(track, raw[i - 1], raw[i], out.sleepers, out.joined, out.rails?.({ track, p: raw[i - 1], q: raw[i] }))
        }
        continue
      }
      const seen = new Set<number>(), close: (readonly [number, number])[] = []
      for (const n of raw) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const k = cellKey(Math.floor(n.x / 64) + a, Math.floor(n.z / 64) + b)
        if (seen.has(k)) continue
        seen.add(k)
        close.push(...(endCells.get(k) ?? []))
      }
      const nodes = this.refine(track, close)
      yield
      this.setPhases(track, nodes)
      yield
      for (let i = 1; i < nodes.length; i++) {
        if (++work % 24 === 0) yield
        const span = { track, p: nodes[i - 1], q: nodes[i] }
        out.laid?.(span)
        const bed = out.sink(span)
        if (bed) this.layBed(span, bed, out.plain?.(span))
        const rail = out.rails?.(span)
        if (rail) this.layRails(span, rail)
        if (out.sleepers) this.layRow(track, span.p, span.q, out.sleepers, undefined, rail)
      }
    }
  }

  /** Sleepers of one span that this track owns, long enough for the tracks beside it. Of a fixed track only the parts past its own sleepers. */
  private layRow(track: number, p: TrackNode, q: TrackNode, sleepers: (track: number, n: TrackNode) => SleeperPoses | null, joined?: (track: number, along: number, left: boolean) => void, bearings?: TrackSink | null): void {
    const nodes = this.tracks[track].nodes, ends = [nodes[0].along, nodes[nodes.length - 1].along]
    const f0 = this.phase(track, p.along), f1 = this.phase(track, q.along - 1e-6), fixed = this.tracks[track].fixed, half = SLEEPER_HALF_LENGTH_M
    if (f1 - f0 < 1e-6) return
    const beside = [Math.min(0.25, EPS_M / (q.along - p.along)), 0.5, 1 - Math.min(0.25, EPS_M / (q.along - p.along))].some((t) => this.seen(track, lerpNode(p, q, t)).some((h) => Math.abs(h.a) < 5.4))
    if (fixed && !beside) return
    if (!beside && p.along > ends[0] + 1 && q.along < ends[1] - 1) {
      const poses = sleepers(track, p)
      if (poses) for (let k = Math.ceil(f0 / SLEEPER_PITCH_M - 1e-6); k * SLEEPER_PITCH_M < f1 - 1e-6; k++) {
        const n = lerpNode(p, q, (k * SLEEPER_PITCH_M - f0) / (f1 - f0))
        if (this.takePlace(n, -half, half)) poses.add(n.x, n.y + TRACK_SLEEPER_TOP_Y, n.z, n.px, n.pz, undefined, undefined, n.cant)
      }
      return
    }
    for (let k = Math.ceil(f0 / SLEEPER_PITCH_M - 1e-6); k * SLEEPER_PITCH_M < f1 - 1e-6; k++) {
      const n = lerpNode(p, q, (k * SLEEPER_PITCH_M - f0) / (f1 - f0)), g = this.group(track, n)
      if (g.owner.track !== track || (fixed && g.all.every((h) => this.tracks[h.track].fixed))) continue
      const poses = sleepers(track, n)
      if (!poses) continue
      if (fixed && joined) for (const h of g.all) if (!this.tracks[h.track].fixed) joined(track, n.along, h.a > 0)
      let spans: [number, number][] = [[g.lo - half, g.hi + half]]
      if (fixed) for (const h of g.all) if (this.tracks[h.track].fixed) spans = spans.flatMap(([a, b]): [number, number][] => [[a, Math.min(b, h.a - half)], [Math.max(a, h.a + half), b]])
      for (const [a, b] of spans) {
        if (b - a < 0.25) continue
        if (!this.takePlace(n, a, b)) continue
        const mid = (a + b) / 2
        const allSeats = g.all.flatMap(h=>[-GAUGE_HALF_M,GAUGE_HALF_M].map(off=>({across:h.a+off,cant:h.cant,top:h.y+off*h.cant+TRACK_SLEEPER_TOP_Y})))
        const meanA=allSeats.reduce((s,p)=>s+p.across,0)/allSeats.length,meanY=allSeats.reduce((s,p)=>s+p.top,0)/allSeats.length
        const variance=allSeats.reduce((s,p)=>s+(p.across-meanA)**2,0)
        // Fit the rail seats across the full gauge, rather than only the
        // centres. At a converging switch two centres can be millimetres
        // apart; their small height residual must not tilt a whole bearer.
        const cant=allSeats.reduce((s,p)=>s+(p.across-meanA)*(p.top-meanY),0)/variance
        const seats = g.all.flatMap((h) => [-GAUGE_HALF_M, GAUGE_HALF_M].flatMap((off) => {
          const across = h.a + off
          return across >= a && across <= b ? [{ across, cant: h.cant, top: h.y + off * h.cant + TRACK_SLEEPER_TOP_Y }] : []
        }))
        // Each track banks about its own centre. A long bearer cannot change
        // its height anchor at an equidistant midpoint, or its far end rises
        // through one rail. Keep it below every rail seat; raised seats carry
        // any independently banked neighbouring rail without changing it.
        const base = Math.min(n.y + TRACK_SLEEPER_TOP_Y, ...seats.map((s) => s.top - s.across * cant))
        poses.add(n.x + n.px * mid, base + mid * cant, n.z + n.pz * mid, n.px, n.pz, (b - a) / 2, undefined, cant)
        for (const seat of seats) {
          const rise = seat.top - (base + seat.across * cant)
          // A sleeper of normal length brings its own plates and clips.
          if (!bearings || (rise <= 0.005 && Math.abs(b - a - 2 * half) < 0.02)) continue
          const point = (across: number, along: number, top: boolean): [number, number, number] => [n.x + n.px * across - n.pz * along, top ? seat.top + PLATE_M + (across - seat.across) * seat.cant : base + across * cant - 0.01, n.z + n.pz * across + n.px * along]
          const a0 = seat.across - 0.18, a1 = seat.across + 0.18, t0 = -PLATE_HALF_M, t1 = PLATE_HALF_M
          const bottom = [point(a0, t0, false), point(a1, t0, false), point(a1, t1, false), point(a0, t1, false)]
          const top = [point(a0, t0, true), point(a1, t0, true), point(a1, t1, true), point(a0, t1, true)]
          const face = (v: [[number, number, number], [number, number, number], [number, number, number], [number, number, number]], normal: [number, number, number]) => bearings.quad('railSeat', v, [normal, normal, normal, normal], [[STEEL_PLATE, 0], [STEEL_PLATE, 0], [STEEL_PLATE, 0], [STEEL_PLATE, 0]])
          const length = Math.hypot(1, seat.cant), up: [number, number, number] = [-n.px * seat.cant / length, 1 / length, -n.pz * seat.cant / length]
          face([top[0], top[1], top[2], top[3]], up)
          if (rise > 0.005) for (let e = 0; e < 4; e++) {
            const j = (e + 1) % 4, dx = top[j][0] - top[e][0], dz = top[j][2] - top[e][2], len = Math.hypot(dx, dz)
            face([bottom[e], bottom[j], top[j], top[e]], [dz / len, 0, -dx / len])
          }
        }
      }
    }
  }

  private readonly placed = new Map<number, number[]>()
  /** False when the sleeper from `a` to `b` across `n` would cross one that lies there. The higher tracks lay theirs first. */
  private takePlace(n: TrackNode, a: number, b: number): boolean {
    const mid = (a + b) / 2, x = n.x + n.px * mid, z = n.z + n.pz * mid, half = (b - a) / 2, i = Math.floor(x / PLACE_M), j = Math.floor(z / PLACE_M), w = SLEEPER_WIDTH_M / 2
    for (let u = i - 1; u <= i + 1; u++) for (let v = j - 1; v <= j + 1; v++) {
      const list = this.placed.get(cellKey(u, v))
      if (list) for (let k = 0; k < list.length; k += 6) {
        const dx = list[k] - x, dz = list[k + 1] - z, y = list[k + 5]
        if (Math.abs(y - n.y) > 0.6 || Math.abs(dx) + Math.abs(dz) > (half + list[k + 4]) * 1.5) continue
        const c = Math.abs(list[k + 2] * n.px + list[k + 3] * n.pz), s = Math.abs(list[k + 2] * n.pz - list[k + 3] * n.px), h = list[k + 4]
        const free = Math.abs(dx * n.px + dz * n.pz) > half + h * c + w * s || Math.abs(dx * n.pz - dz * n.px) > w + h * s + w * c
          || Math.abs(dx * list[k + 2] + dz * list[k + 3]) > h + half * c + w * s || Math.abs(dx * list[k + 3] - dz * list[k + 2]) > w + half * s + w * c
        if (!free) return false
      }
    }
    const list = this.placed.get(cellKey(i, j))
    if (list) list.push(x, z, n.px, n.pz, half, n.y)
    else this.placed.set(cellKey(i, j), [x, z, n.px, n.pz, half, n.y])
    return true
  }

  /** Limits of the ground of a track at `n` towards both sides, and the ballast height there over its own rail top. */
  private borders(track: number, n: TrackNode, mid: readonly Hit[]): [[number, number], [number, number]] {
    const foot = BALLAST_SHOULDER_OUT_M + Math.min(FOOT_MAX_M - BALLAST_SHOULDER_OUT_M, Math.max(TRACK_FOOT_HALF_M - BALLAST_SHOULDER_OUT_M, (n.y + CROWN_Y - n.toeY) * SLOPE))
    const toe = n.toeY - n.y, here = this.seen(track, n), best = [Infinity, Infinity]
    // The slope of a bank ends where it meets the slope of the next track.
    const free = (side: number): number => here.reduce((most, h) => {
      const d = side ? h.a : -h.a
      return d <= 0 ? most : Math.min(most, Math.max(TRACK_FOOT_HALF_M, Math.min(d - BALLAST_SHOULDER_OUT_M - FOOT_GAP_M, (d - (h.y - n.y) * SLOPE) / 2)))
    }, foot)
    const out: [[number, number], [number, number]] = [[free(0), toe], [free(1), toe]]
    for (const m of mid) {
      let h = here.find((o) => o.track === m.track)
      if (!h) {
        // Across a neighbour's real junction its row ID changes. Carry the
        // common bed border through that endpoint instead of reopening the
        // old toe for the first few centimetres of the adjacent span.
        const nodes = this.tracks[m.track].nodes, ends = [nodes[0], nodes[nodes.length - 1]]
        h = here.find(o => {
          if (o.a * m.a <= 0 || Boolean(this.tracks[o.track].fixed) !== Boolean(this.tracks[m.track].fixed)) return false
          const other = this.tracks[o.track].nodes
          return [other[0], other[other.length - 1]].some(p => ends.some(q => Math.hypot(p.x - q.x, p.z - q.z) < 0.05 && Math.abs(p.y - q.y) < 0.05))
        })
      }
      if (!h) continue
      const side = m.a < 0 ? 0 : 1, signed = side ? h.a : -h.a, d = Math.max(0, signed), dy = h.y - n.y
      if (this.tracks[h.track].fixed) {
        const t = d - BALLAST_SHOULDER_OUT_M, gap = t - BALLAST_SHOULDER_OUT_M
        if (gap > OPEN_M || t >= best[side]) continue
        best[side] = t
        const y = gap <= 0 ? sectionY(Math.max(0, t)) + dy * smooth(t / BALLAST_SHOULDER_OUT_M) : CROWN_Y + dy - (gap / SLOPE) * smooth((gap - FILL_M) / (OPEN_M - FILL_M))
        out[side] = [t, y]
        continue
      }
      const crossPad = signed < 0.12 && Math.abs(dy) < 0.05 && this.rank[track] < this.rank[h.track] ? BALLAST_TROUGH_HALF_M : 0
      const t = Math.max(crossPad, (d * h.cos) / (1 + h.cos)), gap = 2 * (t - BALLAST_SHOULDER_OUT_M)
      if (gap >= OPEN_M || t >= best[side]) continue
      best[side] = t
      let y = sectionY(t) + dy / 2
      if (gap > 0) {
        const fall = gap / 2 / SLOPE, slope = Math.max(CROWN_Y - fall, CROWN_Y + dy - fall)
        y += (Math.max(slope, toe) - y) * smooth((gap - FILL_M) / (OPEN_M - FILL_M))
      }
      out[side] = [t + LAP_M, y]
    }
    return out
  }

  private layBed({ track, p, q }: NetSpan, sink: TrackSink, plain = false): void {
    const len = q.along - p.along, e = Math.min(0.25, EPS_M / len), p1 = lerpNode(p, q, e), q1 = lerpNode(p, q, 1 - e), mid = lerpNode(p, q, 0.5), all = this.seen(track, mid)
    if (all.some((h) => Math.abs(h.a) < SAME_M && this.rank[h.track] < this.rank[track])) return
    const hits = all.filter((h) => Math.abs(h.a) >= SAME_M)
    const near = [hits.filter((h) => h.a < 0).slice(-3), hits.filter((h) => h.a >= 0).slice(0, 3)].flat()
    const columns = (n: TrackNode, at: TrackNode): [number, number][] => {
      const [[l, ly], [r, ry]] = this.borders(track, at, near), lo = -l, hi = r, cant = n.cant ?? 0
      const col = (a: number, y: number): [number, number] => (a <= lo ? [lo, ly] : a >= hi ? [hi, ry] : [a, y + a * cant])
      const { flat } = this.tracks[track], low = flat ? [flat(at.along, false), flat(at.along, true)] : [false, false]
      const y = (s: number, side: number) => (low[side] ? TRACK_BED_Y : sectionY(s))
      const S = [BALLAST_TROUGH_HALF_M, BALLAST_SHOULDER_IN_M, BALLAST_SHOULDER_OUT_M]
      if (plain && lo < hi) return [[lo, ly], col(-S[2], CROWN_Y), col(S[2], CROWN_Y), [hi, ry]]
      return lo >= hi ? [] : [[lo, ly], ...[S[2], S[1], S[0]].map((s) => col(-s, y(s, 0))), ...S.map((s) => col(s, y(s, 1))), [hi, ry]]
    }
    let a = columns(p, p1), b = columns(q, q1)
    if (!a.length && !b.length) return
    if (!a.length) a = b.map(() => { const [[l, y]] = this.borders(track, p1, near); return [-l, y] })
    if (!b.length) b = a.map(() => { const [[l, y]] = this.borders(track, q1, near); return [-l, y] })
    const owner = this.owner(track, mid), on = (n: TrackNode): Hit => (owner.track === track ? owner : (this.group(track, n, this.seen(track, n)).all.find((o) => o.track === owner.track) ?? { ...owner, along: owner.along + owner.dir * (n.along - mid.along) })), hp = on(p1), hq = on(q1), along = (n: TrackNode, at: TrackNode, c: number): number => {
      if (owner.track === track) return this.phase(track, n === p ? n.along : n.along - 1e-6)
      const h = at === p1 ? hp : hq
      return this.phase(owner.track, h.along) + h.dir * c * h.turn * stretch(this.tracks[owner.track])
    }
    const at = (n: TrackNode, [c, y]: [number, number]): [number, number, number] => [n.x + n.px * c, n.y + y, n.z + n.pz * c]
    const run = (cols: [number, number][]): number[] => {
      const left = cols[0][0] - Math.hypot(cols[1][0] - cols[0][0], cols[1][1] - cols[0][1]) + (cols[1][0] - cols[0][0]), m = cols.length - 1
      return cols.map(([c], k) => (k === 0 ? left : k === m ? cols[m - 1][0] + Math.hypot(c - cols[m - 1][0], cols[m][1] - cols[m - 1][1]) : c))
    }
    const ua = run(a), ub = run(b)
    for (let c = 1; c < a.length; c++) {
      const w = Math.max(a[c][0] - a[c - 1][0], b[c][0] - b[c - 1][0])
      if (w < 1e-3) continue
      const P0 = at(p, a[c - 1]), P1 = at(p, a[c]), Q1 = at(q, b[c]), Q0 = at(q, b[c - 1])
      const slope = (cols: [number, number][], other: [number, number][], k: number): number => {
        const [u, v] = [cols[k - 1], cols[k]], [f, g] = [other[k - 1], other[k]]
        return v[0] - u[0] > 1e-3 ? (v[1] - u[1]) / (v[0] - u[0]) : (g[1] - f[1]) / (g[0] - f[0] || 1)
      }
      // Loose stones have no sharp edge: a corner of the section takes the mean slope of its two sides.
      const up = (n: TrackNode, cols: [number, number][], other: [number, number][], corner: number): [number, number, number] => {
        const own = slope(cols, other, c), k = corner === c ? c + 1 : c - 1, s = k < 1 || k >= cols.length ? own : (own + slope(cols, other, k)) / 2, l = Math.hypot(s, 1)
        return [(-n.px * s) / l, 1 / l, (-n.pz * s) / l]
      }
      const n0 = up(p, a, b, c - 1), n1 = up(p, a, b, c), n2 = up(q, b, a, c), n3 = up(q, b, a, c - 1)
      sink.quad(2 * c === a.length ? 'bed' : 'shoulder', [P0, P1, Q1, Q0], [n0, n1, n2, n3], [[ua[c - 1], along(p, p1, a[c - 1][0])], [ua[c], along(p, p1, a[c][0])], [ub[c], along(q, q1, b[c][0])], [ub[c - 1], along(q, q1, b[c - 1][0])]])
    }
  }

  /** Rails, without the parts that lie in the rail of a higher track or cross it. */
  private layRails({ track, p, q }: NetSpan, sink: TrackSink): void {
    const len = q.along - p.along, e = Math.min(0.25, EPS_M / len), h0 = this.seen(track, lerpNode(p, q, e)), h1 = this.seen(track, lerpNode(p, q, 1 - e))
    for (const c of [-GAUGE_HALF_M, GAUGE_HALF_M]) {
      let keep: [number, number][] = [[0, 1]]
      for (const a of h0) {
        const b = h1.find((h) => h.track === a.track)
        if (!b || Math.min(Math.abs(a.a), Math.abs(b.a)) > 3 || this.rank[a.track] > this.rank[track]) continue
        for (const o of [-GAUGE_HALF_M, GAUGE_HALF_M]) {
          const d0 = a.a + o - c, d1 = b.a + o - c
          const [t0, t1] = Math.abs(d1 - d0) < 1e-5 ? (Math.abs(d0) < RAIL_CLEAR_M ? [0, 1] : [2, 2]) : [(-RAIL_CLEAR_M - d0) / (d1 - d0), (RAIL_CLEAR_M - d0) / (d1 - d0)].sort((x, y) => x - y)
          if (t1 <= 0 || t0 >= 1) continue
          keep = keep.flatMap(([x, y]): [number, number][] => [[x, Math.min(y, t0)], [Math.max(x, t1), y]]).filter(([x, y]) => (y - x) * len > 0.02)
        }
      }
      for (const [x, y] of keep) emitTrackRails(x ? lerpNode(p, q, x) : p, y < 1 ? lerpNode(p, q, y) : q, sink, [c])
      if (!sink.coarse) for (const joint of this.tracks[track].joints ?? []) {
        const at = (joint.along - p.along) / len
        if (joint.rail * c > 0 && at >= 0 && at < 1 && keep.some(([x, y]) => (at - x) * len > JOINT_CLEAR_M && (y - at) * len > JOINT_CLEAR_M || (x === 0 && y === 1))) emitRailJoint(lerpNode(p, q, at), joint, sink)
      }
    }
  }
}

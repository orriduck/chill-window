import * as THREE from 'three/webgpu'
import { emitTurnoutHardware, switchGear, turnoutSteel } from '../stations/turnoutHardware'
import { trackJoints, type RailJoint } from './railJoints'
import { networkSwitches } from '../stations/trackSwitches'
import { countryAtS, getLegAtDistance } from './GlobalRailNetwork'
import type { PortlandRoute } from './boston/portland/route'
import { hasOverheadLine } from './electrification'
import { lineJoined, lineJoinsVersion } from './lineJoins'
import { setLineSwitches, type LineSwitch } from './lineSwitches'
import { APART_M, ONE_TRACK_M, SHARED_WAY_M, besideBranch, levelledAt, secondTrackAt, sharedWay } from './secondTrack'
import { terminusFoldNear, type TerminusFold } from './terminus'
import { BRIDGE_BED_Y } from './trackBedPattern'
import { isLongSleeper, sleeperGeometry } from './sleeperGeometry'
import { SLEEPER_POSE, writeSleeper } from './trackGeometry'
import { GUARD_RAIL_DROP_M, GUARD_RAIL_MIN_M, LONG_BRIDGE_M, guardOffset, guardRailsVersion, guardShapeAt, guardedBridges } from './guardRails'
import { TrackNetwork, lerpNode, type NetTrack } from './trackNetwork'
import { RAIL_FOOT_HALF_M, RAIL_HEAD_HALF_M, RAIL_HEIGHT_M, STEEL_GUARD, SleeperPoses, emitTrackRails, facesNormal, sleeperPitch, type TrackNode, type TrackSink } from './trackSection'
import { concreteSleeperWeightAtS, sleeperKindAtS, type SleeperKind } from './trackside/sleepers'
import { signalClearanceSitesInRange } from './ForestFraming'
import type { WorldSpline } from './WorldSpline'

/**
 * The running lines, laid by the track tool in pieces of `TILE_M`. A piece is laid once, at full detail, and lives in
 * the slots of one vertex buffer until the train is far away. Where two branches of the line part, one long piece holds
 * both, so they share their bed, their sleepers and the switches.
 */
export type LineLeg = 'west' | 'north' | null
type V3 = [number, number, number]
interface Strand { leg: LineLeg; from: number; to: number }
interface Tile { key: string; strands: Strand[]; fold?: TerminusFold; fork?: PortlandRoute; near: number; /** The train is past the fold. */ out?: boolean }
/** The branch of a folded line that the train does not use. */
interface Other { fold: TerminusFold; out: boolean }
export interface LinePiece { origin: V3; bed: Float32Array; rail: Float32Array; timber: Float32Array; concrete: Float32Array; switches: LineSwitch[] }
interface Laid extends LinePiece { tile: Tile; joins: string; pose: number[]; slots: [number[], number[]] }

export interface LineSource {
  spline: WorldSpline
  /** No track of the line lies here: a model holds it, or the line has ended. */
  outside(s: number): boolean
  secondElsewhere(s: number): boolean
}
export interface LineMaterials { bed: THREE.Material; rail: THREE.Material; timber: THREE.Material; concrete: THREE.Material }

export const TILE_M = 60
export const LINE_BACK_M = 960
export const LINE_AHEAD_M = 2_460
/** 3D sleepers stand along the whole train and past the distance where they fade out: this far from its middle, which lies `HALF_TRAIN_M` behind the lead. */
const SLEEPERS_M = 320
const HALF_TRAIN_M = 140
const MAX_SLEEPERS = 4_800
const MAX_PLAIN_SLEEPERS = 4_000
/** Plates and clips are smaller than a pixel past this from the middle of the train, for the cameras at both ends too. */
const FASTENINGS_M = 230
const STEP_M = 2
const END_M = 0.01
/** A centre line may leave its true place by this much between two nodes. */
const TRUE_M = 0.003
const NODE_GAP_M = 20
const BESIDE_M = 24
const TOE_Y = -0.55
const BRIDGE_TOE_Y = BRIDGE_BED_Y - 0.02
const BRIDGE = 0.42
const PARTED_M = 9
const PART_MAX_M = 1_500
/** The other branch of a folded line shows this far from the train. */
const BRANCH_M = 1_500
const BED_FLOATS = 9
export const RAIL_FLOATS = 7
const SLOT_QUADS = 96
const BED_SLOTS = 340
const RAIL_SLOTS = 640
const REANCHOR_M = 4_000
/** A guard rail keeps this far from a stop: the platform is shorter. */
const GUARD_STOP_M = 340
const MOVED_M = 0.002

const floorTile = (s: number): number => Math.floor(s / TILE_M) * TILE_M
const ceilTile = (s: number): number => Math.ceil(s / TILE_M) * TILE_M

interface Row { s: number; x: number; y: number; z: number; px: number; pz: number; cant: number; toe: number; second: number | null; up: number; flat: number; far: boolean }

/** The land follows the branch of the train, so the other branch takes that height up to the first distance from it, its own at the second, and is not drawn farther away. */
const LEVEL_WITH_M = [14, 24] as const

/** The signals of North America: its lines find their trains by the current in the rails. */
function circuitEnds(from: number, to: number, second: boolean): number[] {
  const country = countryAtS((from + to) / 2)
  if (country !== 'USA' && country !== 'Canada') return []
  return [...new Set(signalClearanceSitesInRange(from, to).filter((site) => site.track === (second ? 2 : 1) && site.s < to).map((site) => site.s + 0.4))]
}

/** The long rails of the line are welded; at the signals of a line with track circuits an insulated joint parts them. */
function lineJoints(kind: SleeperKind, from: number, to: number, second: boolean): RailJoint[] {
  const cuts = circuitEnds(from, to, second).flatMap((along) => ([-1, 1] as const).map((rail): RailJoint => ({ along, rail, kind: 'insulated' })))
  return [...trackJoints('welded', kind, from, to).filter((j) => cuts.every((c) => Math.abs(c.along - j.along) > 2)), ...cuts]
}

/** Lays the line over pieces of the route. It holds no scene objects, so a check can use it alone. */
export class LineLayer {
  constructor(private readonly source: LineSource) {}

  private onLeg<T>(leg: LineLeg, fn: () => T): T {
    const route = this.source.spline.portland
    return leg && route ? route.onLeg(leg, fn) : fn()
  }

  private row(s: number, fold?: number, other?: Other): Row {
    const p = this.source.spline.sampleLocal(s === fold ? s - 0.001 : s), across = Math.hypot(p.left.x, p.left.z)
    const t2 = this.source.secondElsewhere(s) ? null : secondTrackAt(this.source.spline, s)
    let second = t2 && t2.m
    const flat = [0, 1, 2, 3].reduce((m, k) => m | (lineJoined(s, k > 1, k % 2 === 1) ? 1 << k : 0), 0)
    let y = p.worldPos.y, far = false
    // The reflected stub and its continuation share the same ground. Starting
    // this only beyond the throat stepped the source down after TrackNetwork
    // had already joined it to the travelled branch, applying the fall twice.
    if (other && (s > other.fold.foldS) !== other.out) {
      const { spline } = this.source, way = sharedWay(spline, other.fold), b = besideBranch(spline, other.fold, s, p.worldPos.x, p.worldPos.z)
      if (levelledAt(other.fold)) {
        const t = Math.min(1, Math.max(0, (Math.abs(b.left) - LEVEL_WITH_M[0]) / (LEVEL_WITH_M[1] - LEVEL_WITH_M[0])))
        y = b.y + (y - b.y) * t * t * (3 - 2 * t)
        far = t === 1 && Math.abs(s - other.fold.foldS) > PART_MAX_M + other.fold.throatS - other.fold.foldS
      }
      // The other branch is the second track of the travelled one up to there. Past it only a survey knows the land under it.
      if (way && Math.abs(b.at - other.fold.foldS) >= way.from) {
        const off = -b.left - (secondTrackAt(spline, b.at)?.m ?? 0)
        far ||= way.level || off < APART_M
        if (second !== null && off - second < APART_M) second = null
      }
    }
    return { s, far, x: p.worldPos.x, y, z: p.worldPos.z, px: p.flatLeft.x, pz: p.flatLeft.z, cant: p.left.y / across, toe: p.viaductFactor > BRIDGE ? BRIDGE_TOE_Y : TOE_Y, second, up: t2?.up ?? 0, flat }
  }

  /** Rows of one strand, as few as keep the line in its true place; `keep` always stays. */
  private rows(from: number, to: number, keep: readonly number[], fold?: number, other?: Other): Row[] {
    const all: Row[] = []
    const shown = (r: Row) => (r.far ? 0 : r.second === null ? 1 : 2)
    const add = (r: Row) => {
      const p = all[all.length - 1]
      if (p && shown(p) !== shown(r)) {
        // A track that starts or ends between two rows does so in its true place: another track goes on there.
        let a = p, b = r
        while (b.s - a.s > END_M) { const m = this.row((a.s + b.s) / 2, fold, other); if (shown(m) === shown(p)) a = m; else b = m }
        if (a !== p) all.push(a)
        if (b !== r) all.push(b)
      }
      all.push(r)
    }
    const marks = [...new Set(keep.filter((s) => s > from + 1e-6 && s < to - 1e-6))].sort((a, b) => a - b)
    let mi = 0
    for (let s = from; s < to - 1e-6; s += STEP_M) {
      while (mi < marks.length && marks[mi] < s - 1e-6) add(this.row(marks[mi++], fold, other))
      if (mi < marks.length && Math.abs(marks[mi] - s) <= 1e-6) mi++
      add(this.row(s, fold, other))
    }
    while (mi < marks.length) add(this.row(marks[mi++], fold, other))
    add(this.row(to, fold, other))
    const out = [all[0]], hold = new Set(all.flatMap((r, k) => (keep.some((s) => Math.abs(s - r.s) <= 1e-6) ? [k] : [])))
    const bends = (a: number, b: number): boolean => {
      const p = all[a], q = all[b]
      for (let k = a + 1; k < b; k++) {
        const r = all[k], t = (r.s - p.s) / (q.s - p.s), off = (u: number, v: number, w: number, m = TRUE_M) => Math.abs(u + (v - u) * t - w) > m
        if (hold.has(k) || (r.second === null) !== (p.second === null) || (r.second === null) !== (q.second === null) || r.far !== p.far || r.far !== q.far || r.flat !== p.flat || r.flat !== q.flat || r.toe !== p.toe || r.toe !== q.toe
          || off(p.x, q.x, r.x) || off(p.y, q.y, r.y) || off(p.z, q.z, r.z) || off(p.cant, q.cant, r.cant, 5e-4) || off(p.second ?? 0, q.second ?? 0, r.second ?? 0) || off(p.up, q.up, r.up)) return true
      }
      return false
    }
    for (let a = 0; a < all.length - 1;) {
      let b = a + 1
      while (b + 1 < all.length && all[b + 1].s - all[a].s <= NODE_GAP_M && !bends(a, b + 1)) b++
      out.push(all[b])
      a = b
    }
    return out
  }

  /** The two tracks of a strand; a gap in one of them splits it. */
  private tracks(rows: readonly Row[], s0: number, origin: V3, elsewhere: (s: number, x: number, z: number) => boolean = () => false, firstAlone = -Infinity): (NetTrack & { s0: number; second: boolean })[] {
    const out: (NetTrack & { s0: number; second: boolean })[] = []
    for (const second of [false, true]) {
      let open: { r: Row; x: number; z: number }[] = []
      const close = () => {
        if (open.length > 1) {
          const at = open
          out.push({
            s0, second, anchored: true,
            flat: (along, left) => lineJoined(along + s0, second, left),
            nodes: at.map(({ r, x, z }, i): TrackNode => {
              const a = at[Math.max(0, i - 1)], b = at[Math.min(at.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1
              const own = second && Math.abs((b.r.second ?? 0) - (a.r.second ?? 0)) > 1e-4
              const y = second ? r.y + r.up : r.y
              return { x: x - origin[0], y: y - origin[1], z: z - origin[2], px: own ? (b.z - a.z) / l : r.px, pz: own ? -(b.x - a.x) / l : r.pz, along: r.s - s0, toeY: y + r.toe - origin[1], cant: r.cant }
            })
          })
        }
        open = []
      }
      for (const r of rows) {
        const lat = second ? r.second : 0
        if (lat === null || r.far || this.source.outside(r.s) || (second && r.s < firstAlone)) { close(); continue }
        const x = r.x - r.px * lat, z = r.z - r.pz * lat
        if (elsewhere(r.s, x, z)) { close(); continue }
        open.push({ r, x, z })
      }
      close()
    }
    return out
  }

  /** Metres from a point of the outbound branch to the nearest inbound track. */
  private inbound(fold: TerminusFold, s: number, x: number, z: number): number {
    const { left, at } = besideBranch(this.source.spline, fold, s, x, z), second = secondTrackAt(this.source.spline, at)
    return Math.min(Math.abs(left), second === null ? Infinity : Math.abs(left + second.m))
  }

  private readonly partedAt = new Map<string, number>()
  /** Route distance past which every track of the two branches has a bed of its own. */
  private parted(key: string, from: number, gap: (s: number) => number): number {
    let at = this.partedAt.get(key)
    if (at === undefined) {
      at = from
      for (let s = from; s < from + PART_MAX_M; s += 10) if (gap(s) < PARTED_M) at = s + 10
      this.partedAt.set(key, at = ceilTile(at))
    }
    return at
  }

  private foldTile(fold: TerminusFold): Tile {
    const { foldS, throatS } = fold, { spline } = this.source
    const end = this.parted(`fold${foldS}`, throatS, (s) => {
      const p = spline.sampleLocal(s), t2 = secondTrackAt(spline, s)?.m ?? 0
      return Math.min(...[0, t2].map((l) => this.inbound(fold, s, p.worldPos.x - p.flatLeft.x * l, p.worldPos.z - p.flatLeft.z * l)))
    })
    return { key: `fold${foldS}`, fold, near: 0, strands: [{ leg: null, from: floorTile(2 * foldS - end), to: ceilTile(foldS - 330) }, { leg: null, from: foldS + 340, to: end }] }
  }

  private forkTile(route: PortlandRoute): Tile {
    const { spline } = this.source, { forkS } = route
    const at = (leg: LineLeg, s: number) => this.onLeg(leg, () => spline.sampleWorldPosition(s, new THREE.Vector3()))
    const end = this.parted(`fork${forkS}`, forkS, (s) => at('north', s).distanceTo(at('west', s)) - 4)
    return { key: 'fork', fork: route, near: 0, strands: [{ leg: 'west', from: floorTile(forkS) - TILE_M, to: end }, { leg: 'north', from: forkS, to: end }] }
  }

  /** The pieces of the route from `from` to `to`; `other` also takes the leg that the train does not use. */
  tiles(from: number, to: number, at: number, other: boolean): Tile[] {
    const out = new Map<string, Tile>(), route = this.source.spline.portland ?? undefined
    const fold = this.source.spline.bostonDeparture ? null : terminusFoldNear((from + to) / 2, to - from), special: Tile[] = []
    if (fold) special.push(this.foldTile(fold))
    if (route && from - TILE_M < route.forkS && to > route.forkS - 4 * TILE_M) special.push(this.forkTile(route))
    const near = (s0: number, s1: number) => Math.max(0, s0 - at, at - s1)
    const add = (s: number, leg: LineLeg, far = near(s, s + TILE_M)) => {
      const held = special.find((t) => t.strands.some((k) => (!route || k.leg === leg || t.fork) && s + TILE_M > k.from + 1e-6 && s < k.to - 1e-6 && (!t.fold || s + TILE_M <= t.fold.foldS || s >= t.fold.throatS - TILE_M)))
      if (held) {
        const known = out.get(held.key)
        if (!known) out.set(held.key, { ...held, near: far })
        else known.near = Math.min(known.near, far)
        return
      }
      const strands = [{ leg, from: s, to: s + TILE_M }]
      if (fold) {
        if (s < fold.foldS && s + TILE_M > fold.foldS) strands[0].to = fold.foldS
        else if (s >= fold.foldS && s < fold.throatS) return
      }
      const key = `${leg ?? ''}${s}`, known = out.get(key)
      if (!known || known.near > far) out.set(key, { key, strands, near: far })
    }
    const leg = route?.leg ?? null
    for (let s = floorTile(from); s < to; s += TILE_M) {
      const forked = route && s >= route.forkS
      add(s, route ? (forked ? leg : 'west') : null)
      if (route && forked && other) add(s, leg === 'north' ? 'west' : 'north')
      // Beside the train the other branch of a folded line lies at the same distance from the fold.
      if (fold && near(s, s + TILE_M) < BRANCH_M && (!levelledAt(fold) || Math.abs(s - fold.foldS) < SHARED_WAY_M - 3 * TILE_M)) for (const m of [2 * fold.foldS - s, 2 * fold.foldS - s - TILE_M]) if ((m < fold.foldS) !== (s < fold.foldS)) add(floorTile(m), null, near(s, s + TILE_M))
    }
    return [...out.values()].map((t) => (fold ? { ...t, out: at > fold.foldS } : t))
  }

  /** Where the line lies at the ends of a piece. It moves when the route is laid out anew or a measured line arrives. */
  poseOf({ strands }: Tile): number[] {
    return strands.flatMap(({ leg, from, to }) => this.onLeg(leg, () => [from, to].flatMap((s) => { const p = this.source.spline.sampleWorldPosition(s, new THREE.Vector3()); return [p.x, p.y, p.z, this.source.secondElsewhere(s) ? 0 : secondTrackAt(this.source.spline, s)?.m ?? 0] })))
  }

  forget(): void { this.partedAt.clear(); this.guarded.clear() }

  /** Free stretches of each bridge. A bridge of 4 km is too long to search again for every piece. */
  private readonly guarded = new Map<string, [number, number][]>()
  forgetGuardRails(): void { this.guarded.clear() }

  /** Changes when another track joins or leaves the line here. */
  joinsOf({ strands }: Tile): string {
    return strands.map(({ leg, from, to }) => {
      let out = ''
      for (let s = from; s < to; s += STEP_M) for (let k = 0; k < 4; k++) if (lineJoined(s, k > 1, k % 2 === 1)) out += `${s - from}.${k},`
      return out + this.onLeg(leg, () => [false, true].map((second) => this.guardRuns(from, to, second).join()).join(';'))
    }).join('|')
  }

  /**
   * Guard rails of one track that touch a part of the route, from closed end to closed end. They stop before a platform, a
   * street on the level, a switch, and the place where the track itself ends.
   */
  private guardRuns(from: number, to: number, second: boolean): [number, number][] {
    const { spline } = this.source, route = spline.portland, mid = (from + to) / 2, reach = 64
    const { bridges, streets } = guardedBridges(from, to)
    if (route) bridges.push(...route.longBridges(from - reach, to + reach, LONG_BRIDGE_M))
    if (!bridges.length) return []
    const fold = spline.bostonDeparture ? null : terminusFoldNear(mid, PART_MAX_M), special = [...(fold ? this.foldTile(fold).strands : []), ...(route ? this.forkTile(route).strands : [])]
    const { leadM } = guardShapeAt(mid)
    // One pair goes on between two bridges that stand close together.
    const joined = bridges.sort((a, b) => a.from - b.from).reduce<typeof bridges>((out, b) => {
      const last = out[out.length - 1]
      if (last && b.from - last.to < 3 * leadM) last.to = Math.max(last.to, b.to)
      else out.push({ ...b })
      return out
    }, [])
    const free = (s: number): boolean => {
      const { leg, localS } = getLegAtDistance(s)
      return localS > GUARD_STOP_M && leg.lengthM - localS > GUARD_STOP_M && !streets.some((r) => s > r.from && s < r.to) && !route?.nearLevelCrossing(s)
        && !special.some((k) => s > k.from && s < k.to) && !this.source.outside(s) && !lineJoined(s, second, true) && !lineJoined(s, second, false)
        && (!second || (!this.source.secondElsewhere(s) && secondTrackAt(spline, s) !== null))
    }
    return joined.flatMap((b) => {
      const key = `${route?.leg ?? ''}${second}${b.from}:${b.to}`, known = this.guarded.get(key)
      if (known) return known
      const runs: [number, number][] = [], a = b.from - leadM, e = b.to + leadM, n = Math.ceil((e - a) / STEP_M)
      let open: number | null = null
      for (let i = 0; i <= n + 1; i++) {
        const s = a + ((e - a) * i) / n, ok = i <= n && free(s)
        if (ok) open ??= i
        else if (open !== null) {
          // Cut short, it ends one step before the obstacle.
          const p = a + ((e - a) * (open ? open + 1 : 0)) / n, q = i > n ? e : s - (2 * (e - a)) / n
          if (q - p >= GUARD_RAIL_MIN_M) runs.push([p, q])
          open = null
        }
      }
      this.guarded.set(key, runs)
      return runs
    }).filter(([p, q]) => q > from && p < to)
  }

  /** The guard rails of one track of a piece. */
  private layGuardRails(track: NetTrack & { s0: number; second: boolean }, { leg, from, to }: Strand, push: (v: V3[], n: V3[]) => void): void {
    const { nodes, s0 } = track, first = nodes[0].along + s0, last = nodes[nodes.length - 1].along + s0
    for (const [a, b] of this.onLeg(leg, () => this.guardRuns(from, to, track.second))) {
      const lo = Math.max(a, from, first), hi = Math.min(b, to, last), shape = guardShapeAt((a + b) / 2)
      if (hi - lo < END_M) continue
      const at = [...new Set([lo, hi, ...nodes.map((n) => n.along + s0), ...shape.nose.flatMap(([d]) => [a + d, b - d])])].filter((s) => s >= lo && s <= hi).sort((u, v) => u - v)
      let k = 1
      const poses = at.map((s) => {
        while (k < nodes.length - 1 && nodes[k].along + s0 < s) k++
        const p = nodes[k - 1], q = nodes[k]
        return { n: lerpNode(p, q, (s - s0 - p.along) / (q.along - p.along)), off: guardOffset(shape, Math.min(s - a, b - s)) }
      })
      for (const side of [-1, 1]) {
        const rail = poses.map(({ n, off }): TrackNode => ({ ...n, x: n.x + n.px * off * side, y: n.y + (n.cant ?? 0) * off * side - GUARD_RAIL_DROP_M, z: n.z + n.pz * off * side }))
        for (let i = 1; i < rail.length; i++) if (at[i] - at[i - 1] > 1e-3) emitTrackRails(rail[i - 1], rail[i], { quad: (_, v, n) => push(v, n) }, [0])
        for (const [n, way, closed] of [[rail[0], -1, lo === a], [rail[rail.length - 1], 1, hi === b]] as const) if (closed) {
          const out: V3 = [-n.pz * way, 0, n.px * way], point = (across: number, y: number): V3 => [n.x + n.px * across, n.y + y + across * (n.cant ?? 0), n.z + n.pz * across]
          for (const [half, y0, y1] of [[RAIL_HEAD_HALF_M, -RAIL_HEIGHT_M, 0], [RAIL_FOOT_HALF_M, -RAIL_HEIGHT_M, -0.15]]) push([point(-half, y0), point(half, y0), point(half, y1), point(-half, y1)], [out, out, out, out])
        }
      }
    }
  }

  /** The part of the other branch of a folded line that runs beside a piece. */
  private otherBranch(fold: TerminusFold, { from, to }: Strand): Strand | null {
    const [a, b] = [2 * fold.foldS - to, 2 * fold.foldS - from], out = a > fold.foldS ? a : from, { spline } = this.source
    const close = [out, out + TILE_M / 2, out + TILE_M].some((s) => { const p = spline.sampleLocal(s); return Math.abs(besideBranch(spline, fold, s, p.worldPos.x, p.worldPos.z).left) < BESIDE_M })
    return close ? { leg: null, from: floorTile(a - TILE_M), to: ceilTile(b + TILE_M) } : null
  }

  /** The tracks of a piece as a network; `own` tells which part of a track the piece draws. */
  network(tile: Tile): { net: TrackNetwork; origin: V3; own: (track: number, along: number) => boolean; sAt: (track: number, along: number) => number; second: (track: number) => boolean; drawn: readonly { track: NetTrack & { s0: number; second: boolean }; strand: Strand }[] } {
    const { fold, strands } = tile, near = fold ?? (this.source.spline.bostonDeparture ? null : terminusFoldNear(strands[0].from, SHARED_WAY_M)), foldS = near?.foldS
    const p = this.onLeg(strands[0].leg, () => this.source.spline.sampleWorldPosition(strands[0].from, new THREE.Vector3())), origin: V3 = [p.x, p.y, p.z]
    const other = near && tile.out !== undefined ? { fold: near, out: tile.out } : undefined
    const tracks: (NetTrack & { s0: number; second: boolean })[] = [], range: (Strand | null)[] = [], shared = (other && sharedWay(this.source.spline, other.fold)?.from) ?? Infinity
    const lay = (strand: Strand, branch: boolean, drawn: boolean) => {
      const { leg, from, to } = strand, s0 = floorTile(from)
      const hi = to === foldS ? to : to + BESIDE_M, lo = branch ? from : from - BESIDE_M
      this.onLeg(leg, () => {
        const rows = this.rows(lo, hi, [from, to], foldS, other)
        const made = branch && fold ? this.tracks(rows, s0, origin, (s, x, z) => s - fold.foldS < shared && this.inbound(fold, s, x, z) < ONE_TRACK_M, fold.throatS) : this.tracks(rows, s0, origin)
        const mid = (from + to) / 2, kind = sleeperKindAtS(mid)
        for (const t of made) {
          t.pitchM = sleeperPitch(kind)
          t.joints = lineJoints(kind, from, to, t.second).map((j) => ({ ...j, along: j.along - s0 }))
        }
        for (const t of made) { tracks.push({ ...t, rank: tracks.length }); range.push(drawn ? strand : null) }
      })
    }
    const beside = !fold && near && Math.abs(strands[0].from - near.foldS) > near.throatS - near.foldS ? this.otherBranch(near, strands[0]) : null
    if (beside && beside.from < near!.foldS) lay(beside, false, false)
    strands.forEach((strand, i) => lay(strand, i > 0, true))
    if (beside && beside.from >= near!.foldS) lay(beside, false, false)
    const net = new TrackNetwork(tracks)
    return { net, origin, own: (t, along) => { const k = range[t], s = along + tracks[t].s0; return k !== null && s >= k.from - 1e-6 && s < k.to - 1e-6 }, sAt: (t, along) => along + tracks[t].s0, second: (t) => tracks[t].second, drawn: tracks.flatMap((track, t) => { const strand = range[t]; return strand ? [{ track, strand }] : [] }) }
  }

  *lay(tile: Tile): Generator<void, LinePiece, void> {
    const { net, origin, own, sAt, second, drawn } = this.network(tile), switches: LineSwitch[] = []
    yield
    const bed: number[] = [], rail: number[] = [], timber = new SleeperPoses(), concrete = new SleeperPoses(), scrap = new SleeperPoses()
    let kind = 0
    const push = (part: string, v: V3[], n: V3[], uv: [number, number][]) => {
      const order = facesNormal(v[0], v[1], v[2], n[0]) ? [0, 1, 2, 3] : [0, 3, 2, 1]
      if (part === 'bed' || part === 'shoulder') for (const k of order) bed.push(...v[k], ...n[k], ...uv[k], kind)
      else for (const k of order) rail.push(...v[k], ...n[k], uv[k][0])
    }
    const sink: TrackSink = { quad: push }
    const at = (span: { track: number; p: TrackNode; q: TrackNode }): TrackSink | null => {
      const mid = (span.p.along + span.q.along) / 2
      if (!own(span.track, mid)) return null
      kind = concreteSleeperWeightAtS(sAt(span.track, mid)) > 0.5 ? 1 : 0
      return sink
    }
    yield* net.lay({ sink: at, rails: at, sleepers: (track, n) => (!own(track, n.along) ? scrap : concreteSleeperWeightAtS(sAt(track, n.along)) > 0.5 ? concrete : timber) })
    if (net.tracks.length > 1) for (const site of networkSwitches(net, (track, n) => own(track, n.along), (on) => { const s = sAt(on, 0); return switchGear(countryAtS(s), hasOverheadLine(s), true) })) {
      for (const [track, along] of [[site.on, site.onAlong], [site.track, site.trackAlong]]) if (!second(track)) switches.push({ s: sAt(track, along), side: site.branchSign })
      emitTurnoutHardware(site, { quad: (a, b, c, d, n, part) => { const steel = turnoutSteel(part, n[1]); push('railSide', [a, b, c, d] as V3[], [n, n, n, n] as V3[], [[steel, 0], [steel, 0], [steel, 0], [steel, 0]]) } })
      yield
    }
    if (!tile.fold && !tile.fork) for (const { track, strand } of drawn) {
      this.layGuardRails(track, strand, (v, n) => push('railSide', v, n, [[STEEL_GUARD, 0], [STEEL_GUARD, 0], [STEEL_GUARD, 0], [STEEL_GUARD, 0]]))
      yield
    }
    return { origin, bed: Float32Array.from(bed), rail: Float32Array.from(rail), timber: Float32Array.from(timber.data), concrete: Float32Array.from(concrete.data), switches }
  }
}

/** A buffer of quads in slots of equal size. An empty slot holds points only, so the index never changes. */
class QuadPool {
  readonly mesh: THREE.Mesh
  private readonly data: THREE.InterleavedBuffer
  private readonly free: number[]
  private readonly slotFloats: number

  constructor(name: string, material: THREE.Material, slots: number, private readonly floats: number, attributes: readonly (readonly [string, number, number])[]) {
    this.slotFloats = SLOT_QUADS * 4 * floats
    this.data = new THREE.InterleavedBuffer(new Float32Array(slots * this.slotFloats), floats)
    const index = new Uint32Array(slots * SLOT_QUADS * 6)
    for (let q = 0; q < slots * SLOT_QUADS; q++) index.set([4 * q, 4 * q + 1, 4 * q + 2, 4 * q, 4 * q + 2, 4 * q + 3], q * 6)
    this.free = Array.from({ length: slots }, (_, i) => slots - 1 - i)
    const geometry = new THREE.BufferGeometry()
    for (const [n, size, offset] of attributes) geometry.setAttribute(n, new THREE.InterleavedBufferAttribute(this.data, size, offset))
    geometry.setIndex(new THREE.BufferAttribute(index, 1))
    this.mesh = new THREE.Mesh(geometry, material)
    this.mesh.name = name
    this.mesh.frustumCulled = false
    this.mesh.receiveShadow = true
  }

  need(v: Float32Array): number { return Math.ceil(v.length / this.slotFloats) }
  room(slots: number): boolean { return this.free.length >= slots }
  take(slots: number): number[] { return this.free.splice(this.free.length - slots, slots) }

  write(slots: readonly number[], v: Float32Array, x: number, y: number, z: number): void {
    const out = this.data.array as Float32Array
    slots.forEach((slot, k) => {
      const o = slot * this.slotFloats, part = v.subarray(k * this.slotFloats, (k + 1) * this.slotFloats)
      out.fill(0, o, o + this.slotFloats)
      out.set(part, o)
      for (let i = o; i < o + part.length; i += this.floats) { out[i] += x; out[i + 1] += y; out[i + 2] += z }
      this.data.addUpdateRange(o, this.slotFloats)
    })
    this.data.needsUpdate = true
  }

  release(slots: readonly number[]): void {
    for (const slot of slots) {
      const o = slot * this.slotFloats
      ;(this.data.array as Float32Array).fill(0, o, o + this.slotFloats)
      this.data.addUpdateRange(o, this.slotFloats)
      this.free.push(slot)
    }
    this.data.needsUpdate = true
  }

  /** Sends the whole buffer. It must be a range too: a later write in the same frame would send only its own slot. */
  all(): void { this.data.clearUpdateRanges(); this.data.addUpdateRange(0, this.data.array.length); this.data.needsUpdate = true }
}

export class LineTracks {
  readonly group = new THREE.Group()
  readonly layer: LineLayer
  private readonly bed: QuadPool
  private readonly rail: QuadPool
  private readonly sleepers: { kind: SleeperKind; long: boolean; mesh: THREE.InstancedMesh }[]
  private readonly laid = new Map<string, Laid>()
  private want: Tile[] = []
  private work: { tile: Tile; joins: string; steps: Generator<void, LinePiece, void> } | null = null
  private joins = -1
  private version = -1
  private readonly anchor: V3 = [NaN, 0, NaN]
  private sleepersStale = false
  private middle: [number, number] = [0, 0]

  constructor(private readonly source: LineSource, mats: LineMaterials) {
    this.layer = new LineLayer(source)
    this.group.name = 'LineTracks'
    this.bed = new QuadPool('LineTrackBallast', mats.bed, BED_SLOTS, BED_FLOATS, [['position', 3, 0], ['normal', 3, 3], ['uv', 2, 6], ['aConcrete', 1, 8]])
    this.rail = new QuadPool('LineTrackRails', mats.rail, RAIL_SLOTS, RAIL_FLOATS, [['position', 3, 0], ['normal', 3, 3], ['aSteel', 1, 6]])
    const field = (name: string, kind: SleeperKind, long: boolean, material: THREE.Material) => {
      const mesh = new THREE.InstancedMesh(sleeperGeometry(kind, long), material, long ? MAX_PLAIN_SLEEPERS : MAX_SLEEPERS)
      mesh.name = name
      mesh.count = 0
      mesh.visible = false
      mesh.frustumCulled = false
      mesh.receiveShadow = true
      return mesh
    }
    this.sleepers = (['timber', 'concrete'] as const).flatMap((kind) => [false, true].map((long) => ({ kind, long, mesh: field(`LineTrackSleepers_${kind}${long ? '_long' : ''}`, kind, long, mats[kind]) })))
    this.group.add(this.bed.mesh, this.rail.mesh, ...this.sleepers.map(({ mesh }) => mesh))
  }

  /** Sets the part of the route that needs its tracks. `other`: the leg that the train does not use shows too. */
  moveTo(s: number, other: boolean, heading: 1 | -1 = 1): void {
    const version = this.source.spline.getRebaseVersion()
    if (version !== this.version) {
      this.version = version
      this.layer.forget()
      this.dropAll()
      this.anchor[0] = NaN
    }
    this.layer.forgetGuardRails()
    this.want = this.layer.tiles(s - (heading > 0 ? LINE_BACK_M : LINE_AHEAD_M), s + (heading > 0 ? LINE_AHEAD_M : LINE_BACK_M), s, other).sort((a, b) => a.near - b.near)
    const keys = new Map(this.want.map((t) => [t.key, t]))
    for (const [key, piece] of this.laid) {
      const tile = keys.get(key)
      if (!tile) { this.drop(key, piece); continue }
      const turned = piece.tile.out !== tile.out
      piece.tile = tile
      if (turned || this.layer.poseOf(tile).some((v, i) => Math.abs(v - piece.pose[i]) > MOVED_M)) { piece.joins = 'stale'; this.work = null }
    }
    const mid = this.source.spline.sampleWorldPosition(s - HALF_TRAIN_M, new THREE.Vector3())
    this.middle = [mid.x, mid.z]
    this.sleepersStale = true
    this.settle()
  }

  private drop(key: string, piece: Laid): void {
    this.bed.release(piece.slots[0])
    this.rail.release(piece.slots[1])
    this.laid.delete(key)
    setLineSwitches(`line:${key}`, null)
  }

  /** Lays the pieces that are missing, for about `budgetMs`. */
  step(budgetMs: number): void {
    this.place()
    const joins = lineJoinsVersion() + guardRailsVersion()
    if (this.joins !== joins) {
      this.joins = joins
      this.layer.forgetGuardRails()
      for (const piece of this.laid.values()) if (piece.joins !== this.layer.joinsOf(piece.tile)) piece.joins = 'stale'
      this.work = null
    }
    const end = performance.now() + budgetMs
    do {
      if (!this.work) {
        const tile = this.want.find((t) => { const p = this.laid.get(t.key); return !p || p.joins === 'stale' })
        if (!tile) break
        this.work = { tile, joins: this.layer.joinsOf(tile), steps: this.layer.lay(tile) }
      }
      const done = this.work.steps.next()
      if (!done.done) continue
      this.take(this.work.tile, this.work.joins, done.value)
      this.work = null
    } while (performance.now() < end)
    this.settle()
  }

  finish(): void { this.step(Infinity) }

  get pending(): boolean {
    return this.work !== null || this.want.some((t) => { const p = this.laid.get(t.key); return !p || p.joins === 'stale' })
  }

  dropAll(): void {
    for (const [key, piece] of this.laid) this.drop(key, piece)
    this.work = null
    this.want = []
  }

  private take(tile: Tile, joins: string, piece: LinePiece): void {
    const old = this.laid.get(tile.key), need = [this.bed.need(piece.bed), this.rail.need(piece.rail)]
    if (old) this.drop(tile.key, old)
    if (!this.want.some((t) => t.key === tile.key)) return
    if (!this.bed.room(need[0]) || !this.rail.room(need[1])) {
      console.error(`No room for the tracks of ${tile.key}`)
      this.want = this.want.filter((t) => t.key !== tile.key)
      return
    }
    if (!(Math.hypot(piece.origin[0] - this.anchor[0], piece.origin[2] - this.anchor[2]) < REANCHOR_M)) this.reanchor(piece.origin)
    const laid: Laid = { ...piece, tile, joins, pose: this.layer.poseOf(tile), slots: [this.bed.take(need[0]), this.rail.take(need[1])] }
    this.laid.set(tile.key, laid)
    setLineSwitches(`line:${tile.key}`, piece.switches)
    this.put(laid)
    if (tile.near < 2 * SLEEPERS_M) this.sleepersStale = true
  }

  private put({ slots, bed, rail, origin: [x, y, z] }: Laid): void {
    const [ax, ay, az] = this.anchor
    this.bed.write(slots[0], bed, x - ax, y - ay, z - az)
    this.rail.write(slots[1], rail, x - ax, y - ay, z - az)
  }

  private reanchor([x, , z]: V3): void {
    this.anchor[0] = x
    this.anchor[2] = z
    for (const piece of this.laid.values()) this.put(piece)
    this.bed.all()
    this.rail.all()
    this.sleepersStale = true
    this.place()
  }

  /** Puts the tracks at their place in the scene after its origin has moved. */
  place(): void {
    if (Number.isNaN(this.anchor[0])) return
    const { x, z } = this.source.spline.originOffset
    this.group.position.set(this.anchor[0] - x, 0, this.anchor[2] - z)
  }

  private settle(): void {
    if (!this.sleepersStale) return
    this.sleepersStale = false
    const near = [...this.laid.values()].filter((p) => p.tile.near < 2 * SLEEPERS_M), reach = SLEEPERS_M ** 2
    for (const { mesh, kind, long } of this.sleepers) {
      const out = mesh.instanceMatrix.array as Float32Array
      const most = long ? MAX_PLAIN_SLEEPERS : MAX_SLEEPERS
      let n = 0
      for (const p of near) {
        const dx = p.origin[0] - this.middle[0], dz = p.origin[2] - this.middle[1], src = p[kind]
        for (let o = 0; o < src.length && n < most; o += SLEEPER_POSE) {
          const away = (src[o] + dx) ** 2 + (src[o + 2] + dz) ** 2
          if (away > reach || (away > FASTENINGS_M ** 2 || isLongSleeper(src, o)) !== long) continue
          writeSleeper(src, o, out, n++ * 16, p.origin[0] - this.anchor[0], p.origin[1] - this.anchor[1], p.origin[2] - this.anchor[2])
        }
      }
      mesh.count = n
      mesh.visible = n > 0
      if (n) mesh.instanceMatrix.needsUpdate = true
    }
  }

  dispose(): void {
    this.dropAll()
    for (const { mesh } of [this.bed, this.rail]) mesh.geometry.dispose()
    for (const { mesh } of this.sleepers) mesh.dispose()
  }
}

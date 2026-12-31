import { SLEEPER_HALF_LENGTH_M, SLEEPER_WIDTH_M } from './trackSection'
import { SleeperPoses, type TrackNode, type TrackSink } from './trackSection'
import type { TrackNetwork } from './trackNetwork'

export interface TrackReport {
  /** Places [x, z] where two sleepers cross. */
  crossedSleepers: [number, number][]
  /** Places where two beds meet at different heights: [x, z, step in metres]. */
  steps: [number, number, number][]
  /** Places between the sleeper ends of a track without a bed. */
  holes: [number, number][]
  /** Places where a bed stands up to the rail heads of a track: [x, z, height]. */
  bedOverRail: [number, number, number][]
  sleepers: number
  triangles: number
}

const CELL_M = 4
const STEP_M = 0.05
/** Stones from here up reach the head of the rail; a buried sleeper of a siding is not a fault. */
const COVERED_Y = -0.08
const key = (x: number, z: number): string => `${Math.floor(x / CELL_M)},${Math.floor(z / CELL_M)}`

/** Lays the tracks of a network and measures the result; `every` thins out the points along the tracks, `look` limits them to the nodes that count. */
export function auditTrackNetwork(net: TrackNetwork, every = 1, look: (n: TrackNode) => boolean = () => true): TrackReport {
  const poses = new SleeperPoses(), tris: number[][] = [], cells = new Map<string, number[]>()
  const sink: TrackSink = {
    quad(_, v) {
      for (const [a, b, c] of [[0, 1, 2], [0, 2, 3]]) {
        const t = [...v[a], ...v[b], ...v[c]], id = tris.push(t) - 1, xs = [t[0], t[3], t[6]], zs = [t[2], t[5], t[8]]
        for (let i = Math.floor(Math.min(...xs) / CELL_M); i <= Math.floor(Math.max(...xs) / CELL_M); i++) for (let j = Math.floor(Math.min(...zs) / CELL_M); j <= Math.floor(Math.max(...zs) / CELL_M); j++) {
          const k = `${i},${j}`, list = cells.get(k)
          if (list) list.push(id)
          else cells.set(k, [id])
        }
      }
    }
  }
  for (const _ of net.lay({ sink: () => sink, sleepers: () => poses })) void _
  const report: TrackReport = { crossedSleepers: [], steps: [], holes: [], bedOverRail: [], sleepers: poses.count, triangles: tris.length }
  const heights = (x: number, z: number, y: number): number[] => (cells.get(key(x, z)) ?? []).flatMap((id) => {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = tris[id], d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz)
    if (Math.abs(d) < 1e-7) return []
    const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d
    const h = u * ay + v * by + (1 - u - v) * cy
    return u < -1e-4 || v < -1e-4 || u + v > 1 + 1e-4 || Math.abs(h - y) > 1.5 ? [] : [h]
  })
  net.tracks.forEach((t, track) => {
    if (t.fixed) return
    for (let i = 1; i < t.nodes.length; i += every) {
      const p = t.nodes[i - 1], q = t.nodes[i]
      if (!look(p)) continue
      for (let s = 0.07; s < 1; s += 0.31) {
        const n = { ...p, x: p.x + (q.x - p.x) * s, y: p.y + (q.y - p.y) * s, z: p.z + (q.z - p.z) * s }, others = net.hits(track, n)
        for (const a of [-1.23, -0.71, 0.03, 0.71, 1.23]) {
          const x = n.x + n.px * a, z = n.z + n.pz * a, h = heights(x, z, n.y)
          const covered = others.some((o) => net.tracks[o.track].fixed && Math.abs(o.a - a) < 3)
          if (!h.length) { if (!covered) report.holes.push([x, z]); continue }
          const lo = Math.min(...h), hi = Math.max(...h)
          if (hi - lo > STEP_M) report.steps.push([x, z, hi - lo])
          if (hi > n.y + a * (n.cant ?? 0) + COVERED_Y && Math.abs(a) < 1) report.bedOverRail.push([x, z, hi - n.y])
        }
      }
    }
  })
  const rows = new Map<string, number[]>(), d = poses.data, reach = 2
  for (let k = 0; k < poses.count; k++) { const at = key(d[k * 8], d[k * 8 + 2]), list = rows.get(at); if (list) list.push(k); else rows.set(at, [k]) }
  const box = (k: number) => ({ x: d[k * 8], y: d[k * 8 + 1], z: d[k * 8 + 2], fx: d[k * 8 + 3], fz: d[k * 8 + 4], half: d[k * 8 + 5] * SLEEPER_HALF_LENGTH_M })
  const apart = (a: ReturnType<typeof box>, b: ReturnType<typeof box>): boolean => {
    const dx = b.x - a.x, dz = b.z - a.z, w = SLEEPER_WIDTH_M / 2 - 0.005
    const extent = (o: typeof a, ux: number, uz: number) => Math.abs(o.fz * ux - o.fx * uz) * (o.half - 0.01) + Math.abs(o.fx * ux + o.fz * uz) * w
    return [[a.fx, a.fz], [a.fz, -a.fx], [b.fx, b.fz], [b.fz, -b.fx]].some(([ux, uz]) => Math.abs(dx * ux + dz * uz) > extent(a, ux, uz) + extent(b, ux, uz))
  }
  for (let k = 0; k < poses.count; k++) {
    const a = box(k), ci = Math.floor(a.x / CELL_M), cj = Math.floor(a.z / CELL_M)
    for (let i = ci - reach; i <= ci + reach; i++) for (let j = cj - reach; j <= cj + reach; j++) for (const m of rows.get(`${i},${j}`) ?? []) {
      if (m <= k) continue
      const b = box(m)
      if (Math.abs(a.y - b.y) < 0.2 && !apart(a, b)) report.crossedSleepers.push([(a.x + b.x) / 2, (a.z + b.z) / 2])
    }
  }
  return report
}

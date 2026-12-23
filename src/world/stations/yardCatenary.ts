import * as THREE from 'three/webgpu'
import { type Acc, type KitExclusion, type KitPlacer, SURF_PLAIN, box } from './StationKitGeometry'
import { type KitTrackGraph, RAIL_STACK_M, gameTracksAt } from './kitTrackGraph'

/**
 * Overhead line of a wide yard, laid out from the tracks themselves. Every second portal position of the open line
 * gets one straight row across the yard: masts stand in the gaps between tracks, a ladder beam joins them and a drop
 * tube with a steady arm holds the wire over each track. The double-track portals of the open line give way there.
 */
export const YARD_ROW_PITCH_M = 60
/** The open line's portals stand at route metres 15 and 45 of every 60. */
const PORTAL_PHASE_M = 15
const PORTAL_PITCH_M = 30
/** Rows reach this far from the game line; beyond it the yard is too far for beams to matter. */
const ROW_HALF_M = 110
const MIN_TRACKS = 3
const CLUSTER_GAP_M = 12
/** A mast needs this gap between two track centres. */
const MAST_GAP_M = 5.6
const MAX_SPAN_M = 36
const MAST_CLEAR_M = 2.9
const MIN_PARALLEL = 0.85
const BEAM_LOW_M = 7.15
const BEAM_HIGH_M = 8.05
const MAST_TOP_M = 8.7
const CONTACT_M = 5.65
const MESSENGER_M = 6.95
const SAG_M = 0.75
const LADDER_STEP_M = 1.6
const WIRE_STEP_M = 14
const STEEL: [number, number, number] = [0.33, 0.35, 0.36]
const FOOTING: [number, number, number] = [0.52, 0.51, 0.49]
const INSULATOR: [number, number, number] = [0.36, 0.2, 0.14]

export interface YardWires {
  pos: number[]
  tan: number[]
  side: number[]
  idx: number[]
}

export const newYardWires = (): YardWires => ({ pos: [], tan: [], side: [], idx: [] })

export function yardWireGeometry(w: YardWires): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(w.pos, 3))
  g.setAttribute('aWireTangent', new THREE.Float32BufferAttribute(w.tan, 3))
  g.setAttribute('aWireSide', new THREE.Float32BufferAttribute(w.side, 1))
  g.setIndex(w.idx)
  g.computeBoundingSphere()
  g.computeBoundingBox()
  return g
}

function wire(w: YardWires, a: readonly number[], b: readonly number[]): void {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const len = Math.hypot(d[0], d[1], d[2])
  if (len < 0.01) return
  const i = w.side.length
  for (const side of [-1, 1]) {
    for (const p of [a, b]) {
      w.pos.push(p[0], p[1], p[2])
      w.tan.push(d[0] / len, d[1] / len, d[2] / len)
      w.side.push(side)
    }
  }
  w.idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2)
}

/** Mast offsets for one group of tracks (sorted offsets): both ends, and gaps between them so no span is too long. */
export function mastOffsets(tracks: readonly number[]): number[] {
  const last = tracks[tracks.length - 1] + MAST_CLEAR_M
  const out = [tracks[0] - MAST_CLEAR_M]
  const gaps: number[] = []
  for (let i = 1; i < tracks.length; i++) if (tracks[i] - tracks[i - 1] >= MAST_GAP_M) gaps.push((tracks[i] + tracks[i - 1]) / 2)
  while (last - out[out.length - 1] > MAX_SPAN_M) {
    const from = out[out.length - 1]
    const next = gaps.filter((g) => g > from + 4 && g - from <= MAX_SPAN_M).pop() ?? gaps.find((g) => g > from + 4)
    if (next === undefined) break
    out.push(next)
  }
  out.push(last)
  return out
}

interface Crossing {
  l: number
  y: number
  own: boolean
}

export function* buildYardCatenary(graph: KitTrackGraph, placer: KitPlacer, ex: KitExclusion, steel: Acc, wires: YardWires, portals: Set<number>): Generator<void, void, void> {
  if (!placer.rows) return
  const cellM = 40
  const cells = new Map<string, [number, number][]>()
  graph.runs.forEach((run, r) => {
    for (let i = 1; i < run.pts.length; i++) {
      const key = `${Math.floor(run.pts[i].x / cellM)},${Math.floor(run.pts[i].z / cellM)}`
      const list = cells.get(key)
      if (list) list.push([r, i])
      else cells.set(key, [[r, i]])
    }
  })
  yield
  const solid = (ga: number) => ex.ballast.some((b) => !b.shared && ga > b.along0 && ga < b.along1)
  const standing: { x: number; z: number }[] = []
  for (const row of placer.rows(PORTAL_PHASE_M, YARD_ROW_PITCH_M)) {
    yield
    const [ga, off] = placer.track(row.x, row.z)
    if (row.branch === 0 && solid(ga)) continue
    // Where a departure branch still shares the yard with the arrival line, the arrival rows already span it.
    if (row.branch > 0 && (solid(ga) || Math.abs(off) > 0.5 || standing.some((q) => Math.hypot(q.x - row.x, q.z - row.z) < YARD_ROW_PITCH_M * 0.75))) continue
    const seen = new Set<string>()
    const hits: Crossing[] = gameTracksAt(ex, row.branch === 0 ? ga : -Infinity).map((l) => ({ l, y: row.railY, own: true }))
    if (row.branch > 0) for (const r of ex.rails) if (r.along0 === -Infinity) hits.push({ l: r.left, y: row.railY, own: true })
    for (let d = -ROW_HALF_M; d <= ROW_HALF_M; d += cellM / 2) {
      const cx = Math.floor((row.x + row.lx * d) / cellM), cz = Math.floor((row.z + row.lz * d) / cellM)
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const key = `${cx + i},${cz + j}`
        if (seen.has(key)) continue
        seen.add(key)
        for (const [r, k] of cells.get(key) ?? []) {
          const a = graph.runs[r].pts[k - 1], b = graph.runs[r].pts[k]
          // Along-line coordinate of both ends: the segment crosses the row where it changes sign.
          const ta = (a.x - row.x) * row.lz - (a.z - row.z) * row.lx, tb = (b.x - row.x) * row.lz - (b.z - row.z) * row.lx
          if (ta > 0 === tb > 0) continue
          const t = ta / (ta - tb)
          if (Math.abs(tb - ta) / (Math.hypot(b.x - a.x, b.z - a.z) || 1) < MIN_PARALLEL) continue
          const l = (a.x + (b.x - a.x) * t - row.x) * row.lx + (a.z + (b.z - a.z) * t - row.z) * row.lz
          if (Math.abs(l) <= ROW_HALF_M) hits.push({ l, y: a.y + (b.y - a.y) * t + RAIL_STACK_M, own: false })
        }
      }
    }
    hits.sort((p, q) => p.l - q.l)
    for (let i = 0; i < hits.length; ) {
      let j = i
      while (j + 1 < hits.length && hits[j + 1].l - hits[j].l <= CLUSTER_GAP_M) j++
      const group = hits.slice(i, j + 1)
      i = j + 1
      if (group.length < MIN_TRACKS || group[group.length - 1].l - group[0].l < 7) continue
      emitRow(steel, row, group)
      if (group.some((h) => h.own)) standing.push({ x: row.x, z: row.z })
    }
  }
  if (standing.length === 0) return
  for (const p of placer.rows(PORTAL_PHASE_M, PORTAL_PITCH_M)) if (standing.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < YARD_ROW_PITCH_M * 0.75)) portals.add(Math.round(p.s))
  yield

  for (const run of graph.runs) {
    yield
    let from = run.pts[0]
    for (let k = 1; k < run.pts.length; k++) {
      const to = run.pts[k]
      if (to.along - from.along < WIRE_STEP_M && k < run.pts.length - 1) continue
      const a = from, b = to
      from = to
      if (Math.abs(a.gl) > ROW_HALF_M || !standing.some((q) => Math.hypot(q.x - a.x, q.z - a.z) < ROW_HALF_M)) continue
      const messenger = (ga: number) => {
        const u = ((((ga - PORTAL_PHASE_M) % YARD_ROW_PITCH_M) + YARD_ROW_PITCH_M) % YARD_ROW_PITCH_M) / (YARD_ROW_PITCH_M / 2) - 1
        return MESSENGER_M - SAG_M * (1 - u * u)
      }
      wire(wires, [a.x, a.y + RAIL_STACK_M + CONTACT_M, a.z], [b.x, b.y + RAIL_STACK_M + CONTACT_M, b.z])
      wire(wires, [a.x, a.y + RAIL_STACK_M + messenger(a.ga), a.z], [b.x, b.y + RAIL_STACK_M + messenger(b.ga), b.z])
    }
  }
}

function emitRow(acc: Acc, row: { x: number; z: number; lx: number; lz: number }, group: readonly Crossing[]): void {
  const { lx, lz } = row
  const at = (l: number): [number, number] => [row.x + lx * l, row.z + lz * l]
  const y = group.reduce((s, h) => s + h.y, 0) / group.length
  const masts = mastOffsets(group.map((h) => h.l))
  for (const m of masts) {
    const [x, z] = at(m)
    for (const side of [-0.13, 0.13]) box(acc, x + lx * side, z + lz * side, lx, lz, 0.03, 0.14, y - 0.6, y + MAST_TOP_M, STEEL, SURF_PLAIN)
    box(acc, x, z, lx, lz, 0.11, 0.02, y - 0.6, y + MAST_TOP_M, STEEL, SURF_PLAIN)
    box(acc, x, z, lx, lz, 0.45, 0.45, y - 1.2, y - 0.05, FOOTING, SURF_PLAIN)
  }
  for (let i = 1; i < masts.length; i++) {
    const mid = (masts[i] + masts[i - 1]) / 2, half = (masts[i] - masts[i - 1]) / 2
    const [x, z] = at(mid)
    box(acc, x, z, lx, lz, half, 0.09, y + BEAM_LOW_M, y + BEAM_LOW_M + 0.12, STEEL, SURF_PLAIN)
    box(acc, x, z, lx, lz, half, 0.09, y + BEAM_HIGH_M - 0.12, y + BEAM_HIGH_M, STEEL, SURF_PLAIN)
    const n = Math.max(2, Math.round((half * 2) / LADDER_STEP_M))
    for (let k = 1; k < n; k++) {
      const [px, pz] = at(mid - half + (half * 2 * k) / n)
      box(acc, px, pz, lx, lz, 0.05, 0.05, y + BEAM_LOW_M + 0.12, y + BEAM_HIGH_M - 0.12, STEEL, SURF_PLAIN)
    }
  }
  let prev = -Infinity
  for (const h of group) {
    // Two tracks that meet at a switch share one support.
    if (h.l - prev < 1.2) continue
    prev = h.l
    const [tx, tz] = at(h.l + 0.75)
    box(acc, tx, tz, lx, lz, 0.035, 0.035, h.y + CONTACT_M + 0.18, y + BEAM_LOW_M, STEEL, SURF_PLAIN)
    const [ax, az] = at(h.l + 0.38)
    box(acc, ax, az, lx, lz, 0.38, 0.02, h.y + CONTACT_M + 0.2, h.y + CONTACT_M + 0.24, STEEL, SURF_PLAIN)
    const [ix, iz] = at(h.l)
    box(acc, ix, iz, lx, lz, 0.06, 0.06, h.y + MESSENGER_M, y + BEAM_LOW_M, INSULATOR, SURF_PLAIN)
  }
}

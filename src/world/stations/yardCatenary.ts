import * as THREE from 'three/webgpu'
import { type Acc, type KitExclusion, type KitPlacer, SURF_PLAIN, box } from './StationKitGeometry'
import { DOUBLE_TRACK_SPACING_M } from '../GlobalRailNetwork'
import { besideTrackRows } from './stationKits'
import { type KitLineRow, type KitTrackGraph, RAIL_STACK_M, gameTracksAt } from './kitTrackGraph'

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
/** Neighbouring tracks with a wall or a bank between them have masts of their own. */
const LEVEL_GAP_M = 1.6
const GAME_LINE_PITCH_M = 10
/** From this height difference the other leg of a terminus is no longer one of the game tracks of the row. */
const OTHER_LEG_M = 0.3
/** A mast keeps this far from every track of the row, also from those of another level. */
const MAST_TRACK_M = 2.2
const MAST_SHIFT_M = 14
/** Footings on the roof of a bore stay above this height over its rail. */
const ROOF_FOOT_M = 6.4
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

interface EmittedSpan {
  x: number
  z: number
  lx: number
  lz: number
  lMin: number
  lMax: number
  y: number
}

const MAX_SPAN_SUPPORT_M = YARD_ROW_PITCH_M * 1.15

export function* buildYardCatenary(graph: KitTrackGraph, placer: KitPlacer, ex: KitExclusion, steel: Acc, wires: YardWires, portals: Set<number>, beside?: Map<number, number[]>, extraBesideRuns?: readonly (readonly { x: number; z: number }[])[], overpass?: (x: number, z: number, y: number) => boolean, electric = true): Generator<void, void, void> {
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
  const besideRuns: readonly { pts: readonly { x: number; z: number }[] }[] = extraBesideRuns?.length
    ? [...graph.runs, ...extraBesideRuns.map((pts) => ({ pts }))]
    : graph.runs
  const besideCells = besideRuns === graph.runs ? cells : new Map<string, [number, number][]>()
  if (besideCells !== cells) {
    besideRuns.forEach((run, r) => {
      for (let i = 1; i < run.pts.length; i++) {
        const key = `${Math.floor(run.pts[i].x / cellM)},${Math.floor(run.pts[i].z / cellM)}`
        const list = besideCells.get(key)
        if (list) list.push([r, i])
        else besideCells.set(key, [[r, i]])
      }
    })
  }
  yield
  if (beside) {
    let n = 0
    for (const row of placer.rows(0, besideTrackRows.stepM)) {
      if (++n % 40 === 0) yield
      const cx = Math.floor(row.x / cellM), cz = Math.floor(row.z / cellM), at: number[] = []
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [r, k] of besideCells.get(`${cx + i},${cz + j}`) ?? []) {
        const a = besideRuns[r].pts[k - 1], b = besideRuns[r].pts[k]
        const ta = (a.x - row.x) * row.lz - (a.z - row.z) * row.lx, tb = (b.x - row.x) * row.lz - (b.z - row.z) * row.lx
        if (ta > 0 === tb > 0) continue
        const t = ta / (ta - tb), l = (a.x + (b.x - a.x) * t - row.x) * row.lx + (a.z + (b.z - a.z) * t - row.z) * row.lz
        if (Math.abs(l) <= besideTrackRows.reachM + 2) at.push(-l)
      }
      if (at.length) beside.set(Math.round(row.s / besideTrackRows.stepM), at)
    }
    yield
  }
  if (!electric) return
  const solid = (ga: number) => ex.ballast.some((b) => !b.shared && ga > b.along0 && ga < b.along1)
  const standing: { x: number; z: number }[] = []
  const spans: EmittedSpan[] = []
  const gameLines = new Map<number, KitLineRow[]>()
  for (const p of placer.rows(0, GAME_LINE_PITCH_M)) gameLines.set(p.branch, [...(gameLines.get(p.branch) ?? []), p])
  yield
  for (const row of placer.rows(PORTAL_PHASE_M, YARD_ROW_PITCH_M)) {
    yield
    const [ga, off] = placer.track(row.x, row.z)
    if (row.branch === 0 && solid(ga)) continue
    // Where a departure branch still shares the yard with the arrival line, the arrival rows already span it.
    if (row.branch > 0 && (solid(ga) || (Math.abs(off) > 0.5 && !placer.surveyed?.(row.x, row.z)) || standing.some((q) => Math.hypot(q.x - row.x, q.z - row.z) < YARD_ROW_PITCH_M * 0.75))) continue
    const seen = new Set<string>()
    const hits: Crossing[] = gameTracksAt(ex, row.branch === 0 ? ga : -Infinity).map((l) => ({ l, y: row.railY, own: true }))
    if (row.branch === 0 && row.secondTrackM && row.secondTrackM > 0) {
      const t2l = -row.secondTrackM
      const t2y = row.railY + (row.secondUpM ?? 0)
      if (!hits.some((h) => Math.abs(h.l - t2l) < 0.25 && Math.abs(h.y - t2y) < OTHER_LEG_M)) hits.push({ l: t2l, y: t2y, own: true })
    }
    if (row.branch > 0) for (const r of ex.rails) if (r.along0 === -Infinity) hits.push({ l: r.left === 0 ? 0 : -(row.secondTrackM ?? -r.left), y: row.railY, own: true })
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
    // The other leg of a reversing station can pass here at a height of its own.
    for (const [branch, line] of gameLines) {
      if (branch === row.branch) continue
      for (let k = 1; k < line.length; k++) {
        const a = line[k - 1], b = line[k]
        if (Math.abs(a.x - row.x) > ROW_HALF_M * 2 || Math.abs(a.z - row.z) > ROW_HALF_M * 2 || b.s - a.s > GAME_LINE_PITCH_M * 1.5) continue
        const ta = (a.x - row.x) * row.lz - (a.z - row.z) * row.lx, tb = (b.x - row.x) * row.lz - (b.z - row.z) * row.lx
        if (ta > 0 === tb > 0) continue
        const t = ta / (ta - tb), y = a.railY + (b.railY - a.railY) * t
        const l = (a.x + (b.x - a.x) * t - row.x) * row.lx + (a.z + (b.z - a.z) * t - row.z) * row.lz
        if (Math.abs(l) <= ROW_HALF_M && Math.abs(y - row.railY) >= OTHER_LEG_M) for (const side of [0, a.lx * row.lx + a.lz * row.lz > 0 ? -DOUBLE_TRACK_SPACING_M : DOUBLE_TRACK_SPACING_M]) hits.push({ l: l + side, y, own: false })
      }
    }
    const cover = row.branch > 0 && placer.surveyed?.(row.x, row.z)?.cover
    if (cover) hits.splice(0, hits.length, ...hits.filter((h) => !h.own))
    hits.sort((p, q) => p.l - q.l)
    for (let i = 0; i < hits.length; ) {
      let j = i
      while (j + 1 < hits.length && hits[j + 1].l - hits[j].l <= CLUSTER_GAP_M && Math.abs(hits[j + 1].y - hits[j].y) < LEVEL_GAP_M) j++
      const group = hits.slice(i, j + 1)
      i = j + 1
      if (group.length < MIN_TRACKS || group[group.length - 1].l - group[0].l < 7) continue
      const span = emitRow(steel, row, group, hits, placer, overpass)
      if (!span) continue
      spans.push(span)
      if (group.some((h) => h.own)) standing.push({ x: row.x, z: row.z })
    }
  }
  if (standing.length === 0) return
  for (const p of placer.rows(PORTAL_PHASE_M, PORTAL_PITCH_M)) if (standing.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < YARD_ROW_PITCH_M * 0.75)) portals.add(Math.round(p.s))
  yield

  const isSupported = (x: number, y: number, z: number): boolean => {
    let back = false
    let ahead = false
    for (const s of spans) {
      if (Math.abs(y + RAIL_STACK_M - s.y) >= LEVEL_GAP_M) continue
      const d = (x - s.x) * s.lz - (z - s.z) * s.lx
      if (Math.abs(d) > MAX_SPAN_SUPPORT_M) continue
      const l = (x - s.x) * s.lx + (z - s.z) * s.lz
      if (l < s.lMin || l > s.lMax) continue
      if (d <= 0) back = true
      if (d >= 0) ahead = true
      if (back && ahead) return true
    }
    return false
  }
  const clipToPortal = <T extends { x: number; y: number; z: number; ga: number }>(a: T, b: T, keepA: boolean): { x: number; y: number; z: number; ga: number } | null => {
    const inside = keepA ? a : b
    let bestT = -1
    for (const s of spans) {
      if (Math.abs(inside.y + RAIL_STACK_M - s.y) >= LEVEL_GAP_M) continue
      const da = (a.x - s.x) * s.lz - (a.z - s.z) * s.lx
      const db = (b.x - s.x) * s.lz - (b.z - s.z) * s.lx
      if (da === 0 || db === 0 || (da > 0) === (db > 0)) continue
      const t = da / (da - db)
      const lx = a.x + (b.x - a.x) * t
      const lz = a.z + (b.z - a.z) * t
      const l = (lx - s.x) * s.lx + (lz - s.z) * s.lz
      if (l < s.lMin || l > s.lMax) continue
      if (keepA ? bestT < 0 || t < bestT : t > bestT) bestT = t
    }
    if (bestT < 0) return null
    return {
      x: a.x + (b.x - a.x) * bestT,
      y: a.y + (b.y - a.y) * bestT,
      z: a.z + (b.z - a.z) * bestT,
      ga: a.ga + (b.ga - a.ga) * bestT
    }
  }
  const messenger = (ga: number) => {
    const u = ((((ga - PORTAL_PHASE_M) % YARD_ROW_PITCH_M) + YARD_ROW_PITCH_M) % YARD_ROW_PITCH_M) / (YARD_ROW_PITCH_M / 2) - 1
    return MESSENGER_M - SAG_M * (1 - u * u)
  }

  for (const run of graph.runs) {
    yield
    let from = run.pts[0]
    for (let k = 1; k < run.pts.length; k++) {
      const to = run.pts[k]
      if (to.along - from.along < WIRE_STEP_M && k < run.pts.length - 1) continue
      let a: { x: number; y: number; z: number; ga: number } = from
      let b: { x: number; y: number; z: number; ga: number } = to
      from = to
      const aOk = isSupported(a.x, a.y, a.z)
      const bOk = isSupported(b.x, b.y, b.z)
      if (!aOk && !bOk) continue
      if (!bOk) {
        const clipped = clipToPortal(a, b, true)
        if (!clipped) continue
        b = clipped
      } else if (!aOk) {
        const clipped = clipToPortal(a, b, false)
        if (!clipped) continue
        a = clipped
      }
      wire(wires, [a.x, a.y + RAIL_STACK_M + CONTACT_M, a.z], [b.x, b.y + RAIL_STACK_M + CONTACT_M, b.z])
      wire(wires, [a.x, a.y + RAIL_STACK_M + messenger(a.ga), a.z], [b.x, b.y + RAIL_STACK_M + messenger(b.ga), b.z])
    }
  }
}

function emitRow(acc: Acc, row: { x: number; z: number; lx: number; lz: number }, group: readonly Crossing[], all: readonly Crossing[], placer: KitPlacer, overpass?: (x: number, z: number, y: number) => boolean): EmittedSpan | null {
  const { lx, lz } = row
  const fx = lz, fz = -lx
  const at = (l: number): [number, number] => [row.x + lx * l, row.z + lz * l]
  const y = Math.max(...group.map((h) => h.y))
  const masts = mastOffsets(group.map((h) => h.l))
  const nearOverpass = (l: number): boolean => {
    if (!overpass) return false
    const [bx, bz] = at(l)
    for (const d of [-6, -3, 0, 3, 6]) {
      if (overpass(bx + fx * d, bz + fz * d, y)) return true
    }
    return false
  }
  const taken = (m: number) => all.some((h) => Math.abs(h.l - m) < MAST_TRACK_M && (h.y > y - ROOF_FOOT_M || !placer.surveyed?.(...at(h.l))?.cover)) || nearOverpass(m)
  masts.forEach((m, i) => {
    for (let d = 0; d <= MAST_SHIFT_M && taken(masts[i]); d += 0.4) masts[i] = i === 0 ? m - d : i === masts.length - 1 || taken(m - d) ? m + d : m - d
  })
  const clearMasts = masts.filter((m) => !taken(m))
  if (clearMasts.length < 2) return null
  // Skip the entire row if its horizontal ladder beam passes through or tightly hugs an overpass deck.
  if (overpass) {
    for (let i = 1; i < clearMasts.length; i++) {
      const a = clearMasts[i - 1], b = clearMasts[i]
      const steps = Math.max(2, Math.ceil((b - a) / 2.5))
      for (let k = 0; k <= steps; k++) {
        if (nearOverpass(a + ((b - a) * k) / steps)) return null
      }
    }
  }
  for (const m of clearMasts) {
    const [x, z] = at(m)
    const survey = placer.surveyed?.(x, z)
    // The footing sits on the masonry shoulder, never on the footway under the arch.
    const [along, left] = placer.deckY ? placer.track(x, z) : [0, 0]
    const deck = placer.deckY?.(along, left - Math.sign(left) * 1.6)
    const foot = deck !== undefined ? deck - 0.6 : Math.max(survey?.cover ? survey.railY + ROOF_FOOT_M + 0.6 : -Infinity, Math.min(y - 0.6, survey ? placer.ground(x, z).low + 0.1 : y))
    for (const side of [-0.13, 0.13]) box(acc, x + lx * side, z + lz * side, lx, lz, 0.03, 0.14, foot, y + MAST_TOP_M, STEEL, SURF_PLAIN)
    box(acc, x, z, lx, lz, 0.11, 0.02, foot, y + MAST_TOP_M, STEEL, SURF_PLAIN)
    box(acc, x, z, lx, lz, 0.45, 0.45, foot - 0.6, foot + 0.55, FOOTING, SURF_PLAIN)
  }
  for (let i = 1; i < clearMasts.length; i++) {
    const mid = (clearMasts[i] + clearMasts[i - 1]) / 2, half = (clearMasts[i] - clearMasts[i - 1]) / 2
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
    // Two tracks that meet at a switch share one support. Where the two legs of a terminus share a track, the higher one has it.
    if (h.l - prev < 1.2 || group.some((o) => Math.abs(o.l - h.l) < MAST_TRACK_M / 2 && o.y > h.y + OTHER_LEG_M / 2)) continue
    prev = h.l
    const [tx, tz] = at(h.l + 0.75)
    box(acc, tx, tz, lx, lz, 0.035, 0.035, y + CONTACT_M + 0.18, y + BEAM_LOW_M, STEEL, SURF_PLAIN)
    const [ax, az] = at(h.l + 0.38)
    box(acc, ax, az, lx, lz, 0.38, 0.02, y + CONTACT_M + 0.2, y + CONTACT_M + 0.24, STEEL, SURF_PLAIN)
    const [ix, iz] = at(h.l)
    box(acc, ix, iz, lx, lz, 0.06, 0.06, h.y + MESSENGER_M, y + BEAM_LOW_M, INSULATOR, SURF_PLAIN)
  }
  return { x: row.x, z: row.z, lx, lz, lMin: clearMasts[0], lMax: clearMasts[clearMasts.length - 1], y }
}

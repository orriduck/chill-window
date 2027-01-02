import { curveRows } from './roadCurve'
import { BED_LEFT_M, BED_RIGHT_M, crossingAt, crossingSkew, openingOf, PATH_CLS, WATER_DEPTH_M, type Crossing, type TunnelMouth } from '../crossings'
import { STREET_WALL_FOOT_M, STREET_WALL_FROM_M, decks, emitPortal, levelStreet, streetWall, type StreetRow } from './legRoads'
import { EDGE_CONCRETE_CODE, EDGE_RIB_CODE, EDGE_STONE_CODE, ROAD_LIFT_M, ROAD_MARK_CODE, SURF_PLAIN, orientTri, pushVert, rgb, roadLiftM, upTri, type Acc } from './StationKitGeometry'
import type { HighwayFurnitureCollector, HighwayFurnitureSample } from './highwayFurniture'

export interface ProfiledCrossing extends Crossing {
  arch?: { start: number; end: number; rise: number }
  gradedCut?: boolean
  levelApproach?: boolean
  /** Whether the street goes on at its measured height, over a bank, from its first and from its last point. */
  banked?: readonly [boolean, boolean]
}

/** What a crossing needs to know about its place. Heights are world heights, `x` and `z` are metres from `anchor`. */
export interface CrossingPlace {
  northeast?: import('./northeastKit').NortheastKit
  world: (past: number, lateralM: number) => { x: number; z: number }
  railY: (past: number) => number
  /** Metres from the travelled track to the second one on its right. */
  track2: (past: number) => number
  ground: (x: number, z: number) => number
  river?: (x: number, z: number) => { out: number; y: number } | null
  anchor: { x: number; y: number; z: number }
  /** Water covers lower ground. */
  dryM: number
  /** Use weathered painted steel plate girders & dressed granite abutments (e.g. Northeast Corridor). */
  steelBridges?: boolean
  /** Open tidal decks with wind screens and paired concrete columns. */
  tidalSpan?: boolean
  /** Contiguous marine span join at the start/end of this crossing slice (omits interior abutment wall & overlap). */
  joinStart?: boolean
  joinEnd?: boolean
  /** Electrified overhead catenary territory (adds wire-protection screens on road overbridges). Defaults to true. */
  electrified?: boolean
  /** Suppress generic rail bridge girders, abutments, and piers when a dedicated sculpted bridge landmark GLB spans this crossing. */
  skipLineBridge?: boolean
  /** Along-track `[startPast, endPast]` ranges already covered by dedicated rail-bridge landmark GLBs. */
  skipLineBridgeRanges?: readonly (readonly [number, number])[]
  /** Takes the water of a stream: x, y, z around `anchor`, the triangles, and the current for each point. */
  stream?: (position: number[], index: number[], flow: number[]) => void
  /** Optional highway furniture collector anchored to exact computed overbridge deck/ramp edges. */
  furniture?: HighwayFurnitureCollector
  /** Optional check that a bridge pier at world `(x, z)` does not block a lower street or parallel highway. */
  clearForPier?: (x: number, z: number, deckY: number) => boolean
  /** Mouth of a mapped tunnel at world `(x, z)`. */
  tunnelAt?: (x: number, z: number) => boolean
  /** Heights of the places where other streets meet this one, in metres along it. */
  joints?: readonly { run: number; y: number; lx?: number; lz?: number }[]
}

type Vec3 = [number, number, number]
interface Sample { past: number; lat: number; h: number; run: number; x: number; z: number; /** Unit vectors along the street and to its side. */ ux: number; uz: number; /** Metres right of the line for one metre to that side. */ sideLat: number; rail: number }

const CONCRETE = rgb(0x9a978f), FASCIA = rgb(0xa8a49c), CAP = rgb(0xb8b4ab), GRANITE = rgb(0x82878c), DAMP_MARINE = rgb(0x46515b), WET_MARINE = rgb(0x1f2830), SUBMERGED_MARINE = rgb(0x101820), WATERLINE_FOAM = rgb(0xdce9f2), WATERLINE_FROTH = rgb(0x8ba9bd), SOFFIT = rgb(0x55534f), SOFFIT_STEEL = rgb(0x3a4347), STEEL_GIRDER = rgb(0x435158), STEEL = rgb(0x4d555a), SCREEN = rgb(0x5c676f), PATH = rgb(0x8d887d), PANEL = rgb(0x3a3b3d)
const RED = rgb(0xb5261e), WHITE = rgb(0xe9e7e0), POST = rgb(0xc9cac6), LAMP = rgb(0x1b1c1e)
const STEP_M = 3
/** Outside its bridge a street goes over onto the land within this distance. */
const BLEND_M = 8
const KERB_M = 0.28
const RAIL_TOP_M = 1.1
const PIER_PITCH_M = 21
/** Columns under a motorway: half their side, and from the edge of the deck to their middle. */
const COLUMN_HALF_M = 0.8
const COLUMN_IN_M = 1.9
/** Below this sine of the angle to the line a pier does not get longer. */
const MIN_SINE = 0.35
/** From the middle of a track to the middle of an abutment: nothing can stand nearer. */
const ABUTMENT_CLEAR_M = 2.9
const WING_M = 7

function quad(acc: Acc, p: readonly Vec3[], n: Vec3, colour: Vec3, code: number, uv: readonly [number, number][] = []): void {
  const v = p.map(([x, y, z], i) => pushVert(acc, x, y, z, ...n, colour, code, uv[i]?.[0] ?? 0, uv[i]?.[1] ?? 0))
  orientTri(acc, v[0], v[1], v[2], n)
  orientTri(acc, v[0], v[2], v[3], n)
}

/** Upright walls around four corners, and a lid. `open` below: also the underside. */
function block(acc: Acc, ring: readonly { x: number; z: number }[], y0: number, y1: number, colour: Vec3, code: number, open = false): void {
  const cx = ring.reduce((a, p) => a + p.x, 0) / ring.length, cz = ring.reduce((a, p) => a + p.z, 0) / ring.length
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length], len = Math.hypot(b.x - a.x, b.z - a.z)
    if (len < 0.02) return
    let n: Vec3 = [(b.z - a.z) / len, 0, -(b.x - a.x) / len]
    if (n[0] * ((a.x + b.x) / 2 - cx) + n[2] * ((a.z + b.z) / 2 - cz) < 0) n = [-n[0], 0, -n[2]]
    quad(acc, [[a.x, y0, a.z], [b.x, y0, b.z], [b.x, y1, b.z], [a.x, y1, a.z]], n, colour, code, [[0, 0], [len, 0], [len, y1 - y0], [0, y1 - y0]])
  })
  quad(acc, ring.map((p) => [p.x, y1, p.z]), [0, 1, 0], colour, code)
  if (open) quad(acc, ring.map((p) => [p.x, y0, p.z]), [0, -1, 0], SOFFIT, SURF_PLAIN)
}

/** Offsets a convex 2D polygon outward by `grow` metres (simple centroid-normal expansion suited to piers/caps). */
function growRing(ring: readonly { x: number; z: number }[], grow: number): { x: number; z: number }[] {
  if (grow <= 0 || ring.length < 3) return ring.map((p) => ({ x: p.x, z: p.z }))
  const cx = ring.reduce((a, p) => a + p.x, 0) / ring.length
  const cz = ring.reduce((a, p) => a + p.z, 0) / ring.length
  // Mitered outward offset along each edge normal keeps skewed rectangular piers crisp and parallel.
  const normals = ring.map((a, i) => {
    const b = ring[(i + 1) % ring.length]
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1
    let nx = (b.z - a.z) / len, nz = -(b.x - a.x) / len
    if (nx * ((a.x + b.x) / 2 - cx) + nz * ((a.z + b.z) / 2 - cz) < 0) { nx = -nx; nz = -nz }
    return { x: nx, z: nz }
  })
  return ring.map((p, i) => {
    const n0 = normals[(i + ring.length - 1) % ring.length]
    const n1 = normals[i]
    const bx = n0.x + n1.x, bz = n0.z + n1.z
    const denom = Math.max(0.35, n0.x * bx + n0.z * bz)
    return { x: p.x + (bx / denom) * grow, z: p.z + (bz / denom) * grow }
  })
}

/** Chamfers the 4 corners of a rectangular/skewed quad ring to produce an 8-sided concrete pier cross-section. */
function chamferRing(ring: readonly { x: number; z: number }[], cutRatio = 0.22): { x: number; z: number }[] {
  if (ring.length !== 4) return ring.map((p) => ({ x: p.x, z: p.z }))
  const out: { x: number; z: number }[] = []
  for (let i = 0; i < 4; i++) {
    const prev = ring[(i + 3) % 4]
    const cur = ring[i]
    const next = ring[(i + 1) % 4]
    const lPrev = Math.hypot(prev.x - cur.x, prev.z - cur.z)
    const lNext = Math.hypot(next.x - cur.x, next.z - cur.z)
    const cut = Math.min(lPrev, lNext) * cutRatio
    const dPrev = lPrev > 1e-4 ? cut / lPrev : 0
    const dNext = lNext > 1e-4 ? cut / lNext : 0
    out.push({ x: cur.x + (prev.x - cur.x) * dPrev, z: cur.z + (prev.z - cur.z) * dPrev })
    out.push({ x: cur.x + (next.x - cur.x) * dNext, z: cur.z + (next.z - cur.z) * dNext })
  }
  return out
}

/** Sloped collar skirt between an inner ring at `yTop` and an outer ring at `yBot` (tilted normals stay clear of flat-ground paving). */
function slopedCollar(
  acc: Acc,
  inner: readonly { x: number; z: number }[],
  outer: readonly { x: number; z: number }[],
  yTop: number,
  yBot: number,
  colour: Vec3,
  code: number
): void {
  const n = Math.min(inner.length, outer.length)
  if (n < 3) return
  let cx = 0, cz = 0
  for (let i = 0; i < n; i++) { cx += inner[i].x; cz += inner[i].z }
  cx /= n; cz /= n
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    const a = inner[i], b = inner[j], c = outer[j], d = outer[i]
    const mx = (c.x + d.x) * 0.5 - cx, mz = (c.z + d.z) * 0.5 - cz
    const ml = Math.hypot(mx, mz) || 1
    const nx = (mx / ml) * 0.92, nz = (mz / ml) * 0.92
    quad(acc, [[a.x, yTop, a.z], [b.x, yTop, b.z], [c.x, yBot, c.z], [d.x, yBot, d.z]], [nx, 0.38, nz], colour, code)
  }
}

/** Emits a solid proportioned concrete/masonry pier with stepped footing collar and overhanging pier cap.
 * Wide, tall road overbridge piers automatically become multi-column octagonal concrete bents with a heavy
 * continuous bent cap beam so sunlight rolls cleanly across columns instead of flat drywall walls. */
export function emitSolidPier(
  acc: Acc,
  ring: readonly { x: number; z: number }[],
  y0: number,
  y1: number,
  colour: Vec3,
  code: number,
  capColour: Vec3 = CAP,
  opts?: { footGrow?: number; footH?: number; capGrow?: number; capH?: number; allowBent?: boolean; groundY?: number; waterY?: number }
): void {
  const h = y1 - y0
  if (h < 0.25) return
  const footGrow = opts?.footGrow ?? 0.3
  const capGrow = opts?.capGrow ?? 0.26
  const baseFootH = opts?.footH ?? 1.65
  // Ensure the stepped plinth collar rises ~0.35–0.45 m cleanly above grade even when deeply embedded on slopes.
  const footTopTarget = opts?.groundY !== undefined ? Math.max(y0 + baseFootH, opts.groundY + 0.38) : y0 + baseFootH
  const footH = Math.min(footTopTarget - y0, h * 0.34)
  const capH = opts?.capH !== undefined ? Math.min(opts.capH, h * 0.28) : Math.min(0.72, h * 0.25)
  const hasFooting = footGrow > 0.02 && footH >= 0.35
  const hasCap = capGrow > 0.02 && capH >= 0.28
  const shaftY0 = hasFooting ? y0 + footH - 0.05 : y0
  const shaftY1 = hasCap ? y1 - capH + 0.05 : y1

  if (opts?.allowBent && ring.length === 4 && h >= 4.2) {
    const e0 = Math.hypot(ring[1].x - ring[0].x, ring[1].z - ring[0].z)
    const e1 = Math.hypot(ring[2].x - ring[1].x, ring[2].z - ring[1].z)
    const longEdge0 = e0 >= e1
    const longLen = Math.max(e0, e1)
    const shortLen = Math.min(e0, e1)
    if (longLen >= 6.0 && shortLen >= 1.2) {
      const cols = longLen >= 11.2 ? 3 : 2
      const a0 = longEdge0 ? ring[0] : ring[1]
      const a1 = longEdge0 ? ring[1] : ring[2]
      const b0 = longEdge0 ? ring[3] : ring[0]
      const lx = (a1.x - a0.x) / longLen, lz = (a1.z - a0.z) / longLen
      const sx = (b0.x - a0.x) / shortLen, sz = (b0.z - a0.z) / shortLen
      const colHalfLong = Math.min(0.88, Math.max(0.68, shortLen * 0.48))
      const colHalfShort = shortLen * 0.5
      const endInset = colHalfLong + 0.55
      const usable = Math.max(0.1, longLen - endInset * 2)
      // Continuous overhanging hammerhead bent cap beam directly under deck soffit.
      const bentCapH = Math.min(Math.max(capH, 0.78), h * 0.24)
      block(acc, growRing(ring, capGrow), y1 - bentCapH, y1, capColour, code, true)
      const colShaftTop = y1 - bentCapH + 0.06
      const waterY = opts.waterY
      const hasIcePlinth = waterY !== undefined && Number.isFinite(waterY) && waterY > y0 + 0.5 && waterY < colShaftTop - 4.0
      if (hasIcePlinth && colShaftTop - waterY > 24.0) {
        const strutMid = (waterY + 3.0 + colShaftTop) * 0.5
        block(acc, growRing(ring, -0.18), strutMid - 0.7, strutMid + 0.7, colour, code, true)
      }
      for (let k = 0; k < cols; k++) {
        const along = endInset + (usable * k) / (cols - 1)
        const cx = a0.x + lx * along + sx * colHalfShort
        const cz = a0.z + lz * along + sz * colHalfShort
        const colRing = [
          { x: cx - lx * colHalfLong - sx * colHalfShort, z: cz - lz * colHalfLong - sz * colHalfShort },
          { x: cx + lx * colHalfLong - sx * colHalfShort, z: cz + lz * colHalfLong - sz * colHalfShort },
          { x: cx + lx * colHalfLong + sx * colHalfShort, z: cz + lz * colHalfLong + sz * colHalfShort },
          { x: cx - lx * colHalfLong + sx * colHalfShort, z: cz - lz * colHalfLong + sz * colHalfShort }
        ]
        if (hasIcePlinth) {
          // Arctic marine pier base: deep dark submerged caisson, pointed conical ice-breaker cutwater noses
          // oriented into fjord swells/pack ice, graded height-based wet-darkening band (0..2.55 m),
          // weathered dry granite cutwater shoulder, and subtle hydro-contact waterline foam ring.
          const subRing = chamferRing(growRing(colRing, 0.72), 0.36)
          const wetBaseRing = chamferRing(growRing(colRing, 0.68), 0.36)
          const dampRing = chamferRing(growRing(colRing, 0.54), 0.34)
          const dryConeTop = chamferRing(growRing(colRing, 0.24), 0.30)
          if (y0 < waterY - 0.10) {
            block(acc, subRing, y0, waterY - 0.06, SUBMERGED_MARINE, EDGE_STONE_CODE)
          }
          // Graded wet-darkening tide & wave-splash band (0..2.55 m above waterline)
          block(acc, wetBaseRing, waterY - 0.15, waterY + 1.35, WET_MARINE, EDGE_STONE_CODE)
          slopedCollar(acc, dampRing, wetBaseRing, waterY + 2.55, waterY + 1.30, DAMP_MARINE, EDGE_STONE_CODE)
          // Tapered conical Arctic ice-breaker collar deflecting floes up and away from shafts
          slopedCollar(acc, dryConeTop, dampRing, waterY + 3.95, waterY + 2.50, GRANITE, EDGE_STONE_CODE)
          // Pointed double-ended 4-vertex chamfered ice-breaker cutwater prow aligned perpendicular to the pier bent
          // (4 vertices required by `block()`/`quad()` so every face winds cleanly with zero degenerate triangles).
          for (const dir of [-1, 1] as const) {
            const prowBase = [
              { x: cx + sx * (colHalfShort + 0.45) * dir - lx * (colHalfLong + 0.34), z: cz + sz * (colHalfShort + 0.45) * dir - lz * (colHalfLong + 0.34) },
              { x: cx + sx * (colHalfShort + 1.85) * dir - lx * 0.22, z: cz + sz * (colHalfShort + 1.85) * dir - lz * 0.22 },
              { x: cx + sx * (colHalfShort + 1.85) * dir + lx * 0.22, z: cz + sz * (colHalfShort + 1.85) * dir + lz * 0.22 },
              { x: cx + sx * (colHalfShort + 0.45) * dir + lx * (colHalfLong + 0.34), z: cz + sz * (colHalfShort + 0.45) * dir + lz * (colHalfLong + 0.34) }
            ]
            const prowMid = [
              { x: cx + sx * (colHalfShort + 0.32) * dir - lx * (colHalfLong + 0.16), z: cz + sz * (colHalfShort + 0.32) * dir - lz * (colHalfLong + 0.16) },
              { x: cx + sx * (colHalfShort + 1.38) * dir - lx * 0.18, z: cz + sz * (colHalfShort + 1.38) * dir - lz * 0.18 },
              { x: cx + sx * (colHalfShort + 1.38) * dir + lx * 0.18, z: cz + sz * (colHalfShort + 1.38) * dir + lz * 0.18 },
              { x: cx + sx * (colHalfShort + 0.32) * dir + lx * (colHalfLong + 0.16), z: cz + sz * (colHalfShort + 0.32) * dir + lz * (colHalfLong + 0.16) }
            ]
            const prowTop = [
              { x: cx + sx * (colHalfShort + 0.08) * dir - lx * (colHalfLong * 0.72), z: cz + sz * (colHalfShort + 0.08) * dir - lz * (colHalfLong * 0.72) },
              { x: cx + sx * (colHalfShort + 0.46) * dir - lx * 0.14, z: cz + sz * (colHalfShort + 0.46) * dir - lz * 0.14 },
              { x: cx + sx * (colHalfShort + 0.46) * dir + lx * 0.14, z: cz + sz * (colHalfShort + 0.46) * dir + lz * 0.14 },
              { x: cx + sx * (colHalfShort + 0.08) * dir + lx * (colHalfLong * 0.72), z: cz + sz * (colHalfShort + 0.08) * dir + lz * (colHalfLong * 0.72) }
            ]
            block(acc, prowBase, Math.min(y0, waterY - 1.4), waterY + 1.35, WET_MARINE, EDGE_STONE_CODE)
            slopedCollar(acc, prowMid, prowBase, waterY + 2.55, waterY + 1.30, DAMP_MARINE, EDGE_STONE_CODE)
            slopedCollar(acc, prowTop, prowMid, waterY + 3.90, waterY + 2.50, GRANITE, EDGE_STONE_CODE)
          }
          // Subtle hydrodynamic waterline foam/wake ring decal around caisson base
          const foamInner = chamferRing(growRing(colRing, 0.66), 0.36)
          const foamMid = chamferRing(growRing(colRing, 1.32), 0.46)
          const foamOuter = chamferRing(growRing(colRing, 1.92), 0.56)
          slopedCollar(acc, foamInner, foamMid, waterY + 0.16, waterY + 0.03, WATERLINE_FOAM, SURF_PLAIN)
          slopedCollar(acc, foamMid, foamOuter, waterY + 0.05, waterY - 0.06, WATERLINE_FROTH, SURF_PLAIN)
          block(acc, chamferRing(colRing, 0.26), waterY + 3.85, colShaftTop, colour, code)
        } else {
          if (hasFooting) {
            block(acc, growRing(colRing, footGrow), y0, y0 + footH, colour, code)
          }
          block(acc, chamferRing(colRing, 0.26), shaftY0, colShaftTop, colour, code)
        }
      }
      return
    }
  }

  if (hasFooting) {
    block(acc, growRing(ring, footGrow), y0, y0 + footH, colour, code)
  }
  block(acc, chamferRing(ring, 0.2), shaftY0, shaftY1, colour, code)
  if (hasCap) {
    block(acc, growRing(ring, capGrow), y1 - capH, y1, capColour, code, true)
  }
}

/** Box around a point on a street: half sizes along it and across it. */
function boxOn(acc: Acc, s: Sample, alongM: number, acrossM: number, shiftM: number, y0: number, y1: number, colour: Vec3, code: number, soffit = false): void {
  const x = s.x + s.uz * shiftM, z = s.z - s.ux * shiftM
  block(acc, [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => ({ x: x + s.ux * alongM * a + s.uz * acrossM * b, z: z + s.uz * alongM * a - s.ux * acrossM * b })), y0, y1, colour, code, soffit)
}

/** A long face beside a street between two lines, each given as metres to the side and height. `n` is its normal across and up. */
function strip(acc: Acc, line: readonly Sample[], a: (s: Sample) => [number, number], b: (s: Sample) => [number, number], n: readonly [number, number], colour: Vec3, code: number): void {
  for (let i = 1; i < line.length; i++) {
    const p = line[i - 1], q = line[i]
    const at = (s: Sample, f: typeof a): Vec3 => { const [o, y] = f(s); return [s.x + s.uz * o, y, s.z - s.ux * o] }
    quad(acc, [at(p, a), at(q, a), at(q, b), at(p, b)], [q.uz * n[0], n[1], -q.ux * n[0]], colour, code, [[p.run, a(p)[1] - p.rail], [q.run, a(q)[1] - q.rail], [q.run, b(q)[1] - q.rail], [p.run, b(p)[1] - p.rail]])
  }
}

const bothFaces = (acc: Acc, line: readonly Sample[], off: number, y0: (s: Sample) => number, y1: (s: Sample) => number, colour: Vec3) => {
  for (const f of [1, -1]) strip(acc, line, (s) => [off, y0(s)], (s) => [off, y1(s)], [f, 0], colour, SURF_PLAIN)
}

/** Steel railing on the side of a deck. */
function railing(acc: Acc, line: readonly Sample[], off: number, foot: (s: Sample) => number): void {
  for (const h of [0.55, RAIL_TOP_M]) bothFaces(acc, line, off, (s) => foot(s) + h - 0.06, (s) => foot(s) + h, STEEL)
  let next = line[0]?.run ?? 0
  let lastPost = -Infinity
  for (const s of line) if (s.run >= next) {
    boxOn(acc, s, 0.035, 0.035, off, foot(s), foot(s) + RAIL_TOP_M, STEEL, SURF_PLAIN)
    lastPost = s.run
    next = s.run + 2
  }
  const end = line.at(-1)
  if (end && end.run - lastPost > 0.05) boxOn(acc, end, 0.035, 0.035, off, foot(end), foot(end) + RAIL_TOP_M, STEEL, SURF_PLAIN)
}

/**
 * Smooths transient DEM/sampling dropouts on crossing approach profiles outside the core rail-crossing span.
 * Overbridges fill downward troughs toward adjacent high deck points (never lowering clearance or moving endpoints).
 * Underpasses trim upward spikes toward adjacent low road points (never raising depth or moving endpoints).
 */
export function clampCrossingApproachSpikes(
  points: readonly { lat: number; h: number; run: number }[],
  kind: Crossing['kind'],
  lo: number,
  hi: number,
  maxGrade = 0.18
): number[] {
  const h = points.map((p) => p.h)
  if ((kind !== 'over' && kind !== 'under') || points.length < 3) return h
  const n = points.length
  const armGrade = (a: number, b: number) => {
    const span = Math.abs(points[b].run - points[a].run)
    return span > 0.01 ? Math.max(maxGrade, Math.abs(points[b].h - points[a].h) / span) : maxGrade
  }
  const loGrade = lo > 0 ? armGrade(0, lo) : maxGrade
  const hiGrade = hi < n - 1 ? armGrade(hi, n - 1) : maxGrade
  const gradeOf = (i: number) => (i < lo ? loGrade : i > hi ? hiGrade : maxGrade)
  const canAdjust = (i: number) =>
    i > 0 && i < n - 1 && (i < lo || i > hi) && Math.abs(points[i].lat) > BED_RIGHT_M
  if (kind === 'over') {
    for (let i = 1; i < n; i++) {
      if (!canAdjust(i)) continue
      const dr = Math.abs(points[i].run - points[i - 1].run)
      if (dr > 0.01) h[i] = Math.max(h[i], h[i - 1] - dr * gradeOf(i))
    }
    for (let i = n - 2; i >= 0; i--) {
      if (!canAdjust(i)) continue
      const dr = Math.abs(points[i + 1].run - points[i].run)
      if (dr > 0.01) h[i] = Math.max(h[i], h[i + 1] - dr * gradeOf(i))
    }
  } else {
    for (let i = 1; i < n; i++) {
      if (!canAdjust(i)) continue
      const dr = Math.abs(points[i].run - points[i - 1].run)
      if (dr > 0.01) h[i] = Math.min(h[i], h[i - 1] + dr * gradeOf(i))
    }
    for (let i = n - 2; i >= 0; i--) {
      if (!canAdjust(i)) continue
      const dr = Math.abs(points[i + 1].run - points[i].run)
      if (dr > 0.01) h[i] = Math.min(h[i], h[i + 1] + dr * gradeOf(i))
    }
  }
  return h
}

function sampleStreet(c: Crossing, at: CrossingPlace): Sample[] {
  const out: Sample[] = [], p = c.points
  const spikeGrade = c.kind === 'over' ? (c.cls <= 1 ? 0.07 : 0.08) : 0.18
  const heights = (c.kind === 'over' || c.kind === 'under') && !c.stationJoin && !c.continuousDeck
    ? clampCrossingApproachSpikes(p, c.kind, c.lo, c.hi, spikeGrade)
    : p.map((pt) => pt.h)
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[i + 1], ha = heights[i], hb = heights[i + 1], n = b ? Math.max(1, Math.ceil((b.run - a.run) / STEP_M)) : 1
    for (let k = 0; k < n; k++) {
      const t = k / n, mix = (u: number, v: number) => u + (v - u) * t
      const past = b ? mix(a.past, b.past) : a.past, lat = b ? mix(a.lat, b.lat) : a.lat, w = at.world(past, lat)
      out.push({ past, lat, h: b ? mix(ha, hb) : ha, run: b ? mix(a.run, b.run) : a.run, x: w.x - at.anchor.x, z: w.z - at.anchor.z, ux: 0, uz: 0, sideLat: 0, rail: at.railY(past) - at.anchor.y })
    }
  }
  if (c.kind === 'over' && c.cls < PATH_CLS && out.length >= 5) {
    // Smooth discrete spline-projection sawtooth kinks on curved-track overbridges (e.g. US-75/I-80 Kennedy),
    // pinning both endpoints and the track-crossing core (|lat| <= 10 m) so clearances & legRoad joins stay exact.
    const smoothW = out.map((s, i) => {
      if (i === 0 || i === out.length - 1) return 0
      const aLat = Math.abs(s.lat)
      if (aLat <= 10) return 0
      return smoothstep(Math.min(1, (aLat - 10) / 14))
    })
    for (let pass = 0; pass < 32; pass++) {
      const nx = out.map((s) => s.x), nz = out.map((s) => s.z)
      for (let i = 1; i < out.length - 1; i++) {
        const w = smoothW[i]
        if (w <= 0) continue
        const tx = 0.25 * out[i - 1].x + 0.5 * out[i].x + 0.25 * out[i + 1].x
        const tz = 0.25 * out[i - 1].z + 0.5 * out[i].z + 0.25 * out[i + 1].z
        nx[i] = out[i].x + (tx - out[i].x) * w
        nz[i] = out[i].z + (tz - out[i].z) * w
      }
      for (let i = 1; i < out.length - 1; i++) { out[i].x = nx[i]; out[i].z = nz[i] }
    }
  }
  out.forEach((s, i) => {
    const a = out[Math.max(0, i - 1)], b = out[Math.min(out.length - 1, i + 1)], len = Math.hypot(b.x - a.x, b.z - a.z) || 1
    s.ux = (b.x - a.x) / len
    s.uz = (b.z - a.z) / len
    s.sideLat = (a.past - b.past) / len
  })
  return out
}

const surfaceLift = (c: Crossing) => (c.cls >= PATH_CLS ? (c.kind === 'level' ? ROAD_LIFT_M : ROAD_LIFT_M - 0.06) : roadLiftM(c.cls))

const smoothstep = (t: number) => t * t * (3 - 2 * t)

/** Required approach ramp length (m) so overbridges and stepped level/under crossings ease smoothly at <= 0.07/0.08 grade instead of plunging in BLEND_M. */
function overbridgeRampM(c: Crossing, line: readonly Sample[], end: number, dir: -1 | 1, at: CrossingPlace): number {
  if (line.length < 2) return BLEND_M
  const sEnd = sampleAt(line, end), deckY = sEnd.rail + sEnd.h
  const farRun = dir < 0 ? line[0].run : line[line.length - 1].run
  const avail = Math.abs(end - farRun)
  if (avail < BLEND_M) return BLEND_M
  const isOver = c.kind === 'over'
  const maxGrade = isOver ? (c.cls <= 1 ? 0.07 : 0.08) : 0.07
  const maxScan = Math.min(avail, isOver ? 120 : 80)
  let maxDelta = 0
  for (let d = BLEND_M; d <= maxScan; d += STEP_M * 2) {
    const s = sampleAt(line, end + dir * d)
    const gy = at.ground(s.x + at.anchor.x, s.z + at.anchor.z) - at.anchor.y
    if (!Number.isFinite(gy) || gy <= -1e5) continue
    if (isOver) {
      maxDelta = Math.max(maxDelta, deckY - gy)
    } else {
      const delta = Math.abs(deckY - gy)
      // Only extend level/under ramps when a real embankment/cut step exceeds maxGrade (never sink gentle hillsides).
      if (delta > d * maxGrade) maxDelta = Math.max(maxDelta, delta)
    }
  }
  if (maxDelta <= 0.6) return BLEND_M
  return Math.max(BLEND_M, Math.min(avail, maxDelta / maxGrade))
}

/** Grounded concrete retaining wall under elevated approach-ramp edges outside bridge wing walls. */
function rampRetainingWall(acc: Acc, p: [number, number], q: [number, number], y0: number, y1: number, g0: number, g1: number, nx: number, nz: number, run0: number, run1: number): void {
  const drop = Math.max(y0 - g0, y1 - g1)
  if (drop < 0.35 || !Number.isFinite(g0) || !Number.isFinite(g1)) return
  const f0 = Math.min(y0, g0 - 0.5), f1 = Math.min(y1, g1 - 0.5)
  quad(acc, [[p[0], f0, p[1]], [q[0], f1, q[1]], [q[0], y1, q[1]], [p[0], y0, p[1]]], [nx, 0, nz], CONCRETE, EDGE_CONCRETE_CODE, [[run0, 0], [run1, 0], [run1, y1 - f1], [run0, y0 - f0]])
}

interface DeckSpan { ax: number; az: number; dx: number; dz: number; len2: number; y0: number; y1: number; halfM: number }

const NEAR_DECK_M = 40
const deckSpans = new WeakMap<CrossingPlace, DeckSpan[]>()
const underSpans = new WeakMap<CrossingPlace, { c: Crossing; minX: number; maxX: number; minZ: number; maxZ: number; segs: { ax: number; az: number; dx: number; dz: number; len2: number; y0: number; y1: number; halfM: number }[] }[]>()

function segIntersectXZ(ax: number, az: number, bx: number, bz: number, cx: number, cz: number, dx: number, dz: number): number | null {
  const rx = bx - ax, rz = bz - az, sx = dx - cx, sz = dz - cz
  const det = rx * sz - rz * sx
  if (Math.abs(det) < 1e-6) return null
  const qx = cx - ax, qz = cz - az
  const t = (qx * sz - qz * sx) / det
  const u = (qx * rz - qz * rx) / det
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? u : null
}

/** True when a non-over crossing retaining-wall segment (anchor-local) cuts through another level/under crossing's carriageway. */
function blocksOtherCrossing(c: Crossing, list: readonly Crossing[], x0: number, z0: number, x1: number, z1: number, footY: number, topY: number, at: CrossingPlace): boolean {
  let cached = underSpans.get(at)
  if (!cached) {
    const { anchor } = at
    cached = []
    for (const o of list) {
      // Project only neighbouring spans. Sampling a distant crossing can rebase the
      // shared spline mid-tile, stranding the road mesh in the previous frame.
      if (o === c || (o.kind !== 'level' && o.kind !== 'under')) continue
      if (o.to < c.from - NEAR_DECK_M || o.from > c.to + NEAR_DECK_M) continue
      const pts = o.points.map((p) => {
        const w = at.world(p.past, p.lat)
        return { x: w.x - anchor.x, z: w.z - anchor.z, y: at.railY(p.past) - anchor.y + p.h + surfaceLift(o) }
      })
      if (pts.length < 2) continue
      const pad = o.halfM + 1.0
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity
      const segs = []
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i]
        minX = Math.min(minX, a.x, b.x)
        maxX = Math.max(maxX, a.x, b.x)
        minZ = Math.min(minZ, a.z, b.z)
        maxZ = Math.max(maxZ, a.z, b.z)
        const dx = b.x - a.x, dz = b.z - a.z
        segs.push({ ax: a.x, az: a.z, dx, dz, len2: dx * dx + dz * dz || 1, y0: a.y, y1: b.y, halfM: o.halfM })
      }
      cached.push({ c: o, minX: minX - pad, maxX: maxX + pad, minZ: minZ - pad, maxZ: maxZ + pad, segs })
    }
    underSpans.set(at, cached)
  }
  const wMinX = Math.min(x0, x1), wMaxX = Math.max(x0, x1)
  const wMinZ = Math.min(z0, z1), wMaxZ = Math.max(z0, z1)
  const mx = (x0 + x1) * 0.5, mz = (z0 + z1) * 0.5
  for (const entry of cached) {
    if (entry.c === c) continue
    if (wMaxX < entry.minX || wMinX > entry.maxX || wMaxZ < entry.minZ || wMinZ > entry.maxZ) continue
    for (const s of entry.segs) {
      const uHit = segIntersectXZ(x0, z0, x1, z1, s.ax, s.az, s.ax + s.dx, s.az + s.dz)
      if (uHit !== null) {
        const oy = s.y0 + (s.y1 - s.y0) * uHit
        if (footY < oy + 0.5 && topY > oy - 0.1) return true
        continue
      }
      const reach = s.halfM + 0.55
      for (const [px, pz] of [[mx, mz], [x0, z0], [x1, z1]] as const) {
        const u = Math.max(0, Math.min(1, ((px - s.ax) * s.dx + (pz - s.az) * s.dz) / s.len2))
        if (Math.hypot(px - (s.ax + s.dx * u), pz - (s.az + s.dz * u)) <= reach) {
          const oy = s.y0 + (s.y1 - s.y0) * u
          if (footY < oy + 0.5 && topY > oy - 0.1) return true
        }
      }
    }
  }
  return false
}

/** The other overbridge decks near `c`, laid out once: a leg has hundreds of them, and each place on a deck asks. */
function spansNear(c: Crossing, list: readonly Crossing[], at: CrossingPlace): DeckSpan[] {
  const known = deckSpans.get(at)
  if (known) return known
  const { anchor } = at, out: DeckSpan[] = []
  for (const o of list) {
    if (o === c || o.kind !== 'over' || o.cls >= PATH_CLS || o.to < c.from - NEAR_DECK_M || o.from > c.to + NEAR_DECK_M) continue
    const pts = o.points.map((p) => { const w = at.world(p.past, p.lat); return { x: w.x - anchor.x, z: w.z - anchor.z, y: at.railY(p.past) - anchor.y + p.h + surfaceLift(o) } })
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], dx = b.x - a.x, dz = b.z - a.z
      out.push({ ax: a.x, az: a.z, dx, dz, len2: dx * dx + dz * dz, y0: a.y, y1: b.y, halfM: o.halfM })
    }
  }
  deckSpans.set(at, out)
  return out
}

/** True when anchor-local `(x, y, z)` lies inside another same-level overbridge deck (e.g. W 158th St / HHP ramp Y-junction). */
function nearOtherOverDeck(c: Crossing, list: readonly Crossing[], x: number, y: number, z: number, at: CrossingPlace, padM = 1.6): boolean {
  return spansNear(c, list, at).some((q) => {
    const t = q.len2 > 1e-6 ? Math.max(0, Math.min(1, ((x - q.ax) * q.dx + (z - q.az) * q.dz) / q.len2)) : 0
    return Math.hypot(x - (q.ax + q.dx * t), z - (q.az + q.dz * t)) <= q.halfM + padM && Math.abs(q.y0 + (q.y1 - q.y0) * t - y) < 1.8
  })
}

/** True when a pier under elevated deck `y` would punch through a lower overbridge carriageway in a stacked interchange. */
function hitsLowerOverDeck(c: Crossing, list: readonly Crossing[], x: number, y: number, z: number, at: CrossingPlace, padM = 2.0): boolean {
  return spansNear(c, list, at).some((q) => {
    const t = q.len2 > 1e-6 ? Math.max(0, Math.min(1, ((x - q.ax) * q.dx + (z - q.az) * q.dz) / q.len2)) : 0
    const qy = q.y0 + (q.y1 - q.y0) * t
    return qy < y - 2.0 && Math.hypot(x - (q.ax + q.dx * t), z - (q.az + q.dz * t)) <= q.halfM + padM
  })
}

/** Splits a sample sequence into contiguous runs where `keep(s)` holds (preserving join endpoints for clean breaks). */
function filterRuns(line: readonly Sample[], keep: (s: Sample) => boolean): Sample[][] {
  const runs: Sample[][] = []
  let cur: Sample[] = []
  for (const s of line) {
    if (keep(s)) cur.push(s)
    else {
      if (cur.length >= 2) runs.push(cur)
      cur = []
    }
  }
  if (cur.length >= 2) runs.push(cur)
  return runs
}

interface PavedRow extends StreetRow { s: Sample; /** How much of its height comes from the crossing and not from the land. */ own: number; lg: number; rg: number }

/** The kit and the crossing must share a single painted straight, including
 * the pavement UVs. Only the part between the two baked cuts is missing. */
function stationPaving(c: Crossing, at: CrossingPlace): (PavedRow | null)[] {
  const [[a, left, h0, start], [b, right, h1, end]] = c.stationJoin!
  const p = at.world(a, left), q = at.world(b, right)
  const dx = q.x - p.x, dz = q.z - p.z, length = Math.hypot(dx, dz)
  const row = (lat: number, h: number): PavedRow => {
    const t = (lat - left) / (right - left), past = a + t * (b - a), run = start + t * (end - start)
    const rail = at.railY(past) - at.anchor.y
    const s = { past, lat, rail, run, h, x: p.x - at.anchor.x + t * dx, z: p.z - at.anchor.z + t * dz,
      ux: dx / length, uz: dz / length, sideLat: (a - b) / length }
    return { s, along: run, halfL: c.halfM, halfR: c.halfM, left: rail + h, right: rail + h, crown: 0, deck: null, own: 1, lg: -Infinity, rg: -Infinity }
  }
  const edge = PANEL_SIDE_M - 0.15, track = at.track2(c.points[c.mid].past), apron = -PANEL_LOW_M - 0.01
  // The two unpainted shoulders meet the existing flangeway panels. A
  // centimetre of overlap absorbs the station mesh's position quantization.
  return [row(left - .01, h0), row(-5, apron), row(-edge, apron), null,
    row(track + edge, apron), row(track + 5, apron), row(right + .01, h1)]
}

/** The street itself: at its own height on a bridge, under one and on the tracks, elsewhere on the land. */
function layCrossing(c: ProfiledCrossing, line: readonly Sample[], at: CrossingPlace): { rows: (PavedRow | null)[]; ends: number[][] } {
  const [r0, r1] = [c.points[c.lo].run, c.points[c.hi].run], lift = surfaceLift(c), { anchor } = at
  const ends = c.kind === 'over' ? [1, -1].map((f) => deckEnds(c, line, f)) : [[r0, r1], [r0, r1]]
  if (c.stationJoin) return { rows: stationPaving(c, at), ends }
  const ramps = ends.map(([a, b]) => [overbridgeRampM(c, line, a, -1, at), overbridgeRampM(c, line, b, 1, at)] as const)
  const inPanel = (s: Sample) => c.kind === 'level' && s.lat > -PANEL_SIDE_M + 0.15 && s.lat < at.track2(s.past) + PANEL_SIDE_M - 0.15
  // Insert exact panel-edge samples on level crossings so the asphalt meets the crossing deck with zero gap.
  const pts: Sample[] = []
  for (let i = 0; i < line.length; i++) {
    const s = line[i]
    if (c.kind === 'level' && i > 0) {
      const prev = line[i - 1], prevIn = inPanel(prev), curIn = inPanel(s)
      if (prevIn !== curIn) {
        const t2 = at.track2((prev.past + s.past) / 2)
        const edgeLat = Math.abs((prevIn ? s.lat : prev.lat) - (-PANEL_SIDE_M + 0.15)) < Math.abs((prevIn ? s.lat : prev.lat) - (t2 + PANEL_SIDE_M - 0.15))
          ? -PANEL_SIDE_M + 0.15 : t2 + PANEL_SIDE_M - 0.15
        const t = Math.min(1, Math.max(0, (edgeLat - prev.lat) / (s.lat - prev.lat || 1)))
        const mix = (u: number, v: number) => u + (v - u) * t
        const past = mix(prev.past, s.past), lat = edgeLat, w = at.world(past, lat)
        pts.push({
          ...prev, past, lat, h: mix(prev.h, s.h), run: mix(prev.run, s.run),
          x: w.x - anchor.x, z: w.z - anchor.z, rail: at.railY(past) - anchor.y
        })
      }
    }
    pts.push(s)
  }
  const weightAt = (run: number, [a, b]: readonly number[], [rampLo, rampHi]: readonly [number, number]) => {
    // Soldiers Field Road stays in its cut beyond the bridge. The bank
    // next to the tracks is not a valid pavement height for either lane.
    if (c.gradedCut) return smoothstep(Math.max(0, 1 - Math.max(0, a - run, run - b) / 32))
    if (run < a) return smoothstep(1 - Math.min(1, (a - run) / rampLo))
    if (run > b) return smoothstep(1 - Math.min(1, (run - b) / rampHi))
    return 1
  }
  const rows = pts.map((s): PavedRow | null => {
    const [ownL, ownR] = ends.map((e, i) => weightAt(s.run, e, ramps[i])), px = s.uz * c.halfM, pz = -s.ux * c.halfM
    if (inPanel(s)) return null
    const deckY = s.rail + s.h + lift
    let left = deckY, right = deckY
    let lg = -Infinity, rg = -Infinity
    // On overbridge approach ramps, use a unified deck weight across the carriageway so skewed abutments never twist laterally.
    const own = c.kind === 'over' ? Math.max(ownL, ownR) : Math.min(ownL, ownR)
    const wx = s.x + anchor.x, wz = s.z + anchor.z
    if (own < 1 || (c.kind === 'level' && !inPanel(s))) {
      const midRaw = at.ground(wx, wz)
      // Under a viaduct the land beside the bed counts as a bore and has no height. The carriageway beside it goes on.
      const edge = (side: number) => {
        const y = at.ground(wx + side * px, wz + side * pz), lat = s.lat + side * s.sideLat * c.halfM
        return c.kind === 'under' && !Number.isFinite(y) && (lat < -BED_LEFT_M || lat > BED_RIGHT_M) ? midRaw : y
      }
      const lRaw = edge(1), rRaw = edge(-1)
      if (c.kind === 'level') {
        // On skewed level crossings, one road edge can clip inside BED_HALF_M (where roadGround returns -Infinity)
        // right beneath the crossing gate. Never drop the asphalt row — that leaves a raw grass strip cutting the road (B41/N09).
        if (Number.isFinite(midRaw) && midRaw < at.dryM) return null
        const fallback = Number.isFinite(midRaw) ? midRaw : Number.isFinite(lRaw) ? lRaw : Number.isFinite(rRaw) ? rRaw : NaN
        const lUse = Number.isFinite(lRaw) ? lRaw : fallback
        const rUse = Number.isFinite(rRaw) ? rRaw : fallback
        const midUse = Number.isFinite(midRaw) ? midRaw : fallback
        if (Number.isFinite(lUse) && Number.isFinite(rUse) && Number.isFinite(midUse)) {
          lg = Number.isFinite(lRaw) ? lRaw - anchor.y : -Infinity
          rg = Number.isFinite(rRaw) ? rRaw - anchor.y : -Infinity
          const crown = Math.max(0, midUse - (lUse + rUse) / 2)
          const maxCap = Math.max(lUse, midUse, rUse) + 0.15
          const baseL = Math.min(maxCap, lUse + crown) + lift - anchor.y
          const baseR = Math.min(maxCap, rUse + crown) + lift - anchor.y
          const midLift = midUse + lift - anchor.y
          if (own < 1) {
            left = left * ownL + baseL * (1 - ownL)
            right = right * ownR + baseR * (1 - ownR)
          }
          // Never let a level-crossing approach dip underneath Ring0 terrain between the rails and the far blend end,
          // and cap lateral cross-slope so skewed crossings stay flat instead of tilting up toward adjacent buildings (B41/B42/N09).
          if (s.lat < -PANEL_SIDE_M - 0.5 || s.lat > at.track2(s.past) + PANEL_SIDE_M + 0.5) {
            const topEdge = Math.max(left, right, baseL, baseR, midLift)
            const maxCross = Math.min(0.25, c.halfM * 0.03)
            const lowEdge = Math.max(topEdge - maxCross, Math.min(left, right, baseL, baseR))
            left = baseL >= baseR ? topEdge : lowEdge
            right = baseR >= baseL ? topEdge : lowEdge
          }
        } else {
          // Completely inside the ballast bed just outside the panel edge: stay flush with rail level instead of plunging (B42).
          left = s.rail + lift
          right = s.rail + lift
        }
      } else {
        const mid = midRaw
        if (own < 1 && (mid < at.dryM || Math.min(lRaw, rRaw) === -Infinity)) return null
        if (Number.isFinite(lRaw) && Number.isFinite(rRaw) && Number.isFinite(mid)) {
          lg = lRaw - anchor.y
          rg = rRaw - anchor.y
          if (c.kind === 'over') {
            // Ignore rail-bed drop-offs under skewed highway shoulders, cap crown spikes, and keep carriageway flat
            // laterally (no 7.6 m twin-carriageway embankment twist!) — retaining walls hold up the lower outer slope.
            const latL = s.lat + s.sideLat * c.halfM
            const latR = s.lat - s.sideLat * c.halfM
            const lInBed = latL > -BED_LEFT_M && latL < BED_RIGHT_M
            const rInBed = latR > -BED_LEFT_M && latR < BED_RIGHT_M
            const l = lInBed ? mid : lRaw
            const r = rInBed ? mid : rRaw
            const bank = c.banked?.[s.run < r0 ? 0 : 1] ? deckY : -Infinity
            const topG = Math.max(l, mid, r, bank - lift + anchor.y) + lift - anchor.y
            // The common Memorial Drive slab straddles the crown of the
            // approach embankment. Keep both edges above the crown.
            const flat = c.levelApproach && s.run > r1 ? smoothstep(Math.min(1, (line[line.length - 1].run - s.run) / 25)) : 0
            const maxCross = (1 - flat) * Math.max(0.18, Math.min(0.45, c.halfM * 0.04))
            const lowG = Math.max(topG - maxCross, Math.min(l, r) + lift - anchor.y)
            const targetL = l >= r ? topG : lowG
            const targetR = r >= l ? topG : lowG
            left = deckY * own + targetL * (1 - own)
            right = deckY * own + targetR * (1 - own)
            // Never allow an overbridge approach to sink underneath a rising hillside embankment (e.g. Kennedy I-80).
            if (Math.abs(s.lat) > BED_RIGHT_M) {
              left = Math.max(left, targetL)
              right = Math.max(right, targetR)
            }
          } else {
            const crown = Math.max(0, mid - (lRaw + rRaw) / 2)
            const maxCap = Math.max(lRaw, mid, rRaw) + 0.15
            const baseL = Math.min(maxCap, lRaw + crown) + lift - anchor.y
            const baseR = Math.min(maxCap, rRaw + crown) + lift - anchor.y
            left = left * ownL + baseL * (1 - ownL)
            right = right * ownR + baseR * (1 - ownR)
          }
        }
      }
    } else if (c.kind === 'over' && Math.abs(s.lat) > BED_RIGHT_M) {
      // Keep overbridge abutment ends cleanly above rising hillside ground so terrain never slices/chops a deck end.
      const lRaw = at.ground(wx + px, wz + pz), rRaw = at.ground(wx - px, wz - pz), mid = at.ground(wx, wz)
      if (Number.isFinite(mid) && Number.isFinite(lRaw) && Number.isFinite(rRaw)) {
        const topG = Math.max(lRaw, mid, rRaw) + lift - anchor.y
        if (topG > deckY && topG - deckY < 4.5) {
          left = Math.max(left, topG)
          right = Math.max(right, topG)
        }
      }
    }
    // Clamp steep embankment drops directly outside level-crossing panels (e.g. Cambridge B42 where pt[5].h = -2.5 m
    // dives to -1.25 m right beside the rail panel) so the apron meets the flangeway panel without a cliff.
    if (c.kind === 'level') {
      const t2 = at.track2(s.past)
      if (s.lat >= -BED_LEFT_M - 4 && s.lat <= t2 + BED_RIGHT_M && left < s.rail + lift - 0.12) {
        left = s.rail + lift - 0.12
      }
      if (s.lat >= -BED_LEFT_M - 4 && s.lat <= t2 + BED_RIGHT_M && right < s.rail + lift - 0.12) {
        right = s.rail + lift - 0.12
      }
    }
    return { s, along: s.run, halfL: c.halfM, halfR: c.halfM, left, right, crown: 0, deck: null, own, lg, rg }
  })
  if (c.kind === 'over') {
    // 2-pass upward-preserving grade smoother after the topG hillside clamp: eases jagged steps without ever
    // lowering track clearance. On a continuous deck carry the bank grade across the
    // span too, then seat the parapets and soffit against the raised pavement.
    const overMaxGrade = c.cls <= 1 ? 0.07 : 0.08
    const canAdjust = (i: number) => {
      const r = rows[i]
      if (!r || (!c.continuousDeck && Math.abs(r.s.lat) <= BED_RIGHT_M)) return false
      if ((i === 0 || i === rows.length - 1) && r.own < 0.05) return false
      return true
    }
      // Apply each needed grade only between the elevated deck point and the outer pinned endpoint it descends to,
      // so a steep shore drop on one side of a continuous deck never un-clamps the opposite abutment.
      const runGrade: number[] = rows.map(() => overMaxGrade)
      let rStart = 0
      while (rStart < rows.length) {
        if (!canAdjust(rStart)) { rStart++; continue }
        let rEnd = rStart
        while (rEnd + 1 < rows.length && canAdjust(rEnd + 1)) rEnd++
        const pinL = rStart > 0 && rows[rStart - 1] ? rStart - 1 : -1
        const pinR = rEnd + 1 < rows.length && rows[rEnd + 1] ? rEnd + 1 : -1
        const reqRange = (from: number, to: number, yHi: number, yLo: number, dAlong: number) => {
          if (dAlong <= 1e-4 || yHi <= yLo) return
          const g = (yHi - yLo) / dAlong
          if (g <= overMaxGrade) return
          for (let i = from; i <= to; i++) runGrade[i] = Math.max(runGrade[i], g)
        }
        if (pinL >= 0 && pinR >= 0) {
          const a = rows[pinL]!, b = rows[pinR]!
          const span = Math.abs(b.along - a.along)
          reqRange(rStart, rEnd, Math.max(a.left, b.left), Math.min(a.left, b.left), span)
          reqRange(rStart, rEnd, Math.max(a.right, b.right), Math.min(a.right, b.right), span)
        }
        // Also account for elevated bridge-deck points (own >= 0.5) inside the run that exceed the
        // outer pinned ground endpoint (e.g. Cambridge St crossing 15 cresting past the rail bed before descending).
        // On a continuousDeck where both approaches share one run, bound each side to its own bridge abutment
        // (`firstFullDeck` / `lastFullDeck`) so a steep shore drop on one side never un-clamps the opposite abutment.
        let firstFullDeck = rEnd, lastFullDeck = rStart
        if (c.continuousDeck) {
          firstFullDeck = -1
          lastFullDeck = -1
          for (let i = rStart; i <= rEnd; i++) {
            if (rows[i]!.own < 0.99) continue
            if (firstFullDeck < 0) firstFullDeck = i
            lastFullDeck = i
          }
          if (firstFullDeck < 0) { firstFullDeck = rEnd; lastFullDeck = rStart }
        }
        for (let i = rStart; i <= rEnd; i++) {
          const r = rows[i]!
          if (r.own < 0.5) continue
          if (i <= firstFullDeck && pinL >= 0 && rows[pinL]!.own < 0.05) {
            const a = rows[pinL]!, d = Math.abs(r.along - a.along)
            reqRange(rStart, i, r.left, a.left, d); reqRange(rStart, i, r.right, a.right, d)
          }
          if (i >= lastFullDeck && pinR >= 0 && rows[pinR]!.own < 0.05) {
            const b = rows[pinR]!, d = Math.abs(b.along - r.along)
            reqRange(i, rEnd, r.left, b.left, d); reqRange(i, rEnd, r.right, b.right, d)
          }
        }
        rStart = rEnd + 1
      }
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 1; i < rows.length; i++) {
        const prev = rows[i - 1], cur = rows[i]
        if (!prev || !cur || !canAdjust(i)) continue
        const maxDrop = Math.abs(cur.along - prev.along) * runGrade[i]
        if (prev.left - cur.left > maxDrop) cur.left = prev.left - maxDrop
        if (prev.right - cur.right > maxDrop) cur.right = prev.right - maxDrop
      }
      for (let i = rows.length - 2; i >= 0; i--) {
        const cur = rows[i], next = rows[i + 1]
        if (!cur || !next || !canAdjust(i)) continue
        const maxDrop = Math.abs(next.along - cur.along) * runGrade[i]
        if (next.left - cur.left > maxDrop) cur.left = next.left - maxDrop
        if (next.right - cur.right > maxDrop) cur.right = next.right - maxDrop
      }
      const nextL = rows.map((r) => r?.left ?? 0)
      const nextR = rows.map((r) => r?.right ?? 0)
      for (let i = 1; i + 1 < rows.length; i++) {
        const prev = rows[i - 1], cur = rows[i], next = rows[i + 1]
        if (!prev || !cur || !next || !canAdjust(i) || cur.own >= 1 || runGrade[i] > overMaxGrade) continue
        const dPrev = Math.abs(cur.along - prev.along), dNext = Math.abs(next.along - cur.along)
        const span = dPrev + dNext
        if (span <= 1e-4) continue
        const interpL = (prev.left * dNext + next.left * dPrev) / span
        const interpR = (prev.right * dNext + next.right * dPrev) / span
        if (interpL > cur.left) nextL[i] = 0.5 * cur.left + 0.5 * interpL
        if (interpR > cur.right) nextR[i] = 0.5 * cur.right + 0.5 * interpR
      }
      for (let i = 1; i + 1 < rows.length; i++) {
        if (rows[i] && canAdjust(i) && rows[i]!.own < 1 && runGrade[i] <= overMaxGrade) {
          rows[i]!.left = nextL[i]
          rows[i]!.right = nextR[i]
        }
      }
    }
    // A verified source-node handoff uses the already solved road's whole
    // cross-section. Blend its grade back over the approach, never the deck core.
    for (const joint of at.joints ?? []) {
      const end = rows.find(r => r && Math.abs(r.s.run - joint.run) < 1e-6)
      if (!end || end.own >= 1) continue
      const y = joint.y + lift - anchor.y
      for (const r of rows) if (r && r.own < 1) {
        const floor = y - Math.abs(r.along - end.along) * 0.05
        r.left = Math.max(r.left, floor); r.right = Math.max(r.right, floor)
      }
      end.left = end.right = y
      if (joint.lx !== undefined && joint.lz !== undefined) {
        end.s.uz = joint.lx; end.s.ux = -joint.lz
      }
    }
    if (c.continuousDeck) for (const r of rows) {
      if (!r || r.own < 1) continue
      r.left = r.right = Math.max(r.left, r.right)
      r.s.h = r.left - lift - r.s.rail
    }
  } else {
    if (at.river && !c.riverBankPath) {
      // Any level/under crossing approach that crosses a river uses the same
      // bank heights and freeboard as town-road river bridges (legRoads.decks).
      const heights = decks(pts.map((p) => ({ x: p.x + anchor.x, z: p.z + anchor.z })), at.ground, at.river, STEP_M)
      rows.forEach((r, i) => {
        const h = heights[i]
        if (!r || (r.own >= 1 && c.kind !== 'level') || h === null || !Number.isFinite(h)) return
        r.deck = r.left = r.right = h + lift - anchor.y
      })
      // Run the raised deck back onto both banks without moving the rail panels.
      for (const step of [1, -1]) {
        let approach = -Infinity, bank = -Infinity
        for (let i = step > 0 ? 0 : rows.length - 1; i >= 0 && i < rows.length; i += step) {
          const r = rows[i], prev = rows[i - step]
          if (!r || (r.own >= 1 && c.kind !== 'level')) approach = -Infinity
          else if (r.deck !== null) bank = approach = r.deck
          else if (prev && Number.isFinite(approach)) {
            approach -= Math.abs(r.along - prev.along) * 0.08
            // Keep the short link from the crossing panels to the deck
            // above the old dip into the riverbed.
            if (r.own >= 1) approach = Math.max(approach, Math.min(bank, r.s.rail + lift))
            r.left = Math.max(r.left, approach)
            r.right = Math.max(r.right, approach)
          }
        }
      }
    }
    const nearest = (run: number) => rows.reduce<PavedRow | null>((m, r) => (r && (!m || Math.abs(r.along - run) < Math.abs(m.along - run)) ? r : m), null)
    const joints = (at.joints ?? []).flatMap(({ run, y }) => { const r = nearest(run); return r && r.own < 1 && Math.abs(r.along - run) < STEP_M ? [{ along: r.along, y: y + lift - anchor.y }] : [] })
    levelStreet(rows, [...rows.flatMap((r) => (r && r.own >= 1 ? [{ along: r.along, y: null }] : [])), ...joints])
    if (c.kind === 'level') {
      // Lift segment midpoints & edges over any intermediate Ring0 terrain ridge between 3 m samples (mirrors legRoads.ts midBumps).
      const bump = new Float64Array(rows.length)
      for (let i = 1; i < rows.length; i++) {
        const prev = rows[i - 1], cur = rows[i]
        if (!prev || !cur) continue
        const pT2 = at.track2(prev.s.past), cT2 = at.track2(cur.s.past)
        const outApron = (prev.s.lat < -PANEL_SIDE_M - 0.5 || prev.s.lat > pT2 + PANEL_SIDE_M + 0.5) && (cur.s.lat < -PANEL_SIDE_M - 0.5 || cur.s.lat > cT2 + PANEL_SIDE_M + 0.5)
        if (!outApron) continue
        for (const t of [0.25, 0.5, 0.75]) {
          const sx = prev.s.x + (cur.s.x - prev.s.x) * t, sz = prev.s.z + (cur.s.z - prev.s.z) * t
          const ux = prev.s.ux + (cur.s.ux - prev.s.ux) * t, uz = prev.s.uz + (cur.s.uz - prev.s.uz) * t
          const uLen = Math.hypot(ux, uz) || 1
          const px = (uz / uLen) * c.halfM, pz = -(ux / uLen) * c.halfM
          const wx = sx + anchor.x, wz = sz + anchor.z
          const gMid = at.ground(wx, wz), gL = at.ground(wx + px, wz + pz), gR = at.ground(wx - px, wz - pz)
          if (!Number.isFinite(gMid) || !Number.isFinite(gL) || !Number.isFinite(gR)) continue
          const maxG = Math.min(Math.max(gMid, gL, gR), gMid + 1.8) + lift - anchor.y
          const segL = prev.left + (cur.left - prev.left) * t
          const segR = prev.right + (cur.right - prev.right) * t
          const need = maxG - Math.min(segL, segR)
          if (need > 0) {
            if (need > bump[i - 1]) bump[i - 1] = need
            if (need > bump[i]) bump[i] = need
          }
        }
      }
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i]
        if (!r) continue
        if (bump[i] > 0) {
          r.left += bump[i]
          r.right += bump[i]
        }
        // Keep sloping rural/farm level-crossing approaches clearly above both cross-slope terrain edges
        // so coarser terrain triangle diagonals cannot slice or pinch the ribbon from overhead/window angles.
        const t2 = at.track2(r.s.past)
        if (c.cls >= PATH_CLS && (r.s.lat < -PANEL_SIDE_M - 1.5 || r.s.lat > t2 + PANEL_SIDE_M + 1.5)) {
          const px = r.s.uz * c.halfM, pz = -r.s.ux * c.halfM
          const wx = r.s.x + anchor.x, wz = r.s.z + anchor.z
          const gMid = at.ground(wx, wz), gL = at.ground(wx + px, wz + pz), gR = at.ground(wx - px, wz - pz)
          if (Number.isFinite(gMid) && Number.isFinite(gL) && Number.isFinite(gR)) {
            const minEdgeY = Math.max(gMid, gL, gR) + lift + 0.06 - anchor.y
            r.left = Math.max(r.left, minEdgeY)
            r.right = Math.max(r.right, minEdgeY)
          }
        }
      }
    }
  }
  if (c.kind !== 'level' || c.cls >= PATH_CLS) return { rows, ends }
  // Exact panel edges were inserted above. Keep them and every connecting
  // street fixed, and refine only the open approaches outside the track bed.
  const runs = new Set(c.points.map(p => p.run))
  const pins = pts.flatMap((p, i) => runs.has(p.run) ? [i] : [])
  const approach = curveRows<PavedRow, Sample>(rows, pins, c.halfM, 0.35, r => r.s,
    i => !!at.joints?.some(j => j.run >= pts[pins[i - 1]].run - c.halfM && j.run <= pts[pins[i + 1]].run + c.halfM),
    r => r.s.lat <= -BED_LEFT_M || r.s.lat >= BED_RIGHT_M,
    (a, b, mix, offset) => {
      const run = mix(a.along, b.along), p = a.s, q = b.s, side = offset / (q.run - p.run)
      const past = mix(p.past, q.past) + (q.lat - p.lat) * side
      const lat = mix(p.lat, q.lat) - (q.past - p.past) * side
      const s = { ...p, past, lat, run, rail: mix(p.rail, q.rail), h: mix(p.h, q.h) }
      return { ...a, s, along: run, left: mix(a.left, b.left), right: mix(a.right, b.right),
        own: mix(a.own, b.own), lg: mix(a.lg, b.lg), rg: mix(a.rg, b.rg) }
    },
    (s, a, b, len) => { s.sideLat = (a.past - b.past) / len })
  return { rows: approach, ends }
}

/** The middle of the street of a crossing as it is drawn, in world metres. */
export function crossingHeights(c: Crossing, at: CrossingPlace): ({ x: number; z: number; y: number } | null)[] {
  const line = sampleStreet(c, at)
  if (c.kind === 'over') holdDeckHeight(c, line)
  return layCrossing(c, line, at).rows.map((r) => r && { x: r.s.x + at.anchor.x, z: r.s.z + at.anchor.z, y: (r.left + r.right) / 2 - surfaceLift(c) + at.anchor.y })
}

/** Actual asphalt triangles, in world metres, for full-width bridge clearance.
 * Unlike crossingHeights this retains each side's final paved elevation.
 */
export function crossingRoadFaces(c: Crossing, at: CrossingPlace): [number, number, number][][] {
  if (c.kind !== 'under') return []
  const line = sampleStreet(c, at), { rows } = layCrossing(c, line, at)
  const faces: [number, number, number][][] = []
  let prev: [number, number, number][] | null = null
  for (const r of rows) {
    if (!r) { prev = null; continue }
    const { s } = r, px = s.uz * c.halfM, pz = -s.ux * c.halfM
    const pair: [number, number, number][] = [[s.x + px + at.anchor.x, r.left + at.anchor.y, s.z + pz + at.anchor.z], [s.x - px + at.anchor.x, r.right + at.anchor.y, s.z - pz + at.anchor.z]]
    if (prev) faces.push([prev[0], prev[1], pair[1]], [prev[0], pair[1], pair[0]])
    prev = pair
  }
  return faces
}

function paintedLevel(c: Crossing, at: CrossingPlace): boolean {
  // Match the road material's major-street paint classes (0 through 4).
  return !at.northeast && c.kind === 'level' && Boolean(at.steelBridges) && c.cls <= 4 && !c.stationJoin
}

function levelRoadEdges(
  c: Crossing,
  r: { s: Sample; left: number; right: number },
  at: CrossingPlace,
  lift: number
): { left: number; right: number } {
  const { s } = r, px = s.uz * c.halfM, pz = -s.ux * c.halfM
  let { left, right } = r
  const t2 = at.track2(s.past)
  const distOutOf = (lat: number) =>
    lat >= t2 + PANEL_SIDE_M ? lat - (t2 + PANEL_SIDE_M)
    : lat <= -PANEL_SIDE_M ? -PANEL_SIDE_M - lat
    : -1
  // Evaluate distance to the track panel per road edge so skewed crossing corners
  // taper down flush to the rail/panel edge instead of hovering above ballast (N09).
  const latL = s.lat + s.sideLat * c.halfM
  const latR = s.lat - s.sideLat * c.halfM
  const distL = distOutOf(latL)
  const distR = distOutOf(latR)
  const apronY = s.rail - PANEL_LOW_M - 0.01
  const wx = s.x + at.anchor.x, wz = s.z + at.anchor.z
  const gL = at.ground(wx + px, wz + pz), gR = at.ground(wx - px, wz - pz), gM = at.ground(wx, wz)
  const floorL = Number.isFinite(gL) ? Math.max(gL, Number.isFinite(gM) ? gM : gL) + lift - at.anchor.y : -Infinity
  const floorR = Number.isFinite(gR) ? Math.max(gR, Number.isFinite(gM) ? gM : gR) + lift - at.anchor.y : -Infinity
  const floorTop = Math.max(floorL, floorR)
  const maxCross = Math.min(0.25, c.halfM * 0.03)
  const taperEdge = (y: number, dist: number, gEdge: number, floorEdge: number, flatFloor: number): number => {
    if (dist <= 0.15) return apronY
    if (dist < 3.0) {
      const w = smoothstep((dist - 0.15) / 2.85)
      const target = apronY + (y - apronY) * w
      const edgeFloor = Number.isFinite(gEdge) && dist > 1.2 ? gEdge + lift - at.anchor.y : -Infinity
      return Math.max(edgeFloor, Math.min(y, target))
    }
    return Math.max(Math.min(distL, distR) >= 3.0 ? flatFloor : floorEdge, y)
  }
  const flatFloorL = Number.isFinite(floorTop) ? Math.max(floorL, floorTop - maxCross) : -Infinity
  const flatFloorR = Number.isFinite(floorTop) ? Math.max(floorR, floorTop - maxCross) : -Infinity
  left = taperEdge(left, distL, gL, floorL, flatFloorL)
  right = taperEdge(right, distR, gR, floorR, flatFloorR)
  return { left, right }
}

function paveStreet(acc: Acc, c: Crossing, line: readonly Sample[], list: readonly Crossing[], at: CrossingPlace): void {
  const lift = surfaceLift(c), { rows, ends } = layCrossing(c, line, at)
  const isPath = c.cls >= PATH_CLS, code = isPath ? SURF_PLAIN : ROAD_MARK_CODE + c.cls
  // Where the panel carries the street markings, keep its overlapping apron painted too.
  const inPanelLat = (lat: number, past: number) =>
    c.kind === 'level' && !paintedLevel(c, at) && lat > -PANEL_SIDE_M + 0.15 && lat < at.track2(past) + PANEL_SIDE_M - 0.15
  // A skew approach can have one corner over a rail while the other is
  // still above the grass. Split the asphalt along the apron so its slope
  // ends before the rail, without lowering the opposite shoulder.
  const apron = paintedLevel(c, at) ? new Map<number, { distance: number; y: number }>() : null
  const pave = (a: number, b: number, d: number) => {
    if (!apron) return upTri(acc, a, b, d)
    const ids = [a, b, d]
    const outside = ids.map(i => apron.get(i)!.distance > 0)
    const lone = outside.findIndex((v, i) => v !== outside[(i + 1) % 3] && v !== outside[(i + 2) % 3])
    if (lone === -1) return upTri(acc, a, b, d)
    const i = ids[lone], j = ids[(lone + 1) % 3], k = ids[(lone + 2) % 3]
    const cut = (to: number) => {
      const p = apron.get(i)!, q = apron.get(to)!
      const t = p.distance / (p.distance - q.distance)
      const mix = (u: number, v: number) => u + (v - u) * t
      const x = mix(acc.pos[3 * i], acc.pos[3 * to]), z = mix(acc.pos[3 * i + 2], acc.pos[3 * to + 2])
      const across = mix(acc.span[2 * i], acc.span[2 * to]), along = mix(acc.span[2 * i + 1], acc.span[2 * to + 1])
      return pushVert(acc, x, mix(p.y, q.y), z, 0, 1, 0, [c.halfM / 16, c.oneway ? 1 : 0, 0], code, across, along)
    }
    const u = cut(j), v = cut(k)
    upTri(acc, i, u, v)
    upTri(acc, u, j, k)
    upTri(acc, u, k, v)
  }
  let before: [number, number] | null = null
  let prevEdge: { bridge: boolean; lx: number; lz: number; ly: number; lg: number; rx: number; rz: number; ry: number; rg: number; run: number; ownL: number; ownR: number; ux: number; uz: number; rail: number } | null = null
  const hwSamples: HighwayFurnitureSample[] = []
  const wantHw = Boolean(at.furniture && c.kind === 'over' && (c.cls <= 1 || (c.cls === 5 && c.oneway)))
  let afterNull = false
  const emitLevelEndCap = (lx: number, ly: number, lz: number, rx: number, ry: number, rz: number, run: number, nx: number, nz: number, rail: number) => {
    const foot = Math.min(ly, ry, rail) - 0.5
    if (Math.max(ly, ry) - (rail - PANEL_LOW_M - 0.02) > 0.04) {
      streetWall(acc, [lx, ly, lz], [rx, ry, rz], foot, foot, run, run + c.halfM * 2, nx, nz)
    }
  }
  // Extend the shorter corner of skewed level crossings along the road edge all the way
  // to the track-panel seam so white edge lines never stop short in grass/ballast (R10 / #838, R12).
  const extendSkewCorner = (
    r: PavedRow,
    other: PavedRow,
    isEntering: boolean,
    pair: [number, number],
    curY: [number, number],
    curG: [number, number]
  ): boolean => {
    const dr = isEntering ? r.s.run - other.s.run : other.s.run - r.s.run
    if (Math.abs(dr) < 1e-4) return false
    const dlatDrun = isEntering ? (r.s.lat - other.s.lat) / dr : (other.s.lat - r.s.lat) / dr
    if (Math.abs(dlatDrun) < 0.02) return false
    const { s } = r
    const t2 = at.track2(s.past)
    const edgeLat = s.lat < t2 * 0.5 ? -PANEL_SIDE_M + 0.15 : t2 + PANEL_SIDE_M - 0.15
    const px = s.uz * c.halfM, pz = -s.ux * c.halfM
    let extended = false
    for (const k of [0, 1] as const) {
      const sign = k === 0 ? 1 : -1
      const latE = s.lat + sign * s.sideLat * c.halfM
      const short = isEntering
        ? (dlatDrun > 0 ? latE < edgeLat - 0.01 : latE > edgeLat + 0.01)
        : (dlatDrun > 0 ? latE > edgeLat + 0.01 : latE < edgeLat - 0.01)
      if (!short) continue
      const delta = (edgeLat - latE) / dlatDrun
      if (!Number.isFinite(delta) || Math.abs(delta) > 20) continue
      if (isEntering ? delta <= 0.01 : delta >= -0.01) continue
      const ex = s.x + sign * px + s.ux * delta
      const ez = s.z + sign * pz + s.uz * delta
      // The corner of a wide, skew road can reach many metres along a sloping
      // railway. Project it onto the track tangent before seating it on the panel.
      const rail = at.world(s.past, 0), ahead = at.world(s.past + 1, 0)
      const dx = ahead.x - rail.x, dz = ahead.z - rail.z
      const along = ((ex + at.anchor.x - rail.x) * dx + (ez + at.anchor.z - rail.z) * dz) / (dx * dx + dz * dz || 1)
      const apronY = at.railY(s.past + along) - at.anchor.y - PANEL_LOW_M - 0.01
      const erun = s.run + delta
      const tint: Vec3 = [c.halfM / 16, c.oneway ? 1 : 0, 0]
      const extIdx = pushVert(acc, ex, apronY, ez, 0, 1, 0, tint, code, sign * c.halfM, erun)
      // Ensure white edge lines at span.x = ±(halfM - 0.45) stay painted right up to the panel seam
      // instead of fading across the skew triangle via interpolated tint.b from the opposite corner.
      acc.tint[pair[0] * 4 + 2] = 0
      acc.tint[pair[1] * 4 + 2] = 0
      apron?.set(extIdx, { distance: -0.15, y: apronY })
      pave(pair[0], pair[1], extIdx)
      const gCur = Number.isFinite(curG[k]) ? curG[k] : Math.min(curY[k], s.rail) - 1.2
      const gExt = Math.min(apronY, s.rail) - 1.2
      const wallFrom = 0.08
      if (Math.max(curY[k] - gCur, apronY - gExt) - lift >= wallFrom) {
        const pStart: Vec3 = isEntering ? [s.x + sign * px, curY[k], s.z + sign * pz] : [ex, apronY, ez]
        const pEnd: Vec3 = isEntering ? [ex, apronY, ez] : [s.x + sign * px, curY[k], s.z + sign * pz]
        const run0 = isEntering ? s.run : erun
        const run1 = isEntering ? erun : s.run
        if (!blocksOtherCrossing(c, list, pStart[0], pStart[2], pEnd[0], pEnd[2], Math.min(gCur, gExt) - STREET_WALL_FOOT_M, Math.max(curY[k], apronY), at)) {
          streetWall(acc, pStart, pEnd, (isEntering ? gCur : gExt) - STREET_WALL_FOOT_M, (isEntering ? gExt : gCur) - STREET_WALL_FOOT_M, run0, run1, s.uz * sign, -s.ux * sign)
        }
      }
      extended = true
    }
    return extended
  }
  let prevExtEnd = false
  for (let ri = 0; ri < rows.length; ri++) {
    const r = rows[ri]
    if (!r) {
      if (c.kind === 'level' && !isPath && prevEdge && !prevExtEnd) {
        emitLevelEndCap(prevEdge.lx, prevEdge.ly, prevEdge.lz, prevEdge.rx, prevEdge.ry, prevEdge.rz, prevEdge.run, prevEdge.ux, prevEdge.uz, prevEdge.rail)
      }
      before = null; prevEdge = null; afterNull = true; prevExtEnd = false; continue
    }
    const { s, own, lg, rg } = r, px = s.uz * c.halfM, pz = -s.ux * c.halfM
    let { left, right } = r
    if (c.kind === 'level') {
      ({ left, right } = levelRoadEdges(c, r, at, lift))
    }
    const wasAfterNull = afterNull
    afterNull = false
    const plainL = inPanelLat(s.lat + s.sideLat * c.halfM, s.past)
    const plainR = inPanelLat(s.lat - s.sideLat * c.halfM, s.past)
    const tintL: Vec3 = isPath ? PATH : [c.halfM / 16, c.oneway ? 1 : 0, plainL ? 1 : 0]
    const tintR: Vec3 = isPath ? PATH : [c.halfM / 16, c.oneway ? 1 : 0, plainR ? 1 : 0]
    const pair: [number, number] = [
      pushVert(acc, s.x + px, left, s.z + pz, 0, 1, 0, tintL, code, c.halfM, s.run),
      pushVert(acc, s.x - px, right, s.z - pz, 0, 1, 0, tintR, code, -c.halfM, s.run)
    ]
    if (apron) {
      const t2 = at.track2(s.past), side = s.lat < t2 / 2 ? -1 : 1
      const out = side * (s.lat - (side > 0 ? t2 : 0)) - PANEL_SIDE_M
      const skew = side * s.sideLat * c.halfM, y = s.rail - PANEL_LOW_M - 0.01
      apron.set(pair[0], { distance: out + skew, y })
      apron.set(pair[1], { distance: out - skew, y })
    }
    prevExtEnd = false
    if (c.kind === 'level' && !isPath) {
      let extStart = false
      if (wasAfterNull && rows[ri + 1]) {
        extStart = extendSkewCorner(r, rows[ri + 1]!, false, pair, [left, right], [lg, rg])
      }
      if (!extStart && wasAfterNull) {
        emitLevelEndCap(s.x + px, left, s.z + pz, s.x - px, right, s.z - pz, s.run, -s.ux, -s.uz, s.rail)
      }
      if (ri + 1 < rows.length && rows[ri + 1] === null && ri > 0 && rows[ri - 1]) {
        prevExtEnd = extendSkewCorner(r, rows[ri - 1]!, true, pair, [left, right], [lg, rg])
      }
    }
    if (before) {
      pave(before[0], before[1], pair[1])
      pave(before[0], pair[1], pair[0])
      if (c.kind === 'over' && prevEdge) {
        if (Math.min(prevEdge.ownL, own) < 1 && (s.run <= ends[0][0] - WING_M + STEP_M || s.run >= ends[0][1] + WING_M - STEP_M)) {
          rampRetainingWall(acc, [prevEdge.lx, prevEdge.lz], [s.x + px, s.z + pz], prevEdge.ly, left, prevEdge.lg, lg, s.uz, -s.ux, prevEdge.run, s.run)
        }
        if (Math.min(prevEdge.ownR, own) < 1 && (s.run <= ends[1][0] - WING_M + STEP_M || s.run >= ends[1][1] + WING_M - STEP_M)) {
          rampRetainingWall(acc, [s.x - px, s.z - pz], [prevEdge.rx, prevEdge.rz], right, prevEdge.ry, rg, prevEdge.rg, -s.uz, s.ux, s.run, prevEdge.run)
        }
      }
    }
    if (prevEdge?.bridge && r.deck !== null) {
      const bottom = r.deck - 0.6, back = prevEdge.ly - 0.6
      quad(acc, [[prevEdge.lx, back, prevEdge.lz], [prevEdge.rx, back, prevEdge.rz], [s.x - px, bottom, s.z - pz], [s.x + px, bottom, s.z + pz]], [0, -1, 0], SOFFIT, SURF_PLAIN)
      streetWall(acc, [prevEdge.lx, prevEdge.ly, prevEdge.lz], [s.x + px, left, s.z + pz], back, bottom, prevEdge.run, s.run, s.uz, -s.ux)
      streetWall(acc, [prevEdge.rx, prevEdge.ry, prevEdge.rz], [s.x - px, right, s.z - pz], back, bottom, prevEdge.run, s.run, -s.uz, s.ux)
    } else if (before && prevEdge && c.kind !== 'over' && !isPath && (c.kind === 'level' || (own < 1 && prevEdge.ownL < 1))) for (const k of [0, 1] as const) {
      const [y0, y1, rawG0, rawG1] = k ? [prevEdge.ry, right, prevEdge.rg, rg] : [prevEdge.ly, left, prevEdge.lg, lg], sign = k ? -1 : 1
      let g0 = rawG0, g1 = rawG1
      if (!Number.isFinite(g0) && Number.isFinite(g1)) g0 = g1
      else if (!Number.isFinite(g1) && Number.isFinite(g0)) g1 = g0
      if (!Number.isFinite(g0) || !Number.isFinite(g1)) {
        if (c.kind !== 'level') continue
        // Ground missing beside the rails (N10/N12): extend a finite stone wingwall skirt down from the apron
        // rather than emitting -Infinity vertices or leaving a floating slab with an open hole underneath.
        g0 = Math.min(y0, s.rail) - 1.2
        g1 = Math.min(y1, s.rail) - 1.2
      }
      const wallFrom = c.kind === 'level' ? 0.08 : STREET_WALL_FROM_M
      if (Math.max(y0 - g0, y1 - g1) - lift < wallFrom) continue
      const p = k ? [prevEdge.rx, y0, prevEdge.rz] : [prevEdge.lx, y0, prevEdge.lz], q = k ? [s.x - px, y1, s.z - pz] : [s.x + px, y1, s.z + pz]
      if (blocksOtherCrossing(c, list, p[0], p[2], q[0], q[2], Math.min(g0, g1) - STREET_WALL_FOOT_M, Math.max(y0, y1), at)) continue
      streetWall(acc, p, q, g0 - STREET_WALL_FOOT_M, g1 - STREET_WALL_FOOT_M, prevEdge.run, s.run, s.uz * sign, -s.ux * sign)
    }
    if (wantHw) {
      const elevated = own >= 0.98
      const lx = s.x + px, lz = s.z + pz, rx = s.x - px, rz = s.z - pz
      const sharedL = elevated && nearOtherOverDeck(c, list, lx + s.uz * 0.5, left, lz - s.ux * 0.5, at, 1.4)
      const sharedR = elevated && nearOtherOverDeck(c, list, rx - s.uz * 0.5, right, rz + s.ux * 0.5, at, 1.4)
      hwSamples.push({
        lx, ly: left, lz,
        rx, ry: right, rz,
        lg, rg,
        elevated,
        sharedL,
        sharedR,
        approach: !elevated,
        cls: c.cls,
        oneway: c.oneway,
        along: s.run
      })
    }
    before = pair
    prevEdge = { bridge: r.deck !== null, lx: s.x + px, lz: s.z + pz, ly: left, lg, rx: s.x - px, rz: s.z - pz, ry: right, rg, run: s.run, ownL: own, ownR: own, ux: s.ux, uz: s.uz, rail: s.rail }
  }
  if (wantHw && hwSamples.length >= 2) at.furniture!.addRun(hwSamples)
}

const runAt = (line: readonly Sample[], lat: number) => line.reduce((m, s) => (Math.abs(s.lat - lat) < Math.abs(m.lat - lat) ? s : m))

/** The place at a run of the street, between its samples. */
function sampleAt(line: readonly Sample[], run: number): Sample {
  const i = Math.max(1, line.findIndex((s) => s.run >= run)), a = line[i - 1], b = line[i], t = Math.min(1, Math.max(0, (run - a.run) / (b.run - a.run || 1))), mix = (u: number, v: number) => u + (v - u) * t
  return { ...a, past: mix(a.past, b.past), lat: mix(a.lat, b.lat), h: mix(a.h, b.h), run: mix(a.run, b.run), x: mix(a.x, b.x), z: mix(a.z, b.z), rail: mix(a.rail, b.rail) }
}

/** The run of the street where it stands this far right of the line. */
function runTo(line: readonly Sample[], lat: number): number {
  const i = line.findIndex((s, k) => k > 0 && (s.lat - lat) * (line[k - 1].lat - lat) <= 0)
  if (i < 0) return runAt(line, lat).run
  const a = line[i - 1], b = line[i]
  return a.run + ((b.run - a.run) * (lat - a.lat)) / (b.lat - a.lat || 1)
}

/** The street between two runs, cut at both. */
function stretch(line: readonly Sample[], from: number, to: number): Sample[] {
  const a = Math.max(from, line[0].run), b = Math.min(to, line[line.length - 1].run)
  return b - a < 0.05 ? [] : [sampleAt(line, a), ...line.filter((s) => s.run > a + 0.01 && s.run < b - 0.01), sampleAt(line, b)]
}

const deckOut = (c: Crossing, f: number) => {
  // The side of the higher distance is on the left of a street that runs to the right of the line.
  const up = c.points[c.hi].lat > c.points[c.lo].lat, isPath = c.cls >= PATH_CLS
  return c.halfM + (isPath ? 0.2 : c.pave[(f > 0) === up ? 1 : 0] ? 2 : 0.6)
}

/** Whether a square end of the deck would reach over the bed. Such an end lies along the tracks, every other one across its street. */
const endsOverBed = (c: Crossing, s: Sample) => [1, -1].some((f) => { const lat = s.lat + s.sideLat * f * deckOut(c, f); return lat > -BED_LEFT_M && lat < BED_RIGHT_M })

/** First and last run of the deck on one side of the street (`f` 1 is its left). The side that would end over the bed goes on to the abutment. */
function deckEnds(c: Crossing, all: readonly Sample[], f: number): [number, number] {
  const off = f * deckOut(c, f), runs = [c.points[c.lo].run, c.points[c.hi].run] as const, reach = Math.abs(off) * Math.sqrt(1 / MIN_SINE ** 2 - 1)
  const end = (k: 0 | 1): number => {
    const at0 = sampleAt(all, runs[k])
    if (c.stairs[k] || !endsOverBed(c, at0)) return runs[k]
    const out = k ? 1 : -1, wall = at0.lat, inward = Math.sign(sampleAt(all, runs[1 - k]).lat - wall), last = all[all.length - 1].run
    let run = runs[k]
    for (let d = 0; d <= reach; d += 0.5) {
      const at = runs[k] + out * d
      if (at < 0 || at > last) break
      run = at
      const s = sampleAt(all, at)
      if ((s.lat + s.sideLat * off - wall) * inward <= 0) break
    }
    return run
  }
  return [end(0), end(1)]
}

/** Where one side of a deck goes on past its end, the street does not come down yet: the tracks are still below. */
function holdDeckHeight(c: Crossing, line: Sample[]): void {
  const ends = [1, -1].map((f) => deckEnds(c, line, f)), a = sampleAt(line, c.points[c.lo].run), b = sampleAt(line, c.points[c.hi].run)
  const from = Math.min(...ends.map(([e]) => e)), to = Math.max(...ends.map(([, e]) => e))
  for (const s of line) if (s.run >= from - STEP_M && s.run < a.run) s.h = Math.max(s.h, a.h)
  else if (s.run > b.run && s.run <= to + STEP_M) s.h = Math.max(s.h, b.h)
}

/** BU Bridge. Follow the same street samples as the pavement, including the skew over the railway. */
function throughArch(acc: Acc, line: readonly Sample[], arch: NonNullable<ProfiledCrossing['arch']>, half: number, top: (s: Sample) => number): void {
  const a = runTo(line, arch.start), b = runTo(line, arch.end), panels = 16
  const ribs = Array.from({ length: panels + 1 }, (_, i) => sampleAt(line, a + (b - a) * i / panels))
  const green = rgb(0x567568), edge = half - .55
  const crown = (s: Sample) => {
    const t = (s.run - a) / (b - a)
    return top(s) + .3 + arch.rise * 4 * t * (1 - t)
  }
  for (const off of [-edge, edge]) {
    for (const height of [0, -2.1]) {
      const y = (s: Sample) => crown(s) + height
      for (const f of [-1, 1]) {
        strip(acc, ribs, s => [off + f * .22, y(s) - .28], s => [off + f * .22, y(s) + .28], [f, 0], green, SURF_PLAIN)
        strip(acc, ribs, s => [off - .22, y(s) + f * .28], s => [off + .22, y(s) + f * .28], [0, f], green, SURF_PLAIN)
      }
    }
    for (const s of ribs) {
      boxOn(acc, s, .16, .17, off, crown(s) - 2.1, crown(s), green, SURF_PLAIN)
      if (crown(s) > top(s) + 2.1) boxOn(acc, s, .075, .075, off, top(s), crown(s) - 2.1, STEEL, SURF_PLAIN)
    }
  }
  for (const s of ribs.slice(5, -5)) boxOn(acc, s, .18, edge, 0, crown(s) - .25, crown(s) + .12, green, SURF_PLAIN)
}

/** A bridge over the line: deck, parapets, a screen over the wires, abutments with wing walls, piers beside the tracks, stairs. */
function buildDeck(acc: Acc, c: ProfiledCrossing, all: readonly Sample[], list: readonly Crossing[], at: CrossingPlace): void {
  const isPath = c.cls >= PATH_CLS, up = c.points[c.hi].lat > c.points[c.lo].lat, lift = surfaceLift(c)
  const [r0, r1] = [c.points[c.lo].run, c.points[c.hi].run], line = all.filter((s) => s.run >= r0 - 0.01 && s.run <= r1 + 0.01)
  if (line.length < 2) return
  const depth = isPath ? 0.55 : 0.8, top = (s: Sample) => s.rail + s.h + lift, ground = (s: Sample, off = 0) => at.ground(s.x + s.uz * off + at.anchor.x, s.z - s.ux * off + at.anchor.z) - at.anchor.y
  if (c.arch) throughArch(acc, line, c.arch, c.halfM, top)
  const paved = up ? [c.pave[1], c.pave[0]] : [c.pave[0], c.pave[1]]
  const edge = [1, -1].map((f, k) => ({ f, out: deckOut(c, f), walk: paved[k], ends: deckEnds(c, all, f) }))
  const steelDeck = Boolean(at.steelBridges && !isPath && c.cls <= 1)
  const abutCol = at.steelBridges ? GRANITE : CONCRETE
  const abutCode = at.steelBridges ? EDGE_STONE_CODE : EDGE_CONCRETE_CODE
  const t2 = at.track2(line[Math.floor(line.length / 2)].past), minT = Math.min(0, t2), maxT = Math.max(0, t2)
  const overWires = c.piers ? line : line.filter((s) => s.lat > minT - 4.5 && s.lat < maxT + 4.5)
  const openViaductEnd = (endIdx: 0 | 1): boolean => {
    const atBoundary = endIdx === 0 ? c.lo === 0 : c.hi === c.points.length - 1
    if (!atBoundary) return false
    const s = endIdx === 0 ? line[0] : line[line.length - 1]
    const gy = ground(s, 0)
    // Open boundary over water OR still > 2.5 m aloft handing off to a continuing legRoads bridge deck: never cap with a stone abutment or wing wall.
    return !Number.isFinite(gy) || gy + at.anchor.y < at.dryM || (at.furniture?.style !== 'eu' && top(s) - gy > 2.5)
  }
  const joinedOverEnd = (endIdx: 0 | 1): boolean => {
    if (isPath) return false
    const s = endIdx === 0 ? line[0] : line[line.length - 1]
    return nearOtherOverDeck(c, list, s.x, top(s), s.z, at, 1.8)
  }
  const waterEnd: readonly [boolean, boolean] = [openViaductEnd(0) || joinedOverEnd(0), openViaductEnd(1) || joinedOverEnd(1)]
  const hasJerseyBarriers = Boolean(at.furniture?.style === 'us' && !isPath && (c.cls <= 1 || (c.cls === 5 && c.oneway)))
  strip(acc, line, (s) => [-edge[1].out, top(s) - depth], (s) => [edge[0].out, top(s) - depth], [0, -1], steelDeck ? SOFFIT_STEEL : SOFFIT, SURF_PLAIN)
  for (const { f, out, walk, ends: [e0, e1] } of edge) {
    const kerb = (s: Sample) => top(s) + KERB_M, inner = out - 0.3
    const wings: Sample[][] = [stretch(all, e0, e1)]
    if (!c.stairs[0] && !waterEnd[0]) wings.push(stretch(all, e0 - WING_M, e0))
    if (!c.stairs[1] && !waterEnd[1]) wings.push(stretch(all, e1, e1 + WING_M))
    for (const [a, b, lat] of [[e0, r0, line[0].lat], [r1, e1, line[line.length - 1].lat]]) {
      const from = (s: Sample) => { const o = (lat - s.lat) / (s.sideLat || 1e-6); return f * Math.min(out, Math.max(0, o * f)) }
      strip(acc, stretch(all, a, b), (s) => [from(s), top(s) - depth], (s) => [f * out, top(s) - depth], [0, -1], steelDeck ? SOFFIT_STEEL : SOFFIT, SURF_PLAIN)
    }
    wings.forEach((w, i) => {
      if (w.length < 2) return
      const foot = i === 0 ? (s: Sample) => top(s) - depth : (s: Sample) => {
        const gy = ground(s, f * out)
        return Number.isFinite(gy) ? Math.min(top(s) - 0.2, gy - 0.4) : top(s) - depth - 1.5
      }
      // Keep the merge mouth open where another same-level overbridge deck joins this edge (zero T-bone parapet wall),
      // while preserving the continuous outer parapet on the opposite side of a Y-junction.
      const runs = (!isPath && (i === 0 || c.aprons))
        ? filterRuns(w, (s) => {
          const x = s.x + s.uz * f * (out + 0.15), z = s.z - s.ux * f * (out + 0.15)
          for (const { mouth } of c.aprons ?? []) if (mouth) {
            const p = at.world(mouth[0], mouth[1])
            if (Math.hypot(p.x - at.anchor.x - x, p.z - at.anchor.z - z) < mouth[2]) return false
          }
          return !nearOtherOverDeck(c, list, x, top(s), z, at, 0.55)
        })
        : [w]
      for (const seg of runs) {
        if (i === 0 && steelDeck) {
          strip(acc, seg, (s) => [f * out, foot(s)], (s) => [f * out, top(s)], [f, 0], STEEL_GIRDER, EDGE_RIB_CODE)
          strip(acc, seg, (s) => [f * out, top(s)], (s) => [f * out, kerb(s)], [f, 0], FASCIA, EDGE_CONCRETE_CODE)
        } else {
          strip(acc, seg, (s) => [f * out, foot(s)], (s) => [f * out, kerb(s)], [f, 0], i === 0 ? FASCIA : abutCol, i === 0 ? EDGE_CONCRETE_CODE : abutCode)
        }
        strip(acc, seg, (s) => [f * out, kerb(s)], (s) => [f * inner, kerb(s)], [0, 1], CAP, SURF_PLAIN)
        strip(acc, seg, (s) => [f * inner, top(s)], (s) => [f * inner, kerb(s)], [-f, 0], FASCIA, SURF_PLAIN)
        strip(acc, seg, (s) => [f * (c.halfM - 0.05), top(s) + (walk ? 0.12 : 0.01)], (s) => [f * inner, top(s) + (walk ? 0.12 : 0.01)], [0, 1], CONCRETE, SURF_PLAIN)
        if (walk) strip(acc, seg, (s) => [f * (c.halfM - 0.05), top(s)], (s) => [f * (c.halfM - 0.05), top(s) + 0.12], [-f, 0], CAP, SURF_PLAIN)
        if (!hasJerseyBarriers) railing(acc, seg, f * (out - 0.15), kerb)
      }
    })
    // European electrified lines keep wire-protection screens over catenary; US overbridges use continuous unified parapets/Jersey barriers without mid-span concrete slab stubs.
    if (at.electrified !== false && !at.steelBridges && overWires.length > 1) bothFaces(acc, overWires, f * (out - 0.12), (s) => kerb(s), (s) => kerb(s) + 1.7, SCREEN)
  }
  const shift = (edge[0].out - edge[1].out) / 2, wide = (edge[0].out + edge[1].out) / 2
  const supports: number[] = [r0]
  for (const lat of [minT - 6.4, maxT + 6.4]) {
    const r = runTo(line, lat)
    if (Math.min(r - r0, r1 - r) > 6) supports.push(r)
  }
  supports.push(r1)
  supports.sort((a, b) => a - b)
  const own = c.piers ?? c.legs, piers = own ? own.map((lat) => runTo(line, lat)) : supports.slice(1, -1), inside = (lat: number) => lat > minT - 5.2 && lat < maxT + 5.2
  if (!own) for (let i = 1; i < supports.length; i++) {
    const n = Math.ceil((supports[i] - supports[i - 1]) / PIER_PITCH_M)
    for (let k = 1; k < n; k++) piers.push(supports[i - 1] + ((supports[i] - supports[i - 1]) * k) / n)
  }
  // The street can lie across a slope: the foot goes down to the lowest ground below it.
  const lowest = (s: Sample) => Math.min(...[-wide, -wide / 2, 0, wide / 2, wide].map((off) => ground(s, shift + off)).filter(Number.isFinite))
  /** A wall under the deck. Along the tracks, not across the street: on a skewed bridge it would reach into the track. */
  const wall = (s: Sample, half: number, share: number) => {
    const o = at.world(s.past, s.lat), q = at.world(s.past + 1, s.lat), across = (q.x - o.x) * s.uz - (q.z - o.z) * s.ux, sine = Math.max(MIN_SINE, Math.abs(across)) * (Math.sign(across) || 1)
    const long = Math.min(Math.abs((wide * share) / sine), Math.max(1.2, wide * 0.92)), mid = s.past + shift / sine
    const ring = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([u, v]) => at.world(mid + u * long, s.lat + v * half))
    return { ring: ring.map((p) => ({ x: p.x - at.anchor.x, z: p.z - at.anchor.z })), foot: Math.min(...[...ring, o].map((p) => at.ground(p.x, p.z) - at.anchor.y).filter(Number.isFinite)) }
  }
  const onColumns = (c.columnBent || (at.furniture?.style === 'eu' && !own)) && !isPath && wide > COLUMN_IN_M + 1
  /** Two columns across the street. */
  const columns = (s: Sample) => [1, -1].map((f) => {
    const off = shift + f * (wide - COLUMN_IN_M), x = s.x + s.uz * off, z = s.z - s.ux * off
    const ring = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([u, v]) => ({ x: x + (s.ux * u + s.uz * v) * COLUMN_HALF_M, z: z + (s.uz * u - s.ux * v) * COLUMN_HALF_M }))
    return { ring, lat: s.lat + s.sideLat * off, foot: Math.min(...ring.map((p) => at.ground(p.x + at.anchor.x, p.z + at.anchor.z) - at.anchor.y).filter(Number.isFinite)) }
  })
  if (onColumns) for (const r of piers) for (const nudge of [0, 3, -3, 6, -6, 9, -9]) {
    const rr = r + nudge
    if (rr < r0 + 4 || rr > r1 - 4) continue
    const s = sampleAt(line, rr), pair = columns(s)
    if (pair.some(({ lat, ring, foot }) => inside(lat) || !Number.isFinite(foot) || top(s) - depth - foot < 1.5 || (c.columnBent && ring.some((p) => hitsLowerOverDeck(c, list, p.x, top(s), p.z, at, 2.0))) || (at.clearForPier && !ring.every((p) => at.clearForPier!(p.x + at.anchor.x, p.z + at.anchor.z, top(s) + at.anchor.y))))) continue
    const soffit = top(s) - depth
    for (const { ring, foot } of pair) {
      emitSolidPier(
        acc,
        ring,
        foot - 1.2,
        soffit + (c.columnBent ? -0.68 : 0.25),
        CONCRETE,
        EDGE_CONCRETE_CODE,
        CAP,
        { footGrow: 0.3, footH: 1.35, capGrow: c.columnBent ? 0.14 : 0.26, capH: c.columnBent ? 0 : 0.58 }
      )
    }
    if (c.columnBent) boxOn(acc, s, 1.05, wide - 0.45, shift, soffit - 0.85, soffit + 0.15, CAP, EDGE_CONCRETE_CODE, true)
    if (c.upperDeckRiseM) {
      // Carry the upper roadway on the two kerbs, leaving both lower lanes clear.
      const bearing = soffit + c.upperDeckRiseM
      for (const f of [-1, 1]) boxOn(acc, s, 0.5, 0.22, f * (c.halfM + 0.3), soffit, bearing, STEEL, EDGE_RIB_CODE)
      boxOn(acc, s, 0.55, wide + 0.6, shift, bearing - 0.45, bearing + 0.1, STEEL_GIRDER, EDGE_RIB_CODE, true)
    }
    break
  }
  for (const r of onColumns ? [] : piers) {
    let chosen: { s: Sample; ring: { x: number; z: number }[]; foot: number } | null = null
    const nudges = own ? [0] : [0, 7, -7, 12, -12]
    for (const nudge of nudges) {
      const rr = r + nudge
      if (rr < r0 + 2 || rr > r1 - 2) continue
      const s = sampleAt(line, rr)
      if (inside(s.lat)) continue
      const { ring, foot } = wall(s, isPath ? 0.55 : 0.85, isPath ? 0.56 : 0.76)
      if (!Number.isFinite(foot) || top(s) - depth - foot < 1.5) continue
      if (c.columnBent && ring.some((pt) => hitsLowerOverDeck(c, list, pt.x, top(s), pt.z, at, 2.0))) continue
      if (at.clearForPier) {
        const deckWorldY = top(s) + at.anchor.y
        const clear = ring.every((pt) => at.clearForPier!(pt.x + at.anchor.x, pt.z + at.anchor.z, deckWorldY)) &&
          at.clearForPier(s.x + at.anchor.x, s.z + at.anchor.z, deckWorldY)
        if (!clear) continue
      }
      chosen = { s, ring, foot }
      break
    }
    if (!chosen) continue
    emitSolidPier(
      acc,
      chosen.ring,
      chosen.foot - 1.5,
      top(chosen.s) - depth + 0.22,
      CONCRETE,
      EDGE_CONCRETE_CODE,
      CAP,
      { footGrow: 0.32, footH: 1.9, capGrow: 0.26, capH: isPath ? 0.48 : 0.78, allowBent: !isPath, groundY: chosen.foot }
    )
  }
  if (c.cls <= 1) for (const [end, s] of [all[0], all[all.length - 1]].entries()) {
    const x = s.x + at.anchor.x, z = s.z + at.anchor.z, y = top(s) + at.anchor.y
    if (at.tunnelAt?.(x, z)) emitPortal(acc, { ...s, x, z, lx: s.uz, lz: -s.ux, halfL: edge[0].out, halfR: edge[1].out, left: y, right: y }, end ? 1 : -1, at.ground, at.anchor)
  }
  for (const [end, s] of [line[0], line[line.length - 1]].entries()) {
    if (c.entrance?.end === end) {
      // The last mapped footway segment reaches a gatehouse above the bank.
      // Its short vestibule joins the adjacent building and supports the deck.
      const dir = end ? 1 : -1, depth = c.entrance.depth, y = top(s)
      const along = (d: number) => ({ ...s, x: s.x + dir * s.ux * d, z: s.z + dir * s.uz * d })
      const centre = along(depth / 2), half = wide + 0.65
      const foot = Math.min(...[s, along(depth)].flatMap(p => [ground(p, half), ground(p, -half)]))
      boxOn(acc, centre, depth / 2 + 0.1, half, 0, foot - 0.6, y + 2.85, GRANITE, EDGE_STONE_CODE)
      boxOn(acc, centre, depth / 2 + 0.32, half + 0.22, 0, y + 2.85, y + 3.1, CAP, EDGE_CONCRETE_CODE)
      boxOn(acc, along(-0.13), 0.05, 1.1, 0, y, y + 2.35, STEEL, SURF_PLAIN)
      for (const side of [-1, 1]) boxOn(acc, along(-0.2), 0.03, 0.43, side * 0.53, y + 1, y + 2.15, SOFFIT_STEEL, SURF_PLAIN)
      continue
    }
    if (!c.stairs[end]) {
      if (waterEnd[end]) continue
      if (s.lat > minT - ABUTMENT_CLEAR_M && s.lat < maxT + ABUTMENT_CLEAR_M) continue
      if (!endsOverBed(c, s)) {
        boxOn(acc, s, 0.95, c.continuousDeck ? c.halfM - 0.15 : wide - 0.02, c.continuousDeck ? 0 : shift, Math.min(lowest(s), top(s) - 2) - 1.5, top(s) - 0.35, abutCol, abutCode)
        continue
      }
      const { ring, foot } = wall(s, 0.85, 0.76)
      emitSolidPier(acc, ring, Math.min(foot, top(s) - 2) - 1.5, top(s) - 0.35, abutCol, abutCode, abutCol === GRANITE ? GRANITE : CAP, { footGrow: 0.28, capGrow: 0.18, capH: 0.5 })
      continue
    }
    if (c.piers) spiralStairs(acc, s, end ? 1 : -1, c.halfM, top(s), ground)
    else stairs(acc, s, c.halfM, top(s), at)
  }
}

const RISER_M = 0.34
/** Stairs from the end of a footbridge down to the ground, beside the line. */
function stairs(acc: Acc, end: Sample, half: number, topY: number, at: CrossingPlace): void {
  const { anchor } = at, place = (past: number, lat: number) => { const w = at.world(past, lat); return { x: w.x - anchor.x, z: w.z - anchor.z } }
  const lat = end.lat, first = end.past + half + 0.2, slab = (p0: number, p1: number, l0: number, l1: number, y0: number, y1: number, colour: Vec3, code: number) =>
    block(acc, [place(p0, l0), place(p1, l0), place(p1, l1), place(p0, l1)], y0, y1, colour, code, true)
  slab(end.past - half - 0.2, first, lat - half, lat + half, topY - 0.55, topY, FASCIA, SURF_PLAIN)
  const below = (past: number) => { const w = at.world(past, lat); const gy = at.ground(w.x, w.z); return Number.isFinite(gy) ? gy - anchor.y : topY - 6 }
  for (const p of [end.past - half + 0.2, first - 0.4]) slab(p - 0.2, p + 0.2, lat - half + 0.2, lat + half - 0.2, below(p) - 1, topY - 0.5, CONCRETE, EDGE_CONCRETE_CODE)
  let y = topY, past = first
  for (let k = 0; k < 40 && y - RISER_M > below(past) + 0.05; k++) {
    y -= RISER_M
    slab(past, past + 0.6, lat - half + 0.1, lat + half - 0.1, y - 0.32, y, FASCIA, SURF_PLAIN)
    past += 0.6
  }
  const run = past - first
  for (const f of [-1, 1]) {
    const a = place(first, lat + f * half), b = place(past, lat + f * half), len = Math.hypot(b.x - a.x, b.z - a.z) || 1, n: Vec3 = [(b.z - a.z) / len, 0, -(b.x - a.x) / len]
    for (const [lo, hi] of [[-0.5, 0.05], [RAIL_TOP_M - 0.06, RAIL_TOP_M], [0.55, 0.6]]) for (const g of [1, -1]) {
      quad(acc, [[a.x, topY + lo, a.z], [b.x, y + lo, b.z], [b.x, y + hi, b.z], [a.x, topY + hi, a.z]], [n[0] * g, 0, n[2] * g], lo < 0 ? FASCIA : STEEL, SURF_PLAIN)
    }
    for (let d = 0; d <= run; d += 1.8) { const p = place(first + d, lat + f * half), h = topY - (d / Math.max(0.1, run)) * (topY - y); block(acc, [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => ({ x: p.x + u * 0.03, z: p.z + v * 0.03 })), h, h + RAIL_TOP_M, STEEL, SURF_PLAIN) }
  }
}

const SPIRAL_STEPS = 14
/** Round stairs behind the end of a high footbridge. `out` is 1 where the street leaves the deck in its own direction. */
function spiralStairs(acc: Acc, end: Sample, out: number, half: number, topY: number, ground: (s: Sample) => number): void {
  const r1 = 2 * half + 0.25, cx = end.x + end.uz * (half + 0.25), cz = end.z - end.ux * (half + 0.25), g = ground(end), foot = Number.isFinite(g) ? g : topY - 6
  const from = Math.atan2(end.ux, -end.uz), turn = -out
  const at = (a: number, r: number) => ({ x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r }), step = (Math.PI * 2) / SPIRAL_STEPS
  const n = Math.min(40, Math.round((topY - foot) / RISER_M))
  for (let k = 0; k < n; k++) {
    const a = from + turn * step * k, b = a + turn * step * 1.02, y = topY - RISER_M * k
    block(acc, [at(a, 0.22), at(a, r1), at(b, r1), at(b, 0.22)], y - 0.3, y, FASCIA, SURF_PLAIN, true)
    for (const [y0, y1] of [[RAIL_TOP_M - 0.06, RAIL_TOP_M], [0.5, 0.55]]) block(acc, [at(a, r1 - 0.05), at(a, r1), at(b, r1), at(b, r1 - 0.05)], y + y0, y + y1, STEEL, SURF_PLAIN)
    block(acc, [at(a, r1 - 0.05), at(a, r1), at(a + 0.012, r1), at(a + 0.012, r1 - 0.05)], y, y + RAIL_TOP_M, STEEL, SURF_PLAIN)
  }
  block(acc, Array.from({ length: 8 }, (_, i) => at((i * Math.PI) / 4, 0.24)), foot - 1, topY + RAIL_TOP_M, STEEL, SURF_PLAIN)
}

const DECK_SIDE_M = 4.7
// Below the ballast crown, with 45 mm of embedment for the portal feet (bottom at rail - 0.445 m).
const WALKWAY_DROP_M = 0.4
// Outer concrete service walkways start past the ballast shoulder (1.95 m) and cover portal feet (2.4..4.35 m).
const WALKWAY_INNER_M = 2.2
const DECK_BED_M = 0.62
export const LINE_BRIDGE_ABUTMENT_M = 12
const ABUTMENT_M = LINE_BRIDGE_ABUTMENT_M
const HEADROOM_M = 2.3

interface BridgeSegment {
  a: number
  b: number
  padA: number
  padB: number
}

/** Subtract hero-landmark along-track intervals from `[start, end]`, preserving `ABUTMENT_M` only at true shore ends. */
export function subtractBridgeIntervals(
  start: number,
  end: number,
  cuts: readonly (readonly [number, number])[] = []
): BridgeSegment[] {
  if (cuts.length === 0) return [{ a: start, b: end, padA: ABUTMENT_M, padB: ABUTMENT_M }]
  const sorted = cuts
    .map(([s0, s1]) => [Math.min(s0, s1), Math.max(s0, s1)] as const)
    .filter(([s0, s1]) => s1 > start && s0 < end)
    .sort((p, q) => p[0] - q[0])
  if (sorted.length === 0) return [{ a: start, b: end, padA: ABUTMENT_M, padB: ABUTMENT_M }]
  const merged: Array<[number, number]> = []
  for (const [s0, s1] of sorted) {
    const prev = merged[merged.length - 1]
    if (prev && s0 <= prev[1]) prev[1] = Math.max(prev[1], s1)
    else merged.push([s0, s1])
  }
  const out: BridgeSegment[] = []
  let cursor = start
  for (const [s0, s1] of merged) {
    if (s0 > cursor + 0.5) {
      out.push({
        a: cursor,
        b: Math.min(s0, end),
        padA: cursor === start ? ABUTMENT_M : 0,
        padB: s0 >= end ? ABUTMENT_M : 0
      })
    }
    cursor = Math.max(cursor, s1)
    if (cursor >= end) break
  }
  if (cursor < end - 0.5) {
    out.push({
      a: cursor,
      b: end,
      padA: cursor === start ? ABUTMENT_M : 0,
      padB: ABUTMENT_M
    })
  }
  return out
}

/** A bridge of the line over a street or a stream. `beside` are the other streets below the same bridge, `near` all that its feet may stand in. */
function buildLineBridge(acc: Acc, c: Crossing, beside: readonly Crossing[], near: readonly Crossing[], at: CrossingPlace): void {
  if (c.crossesRail === false) return
  const here = c.points[c.mid].past, [rawA, rawB] = openingOf(c)
  const segments = subtractBridgeIntervals(here + rawA, here + rawB, at.skipLineBridgeRanges)
  if (segments.length === 0) return
  const left = -(c.yardDeckLeftM ?? DECK_SIDE_M), right = at.track2(here) + DECK_SIDE_M, { anchor } = at
  const place = (lat: number, off: number) => { const past = crossingAt(c, lat).past + off, w = at.world(past, lat); return { x: w.x - anchor.x, z: w.z - anchor.z, y: at.railY(past) - anchor.y, past } }
  const low = Math.min(...[left, right].map((lat) => crossingAt(c, lat).h)), depth = Math.min(1.65, Math.max(0.9, -low - HEADROOM_M))
  const steelSpan = Boolean(at.steelBridges)
  const beamCol = steelSpan ? STEEL_GIRDER : FASCIA
  const beamCode = steelSpan ? EDGE_RIB_CODE : EDGE_CONCRETE_CODE
  const capCol = steelSpan ? STEEL : CAP
  const abutCol = steelSpan ? GRANITE : CONCRETE
  const abutCode = steelSpan ? EDGE_STONE_CODE : EDGE_CONCRETE_CODE
  const leftIn = c.yardDeckLeftM ? left + 0.5 : -WALKWAY_INNER_M, rightIn = at.track2(here) + WALKWAY_INNER_M
  const streets = [c, ...beside].filter((o) => o.kind === 'under').map((o) => {
    const half = (o.halfM + 1) * crossingSkew(o)
    if (!c.skewPierClearance || o === c) return { at: o.points[o.mid].past - here, half }
    // A pier follows the main street. A second street can sweep across either
    // end of the pier even when its centre clears the road at the running rail.
    const offsets = [left + 0.8, 0, right - 0.8].map((lat) => crossingAt(o, lat).past - crossingAt(c, lat).past)
    const lo = Math.min(...offsets), hi = Math.max(...offsets)
    return { at: (lo + hi) / 2, half: half + (hi - lo) / 2 }
  })
  for (let si = 0; si < segments.length; si++) {
    const seg = segments[si]
    const joinedA = si === 0 && Boolean(at.joinStart)
    const joinedB = si === segments.length - 1 && Boolean(at.joinEnd)
    const padA = joinedA ? 0 : seg.padA
    const padB = joinedB ? 0 : seg.padB
    const a = seg.a - here, b = seg.b - here
    const start = a - padA, end = b + padB
    const n = Math.max(1, Math.ceil((end - start) / 6)), offs = Array.from({ length: n + 1 }, (_, i) => start + ((end - start) * i) / n)
    for (const [lat, f] of [[left, -1], [right, 1]] as const) for (let i = 1; i < offs.length; i++) {
      const p = place(lat, offs[i - 1]), q = place(lat, offs[i]), len = Math.hypot(q.x - p.x, q.z - p.z) || 1
      const o: Vec3 = [(-(q.z - p.z) / len) * f, 0, ((q.x - p.x) / len) * f], move = (v: typeof p, d: number, y: number): Vec3 => [v.x + o[0] * d, v.y + y, v.z + o[2] * d], uv = (y0: number, y1: number): [number, number][] => [[p.past, y0], [q.past, y0], [q.past, y1], [p.past, y1]]
      const inner: Vec3 = [-o[0], 0, -o[2]]
      quad(acc, [move(p, 0, -depth), move(q, 0, -depth), move(q, 0, -0.08), move(p, 0, -0.08)], o, beamCol, beamCode, uv(0.8, 2.4))
      if (c.yard?.includes(f)) continue
      quad(acc, [move(p, -0.3, -DECK_BED_M - 0.3), move(q, -0.3, -DECK_BED_M - 0.3), move(q, -0.3, -0.08), move(p, -0.3, -0.08)], inner, beamCol, SURF_PLAIN)
      quad(acc, [move(p, 0, -0.08), move(q, 0, -0.08), move(q, -0.3, -0.08), move(p, -0.3, -0.08)], [0, 1, 0], capCol, SURF_PLAIN)
      // The tidal spans use sleek dark-steel coastal wind screens that keep the
      // open strait seascape clear from a seated passenger window.
      const top = at.tidalSpan ? 1.38 : RAIL_TOP_M - 0.1
      const rails = at.tidalSpan ? [0.22, 0.58, 0.96, top] : [0.45, top]
      const thickness = at.tidalSpan ? 0.085 : 0.05
      for (const h of rails) {
        const face = [move(p, -0.15, h - thickness), move(q, -0.15, h - thickness), move(q, -0.15, h), move(p, -0.15, h)]
        for (const normal of [o, inner]) quad(acc, face, normal, at.tidalSpan && h !== top ? SCREEN : STEEL, SURF_PLAIN)
      }
      if (at.tidalSpan) quad(acc, [move(p, -0.24, top), move(q, -0.24, top), move(q, -0.06, top), move(p, -0.06, top)], [0, 1, 0], STEEL, SURF_PLAIN)
      const post = at.tidalSpan ? 0.075 : 0.03
      for (let u = 0; u < len; u += at.tidalSpan ? len / 2 : 2) {
        const t = u / len, x = p.x + (q.x - p.x) * t - o[0] * 0.15, z = p.z + (q.z - p.z) * t - o[2] * 0.15, y = p.y + (q.y - p.y) * t
        block(acc, [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([k, l]) => ({ x: x + k * post, z: z + l * post })), y - 0.08, y + top, STEEL, SURF_PLAIN)
      }
    }
    // Take both faces to the same skewed edges as the girders, including the abutment seats.
    // Outer service walkways stay at -WALKWAY_DROP_M for portal-foot embedment; the ballast trough drops to -DECK_BED_M
    // (below the -0.55 m ballast foot) so the concrete slab never clips or occludes track ballast/sleepers.
    for (let i = 1; i < offs.length; i++) {
      const o0 = offs[i - 1], o1 = offs[i]
      const wL = [place(left, o0), place(left, o1), place(leftIn, o1), place(leftIn, o0)]
      const bed = [place(leftIn, o0), place(leftIn, o1), place(rightIn, o1), place(rightIn, o0)]
      const wR = [place(rightIn, o0), place(rightIn, o1), place(right, o1), place(right, o0)]
      const full = [place(left, o0), place(left, o1), place(right, o1), place(right, o0)]
      quad(acc, wL.map((v) => [v.x, v.y - WALKWAY_DROP_M, v.z]), [0, 1, 0], CONCRETE, SURF_PLAIN)
      quad(acc, bed.map((v) => [v.x, v.y - DECK_BED_M, v.z]), [0, 1, 0], at.tidalSpan ? SOFFIT : CONCRETE, SURF_PLAIN)
      quad(acc, wR.map((v) => [v.x, v.y - WALKWAY_DROP_M, v.z]), [0, 1, 0], CONCRETE, SURF_PLAIN)
      // Vertical curb risers connecting the recessed ballast trough up to each outer service walkway.
      const cL0 = wL[3], cL1 = wL[2], cR0 = wR[0], cR1 = wR[1]
      const nLen = Math.hypot(cR0.x - cL0.x, cR0.z - cL0.z) || 1
      const inL: Vec3 = [(cR0.x - cL0.x) / nLen, 0, (cR0.z - cL0.z) / nLen]
      const inR: Vec3 = [-inL[0], 0, -inL[2]]
      quad(acc, [[cL0.x, cL0.y - DECK_BED_M, cL0.z], [cL1.x, cL1.y - DECK_BED_M, cL1.z], [cL1.x, cL1.y - WALKWAY_DROP_M, cL1.z], [cL0.x, cL0.y - WALKWAY_DROP_M, cL0.z]], inL, FASCIA, SURF_PLAIN)
      quad(acc, [[cR1.x, cR1.y - DECK_BED_M, cR1.z], [cR0.x, cR0.y - DECK_BED_M, cR0.z], [cR0.x, cR0.y - WALKWAY_DROP_M, cR0.z], [cR1.x, cR1.y - WALKWAY_DROP_M, cR1.z]], inR, FASCIA, SURF_PLAIN)
      quad(acc, full.map((v) => [v.x, v.y - depth, v.z]), [0, -1, 0], steelSpan ? SOFFIT_STEEL : SOFFIT, SURF_PLAIN)
    }
    const under = [c, ...near].flatMap((o) => [left, right].flatMap((lat) => { const s = crossingAt(o, lat), [u, v] = openingOf(o); return s.past + v > here + start && s.past + u < here + end ? [s.h - (o.kind === 'water' ? WATER_DEPTH_M : 0)] : [] }))
    const lowest = Math.min(low, ...under)
    const baseFoot = at.railY(here) - anchor.y + lowest - 1.6
    const tidalWaterY = at.tidalSpan ? at.dryM - anchor.y : undefined
    const emitPierAt = (off: number) => {
      const pierHalf = at.tidalSpan ? 1.35 : 0.85
      const ring = [place(left + 0.75, off - pierHalf), place(right - 0.75, off - pierHalf), place(right - 0.75, off + pierHalf), place(left + 0.75, off + pierHalf)]
      const seat = Math.min(...ring.map((v) => v.y)) - DECK_BED_M - 0.28
      emitSolidPier(
        acc,
        ring,
        Math.min(baseFoot, seat - 2),
        seat,
        CONCRETE,
        EDGE_CONCRETE_CODE,
        capCol,
        at.tidalSpan
          ? { allowBent: true, footGrow: 0.65, footH: 2.2, capGrow: 0.6, capH: 1.6, waterY: tidalWaterY }
          : { footGrow: 0.34, footH: 1.3, capGrow: 0.26, capH: 0.7 }
      )
    }
    const emitShoreAbutment = (edgeOff: number, outerOff: number, inlandDir: -1 | 1) => {
      const ring = [place(left + 0.02, edgeOff), place(right - 0.02, edgeOff), place(right - 0.02, outerOff), place(left + 0.02, outerOff)]
      const seat = Math.min(...ring.map((v) => v.y)) - DECK_BED_M - 0.04
      const footY = Math.min(baseFoot, seat - 2)
      block(acc, ring, footY, seat, abutCol, abutCode)
      if (!at.tidalSpan) return
      // Flared concrete shore headwall + stepped granite riprap revetment shoulders closing any coastal shore notch.
      const hwA = edgeOff - inlandDir * 1.2
      const hwB = edgeOff + inlandDir * 6.0
      const hwRing = [place(left - 6.0, hwA), place(right + 6.0, hwA), place(right + 6.0, hwB), place(left - 6.0, hwB)]
      block(acc, hwRing, footY, seat + 0.35, CONCRETE, EDGE_CONCRETE_CODE)
      // Flared retaining wingwalls stepping out cleanly into both rocky coastal shore slopes
      const w0 = edgeOff + inlandDir * 0.5
      const w1 = edgeOff + inlandDir * 14.0
      for (const [latIn, latOut] of [[left - 5.2, left - 14.0], [right + 5.2, right + 14.0]] as const) {
        const wingRing = [place(latIn, w0), place(latOut, w0), place(latOut, w1), place(latIn, w1)]
        block(acc, wingRing, footY, seat - 0.8, GRANITE, EDGE_STONE_CODE)
      }
      // Sloped granite riprap armour embankment apron anchoring the abutment cleanly into the fjord bank
      const ripInner = [place(left - 5.8, edgeOff - inlandDir * 2.5), place(right + 5.8, edgeOff - inlandDir * 2.5), place(right + 13.5, w1), place(left - 13.5, w1)]
      const ripOuter = [place(left - 16.0, edgeOff - inlandDir * 12.0), place(right + 16.0, edgeOff - inlandDir * 12.0), place(right + 22.0, w1 + inlandDir * 6.0), place(left - 22.0, w1 + inlandDir * 6.0)]
      const waterY = tidalWaterY
      const ripTop = seat - 1.8
      const ripBot = waterY !== undefined && Number.isFinite(waterY) ? waterY - 2.2 : footY
      if (ripTop > ripBot + 1.0) {
        slopedCollar(acc, ripInner, ripOuter, ripTop, ripBot, GRANITE, EDGE_STONE_CODE)
        if (waterY !== undefined && Number.isFinite(waterY) && waterY < ripTop - 0.5) {
          const tSplash = Math.max(0, Math.min(1, (ripTop - (waterY + 1.85)) / (ripTop - ripBot)))
          const lerpRing = (t: number) => ripInner.map((p, i) => ({ x: p.x + (ripOuter[i].x - p.x) * t, z: p.z + (ripOuter[i].z - p.z) * t }))
          slopedCollar(acc, lerpRing(tSplash), ripOuter, waterY + 1.85, ripBot, WET_MARINE, EDGE_STONE_CODE)
        }
      }
    }
    if (!joinedA) {
      emitShoreAbutment(a, padA > 0 ? start : a + 1.2, -1)
    } else {
      emitPierAt(a)
    }
    if (!joinedB) {
      emitShoreAbutment(b, padB > 0 ? end : b - 1.2, 1)
    }
    const count = Math.ceil((b - a) / (at.tidalSpan ? 32 : PIER_PITCH_M)) - 1
    for (let k = 1; k <= count; k++) {
      let off = a + ((b - a) * k) / (count + 1)
      for (const s of streets) if (Math.abs(off - s.at) < s.half + 0.35) off = off < s.at ? s.at - s.half - 0.35 : s.at + s.half + 0.35
      if (off < a + 3 || off > b - 3 || streets.some((s) => Math.abs(off - s.at) < s.half + 0.25)) continue
      emitPierAt(off)
    }
  }
}

const STREAM_MS = 0.6
function buildWater(c: Crossing, line: readonly Sample[], at: CrossingPlace): void {
  // Near its mouth the lake itself stands in the cut.
  if (at.dryM - at.anchor.y > runAt(line, 0).rail + c.points[c.mid].h - WATER_DEPTH_M) return
  const end = line[line.length - 1].run, wet = line.filter((s) => s.run > 12 && s.run < end - 12)
  if (wet.length < 2) return
  const position: number[] = [], index: number[] = [], flow: number[] = [], down = Math.sign(wet[0].rail + wet[0].h - wet[wet.length - 1].rail - wet[wet.length - 1].h) || 1
  wet.forEach((s, i) => {
    for (const off of [c.halfM + 0.6, -c.halfM - 0.6]) {
      position.push(s.x + s.uz * off, s.rail + s.h, s.z - s.ux * off)
      flow.push(s.ux * STREAM_MS * down, s.uz * STREAM_MS * down)
    }
    if (i > 0) index.push(2 * i - 2, 2 * i - 1, 2 * i + 1, 2 * i - 2, 2 * i + 1, 2 * i)
  })
  at.stream?.(position, index, flow)
}

const PANEL_SIDE_M = 2.35
const PANEL_LOW_M = 0.035
const GAUGE_HALF_M = 0.72
const BARRIER_LAT_M = 4.6

/** Evaluate the approach's across/along coordinates on the rail-aligned
 * panels, keeping the lane centres and dash phase through a skew crossing. */
function panelSpan(line: readonly Sample[], [x, , z]: Vec3): [number, number] {
  let nearest = Infinity, across = 0, along = 0
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], dx = b.x - a.x, dz = b.z - a.z
    const len2 = dx * dx + dz * dz
    if (len2 < 1e-8) continue
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / len2))
    const rx = x - a.x - t * dx, rz = z - a.z - t * dz
    const dist2 = rx * rx + rz * rz
    if (dist2 >= nearest) continue
    nearest = dist2
    across = (rx * dz - rz * dx) / Math.sqrt(len2)
    along = a.run + t * (b.run - a.run)
  }
  return [across, along]
}

/** A level crossing: flush flangeway deck panels beside and between the rails, plus regional warning hardware (US MUTCD crossbuck + twin flashing lights + half-gates on North American lines). */
function buildLevel(acc: Acc, c: Crossing, line: readonly Sample[], at: CrossingPlace): void {
  const t2 = at.track2(c.points[c.mid].past), { anchor } = at, us = Boolean(at.steelBridges)
  const cuts = [-PANEL_SIDE_M, -GAUGE_HALF_M - 0.08, -GAUGE_HALF_M + 0.1, GAUGE_HALF_M - 0.1, GAUGE_HALF_M + 0.08, ...(t2 > 1 ? [t2 - GAUGE_HALF_M - 0.08, t2 - GAUGE_HALF_M + 0.1, t2 + GAUGE_HALF_M - 0.1, t2 + GAUGE_HALF_M + 0.08, t2 + PANEL_SIDE_M] : [PANEL_SIDE_M])]
  const half = (c.halfM + 0.35) * crossingSkew(c)
  if (at.northeast) at.northeast.deck(acc, c, at, cuts, half)
  else for (let i = 0; i + 1 < cuts.length; i += 2) for (let k = 0; k < 4; k++) {
    const ring = ([[cuts[i], k], [cuts[i + 1], k], [cuts[i + 1], k + 1], [cuts[i], k + 1]] as const).map(([lat, u]): Vec3 => {
      const past = crossingAt(c, lat).past - half + (half * 2 * u) / 4, w = at.world(past, lat)
      return [w.x - anchor.x, at.railY(past) - anchor.y - PANEL_LOW_M, w.z - anchor.z]
    })
    if (paintedLevel(c, at)) {
      quad(acc, ring, [0, 1, 0], [c.halfM / 16, c.oneway ? 1 : 0, 0], ROAD_MARK_CODE + c.cls,
        ring.map(p => panelSpan(line, p)))
    } else {
      quad(acc, ring, [0, 1, 0], PANEL, SURF_PLAIN)
    }
  }
  const up = line[line.length - 1].lat > line[0].lat
  const mid = c.points[c.mid].run, reach = c.halfM + 0.9
  const lift = surfaceLift(c)
  const laidRows = layCrossing(c, line, at).rows
  for (const near of [-1, 1]) {
    // Across a street at an angle to the line, a barrier reaches toward the tracks: it stands farther out.
    const clear = (q: Sample) => [-reach, reach].every((off) => { const lat = q.lat + q.sideLat * off; return near < 0 ? lat < -BARRIER_LAT_M + 1 : lat > t2 + BARRIER_LAT_M - 1 }) && (near < 0 ? q.lat < -BARRIER_LAT_M : q.lat > t2 + BARRIER_LAT_M)
    const free = line.filter(clear)
    if (free.length === 0) continue
    const s = free.reduce((m, q) => (Math.abs(q.run - mid) < Math.abs(m.run - mid) ? q : m))
    // Traffic keeps right: seen by a driver who comes to the line, the post stands on the right.
    const comes = (near < 0) === up ? 1 : -1, side = -comes, off = side * (c.halfM + 0.9), long = c.halfM + 0.9 + (c.halfM < 2.4 || c.oneway ? c.halfM : -0.2)
    const post = { ...s, x: s.x + s.uz * off, z: s.z - s.ux * off }
    // Seat gate cabinet and signal pole base at or above local ground AND final paved road surface
    // so embankments never bury them (B43) and raised asphalt never swallows the boom arm (B42).
    const postGround = at.ground(post.x + anchor.x, post.z + anchor.z)
    let roadMaxY = -Infinity
    let marker: { x: number; y: number; z: number; distance: number } | undefined
    for (const r of laidRows) {
      if (!r || Math.abs(r.s.run - s.run) > STEP_M + 0.5) continue
      const { left, right } = levelRoadEdges(c, r, at, lift)
      roadMaxY = Math.max(roadMaxY, left, right)
      // Seat the flexible marker just inside the actual approach edge, even on a raised road.
      if (at.northeast && c.cls < PATH_CLS) {
        const distance = Math.abs(r.s.run - (s.run - comes * 1.1))
        if (!marker || distance < marker.distance) {
          const offset = side * (c.halfM - .28)
          marker = { x: r.s.x + r.s.uz * offset, z: r.s.z - r.s.ux * offset,
            y: (left + right) / 2 + (left - right) * offset / (2 * c.halfM), distance }
        }
      }
    }
    const boomBaseY = Number.isFinite(roadMaxY) ? roadMaxY + 0.72 - 0.98 : -Infinity
    const y = Math.max(s.rail + Math.min(0.1, s.h) - 0.2, Number.isFinite(postGround) ? postGround - anchor.y : -Infinity, boomBaseY)
    if (at.northeast) {
      if (marker) at.northeast.add('Marker', marker.x, marker.y, marker.z, 0)
      at.northeast.roadside(c, at, near, t2, post.x, y, post.z, s.ux * comes, s.uz * comes, long)
      continue
    }
    const hasGate = !us || c.cls < PATH_CLS
    if (hasGate) {
      boxOn(acc, post, 0.26, 0.22, 0, y - 0.6, y + 1.2, POST, SURF_PLAIN)
      if (us) {
        // Gate counterweight behind pivot + red/white MUTCD striped gate arm across approaching lane.
        boxOn(acc, post, 0.04, 0.55, side * 0.55, y + 0.98, y + 1.12, LAMP, SURF_PLAIN)
      }
      const n = Math.ceil(long / 0.65)
      for (let k = 0; k < n; k++) boxOn(acc, post, 0.035, long / n / 2, (-side * (k + 0.5) * long) / n, y + 0.98, y + 1.1, k % 2 ? WHITE : RED, SURF_PLAIN)
    }
    const mast = us ? post : { ...post, x: post.x - s.ux * comes * 0.7, z: post.z - s.uz * comes * 0.7 }
    if (us) {
      // MUTCD galvanized mast, twin black-hooded flashing red signal heads on cross-arm, optional "2 TRACKS" plate, and crisp white X crossbuck.
      boxOn(acc, mast, 0.065, 0.065, 0, y - 0.6, y + 3.65, POST, SURF_PLAIN)
      boxOn(acc, mast, 0.04, 0.52, 0, y + 2.22, y + 2.30, LAMP, SURF_PLAIN)
      for (const g of [-1, 1]) {
        boxOn(acc, mast, 0.07, 0.21, g * 0.36, y + 2.04, y + 2.46, LAMP, SURF_PLAIN)
        for (const face of [-1, 1]) {
          boxOn(acc, { ...mast, x: mast.x - s.ux * comes * 0.08 * face, z: mast.z - s.uz * comes * 0.08 * face }, 0.02, 0.11, g * 0.36, y + 2.14, y + 2.36, RED, SURF_PLAIN)
        }
      }
      if (t2 > 1) {
        boxOn(acc, { ...mast, x: mast.x - s.ux * comes * 0.07, z: mast.z - s.uz * comes * 0.07 }, 0.015, 0.24, 0, y + 2.54, y + 2.74, WHITE, SURF_PLAIN)
      }
      for (const g of [-1, 1]) {
        const blade = (d: number, h: number, shift: number): Vec3 => [mast.x + s.uz * d - s.ux * comes * shift, y + 3.22 + h, mast.z - s.ux * d - s.uz * comes * shift]
        for (const f of [-1, 1]) {
          quad(acc, [blade(-0.56, -0.42 * g - 0.11, 0.065), blade(0.56, 0.42 * g - 0.11, 0.065), blade(0.56, 0.42 * g + 0.11, 0.065), blade(-0.56, -0.42 * g + 0.11, 0.065)], [s.ux * comes * f, 0, s.uz * comes * f], LAMP, SURF_PLAIN)
          quad(acc, [blade(-0.54, -0.40 * g - 0.09, 0.08), blade(0.54, 0.40 * g - 0.09, 0.08), blade(0.54, 0.40 * g + 0.09, 0.08), blade(-0.54, -0.40 * g + 0.09, 0.08)], [s.ux * comes * f, 0, s.uz * comes * f], WHITE, SURF_PLAIN)
        }
      }
    } else {
      boxOn(acc, mast, 0.05, 0.05, 0, y - 0.6, y + 3, POST, SURF_PLAIN)
      boxOn(acc, mast, 0.05, 0.3, 0, y + 2, y + 2.35, LAMP, SURF_PLAIN)
      for (const g of [-1, 1]) boxOn(acc, { ...mast, x: mast.x - s.ux * comes * 0.07, z: mast.z - s.uz * comes * 0.07 }, 0.02, 0.09, g * 0.17, y + 2.09, y + 2.27, RED, SURF_PLAIN)
      for (const g of [-1, 1]) {
        const cross = (d: number, h: number): Vec3 => [mast.x + s.uz * d - s.ux * comes * 0.06, y + 2.75 + h, mast.z - s.ux * d - s.uz * comes * 0.06]
        for (const f of [-1, 1]) quad(acc, [cross(-0.5, -0.24 * g - 0.06), cross(0.5, 0.24 * g - 0.06), cross(0.5, 0.24 * g + 0.06), cross(-0.5, -0.24 * g + 0.06)], [s.ux * comes * f, 0, s.uz * comes * f], WHITE, SURF_PLAIN)
      }
    }
  }
}

const DARK = rgb(0x0b0c0d), GLASS = rgb(0x4a5b61), ROOF = rgb(0x5c6163)
const MOUTH = {
  street: { highM: 4.7, wallM: 1.1, sideM: 0.7, outM: 0.7, backM: 9 },
  foot: { highM: 2.4, wallM: 0.45, sideM: 0.4, outM: 0.6, backM: 0 }
} as const
const BED_EDGE_M = { left: -7.6, right: 11.8 }
const FOOT_NEAR_M = 0.3
const FOOT_SCAN_M = 14
const STAIR_LONG_M = 7

/** A box in the frame of a mouth: `a` runs into the tunnel, `b` across it. */
function mouthBox(acc: Acc, at: CrossingPlace, m: TunnelMouth) {
  const cos = Math.cos(m.turn), sin = Math.sin(m.turn), point = (a: number, b: number) => at.world(m.past + a * cos - b * sin, m.lat + a * sin + b * cos)
  return {
    ground: (a: number, b: number) => { const w = point(a, b); return at.ground(w.x, w.z) - at.anchor.y },
    box: (a0: number, a1: number, b0: number, b1: number, y0: number, y1: number, colour: Vec3, code: number = SURF_PLAIN) =>
      block(acc, [[a0, b0], [a1, b0], [a1, b1], [a0, b1]].map(([a, b]) => { const w = point(a, b); return { x: w.x - at.anchor.x, z: w.z - at.anchor.z } }), y0, y1, colour, code)
  }
}

/** The end of a tunnel beside the line: a concrete mouth in the slope, or a stair house on level ground. */
export function buildMouth(acc: Acc, m: TunnelMouth, at: CrossingPlace): void {
  if (m.kind === 'stairs') stairHouse(acc, m, at)
  else concreteMouth(acc, m, at, 0)
}

/** The open end of a foot tunnel in the bank of the line. */
function footMouth(acc: Acc, c: Crossing, side: -1 | 1, at: CrossingPlace): void {
  const edge = side > 0 ? BED_EDGE_M.right : BED_EDGE_M.left
  for (let d = 0.5; d <= FOOT_SCAN_M; d += 0.5) {
    const lat = edge + side * d, street = crossingAt(c, lat), w = at.world(street.past, lat)
    if (at.ground(w.x, w.z) > at.railY(street.past) + street.h + FOOT_NEAR_M) continue
    concreteMouth(acc, { past: street.past, lat, turn: (-side * Math.PI) / 2, halfM: c.halfM, kind: 'street' }, at, d + 1)
    return
  }
}

/** `backM` is the way from a foot mouth to the bed of the line, 0 for a street. */
function concreteMouth(acc: Acc, m: TunnelMouth, at: CrossingPlace, backM: number): void {
  const size = backM ? MOUTH.foot : MOUTH.street, rail = at.railY(m.past) - at.anchor.y
  const { ground, box } = mouthBox(acc, at, m), half = m.halfM, wide = half + size.sideM
  const foot = Math.min(...[-half, 0, half].map((b) => ground(-size.outM, b)))
  if (!Number.isFinite(foot) || foot + at.anchor.y < at.dryM) return
  const open = backM ? Math.min(size.highM, rail - foot - size.wallM) : size.highM, top = foot + open + size.wallM
  box(0, backM || size.backM, -wide, wide, foot - 1, top - 0.1, CONCRETE, EDGE_CONCRETE_CODE)
  box(-0.03, 0.1, -half, half, foot - 0.5, foot + open, DARK)
  for (const f of [-1, 1]) {
    const [b0, b1] = f < 0 ? [-wide, -half] : [half, wide]
    box(-size.outM, 0.1, b0, b1, foot - 1, top, FASCIA, EDGE_CONCRETE_CODE)
  }
  box(-size.outM, 0.1, -half, half, foot + open, top, FASCIA, EDGE_CONCRETE_CODE)
}

/** Stairs to a foot tunnel under level ground: low walls with glass on three sides, a roof, and the dark way down. */
function stairHouse(acc: Acc, m: TunnelMouth, at: CrossingPlace): void {
  const { ground, box } = mouthBox(acc, at, m), l = STAIR_LONG_M / 2, w = m.halfM + 0.2
  const corners = [[-l, -w], [l, -w], [l, w], [-l, w]].map(([a, b]) => ground(a, b)), low = Math.min(...corners), y = Math.max(...corners)
  if (!Number.isFinite(low) || low + at.anchor.y < at.dryM || y - low > 1.2) return
  const sides = [[-l, l, -w, -w + 0.2], [-l, l, w - 0.2, w], [l - 0.2, l, -w + 0.2, w - 0.2]] as const
  for (const [a0, a1, b0, b1] of sides) {
    box(a0, a1, b0, b1, low - 0.5, y + 0.95, FASCIA, EDGE_CONCRETE_CODE)
    box(a0 + 0.07, a1 - 0.07, b0 + 0.07, b1 - 0.07, y + 0.95, y + 2.3, GLASS)
  }
  for (let a = -l + 0.05; a < l; a += (STAIR_LONG_M - 0.1) / 4) for (const f of [-1, 1]) box(a - 0.05, a + 0.05, f * (w - 0.1) - 0.06, f * (w - 0.1) + 0.06, y + 0.95, y + 2.3, STEEL)
  box(-l - 0.5, l + 0.2, -w - 0.25, w + 0.25, y + 2.3, y + 2.5, ROOF)
  box(-l + 1, l - 0.2, -w + 0.2, w - 0.2, y - 0.2, y + 2.29, DARK)
  box(-l + 0.1, -l + 1, -w + 0.2, w - 0.2, y - 0.2, y + 0.05, PANEL)
}

const sameBridge = (a: Crossing, b: Crossing) => a.span !== null && b.span !== null && Math.abs(a.points[a.mid].past + a.span[0] - b.points[b.mid].past - b.span[0]) < 2

/** Everything above the land where a street, path or stream crosses a measured line. `list` are all crossings of the line. */
export function buildCrossing(acc: Acc, c: Crossing, list: readonly Crossing[], at: CrossingPlace): void {
  const line = sampleStreet(c, at)
  if (c.kind !== 'water' && c.aprons) for (const s of line) for (const a of c.aprons) {
    const d = Math.hypot(s.past - a.past, s.lat - a.lat)
    if (d < a.radius && s.lat * a.lat > 0) s.h += (a.h - s.h) * smoothstep(Math.min(1, (a.radius - d) / (a.radius - a.flat)))
  }
  if (c.kind === 'over') holdDeckHeight(c, line)
  if (c.low) {
    paveStreet(acc, c, line.filter((s) => s.lat * c.low! > 9), list, at)
    footMouth(acc, c, c.low, at)
    return
  }
  if (c.kind === 'water') buildWater(c, line, at)
  else paveStreet(acc, c, line, list, at)
  if (c.kind === 'over') buildDeck(acc, c, line, list, at)
  if (c.kind === 'level') buildLevel(acc, c, line, at)
  if (c.kind === 'under' || c.kind === 'water') {
    const shared = list.filter((o) => o !== c && sameBridge(o, c))
    // One bridge over several streets belongs to the widest; skip when a dedicated rail-bridge landmark GLB owns the span.
    if (!at.skipLineBridge && shared.every((o) => o.halfM < c.halfM || (o.halfM === c.halfM && list.indexOf(o) > list.indexOf(c)))) buildLineBridge(acc, c, shared, list.filter((o) => o !== c && !o.low && (o.kind === 'under' || o.kind === 'water')), at)
  }
}

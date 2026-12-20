import * as THREE from 'three/webgpu'
import { smootherstep01, type YardTrackGraph, type YardTurnout } from './yardTrackGraph'
import type { KitTrackGraph, KitTrackPoint } from '../world/stations/kitTrackGraph'

/** Standard railway track gauge (m) and half-gauge (m). */
export const TURNOUT_GAUGE_M = 1.435
export const TURNOUT_HALF_GAUGE_M = TURNOUT_GAUGE_M * 0.5

/**
 * Exact triangle count emitted per turnout hardware assembly:
 * - 2 tapered switch blades (36 tris)
 * - 2 stretcher bars + 1 drive rod (18 tris)
 * - 1 V-frog wedge + baseplate (14 tris)
 * - 2 flared wing rails (24 tris)
 * - 2 check rails opposite the frog (36 tris)
 * - 1 trackside point-machine box + cap lid + rodding housing (30 tris)
 */
export const TURNOUT_TRIS_PER_SITE = 158

/** Priority throat radius around station stops (m). */
export const THROAT_PRIORITY_RADIUS_M = 120
/** Outer radius around station stop for kit track-graph turnout hardware (m). */
export const KIT_TURNOUT_MAX_DIST_M = 550
/** Max lateral distance from the mainline for kit turnout hardware (m, strictly within RAIL_3D_MAX_M = 150 m). */
export const KIT_TURNOUT_MAX_LATERAL_M = 80
/** Minimum spacing between emitted kit turnout hardware sites (m) to prevent double-emitting at slip switches. */
export const KIT_TURNOUT_MIN_SPACING_M = 10
/** Per-station cap on kit turnout sites so yard (<= 1,264 tris) + kit (<= 4,424 tris) stays within ~2k–6k tris max. */
export const MAX_KIT_TURNOUT_SITES = 28

/** Diverging angle band (degrees) that separates real kit track switches from collinear OSM way splits. */
const MIN_JUNCTION_ANGLE_DEG = 2.5
const MAX_JUNCTION_ANGLE_DEG = 38
const MIN_FROG_DIST_M = 10
const MAX_FROG_DIST_M = 30

export type TurnoutSiteKind = 'yard' | 'kit-turnout' | 'kit-junction'
export type TurnoutPartKind = 'blade' | 'frog' | 'wing' | 'check' | 'rod' | 'box' | 'box-lid'

export interface TrackFrame {
  x: number
  y: number
  z: number
  fx: number
  fz: number
  lx: number
  lz: number
}

export interface TurnoutSite {
  kind: TurnoutSiteKind
  /** Switch toe position on parent track centerline (local X, Y at rail top, Z). */
  toeX: number
  toeY: number
  toeZ: number
  /** Ballast/sleeper bed top Y below the switch toe (used to ground the point-machine box & rods). */
  bedY: number
  /** Unit forward vector along parent track entering the turnout at the toe. */
  fx: number
  fz: number
  /** Unit left vector perpendicular to forward at the toe: `(fz, -fx)`. */
  lx: number
  lz: number
  /** Diverging side: `+1` toward `+left`, `-1` toward `-left`. */
  branchSign: 1 | -1
  /** Distance from switch toe to V-frog nose where diverging inner rail crosses parent stock rail (m). */
  frogDistM: number
  /** Switch blade length from toe to heel (m). */
  bladeLenM: number
  /** Distance from station stop (m), used for priority sorting. */
  distFromStopM: number
  /** Unsigned diverging centerline offset magnitude `d(s) >= 0` at distance `s` from toe along parent track. */
  offsetAt(s: number): number
  /** Optional curved parent-track centerline frame at distance `s` from the toe (prevents tangent drift on curved throats). */
  frameAt?(s: number): TrackFrame
}

export interface TurnoutGeometrySink {
  quad(
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    d: [number, number, number],
    normal: [number, number, number],
    part: TurnoutPartKind
  ): void
}

export interface YardLineMapperLike {
  track2X(z: number): number
  toLocal(z: number, x: number, out: THREE.Vector3): THREE.Vector3
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v
}

/** Solve `offsetAt(s) === TURNOUT_GAUGE_M` on `[0, maxS]` via bisection. */
function solveFrogDistance(offsetAt: (s: number) => number, maxS: number): number {
  const hiLim = Math.max(MIN_FROG_DIST_M, maxS)
  if (offsetAt(hiLim) < TURNOUT_GAUGE_M) {
    return clamp(hiLim * 0.5, MIN_FROG_DIST_M, MAX_FROG_DIST_M)
  }
  let lo = 0
  let hi = hiLim
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) * 0.5
    if (offsetAt(mid) >= TURNOUT_GAUGE_M) hi = mid
    else lo = mid
  }
  return clamp((lo + hi) * 0.5, MIN_FROG_DIST_M, MAX_FROG_DIST_M)
}

/**
 * Derive exact switch-toe turnout sites for every turnout in a station's procedural yard ladder.
 * Uses the exact same `YardLineMap` as `buildYardTrackGeometry` (including curved `frameAt(s)` sampling along the
 * spline), guaranteeing millimetre-accurate alignment on both straight and curved station throats.
 */
export function detectYardTurnoutSites(
  graph: YardTrackGraph,
  map: YardLineMapperLike,
  bedOffsetY: number
): TurnoutSite[] {
  const sites: TurnoutSite[] = []
  const p0 = new THREE.Vector3()
  const p1 = new THREE.Vector3()
  const pMid = new THREE.Vector3()

  for (const t of graph.turnouts) {
    const site = yardTurnoutToSite(t, graph, map, bedOffsetY, p0, p1, pMid)
    if (site) sites.push(site)
  }
  return sites
}

function yardTurnoutToSite(
  t: YardTurnout,
  graph: YardTrackGraph,
  map: YardLineMapperLike,
  bedOffsetY: number,
  p0: THREE.Vector3,
  p1: THREE.Vector3,
  pMid: THREE.Vector3
): TurnoutSite | null {
  const child = graph.sidings[t.child]
  if (!child) return null
  const L = Math.abs(t.zChild - t.zParent)
  if (L < 8) return null
  const dir = t.zChild >= t.zParent ? 1 : -1
  const parentXAt = (z: number) => (t.parent < 0 ? map.track2X(z) : graph.sidings[t.parent].x)
  const px0 = parentXAt(t.zParent)
  const dxTotal = child.x - px0
  if (Math.abs(dxTotal) < TURNOUT_GAUGE_M * 0.8) return null

  const sampleFrame = (s: number): TrackFrame => {
    const z = t.zParent + dir * s
    const px = parentXAt(z)
    const h = 1.0
    const za = z - dir * h
    const zb = z + dir * h
    map.toLocal(z, px, p0)
    map.toLocal(za, parentXAt(za), pMid)
    map.toLocal(zb, parentXAt(zb), p1)
    const tx = p1.x - pMid.x
    const tz = p1.z - pMid.z
    const tl = Math.hypot(tx, tz) || 1
    const fx = tx / tl
    const fz = tz / tl
    return { x: p0.x, y: p0.y, z: p0.z, fx, fz, lx: fz, lz: -fx }
  }

  const f0 = sampleFrame(0)
  // Determine exact world-space diverging side using a midpoint sample on the turnout curve relative to the parent frame there.
  const halfS = L * 0.5
  const fHalf = sampleFrame(halfS)
  const zHalf = t.zParent + dir * halfS
  const xHalf = parentXAt(zHalf) + (child.x - parentXAt(zHalf)) * smootherstep01(0.5)
  map.toLocal(zHalf, xHalf, pMid)
  const sideProj = (pMid.x - fHalf.x) * fHalf.lx + (pMid.z - fHalf.z) * fHalf.lz
  const branchSign: 1 | -1 = sideProj >= 0 ? 1 : -1

  const offsetAt = (s: number) => {
    const z = t.zParent + dir * clamp(s, 0, L)
    return Math.abs(child.x - parentXAt(z)) * smootherstep01(clamp(s / L, 0, 1))
  }
  const frogDistM = solveFrogDistance(offsetAt, L)
  const bladeLenM = clamp(frogDistM * 0.36, 4.5, 8.5)

  return {
    kind: 'yard',
    toeX: f0.x,
    toeY: f0.y,
    toeZ: f0.z,
    bedY: f0.y + bedOffsetY,
    fx: f0.fx,
    fz: f0.fz,
    lx: f0.lx,
    lz: f0.lz,
    branchSign,
    frogDistM,
    bladeLenM,
    distFromStopM: Math.hypot(f0.x, f0.z),
    offsetAt,
    frameAt: sampleFrame
  }
}

export interface KitTurnoutPlacerLike {
  line(along: number): { x: number; z: number; lx: number; lz: number; y?: number }
}

/**
 * Detect authentic throat turnout sites from a compiled `KitTrackGraph`:
 * 1. Kit turnouts (`end === 'turnout'`) where an OSM branch merges onto a game track.
 * 2. True diverging kit junctions (`end === 'junction'`) where an OSM track splits off another run at a switch angle
 *    (`2.5°..38°`), ignoring collinear OSM way splits.
 * Prioritizes sites within `THROAT_PRIORITY_RADIUS_M` (120 m) of the station stop, deduplicates within
 * `KIT_TURNOUT_MIN_SPACING_M`, and caps at `MAX_KIT_TURNOUT_SITES` to stay within the per-station triangle budget.
 */
export function detectKitTurnoutSites(
  graph: KitTrackGraph,
  placer: KitTurnoutPlacerLike,
  kitRailHeights: (p: KitTrackPoint) => { railTopY: number; bedY: number },
  maxSites = MAX_KIT_TURNOUT_SITES
): TurnoutSite[] {
  const candidates: TurnoutSite[] = []

  // Build lightweight spatial grid over all run segments for fast junction partner lookup.
  const cellM = 20
  const grid = new Map<string, { ri: number; segIdx: number; a: KitTrackPoint; b: KitTrackPoint }[]>()
  for (let ri = 0; ri < graph.runs.length; ri++) {
    const pts = graph.runs[ri].pts
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1]
      const b = pts[i]
      const mx = (a.x + b.x) * 0.5
      const mz = (a.z + b.z) * 0.5
      const k = `${Math.floor(mx / cellM)},${Math.floor(mz / cellM)}`
      let list = grid.get(k)
      if (!list) grid.set(k, (list = []))
      list.push({ ri, segIdx: i - 1, a, b })
    }
  }

  for (let ri = 0; ri < graph.runs.length; ri++) {
    const run = graph.runs[ri]
    if (run.pts.length < 2) continue
    for (const side of [0, 1] as const) {
      const end = run.ends[side]
      if (end !== 'turnout' && end !== 'junction') continue
      const p = side === 0 ? run.pts[0] : run.pts[run.pts.length - 1]
      const distFromStopM = Math.hypot(p.x, p.z)
      if (distFromStopM > KIT_TURNOUT_MAX_DIST_M || Math.abs(p.gl) > KIT_TURNOUT_MAX_LATERAL_M) continue

      const ordered = side === 0 ? run.pts : [...run.pts].reverse()
      const q = ordered[1]
      const rdx = q.x - p.x
      const rdz = q.z - p.z
      const rdl = Math.hypot(rdx, rdz)
      if (rdl < 0.2) continue
      const rux = rdx / rdl
      const ruz = rdz / rdl

      let pfx = 0
      let pfz = 0
      let frameAt: ((s: number) => TrackFrame) | undefined

      if (end === 'turnout') {
        const ln0 = placer.line(p.ga)
        const lnPlus = placer.line(p.ga + 2)
        let gx = lnPlus.x - ln0.x
        let gz = lnPlus.z - ln0.z
        let gl = Math.hypot(gx, gz)
        if (gl < 0.1) {
          gx = -ln0.lz
          gz = ln0.lx
          gl = Math.hypot(gx, gz) || 1
        }
        gx /= gl
        gz /= gl
        const dirAlong = gx * rux + gz * ruz >= 0 ? 1 : -1
        pfx = gx * dirAlong
        pfz = gz * dirAlong
        const { railTopY } = kitRailHeights(p)
        // Follow the curved game-track centerline offset at `p.gl` when `line(ga)` tracks the local curve.
        const originCheck = Math.hypot(ln0.x + ln0.lx * p.gl - p.x, ln0.z + ln0.lz * p.gl - p.z)
        if (originCheck < 1.5) {
          const latOffset = p.gl
          frameAt = (s: number) => {
            const a = p.ga + dirAlong * s
            const la = placer.line(a)
            const lb = placer.line(a + dirAlong * 1.5)
            const px = la.x + la.lx * latOffset
            const pz = la.z + la.lz * latOffset
            const nx = lb.x + lb.lx * latOffset - px
            const nz = lb.z + lb.lz * latOffset - pz
            const nl = Math.hypot(nx, nz) || 1
            const fx = nx / nl
            const fz = nz / nl
            return { x: px, y: railTopY, z: pz, fx, fz, lx: fz, lz: -fx }
          }
        }
      } else {
        const cx = Math.floor(p.x / cellM)
        const cz = Math.floor(p.z / cellM)
        let bestD = 0.18
        let bestSeg: { ri: number; segIdx: number; a: KitTrackPoint; b: KitTrackPoint; t: number } | null = null
        for (let dx = -1; dx <= 1; dx++) {
          for (let dz = -1; dz <= 1; dz++) {
            const list = grid.get(`${cx + dx},${cz + dz}`)
            if (!list) continue
            for (const seg of list) {
              if (seg.ri === ri) continue
              const sx = seg.b.x - seg.a.x
              const sz = seg.b.z - seg.a.z
              const sl2 = sx * sx + sz * sz || 1
              const t = clamp(((p.x - seg.a.x) * sx + (p.z - seg.a.z) * sz) / sl2, 0, 1)
              const d = Math.hypot(p.x - seg.a.x - sx * t, p.z - seg.a.z - sz * t)
              if (d < bestD) {
                bestD = d
                bestSeg = { ...seg, t }
              }
            }
          }
        }
        if (!bestSeg) continue
        const sx = bestSeg.b.x - bestSeg.a.x
        const sz = bestSeg.b.z - bestSeg.a.z
        const sl = Math.hypot(sx, sz)
        if (sl < 0.2) continue
        const partnerDir = sx * rux + sz * ruz >= 0 ? 1 : -1
        const gx = (sx / sl) * partnerDir
        const gz = (sz / sl) * partnerDir
        const dot = clamp(gx * rux + gz * ruz, -1, 1)
        const angDeg = (Math.acos(Math.abs(dot)) * 180) / Math.PI
        if (angDeg < MIN_JUNCTION_ANGLE_DEG || angDeg > MAX_JUNCTION_ANGLE_DEG) continue
        pfx = gx
        pfz = gz

        // Sample curved partner polyline along `partnerDir` starting from the exact join point.
        const partnerPts = graph.runs[bestSeg.ri].pts
        const joinAlong = bestSeg.a.along + (bestSeg.b.along - bestSeg.a.along) * bestSeg.t
        const { railTopY } = kitRailHeights(p)
        frameAt = (s: number) => {
          const targetAlong = joinAlong + partnerDir * s
          if (targetAlong <= partnerPts[0].along) {
            return { x: p.x + pfx * s, y: railTopY, z: p.z + pfz * s, fx: pfx, fz: pfz, lx: pfz, lz: -pfx }
          }
          const last = partnerPts[partnerPts.length - 1]
          if (targetAlong >= last.along) {
            return { x: p.x + pfx * s, y: railTopY, z: p.z + pfz * s, fx: pfx, fz: pfz, lx: pfz, lz: -pfx }
          }
          for (let k = 1; k < partnerPts.length; k++) {
            const a = partnerPts[k - 1], b = partnerPts[k]
            if (targetAlong <= b.along) {
              const span = b.along - a.along
              const u = span > 1e-5 ? (targetAlong - a.along) / span : 0
              const px = a.x + (b.x - a.x) * u
              const pz = a.z + (b.z - a.z) * u
              const ddx = (b.x - a.x) * partnerDir
              const ddz = (b.z - a.z) * partnerDir
              const ddl = Math.hypot(ddx, ddz) || 1
              const fx = ddx / ddl
              const fz = ddz / ddl
              return { x: px, y: railTopY, z: pz, fx, fz, lx: fz, lz: -fx }
            }
          }
          return { x: p.x + pfx * s, y: railTopY, z: p.z + pfz * s, fx: pfx, fz: pfz, lx: pfz, lz: -pfx }
        }
      }

      const site = kitRunToSite(
        end === 'turnout' ? 'kit-turnout' : 'kit-junction',
        ordered,
        pfx,
        pfz,
        distFromStopM,
        kitRailHeights,
        frameAt
      )
      if (site) candidates.push(site)
    }
  }

  // Sort: within 120 m throat priority band first, then turnouts before junctions, then closest to stop + mainline.
  candidates.sort((a, b) => {
    const aNear = a.distFromStopM <= THROAT_PRIORITY_RADIUS_M ? 0 : 1
    const bNear = b.distFromStopM <= THROAT_PRIORITY_RADIUS_M ? 0 : 1
    if (aNear !== bNear) return aNear - bNear
    const aKind = a.kind === 'kit-turnout' ? 0 : 1
    const bKind = b.kind === 'kit-turnout' ? 0 : 1
    if (aKind !== bKind) return aKind - bKind
    return a.distFromStopM - b.distFromStopM
  })

  const picked: TurnoutSite[] = []
  for (const c of candidates) {
    if (picked.length >= maxSites) break
    if (picked.some((e) => Math.hypot(e.toeX - c.toeX, e.toeZ - c.toeZ) < KIT_TURNOUT_MIN_SPACING_M)) continue
    picked.push(c)
  }
  return picked
}

function kitRunToSite(
  kind: 'kit-turnout' | 'kit-junction',
  ordered: readonly KitTrackPoint[],
  fx: number,
  fz: number,
  distFromStopM: number,
  kitRailHeights: (p: KitTrackPoint) => { railTopY: number; bedY: number },
  frameAt?: (s: number) => TrackFrame
): TurnoutSite | null {
  const toe = ordered[0]
  const lx = fz
  const lz = -fx

  // Project departing kit run vertices into the local (s along parent centerline, lat along parent left) frame up to 45 m.
  const samplesS: number[] = [0]
  const samplesLat: number[] = [0]
  let sideHint = 0
  for (let i = 1; i < ordered.length; i++) {
    const dx = ordered[i].x - toe.x
    const dz = ordered[i].z - toe.z
    const sApprox = dx * fx + dz * fz
    if (sApprox <= samplesS[samplesS.length - 1] + 0.05) continue
    const fr = frameAt ? frameAt(sApprox) : { x: toe.x + fx * sApprox, y: toe.y, z: toe.z + fz * sApprox, fx, fz, lx, lz }
    const lat = (ordered[i].x - fr.x) * fr.lx + (ordered[i].z - fr.z) * fr.lz
    samplesS.push(sApprox)
    samplesLat.push(lat)
    if (sideHint === 0 && Math.abs(lat) >= 0.25) sideHint = lat > 0 ? 1 : -1
    if (sApprox > 45) break
  }
  if (samplesS.length < 2 || sideHint === 0) return null
  const branchSign: 1 | -1 = sideHint > 0 ? 1 : -1

  const absLat = samplesLat.map((l) => Math.max(0, l * branchSign))
  const maxS = samplesS[samplesS.length - 1]
  const maxSep = absLat[absLat.length - 1]
  if (maxSep < 0.8) return null

  const offsetAt = (s: number): number => {
    if (s <= 0) return 0
    for (let i = 1; i < samplesS.length; i++) {
      if (s <= samplesS[i]) {
        const span = samplesS[i] - samplesS[i - 1]
        const t = span > 1e-5 ? (s - samplesS[i - 1]) / span : 0
        return absLat[i - 1] + (absLat[i] - absLat[i - 1]) * t
      }
    }
    const n = samplesS.length
    const ds = samplesS[n - 1] - samplesS[n - 2]
    const slope = ds > 1e-5 ? Math.max(0.05, (absLat[n - 1] - absLat[n - 2]) / ds) : 0.1
    return absLat[n - 1] + (s - samplesS[n - 1]) * slope
  }

  const frogDistM = solveFrogDistance(offsetAt, Math.max(maxS, MAX_FROG_DIST_M))
  const bladeLenM = clamp(frogDistM * 0.36, 4.5, 8.5)
  const { railTopY, bedY } = kitRailHeights(toe)

  return {
    kind,
    toeX: toe.x,
    toeY: railTopY,
    toeZ: toe.z,
    bedY,
    fx,
    fz,
    lx,
    lz,
    branchSign,
    frogDistM,
    bladeLenM,
    distFromStopM,
    offsetAt,
    frameAt
  }
}

/**
 * Emit an authentic low-poly turnout hardware assembly (158 triangles) directly into the caller's rail/steel buffer:
 * - Tapered switch blades (closed through blade + open diverging blade)
 * - Stretcher bars + point-machine drive rod
 * - Precision V-frog (common crossing) + recessed steel baseplate + flared wing rails
 * - Two check rails (guard rails opposite the frog on both outer stock rails)
 * - Grounded trackside point-machine box + motor cap + rodding trunking
 *
 * Uses `site.frameAt(s)` when provided so blades, V-frog, wing rails, and check rails hug curved station throats
 * to millimetre precision with zero tangent drift. All horizontal caps face strictly upward (`[0, 1, 0]`) and all
 * side walls are strictly vertical (`normal.y === 0`), with zero bottom caps (`down === 0`).
 */
export function emitTurnoutHardware(site: TurnoutSite, sink: TurnoutGeometrySink): number {
  const { toeX, toeY, toeZ, bedY, fx, fz, lx, lz, branchSign: bs, frogDistM, bladeLenM, offsetAt, frameAt } = site
  const hg = TURNOUT_HALF_GAUGE_M
  const bedRelY = bedY - toeY
  let tris = 0

  const frameOf = (s: number): TrackFrame =>
    frameAt ? frameAt(s) : { x: toeX + fx * s, y: toeY, z: toeZ + fz * s, fx, fz, lx, lz }

  const P = (s: number, across: number, dyFromRailTop: number): [number, number, number] => {
    const f = frameOf(s)
    return [f.x + f.lx * across, f.y + dyFromRailTop, f.z + f.lz * across]
  }

  const emitQuad = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    d: [number, number, number],
    n: [number, number, number],
    part: TurnoutPartKind
  ) => {
    sink.quad(a, b, c, d, n, part)
    tris += 2
  }

  /** Emit a rail-like segmented beam (top + left side + right side, 3 quads = 6 tris per segment). */
  const emitRailBeam = (
    ss: readonly number[],
    centers: readonly number[],
    halfWidths: readonly number[],
    dyBot: number,
    dyTop: number,
    part: TurnoutPartKind
  ) => {
    for (let i = 0; i + 1 < ss.length; i++) {
      const s0 = ss[i], s1 = ss[i + 1]
      const c0 = centers[i], c1 = centers[i + 1]
      const w0 = halfWidths[i], w1 = halfWidths[i + 1]

      const tl0 = P(s0, c0 + w0, dyTop), tr0 = P(s0, c0 - w0, dyTop)
      const tl1 = P(s1, c1 + w1, dyTop), tr1 = P(s1, c1 - w1, dyTop)
      const bl0 = P(s0, c0 + w0, dyBot), br0 = P(s0, c0 - w0, dyBot)
      const bl1 = P(s1, c1 + w1, dyBot), br1 = P(s1, c1 - w1, dyBot)

      emitQuad(tr0, tl0, tl1, tr1, [0, 1, 0], part)

      const dlx = tl1[0] - tl0[0], dlz = tl1[2] - tl0[2]
      const dll = Math.hypot(dlx, dlz) || 1
      emitQuad(bl0, bl1, tl1, tl0, [dlz / dll, 0, -dlx / dll], part)

      const drx = tr1[0] - tr0[0], drz = tr1[2] - tr0[2]
      const drl = Math.hypot(drx, drz) || 1
      emitQuad(br1, br0, tr0, tr1, [-drz / drl, 0, drx / drl], part)
    }
  }

  /** Emit a grounded open-bottom box aligned to `(fwd, left)` at `sMid`: top + 4 vertical walls (5 quads = 10 tris). */
  const emitBox = (
    s0: number,
    s1: number,
    a0: number,
    a1: number,
    dyBot: number,
    dyTop: number,
    part: TurnoutPartKind
  ) => {
    const loA = Math.min(a0, a1), hiA = Math.max(a0, a1)
    const loS = Math.min(s0, s1), hiS = Math.max(s0, s1)
    const fm = frameOf((loS + hiS) * 0.5)
    const t00 = P(loS, loA, dyTop), t01 = P(loS, hiA, dyTop), t11 = P(hiS, hiA, dyTop), t10 = P(hiS, loA, dyTop)
    const b00 = P(loS, loA, dyBot), b01 = P(loS, hiA, dyBot), b11 = P(hiS, hiA, dyBot), b10 = P(hiS, loA, dyBot)

    emitQuad(t00, t01, t11, t10, [0, 1, 0], part)
    emitQuad(b01, b11, t11, t01, [fm.lx, 0, fm.lz], part)
    emitQuad(b10, b00, t00, t10, [-fm.lx, 0, -fm.lz], part)
    emitQuad(b11, b10, t10, t11, [fm.fx, 0, fm.fz], part)
    emitQuad(b00, b01, t01, t00, [-fm.fx, 0, -fm.fz], part)
  }

  /** Emit a slim 3-face lateral bar (top + front wall + back wall, 6 tris). */
  const emitCrossBar = (
    sCenter: number,
    halfS: number,
    a0: number,
    a1: number,
    dyBot: number,
    dyTop: number,
    part: TurnoutPartKind
  ) => {
    const loA = Math.min(a0, a1), hiA = Math.max(a0, a1)
    const loS = sCenter - halfS, hiS = sCenter + halfS
    const fm = frameOf(sCenter)
    const t00 = P(loS, loA, dyTop), t01 = P(loS, hiA, dyTop), t11 = P(hiS, hiA, dyTop), t10 = P(hiS, loA, dyTop)
    const b00 = P(loS, loA, dyBot), b01 = P(loS, hiA, dyBot), b11 = P(hiS, hiA, dyBot), b10 = P(hiS, loA, dyBot)

    emitQuad(t00, t01, t11, t10, [0, 1, 0], part)
    emitQuad(b11, b10, t10, t11, [fm.fx, 0, fm.fz], part)
    emitQuad(b00, b01, t01, t00, [-fm.fx, 0, -fm.fz], part)
  }

  const railBotDy = Math.min(bedRelY + 0.01, -0.14)

  // 1. Two tapered switch blades (36 tris)
  const bladeSs = [0, bladeLenM * 0.33, bladeLenM * 0.67, bladeLenM]
  const bladeHalfW = [0.014, 0.022, 0.030, 0.034]
  const closedCenters = bladeSs.map((_, i) => {
    const t = i / 3
    return bs * (hg - 0.044 * (1 - t) - 0.012 * t)
  })
  emitRailBeam(bladeSs, closedCenters, bladeHalfW, railBotDy, -0.002, 'blade')

  const openCenters = bladeSs.map((s, i) => {
    const t = i / 3
    const openToe = -bs * (hg - 0.115)
    const target = bs * (offsetAt(s) - hg)
    return openToe * (1 - t) + target * t
  })
  emitRailBeam(bladeSs, openCenters, bladeHalfW, railBotDy, -0.002, 'blade')

  // 2. Stretcher bars & drive rod between blades and point machine (18 tris)
  const rodBotDy = bedRelY + 0.01
  const rodTopDy = bedRelY + 0.062
  emitCrossBar(0.55, 0.045, -bs * (hg - 0.08), bs * (hg - 0.04), rodBotDy, rodTopDy, 'rod')
  emitCrossBar(1.95, 0.045, -bs * (hg - 0.08), bs * (hg - 0.04), rodBotDy, rodTopDy, 'rod')
  emitCrossBar(0.70, 0.04, bs * (hg - 0.04), bs * (hg + 0.96), rodBotDy, rodTopDy + 0.008, 'rod')

  // 3. Precision V-frog (common crossing) + recessed steel baseplate + flared wing rails (38 tris)
  const sf = frogDistM
  const fS0 = sf - 0.10
  const fS1 = sf + 1.85
  const frogSpan = clamp(offsetAt(fS1) - offsetAt(sf) + 0.04, 0.16, 0.28)
  const frogTopDy = 0.003
  const frogBotDy = railBotDy

  const hOuter = bs * (hg + frogSpan)
  const hInner = bs * (hg - 0.032)
  const hLo = Math.min(hOuter, hInner), hHi = Math.max(hOuter, hInner)
  const nLo = Math.min(bs * (hg + 0.018), bs * (hg - 0.018)), nHi = Math.max(bs * (hg + 0.018), bs * (hg - 0.018))
  const ft00 = P(fS0, nLo, frogTopDy), ft01 = P(fS0, nHi, frogTopDy)
  const ft11 = P(fS1, hHi, frogTopDy), ft10 = P(fS1, hLo, frogTopDy)
  const fb00 = P(fS0, nLo, frogBotDy), fb01 = P(fS0, nHi, frogBotDy)
  const fb11 = P(fS1, hHi, frogBotDy), fb10 = P(fS1, hLo, frogBotDy)
  const fFrog = frameOf(fS1)
  emitQuad(ft00, ft01, ft11, ft10, [0, 1, 0], 'frog')
  const fwlx = ft11[0] - ft01[0], fwlz = ft11[2] - ft01[2], fwll = Math.hypot(fwlx, fwlz) || 1
  emitQuad(fb01, fb11, ft11, ft01, [fwlz / fwll, 0, -fwlx / fwll], 'frog')
  const fwrx = ft10[0] - ft00[0], fwrz = ft10[2] - ft00[2], fwrl = Math.hypot(fwrx, fwrz) || 1
  emitQuad(fb10, fb00, ft00, ft10, [-fwrz / fwrl, 0, fwrx / fwrl], 'frog')
  emitQuad(fb11, fb10, ft10, ft11, [fFrog.fx, 0, fFrog.fz], 'frog')

  // Frog steel baseplate sitting flush on sleepers (top + 2 long sides = 6 tris)
  const bpA0 = bs * (hg - 0.16), bpA1 = bs * (hg + frogSpan + 0.12)
  const bpLo = Math.min(bpA0, bpA1), bpHi = Math.max(bpA0, bpA1)
  const fBp = frameOf(sf + 0.6)
  const bpt00 = P(sf - 0.9, bpLo, bedRelY + 0.025), bpt01 = P(sf - 0.9, bpHi, bedRelY + 0.025)
  const bpt11 = P(fS1 + 0.05, bpHi, bedRelY + 0.025), bpt10 = P(fS1 + 0.05, bpLo, bedRelY + 0.025)
  const bpb00 = P(sf - 0.9, bpLo, bedRelY - 0.015), bpb01 = P(sf - 0.9, bpHi, bedRelY - 0.015)
  const bpb11 = P(fS1 + 0.05, bpHi, bedRelY - 0.015), bpb10 = P(fS1 + 0.05, bpLo, bedRelY - 0.015)
  emitQuad(bpt00, bpt01, bpt11, bpt10, [0, 1, 0], 'frog')
  emitQuad(bpb01, bpb11, bpt11, bpt01, [fBp.lx, 0, fBp.lz], 'frog')
  emitQuad(bpb10, bpb00, bpt00, bpt10, [-fBp.lx, 0, -fBp.lz], 'frog')

  // Two slim flared wing rails flanking the V-frog throat (24 tris)
  const wingSs = [sf - 1.35, sf - 0.10, sf + 0.85]
  const wingW = [0.028, 0.028, 0.028]
  const wingInner = [bs * (hg - 0.085), bs * (hg - 0.085), bs * (hg - 0.175)]
  const wingOuter = [bs * (offsetAt(wingSs[0]) - hg + 0.085), bs * (hg + 0.085), bs * (hg + frogSpan * 0.55 + 0.13)]
  emitRailBeam(wingSs, wingInner, wingW, railBotDy, 0.004, 'wing')
  emitRailBeam(wingSs, wingOuter, wingW, railBotDy, 0.004, 'wing')

  // 4. Two check rails (guard rails directly opposite the V-frog, raised +24 mm, 36 tris)
  const chkSs = [sf - 1.85, sf - 1.45, sf + 1.45, sf + 1.85]
  const chkW = [0.027, 0.027, 0.027, 0.027]
  const chkTopDy = 0.024
  // Opposite straight-side outer stock rail (-bs * hg)
  const chkStraight = [
    -bs * (hg - 0.175),
    -bs * (hg - 0.105),
    -bs * (hg - 0.105),
    -bs * (hg - 0.175)
  ]
  emitRailBeam(chkSs, chkStraight, chkW, railBotDy, chkTopDy, 'check')

  // Opposite diverging-side outer stock rail (bs * (d(s) + hg))
  const chkDiv = [
    bs * (offsetAt(chkSs[0]) + hg - 0.175),
    bs * (offsetAt(chkSs[1]) + hg - 0.105),
    bs * (offsetAt(chkSs[2]) + hg - 0.105),
    bs * (offsetAt(chkSs[3]) + hg - 0.175)
  ]
  emitRailBeam(chkSs, chkDiv, chkW, railBotDy, chkTopDy, 'check')

  // 5. Trackside point-machine box (Weichenantrieb) + motor cap lid + rodding trunk (30 tris)
  const boxCenterA = bs * (hg + 1.15)
  const boxBotDy = bedRelY - 0.06
  const boxTopDy = 0.04
  emitBox(0.25, 1.15, boxCenterA - 0.24, boxCenterA + 0.24, boxBotDy, boxTopDy, 'box')
  emitBox(0.43, 0.97, boxCenterA - 0.16, boxCenterA + 0.16, boxTopDy, boxTopDy + 0.055, 'box-lid')
  emitBox(0.60, 0.80, bs * (hg + 0.10), bs * (hg + 0.94), bedRelY - 0.03, -0.025, 'box')

  return tris
}

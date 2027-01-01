// Offline topology-preserving road-graph compiler (Road Stage B1).
// Pure Node (zero external dependencies), operating in track-local metres/decimetres on
// docs/landscape/stations/streets/<id>.json + docs/landscape/stations/osm/<id>.json.
//
// Phases:
//   1. Topology-preserving cleanup: level-aware splitting at shared junctions, <= 1.5 m dangling snap,
//      degree-2 chain merging on (cls, oneway, lanes, width, bridge, layer), < 8 m micro-stub pruning,
//      pinned-junction Douglas-Peucker simplification (tol = 0.8 m), and opposite-direction oneway
//      boulevard pairing (same name, < 18 m separation).
//   2. Junction polygons & setback arms: per-arm setbacks (maxArmHalfWidth + 1.5 m / edge-line intersection),
//      unified non-overlapping CCW junction fill polygons with smooth kerb fillets, trimmed arm polylines,
//      and crossing anchors at exact setback lines (preferring OSM streets.crossings first).
//   3. Grade separation metadata: bridge/layer>0 detection over rail/water/road (preventing ex.ballast cuts),
//      deterministic ramp/deck clearance profiles (+6.5 m rail / +3.0 m water, <= 6% max grade), and
//      tunnel/layer<0 portal cut markers where subsurface ways meet surface roads.

import { toledoStreets } from './toledo.mjs'
import { gzipSync } from 'node:zlib'
import { joinShortRoadJunctions } from './roadPolygonUnion.mjs'
import { lineIndex, sampleWays } from '../../../scripts/lib/roadMetrics.mjs'
import { makeFrame } from './geo.mjs'
import { ROAD_CODES, encodeRoadFlags, roadHalfWidthDm } from './kit.mjs'
import { CROSSING_KINDS, STREET_CLASSES } from './streets.mjs'

export const ROAD_GRAPH_VERSION = 1
export const DEFAULT_DP_TOL_M = 0.8
export const DEFAULT_MIN_STUB_M = 8.0
export const DEFAULT_SNAP_TOL_M = 1.5
export const DEFAULT_DUAL_MAX_SEP_M = 18.0
export const DEFAULT_DUAL_MIN_SEP_M = 1.5
export const DEFAULT_SETBACK_MARGIN_M = 1.5
export const RAIL_CLEARANCE_M = 6.5
// Bridge rise above the approach terrain, in metres. On Chapel, Olive, Orms,
// Main St (Poughkeepsie), US-9/20 & Riverside (Albany-Rensselaer), I-81 BUS ramps (Syracuse), East Main St (Rochester),
// and I-75 / Anthony Wayne Trail / Collingwood / Miami St / Oak St (Toledo),
// the 0.55 m deck over the lowered rail bed needs extra height to keep the 5.6 m envelope clear.
// Design allowance, not a surveyed road height.
const RAIL_DECK_RISE_M = new Map([
  // Memorial Shoreway over the descending Waterfront pair (Main Avenue).
  // Include the remaining ramp rise above the Flats in the clearance.
  [55552309, 8.5], [122615187, 8.5],
  // Autoroute Dufferin-Montmorency over the curved north approach to Gare du Palais.
  [25290916, 10.8], [25290919, 10.8], [118535482, 10.8], [613811058, 10.8],
  [1106132890, 10.8], [1430926082, 10.8], [1431066160, 10.8], [1589899051, 10.8],
  [94003135, 6.8], [216999486, 6.8], [579235147, 6.8], [479614133, 6.8],
  [33104246, 7.2], [385064470, 7.2], [131813362, 6.8], [5640051, 6.8],
  [42044192, 6.9], [42044193, 6.9], [42044201, 6.9], [43149224, 6.9], [48732028, 6.9],
  // I-75 and its ramps cross Broadway, which itself clears the Chicago Line.
  [8778640, 14], [38425599, 14], [38425616, 14], [38425714, 7.7], [561390597, 14], [1333462014, 14],
  [202357968, 7.2], [329068558, 6.9], [329068560, 6.9], [91874001, 6.9], [91873975, 6.9],
  [24213605, 6.8],
  [699559420, 7.2], [30749677, 7.2],
  [112407178, 7.2], [112407182, 7.2],
])
// Station-kit OSM way IDs excluded from roadGraph:
// - Lincoln Salt Creek Rdwy (129088508, 129088511): owned cleanly by lincoln-ne-omaha/crossings.ts at r > 2 km (eliminates stacked duplicate viaduct)
// - Lincoln UNL parking-lot dead-end service stubs & severed N 17th St grass stub near Salt Creek Rdwy
// - Omaha rail-crossing dead-end service spur (1253674252, 769227360) crashing into building a[241] at Pacific St & S 6th St
const EXCLUDED_KIT_WAY_IDS = new Set([
  129088508, 129088511,
  867447708, 867447709, 867447710, 867447711, 867447712, 867447713, 867447717,
  14149311, 129088506, 129584700, 217865064,
  1253674252, 769227360,
])
// Surface streets that run cleanly parallel just outside the track rails without crossing them,
// or cross tracks at grade where ballast cuts would leave a dead-end gap:
// - Omaha Pacific Street (187884259) approaching South 6th Street
// - South Bend Bendix Dr at-grade railroad crossing (17545315, 129768972, 147776194, 129768978)
// - Cleveland Front Avenue and its service drive pass under the Waterfront viaduct.
const NO_BALLAST_CUT_WAY_IDS = new Set([
  187884259, 14085422, 757073821, 17545315, 129768972, 147776194, 129768978,
  1132703236, 227780363,
])
export const WATER_CLEARANCE_M = 3.0
export const ROAD_OVERPASS_CLEARANCE_M = 5.0
export const DEFAULT_BRIDGE_CLEARANCE_M = 3.0
export const MAX_RAMP_GRADE = 0.06
export const KIT_ROAD_FLAG_NO_BALLAST_CUT = 32
export const KIT_ROAD_FLAG_PAIRED_DUAL = 64

const PAINTED_CROSSING_KINDS = new Set(['zebra', 'marked', 'traffic_signals', 'uncontrolled'])
const MAJOR_OR_BUSY = new Set([
  'motorway', 'trunk', 'primary', 'secondary', 'tertiary',
  'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link'
])
const NON_TRAFFIC = new Set(['pedestrian', 'service'])
const DEG_TO_RAD = Math.PI / 180
const EPS = 1e-6

const dm = (v) => Math.round(v * 10)
const round2 = (v) => Math.round(v * 100) / 100
const round3 = (v) => Math.round(v * 1000) / 1000
const nodeKey = (x, y) => `${Math.round(x * 10)},${Math.round(y * 10)}`

function roadClassCode(cls) {
  const base = String(cls ?? '').replace(/_link$/, '')
  const idx = ROAD_CODES.indexOf(base)
  return idx >= 0 ? idx : ROAD_CODES.indexOf('unclassified')
}

function polylineLength(pts) {
  let len = 0
  for (let i = 0; i + 1 < pts.length; i++) {
    len += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1])
  }
  return len
}

function dedupePts(pts, minDist = 0.05) {
  if (!pts?.length) return []
  const out = [[pts[0][0], pts[0][1]]]
  for (let i = 1; i < pts.length; i++) {
    const prev = out[out.length - 1]
    if (Math.hypot(pts[i][0] - prev[0], pts[i][1] - prev[1]) >= minDist) {
      out.push([pts[i][0], pts[i][1]])
    }
  }
  return out
}

function segDistAndProj(px, py, ax, ay, bx, by) {
  const dx = bx - ax
  const dy = by - ay
  const l2 = dx * dx + dy * dy
  const t = l2 > 1e-12 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0
  const qx = ax + t * dx
  const qy = ay + t * dy
  return { dist: Math.hypot(px - qx, py - qy), t, x: qx, y: qy }
}

function onSegment(p, q, r, eps = 1e-4) {
  return (
    q[0] <= Math.max(p[0], r[0]) + eps &&
    q[0] >= Math.min(p[0], r[0]) - eps &&
    q[1] <= Math.max(p[1], r[1]) + eps &&
    q[1] >= Math.min(p[1], r[1]) - eps
  )
}

function segsIntersect(a, b, c, d, eps = 1e-6) {
  const cross = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
  const d1 = cross(c, d, a)
  const d2 = cross(c, d, b)
  const d3 = cross(a, b, c)
  const d4 = cross(a, b, d)
  if (((d1 > eps && d2 < -eps) || (d1 < -eps && d2 > eps)) && ((d3 > eps && d4 < -eps) || (d3 < -eps && d4 > eps))) {
    return true
  }
  if (Math.abs(d1) <= eps && onSegment(c, a, d, eps)) return true
  if (Math.abs(d2) <= eps && onSegment(c, b, d, eps)) return true
  if (Math.abs(d3) <= eps && onSegment(a, c, b, eps)) return true
  if (Math.abs(d4) <= eps && onSegment(a, d, b, eps)) return true
  return false
}

function segmentIntersectionPoint(a, b, c, d) {
  const rX = b[0] - a[0], rY = b[1] - a[1]
  const sX = d[0] - c[0], sY = d[1] - c[1]
  const denom = rX * sY - rY * sX
  if (Math.abs(denom) < 1e-9) return null
  const qpX = c[0] - a[0], qpY = c[1] - a[1]
  const t = (qpX * sY - qpY * sX) / denom
  const u = (qpX * rY - qpY * rX) / denom
  if (t >= -1e-6 && t <= 1 + 1e-6 && u >= -1e-6 && u <= 1 + 1e-6) {
    return { t: Math.max(0, Math.min(1, t)), u: Math.max(0, Math.min(1, u)), x: a[0] + t * rX, y: a[1] + t * rY }
  }
  return null
}

export function polygonSignedArea(ring) {
  if (!ring || ring.length < 3) return 0
  let sum = 0
  for (let i = 0; i < ring.length; i++) {
    const [x0, y0] = ring[i]
    const [x1, y1] = ring[(i + 1) % ring.length]
    sum += x0 * y1 - x1 * y0
  }
  return sum * 0.5
}

export function polygonHasSelfIntersection(ring) {
  const n = ring.length
  if (n < 4) return false
  for (let i = 0; i < n; i++) {
    const a = ring[i]
    const b = ring[(i + 1) % n]
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue
      const c = ring[j]
      const d = ring[(j + 1) % n]
      if (segsIntersect(a, b, c, d, 1e-4)) return true
    }
  }
  return false
}

function convexHullCCW(points) {
  const unique = []
  const seen = new Set()
  for (const [x, y] of points) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue
    const k = `${Math.round(x * 100)},${Math.round(y * 100)}`
    if (seen.has(k)) continue
    seen.add(k)
    unique.push([x, y])
  }
  if (unique.length < 3) return unique
  unique.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const lower = []
  for (const p of unique) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 1e-6) lower.pop()
    lower.push(p)
  }
  const upper = []
  for (let i = unique.length - 1; i >= 0; i--) {
    const p = unique[i]
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 1e-6) upper.pop()
    upper.push(p)
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1))
}

function pointInRing(px, py, ring) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

function pointAtDistance(pts, distM, fromEnd = false) {
  const ordered = fromEnd ? [...pts].reverse() : pts
  if (ordered.length < 2) {
    return { x: ordered[0]?.[0] ?? 0, y: ordered[0]?.[1] ?? 0, ux: 1, uy: 0, s: 0 }
  }
  let acc = 0
  for (let i = 0; i + 1 < ordered.length; i++) {
    const [x0, y0] = ordered[i]
    const [x1, y1] = ordered[i + 1]
    const segLen = Math.hypot(x1 - x0, y1 - y0)
    if (segLen < 1e-9) continue
    if (acc + segLen >= distM || i === ordered.length - 2) {
      const t = Math.max(0, Math.min(1, (distM - acc) / segLen))
      return {
        x: x0 + (x1 - x0) * t,
        y: y0 + (y1 - y0) * t,
        ux: (x1 - x0) / segLen,
        uy: (y1 - y0) / segLen,
        s: Math.min(distM, acc + segLen)
      }
    }
    acc += segLen
  }
  const last = ordered[ordered.length - 1]
  const prev = ordered[ordered.length - 2]
  const len = Math.hypot(last[0] - prev[0], last[1] - prev[1]) || 1
  return { x: last[0], y: last[1], ux: (last[0] - prev[0]) / len, uy: (last[1] - prev[1]) / len, s: acc }
}

/** Outward tangent direction at an edge endpoint averaged over `probeM` metres to suppress tiny end kinks. */
function outwardTangent(pts, fromEnd, probeM = 4) {
  const ordered = fromEnd ? [...pts].reverse() : pts
  const p0 = ordered[0]
  const p1 = pointAtDistance(ordered, Math.min(probeM, polylineLength(ordered)), false)
  let dx = p1.x - p0[0]
  let dy = p1.y - p0[1]
  let len = Math.hypot(dx, dy)
  if (len < 1e-4 && ordered.length >= 2) {
    dx = ordered[1][0] - p0[0]
    dy = ordered[1][1] - p0[1]
    len = Math.hypot(dx, dy)
  }
  if (len < 1e-9) return [1, 0]
  return [dx / len, dy / len]
}

/** Clips `setbackStart` metres from start and `setbackEnd` metres from end of a polyline. */
export function trimPolyline(pts, setbackStart, setbackEnd) {
  const total = polylineLength(pts)
  if (total <= 1e-6 || setbackStart + setbackEnd >= total - 0.05) return []
  const s0 = Math.max(0, setbackStart)
  const s1 = Math.max(s0, total - Math.max(0, setbackEnd))
  const out = []
  let acc = 0
  for (let i = 0; i + 1 < pts.length; i++) {
    const [x0, y0] = pts[i]
    const [x1, y1] = pts[i + 1]
    const len = Math.hypot(x1 - x0, y1 - y0)
    if (len < 1e-9) continue
    const segStart = acc
    const segEnd = acc + len
    if (segEnd < s0 - 1e-6) { acc = segEnd; continue }
    if (segStart > s1 + 1e-6) break
    const t0 = segStart < s0 ? (s0 - segStart) / len : 0
    const t1 = segEnd > s1 ? (s1 - segStart) / len : 1
    if (out.length === 0) out.push([x0 + (x1 - x0) * t0, y0 + (y1 - y0) * t0])
    const px = x0 + (x1 - x0) * t1
    const py = y0 + (y1 - y0) * t1
    const prev = out[out.length - 1]
    if (Math.hypot(px - prev[0], py - prev[1]) >= 0.02) out.push([px, py])
    acc = segEnd
  }
  return out.length >= 2 ? out : []
}

/** Douglas-Peucker simplification keeping both endpoints strictly pinned. */
export function simplifyPolylinePinned(pts, tolM = DEFAULT_DP_TOL_M) {
  if (!pts || pts.length <= 2 || tolM <= 0) return pts ? pts.map((p) => [p[0], p[1]]) : []
  const keep = new Uint8Array(pts.length)
  keep[0] = 1
  keep[pts.length - 1] = 1
  const recurse = (lo, hi) => {
    if (hi - lo <= 1) return
    const [ax, ay] = pts[lo]
    const [bx, by] = pts[hi]
    let worst = -1
    let split = -1
    for (let i = lo + 1; i < hi; i++) {
      const { dist } = segDistAndProj(pts[i][0], pts[i][1], ax, ay, bx, by)
      if (dist > worst) {
        worst = dist
        split = i
      }
    }
    if (worst > tolM && split > lo && split < hi) {
      keep[split] = 1
      recurse(lo, split)
      recurse(split, hi)
    }
  }
  recurse(0, pts.length - 1)
  const out = []
  for (let i = 0; i < pts.length; i++) if (keep[i]) out.push([pts[i][0], pts[i][1]])
  return out
}

function makeFrameConverter(srcFrame, dstFrame) {
  if (
    !srcFrame?.origin ||
    !dstFrame?.origin ||
    (srcFrame.origin[0] === dstFrame.origin[0] &&
      srcFrame.origin[1] === dstFrame.origin[1] &&
      srcFrame.travelBearingDeg === dstFrame.travelBearingDeg)
  ) {
    return (a, l) => [a, l]
  }
  const sf = makeFrame(srcFrame.origin[0], srcFrame.origin[1], srcFrame.travelBearingDeg)
  const df = makeFrame(dstFrame.origin[0], dstFrame.origin[1], dstFrame.travelBearingDeg)
  const sfe = Math.sin(srcFrame.travelBearingDeg * DEG_TO_RAD)
  const sfn = Math.cos(srcFrame.travelBearingDeg * DEG_TO_RAD)
  return (a, l) => {
    const e = a * sfe - l * sfn
    const n = a * sfn + l * sfe
    const [lat, lon] = sf.fromEN(e, n)
    return df.toTrack(lat, lon)
  }
}

/** Matches street names from osm/<id>.json `roads[].n` onto streets ways by spatial proximity & class. */
function buildOsmNameLookup(osm, targetFrame) {
  if (!osm?.roads?.length) return () => null
  const conv = makeFrameConverter(osm.frame, targetFrame)
  const cell = 25
  const grid = new Map()
  const items = []
  for (const r of osm.roads) {
    if (!r.n || !r.local || r.local.length < 2) continue
    const pts = r.local.map(([a, l]) => conv(a, l))
    const idx = items.length
    items.push({ name: String(r.n).trim(), cls: r.cls, pts })
    for (let i = 0; i + 1 < pts.length; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1]
      for (let gx = Math.floor(Math.min(x0, x1) / cell); gx <= Math.floor(Math.max(x0, x1) / cell); gx++) {
        for (let gy = Math.floor(Math.min(y0, y1) / cell); gy <= Math.floor(Math.max(y0, y1) / cell); gy++) {
          const k = `${gx},${gy}`
          let b = grid.get(k)
          if (!b) grid.set(k, (b = []))
          b.push([idx, i])
        }
      }
    }
  }
  return (cls, pts) => {
    if (!pts.length) return null
    const mid = pointAtDistance(pts, polylineLength(pts) * 0.5, false)
    const cx = Math.floor(mid.x / cell)
    const cy = Math.floor(mid.y / cell)
    let bestName = null
    let bestD = 8.0
    const baseCls = String(cls).replace(/_link$/, '')
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const bucket = grid.get(`${cx + dx},${cy + dy}`)
        if (!bucket) continue
        for (const [ii, si] of bucket) {
          const it = items[ii]
          const itBase = String(it.cls).replace(/_link$/, '')
          if (it.cls !== cls && itBase !== baseCls) continue
          const p0 = it.pts[si], p1 = it.pts[si + 1]
          const { dist } = segDistAndProj(mid.x, mid.y, p0[0], p0[1], p1[0], p1[1])
          if (dist < bestD) {
            bestD = dist
            bestName = it.name
          }
        }
      }
    }
    return bestName
  }
}

/** Normalizes input from `{ streets, osm }` or direct `{ ways, crossings, rails, water, radiusM }`. */
export function normalizeRoadGraphInput(input) {
  const streets = input.streets ?? null
  const osm = input.osm ?? null
  const targetFrame = osm?.frame ?? streets?.frame ?? null
  const toTarget = streets?.frame && targetFrame ? makeFrameConverter(streets.frame, targetFrame) : (a, l) => [a, l]
  const radiusM = input.radiusM ?? streets?.radiusM ?? 2000
  const nameLookup = buildOsmNameLookup(osm, targetFrame)
  const classes = streets?.classes ?? STREET_CLASSES
  const crossingKinds = streets?.crossingKinds ?? CROSSING_KINDS

  const rawWays = []
  if (Array.isArray(input.ways)) {
    for (let i = 0; i < input.ways.length; i++) {
      const w = input.ways[i]
      const rawPts = dedupePts(w.pts ?? [])
      if (rawPts.length < 2) continue
      const onewayRaw = w.oneway === true || w.oneway === 'yes' || w.oneway === '1' || w.oneway === 1 ? 1 : w.oneway === '-1' || w.oneway === -1 ? -1 : 0
      const pts = onewayRaw === -1 ? [...rawPts].reverse() : rawPts
      const oneway = onewayRaw !== 0 ? 1 : 0
      const cls = w.cls ?? 'residential'
      const lanes = w.lanes != null && Number(w.lanes) > 0 ? Number(w.lanes) : null
      const width = w.width != null && Number(w.width) > 0 ? Number(w.width) : null
      const bridge = Boolean(w.bridge && w.bridge !== 'no')
      const tunnel = Boolean(w.tunnel && w.tunnel !== 'no')
      const layer = Number.isFinite(Number(w.layer)) ? Number(w.layer) : 0
      const halfWidthM = roadHalfWidthDm(cls, { width, lanes, oneway }) / 10
      rawWays.push({
        osmId: w.osmId ?? w.id ?? i + 1,
        cls,
        lanes,
        width,
        oneway,
        surface: w.surface ?? 0,
        bridge,
        tunnel,
        layer,
        name: w.name ? String(w.name).trim() : nameLookup(cls, pts),
        halfWidthM,
        pts
      })
    }
  } else if (streets?.ways?.length) {
    for (let i = 0; i < streets.ways.length; i++) {
      const [osmId, clsIdx, lanesRaw, widthDm, onewayRaw, surface, flags, layerRaw, ...flat] = streets.ways[i]
      if (EXCLUDED_KIT_WAY_IDS.has(osmId)) continue
      const ptsRaw = []
      for (let k = 0; k + 1 < flat.length; k += 2) ptsRaw.push(toTarget(flat[k] / 10, flat[k + 1] / 10))
      const deduped = dedupePts(ptsRaw)
      if (deduped.length < 2) continue
      const pts = onewayRaw === -1 ? [...deduped].reverse() : deduped
      const oneway = onewayRaw !== 0 ? 1 : 0
      const cls = classes[clsIdx] ?? 'unclassified'
      const lanes = lanesRaw > 0 ? lanesRaw : null
      const width = widthDm > 0 ? widthDm / 10 : null
      const bridge = Boolean(flags & 1)
      const tunnel = Boolean(flags & 2)
      const layer = Number(layerRaw) || 0
      const halfWidthM = roadHalfWidthDm(cls, { width, lanes, oneway }) / 10
      rawWays.push({
        osmId,
        cls,
        lanes,
        width,
        oneway,
        surface: surface ?? 0,
        bridge,
        tunnel,
        layer,
        name: nameLookup(cls, pts),
        halfWidthM,
        pts
      })
    }
  }

  const crossings = []
  if (Array.isArray(input.crossings)) {
    for (const c of input.crossings) {
      if (Array.isArray(c)) {
        crossings.push({ x: c[0], y: c[1], kind: typeof c[2] === 'string' ? c[2] : (crossingKinds[c[2]] ?? 'zebra') })
      } else {
        crossings.push({ x: c.x, y: c.y, kind: c.kind ?? 'zebra' })
      }
    }
  } else if (streets?.crossings?.length) {
    for (const [xDm, yDm, kindIdx] of streets.crossings) {
      const kind = crossingKinds[kindIdx] ?? ''
      if (!PAINTED_CROSSING_KINDS.has(kind)) continue
      const [x, y] = toTarget(xDm / 10, yDm / 10)
      crossings.push({ x, y, kind })
    }
  }

  const signals = []
  if (Array.isArray(input.signals)) {
    for (const s of input.signals) signals.push(Array.isArray(s) ? [s[0], s[1]] : [s.x, s.y])
  } else if (streets?.signals?.length) {
    for (const [xDm, yDm] of streets.signals) signals.push(toTarget(xDm / 10, yDm / 10))
  }

  const rails = []
  if (Array.isArray(input.rails)) {
    for (const r of input.rails) {
      const pts = dedupePts(Array.isArray(r) ? r : (r.local ?? r.pts ?? []))
      if (pts.length >= 2) rails.push(pts)
    }
  } else if (osm?.rails?.length) {
    for (const r of osm.rails) {
      const waterfront = osm.id === 'cleveland' && r.kind === 'light_rail' && r.gauge === '1435'
      if (!r.local || r.local.length < 2 || (r.kind !== 'rail' && r.kind !== 'narrow_gauge' && !waterfront)) continue
      rails.push(r.local.map(([a, l]) => [a, l]))
    }
  }

  const water = []
  if (Array.isArray(input.water)) {
    for (const w of input.water) {
      if (Array.isArray(w) && w.length >= 3 && typeof w[0][0] === 'number') {
        water.push({ outer: w, holes: [] })
      } else if (w?.outer?.length >= 3) {
        water.push({ outer: w.outer, holes: w.holes ?? [] })
      }
    }
  } else if (osm?.water?.length) {
    for (const w of osm.water) {
      if (!w.local?.length || !Array.isArray(w.local[0]?.[0])) continue
      const [outer, ...rest] = w.local
      if (outer.length < 3) continue
      const holes = rest.filter((ring) => ring.length >= 3 && pointInRing(ring[0][0], ring[0][1], outer))
      const extras = rest.filter((ring) => ring.length >= 3 && !pointInRing(ring[0][0], ring[0][1], outer))
      water.push({ outer, holes })
      for (const ex of extras) water.push({ outer: ex, holes: [] })
    }
  }

  const sourceGeometry=new Map((input.sourceGeometry?.ways??[]).map(w=>[w.osmId,w]))
  const exactNodes=new Map()
  for(const control of sourceGeometry.values()) for(const p of control.points??[]) exactNodes.set(nodeKey(...p),p)
  for(const way of rawWays) {
    const control=sourceGeometry.get(way.osmId)
    if(control?.points?.length>=2) {
      way.pts=control.points.map(p=>[...p]);way.exactGeometry=true;way.sourceHeightBoundary=control.sourceHeightBoundary
      if(control.preserveAccess) way.noBallastCut=true
      const crossings=(input.sourceGeometry?.levelCrossings??[]).filter(c=>c.roadWays.includes(way.osmId))
      if(crossings.length) {way.levelCrossings=crossings;way.noBallastCut=true}
      const laneM=2*way.halfWidthM/(way.lanes||1)
      const width=tag=>{
        if(tag===undefined) return way.halfWidthM
        const parts=String(tag).split('|')
        if(parts.length!==(way.lanes||1)) return way.halfWidthM
        const widths=parts.map(p=>p.trim()===''?laneM:Number(p))
        return widths.every(v=>Number.isFinite(v)&&v>=0)?widths.reduce((a,b)=>a+b,0)/2:way.halfWidthM
      }
      if(control.tags?.placement==='transition') way.sourceWidth={points:way.pts.map(p=>[...p]),startHalf:width(control.tags['width:lanes:start']),endHalf:width(control.tags['width:lanes:end'])}
    }
    // The same original node must remain common to neighbouring arms too.
    way.pts=way.pts.map(p=>[...(exactNodes.get(nodeKey(...p))??p)])
  }
  return { rawWays, crossings, signals, rails, water, radiusM }
}

function levelKeyOf(edge) {
  return `${edge.bridge ? 1 : 0}:${edge.layer}`
}

function mergeKeyOf(edge) {
  return `${edge.cls}|${edge.oneway}|${edge.lanes ?? ''}|${edge.width ?? ''}|${edge.bridge ? 1 : 0}|${edge.layer}${edge.sourceWidth?'|source-width:'+edge.osmId:''}${edge.levelCrossings?'|level-crossing:'+edge.osmId:''}${edge.sourceHeightBoundary?'|source-height:'+edge.osmId:''}`
}

function sourceHalfWidthAt(edge,x,y) {
  const profile=edge.sourceWidth
  if(!profile)return edge.halfWidthM
  let best=Infinity,at=0,along=0
  const total=polylineLength(profile.points)
  for(let i=1;i<profile.points.length;i++) {
    const p=profile.points[i-1],q=profile.points[i],length=Math.hypot(q[0]-p[0],q[1]-p[1]),hit=segDistAndProj(x,y,...p,...q)
    if(hit.dist<best){best=hit.dist;at=along+Math.max(0,Math.min(1,hit.t))*length}
    along+=length
  }
  return profile.startHalf+(profile.endHalf-profile.startHalf)*at/(total||1)
}

/** Computes node degree map across edges, returning `{ degree, incidents, coords }`. */
function buildNodeAdjacency(edges) {
  const degree = new Map()
  const incidents = new Map()
  const coords = new Map()
  for (let ei = 0; ei < edges.length; ei++) {
    const e = edges[ei]
    const p0 = e.pts[0]
    const p1 = e.pts[e.pts.length - 1]
    const k0 = nodeKey(p0[0], p0[1])
    const k1 = nodeKey(p1[0], p1[1])
    degree.set(k0, (degree.get(k0) ?? 0) + 1)
    degree.set(k1, (degree.get(k1) ?? 0) + 1)
    if (!coords.has(k0)) coords.set(k0, [p0[0], p0[1]])
    if (!coords.has(k1)) coords.set(k1, [p1[0], p1[1]])
    let inc0 = incidents.get(k0)
    if (!inc0) incidents.set(k0, (inc0 = []))
    inc0.push({ edgeIdx: ei, end: 0 })
    let inc1 = incidents.get(k1)
    if (!inc1) incidents.set(k1, (inc1 = []))
    inc1.push({ edgeIdx: ei, end: 1 })
  }
  return { degree, incidents, coords }
}

/** Splits ways at every interior vertex shared with another way on the same vertical level. */
function splitAtSharedVertices(ways) {
  // Count occurrences per (nodeKey, layer) so crossings at different layers are NOT split.
  const nodeUsageByLayer = new Map()
  const nodeEndByKey = new Map()
  for (let wi = 0; wi < ways.length; wi++) {
    const w = ways[wi]
    for (let i = 0; i < w.pts.length; i++) {
      const k = nodeKey(w.pts[i][0], w.pts[i][1])
      const lk = `${k}|${w.layer}`
      let set = nodeUsageByLayer.get(lk)
      if (!set) nodeUsageByLayer.set(lk, (set = new Set()))
      set.add(wi)
      if (i === 0 || i === w.pts.length - 1) {
        let es = nodeEndByKey.get(k)
        if (!es) nodeEndByKey.set(k, (es = new Set()))
        es.add(wi)
      }
    }
  }

  const out = []
  let nextId = 0
  for (let wi = 0; wi < ways.length; wi++) {
    const w = ways[wi]
    // Also detect self-touching interior vertices
    const selfCount = new Map()
    for (const p of w.pts) {
      const k = nodeKey(p[0], p[1])
      selfCount.set(k, (selfCount.get(k) ?? 0) + 1)
    }
    let startIdx = 0
    for (let i = 1; i < w.pts.length - 1; i++) {
      const k = nodeKey(w.pts[i][0], w.pts[i][1])
      const sharedSameLayer = (nodeUsageByLayer.get(`${k}|${w.layer}`)?.size ?? 0) > 1
      const selfTouch = (selfCount.get(k) ?? 0) > 1
      // Also split if another way terminates directly on this interior vertex on same layer
      const otherEnd = (nodeEndByKey.get(k)?.size ?? 0) > (nodeEndByKey.get(k)?.has(wi) ? 1 : 0) && sharedSameLayer
      if (sharedSameLayer || selfTouch || otherEnd) {
        const sub = dedupePts(w.pts.slice(startIdx, i + 1))
        if (sub.length >= 2 && polylineLength(sub) >= 0.1) {
          out.push({ ...w, id: nextId++, pts: sub })
        }
        startIdx = i
      }
    }
    const tail = dedupePts(w.pts.slice(startIdx))
    if (tail.length >= 2 && polylineLength(tail) >= 0.1) {
      out.push({ ...w, id: nextId++, pts: tail })
    }
  }
  return out
}

/** Snaps dangling degree-1 endpoints within `snapTolM` (default 1.5 m) of another same-level edge. */
function snapDanglingEnds(edges, portalKeys, radiusM, snapTolM = DEFAULT_SNAP_TOL_M) {
  if (snapTolM <= 0 || edges.length < 2) return { edges, snappedCount: 0 }
  const { degree } = buildNodeAdjacency(edges)
  const cell = 20
  const grid = new Map()
  for (let ei = 0; ei < edges.length; ei++) {
    const pts = edges[ei].pts
    for (let i = 0; i + 1 < pts.length; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1]
      for (let gx = Math.floor(Math.min(x0, x1) / cell); gx <= Math.floor(Math.max(x0, x1) / cell); gx++) {
        for (let gy = Math.floor(Math.min(y0, y1) / cell); gy <= Math.floor(Math.max(y0, y1) / cell); gy++) {
          const k = `${gx},${gy}`
          let b = grid.get(k)
          if (!b) grid.set(k, (b = []))
          b.push([ei, i])
        }
      }
    }
  }

  const pendingSplits = new Map() // targetEdgeIdx -> [{ segIdx, t, x, y }]
  const endpointSnaps = [] // { edgeIdx, end, x, y }
  const isProtected = (p) => Math.hypot(p[0], p[1]) >= radiusM - 2 || portalKeys.has(nodeKey(p[0], p[1]))

  for (let ei = 0; ei < edges.length; ei++) {
    const e = edges[ei]
    const lk = levelKeyOf(e)
    const kStart = nodeKey(e.pts[0][0], e.pts[0][1])
    const kEnd = nodeKey(e.pts[e.pts.length - 1][0], e.pts[e.pts.length - 1][1])
    for (const end of [0, 1]) {
      const p = end === 0 ? e.pts[0] : e.pts[e.pts.length - 1]
      const k = end === 0 ? kStart : kEnd
      const otherK = end === 0 ? kEnd : kStart
      if (degree.get(k) !== 1 || isProtected(p)) continue
      const cx = Math.floor(p[0] / cell)
      const cy = Math.floor(p[1] / cell)
      let best = null
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          const bucket = grid.get(`${cx + dx},${cy + dy}`)
          if (!bucket) continue
          for (const [ti, si] of bucket) {
            if (ti === ei) continue
            const target = edges[ti]
            if (levelKeyOf(target) !== lk) continue
            // Avoid snapping onto an edge that already shares our other end when short
            const tK0 = nodeKey(target.pts[0][0], target.pts[0][1])
            const tK1 = nodeKey(target.pts[target.pts.length - 1][0], target.pts[target.pts.length - 1][1])
            if ((tK0 === otherK || tK1 === otherK) && polylineLength(e.pts) < 4) continue
            const a = target.pts[si]
            const b = target.pts[si + 1]
            const proj = segDistAndProj(p[0], p[1], a[0], a[1], b[0], b[1])
            if (proj.dist <= snapTolM && (!best || proj.dist < best.dist)) {
              best = { ti, si, ...proj }
            }
          }
        }
      }
      if (!best) continue
      const target = edges[best.ti]
      const a = target.pts[best.si]
      const b = target.pts[best.si + 1]
      const dA = Math.hypot(best.x - a[0], best.y - a[1])
      const dB = Math.hypot(best.x - b[0], best.y - b[1])
      let snapX = best.x
      let snapY = best.y
      let splitSeg = best.si
      let splitT = best.t
      if (dA <= 0.5) {
        snapX = a[0]; snapY = a[1]; splitT = 0
      } else if (dB <= 0.5) {
        snapX = b[0]; snapY = b[1]; splitT = 1
      } else {
        // Snap target coordinate to decimetre grid so shared nodeKey matches cleanly
        snapX = Math.round(snapX * 10) / 10
        snapY = Math.round(snapY * 10) / 10
      }
      endpointSnaps.push({ edgeIdx: ei, end, x: snapX, y: snapY })
      const atTargetStart = splitSeg === 0 && splitT === 0
      const atTargetEnd = splitSeg === target.pts.length - 2 && splitT === 1
      if (!atTargetStart && !atTargetEnd) {
        let list = pendingSplits.get(best.ti)
        if (!list) pendingSplits.set(best.ti, (list = []))
        list.push({ segIdx: splitSeg, t: splitT, x: snapX, y: snapY })
      }
    }
  }

  if (endpointSnaps.length === 0) return { edges, snappedCount: 0 }

  // Apply endpoint snaps
  const updated = edges.map((e) => ({ ...e, pts: e.pts.map((p) => [p[0], p[1]]) }))
  for (const s of endpointSnaps) {
    const pts = updated[s.edgeIdx].pts
    if (s.end === 0) pts[0] = [s.x, s.y]
    else pts[pts.length - 1] = [s.x, s.y]
  }

  // Apply splits on target edges
  const out = []
  let nextId = 0
  for (let ei = 0; ei < updated.length; ei++) {
    const e = updated[ei]
    const splits = pendingSplits.get(ei)
    if (!splits?.length) {
      const clean = dedupePts(e.pts, 0.02)
      if (clean.length >= 2 && polylineLength(clean) >= 0.1) out.push({ ...e, id: nextId++, pts: clean })
      continue
    }
    splits.sort((a, b) => a.segIdx - b.segIdx || a.t - b.t)
    let cur = [[e.pts[0][0], e.pts[0][1]]]
    let spIdx = 0
    for (let si = 0; si + 1 < e.pts.length; si++) {
      while (spIdx < splits.length && splits[spIdx].segIdx === si) {
        const sp = splits[spIdx++]
        const prev = cur[cur.length - 1]
        if (Math.hypot(sp.x - prev[0], sp.y - prev[1]) >= 0.02) cur.push([sp.x, sp.y])
        if (cur.length >= 2 && polylineLength(cur) >= 0.1) {
          out.push({ ...e, id: nextId++, pts: cur })
        }
        cur = [[sp.x, sp.y]]
      }
      const nextPt = e.pts[si + 1]
      const prev = cur[cur.length - 1]
      if (Math.hypot(nextPt[0] - prev[0], nextPt[1] - prev[1]) >= 0.02) cur.push([nextPt[0], nextPt[1]])
    }
    if (cur.length >= 2 && polylineLength(cur) >= 0.1) out.push({ ...e, id: nextId++, pts: cur })
  }
  return { edges: out, snappedCount: endpointSnaps.length }
}

/** Merges degree-2 chains sharing `(cls, oneway, lanes, width, bridge, layer)` respecting oneway direction. */
export function mergeDegree2Chains(edges) {
  let current = edges.map((e, i) => ({ ...e, id: i, pts: e.pts.map((p) => [p[0], p[1]]) }))
  let totalMerged = 0

  while (true) {
    const { degree, incidents } = buildNodeAdjacency(current)
    const alive = new Uint8Array(current.length).fill(1)
    let mergedThisPass = 0

    // Find all mergeable degree-2 nodes
    const canMergeAt = (k) => {
      if (degree.get(k) !== 2) return null
      const inc = incidents.get(k)
      if (!inc || inc.length !== 2) return null
      const a = inc[0], b = inc[1]
      if (a.edgeIdx === b.edgeIdx) return null // self-loop
      if (!alive[a.edgeIdx] || !alive[b.edgeIdx]) return null
      const ea = current[a.edgeIdx], eb = current[b.edgeIdx]
      if (mergeKeyOf(ea) !== mergeKeyOf(eb)) return null
      // For oneway edges, one must end at k (end===1) and the other must start at k (end===0)
      if (ea.oneway !== 0 && a.end === b.end) return null
      return [a, b]
    }

    const nextEdges = []
    for (const [k] of degree) {
      const pair = canMergeAt(k)
      if (!pair) continue
      const [a, b] = pair
      const ea = current[a.edgeIdx]
      const eb = current[b.edgeIdx]
      let ptsA = ea.pts
      let ptsB = eb.pts
      if (ea.oneway !== 0) {
        // Order directed: tail of first meets head of second
        if (a.end === 1 && b.end === 0) {
          ptsA = ea.pts
          ptsB = eb.pts
        } else {
          ptsA = eb.pts
          ptsB = ea.pts
        }
      } else {
        // Bidirectional: orient A so it ends at k, orient B so it starts at k
        ptsA = a.end === 1 ? ea.pts : [...ea.pts].reverse()
        ptsB = b.end === 0 ? eb.pts : [...eb.pts].reverse()
      }
      const joined = dedupePts([...ptsA, ...ptsB.slice(1)], 0.02)
      alive[a.edgeIdx] = 0
      alive[b.edgeIdx] = 0
      nextEdges.push({
        ...ea,
        name: ea.name ?? eb.name ?? null,
        osmIds: [...(ea.osmIds ?? [ea.osmId]), ...(eb.osmIds ?? [eb.osmId])],
        pts: joined
      })
      mergedThisPass++
      totalMerged++
    }

    if (mergedThisPass === 0) break
    for (let i = 0; i < current.length; i++) if (alive[i]) nextEdges.push(current[i])
    current = nextEdges.map((e, i) => ({ ...e, id: i }))
  }

  return { edges: current, mergedCount: totalMerged }
}

/** Iteratively prunes isolated or dead-end micro-stubs shorter than `minStubM` (default 8 m). */
function pruneMicroStubs(edges, portalKeys, radiusM, minStubM = DEFAULT_MIN_STUB_M) {
  let current = edges
  let prunedCount = 0
  const isProtected = (p) => Math.hypot(p[0], p[1]) >= radiusM - 5 || portalKeys.has(nodeKey(p[0], p[1]))

  for (let pass = 0; pass < 8; pass++) {
    const { degree } = buildNodeAdjacency(current)
    const next = []
    let prunedThisPass = 0
    for (const e of current) {
      const len = polylineLength(e.pts)
      const p0 = e.pts[0]
      const p1 = e.pts[e.pts.length - 1]
      const d0 = degree.get(nodeKey(p0[0], p0[1])) ?? 0
      const d1 = degree.get(nodeKey(p1[0], p1[1])) ?? 0
      const stubStart = d0 === 1 && !isProtected(p0)
      const stubEnd = d1 === 1 && !isProtected(p1)
      if (len < minStubM && (stubStart || stubEnd)) {
        prunedThisPass++
        prunedCount++
        continue
      }
      next.push(e)
    }
    current = next
    if (prunedThisPass === 0) break
  }
  return { edges: current.map((e, i) => ({ ...e, id: i })), prunedCount }
}

/** Pairs parallel opposite-direction `oneway=yes` boulevards with the same name and `< maxSepM` lateral separation. */
export function pairDualCarriageways(edges, { minSepM = DEFAULT_DUAL_MIN_SEP_M, maxSepM = DEFAULT_DUAL_MAX_SEP_M } = {}) {
  const byName = new Map()
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i]
    if (!e.oneway || !e.name) continue
    const norm = e.name.trim().toLowerCase()
    if (!norm) continue
    let list = byName.get(norm)
    if (!list) byName.set(norm, (list = []))
    list.push(i)
  }

  const bboxOf = (pts) => {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
    for (const [x, y] of pts) {
      if (x < minX) minX = x; if (x > maxX) maxX = x
      if (y < minY) minY = y; if (y > maxY) maxY = y
    }
    return { minX, maxX, minY, maxY }
  }
  const boxes = edges.map((e) => bboxOf(e.pts))
  const lens = edges.map((e) => polylineLength(e.pts))

  const pairs = []
  const pairedNames = new Set()

  for (const [, indices] of byName) {
    if (indices.length < 2) continue
    for (let a = 0; a < indices.length; a++) {
      const i = indices[a]
      const ei = edges[i]
      if (lens[i] < 6) continue
      const bi = boxes[i]
      for (let b = a + 1; b < indices.length; b++) {
        const j = indices[b]
        const ej = edges[j]
        if (lens[j] < 6) continue
        if (ei.layer !== ej.layer || ei.bridge !== ej.bridge) continue
        const bj = boxes[j]
        if (bi.maxX + maxSepM < bj.minX || bj.maxX + maxSepM < bi.minX || bi.maxY + maxSepM < bj.minY || bj.maxY + maxSepM < bi.minY) {
          continue
        }
        // Sample along the shorter edge and project onto the longer edge
        const [shortIdx, longIdx] = lens[i] <= lens[j] ? [i, j] : [j, i]
        const eS = edges[shortIdx], eL = edges[longIdx]
        const sLen = lens[shortIdx]
        const step = Math.min(6, Math.max(2, sLen / 5))
        const nSteps = Math.max(2, Math.ceil(sLen / step))
        const seps = []
        let sideVote = 0
        for (let k = 0; k <= nSteps; k++) {
          const smp = pointAtDistance(eS.pts, (sLen * k) / nSteps, false)
          let best = null
          for (let seg = 0; seg + 1 < eL.pts.length; seg++) {
            const p0 = eL.pts[seg], p1 = eL.pts[seg + 1]
            const segLen = Math.hypot(p1[0] - p0[0], p1[1] - p0[1])
            if (segLen < 1e-6) continue
            const pr = segDistAndProj(smp.x, smp.y, p0[0], p0[1], p1[0], p1[1])
            if (!best || pr.dist < best.dist) {
              best = { ...pr, tx: (p1[0] - p0[0]) / segLen, ty: (p1[1] - p0[1]) / segLen }
            }
          }
          if (!best || best.dist < minSepM || best.dist > maxSepM) continue
          const dot = smp.ux * best.tx + smp.uy * best.ty
          if (dot > -0.7) continue // must be opposite direction
          seps.push(best.dist)
          const cross = smp.ux * (best.y - smp.y) - smp.uy * (best.x - smp.x)
          sideVote += cross >= 0 ? 1 : -1
        }
        const minHits = Math.max(2, Math.ceil((nSteps + 1) * 0.45))
        if (seps.length < minHits) continue
        seps.sort((u, v) => u - v)
        const separationM = seps[seps.length >> 1]
        const overlapM = ((seps.length - 1) / nSteps) * sLen
        if (overlapM < Math.min(10, sLen * 0.45)) continue
        const pairId = pairs.length
        const medianWidthM = Math.max(0, separationM - ei.halfWidthM - ej.halfWidthM)
        const sideS = sideVote >= 0 ? 1 : -1
        eS.pairId = pairId
        eS.medianSide = sideS
        eL.pairId = pairId
        eL.medianSide = sideS // opposite heading -> partner is on same relative side (usually left in right-hand traffic)
        pairs.push({
          id: pairId,
          name: ei.name,
          cls: ei.cls,
          edgeA: i,
          edgeB: j,
          separationM: round2(separationM),
          medianWidthM: round2(medianWidthM),
          overlapM: round2(overlapM)
        })
        pairedNames.add(ei.name)
      }
    }
  }

  return { pairs, boulevardNames: [...pairedNames] }
}

/**
 * Phase 1: Topology-preserving cleanup.
 */
export function cleanupRoadTopology(rawWays, {
  portalKeys = new Set(),
  radiusM = 2000,
  dpTolM = DEFAULT_DP_TOL_M,
  minStubM = DEFAULT_MIN_STUB_M,
  snapTolM = DEFAULT_SNAP_TOL_M,
  dualMinSepM = DEFAULT_DUAL_MIN_SEP_M,
  dualMaxSepM = DEFAULT_DUAL_MAX_SEP_M
} = {}) {
  const surfaceRaw = rawWays.filter((w) => !w.tunnel && w.layer >= 0)
  const subsurfaceRaw = rawWays.filter((w) => w.tunnel || w.layer < 0)

  // Step 1: Split at shared interior vertices (same vertical level)
  let edges = splitAtSharedVertices(surfaceRaw)

  // Step 2: Snap dangling degree-1 endpoints within snapTolM of same-level road
  const snapped = snapDanglingEnds(edges, portalKeys, radiusM, snapTolM)
  edges = snapped.edges

  // Step 3: Merge degree-2 chains sharing (cls, oneway, lanes, width, bridge, layer)
  const merged1 = mergeDegree2Chains(edges)
  edges = merged1.edges

  // Step 4: Prune micro-stubs (< minStubM degree-1 spurs)
  const pruned = pruneMicroStubs(edges, portalKeys, radiusM, minStubM)
  edges = pruned.edges

  // Step 5: Second degree-2 merge pass to collapse seams uncovered by stub pruning
  const merged2 = mergeDegree2Chains(edges)
  edges = merged2.edges

  // Step 6: Pin all junction & endpoint nodes, simplify interior vertices with Douglas-Peucker
  const { degree } = buildNodeAdjacency(edges)
  const pinnedJunctions = new Map()
  for (const [k, d] of degree) if (d >= 3) pinnedJunctions.set(k, d)

  let verticesBeforeDp = 0
  let verticesAfterDp = 0
  edges = edges.map((e, i) => {
    verticesBeforeDp += e.pts.length
    const simp = e.exactGeometry ? e.pts.map(p=>[...p]) : simplifyPolylinePinned(e.pts, dpTolM)
    verticesAfterDp += simp.length
    return {
      ...e,
      id: i,
      pts: simp,
      lengthM: round2(polylineLength(simp))
    }
  })

  // Step 7: Pair parallel opposite-direction oneway boulevards
  const duals = pairDualCarriageways(edges, { minSepM: dualMinSepM, maxSepM: dualMaxSepM })

  return {
    edges,
    subsurfaceWays: subsurfaceRaw,
    dualCarriageways: duals.pairs,
    boulevardNames: duals.boulevardNames,
    stats: {
      inputSurfaceWays: surfaceRaw.length,
      inputSubsurfaceWays: subsurfaceRaw.length,
      snappedEnds: snapped.snappedCount,
      mergedChains: merged1.mergedCount + merged2.mergedCount,
      prunedStubs: pruned.prunedCount,
      verticesBeforeDp,
      verticesAfterDp,
      pinnedJunctionCount: pinnedJunctions.size
    }
  }
}

/** Line-line intersection of `P + t*u` and `Q + s*v`; returns `{ t, s, x, y }` or null if nearly parallel. */
function intersectRays(px, py, ux, uy, qx, qy, vx, vy) {
  const det = ux * (-vy) - uy * (-vx) // = uy*vx - ux*vy
  if (Math.abs(det) < 0.2) return null
  const dx = qx - px
  const dy = qy - py
  const t = (dx * (-vy) - dy * (-vx)) / det
  const s = (ux * dy - uy * dx) / det
  return { t, s, x: px + t * ux, y: py + t * uy }
}

/**
 * Phase 2: Build unified non-overlapping CCW junction polygons, setback arms, trimmed edge polylines,
 * and crossing anchors at exact setback lines (preferring OSM streets.crossings).
 */
export function buildJunctionPolygons(edges, crossings = [], { setbackMarginM = DEFAULT_SETBACK_MARGIN_M, surveyedForks = false } = {}) {
  const { degree, incidents, coords } = buildNodeAdjacency(edges)
  const edgeLens = edges.map((e) => polylineLength(e.pts))
  const edgeSetbacks = edges.map(() => [0, 0]) // [startSetbackM, endSetbackM]

  // Pass 1: Collect degree >= 3 junctions and compute desired per-arm setbacks
  const rawJunctions = []
  for (const [k, deg] of degree) {
    if (deg < 3) continue
    const inc = incidents.get(k)
    if (!inc || inc.length < 3) continue
    const [jx, jy] = coords.get(k)

    // Group arms by level when bridges/surface happen to share a vertex; normally 1 group
    const arms = inc.map(({ edgeIdx, end }) => {
      const e = edges[edgeIdx]
      const [ux, uy] = outwardTangent(e.pts, end === 1, Math.min(6, Math.max(2, e.halfWidthM)))
      const angle = Math.atan2(uy, ux)
      return {
        edgeIdx,
        end,
        cls: e.cls,
        clsCode: roadClassCode(e.cls),
        halfWidthM: sourceHalfWidthAt(e,jx,jy),
        ux,
        uy,
        nx: -uy, // left normal
        ny: ux,
        angle,
        desiredSetbackM: 0,
        setbackM: 0
      }
    })
    arms.sort((a, b) => a.angle - b.angle)

    const allService = arms.every((a) => a.clsCode === 9)
    const jSetbackMarginM = allService ? 0.25 : setbackMarginM
    const maxHalfAll = Math.max(...arms.map((a) => a.halfWidthM))
    const maxAllowed = allService ? Math.min(maxHalfAll + 2.0, 6.0) : Math.max((maxHalfAll + jSetbackMarginM) * 1.6, 16)

    // Base setback = maxOtherHalfWidth + margin, refined by exact adjacent edge-line intersection
    for (let i = 0; i < arms.length; i++) {
      let otherMax = 0
      for (let j = 0; j < arms.length; j++) if (j !== i) otherMax = Math.max(otherMax, arms[j].halfWidthM)
      arms[i].desiredSetbackM = Math.max(allService ? 0.25 : 0.5, otherMax + jSetbackMarginM)
    }

    const corners = []
    for (let i = 0; i < arms.length; i++) {
      const a = arms[i]
      const b = arms[(i + 1) % arms.length]
      // Left edge of arm a: (J + a.halfWidthM * a.n) + t * a.u
      // Right edge of arm b: (J - b.halfWidthM * b.n) + s * b.u
      const hit = intersectRays(
        jx + a.nx * a.halfWidthM, jy + a.ny * a.halfWidthM, a.ux, a.uy,
        jx - b.nx * b.halfWidthM, jy - b.ny * b.halfWidthM, b.ux, b.uy
      )
      if (hit && hit.t >= 0 && hit.s >= 0 && hit.t <= maxAllowed && hit.s <= maxAllowed) {
        corners.push({ x: hit.x, y: hit.y, tA: hit.t, sB: hit.s })
        const margin = surveyedForks ? jSetbackMarginM : 0
        a.desiredSetbackM = Math.min(maxAllowed, Math.max(a.desiredSetbackM, hit.t + margin))
        b.desiredSetbackM = Math.min(maxAllowed, Math.max(b.desiredSetbackM, hit.s + margin))
      } else {
        corners.push(null)
      }
    }

    for (const a of arms) {
      if (surveyedForks) for (const b of arms) {
        if (a === b || a.ux * b.ux + a.uy * b.uy < Math.cos(Math.PI / 9)) continue
        const ea=edges[a.edgeIdx],eb=edges[b.edgeIdx]
        if(ea.layer!==eb.layer) continue
        const other=b.end===1?[...eb.pts].reverse():eb.pts
        const limit=Math.min(edgeLens[a.edgeIdx]-.5,350), clearance=a.halfWidthM+b.halfWidthM+.2
        // A shallow fork's road strips can overlap for a hundred metres.
        // Follow their real curved axes until the full widths separate;
        // the ordinary sixteen-metre corner cap cannot represent that merge.
        for(let d=1;d<=limit;d++) {
          const p=pointAtDistance(ea.pts,d,a.end===1)
          const distance=Math.min(...other.slice(1).map((q,i)=>segDistAndProj(p.x,p.y,other[i][0],other[i][1],q[0],q[1]).dist))
          if(distance>clearance) {a.desiredSetbackM=Math.max(a.desiredSetbackM,d);break}
        }
      }
      edgeSetbacks[a.edgeIdx][a.end] = Math.max(edgeSetbacks[a.edgeIdx][a.end], a.desiredSetbackM)
    }
    rawJunctions.push({ key: k, x: jx, y: jy, degree: arms.length, arms, corners, allService })
  }

  // Pass 2: Enforce non-negative remaining edge lengths so two adjacent junctions never overlap or invert a road
  for (let ei = 0; ei < edges.length; ei++) {
    const len = edgeLens[ei]
    const [s0, s1] = edgeSetbacks[ei]
    if (s0 + s1 > len * 0.95) {
      if (len < 0.2) {
        edgeSetbacks[ei][0] = Math.max(0, len * 0.5)
        edgeSetbacks[ei][1] = Math.max(0, len * 0.5)
      } else {
        const scale = (len * 0.95) / Math.max(EPS, s0 + s1)
        edgeSetbacks[ei][0] = Math.max(0, s0 * scale)
        edgeSetbacks[ei][1] = Math.max(0, s1 * scale)
      }
    }
  }

  // Pass 3: Construct CCW junction fill polygons and setback lines
  const junctions = []
  let filletPolys = 0
  let hullFallbacks = 0

  for (let ji = 0; ji < rawJunctions.length; ji++) {
    const rj = rawJunctions[ji]
    const { x: jx, y: jy, arms, corners } = rj
    const armInfos = arms.map((a) => {
      const sb = Math.max(0, edgeSetbacks[a.edgeIdx][a.end])
      const e = edges[a.edgeIdx]
      const sp = pointAtDistance(e.pts, sb, a.end === 1)
      const halfWidthM=sourceHalfWidthAt(e,sp.x,sp.y)
      const nx = -sp.uy
      const ny = sp.ux
      const rx = sp.x - nx * halfWidthM
      const ry = sp.y - ny * halfWidthM
      const lx = sp.x + nx * halfWidthM
      const ly = sp.y + ny * halfWidthM
      return {
        edgeIdx: a.edgeIdx,
        end: a.end,
        cls: a.cls,
        clsCode: a.clsCode,
        halfWidthM,
        setbackM: round2(sb),
        setbackPos: [round2(sp.x), round2(sp.y)],
        outward: [round3(sp.ux), round3(sp.uy)],
        rightCorner: [rx, ry],
        leftCorner: [lx, ly]
      }
    })

    // Build boundary loop walking CCW around sorted arms: R_i -> L_i -> (fillet midpoint) -> R_{i+1}
    // For pure cls=9 parking-lot aisles (`rj.allService`), skip the outward Bezier fillet midpoint so
    // narrow aisle intersections meet cleanly as crisp straight/right-angle pavement instead of bulbous blobs.
    const loop = []
    for (let i = 0; i < armInfos.length; i++) {
      const cur = armInfos[i]
      const next = armInfos[(i + 1) % armInfos.length]
      loop.push(cur.rightCorner, cur.leftCorner)
      const c = corners[i]
      if (c && !rj.allService) {
        const dCorner = Math.hypot(c.x - jx, c.y - jy)
        const dL = Math.hypot(cur.leftCorner[0] - jx, cur.leftCorner[1] - jy)
        const dR = Math.hypot(next.rightCorner[0] - jx, next.rightCorner[1] - jy)
        // Add quadratic Bezier fillet midpoint when corner lies cleanly between L_i and R_{i+1}
        if (dCorner > 0.5 && dCorner <= Math.max(dL, dR) * 1.45) {
          const midX = 0.25 * cur.leftCorner[0] + 0.5 * c.x + 0.25 * next.rightCorner[0]
          const midY = 0.25 * cur.leftCorner[1] + 0.5 * c.y + 0.25 * next.rightCorner[1]
          if (Math.hypot(midX - cur.leftCorner[0], midY - cur.leftCorner[1]) > 0.25 && Math.hypot(midX - next.rightCorner[0], midY - next.rightCorner[1]) > 0.25) {
            loop.push([midX, midY])
          }
        }
      }
    }

    // Remove consecutive near-duplicates and quantize to 0.01 m BEFORE self-intersection / area validation
    let poly = dedupePts(loop, 0.12).map(([px, py]) => [round2(px), round2(py)])
    if (poly.length > 2 && Math.hypot(poly[0][0] - poly[poly.length - 1][0], poly[0][1] - poly[poly.length - 1][1]) < 0.12) {
      poly.pop()
    }

    let method = 'fillet'
    let area = polygonSignedArea(poly)
    if (poly.length < 3 || area <= 0.25 || polygonHasSelfIntersection(poly)) {
      const hullPts = [[round2(jx), round2(jy)]]
      for (const a of armInfos) {
        hullPts.push([round2(a.rightCorner[0]), round2(a.rightCorner[1])], [round2(a.leftCorner[0]), round2(a.leftCorner[1])])
        // If setback collapsed near zero, include lateral shoulder around junction centre
        const nx = -a.outward[1], ny = a.outward[0]
        hullPts.push(
          [round2(jx - nx * a.halfWidthM), round2(jy - ny * a.halfWidthM)],
          [round2(jx + nx * a.halfWidthM), round2(jy + ny * a.halfWidthM)]
        )
      }
      poly = convexHullCCW(hullPts)
      area = polygonSignedArea(poly)
      method = 'hull-fallback'
      hullFallbacks++
    } else {
      filletPolys++
    }

    // Final orientation guarantee (strictly CCW)
    if (area < 0) {
      poly = [...poly].reverse()
      area = -area
    }

    const dominantClsCode = Math.min(...armInfos.map((a) => a.clsCode))
    const dominantCls = ROAD_CODES[dominantClsCode] ?? armInfos[0].cls
    const maxHalfWidthM = Math.max(...armInfos.map((a) => a.halfWidthM))
    const anyBridge = armInfos.some((a) => edges[a.edgeIdx].bridge)
    const maxLayer = Math.max(...armInfos.map((a) => edges[a.edgeIdx].layer))

    junctions.push({
      id: ji,
      key: rj.key,
      x: round2(jx),
      y: round2(jy),
      degree: armInfos.length,
      dominantCls,
      dominantClsCode,
      bridge: anyBridge,
      layer: maxLayer,
      maxHalfWidthM: round2(maxHalfWidthM),
      areaM2: round2(area),
      method,
      polygon: poly.map(([px, py]) => [round2(px), round2(py)]),
      arms: armInfos.map((a) => ({
        edgeIdx: a.edgeIdx,
        end: a.end,
        cls: a.cls,
        halfWidthM: a.halfWidthM,
        setbackM: a.setbackM,
        setbackPos: a.setbackPos,
        outward: a.outward
      }))
    })
  }

  // Pass 4: Attach trimmed polylines & setbacks onto edges
  const trimmedEdges = edges.map((e, ei) => {
    const [s0, s1] = edgeSetbacks[ei]
    const trimmedPts = trimPolyline(e.pts, s0, s1)
    return {
      ...e,
      setbackStartM: round2(s0),
      setbackEndM: round2(s1),
      trimmedPts,
      trimmedLengthM: round2(polylineLength(trimmedPts)),
      collapsed: trimmedPts.length < 2
    }
  })

  // Pass 5: Crossing anchors at exact setback lines (OSM streets.crossings first, inferred major/minor fallback)
  const crossingAnchors = []
  const osmUsed = new Uint8Array(crossings.length)
  const cell = 20
  const osmCrossGrid = new Map()
  crossings.forEach((c, ci) => {
    const k = `${Math.floor(c.x / cell)},${Math.floor(c.y / cell)}`
    let b = osmCrossGrid.get(k)
    if (!b) osmCrossGrid.set(k, (b = []))
    b.push(ci)
  })

  // Spatial index of junction polygons so crossings on short connector stubs never poke into adjacent junctions.
  const jCell = 40
  const juncPolyGrid = new Map()
  for (const j of junctions) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
    for (const [px, py] of j.polygon) {
      if (px < x0) x0 = px
      if (py < y0) y0 = py
      if (px > x1) x1 = px
      if (py > y1) y1 = py
    }
    for (let gx = Math.floor(x0 / jCell); gx <= Math.floor(x1 / jCell); gx++) {
      for (let gy = Math.floor(y0 / jCell); gy <= Math.floor(y1 / jCell); gy++) {
        const k = `${gx},${gy}`
        let b = juncPolyGrid.get(k)
        if (!b) juncPolyGrid.set(k, (b = []))
        b.push(j)
      }
    }
  }
  const pointInOtherJunction = (px, py, selfJuncId) => {
    const b = juncPolyGrid.get(`${Math.floor(px / jCell)},${Math.floor(py / jCell)}`)
    if (!b) return false
    for (const other of b) {
      if (other.id === selfJuncId) continue
      if (pointInRing(px, py, other.polygon)) return true
    }
    return false
  }
  const crossingClearOfJunctions = (sx, sy, ux, uy, halfW, selfJuncId) => {
    const nx = -uy, ny = ux
    const w = Math.max(0.4, halfW - 0.35)
    for (const s of [0.25, 1.8, 3.45]) {
      const bx = sx + ux * s, by = sy + uy * s
      if (
        pointInOtherJunction(bx, by, selfJuncId) ||
        pointInOtherJunction(bx + nx * w, by + ny * w, selfJuncId) ||
        pointInOtherJunction(bx - nx * w, by - ny * w, selfJuncId)
      ) {
        return false
      }
    }
    return true
  }

  const MIN_CROSSING_EDGE_M = 3.8
  for (const j of junctions) {
    const hasBusy = j.arms.some((a) => MAJOR_OR_BUSY.has(a.cls))
    for (const arm of j.arms) {
      if (NON_TRAFFIC.has(arm.cls)) continue
      const hostEdge = trimmedEdges[arm.edgeIdx]
      if (!hostEdge || hostEdge.collapsed || hostEdge.trimmedLengthM < MIN_CROSSING_EDGE_M) continue
      const [sx, sy] = arm.setbackPos
      const [ux, uy] = arm.outward
      if (!crossingClearOfJunctions(sx, sy, ux, uy, arm.halfWidthM, j.id)) continue
      const cx = Math.floor(sx / cell)
      const cy = Math.floor(sy / cell)
      let bestCi = -1
      let bestD = 12.0
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          for (const ci of osmCrossGrid.get(`${cx + dx},${cy + dy}`) ?? []) {
            if (osmUsed[ci]) continue
            const c = crossings[ci]
            const d = Math.hypot(c.x - sx, c.y - sy)
            if (d < bestD) {
              bestD = d
              bestCi = ci
            }
          }
        }
      }
      if (bestCi >= 0) {
        osmUsed[bestCi] = 1
        crossingAnchors.push({
          x: sx,
          y: sy,
          ux,
          uy,
          halfWidthM: arm.halfWidthM,
          kind: crossings[bestCi].kind || 'zebra',
          source: 'osm-setback',
          junctionId: j.id,
          edgeIdx: arm.edgeIdx
        })
      } else if (hasBusy && roadClassCode(arm.cls) > j.dominantClsCode && arm.setbackM > 0.5) {
        crossingAnchors.push({
          x: sx,
          y: sy,
          ux,
          uy,
          halfWidthM: arm.halfWidthM,
          kind: 'zebra',
          source: 'inferred-setback',
          junctionId: j.id,
          edgeIdx: arm.edgeIdx
        })
      }
    }
  }

  // Remaining OSM crossings mid-block: project onto nearest compiled edge within 8 m
  const edgeIdxGrid = new Map()
  trimmedEdges.forEach((e, ei) => {
    if (e.collapsed || e.trimmedLengthM < 4.0) return
    const pts = e.trimmedPts
    for (let i = 0; i + 1 < pts.length; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1]
      for (let gx = Math.floor(Math.min(x0, x1) / cell); gx <= Math.floor(Math.max(x0, x1) / cell); gx++) {
        for (let gy = Math.floor(Math.min(y0, y1) / cell); gy <= Math.floor(Math.max(y0, y1) / cell); gy++) {
          const k = `${gx},${gy}`
          let b = edgeIdxGrid.get(k)
          if (!b) edgeIdxGrid.set(k, (b = []))
          b.push([ei, i])
        }
      }
    }
  })

  for (let ci = 0; ci < crossings.length; ci++) {
    if (osmUsed[ci]) continue
    const c = crossings[ci]
    const cx = Math.floor(c.x / cell)
    const cy = Math.floor(c.y / cell)
    let best = null
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (const [ei, si] of edgeIdxGrid.get(`${cx + dx},${cy + dy}`) ?? []) {
          const e = trimmedEdges[ei]
          const pts = e.trimmedPts
          if (si + 1 >= pts.length) continue
          const a = pts[si], b = pts[si + 1]
          const pr = segDistAndProj(c.x, c.y, a[0], a[1], b[0], b[1])
          if (pr.dist <= 8.0 && (!best || pr.dist < best.dist)) {
            const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
            best = { ...pr, ei, a, b, segLen: len, ux: (b[0] - a[0]) / len, uy: (b[1] - a[1]) / len, halfWidthM: e.halfWidthM }
          }
        }
      }
    }
    if (best) {
      const sMid = (best.x - best.a[0]) * best.ux + (best.y - best.a[1]) * best.uy
      if (sMid < 1.8 || best.segLen - sMid < 1.8) continue
      const sx = best.x - best.ux * 1.8
      const sy = best.y - best.uy * 1.8
      if (!crossingClearOfJunctions(sx, sy, best.ux, best.uy, best.halfWidthM, -1)) continue
      crossingAnchors.push({
        x: round2(sx),
        y: round2(sy),
        ux: round3(best.ux),
        uy: round3(best.uy),
        halfWidthM: best.halfWidthM,
        kind: c.kind || 'zebra',
        source: 'osm-midblock',
        junctionId: -1,
        edgeIdx: best.ei
      })
    }
  }

  return {
    edges: trimmedEdges,
    junctions,
    crossings: crossingAnchors,
    stats: {
      junctionCount: junctions.length,
      filletPolys,
      hullFallbacks,
      collapsedEdges: trimmedEdges.filter((e) => e.collapsed).length,
      osmCrossingsAnchored: crossingAnchors.filter((c) => c.source.startsWith('osm')).length,
      inferredCrossings: crossingAnchors.filter((c) => c.source === 'inferred-setback').length
    }
  }
}

/**
 * Phase 3: Grade separation metadata — bridges over rail/water/road with deterministic ramp/deck clearance
 * profiles (`+6.5 m` rail / `+3.0 m` water, `<= 6%` max grade) and tunnel portal cut markers.
 */
export function buildGradeSeparation(edges, subsurfaceWays, { rails = [], water = [] } = {}) {
  const { incidents } = buildNodeAdjacency(edges)
  const cell = 30

  // Spatial index for rails
  const railGrid = new Map()
  rails.forEach((pts, ri) => {
    for (let i = 0; i + 1 < pts.length; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1]
      for (let gx = Math.floor(Math.min(x0, x1) / cell); gx <= Math.floor(Math.max(x0, x1) / cell); gx++) {
        for (let gy = Math.floor(Math.min(y0, y1) / cell); gy <= Math.floor(Math.max(y0, y1) / cell); gy++) {
          const k = `${gx},${gy}`
          let b = railGrid.get(k)
          if (!b) railGrid.set(k, (b = []))
          b.push([ri, i])
        }
      }
    }
  })

  // Bounding boxes for water polygons
  const waterBoxes = water.map((w) => {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
    for (const [x, y] of w.outer) {
      if (x < minX) minX = x; if (x > maxX) maxX = x
      if (y < minY) minY = y; if (y > maxY) maxY = y
    }
    return { minX, maxX, minY, maxY }
  })

  const pointInWater = (x, y) => {
    for (let wi = 0; wi < water.length; wi++) {
      const b = waterBoxes[wi]
      if (x < b.minX || x > b.maxX || y < b.minY || y > b.maxY) continue
      const w = water[wi]
      if (!pointInRing(x, y, w.outer)) continue
      if (w.holes.some((h) => pointInRing(x, y, h))) continue
      return true
    }
    return false
  }

  // Spatial index for surface lower-layer roads
  const surfaceGrid = new Map()
  edges.forEach((e, ei) => {
    for (let i = 0; i + 1 < e.pts.length; i++) {
      const [x0, y0] = e.pts[i], [x1, y1] = e.pts[i + 1]
      for (let gx = Math.floor(Math.min(x0, x1) / cell); gx <= Math.floor(Math.max(x0, x1) / cell); gx++) {
        for (let gy = Math.floor(Math.min(y0, y1) / cell); gy <= Math.floor(Math.max(y0, y1) / cell); gy++) {
          const k = `${gx},${gy}`
          let b = surfaceGrid.get(k)
          if (!b) surfaceGrid.set(k, (b = []))
          b.push([ei, i])
        }
      }
    }
  })

  // Trace connected non-bridge approach edges for ramp landing when bridge deck is shorter than ramp length
  const traceApproach = (startEdgeIdx, endSide, startDyM, maxGrade) => {
    if (startDyM <= 0.05) return []
    const ramps = []
    let curEdgeIdx = startEdgeIdx
    let curEnd = endSide
    let curDy = startDyM
    const visited = new Set([startEdgeIdx])

    for (let hop = 0; hop < 4 && curDy > 0.05; hop++) {
      const ce = edges[curEdgeIdx]
      const pt = curEnd === 0 ? ce.pts[0] : ce.pts[ce.pts.length - 1]
      const k = nodeKey(pt[0], pt[1])
      const [outX, outY] = outwardTangent(ce.pts, curEnd === 0, 4) // direction continuing out of current end
      const inc = incidents.get(k) ?? []
      let bestNext = null
      let bestDot = 0.5
      for (const item of inc) {
        if (visited.has(item.edgeIdx)) continue
        const ne = edges[item.edgeIdx]
        if (ne.bridge || ne.layer > 0) continue
        const [nx, ny] = outwardTangent(ne.pts, item.end === 1, 4)
        const dot = outX * nx + outY * ny
        if (dot > bestDot) {
          bestDot = dot
          bestNext = item
        }
      }
      if (!bestNext) break
      visited.add(bestNext.edgeIdx)
      const ne = edges[bestNext.edgeIdx]
      const neLen = polylineLength(ne.pts)
      if (neLen < 0.5) break
      const neededRun = Math.ceil((curDy / maxGrade) * 10) / 10
      const runM = Math.min(neLen, neededRun)
      const endDy = Math.max(0, curDy - runM * maxGrade)
      ramps.push({
        edgeIdx: bestNext.edgeIdx,
        fromEnd: bestNext.end,
        startDyM: round2(curDy),
        endDyM: round2(endDy),
        lengthM: round2(runM)
      })
      curDy = endDy
      curEdgeIdx = bestNext.edgeIdx
      curEnd = bestNext.end === 0 ? 1 : 0
    }
    return ramps
  }

  const bridges = []
  for (let ei = 0; ei < edges.length; ei++) {
    const e = edges[ei]
    if (!e.bridge && e.layer <= 0) continue
    const pts = e.pts
    const totalLen = polylineLength(pts)
    if (totalLen < 0.2) continue

    let crossesRail = false
    let crossesWater = false
    let crossesRoad = false
    let minCrossS = Infinity
    let maxCrossS = -Infinity

    let accS = 0
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], b = pts[i + 1]
      const segLen = Math.hypot(b[0] - a[0], b[1] - a[1])
      if (segLen < 1e-6) continue

      const gx0 = Math.floor(Math.min(a[0], b[0]) / cell) - 1
      const gx1 = Math.floor(Math.max(a[0], b[0]) / cell) + 1
      const gy0 = Math.floor(Math.min(a[1], b[1]) / cell) - 1
      const gy1 = Math.floor(Math.max(a[1], b[1]) / cell) + 1

      // Check rails
      const seenRails = new Set()
      for (let gx = gx0; gx <= gx1; gx++) {
        for (let gy = gy0; gy <= gy1; gy++) {
          for (const [ri, rsi] of railGrid.get(`${gx},${gy}`) ?? []) {
            const key = `${ri}:${rsi}`
            if (seenRails.has(key)) continue
            seenRails.add(key)
            const r0 = rails[ri][rsi], r1 = rails[ri][rsi + 1]
            const hit = segmentIntersectionPoint(a, b, r0, r1)
            if (hit) {
              crossesRail = true
              const s = accS + hit.t * segLen
              minCrossS = Math.min(minCrossS, s)
              maxCrossS = Math.max(maxCrossS, s)
            } else {
              // Check corridor proximity <= 4 m around midpoint
              const mx = (a[0] + b[0]) * 0.5, my = (a[1] + b[1]) * 0.5
              const dMid = segDistAndProj(mx, my, r0[0], r0[1], r1[0], r1[1]).dist
              const dA = segDistAndProj(a[0], a[1], r0[0], r0[1], r1[0], r1[1]).dist
              const dB = segDistAndProj(b[0], b[1], r0[0], r0[1], r1[0], r1[1]).dist
              if (Math.min(dMid, dA, dB) <= 4.0) {
                crossesRail = true
                minCrossS = Math.min(minCrossS, accS)
                maxCrossS = Math.max(maxCrossS, accS + segLen)
              }
            }
          }
        }
      }

      // Check water every 2 m
      const wSteps = Math.max(1, Math.ceil(segLen / 2))
      for (let k = 0; k <= wSteps; k++) {
        const t = k / wSteps
        const wx = a[0] + (b[0] - a[0]) * t
        const wy = a[1] + (b[1] - a[1]) * t
        if (pointInWater(wx, wy)) {
          crossesWater = true
          const s = accS + t * segLen
          minCrossS = Math.min(minCrossS, s)
          maxCrossS = Math.max(maxCrossS, s)
        }
      }

      // Check lower-layer surface road overpass
      const seenRoads = new Set()
      for (let gx = gx0; gx <= gx1; gx++) {
        for (let gy = gy0; gy <= gy1; gy++) {
          for (const [oi, osi] of surfaceGrid.get(`${gx},${gy}`) ?? []) {
            if (oi === ei || seenRoads.has(`${oi}:${osi}`)) continue
            seenRoads.add(`${oi}:${osi}`)
            const oe = edges[oi]
            if (oe.layer >= e.layer && !(e.bridge && !oe.bridge)) continue
            const r0 = oe.pts[osi], r1 = oe.pts[osi + 1]
            const hit = segmentIntersectionPoint(a, b, r0, r1)
            if (hit && hit.t > 0.02 && hit.t < 0.98 && hit.u > 0.02 && hit.u < 0.98) {
              crossesRoad = true
              const s = accS + hit.t * segLen
              minCrossS = Math.min(minCrossS, s)
              maxCrossS = Math.max(maxCrossS, s)
            }
          }
        }
      }

      accS += segLen
    }

    if (RAIL_DECK_RISE_M.has(e.osmId)) crossesRail = true
    const obstacle =
      crossesRail && crossesWater
        ? 'rail+water'
        : crossesRail
          ? 'rail'
          : crossesWater
            ? 'water'
            : crossesRoad
              ? 'road'
              : 'terrain'

    const clearanceM = crossesRail
      ? RAIL_DECK_RISE_M.get(e.osmId) ?? RAIL_CLEARANCE_M
      : crossesWater
        ? WATER_CLEARANCE_M
        : crossesRoad
          ? ROAD_OVERPASS_CLEARANCE_M
          : DEFAULT_BRIDGE_CLEARANCE_M

    // Pad crossing span by 4 m abutment margin, clamped to edge length
    const totalLenR = round2(totalLen)
    const deckStartS = round2(Number.isFinite(minCrossS) ? Math.max(0, minCrossS - 4.0) : 0)
    const deckEndS = round2(Number.isFinite(maxCrossS) ? Math.min(totalLenR, maxCrossS + 4.0) : totalLenR)
    const rampRunM = Math.ceil((clearanceM / MAX_RAMP_GRADE) * 100) / 100 // strictly <= 6% grade
    const rampStartS = round2(deckStartS - rampRunM)
    const rampEndS = round2(deckEndS + rampRunM)

    // Build deterministic elevation offset profile along this edge with guaranteed |dy/ds| <= MAX_RAMP_GRADE
    // Rounding abutment dy UP toward clearanceM guarantees quantized slope never exceeds MAX_RAMP_GRADE.
    const profile = []
    const pushPt = (s, dy) => {
      const rs = round2(s), rdy = round2(dy)
      if (profile.length && Math.abs(profile[profile.length - 1].s - rs) < 0.02) {
        profile[profile.length - 1].dy = Math.max(profile[profile.length - 1].dy, rdy)
      } else {
        profile.push({ s: rs, dy: rdy })
      }
    }

    const ceil2 = (v) => Math.ceil(v * 100 - 1e-9) / 100
    const startDy = rampStartS >= 0 ? 0 : Math.min(clearanceM, Math.max(0, ceil2(clearanceM - deckStartS * MAX_RAMP_GRADE)))
    const endDy = rampEndS <= totalLenR ? 0 : Math.min(clearanceM, Math.max(0, ceil2(clearanceM - (totalLenR - deckEndS) * MAX_RAMP_GRADE)))

    pushPt(0, startDy)
    if (rampStartS > 0.05) pushPt(rampStartS, 0)
    pushPt(deckStartS, clearanceM)
    pushPt(deckEndS, clearanceM)
    if (rampEndS < totalLenR - 0.05) pushPt(rampEndS, 0)
    pushPt(totalLenR, endDy)

    // Verify max grade across profile segments
    let maxGrade = 0
    for (let i = 0; i + 1 < profile.length; i++) {
      const ds = profile[i + 1].s - profile[i].s
      if (ds > 0.01) maxGrade = Math.max(maxGrade, Math.abs(profile[i + 1].dy - profile[i].dy) / ds)
    }

    const approachRamps = [
      ...traceApproach(ei, 0, startDy, MAX_RAMP_GRADE),
      ...traceApproach(ei, 1, endDy, MAX_RAMP_GRADE)
    ]

    e.noBallastCut = true
    e.bridgeProfileId = bridges.length

    bridges.push({
      id: bridges.length,
      edgeIdx: ei,
      cls: e.cls,
      obstacle,
      crossesRail,
      crossesWater,
      crossesRoad,
      noBallastCut: true,
      clearanceM,
      deckStartS: round2(deckStartS),
      deckEndS: round2(deckEndS),
      rampStartS: round2(rampStartS),
      rampEndS: round2(rampEndS),
      rampRunM,
      maxGrade: round3(maxGrade),
      profile,
      approachRamps
    })
  }

  // Tunnel portal cut markers where subsurface ways meet compiled surface edges
  const portalGrid = new Map()
  edges.forEach((e, ei) => {
    const pts = e.pts
    const addEnd = (p, end) => {
      const k = `${Math.floor(p[0] / 10)},${Math.floor(p[1] / 10)}`
      let b = portalGrid.get(k)
      if (!b) portalGrid.set(k, (b = []))
      b.push({ ei, end, x: p[0], y: p[1] })
    }
    addEnd(pts[0], 'start')
    addEnd(pts[pts.length - 1], 'end')
  })

  const portals = []
  const seenPortalKeys = new Set()
  for (const sw of subsurfaceWays) {
    if (!sw.pts || sw.pts.length < 2) continue
    for (const end of [0, 1]) {
      const p = end === 0 ? sw.pts[0] : sw.pts[sw.pts.length - 1]
      const cx = Math.floor(p[0] / 10)
      const cy = Math.floor(p[1] / 10)
      let best = null
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          for (const cand of portalGrid.get(`${cx + dx},${cy + dy}`) ?? []) {
            const d = Math.hypot(cand.x - p[0], cand.y - p[1])
            if (d <= 2.0 && (!best || d < best.d)) best = { ...cand, d }
          }
        }
      }
      if (!best) continue
      const dedupeKey = `${best.ei}:${best.end}:${Math.round(best.x)}:${Math.round(best.y)}`
      if (seenPortalKeys.has(dedupeKey)) continue
      seenPortalKeys.add(dedupeKey)
      const [ux, uy] = outwardTangent(sw.pts, end === 1, 4) // points INTO tunnel
      const se = edges[best.ei]
      se.portalCut = se.portalCut ?? []
      se.portalCut.push(best.end)
      portals.push({
        id: portals.length,
        x: round2(best.x),
        y: round2(best.y),
        ux: round3(ux),
        uy: round3(uy),
        edgeIdx: best.ei,
        edgeEnd: best.end,
        cls: se.cls,
        halfWidthM: se.halfWidthM,
        tunnelLayer: sw.layer
      })
    }
  }

  return {
    bridges,
    portals,
    stats: {
      bridgeCount: bridges.length,
      railCrossings: bridges.filter((b) => b.crossesRail).length,
      waterCrossings: bridges.filter((b) => b.crossesWater).length,
      roadOverpasses: bridges.filter((b) => b.obstacle === 'road').length,
      portalCount: portals.length,
      maxRampGrade: bridges.length ? Math.max(...bridges.map((b) => b.maxGrade)) : 0
    }
  }
}

/**
 * End-to-end offline Road Stage B1 compiler.
 * Accepts `{ streets, osm }` or direct `{ ways, crossings, signals, rails, water, radiusM }`.
 */
export function compileRoadGraph(input, opts = {}) {
  const t0 = performance.now()
  const norm = normalizeRoadGraphInput(input)
  if (input.osm?.id === 'toledo') toledoStreets(norm)

  // Pre-collect subsurface endpoints so Phase 1 does not prune or snap tunnel entrance roads
  const portalKeys = new Set()
  for (const w of norm.rawWays) {
    if (!w.tunnel && w.layer >= 0) continue
    portalKeys.add(nodeKey(w.pts[0][0], w.pts[0][1]))
    portalKeys.add(nodeKey(w.pts[w.pts.length - 1][0], w.pts[w.pts.length - 1][1]))
  }

  const p1 = cleanupRoadTopology(norm.rawWays, { ...opts, portalKeys, radiusM: norm.radiusM })
  const rawJunctions = buildJunctionPolygons(p1.edges, norm.crossings, opts)
  const p2 = opts.surveyedForks ? joinShortRoadJunctions(rawJunctions) : rawJunctions
  const p3 = buildGradeSeparation(p2.edges, p1.subsurfaceWays, { rails: norm.rails, water: norm.water })

  // A merged edge keeps the access of its mapped underpass, even when the first way is an approach.
  if (input.sourceGeometry?.preserveAccess) {
    const keep = new Set(input.sourceGeometry.preserveAccess)
    for (const edge of p2.edges) if ((edge.osmIds ?? [edge.osmId]).some(id => keep.has(id))) edge.noBallastCut = true
  }
  const runtimeMs = round2(performance.now() - t0)
  return {
    v: ROAD_GRAPH_VERSION,
    ...(input.sourceGeometry?.paths ? { paths: input.sourceGeometry.paths } : {}),
    radiusM: norm.radiusM,
    // Degree-two OSM connections have no fill polygon, but still join the
    // heights of a bridge and its approach across a change in bridge tags.
    sourceJoins: input.streets?.joins ?? [],
    edges: p2.edges,
    absorbedEdges: p2.absorbedEdges ?? [],
    junctions: p2.junctions,
    crossings: p2.crossings,
    bridges: p3.bridges,
    portals: p3.portals,
    dualCarriageways: p1.dualCarriageways,
    boulevardNames: p1.boulevardNames,
    stats: {
      runtimeMs,
      ...p1.stats,
      ...p2.stats,
      ...p3.stats,
      dualCarriagewayPairs: p1.dualCarriageways.length,
      dualCarriagewayBoulevards: p1.boulevardNames.length
    }
  }
}

const OBSTACLE_CODE = { terrain: 0, rail: 1, water: 2, 'rail+water': 3, road: 4 }

/** Serializes a compiled road graph into compact decimetre integer arrays suitable for kit JSON. */
export function serializeRoadGraph(graph, surfaceSurvey = null) {
  const edges = []
  const surveyedEdges = []
  const joins = new Set([...(graph.sourceJoins ?? []).map(p => p.join(',')), ...graph.junctions.flatMap(j => j.sourceKeys ?? [j.key])])
  const endKeys = []
  const endPoints = []
  const cutPoints = []
  const observed = new Map((surfaceSurvey?.ways ?? []).map((way) => [way.osmId, way.points]))
  const surfaceAt = (sources, a, l) => {
    let distance = Infinity, height = null
    for (const points of sources) for (let j = 1; j < points.length; j++) {
      const p = points[j - 1], q = points[j], hit = segDistAndProj(a, l, p[0], p[1], q[0], q[1])
      if (hit.dist < distance) { distance = hit.dist; height = p[2] + (q[2] - p[2]) * hit.t }
    }
    if (distance > 2 || height === null) throw new Error(`Road surface observations miss their mapped edge at ${a}, ${l}: ${distance} m`)
    return height
  }
  const edgeIndexMap = new Map()
  for (let i = 0; i < graph.edges.length; i++) {
    const e = graph.edges[i]
    const pts = e.trimmedPts?.length >= 2 ? e.trimmedPts : e.collapsed ? [] : e.pts
    if (pts.length < 2) continue
    edgeIndexMap.set(i, edges.length)
    endKeys.push([e.pts[0], e.pts.at(-1)].map(p => { const key = `${dm(p[0])},${dm(p[1])}`; return joins.has(key) ? `osm-road-node:${key}` : null }))
    endPoints.push([e.pts[0], e.pts.at(-1)])
    cutPoints.push([pts[0],pts.at(-1)])
    const sources = (e.osmIds ?? [e.osmId]).map((id) => observed.get(id))
    // A merged chain needs coverage for every source way. Partial observations
    // must not extend the last visible surface through an unobserved approach.
    if (sources.length && sources.every(Boolean)) {
      const points = []
      // Grade continuity belongs at the original common node. Setback tips
      // can lie several metres apart on a slope and are not the same point.
      for (let j = 1; j < e.pts.length; j++) {
        const p = e.pts[j - 1], q = e.pts[j], count = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 5))
        for (let k = j === 1 ? 0 : 1; k <= count; k++) {
          const a = p[0] + (q[0] - p[0]) * k / count, l = p[1] + (q[1] - p[1]) * k / count
          points.push([a, l, surfaceAt(sources, a, l)])
        }
      }
      surveyedEdges.push({ edge: edges.length, points })
    }
    const hasNoBallastWay = (e.osmIds ?? [e.osmId]).some((id) => NO_BALLAST_CUT_WAY_IDS.has(id))
    const flags =
      encodeRoadFlags({ bridge: e.bridge, oneway: Boolean(e.oneway), layer: e.layer }) |
      (e.noBallastCut || hasNoBallastWay ? KIT_ROAD_FLAG_NO_BALLAST_CUT : 0) |
      (e.pairId !== undefined ? KIT_ROAD_FLAG_PAIRED_DUAL : 0)
    const halfDm = Math.round(e.halfWidthM * 10)
    const flat = []
    for (const [x, y] of pts) flat.push(dm(x), dm(y))
    edges.push([roadClassCode(e.cls), flags, halfDm, ...flat])
  }

  const sourceCrossings=new Map()
  for(let i=0;i<graph.edges.length;i++) {
    const e=graph.edges[i],edge=edgeIndexMap.get(i)
    if(edge===undefined) continue
    for(const crossing of e.levelCrossings??[]) {
      const distance=Math.min(...e.pts.slice(1).map((q,k)=>segDistAndProj(...crossing.point,...e.pts[k],...q).dist))
      if(distance>.05) continue
      const known=sourceCrossings.get(crossing.node)??{...crossing,edges:[]}
      known.edges.push(edge);sourceCrossings.set(crossing.node,known)
    }
  }
  const junctions = graph.junctions.map((j) => {
    const hasNoBallastArm = (j.arms ?? []).some((a) => {
      const e = graph.edges[a.edgeIdx]
      return Boolean(e && (e.noBallastCut || (e.osmIds ?? [e.osmId]).some((id) => NO_BALLAST_CUT_WAY_IDS.has(id))))
    })
    const flags =
      encodeRoadFlags({ bridge: j.bridge, oneway: false, layer: j.layer }) |
      (hasNoBallastArm ? KIT_ROAD_FLAG_NO_BALLAST_CUT : 0)
    const flat = []
    for (const [x, y] of j.polygon) flat.push(dm(x), dm(y))
    return [j.dominantClsCode, flags, ...flat]
  })
  const mergePairs = []
  const endJunctions=edges.map(()=>[-1,-1])
  for(let ji=0;ji<graph.junctions.length;ji++) for(const arm of graph.junctions[ji].arms??[]) {
    const edge=edgeIndexMap.get(arm.edgeIdx)
    if(edge!==undefined) endJunctions[edge][arm.end]=ji
  }
  for (const j of graph.junctions) for(let i=0;i<(j.arms??[]).length;i++) for(let k=i+1;k<j.arms.length;k++) {
    const a=j.arms[i],b=j.arms[k]
    if(Math.max(a.setbackM,b.setbackM)<=16 || a.outward[0]*b.outward[0]+a.outward[1]*b.outward[1]<Math.cos(Math.PI/9)) continue
    if(graph.edges[a.edgeIdx].layer!==graph.edges[b.edgeIdx].layer) continue
    const x=edgeIndexMap.get(a.edgeIdx),y=edgeIndexMap.get(b.edgeIdx)
    if(x!==undefined&&y!==undefined) mergePairs.push([x,a.end,y,b.end])
  }

  const crossings = graph.crossings.map((c) => {
    const kindCode = Math.max(0, CROSSING_KINDS.indexOf(c.kind))
    const angleDeg = Math.round((Math.atan2(c.uy, c.ux) * 180) / Math.PI)
    return [dm(c.x), dm(c.y), angleDeg, Math.round(c.halfWidthM * 10), kindCode]
  })

  const bridges = graph.bridges
    .filter((b) => edgeIndexMap.has(b.edgeIdx))
    .map((b) => [
      edgeIndexMap.get(b.edgeIdx),
      OBSTACLE_CODE[b.obstacle] ?? 0,
      dm(b.clearanceM),
      dm(b.deckStartS),
      dm(b.deckEndS),
      dm(b.rampStartS),
      dm(b.rampEndS)
    ])

  const portals = graph.portals
    .filter((p) => edgeIndexMap.has(p.edgeIdx))
    .map((p) => [
      dm(p.x),
      dm(p.y),
      Math.round((Math.atan2(p.uy, p.ux) * 180) / Math.PI),
      Math.round(p.halfWidthM * 10),
      roadClassCode(p.cls)
    ])

  const duals = graph.dualCarriageways
    .filter((d) => edgeIndexMap.has(d.edgeA) && edgeIndexMap.has(d.edgeB))
    .map((d) => [edgeIndexMap.get(d.edgeA), edgeIndexMap.get(d.edgeB), dm(d.separationM)])

  return {
    v: ROAD_GRAPH_VERSION, edges, junctions, crossings, bridges, portals, duals,
    ...(graph.paths ? { paths: graph.paths } : {}),
    ...(surveyedEdges.length ? { surfaceSurvey: { railDatum: surfaceSurvey.railDatum, railAboveGroundM: surfaceSurvey.railAboveGroundM, ...(surfaceSurvey.rigidDatum ? { rigidDatum: surfaceSurvey.rigidDatum } : {}), edges: surveyedEdges, levelCrossings:[...sourceCrossings.values()], endKeys, endPoints, endJunctions, cutPoints, polygons:graph.junctions.map(j=>j.polygon), mergePairs, widthProfiles:graph.edges.flatMap((e,i)=>e.sourceWidth&&edgeIndexMap.has(i)?[{edge:edgeIndexMap.get(i),...e.sourceWidth}]:[]), absorbedEdges: (graph.absorbedEdges ?? []).map(i=>edgeIndexMap.get(i)).filter(i=>i!==undefined) } } : {})
  }
}

/** Encodes the serialized road graph into a compact Int16 delta-coded binary buffer for size estimation. */
export function encodeRoadGraphBinary(serialized) {
  const chunks = []
  const header = Buffer.alloc(16)
  header.writeUInt8(serialized.v, 0)
  header.writeUInt16LE(serialized.edges.length, 2)
  header.writeUInt16LE(serialized.junctions.length, 4)
  header.writeUInt16LE(serialized.crossings.length, 6)
  header.writeUInt16LE(serialized.bridges.length, 8)
  header.writeUInt16LE(serialized.portals.length, 10)
  header.writeUInt16LE(serialized.duals.length, 12)
  chunks.push(header)

  const clampI16 = (v) => Math.max(-32768, Math.min(32767, Math.round(v)))

  for (const row of serialized.edges) {
    const nPts = (row.length - 3) / 2
    const buf = Buffer.alloc(5 + nPts * 4)
    buf.writeUInt8(row[0], 0)
    buf.writeUInt8(row[1], 1)
    buf.writeUInt8(row[2], 2)
    buf.writeUInt16LE(nPts, 3)
    let px = 0, py = 0
    for (let i = 0; i < nPts; i++) {
      const x = row[3 + i * 2], y = row[4 + i * 2]
      buf.writeInt16LE(clampI16(i === 0 ? x : x - px), 5 + i * 4)
      buf.writeInt16LE(clampI16(i === 0 ? y : y - py), 7 + i * 4)
      px = x; py = y
    }
    chunks.push(buf)
  }

  for (const row of serialized.junctions) {
    const nPts = (row.length - 2) / 2
    const buf = Buffer.alloc(3 + nPts * 4)
    buf.writeUInt8(row[0], 0)
    buf.writeUInt8(row[1], 1)
    buf.writeUInt8(Math.min(255, nPts), 2)
    let px = 0, py = 0
    for (let i = 0; i < nPts; i++) {
      const x = row[2 + i * 2], y = row[3 + i * 2]
      buf.writeInt16LE(clampI16(i === 0 ? x : x - px), 3 + i * 4)
      buf.writeInt16LE(clampI16(i === 0 ? y : y - py), 5 + i * 4)
      px = x; py = y
    }
    chunks.push(buf)
  }

  const crBuf = Buffer.alloc(serialized.crossings.length * 8)
  serialized.crossings.forEach((c, i) => {
    crBuf.writeInt16LE(clampI16(c[0]), i * 8)
    crBuf.writeInt16LE(clampI16(c[1]), i * 8 + 2)
    crBuf.writeInt16LE(clampI16(c[2]), i * 8 + 4)
    crBuf.writeUInt8(Math.min(255, c[3]), i * 8 + 6)
    crBuf.writeUInt8(Math.min(255, c[4]), i * 8 + 7)
  })
  chunks.push(crBuf)

  const brBuf = Buffer.alloc(serialized.bridges.length * 14)
  serialized.bridges.forEach((b, i) => {
    for (let k = 0; k < 7; k++) brBuf.writeInt16LE(clampI16(b[k]), i * 14 + k * 2)
  })
  chunks.push(brBuf)

  const ptBuf = Buffer.alloc(serialized.portals.length * 8)
  serialized.portals.forEach((p, i) => {
    ptBuf.writeInt16LE(clampI16(p[0]), i * 8)
    ptBuf.writeInt16LE(clampI16(p[1]), i * 8 + 2)
    ptBuf.writeInt16LE(clampI16(p[2]), i * 8 + 4)
    ptBuf.writeUInt8(Math.min(255, p[3]), i * 8 + 6)
    ptBuf.writeUInt8(Math.min(255, p[4]), i * 8 + 7)
  })
  chunks.push(ptBuf)

  const duBuf = Buffer.alloc(serialized.duals.length * 6)
  serialized.duals.forEach((d, i) => {
    duBuf.writeUInt16LE(d[0], i * 6)
    duBuf.writeUInt16LE(d[1], i * 6 + 2)
    duBuf.writeUInt16LE(d[2], i * 6 + 4)
  })
  chunks.push(duBuf)

  return Buffer.concat(chunks)
}

/** Compares current `kit.roads` vs compiled road graph (JSON & binary, raw & gzip level 6). */
export function estimateGraphSize(graph, currentKitRoads = null, radiusM = 2000) {
  const ser = serializeRoadGraph(graph)
  const gz = (buf) => gzipSync(buf, { level: 6 }).length
  const sectionSizes = {}
  for (const key of ['edges', 'junctions', 'crossings', 'bridges', 'portals', 'duals']) {
    const b = Buffer.from(JSON.stringify(ser[key]))
    sectionSizes[key] = { count: ser[key].length, rawBytes: b.length, gzipBytes: gz(b) }
  }
  const fullJsonBuf = Buffer.from(JSON.stringify(ser))
  const edgesOnlyBuf = Buffer.from(JSON.stringify(ser.edges))
  const binBuf = encodeRoadGraphBinary(ser)

  let kitNearRoads = null
  let kitAllRoads = null
  if (Array.isArray(currentKitRoads)) {
    const allBuf = Buffer.from(JSON.stringify(currentKitRoads))
    kitAllRoads = { count: currentKitRoads.length, rawBytes: allBuf.length, gzipBytes: gz(allBuf) }
    const near = currentKitRoads.filter((row) => {
      const off = row.length % 2 === 1 && row.length >= 7 ? 3 : 2
      for (let i = off; i + 1 < row.length; i += 2) {
        if (Math.hypot(row[i] / 10, row[i + 1] / 10) <= radiusM + 20) return true
      }
      return false
    })
    const nearBuf = Buffer.from(JSON.stringify(near))
    kitNearRoads = { count: near.length, rawBytes: nearBuf.length, gzipBytes: gz(nearBuf) }
  }

  // Estimate baked scene.glb triangle delta (Stage B1b strips roads/roadGraph from trimmedKit in pack!):
  // Each junction polygon adds ~(v - 2) fan tris, while trimming setback overlaps removes ~2 quads (4 tris) per arm.
  const junctionFanTris = graph.junctions.reduce((s, j) => s + Math.max(1, j.polygon.length - 2), 0)
  const setbackTrimmedArms = graph.junctions.reduce((s, j) => s + j.degree, 0)
  const savedRibbonTris = Math.round(setbackTrimmedArms * 2.5) // ~1.25 quads trimmed per arm on average
  const netEstimatedTrisDelta = junctionFanTris - savedRibbonTris
  // Empirically in bakeGlb.mjs (meshopt + Int16 pos + Int8 nrm + gzip level 6), flat road tris average ~2.5-3.5 B/tri gzipped.
  const estimatedGlbGzipDeltaBytes = Math.round(netEstimatedTrisDelta * 3.0)

  return {
    compiledJson: { rawBytes: fullJsonBuf.length, gzipBytes: gz(fullJsonBuf) },
    compiledEdgesOnlyJson: { rawBytes: edgesOnlyBuf.length, gzipBytes: gz(edgesOnlyBuf) },
    compiledBinary: { rawBytes: binBuf.length, gzipBytes: gz(binBuf) },
    sections: sectionSizes,
    currentKitNearRoads: kitNearRoads,
    currentKitAllRoads: kitAllRoads,
    deltaVsNearKitJson: kitNearRoads
      ? {
          rawBytes: fullJsonBuf.length - kitNearRoads.rawBytes,
          gzipBytes: gz(fullJsonBuf) - kitNearRoads.gzipBytes,
          edgesOnlyGzipBytes: gz(edgesOnlyBuf) - kitNearRoads.gzipBytes
        }
      : null,
    estimatedPackImpact: {
      note: 'bakeGlb.mjs strips roads/roadGraph from pack kit.json; pack gzip delta comes only from meshopt scene.glb geometry.',
      junctionFanTris,
      savedRibbonTris,
      netEstimatedTrisDelta,
      estimatedGlbGzipDeltaBytes
    }
  }
}

/**
 * Benchmarks raw baseline (`streets` + `osm` + optional `kit.roads`) vs compiled Road Stage B1 graph.
 */
export function benchmarkStationRoadGraph({ id = 'station', streets, osm = null, kit = null }, opts = {}) {
  const norm = normalizeRoadGraphInput({ streets, osm })
  const surfaceRaw = norm.rawWays.filter((w) => !w.tunnel && w.layer >= 0)
  const radiusM = norm.radiusM

  // --- BEFORE metrics (raw OSM surface ways) ---
  const beforeSplit = splitAtSharedVertices(surfaceRaw)
  const beforeAdj = buildNodeAdjacency(beforeSplit)
  let beforeSeams = 0
  let beforeJunctions = 0
  let beforeBadJunctions = 0
  let beforeEnds = 0
  for (const [k, d] of beforeAdj.degree) {
    const [x, y] = beforeAdj.coords.get(k)
    if (Math.hypot(x, y) > radiusM) continue
    if (d === 2) {
      const inc = beforeAdj.incidents.get(k)
      if (inc.length === 2 && inc[0].edgeIdx !== inc[1].edgeIdx) {
        const ea = beforeSplit[inc[0].edgeIdx], eb = beforeSplit[inc[1].edgeIdx]
        if (mergeKeyOf(ea) === mergeKeyOf(eb)) beforeSeams++
      }
    } else if (d >= 3) {
      beforeJunctions++
      // Untrimmed ribbons produce a bad junction (corner notch, overlap or centreline paint-through) whenever
      // arm widths differ, an arm angle is acute/oblique (< 75 deg or > 105 deg from orthogonal), or degree >= 4.
      const inc = beforeAdj.incidents.get(k)
      const arms = inc.map(({ edgeIdx, end }) => {
        const e = beforeSplit[edgeIdx]
        const [ux, uy] = outwardTangent(e.pts, end === 1, 4)
        return { hw: e.halfWidthM, ang: Math.atan2(uy, ux) }
      }).sort((a, b) => a.ang - b.ang)
      const minHw = Math.min(...arms.map((a) => a.hw))
      const maxHw = Math.max(...arms.map((a) => a.hw))
      let acute = false
      for (let i = 0; i < arms.length; i++) {
        let da = arms[(i + 1) % arms.length].ang - arms[i].ang
        if (da <= 0) da += Math.PI * 2
        if (da < (70 * Math.PI) / 180) acute = true
      }
      if (d >= 4 || acute || maxHw - minHw >= 1.0) beforeBadJunctions++
    } else if (d === 1 && Math.hypot(x, y) < radiusM - 5) {
      beforeEnds++
    }
  }

  let beforeMicroStubs = 0
  for (const e of beforeSplit) {
    const p0 = e.pts[0], p1 = e.pts[e.pts.length - 1]
    const d0 = beforeAdj.degree.get(nodeKey(p0[0], p0[1]))
    const d1 = beforeAdj.degree.get(nodeKey(p1[0], p1[1]))
    if (polylineLength(e.pts) < (opts.minStubM ?? DEFAULT_MIN_STUB_M) && ((d0 === 1 && Math.hypot(p0[0], p0[1]) < radiusM - 5) || (d1 === 1 && Math.hypot(p1[0], p1[1]) < radiusM - 5))) {
      beforeMicroStubs++
    }
  }

  // --- COMPILE ---
  const graph = compileRoadGraph({ streets, osm }, opts)

  // --- AFTER metrics ---
  const afterAdj = buildNodeAdjacency(graph.edges)
  let afterSeams = 0
  let afterEnds = 0
  for (const [k, d] of afterAdj.degree) {
    const [x, y] = afterAdj.coords.get(k)
    if (Math.hypot(x, y) > radiusM) continue
    if (d === 2) {
      const inc = afterAdj.incidents.get(k)
      if (inc.length === 2 && inc[0].edgeIdx !== inc[1].edgeIdx) {
        const ea = graph.edges[inc[0].edgeIdx], eb = graph.edges[inc[1].edgeIdx]
        if (mergeKeyOf(ea) === mergeKeyOf(eb) && (ea.oneway === 0 || inc[0].end !== inc[1].end)) afterSeams++
      }
    } else if (d === 1 && Math.hypot(x, y) < radiusM - 5) {
      afterEnds++
    }
  }

  let afterMicroStubs = 0
  const portalNodeSet = new Set(graph.portals.map((p) => nodeKey(p.x, p.y)))
  for (const e of graph.edges) {
    const p0 = e.pts[0], p1 = e.pts[e.pts.length - 1]
    const k0 = nodeKey(p0[0], p0[1]), k1 = nodeKey(p1[0], p1[1])
    const d0 = afterAdj.degree.get(k0), d1 = afterAdj.degree.get(k1)
    if (polylineLength(e.pts) < (opts.minStubM ?? DEFAULT_MIN_STUB_M) && ((d0 === 1 && Math.hypot(p0[0], p0[1]) < radiusM - 5 && !portalNodeSet.has(k0)) || (d1 === 1 && Math.hypot(p1[0], p1[1]) < radiusM - 5 && !portalNodeSet.has(k1)))) {
      afterMicroStubs++
    }
  }

  let afterBadJunctions = 0
  for (const j of graph.junctions) {
    const area = polygonSignedArea(j.polygon)
    const finite = j.polygon.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y))
    const badSetback = j.arms.some((a) => a.setbackM < 0)
    if (!finite || j.polygon.length < 3 || area <= 0 || polygonHasSelfIntersection(j.polygon) || badSetback) {
      afterBadJunctions++
    }
  }

  // Centreline drift vs raw OSM surface ways (sampled every 5 m)
  const compiledLines = graph.edges.map((e) => e.pts)
  const compiledIdx = lineIndex(compiledLines, 25)
  const rawSamples = sampleWays(surfaceRaw.map((w) => ({ pts: w.pts })), radiusM - 5, 5)
  const drifts = []
  const coveredDrifts = []
  for (const s of rawSamples) {
    const d = compiledIdx.near(s.a, s.l)
    if (Number.isFinite(d)) {
      drifts.push(d)
      if (d <= 8.0) coveredDrifts.push(d) // excludes intentionally pruned <8m stubs
    }
  }
  drifts.sort((a, b) => a - b)
  coveredDrifts.sort((a, b) => a - b)
  const q = (arr, p) => (arr.length ? round2(arr[Math.min(arr.length - 1, Math.floor(arr.length * p))]) : 0)

  // Pinned junction drift (every compiled junction vs its exact OSM junction coordinate)
  let maxJunctionDriftM = 0
  for (const j of graph.junctions) {
    const orig = beforeAdj.coords.get(j.key)
    if (orig) {
      maxJunctionDriftM = Math.max(maxJunctionDriftM, Math.hypot(j.x - orig[0], j.y - orig[1]))
    }
  }

  // Baseline kit.roads centreline drift vs raw OSM (when kit is provided)
  let kitCentrelineP90M = null
  let kitCentrelineMedianM = null
  if (kit?.roads?.length) {
    const kitLines = kit.roads.map((row) => {
      const off = row.length % 2 === 1 && row.length >= 7 ? 3 : 2
      const pts = []
      for (let i = off; i + 1 < row.length; i += 2) pts.push([row[i] / 10, row[i + 1] / 10])
      return pts
    })
    const kitIdx = lineIndex(kitLines, 25)
    const kitDrifts = []
    for (const s of rawSamples) {
      const d = kitIdx.near(s.a, s.l)
      if (Number.isFinite(d) && d <= 15) kitDrifts.push(d)
    }
    kitDrifts.sort((a, b) => a - b)
    kitCentrelineMedianM = q(kitDrifts, 0.5)
    kitCentrelineP90M = q(kitDrifts, 0.9)
  }

  const size = estimateGraphSize(graph, kit?.roads ?? null, radiusM)

  return {
    id,
    runtimeMs: graph.stats.runtimeMs,
    before: {
      surfaceWays: surfaceRaw.length,
      splitEdges: beforeSplit.length,
      seams: beforeSeams,
      junctions: beforeJunctions,
      badJunctionsEstimate: beforeBadJunctions,
      badJunctionsPct: beforeJunctions ? round2((100 * beforeBadJunctions) / beforeJunctions) : 0,
      microStubs: beforeMicroStubs,
      danglingEnds: beforeEnds,
      kitCentrelineMedianM,
      kitCentrelineP90M,
      railBridgesChoppedByBallast: graph.stats.railCrossings
    },
    after: {
      edges: graph.edges.length,
      activeEdges: graph.edges.filter((e) => !e.collapsed).length,
      collapsedEdges: graph.stats.collapsedEdges,
      seams: afterSeams,
      junctions: graph.junctions.length,
      filletPolys: graph.stats.filletPolys,
      hullFallbacks: graph.stats.hullFallbacks,
      badJunctions: afterBadJunctions,
      badJunctionsPct: graph.junctions.length ? round2((100 * afterBadJunctions) / graph.junctions.length) : 0,
      microStubs: afterMicroStubs,
      danglingEnds: afterEnds,
      snappedEnds: graph.stats.snappedEnds,
      prunedStubs: graph.stats.prunedStubs,
      mergedChains: graph.stats.mergedChains,
      centrelineDriftMedianM: q(coveredDrifts, 0.5),
      centrelineDriftP90M: q(coveredDrifts, 0.9),
      centrelineDriftAllP90M: q(drifts, 0.9),
      pinnedJunctionMaxDriftM: round3(maxJunctionDriftM),
      pairedDualCarriageways: graph.dualCarriageways.length,
      pairedBoulevards: graph.boulevardNames.length,
      crossingsTotal: graph.crossings.length,
      osmCrossingsAnchored: graph.stats.osmCrossingsAnchored,
      inferredCrossings: graph.stats.inferredCrossings,
      bridgesTotal: graph.bridges.length,
      railBridgesPreserved: graph.stats.railCrossings,
      waterBridges: graph.stats.waterCrossings,
      roadOverpasses: graph.stats.roadOverpasses,
      maxRampGrade: graph.stats.maxRampGrade,
      tunnelPortals: graph.portals.length
    },
    size
  }
}

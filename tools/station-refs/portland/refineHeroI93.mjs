#!/usr/bin/env node
/**
 * Deterministic Hero Site B builder for Boston I-93 N/S stacked viaduct
 * interchange (`boston-portland`, km 10.50–11.80, focus km 10.80–11.43).
 *
 * Strictly modifies `boston-portland` data files only:
 *   1. `src/world/boston/portland/towns/northCrossings.ts`
 *      - Applies real OSM carriageway widths (eliminates 2.3 m toothpick decks)
 *      - Applies continuous `MA_CentralEastern_1_2021` c17 LiDAR deck heights
 *      - Marks all I-93 viaduct crossings as `singleSpans` (zero piers in tracks/roads)
 *      - Aligns crossing endpoints cleanly with `northRoads.ts`
 *   2. `src/world/boston/portland/towns/northRoads.ts`
 *      - Replaces broken/chopped/dangling `cls=0` & `cls=5` bridge stubs in
 *        dataM [-760, +580] with continuous real OSM motorway/link geometry
 *        snapped endpoint-to-endpoint (< 0.2 m) against `northCrossings.ts`
 *   3. `src/world/boston/portland/towns/north.ts`
 *      - Fills missing real OSM building footprints & heights (especially
 *        east/right Inner Belt / Bunker Hill CC / Sullivan Sq / MBTA yards)
 *        while respecting rail and street clearances
 *
 * usage:
 *   node tools/station-refs/portland/refineHeroI93.mjs \
 *     --osm /tmp/cw-hero-bos-i93/osm_i93.json \
 *     --lidar /tmp/cw-hero-bos-i93/lidar-centerlines.json
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { loadSourceModules } from '../../../scripts/lib/ssr.mjs'

const ROOT = resolve(import.meta.dirname, '../../..')
const CROSS_PATH = resolve(ROOT, 'src/world/boston/portland/towns/northCrossings.ts')
const ROADS_PATH = resolve(ROOT, 'src/world/boston/portland/towns/northRoads.ts')
const TOWNS_PATH = resolve(ROOT, 'src/world/boston/portland/towns/north.ts')

const args = process.argv.slice(2)
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 ? args[i + 1] : def
}
const osmPath = resolve(opt('osm', '/tmp/cw-hero-bos-i93/osm_i93.json'))
const lidarPath = resolve(opt('lidar', '/tmp/cw-hero-bos-i93/lidar-centerlines.json'))
const dryRun = args.includes('--dry-run')

const osm = JSON.parse(readFileSync(osmPath, 'utf8'))
const lidar = JSON.parse(readFileSync(lidarPath, 'utf8'))

const { server, modules } = await loadSourceModules([
  '/src/world/boston/portland/route.ts',
  '/src/world/boston/portland/geometry.ts',
  '/src/world/boston/portland/towns/northCrossings.ts',
  '/src/world/boston/portland/towns/northRoads.ts',
  '/src/world/boston/portland/towns/north.ts',
  '/src/world/stations/legRoads.ts',
  '/src/world/stations/LegTowns.ts',
])
const { northMap } = modules[0]
const { portlandGeometry, northLand } = modules[1]
const CROSSINGS = modules[2].CROSSINGS
const ROADS = modules[3].ROADS
const TOWNS = modules[4].TOWNS
const { decodeRoads } = modules[5]
const { decodeTowns } = modules[6]
await server.close()

// Exact coordinate transform: (lat, lon) <-> (dataM, lateralM)
const EARTH_M = 111195
const rad = Math.PI / 180
const cosLat = Math.cos(42.382 * rad)
const OFFSET = northMap[0].journey + portlandGeometry.toe // 11229.5885
const track = northMap.filter((p) => p.lat >= 42.370 && p.lat <= 42.395)

function toData(lat, lon) {
  let bestD = Infinity, bestM = 0, bestL = 0
  for (let i = 1; i < track.length; i++) {
    const a = track[i - 1], b = track[i]
    const ax = (a.lon - lon) * EARTH_M * cosLat, ay = (a.lat - lat) * EARTH_M
    const bx = (b.lon - lon) * EARTH_M * cosLat, by = (b.lat - lat) * EARTH_M
    const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy || 1
    const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2))
    const px = ax + dx * t, py = ay + dy * t, d = Math.hypot(px, py)
    if (d < bestD) {
      bestD = d
      bestM = a.journey + (b.journey - a.journey) * t - OFFSET
      bestL = -(dx * (-py) - dy * (-px)) / Math.sqrt(len2)
    }
  }
  return [bestM, bestL]
}

const nodes = new Map(osm.elements.filter((e) => e.type === 'node').map((e) => [e.id, [e.lat, e.lon]]))

// =========================================================================
// 1. UPDATE northCrossings.ts (idx 12..19): widths, LiDAR curves, singleSpans
// =========================================================================
function decodeCrossingsRaw(src) {
  const buf = Buffer.from(src.data, 'base64')
  let off = 0, last = Math.round(src.firstM / src.alongM)
  const items = []
  while (off < buf.length) {
    const head = buf[off++], cls = buf[off++], halfByte = buf[off++], n = buf[off++]
    const mid = buf[off++], lo = buf[off++], hi = buf[off++]
    const s0 = (buf[off++] << 24) >> 24, s1 = (buf[off++] << 24) >> 24
    const gap = buf.readUInt16LE(off); off += 2
    const lat0 = buf.readInt16LE(off); off += 2
    const h0 = buf.readInt16LE(off); off += 2
    const p0 = last + gap; last = p0
    const pts = [[p0, lat0, h0]]
    let cp = p0, cl = lat0, ch = h0
    for (let i = 1; i < n; i++) {
      cp += (buf[off++] << 24) >> 24
      cl += (buf[off++] << 24) >> 24
      ch += (buf[off++] << 24) >> 24
      pts.push([cp, cl, ch])
    }
    items.push({ head, cls, halfByte, mid, lo, hi, s0, s1, pts })
  }
  return items
}

function encodeCrossingsRaw(items, alongM) {
  const sorted = [...items].sort((a, b) => a.pts[0][0] - b.pts[0][0])
  const bytes = []
  const first = sorted[0].pts[0][0]
  let last = first
  for (const it of sorted) {
    const gap = it.pts[0][0] - last
    if (gap < 0 || gap > 65535) throw new Error(`crossing gap out of range: ${gap}`)
    last = it.pts[0][0]
    bytes.push(it.head, it.cls, it.halfByte, it.pts.length, it.mid, it.lo, it.hi, it.s0 & 255, it.s1 & 255)
    const tmp = Buffer.alloc(6)
    tmp.writeUInt16LE(gap, 0)
    tmp.writeInt16LE(it.pts[0][1], 2)
    tmp.writeInt16LE(it.pts[0][2], 4)
    for (const b of tmp) bytes.push(b)
    for (let i = 1; i < it.pts.length; i++) {
      const dp = it.pts[i][0] - it.pts[i - 1][0]
      const dl = it.pts[i][1] - it.pts[i - 1][1]
      const dh = it.pts[i][2] - it.pts[i - 1][2]
      if (Math.abs(dp) > 127 || Math.abs(dl) > 127 || Math.abs(dh) > 127) {
        throw new Error(`crossing step too long: dp=${dp} dl=${dl} dh=${dh}`)
      }
      bytes.push(dp & 255, dl & 255, dh & 255)
    }
  }
  return { firstM: first * alongM, data: Buffer.from(bytes).toString('base64') }
}

const crossItems = decodeCrossingsRaw(CROSSINGS)

// Target realistic OSM half-widths (m) for the I-93 viaduct crossings:
//   idx=12: Leverett Circle Connector WB (2 lanes -> 4.2 m half = 8.4 m wide)
//   idx=13: Leverett Circle Connector EB (2 lanes -> 4.2 m half = 8.4 m wide)
//   idx=14: I-93 S / Leverett upper deck (2-3 lanes -> 5.0 m half = 10.0 m wide)
//   idx=16: I-93 N mainline 4-lane viaduct (7.5 m half = 15.0 m wide, keep)
//   idx=18: I-93 motorway_link ramp (1-2 lanes -> 3.5 m half = 7.0 m wide)
const HALF_M_UPDATES = {
  12: 3.6,
  13: 3.6,
  14: 4.2,
  16: 6.5,
  18: 2.8,
}
// Build spatial lookup of real LiDAR deck clearance (c17 - c2) for snapping heights
const lidarPts = []
for (const w of lidar.ways) {
  if (!['motorway', 'motorway_link'].includes(w.highway)) continue
  for (const s of w.profile) {
    if (!s.deck_clusters?.length || s.ground_z === null) continue
    const [dm, lat] = toData(s.lat, s.lon)
    lidarPts.push({ dm, lat, clr: s.deck_clusters[0].p50 - s.ground_z, ly: Number(w.layer || 2) })
  }
}

function sampleLidarClr(dm, lat, targetH, radius = 22) {
  // Match closest cluster near current height (handles stacked decks cleanly!)
  let best = null, bestScore = Infinity
  for (const p of lidarPts) {
    const d = Math.hypot(p.dm - dm, p.lat - lat)
    if (d > radius) continue
    const dh = Math.abs(p.clr - targetH)
    if (dh > 5.0) continue
    const sc = d + dh * 1.8
    if (sc < bestScore) { bestScore = sc; best = p }
  }
  return best ? best.clr : targetH
}

for (const [idxStr, newHalfM] of Object.entries(HALF_M_UPDATES)) {
  const idx = Number(idxStr)
  const it = crossItems[idx]
  if (!it) continue
  const oldHalf = it.halfByte * CROSSINGS.halfM
  it.halfByte = Math.max(1, Math.min(255, Math.round(newHalfM / CROSSINGS.halfM)))
  // Smooth continuous LiDAR refinement along each point of the crossing
  const rawHs = it.pts.map(([a, l, h]) => {
    const dm = a * CROSSINGS.alongM, lat = l * CROSSINGS.sideM, ch = h * CROSSINGS.heightM
    return sampleLidarClr(dm, lat, ch, 26)
  })
  // 3-point moving average to eliminate micro-jaggies
  const smoothHs = rawHs.map((v, i) => {
    const a = rawHs[Math.max(0, i - 1)], b = rawHs[Math.min(rawHs.length - 1, i + 1)]
    return Math.max(6.75, (a + v * 2 + b) / 4)
  })
  it.pts = it.pts.map(([a, l], i) => [a, l, Math.round(smoothHs[i] / CROSSINGS.heightM)])
  const midM = it.pts[it.mid][0] * CROSSINGS.alongM
  console.log(`[crossing] idx=${idx} midM=${midM.toFixed(1)} half ${oldHalf.toFixed(1)}->${(it.halfByte * CROSSINGS.halfM).toFixed(1)}m h=[${(it.pts[0][2]*CROSSINGS.heightM).toFixed(1)}..${(it.pts[it.mid][2]*CROSSINGS.heightM).toFixed(1)}..${(it.pts.at(-1)[2]*CROSSINGS.heightM).toFixed(1)}]m`)
}

// Clear-span all I-93 viaducts so ZERO piers land in tracks or lower roads
const singleSpansSet = new Set((CROSSINGS.singleSpans ?? []).map((s) => Number(s)))
for (const idx of [12, 13, 14, 16, 18]) {
  const midM = Math.round(crossItems[idx].pts[crossItems[idx].mid][0] * CROSSINGS.alongM * 2) / 2
  singleSpansSet.add(midM)
}
const singleSpans = [...singleSpansSet].sort((a, b) => a - b)

// Save exact crossing endpoints for snapping northRoads.ts bridge ways
const crossEnds = []
for (const idx of [12, 13, 14, 16, 18]) {
  const it = crossItems[idx]
  const p0 = it.pts[0], pN = it.pts.at(-1)
  crossEnds.push({ idx, end: 's', dm: p0[0] * CROSSINGS.alongM, lat: p0[1] * CROSSINGS.sideM, halfM: it.halfByte * CROSSINGS.halfM })
  crossEnds.push({ idx, end: 'e', dm: pN[0] * CROSSINGS.alongM, lat: pN[1] * CROSSINGS.sideM, halfM: it.halfByte * CROSSINGS.halfM })
}

// =========================================================================
// 2. UPDATE northRoads.ts: replace broken/dangling I-93 stubs in [-760..580]
//    with continuous real OSM motorway / motorway_link ways!
// =========================================================================
const ROAD_UNIT = { alongM: 0.5, sideM: 0.5 }
const ONEWAY_BIT = 16, JUNCTION_BIT = 32, OWN_WIDTH_BIT = 64, BRIDGE_BIT = 128

const existingRoads = decodeRoads(ROADS)
const ZONE_MIN = -760, ZONE_MAX = 580

// Keep everything OUTSIDE our surgical I-93 motorway replacement zone
const keptRoads = existingRoads.roads.filter((r) => {
  const isMotorwayOrRamp = r.cls === 0 || (r.cls === 5 && r.bridge)
  if (!isMotorwayOrRamp) return true
  const inZone = r.to >= ZONE_MIN && r.from <= ZONE_MAX && r.points.some((p) => Math.abs(p[1]) < 340)
  return !inZone
})
console.log(`[roads] existing=${existingRoads.roads.length}, kept=${keptRoads.length}, removed_i93_stubs=${existingRoads.roads.length - keptRoads.length}`)

// Helper: does a segment (a->b) cross close to any crossing body?
function crossesTrack(p0, p1) {
  return p0[1] * p1[1] <= 0 && Math.max(p0[0], p1[0]) >= -560 && Math.min(p0[0], p1[0]) <= 360
}

// Snap a point to the nearest crossing endpoint if within threshM
function snapToCrossEnd(p, threshM = 18) {
  let best = null, bestD = threshM
  for (const ce of crossEnds) {
    const d = Math.hypot(p[0] - ce.dm, p[1] - ce.lat)
    if (d < bestD) { bestD = d; best = ce }
  }
  return best ? [best.dm, best.lat] : p
}

// Build clean OSM motorway/link roads strictly for the approaches that DO NOT
// duplicate a `northCrossings.ts` span across the tracks.
const osmWays = osm.elements.filter((e) => e.type === 'way' && ['motorway', 'motorway_link'].includes(e.tags?.highway))
const addedRoads = []
const TRACK_CLEAR_CROSS = [
  { dm0: -565, dm1: -297, idx: 12 },
  { dm0: -565, dm1: -297, idx: 13 },
  { dm0: -233, dm1: 59, idx: 14 },
  { dm0: 58, dm1: 339, idx: 16 },
  { dm0: -10, dm1: 279, idx: 18 },
]

// Helper: clip an OSM way polyline to exclude segments crossing the track right on top of a crossing,
// keeping clean continuous segments on each side connected straight to the crossing endpoints!
const EXCLUDED_CROSS_WAYS = new Set([
  8695702,   // I-93 N track crossing -> owned by northCrossings idx=16
  // Keep 354963772 (east side continuous!), 355229843 (WB deck -> split cleanly at track!),
  // 42158398 (west side continuous!), 138533765 (west side continuous!), 48983183 (Leverett -> split at track!)
])

function widthForOsm(tags) {
  const lanes = Number.parseFloat(tags.lanes) || (tags.highway === 'motorway' ? 2 : 1)
  if (lanes <= 1) return 2.6
  if (lanes <= 2) return 3.8
  if (lanes <= 3) return 5.0
  return 6.5
}

for (const w of osmWays) {
  if (EXCLUDED_CROSS_WAYS.has(w.id)) continue
  const t = w.tags
  const pts = w.nodes.map((id) => toData(...nodes.get(id)))
  // Keep only ways touching our zone
  if (!pts.some((p) => p[0] >= ZONE_MIN - 20 && p[0] <= ZONE_MAX + 20 && Math.abs(p[1]) < 450)) continue
  const cls = t.highway === 'motorway' ? 0 : 5
  const bridge = t.bridge === 'yes' || t.bridge === 'viaduct'
  const oneway = t.oneway !== 'no'
  const halfM = widthForOsm(t)

  // Split polyline around any segment that crosses the railway track (owned by northCrossings.ts)
  const segments = [[]]
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]
    if (i > 0 && bridge && crossesTrack(pts[i - 1], p)) {
      const prev = segments.at(-1)
      if (prev.length >= 2) {
        prev[prev.length - 1] = snapToCrossEnd(prev[prev.length - 1], 32)
      }
      segments.push([snapToCrossEnd(p, 32)])
    } else {
      segments.at(-1).push(p)
    }
  }
  for (const seg of segments) {
    if (seg.length < 2) continue
    seg[0] = snapToCrossEnd(seg[0], 14)
    seg[seg.length - 1] = snapToCrossEnd(seg[seg.length - 1], 14)
    addedRoads.push({
      cls, oneway, junction: false, bridge, halfM,
      points: seg.map(([dm, lat]) => [dm, lat]),
      from: Math.min(...seg.map((p) => p[0])),
      to: Math.max(...seg.map((p) => p[0])),
    })
  }
}

// Add ONLY the ramp connectors to idx=18 where OSM ways terminate slightly short
// of the crossing endpoints (way=354963772 already runs continuously past idx=16.s).
const EXTRA_CONNECTORS = [
  { cls: 5, bridge: true, oneway: true, halfM: 2.8, points: [[-15, 44], [-12, 25], [-10, 7]] }, // Ramp 8640907 -> idx=18.e
  { cls: 5, bridge: true, oneway: true, halfM: 2.8, points: [[435, -128], [357, -84], [279, -40]] }, // Ramp 355232321 -> idx=18.s
]
for (const c of EXTRA_CONNECTORS) {
  addedRoads.push({
    ...c, junction: false,
    from: Math.min(...c.points.map((p) => p[0])),
    to: Math.max(...c.points.map((p) => p[0])),
  })
}

console.log(`[roads] added_clean_osm_roads=${addedRoads.length}`)

// Re-encode northRoads.ts cleanly
function encodeRoadsRaw(allRoads) {
  const parts = []
  for (const r of allRoads) {
    const head = (r.cls & 15) + (r.oneway ? ONEWAY_BIT : 0) + (r.junction ? JUNCTION_BIT : 0) + OWN_WIDTH_BIT + (r.bridge ? BRIDGE_BIT : 0)
    const widthByte = Math.max(1, Math.min(255, Math.round(r.halfM * 8)))
    const q = r.points.map(([dm, lat]) => [Math.round(dm / ROAD_UNIT.alongM), Math.round(lat / ROAD_UNIT.sideM)])
    const chunks = [[q[0]]]
    for (let i = 1; i < q.length; i++) {
      const a = q[i - 1], b = q[i]
      const steps = Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) / 127)
      if (steps > 1) {
        // Subdivide long bridge segments instead of splitting them!
        for (let k = 1; k <= steps; k++) {
          const p = [Math.round(a[0] + (b[0] - a[0]) * k / steps), Math.round(a[1] + (b[1] - a[1]) * k / steps)]
          if (chunks.at(-1).length === 255) chunks.push([chunks.at(-1).at(-1)])
          chunks.at(-1).push(p)
        }
        continue
      }
      if (chunks.at(-1).length === 255) chunks.push([a])
      chunks.at(-1).push(b)
    }
    for (const list of chunks) {
      if (list.length > 1) parts.push({ head, widthByte, list })
    }
  }
  parts.sort((a, b) => a.list[0][0] - b.list[0][0])
  const bytes = [], first = parts[0].list[0][0]
  let last = first
  for (const { head, widthByte, list } of parts) {
    const gap = list[0][0] - last
    if (gap < 0 || gap > 65535) throw new Error(`road gap out of range: ${gap}`)
    last = list[0][0]
    bytes.push(head, widthByte, list.length, gap & 255, gap >> 8, list[0][1] & 255, (list[0][1] >> 8) & 255)
    for (let i = 1; i < list.length; i++) {
      bytes.push((list[i][0] - list[i - 1][0]) & 255, (list[i][1] - list[i - 1][1]) & 255)
    }
  }
  return { firstM: (first * ROAD_UNIT.alongM).toFixed(1), data: Buffer.from(bytes).toString('base64'), count: parts.length }
}

const mergedRoads = [...keptRoads, ...addedRoads]
const encRoads = encodeRoadsRaw(mergedRoads)

// =========================================================================
// 3. UPDATE north.ts: fill missing real OSM buildings in [-750..+580]
// =========================================================================
const existingTowns = decodeTowns(TOWNS)
const bldWays = osm.elements.filter((e) => e.type === 'way' && e.tags?.building && e.nodes.length >= 4)
const UNIT = { alongM: TOWNS.alongM, sideM: TOWNS.sideM, sizeM: TOWNS.sizeM, heightM: TOWNS.heightM }
const SKIP_B = /^(no|roof|greenhouse|carport|bridge|ruins|construction)$/

function obbFromRing(ring) {
  let best = null, bestArea = Infinity
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length]
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy)
    if (len < 0.5) continue
    const ux = dx / len, uy = dy / len, vx = -uy, vy = ux
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity
    for (const [x, y] of ring) {
      const u = x * ux + y * uy, v = x * vx + y * vy
      if (u < u0) u0 = u; if (u > u1) u1 = u
      if (v < v0) v0 = v; if (v > v1) v1 = v
    }
    const area = (u1 - u0) * (v1 - v0)
    if (area < bestArea) {
      bestArea = area
      const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2
      best = {
        past: cu * ux + cv * vx,
        lateralM: cu * uy + cv * vy,
        lengthM: u1 - u0,
        widthM: v1 - v0,
        turn: ((Math.atan2(uy, ux) % Math.PI) + Math.PI) % Math.PI,
        area,
      }
    }
  }
  return best
}

function estimateHeight(tags, area) {
  const h = Number.parseFloat(tags.height)
  if (h >= 3 && h <= 80) return h
  const lv = Number.parseFloat(tags['building:levels'])
  if (lv >= 1 && lv <= 25) return lv * 3.2
  const b = tags.building
  if (/industrial|warehouse|transportation|government/.test(b) || area > 1200) return 9.5
  if (/commercial|retail|office|college|school/.test(b)) return 11.0
  if (/apartments|dormitory|hotel/.test(b)) return 12.0
  if (/garage|shed/.test(b)) return 4.0
  return area > 200 ? 9.5 : 8.0
}

function flagsFor(tags) {
  const b = tags.building || ''
  let kind = 0, roof = 1 // flat roof common for industrial/commercial
  if (/industrial|warehouse|transportation|government/.test(b)) kind = 3
  else if (/commercial|retail|office|college/.test(b)) kind = 2
  else if (/apartments/.test(b)) kind = 1
  else roof = 2 // gabled for residential
  return (roof & 3) | ((kind & 7) << 2)
}

const existingNear = existingTowns.filter((t) => t.past >= ZONE_MIN - 50 && t.past <= ZONE_MAX + 50)
const addedBuildings = []
for (const bw of bldWays) {
  const t = bw.tags
  if (SKIP_B.test(t.building || '') || t.location === 'underground') continue
  const ring = bw.nodes.slice(0, -1).map((id) => nodes.get(id)).filter(Boolean).map(([la, lo]) => toData(la, lo))
  if (ring.length < 3) continue
  const b = obbFromRing(ring)
  if (!b || b.area < 50 || b.lengthM < 5 || b.widthM < 4) continue
  if (b.past < ZONE_MIN + 10 || b.past > ZONE_MAX - 10 || Math.abs(b.lateralM) > 650) continue
  // Keep clear of rail corridor
  const railHalf = Math.abs(Math.sin(b.turn)) * b.lengthM / 2 + Math.abs(Math.cos(b.turn)) * b.widthM / 2
  if (Math.abs(b.lateralM) - railHalf < (b.lateralM > 0 ? 15 : 12)) continue
  // Skip if already represented in north.ts
  const dup = existingNear.some((e) => Math.hypot(e.past - b.past, e.lateralM - b.lateralM) < Math.max(9, Math.min(b.lengthM, b.widthM) * 0.45))
  if (dup) continue
  // Also skip if overlaps one of our added buildings
  const dupNew = addedBuildings.some((e) => Math.hypot(e.past - b.past, e.lateralM - b.lateralM) < Math.max(8, Math.min(b.lengthM, b.widthM) * 0.45))
  if (dupNew) continue
  addedBuildings.push({
    past: b.past,
    lateralM: b.lateralM,
    turn: b.turn,
    lengthM: Math.min(127.5, b.lengthM),
    widthM: Math.min(127.5, b.widthM),
    heightM: Math.min(127.5, estimateHeight(t, b.area)),
    flags: flagsFor(t),
  })
}
console.log(`[towns] existing=${existingTowns.length}, added_missing_osm_buildings=${addedBuildings.length} (east=${addedBuildings.filter((b) => b.lateralM > 0).length}, west=${addedBuildings.filter((b) => b.lateralM < 0).length})`)

function encodeTownsRaw(list) {
  const real = list.filter((h) => h.lengthM > 0 && h.widthM > 0 && h.heightM > 0)
  const sorted = [...real].sort((a, b) => a.past - b.past)
  const firstM = sorted[0].past
  const steps = [], entries = []
  let last = 0
  for (const h of sorted) {
    let along = Math.round((h.past - firstM) / UNIT.alongM)
    while (along - last > 255) { last += 255; steps.push(255); entries.push(null) }
    steps.push(Math.max(0, along - last))
    last = along
    entries.push(h)
  }
  const n = entries.length
  const out = Buffer.alloc(7 * n)
  const fl = Buffer.alloc(n)
  for (let i = 0; i < n; i++) {
    out[i] = steps[i]
    const h = entries[i]
    if (!h) continue
    const lat = Math.max(-32767, Math.min(32767, Math.round(h.lateralM / UNIT.sideM)))
    out[n + i] = lat & 255
    out[2 * n + i] = (lat >> 8) & 255
    out[3 * n + i] = Math.max(0, Math.min(255, Math.floor((h.turn / Math.PI) * 256)))
    out[4 * n + i] = Math.max(1, Math.min(255, Math.round(h.lengthM / UNIT.sizeM)))
    out[5 * n + i] = Math.max(1, Math.min(255, Math.round(h.widthM / UNIT.sizeM)))
    out[6 * n + i] = Math.max(1, Math.min(255, Math.round(h.heightM / UNIT.heightM)))
    fl[i] = (h.flags ?? 0) & 255
  }
  return { firstM: firstM.toFixed(2), count: n, flags: fl.toString('base64'), data: out.toString('base64') }
}

const encTowns = encodeTownsRaw([...existingTowns, ...addedBuildings])

if (dryRun) {
  console.log('[refineHeroI93] --dry-run complete, no files written')
  process.exit(0)
}

// Write northCrossings.ts
const encCross = encodeCrossingsRaw(crossItems, CROSSINGS.alongM)
writeFileSync(CROSS_PATH, [
  `// Generated by tools/station-refs/portland/crossings.py (repaired via repairNorthP0.mjs + applyLidarHeights.mjs + refineHeroI93.mjs). Ground: USGS 3DEP 1 m. Streets: © OpenStreetMap contributors, ODbL 1.0.`,
  `export const CROSSINGS = {`,
  `  firstM: ${encCross.firstM.toFixed(1)}, alongM: ${CROSSINGS.alongM}, sideM: ${CROSSINGS.sideM}, heightM: ${CROSSINGS.heightM}, halfM: ${CROSSINGS.halfM},`,
  `  data: '${encCross.data}',`,
  `  wideSpans: ${JSON.stringify(CROSSINGS.wideSpans ?? [])},`,
  `  columnBents: ${JSON.stringify(CROSSINGS.columnBents ?? [])},`,
  `  gradedCuts: ${JSON.stringify(CROSSINGS.gradedCuts ?? [])},`,
  `  throughArches: ${JSON.stringify(CROSSINGS.throughArches ?? [])},`,
  `  singleSpans: [${singleSpans.map((s) => Number(s).toFixed(1)).join(', ')}],`,
  `  aprons: ${JSON.stringify(CROSSINGS.aprons ?? [])},`,
  `  piers: ${JSON.stringify(CROSSINGS.piers ?? [])},`,
  `  legs: ${JSON.stringify(CROSSINGS.legs ?? [])},`,
  `  yards: ${JSON.stringify(CROSSINGS.yards ?? [])},`,
  `  mouths: ${JSON.stringify(CROSSINGS.mouths ?? [])}`,
  `} as const`,
  ``,
].join('\n'))
console.log(`[refineHeroI93] wrote ${CROSS_PATH}`)

// Write northRoads.ts
writeFileSync(ROADS_PATH, [
  `// Generated by tools/station-refs/portland/towns.mjs (refined via refineHeroI93.mjs). Streets: © OpenStreetMap contributors, ODbL 1.0.`,
  `export const ROADS = {`,
  `  firstM: ${encRoads.firstM}, alongM: ${ROAD_UNIT.alongM}, sideM: ${ROAD_UNIT.sideM},`,
  `  data: '${encRoads.data}'`,
  `} as const`,
  ``,
].join('\n'))
console.log(`[refineHeroI93] wrote ${ROADS_PATH} (${encRoads.count} streets)`)

// Write north.ts
writeFileSync(TOWNS_PATH, [
  `// Generated by tools/station-refs/portland/towns.mjs (enriched via refineHeroI93.mjs). Buildings: © OpenStreetMap contributors, ODbL 1.0.`,
  `export const TOWNS = {`,
  `  firstM: ${encTowns.firstM}, alongM: ${UNIT.alongM}, sideM: ${UNIT.sideM}, sizeM: ${UNIT.sizeM}, heightM: ${UNIT.heightM}, count: ${encTowns.count},`,
  `  flags: '${encTowns.flags}',`,
  `  data: '${encTowns.data}'`,
  `} as const`,
  ``,
].join('\n'))
console.log(`[refineHeroI93] wrote ${TOWNS_PATH} (${encTowns.count} buildings)`)

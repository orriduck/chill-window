// Runtime station kit: the subset of osm/<id>.json and osm/<id>.massing.json.gz the scene draws, packed
// small. Written to public/stations/<id>.json and fetched only when the train nears the station.
// Format (v1), all positions in the track-local frame [along, left]:
//   a: ring A buildings  [heightDm, roof, colour (0xRRGGBB or -1), material, kind, x0, y0, x1, y1, ...] decimetres
//   b: ring B massing    [heightDm, x0, y0, ...] metres (Douglas-Peucker to RING_B_SIMPLIFY_M)
//   c: ring C tiles seen from the track [along, left, footprintM2, meanHdm, p90Hdm, maxHdm, count] (tile centre, metres)
//   d: ring D and far landmarks [along, left, heightM, footprintM2]
//   station: station building {h, pts (decimetres), parts?: [[heightDm, minHeightDm, roof, x0, y0, ...]]}; canopies: [heightDm, x0, y0, ...] decimetres
//   platforms: OSM platforms within 350 m [surfaceCode, covered (0|1), ref, x0, y0, ...] decimetres
//   roads: [class, flags, halfWidthDm, x0, y0, ...] decimetres (v2; legacy v1 was [class, bridge (0|1), x0, y0, ...])
//          flags: bit 0 = bridge, bit 1 = oneway, bits 2..4 = signed 3-bit layer [-4..3]
//   bf: ring B far blocks [heightDm, x0, y0, ...] metres: touching buildings merged into one hull, towers kept apart
//   bt: built-up 250 m tiles 2-5 km out [i, j, footprintPct] (tile i along, j left; trees thin with cover)
//   water: water areas [[outer x0, y0, ...], [hole x0, y0, ...], ...] decimetres
//   green: parks, woods and cemeteries [x0, y0, ...] decimetres (outer ring); trees may stand there inside the city
//   trees: street and park trees within STREET_TREE_RADIUS_M, and those beside the tracks as far as the source goes [x0, y0, x1, y1, ...] decimetres
//   rails: OSM railway tracks (not tram, not disused) [x0, y0, ...] decimetres
//   railMouths: ends of rails rows [row, 0 first or 1 last point] where the track goes into a tunnel
//   railDecks: rails rows on a long railway bridge [row, m to the nearest abutment from its first and its last point, then per abutment x, y in decimetres and its share of the ground level at the two points in 1/1000]
//   decks: outlines of wide road bridges from osm/<id>.decks.json [x0, y0, ...] decimetres
//   stays: cable-stayed bridge from the same file {aboveM, cables per side, reachM, towers [x0, y0, ...] decimetres}
//   railUse: per rails row 0 running line, 1 yard or siding (trains may stand there), 2 crossover or spur
//   railM: radius (m) to which the tracks beside the real line go on past the city disk
//   tram: OSM tram lines outside tunnels, from streets/<id>.json [x0, y0, ...] decimetres
//   pal: facade palette measured from reference photos (palettes/<id>.json) [0xRRGGBB, share per mille, ...]
//   lc: OSM land cover 0-10 km {cellM, n, rle} (outer.mjs landCoverGrid); the forest grows only on wooded cells
//   signals: OSM traffic signal nodes from streets/<id>.json [x0, y0, x1, y1, ...] decimetres
//   e: corridor massing 2-10 km along the real line (osm/<id>.corridor.json.gz) [heightDm, x0, y0, ...] metres
//   ef: corridor far blocks, merged like bf [heightDm, x0, y0, ...] metres
//   ct: corridor 250 m tiles [i, j, footprintPct]; corridor roads, water and green join roads, water and green
//   rM: radius (m) to which roads, water and city ground are drawn (2 km without a corridor)
import { toledoKit } from './toledo.mjs'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { deckFields } from './decks.mjs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { expectedWidthM } from '../../../scripts/lib/roadMetrics.mjs'
import { makeFrame } from './geo.mjs'
import { districtIds, buildDistrict } from './districts.mjs'
import { joinFrontages } from './streetEvidence.mjs'

export const KIT_VERSION = 1
export const KIT_ROAD_FLAG_BRIDGE = 1
export const KIT_ROAD_FLAG_ONEWAY = 2
const ROAD_HALF_WIDTH_MIN_DM = 10
const ROAD_HALF_WIDTH_MAX_DM = 160
const STREET_MATCH_CELL_M = 20
const STREET_SURFACE_MATCH_M = 8
const STREET_SUBSURFACE_MATCH_M = 2.5
const DEG_TO_RAD = Math.PI / 180

/** True when a road way is underground or covered under a building and must be excluded from surface roads. */
export function isSubsurfaceRoad(r) {
  if (r.tunnel && r.tunnel !== 'no') return true
  if (r.covered === 'yes') return true
  if (r.layer !== undefined && r.layer !== null && r.layer !== '') {
    const layer = Number(r.layer)
    if (Number.isFinite(layer) && layer < 0) return true
  }
  return false
}

/** Encodes road flags: bit 0 = bridge, bit 1 = oneway, bits 2..4 = two's-complement signed 3-bit layer [-4..3]. */
export function encodeRoadFlags({ bridge = false, oneway = false, layer = 0 } = {}) {
  const clamped = Math.max(-4, Math.min(3, Math.round(Number(layer) || 0)))
  return (bridge ? KIT_ROAD_FLAG_BRIDGE : 0) | (oneway ? KIT_ROAD_FLAG_ONEWAY : 0) | ((clamped & 7) << 2)
}

function parseLeadingNum(v) {
  if (typeof v === 'number') return Number.isFinite(v) && v > 0 ? v : null
  const m = /^\s*([\d.]+)/.exec(String(v ?? ''))
  if (!m) return null
  const n = Number(m[1])
  return Number.isFinite(n) && n > 0 ? n : null
}

/** Half carriageway width in decimetres using `roadMetrics.expectedWidthM()` (clamped to 1.0–16.0 m half). */
export function roadHalfWidthDm(cls, { width = null, lanes = null, oneway = 0 } = {}) {
  const w = expectedWidthM({ cls, width: width > 0 ? width : null, lanes: lanes > 0 ? lanes : null, oneway: oneway ? 1 : 0 })
  return Math.max(ROAD_HALF_WIDTH_MIN_DM, Math.min(ROAD_HALF_WIDTH_MAX_DM, Math.round((w / 2) * 10)))
}

function makeStreetFrameConverter(osmFrame, streetFrame) {
  for (const [name, frame] of [['OSM', osmFrame], ['streets', streetFrame]]) {
    if (!Array.isArray(frame?.origin) || frame.origin.length !== 2 ||
      !frame.origin.every(Number.isFinite) || Math.abs(frame.origin[0]) >= 90 || Math.abs(frame.origin[1]) > 180 ||
      !Number.isFinite(frame.travelBearingDeg) ||
      (frame.local !== undefined && (typeof frame.local !== 'string' || !frame.local.startsWith('[along, left] metres')))) {
      throw new Error(`Cannot build kit: missing or incompatible ${name} frame`)
    }
  }
  const sameFrame =
    osmFrame.origin[0] === streetFrame.origin[0] &&
    osmFrame.origin[1] === streetFrame.origin[1] &&
    osmFrame.travelBearingDeg === streetFrame.travelBearingDeg
  const sf = sameFrame ? null : makeFrame(streetFrame.origin[0], streetFrame.origin[1], streetFrame.travelBearingDeg)
  const of = sameFrame ? null : makeFrame(osmFrame.origin[0], osmFrame.origin[1], osmFrame.travelBearingDeg)
  const sfe = sameFrame ? 0 : Math.sin(streetFrame.travelBearingDeg * DEG_TO_RAD)
  const sfn = sameFrame ? 0 : Math.cos(streetFrame.travelBearingDeg * DEG_TO_RAD)
  return (sa, sl) => {
    if (sameFrame) return [sa, sl]
    const e = sa * sfe - sl * sfn
    const n = sa * sfn + sl * sfe
    const [lat, lon] = sf.fromEN(e, n)
    return of.toTrack(lat, lon)
  }
}

function buildStreetMetaLookup(streets, toOsmTrack) {
  if (!streets?.ways?.length || !streets?.classes?.length) return null

  const indexGrid = (grid, list, item) => {
    const idx = list.length
    list.push(item)
    const pts = item.pts
    for (let i = 0; i + 1 < pts.length; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1]
      const gx0 = Math.floor(Math.min(x0, x1) / STREET_MATCH_CELL_M)
      const gx1 = Math.floor(Math.max(x0, x1) / STREET_MATCH_CELL_M)
      const gy0 = Math.floor(Math.min(y0, y1) / STREET_MATCH_CELL_M)
      const gy1 = Math.floor(Math.max(y0, y1) / STREET_MATCH_CELL_M)
      for (let gx = gx0; gx <= gx1; gx++) {
        for (let gy = gy0; gy <= gy1; gy++) {
          const k = `${gx},${gy}`
          let bucket = grid.get(k)
          if (!bucket) grid.set(k, (bucket = []))
          bucket.push([idx, i])
        }
      }
    }
  }

  const surfaceList = []
  const surfaceGrid = new Map()
  const subsurfaceList = []
  const subsurfaceGrid = new Map()
  for (const w of streets.ways) {
    const [, clsIdx, lanes, widthDm, oneway, , flags, layer, ...flat] = w
    const pts = []
    for (let i = 0; i + 1 < flat.length; i += 2) pts.push(toOsmTrack(flat[i] / 10, flat[i + 1] / 10))
    if (pts.length < 2) continue
    const item = {
      cls: streets.classes[clsIdx],
      lanes: lanes > 0 ? lanes : null,
      width: widthDm > 0 ? widthDm / 10 : null,
      oneway: oneway ? 1 : 0,
      bridge: Boolean(flags & 1),
      tunnel: Boolean(flags & 2),
      layer: Number(layer) || 0,
      pts
    }
    if (item.tunnel || item.layer < 0) indexGrid(subsurfaceGrid, subsurfaceList, item)
    else indexGrid(surfaceGrid, surfaceList, item)
  }

  const nearest = (grid, list, cls, a, l, maxD) => {
    const ca = Math.floor(a / STREET_MATCH_CELL_M)
    const cl = Math.floor(l / STREET_MATCH_CELL_M)
    let best = null
    let bestD = maxD
    for (let da = -1; da <= 1; da++) {
      for (let dl = -1; dl <= 1; dl++) {
        const bucket = grid.get(`${ca + da},${cl + dl}`)
        if (!bucket) continue
        for (const [si, pi] of bucket) {
          const s = list[si]
          if (s.cls !== cls) continue
          const [x0, y0] = s.pts[pi], [x1, y1] = s.pts[pi + 1]
          const d = segDist(a, l, x0, y0, x1, y1)
          if (d < bestD) {
            bestD = d
            best = s
          }
        }
      }
    }
    return best
  }

  return (r) => {
    const pts = r.local
    const mid = pts[Math.floor(pts.length / 2)]
    const hit = nearest(surfaceGrid, surfaceList, r.cls, mid[0], mid[1], STREET_SURFACE_MATCH_M)
    if (hit) return hit
    const sub = nearest(subsurfaceGrid, subsurfaceList, r.cls, mid[0], mid[1], STREET_SUBSURFACE_MATCH_M)
    return sub ?? null
  }
}
export const ROOF_CODES = ['flat', 'gabled', 'hipped', 'quadruple_saltbox', 'mansard', 'gambrel', 'skillion', 'pyramidal', 'dome', 'round', 'onion', 'half-hipped']
export const MATERIAL_CODES = ['', 'plaster', 'brick', 'concrete', 'stone', 'sandstone', 'glass', 'mirror', 'metal', 'wood', 'timber_framing']
export const KIND_CODES = ['', 'commercial', 'office', 'retail', 'apartments', 'residential', 'house', 'church', 'school', 'hotel', 'train_station', 'roof', 'kiosk', 'industrial', 'public', 'civic', 'university', 'hospital', 'museum']
export const ROAD_CODES = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'pedestrian', 'service', 'busway']
export const PLATFORM_SURFACE_CODES = ['', 'asphalt', 'paved', 'paving_stones', 'concrete', 'wood', 'gravel', 'cobblestone', 'stone', 'sett']
export const GREEN_CLASS_CODES = ['park', 'pitch', 'playground']
const PLATFORM_RADIUS_M = 350

/**
 * Auto-compute `gardenCover` from `osm.summary.landuseMixPct.residential` for residential/suburban towns
 * (`residential >= 20%` and `buildingCoverPct < 24%`), preserving dense city cores (e.g. `boston-south`, `zurich-hb`)
 * and explicit hand-tuned overrides via `keepAdded()`.
 */
export function computeGardenCover(summary) {
  const resPct = Number(summary?.landuseMixPct?.residential ?? 0)
  const bldCovPct = Number(summary?.buildingCoverPct ?? 0)
  if (!Number.isFinite(resPct) || resPct < 20) return undefined
  if (Number.isFinite(bldCovPct) && bldCovPct >= 24) return undefined
  const raw = 0.16 + (resPct / 100) * 0.24
  return Math.round(Math.min(0.28, Math.max(0.18, raw)) * 100) / 100
}

const NAMED_COLOURS = {
  white: 0xf2f0ea, grey: 0x9a9a96, gray: 0x9a9a96, lightgrey: 0xc4c3bf, darkgrey: 0x5f605e, beige: 0xd9cdb0, cream: 0xeee3c8,
  brown: 0x8a6448, red: 0xa8463a, yellow: 0xe0c878, black: 0x2c2c2c, blue: 0x6a7f9a, green: 0x6f8a62, sandstone: 0xc9b48a, orange: 0xd08848
}

function colourCode(v) {
  if (!v) return -1
  const s = String(v).trim().toLowerCase()
  if (/^#[0-9a-f]{6}$/.test(s)) return parseInt(s.slice(1), 16)
  if (/^#[0-9a-f]{3}$/.test(s)) return parseInt(s.slice(1).split('').map((c) => c + c).join(''), 16)
  return NAMED_COLOURS[s] ?? -1
}

const code = (list, v) => Math.max(0, list.indexOf(v ?? ''))
const dm = (v) => Math.round(v * 10)

function ringPts(ring, scale) {
  const pts = ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? ring.slice(0, -1) : ring
  const out = []
  for (const [x, y] of pts) out.push(scale(x), scale(y))
  return out
}

const ringArea = (r) => Math.abs(r.reduce((t, [x, y], i) => { const [u, v] = r[(i + 1) % r.length]; return t + x * v - u * y }, 0)) / 2

/** The rings of one mapped water as areas [outer, ...islands]. A river has many outer rings, and an island can touch its bank: one corner decides nothing. */
export function waterAreas(rings) {
  const areas = []
  for (const r of rings.filter((ring) => ring.length >= 3).map((ring) => [ringArea(ring), ring]).sort((x, y) => y[0] - x[0]).map(([, ring]) => ring)) {
    const within = (ring) => r.filter(([x, y], i) => { const [u, v] = r[(i + 1) % r.length]; return pointInRing([(x + u) / 2, (y + v) / 2], ring) }).length > r.length / 2
    const home = areas.findLast(([outer, ...islands]) => within(outer) && !islands.some(within))
    if (home) home.push(r)
    else areas.push([r])
  }
  return areas
}

function pointInRing([x, y], ring) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

function roadCode(cls) {
  const base = String(cls).replace(/_link$/, '')
  const i = ROAD_CODES.indexOf(base)
  return i >= 0 ? i : ROAD_CODES.indexOf('unclassified')
}

export const RING_B_SIMPLIFY_M = 4

function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay
  const l2 = dx * dx + dy * dy
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0
  return Math.hypot(px - ax - t * dx, py - ay - t * dy)
}

function dpOpen(pts, i0, i1, tol, keep) {
  let worst = -1, at = -1
  for (let i = i0 + 1; i < i1; i++) {
    const d = segDist(pts[i * 2], pts[i * 2 + 1], pts[i0 * 2], pts[i0 * 2 + 1], pts[i1 * 2], pts[i1 * 2 + 1])
    if (d > worst) { worst = d; at = i }
  }
  if (worst > tol) {
    keep[at] = 1
    dpOpen(pts, i0, at, tol, keep)
    dpOpen(pts, at, i1, tol, keep)
  }
}

export function simplifyRing(pts, tol) {
  const n = pts.length / 2
  if (n <= 4) return pts
  let far = 0, best = -1
  for (let i = 1; i < n; i++) {
    const d = Math.hypot(pts[i * 2] - pts[0], pts[i * 2 + 1] - pts[1])
    if (d > best) { best = d; far = i }
  }
  const loop = [...pts, pts[0], pts[1]]
  const keep = new Uint8Array(n + 1)
  keep[0] = keep[far] = keep[n] = 1
  dpOpen(loop, 0, far, tol, keep)
  dpOpen(loop, far, n, tol, keep)
  const out = []
  for (let i = 0; i < n; i++) if (keep[i]) out.push(pts[i * 2], pts[i * 2 + 1])
  const corners = new Set()
  for (let i = 0; i < out.length; i += 2) corners.add(`${out[i]},${out[i + 1]}`)
  return corners.size >= 3 ? out : pts
}

const BUILT_TILE_MIN_PCT = 4
const CORRIDOR_TILE_M = 250
const STREET_TREE_RADIUS_M = 1200
/** Farther out the passenger still sees every tree that stands this close to a track. */
const LINE_TREE_M = 60
const FAR_JOIN_M = 2
const FAR_MAX_SPAN_M = 220
const FAR_MAX_HULL_RATIO = 2.2
const FAR_TOWER_RATIO = 1.6
const FAR_GRID_M = 80

function hull(points) {
  const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  if (pts.length < 3) return pts
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const lower = []
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop()
    lower.push(p)
  }
  const upper = []
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i]
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop()
    upper.push(p)
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1))
}

function polyArea(pts) {
  let a = 0
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i]
    const [x1, y1] = pts[(i + 1) % pts.length]
    a += x0 * y1 - x1 * y0
  }
  return Math.abs(a) / 2
}

/** Far blocks for ring B: union of buildings that share a vertex cell, as one convex hull at the area-weighted height. */
export function buildFarBlocks(bRows) {
  const items = bRows.map((row) => {
    const pts = []
    for (let i = 1; i + 1 < row.length; i += 2) pts.push([row[i], row[i + 1]])
    return { h: row[0] / 10, pts, area: polyArea(pts) }
  })
  const parent = items.map((_, i) => i)
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])))
  const cells = new Map()
  items.forEach((it, i) => {
    for (const [x, y] of it.pts) {
      const cx = Math.floor(x / FAR_JOIN_M), cy = Math.floor(y / FAR_JOIN_M)
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        const k = `${cx + dx},${cy + dy}`
        const j = cells.get(k)
        if (j === undefined) { if (dx === 0 && dy === 0) cells.set(k, i) }
        else parent[find(i)] = find(j)
      }
    }
  })
  const groups = new Map()
  items.forEach((it, i) => {
    const r = find(i)
    if (!groups.has(r)) groups.set(r, [])
    groups.get(r).push(it)
  })
  const out = []
  const emit = (members) => {
    const area = members.reduce((s, m) => s + m.area, 0)
    const h = members.reduce((s, m) => s + m.h * m.area, 0) / Math.max(1e-6, area)
    const hl = simplifyRing(hull(members.flatMap((m) => m.pts)).flat(), RING_B_SIMPLIFY_M * 1.5)
    if (hl.length >= 6) out.push([Math.round(h * 10), ...hl.map((v) => Math.round(v))])
  }
  for (const members of groups.values()) {
    const area = members.reduce((s, m) => s + m.area, 0)
    const mean = members.reduce((s, m) => s + m.h * m.area, 0) / Math.max(1e-6, area)
    const towers = members.filter((m) => m.h > mean * FAR_TOWER_RATIO && members.length > 1)
    const rest = members.filter((m) => !towers.includes(m))
    for (const t of towers) emit([t])
    if (rest.length === 0) continue
    const all = rest.flatMap((m) => m.pts)
    const xs = all.map((p) => p[0]), ys = all.map((p) => p[1])
    const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))
    const restArea = rest.reduce((s, m) => s + m.area, 0)
    if (span <= FAR_MAX_SPAN_M && polyArea(hull(all)) <= restArea * FAR_MAX_HULL_RATIO) {
      emit(rest)
      continue
    }
    const byCell = new Map()
    for (const m of rest) {
      const c = m.pts.reduce((a, p) => [a[0] + p[0] / m.pts.length, a[1] + p[1] / m.pts.length], [0, 0])
      const k = `${Math.floor(c[0] / FAR_GRID_M)},${Math.floor(c[1] / FAR_GRID_M)}`
      if (!byCell.has(k)) byCell.set(k, [])
      byCell.get(k).push(m)
    }
    for (const cellMembers of byCell.values()) {
      const cellArea = cellMembers.reduce((s, m) => s + m.area, 0)
      if (polyArea(hull(cellMembers.flatMap((m) => m.pts))) <= cellArea * FAR_MAX_HULL_RATIO) emit(cellMembers)
      else for (const m of cellMembers) emit([m])
    }
  }
  return out
}

export function buildKit(osm, massing, streets = null, palette = null, corridor = null) {
  const hasStreetGeometry = streets?.signals?.length || streets?.tram?.length || (streets?.ways?.length && streets?.classes?.length)
  const toOsmTrack = hasStreetGeometry ? makeStreetFrameConverter(osm.frame, streets.frame) : null
  const toOsmDm = (a, l) => toOsmTrack(a / 10, l / 10).map(dm)
  const signals = (streets?.signals ?? []).flatMap(([a, l]) => toOsmDm(a, l))
  const tram = (streets?.tram ?? []).map((line) => {
    const pts = []
    for (let i = 0; i < line.length; i += 2) pts.push(...toOsmDm(line[i], line[i + 1]))
    return pts
  })
  const a = []
  for (const b of osm.buildings ?? []) {
    if (b.b === 'roof' || b.b === 'no') continue
    const outer = b.local?.[0]
    if (!outer || outer.length < 4) continue
    const h = b.h ?? b.hEst ?? 8
    a.push([dm(h), code(ROOF_CODES, b.rs), colourCode(b.bc), code(MATERIAL_CODES, b.bm), code(KIND_CODES, b.b), ...ringPts(outer, dm)])
  }
  const bRows = []
  for (const row of massing?.rows ?? []) {
    const [h, , ...pts] = row
    if (pts.length < 6) continue
    bRows.push([dm(h), ...simplifyRing(pts, RING_B_SIMPLIFY_M)])
  }
  const tiles = osm.rings?.farTiles
  const c = []
  if (tiles) {
    const half = tiles.tileM / 2
    for (const [i, j, count, foot, meanH, p90H, maxH, seen] of tiles.rows) {
      if (!seen) continue
      c.push([i * tiles.tileM + half, j * tiles.tileM + half, Math.round(foot), dm(meanH), dm(p90H), dm(maxH), count])
    }
  }
  const bt = []
  if (tiles) {
    const area = tiles.tileM * tiles.tileM
    for (const [i, j, , foot] of tiles.rows) {
      const pct = Math.round((foot / area) * 100)
      if (pct >= BUILT_TILE_MIN_PCT) bt.push([i, j, pct])
    }
  }
  const d = []
  const seenIds = new Set()
  const pushD = (x) => {
    const h = x.h ?? x.hEst
    if (!h || !x.c || seenIds.has(x.id)) return
    seenIds.add(x.id)
    d.push([Math.round(x.c[0]), Math.round(x.c[1]), Math.round(h), Math.round(x.areaM2 ?? 0)])
  }
  for (const x of osm.rings?.D?.tall ?? []) pushD(x)
  for (const x of osm.rings?.D?.landmarks ?? []) pushD(x)
  for (const x of osm.rings?.farLandmarks ?? []) pushD(x)
  const sb = osm.station?.building
  const parts = (sb?.parts ?? []).filter((p) => p.local?.[0]?.length >= 4).map((p) => [dm(p.h), dm(p.minH ?? 0), code(ROOF_CODES, p.rs), ...ringPts(p.local[0], dm)])
  const station = sb?.local?.[0] ? { h: Number(sb.tags?.height) || sb.hEst || (parts.length ? Math.min(...parts.map((p) => p[0] / 10)) : 20), pts: ringPts(sb.local[0], dm), ...(parts.length ? { parts } : {}), ...(sb.tags?.['roof:shape'] ? { roof: code(ROOF_CODES, sb.tags['roof:shape']) } : {}) } : null
  const canopies = []
  for (const cn of osm.station?.canopies ?? []) {
    const outer = cn.local?.[0]
    if (!outer || outer.length < 4) continue
    canopies.push([dm(Number(cn.h) || 7), ...ringPts(outer, dm)])
  }
  const platforms = []
  for (const pl of osm.station?.platforms ?? []) {
    const pts = pl.form === 'area' ? pl.local?.[0] : pl.local
    if (!pts || pts.length < (pl.form === 'area' ? 4 : 2)) continue
    let sa = 0, sl = 0
    for (const [pa, plf] of pts) { sa += pa; sl += plf }
    if (Math.hypot(sa / pts.length, sl / pts.length) > PLATFORM_RADIUS_M) continue
    platforms.push([code(PLATFORM_SURFACE_CODES, pl.surface), pl.covered === 'yes' ? 1 : 0, pl.ref ?? '', ...ringPts(pts, dm)])
  }
  const corridorWater = new Set((corridor?.water ?? []).map((w) => w.id))
  const hasCorridorCoast = (corridor?.water ?? []).some((w) => String(w.id ?? '').startsWith('coastline/'))
  const osmWater = [
    ...(osm.water ?? []).filter((w) => !corridorWater.has(w.id) && !(hasCorridorCoast && String(w.id ?? '').startsWith('coastline/'))),
    ...(corridor?.water ?? [])
  ]
  const cardGreen = new Set((osm.green ?? []).map((g) => g.id))
  const osmGreen = [...(osm.green ?? []), ...(corridor?.green ?? []).filter((g) => !cardGreen.has(g.id))]
  const streetMeta = buildStreetMetaLookup(streets, toOsmTrack)
  const roads = []
  const pushRoad = (r, isCorridor) => {
    if (!r.local || r.local.length < 2) return
    if (isSubsurfaceRoad(r)) return
    const meta = !isCorridor && streetMeta ? streetMeta(r) : null
    const rawLayer = r.layer !== undefined && r.layer !== null && r.layer !== '' ? Number(r.layer) : NaN
    const layer = Number.isFinite(rawLayer) ? rawLayer : (meta && !meta.tunnel && meta.layer >= 0 ? meta.layer : 0)
    const hasExplicitTags = r.oneway !== undefined || r.lanes !== undefined || r.width !== undefined || r.layer !== undefined
    if (!hasExplicitTags && meta && (meta.tunnel || meta.layer < 0)) return
    const oneway =
      r.oneway !== undefined
        ? r.oneway === 'yes' || r.oneway === '1' || r.oneway === '-1' || r.oneway === 1 || r.oneway === -1 || r.junction === 'roundabout'
        : r.junction === 'roundabout' || Boolean(meta?.oneway)
    const bridge = Boolean((r.bridge && r.bridge !== 'no') || meta?.bridge)
    const width = parseLeadingNum(r.width) ?? meta?.width ?? null
    const lanes = parseLeadingNum(r.lanes) ?? meta?.lanes ?? null
    const flags = encodeRoadFlags({ bridge, oneway, layer })
    const halfDm = roadHalfWidthDm(r.cls, { width, lanes, oneway: oneway ? 1 : 0 })
    roads.push([roadCode(r.cls), flags, halfDm, ...r.local.flatMap(([x, y]) => [dm(x), dm(y)])])
  }
  for (const r of osm.roads ?? []) pushRoad(r, false)
  for (const r of corridor?.roads ?? []) pushRoad(r, true)
  const water = []
  for (const w of osmWater) {
    // The derived coastline duplicates the entire St Lawrence polygon at Tadoussac.
    if (osm.id === 'tadoussac' && corridorWater.has('relation/2427871') && w.id.startsWith('coastline/')) continue
    if (!w.local?.length || !Array.isArray(w.local[0][0])) continue
    for (const rings of waterAreas(w.local)) water.push(rings.map((r) => ringPts(r, dm)))
  }
  const greenEntries = osmGreen.filter((g) => g.local?.[0]?.length >= 3)
  const green = greenEntries.map((g) => ringPts(g.local[0], dm))
  const greenClasses = greenEntries.map((g) => (g.cls === 'pitch' ? 1 : g.cls === 'playground' ? 2 : 0))
  const hasGreenClasses = greenClasses.some((c) => c > 0)
  const parking = (osm.parking ?? []).filter((p) => p.local?.[0]?.length >= 3).map((p) => ringPts(p.local[0], dm))
  const footways = (osm.footways ?? []).filter((fw) => fw.local?.length >= 2).map((fw) => fw.local.flatMap(([x, y]) => [dm(x), dm(y)]))
  const gardenCover = computeGardenCover(osm.summary)
  const rails = []
  for (const r of osm.rails ?? []) {
    if (!isKitRail(r)) continue
    rails.push(r.local.flatMap(([x, y]) => [dm(x), dm(y)]))
  }
  const besideTrack = nearRails(rails, LINE_TREE_M)
  const trees = (osm.trees ?? []).filter(([x, y]) => Math.hypot(x, y) <= STREET_TREE_RADIUS_M || besideTrack(x, y)).flatMap(([x, y]) => [dm(x), dm(y)])
  const e = (corridor?.buildings ?? []).map(([h, ...pts]) => [dm(h), ...simplifyRing(pts, RING_B_SIMPLIFY_M)]).filter((row) => row.length >= 7)
  const ctile = corridor?.params?.tileM ?? CORRIDOR_TILE_M
  const ct = (corridor?.tiles ?? []).map(([i, j, , foot]) => [i, j, Math.round((foot / (ctile * ctile)) * 100)]).filter(([, , pct]) => pct >= BUILT_TILE_MIN_PCT)
  return {
    v: KIT_VERSION,
    id: osm.id,
    name: osm.name,
    attribution: osm.attribution,
    license: osm.license,
    osmDataTimestamp: osm.osmDataTimestamp,
    travelBearingDeg: osm.frame.travelBearingDeg,
    platformSideInGame: osm.frame.platformSideInGame,
    tileM: tiles?.tileM ?? 250,
    station,
    ...(palette?.wall?.length ? { pal: palette.wall.flatMap((w) => [colourCode(w.hex), Math.round(w.share * 1000)]) } : {}),
    canopies,
    ...(platforms.length ? { platforms } : {}),
    a,
    b: bRows,
    bf: buildFarBlocks(bRows),
    bt,
    ...(osm.rings?.D?.cover ? { lc: osm.rings.D.cover } : {}),
    water,
    green,
    ...(hasGreenClasses ? { greenClasses } : {}),
    ...(parking.length ? { parking } : {}),
    ...(footways.length ? { footways } : {}),
    ...(gardenCover !== undefined ? { gardenCover } : {}),
    trees,
    rails,
    tram,
    signals,
    c,
    d,
    roads,
    ...(corridor ? { e, ef: buildFarBlocks(e), ct, rM: corridor.params.lineM } : {}),
    skyline: { far: osm.rings?.skyline?.far ?? [], outer: osm.rings?.skyline?.outer ?? [], terrain: osm.rings?.skyline?.terrain ?? [] }
  }
}

const isKitRail = (r) => r.local?.length >= 2 && (r.kind === 'rail' || r.kind === 'narrow_gauge')

/** Use of each `rails` row, in row order. Hand-built districts carry their own tracks and have none. */
export const railUseOf = (osm) => (osm.rails ?? []).filter(isKitRail).map((r) => (r.service === 'yard' || r.service === 'siding' ? 1 : r.service ? 2 : 0))

/** Ends of `rails` rows that go on in a tunnel: [row, 0 first or 1 last point]. */
export const railMouthsOf = (osm) => (osm.rails ?? []).filter(isKitRail).flatMap((r, i) => (r.mouths ?? []).map((end) => [i, end]))

/** Shorter railway bridges cross a street or a stream and keep the level of the line. */
const RAIL_DECK_MIN_M = 150

/**
 * `rails` rows on long bridges over the rest of the yard, with the way to the abutments through every way of the bridge.
 * An abutment is a node where a bridge way meets a way on the ground, or ends.
 */
export function railDecksOf(osm) {
  const rails = (osm.rails ?? []).filter(isKitRail)
  const key = (p) => p.map((v) => v.toFixed(1)).join()
  const len = (l) => l.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) : 0), 0)
  // The two UP ways cross the Missouri at layer 1. Their approaches
  // share the same ramp and abutment solver as the elevated yard bridges.
  // RTD B/G and N flyovers are layer 1 above the Platte trail and yard access roads.
  const denver = new Set(['way/299077635', 'way/299265842', 'way/598219234', 'way/686444199'])
  const deck = (r) => r.bridge && r.bridge !== 'no' && (Number(r.layer) >= 2 ||
    (osm.id === 'cleveland' && (r.id === 'way/55552327' || r.id === 'way/364393860')) ||
    (osm.id === 'denver-union' && denver.has(r.id)) ||
    (osm.id === 'omaha' && (r.id === 'way/128385036' || r.id === 'way/128385042')))
  const nodes = new Map()
  const node = (p) => nodes.get(key(p)) ?? nodes.set(key(p), { p, ways: [], ground: false }).get(key(p))
  const ways = rails.flatMap((r, row) => (deck(r) ? [{ row, m: len(r.local), ends: [node(r.local[0]), node(r.local.at(-1))] }] : []))
  for (const w of ways) for (const n of w.ends) n.ways.push(w)
  for (const r of rails) if (!deck(r)) for (const p of r.local) if (nodes.has(key(p))) nodes.get(key(p)).ground = true
  // The tagged spans start above live tracks. Follow the approach back to
  // the foot of the ramp, even when it crosses an OSM way boundary.
  const out = [], approach = new Map()
  if (osm.id === 'zurich-hb') {
    // SWISSIMAGE and OSM locate the crossings, not the elevations. At 4%
    // allow 8 m before the Aussersihl yard and 4 m at Kohlendreieck.
    // Metres from the bridge end, then connected ways walking away from it.
    const ramps = [
      [200, 107195602], [200, 107195609], [200, 107195617], [200, 107195620, 107195605],
      [100, 354946078], [100, 192111002]
    ]
    for (const [reach, ...ids] of ramps) {
      let end, foot, left = reach
      for (const id of ids) {
        const row = rails.findIndex((r) => r.id === 'way/' + id)
        const line = rails[row]?.local
        if (!line) throw new Error('Missing Zürich approach ' + id)
        const a = key(line[0]), b = key(line.at(-1))
        end ??= nodes.has(a) ? a : b
        foot ??= nodes.get(end)
        if (!foot || (end !== a && end !== b)) throw new Error('Detached Zürich approach ' + id)
        approach.set(foot, reach)
        const next = left - len(line)
        // A negative distance leaves the ground part of a long way untouched.
        const distances = end === a ? [left, next] : [next, left]
        out.push([row, ...distances.map((v) => Math.round(v * 10) / 10), ...foot.p.map((v) => Math.round(v * 10)), 1000, 1000])
        left = next
        end = end === a ? b : a
      }
    }
  }
  const seen = new Set()
  for (const first of ways) {
    if (seen.has(first)) continue
    const group = [first]
    seen.add(first)
    for (const w of group) for (const n of w.ends) for (const o of n.ways) if (!seen.has(o)) group.push(o) && seen.add(o)
    const own = [...new Set(group.flatMap((w) => w.ends))], feet = own.filter((n) => n.ground || n.ways.length === 1)
    if (group.reduce((s, w) => s + w.m, 0) < RAIL_DECK_MIN_M || !feet.length) continue
    const far = feet.map((foot) => {
      const d = new Map([[foot, 0]])
      for (let i = 0; i < own.length; i++) for (const w of group) for (const [a, b] of [w.ends, [w.ends[1], w.ends[0]]]) if (d.has(a) && d.get(a) + w.m < (d.get(b) ?? Infinity)) d.set(b, d.get(a) + w.m)
      return d
    })
    for (const w of group) {
      const share = w.ends.map((n) => { const v = far.map((d) => 1 / Math.max(0.01, d.get(n)) ** 2), s = v.reduce((x, y) => x + y, 0); return v.map((x) => Math.round((x / s) * 1000)) })
      out.push([w.row, ...w.ends.map((n) => Math.round(Math.min(...far.map((d, i) => d.get(n) + (approach.get(feet[i]) ?? 0))))), ...feet.flatMap((n, i) => (share[0][i] || share[1][i] ? [...n.p.map((v) => Math.round(v * 10)), share[0][i], share[1][i]] : []))])
    }
  }
  return out.sort((a, b) => a[0] - b[0])
}

/** Fields that other tools or a person add to a finished kit: a new run keeps them. */
/** Whether a point (m) lies within `reachM` of one of the tracks (decimetres). */
export function nearRails(rails, reachM) {
  const cells = new Map()
  for (const r of rails)
    for (let k = 0; k + 3 < r.length; k += 2) {
      const [a0, l0, a1, l1] = [r[k], r[k + 1], r[k + 2], r[k + 3]].map((v) => v / 10)
      const n = Math.max(1, Math.ceil(Math.hypot(a1 - a0, l1 - l0) / 10))
      for (let i = 0; i <= n; i++) {
        const a = a0 + ((a1 - a0) * i) / n, l = l0 + ((l1 - l0) * i) / n, key = `${Math.floor(a / reachM)},${Math.floor(l / reachM)}`
        if (!cells.has(key)) cells.set(key, [])
        cells.get(key).push([a, l])
      }
    }
  return (a, l) => {
    const ca = Math.floor(a / reachM), cl = Math.floor(l / reachM)
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [p, q] of cells.get(`${ca + i},${cl + j}`) ?? []) if (Math.hypot(p - a, q - l) <= reachM) return true
    return false
  }
}

export function keepAdded(kit, before) {
  if (before?.gardenCover !== undefined) kit.gardenCover = before.gardenCover
  if (before?.skyline?.mountains && kit.skyline) kit.skyline.mountains = before.skyline.mountains
  if (before?.railGuide) kit.railGuide = before.railGuide
  return kit
}

// Long Pond, OSM relation 5646786. The arrival eases out of the survey
// onto the station tangent. Register the shore to that same bend. Each
// pair is (along, left) in metres, first from the Waterville UTM 19N
// profile in the Jackman stop frame, then from WorldSpline in that frame.
// Simplified to 3 m translation error at 50 m samples from 6.75 to 11 km.
const longPond = [
  [-6557, 1030, -6563, 1030],
  [-6742, 1104, -6750, 1102],
  [-6871, 1181, -6890, 1156],
  [-7340, 1553, -7450, 1371],
  [-7422, 1609, -7544, 1407],
  [-7514, 1646, -7637, 1443],
  [-7662, 1673, -7777, 1496],
  [-7709, 1687, -7824, 1514],
  [-7756, 1705, -7870, 1532],
  [-7799, 1729, -7917, 1550],
  [-7878, 1791, -8010, 1586],
  [-8064, 1957, -8244, 1676],
  [-8127, 2034, -8337, 1712],
  [-8154, 2076, -8384, 1729],
  [-8176, 2121, -8430, 1747],
  [-8196, 2167, -8477, 1765],
  [-8389, 2682, -8991, 1963],
  [-8409, 2727, -9037, 1980],
  [-8434, 2771, -9084, 1998],
  [-8464, 2811, -9131, 2016],
  [-8536, 2879, -9224, 2052],
  [-8578, 2906, -9271, 2070],
  [-8623, 2928, -9317, 2088],
  [-8960, 3017, -9650, 2197],
  [-9060, 3024, -9748, 2218],
  [-9109, 3020, -9797, 2226],
  [-9355, 2978, -10044, 2264],
  [-9455, 2980, -10141, 2286],
  [-9553, 2997, -10238, 2312],
  [-9794, 3061, -10477, 2386],
  [-9893, 3075, -10574, 2411]
]

// On the near bank use the same along-track and perpendicular distances
// as the mapped lakeside houses. A translation alone carries the bank
// through the cottages where the surveyed track turns south. Long Pond
// is on the right of the arriving train all along this bend.
function jackmanShore([along, left]) {
  let distance = Infinity, bank
  for (let i = 1; i < longPond.length; i++) {
    const [a, b, x, y] = longPond[i - 1], [c, d, z, w] = longPond[i]
    const da = c - a, db = d - b
    const t = Math.min(1, Math.max(0, ((along - a) * da + (left - b) * db) / (da * da + db * db)))
    const out = Math.hypot(along - a - t * da, left - b - t * db)
    if (out >= distance) continue
    distance = out
    const dx = z - x, dy = w - y, scale = out / Math.hypot(dx, dy)
    bank = [x + t * dx - scale * dy, y + t * dy + scale * dx]
  }
  // Outside the 400 m settlement belt the normals cross. Over the next
  // 400 m blend back to translation along the rendered tangent (0.383:1)
  // to keep the outer shore a simple polygon.
  if (distance <= 400) return bank
  const axis = (a, l) => -a + 0.383 * l
  const u = axis(along, left)
  let i = 1
  while (i < longPond.length - 1 && axis(...longPond[i]) < u) i++
  const [a, b, x, y] = longPond[i - 1], [c, d, z, w] = longPond[i]
  const t = Math.min(1, Math.max(0, (u - axis(a, b)) / (axis(c, d) - axis(a, b))))
  const outer = [along + (x - a) * (1 - t) + (z - c) * t, left + (y - b) * (1 - t) + (w - d) * t]
  const blend = Math.min(1, (distance - 400) / 400)
  return outer.map((v, k) => bank[k] + (v - bank[k]) * blend)
}

// Preserve the mapped bank in plan but sample its height at least once
// per 6 m terrain row. A single 279 m chord at the rail crossing bridged
// a dip and left daylight between the cut and the back of the bank.
function jackmanBank(ring) {
  return ring.flatMap(([a, l], i) => {
    const [b, m] = ring[(i + 1) % ring.length]
    const n = Math.ceil(Math.hypot(b - a, m - l) / 6)
    return Array.from({ length: n }, (_, k) => [a + (b - a) * k / n, l + (m - l) * k / n])
  })
}

// Woodland boundaries read from USGS Imagery Only in the stop frame.
// Individual trees are estimates. Keep the station, mill and runway open.
const jackmanWoods = [
  [[355, -86], [349, -179], [486, -270], [417, -414], [181, -377], [110, -298], [201, -126]],
  [[136, -75], [71, -227], [-26, -203], [-24, -61]],
  [[-371, -58], [-376, -185], [-743, -132], [-825, -101], [-705, -45]],
  [[-924, -69], [-1104, -188], [-1656, -102], [-1821, -179], [-1784, -51], [-1355, -46]],
  [[45, 45], [-353, 41], [-353, 208], [-151, 198], [56, 142]],
  [[-448, 48], [-964, 43], [-688, 364], [-513, 463]],
  [[-1012, 33], [-1710, 25], [-1577, 356], [-731, 369]],
  [[562, -501], [343, -539], [333, -428], [460, -350], [559, -417]],
  [[728, -170], [530, -192], [504, -63], [644, -48], [739, -82]],
  [[862, 237], [680, 112], [621, 136], [871, 461], [925, 372]],
  [[644, 387], [469, 406], [501, 626], [798, 607]],
  [[176, 463], [-92, 488], [-126, 585], [65, 599]]
]

function jackmanRimTrees(osm, kit) {
  const trees = []
  // Use the final footprints, including infill from the massing survey.
  const polygon = (row, skip) => {
    const ring = []
    for (let i = skip; i < row.length; i += 2) ring.push([row[i] / 10, row[i + 1] / 10])
    ring.push(ring[0])
    return ring
  }
  const keepClear = [
    ...kit.a.map(r => polygon(r, 5)), ...kit.b.map(r => polygon(r, 1)),
    ...(kit.e ?? []).map(r => polygon(r, 1)), ...kit.water.map(r => polygon(r[0], 0))
  ]
  const streets = [...osm.roads, ...osm.rails].map(r => r.local)
  const near = (a, l, line, radius) => line.some(([x, y], i) =>
    i > 0 && segDist(a, l, ...line[i - 1], x, y) < radius)
  let seed = 571
  const random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296)
  for (const ring of jackmanWoods) {
    const along = ring.map(p => p[0]), left = ring.map(p => p[1])
    for (let x = Math.min(...along); x < Math.max(...along); x += 22) {
      for (let y = Math.min(...left); y < Math.max(...left); y += 22) {
        const a = x + 14 * random(), l = y + 14 * random()
        if (Math.abs(l) < 26 || !pointInRing([a, l], ring)) continue
        if (streets.some(line => near(a, l, line, 17))) continue
        if (keepClear.some(r => pointInRing([a, l], r) || near(a, l, r, 10))) continue
        trees.push(dm(a), dm(l))
      }
    }
  }
  return trees
}

// The two tracks and the longer boarding platform need more room than
// the mapped single-track stop. Keep Rue du Quai outside its ballast to
// the south crossing and join the ends of the mapped walks at the porch.
// Compact street rows store [along, left] pairs in decimetres.
function pointeAuPic(kit) {
  for (const row of kit.roads) {
    if (row[3] === -1367 && row[4] === 51) {
      if (row[5] === -1403) {
        // Crossing panels and the two ramps belong to the platform model.
        row.splice(3, 8, -1403,-173, -1360,-205, -1280,-224)
      } else {
        row.splice(3, 8, -1403,145, -1270,144, -410,144, -272,160, -183,199)
      }
    } else if (row.at(-2) === -1367 && row.at(-1) === 51) {
      row.splice(-4,4,-1660,180,-1520,151,-1403,145)
    }
    if (row[3] === 1351 && row[4] === -223) row.splice(3,0,1503,-325)
  }
  // The cape lawn carries one continuous footpath to the wharf, including
  // the walk between the parking aisle, the pavilion apron and the shore.
  const walk = kit.footways.find(row => row[0] === 204 && row[1] === -275)
  if (walk) walk.splice(0,4,204,-338,343,-336)
  // Keep the waterfront access spur, but leave the platform centreline
  // to the running track so it cannot draw a second bed through the ties.
  const main = kit.rails.find(row => row[0] === 537 && row[2] === -1403)
  if (main) main.splice(0,2)
}

// Cleveland's standard-gauge Waterfront Line uses the track graph. The
// mapped flyover ends at the last road, but the grades continue round the
// curve and down to the Shoreway. Keep both ramps in the same deck row so
// the solver sees the full distance to ground on either side of the NS pair.
function waterfrontLine(osm) {
  const tracks = new Map(osm.rails.filter(r => r.kind === 'light_rail' && r.gauge === '1435')
    .map(r => [Number(r.id.slice(4)), { ...r, kind: 'rail' }]))
  const take = id => tracks.get(id).local
  for (const [north, bridge, south] of [[55552357, 55552327, 168254934], [833359627, 364393860, 364393861]]) {
    // Work north to south. The two mapped tracks have opposite directions.
    const reversed = bridge === 364393860
    const approach = take(north), span = take(bridge), descent = take(south)
    if (reversed) {
      approach.reverse()
      span.reverse()
      descent.reverse()
    } else {
      span.push(...take(98640448).slice(1))
      tracks.delete(98640448)
    }
    const start = approach.findIndex(([a]) => a < -860)
    const end = descent.findIndex(([, l]) => l < -205)
    if (start < 1 || end < 1) throw new Error('Check the Waterfront Line ramps against the new survey')
    const [a, l] = descent[end - 1], [b, m] = descent[end]
    const foot = [a + (b - a) * (-205 - l) / (m - l), -205]
    tracks.get(bridge).local = [...approach.slice(start, -1), ...span, ...descent.slice(1, end), foot]
    tracks.get(north).local = approach.slice(0, start + 1)
    tracks.get(south).local = [foot, ...descent.slice(end)]
  }
  osm.rails.push(...tracks.values())
  // The West 3rd deck carries this sidewalk above the yard and port road.
  osm.footways = osm.footways.filter(w => !/^way\/12856056(2[89]|3[0-4])$/.test(w.id))
}

export function writeKit(id, osmDir, outDir) {
  const osm = JSON.parse(readFileSync(join(osmDir, `${id}.json`), 'utf8'))
  if (id === 'cleveland') {
    waterfrontLine(osm)
    // The ordinary 500 m station survey clips the walks under the Shoreway.
    const { footways } = JSON.parse(readFileSync(join(osmDir, 'cleveland.shoreway.json'), 'utf8'))
    const replaced = new Set(footways.map(w => w.id))
    osm.footways = osm.footways.filter(w => !replaced.has(w.id)).concat(footways)
  }
  if (id === 'quebec-city') {
    const source = JSON.parse(readFileSync(join(osmDir, '..', 'rail-network', id + '.json'), 'utf8'))
    osm.rails = source.rails
    osm.railsLineM = 10500
    // Mapped courtyard trees would grow through the enclosed walk to the
    // platform ends. Keep the source intact and clear only the hero footprint.
    const arch = JSON.parse(readFileSync(join(osmDir, '..', 'arch', id + '.arch.json'), 'utf8'))
    osm.trees = (osm.trees ?? []).filter(([a, l]) => !arch.excludeBoxes.some((box) =>
      a >= box.alongMin && a <= box.alongMax && l >= box.leftMin && l <= box.leftMax))
  }
  // The Amtrak pair on the east curve is already drawn by the moving
  // line. Counting it again as yard sidings puts masts between the rails.
  if (id === 'providence') {
    // At the west cut, the 150 m ground grid covers the last switch
    // between tracks 3 and 5 and the end of 7. Stop the visible side
    // rails at the bank without moving the real portals or adding buffers.
    const omitted = new Set(['way/162976174', 'way/562892834', 'way/1022339032', 'way/94666931'])
    osm.rails = osm.rails.filter((r) => !omitted.has(r.id))
    for (const r of osm.rails) {
      if (r.id !== 'way/1022339031' && r.id !== 'way/760608290') continue
      const [[a, l], [b, m]] = r.local
      const edge = -447
      if (!(b < edge && edge < a)) throw new Error('Check the Providence west cut against the new rails')
      r.local[0] = [edge, l + (m - l) * (edge - a) / (b - a)]
      delete r.mouths
    }
  }
  const mPath = join(osmDir, `${id}.massing.json.gz`)
  const massing = existsSync(mPath) ? JSON.parse(gunzipSync(readFileSync(mPath)).toString('utf8')) : null
  const sPath = join(osmDir, '..', 'streets', `${id}.json`)
  const streets = existsSync(sPath) ? JSON.parse(readFileSync(sPath, 'utf8')) : null
  const pPath = join(osmDir, '..', 'palettes', `${id}.json`)
  const palette = existsSync(pPath) ? JSON.parse(readFileSync(pPath, 'utf8')) : null
  const cPath = join(osmDir, `${id}.corridor.json.gz`)
  const corridor = existsSync(cPath) ? JSON.parse(gunzipSync(readFileSync(cPath)).toString('utf8')) : null
  // At Pointe-au-Pic the coastline and the estuary relation cover the same tidal flat.
  if (id === 'la-malbaie' && corridor?.water.some(w => w.id === 'relation/2427871')) {
    corridor.water = corridor.water.filter(w => !w.id.startsWith('coastline/'))
    osm.water = osm.water.filter(w => !w.id.startsWith('coastline/'))
  }
  if (id === 'jackman-me') {
    const pond = corridor?.water.find(w => w.id === 'relation/5646786')
    if (pond) pond.local = pond.local.map(ring => ring.map(jackmanShore))
    const channel = corridor?.water.find(w => w.id === 'relation/2223411')
    if (channel) channel.local = channel.local.map(jackmanBank)
  }
  const kit = districtIds.includes(id) ? buildDistrict(osm, massing, buildKit) : buildKit(osm, massing, streets, palette, corridor)
  if (id === 'toledo') toledoKit(kit, osm)
  if (id === 'la-malbaie') pointeAuPic(kit)
  if (id === 'jackman-me') kit.rimTrees = jackmanRimTrees(osm, kit)
  if (osm.railsOsmTimestamp) kit.railUse = railUseOf(osm)
  const mouths = railMouthsOf(osm)
  if (mouths.length) kit.railMouths = mouths
  const decks = railDecksOf(osm)
  const shapes = join(osmDir, '..', 'road-registration', id + '-road-shapes.json')
  const heights = existsSync(shapes) && JSON.parse(readFileSync(shapes, 'utf8')).railBedCm
  if (heights) (osm.rails ?? []).filter(isKitRail).forEach((rail, row) => {
    const bed = heights[rail.id.replace('way/', '')]
    if (rail.bridge && bed !== undefined) decks.push([row, bed])
  })
  if (decks.length) kit.railDecks = decks
  Object.assign(kit, deckFields(id, osmDir))
  if (osm.railsLineM) kit.railM = osm.railsLineM
  if (id === 'emeril-junction') {
    // Northern Land's Wabush branch shares switch 3728572187 with the player line.
    const branch = osm.rails.filter(isKitRail).findIndex(r => r.id === 'way/369021447')
    if (branch < 0 || kit.rails[branch].slice(-2).some(n => n !== 0)) throw Error('Check the Emeril switch against the source trace')
    kit.railJoins = [[branch, 1]]
  }
  if (id === 'quebec-city') {
    const source = JSON.parse(readFileSync(join(osmDir, '..', 'rail-network', id + '.json'), 'utf8'))
    // The two sets of service drives (OSM 1588848434–38 and 1588848440)
    // terminate in a paved yard. Estimate the aprons from their end nodes
    // and the two garage walls, keeping the track side free of parked cars.
    kit.parking.push(
      [-7795,-2090, -7730,-2280, -7620,-2240, -7638,-2180, -7678,-2104, -7610,-2074, -7600,-2008],
      [-7600,-2190, -7570,-2295, -7370,-2225, -7285,-2100, -7290,-1860, -7500,-1938, -7570,-2026, -7485,-2045, -7450,-2132],
    )
    kit.railMain = osm.rails.filter(isKitRail).flatMap((r, i) => source.mainWays.includes(Number(r.id.slice(4))) ? [i] : [])
    const mainNodes = new Set(source.mainNodes)
    kit.railJoins = osm.rails.filter(isKitRail).flatMap((r,i) => kit.railMain.includes(i) ? [] : [0,1].flatMap(end => mainNodes.has(r.nodes[end ? r.nodes.length-1 : 0]) ? [[i,end]] : []))
  }
  const out = join(outDir, `${id}.json`)
  keepAdded(kit, existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')) : null)
  if (id === 'baie-comeau') {
    // The running line already owns the SOPOR approach through the port bend.
    const branch = new Set(['way/320431825', 'way/612299865', 'way/80394580', 'way/80395415', 'way/320431331'])
    const rails = osm.rails.filter(isKitRail)
    kit.railMain = rails.flatMap((r, i) => branch.has(r.id) ? [i] : [])
    // Round the mill spur's 12° kink between the two 20 m chords. Five
    // samples of the quadratic fillet move the apex 0.3 m and keep both joins.
    const spur = kit.rails[rails.findIndex(r => r.id === 'way/80395152')]
    const apex = spur?.findIndex((a, i) => i % 2 === 0 && a === -3459 && spur[i + 1] === -90)
    if (!(apex > 0)) throw new Error('Check the Baie-Comeau mill spur against the new rails')
    spur.splice(apex, 2, -3492, -123, -3475, -107, -3459, -93, -3442, -79, -3425, -68)
  }
  mkdirSync(outDir, { recursive: true })
  const fronts = join(osmDir, '..', 'frontages', `${id}.json`)
  const body = JSON.stringify(existsSync(fronts) ? joinFrontages(osm, kit, JSON.parse(readFileSync(fronts, 'utf8'))) : kit)
  writeFileSync(out, body + '\n')
  return { id, bytes: body.length + 1, a: kit.a.length, b: kit.b.length, c: kit.c.length, d: kit.d.length, e: kit.e?.length ?? 0, roads: kit.roads.length, canopies: kit.canopies.length }
}

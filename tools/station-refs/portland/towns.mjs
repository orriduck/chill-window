#!/usr/bin/env node
/**
 * The real houses and streets beside the line between Boston and Portland, for LegTowns: src/world/boston/portland/towns/<leg>.ts and <leg>Roads.ts.
 *
 *   node tools/station-refs/portland/towns.mjs --fetch   # cuts the state files of Geofabrik into .cache/portland-towns/ (needs osmium)
 *   node tools/station-refs/portland/towns.mjs           # bakes from that cache
 *
 * A house is a box in line coordinates: metres along the game line, metres right of it, and its turn.
 * A street is a row of points in the same coordinates.
 * The stations draw their own houses and streets, so the towns start where a station ends.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { gzipSync } from 'node:zlib'
import { createServer } from 'vite'

const ROOT = resolve(import.meta.dirname, '../../..')
const CACHE = join(ROOT, '.cache/portland-towns')
const OUT = join(ROOT, 'src/world/boston/portland/towns')
const PIECE_M = 8000, REACH_M = 750
const EARTH_M = 111195
const coastOnly = process.argv.includes('--coast')
const STATES = coastOnly ? ['maine'] : ['massachusetts', 'new-hampshire', 'maine']

const vite = await createServer({ root: ROOT, server: { middlewareMode: true, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } })
const { westMap, northMap, coastMap } = await vite.ssrLoadModule('/src/world/boston/portland/route.ts')
await vite.close()
const legs = coastOnly ? { coast: coastMap } : { west: westMap, north: northMap }

const pieces = Object.entries(legs).flatMap(([leg, line]) => {
  const from = line[0].journey, n = Math.ceil((line.at(-1).journey - from) / PIECE_M)
  return Array.from({ length: n }, (_, i) => ({ leg, i, points: line.filter(p => p.journey >= from + i * PIECE_M - 200 && p.journey <= from + (i + 1) * PIECE_M + 200) }))
})
const file = ({ leg, i }) => join(CACHE, `${leg}-${i}.json`)

if (process.argv.includes('--fetch')) {
  const raw = join(ROOT, '.cache/geofabrik'), osmium = (...args) => execFileSync('osmium', args, { maxBuffer: 2 ** 30 })
  mkdirSync(CACHE, { recursive: true }); mkdirSync(raw, { recursive: true })
  const buildings = []
  for (const state of STATES) {
    const pbf = join(raw, `${state}.osm.pbf`)
    if (!existsSync(pbf)) {
      execFileSync('curl', ['-sfL', '--retry', '5', '-A', 'station-layout-bake/1.0', '-o', `${pbf}.part`, `https://download.geofabrik.de/north-america/us/${state}-latest.osm.pbf`])
      renameSync(`${pbf}.part`, pbf)
    }
    buildings.push(join(raw, `${state}-buildings.osm.pbf`))
    osmium('tags-filter', '-O', '-o', buildings.at(-1), pbf, 'wr/building', 'w/highway')
  }
  const all = join(raw, 'buildings.osm.pbf'), config = join(raw, 'pieces.json')
  osmium('merge', '-O', '-o', all, ...buildings)
  writeFileSync(config, JSON.stringify({ directory: raw, extracts: pieces.map(piece => {
    const lats = piece.points.map(p => p.lat), lons = piece.points.map(p => p.lon), dy = (REACH_M + 50) / EARTH_M, dx = dy / Math.cos(lats[0] * Math.PI / 180)
    return { output: `${piece.leg}-${piece.i}.osm.pbf`, bbox: [Math.min(...lons) - dx, Math.min(...lats) - dy, Math.max(...lons) + dx, Math.max(...lats) + dy] }
  }) }))
  osmium('extract', '-O', '-s', 'smart', '-c', config, all)
  for (const piece of pieces) {
    const lines = osmium('export', '-f', 'geojsonseq', '-x', 'print_record_separator=false', '-a', 'type,id', '--geometry-types=polygon,linestring', join(raw, `${piece.leg}-${piece.i}.osm.pbf`)).toString().split('\n').filter(Boolean)
    const shapes = lines.map(line => JSON.parse(line))
    const roads = shapes.filter(f => f.properties['@type'] === 'way' && f.properties.highway && f.geometry.type === 'LineString').map(({ properties: { '@id': id, highway, bridge, tunnel, oneway, lanes, width, surface, lane_markings, tracktype }, geometry }) => ({ id, highway, bridge, tunnel, oneway, lanes, width, surface, lane_markings, tracktype, points: geometry.coordinates }))
    writeFileSync(file(piece).replace('.json', '.roads.json'), JSON.stringify(roads))
    // A house with a yard inside is a relation on the map: half of the row houses of Boston. Its id is negative here.
    const elements = shapes.filter(f => f.properties.building && f.geometry.type !== 'LineString').flatMap(({ properties: { '@id': id, '@type': kind, ...tags }, geometry: { type, coordinates } }) =>
      (type === 'MultiPolygon' ? coordinates : [coordinates]).map(([ring], part) => ({ id: kind === 'way' ? id : part ? `${-id}.${part}` : -id, tags, geometry: ring.map(([lon, lat]) => ({ lat, lon })) })))
    writeFileSync(file(piece), JSON.stringify({ elements }))
    console.log(piece.leg, piece.i, elements.length, 'buildings', roads.length, 'roads')
  }
}

const { portlandGeometry } = await (async () => {
  const v = await createServer({ root: ROOT, server: { middlewareMode: true, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } })
  try { return await v.ssrLoadModule('/src/world/boston/portland/geometry.ts') } finally { await v.close() }
})()
const sites = JSON.parse(readFileSync(join(ROOT, 'src/world/boston/portland/sites.json'))).filter(site => site.pack)
/** A station draws a house with a corner in this circle and all corners in this strip (stationPlan.ts). */
const STATION_M = 320, STRIP_M = 138, STRIP_ALONG_M = 329, HALL_M = 130
const NEAR_M = 300, NEAR_AREA_M2 = 45, FAR_AREA_M2 = 90
/** Free ground beside the two tracks, to the left and to the right of increasing s. */
const CLEAR_M = { left: 9, right: 13 }
/** At most this many houses per km. The nearest and the largest ones stay. */
const MAX_PER_KM = 420
/** The Prudential Tower is the highest house near the line. */
const MOST_HIGH_M = 229
const UNIT = { alongM: 1.25, sideM: 0.25, sizeM: 0.5, heightM: 0.5, highM: 0.9 }
/** A garage with floors is a car park. */
const SMALL = /^(garage|garages)$/, CAR_PARK_M2 = 600, CAR_PARK_FLAGS = 1 | 3 << 2 | 3 << 5
const SKIP = /^(no|roof|greenhouse|carport|bridge|ruins|construction|shed|hut)$/

const HOUSE_TYPES = /^(house|detached|semidetached_house|residential|bungalow|farm|cabin)$/
const MULTI_TYPES = /^(apartments|terrace|dormitory|hotel)$/
const COMM_TYPES = /^(commercial|retail|office|supermarket|mall|bank)$/
const IND_TYPES = /^(industrial|warehouse|manufacture|factory|hangar|storage_tank)$/
const UTIL_TYPES = /^(garage|garages|shed|barn|farm_auxiliary|hut|static_caravan)$/
const CIVIC_TYPES = /^(church|cathedral|chapel|school|university|hospital|public|civic|train_station)$/
const ROOF_FLAT = /^flat$/
const ROOF_GABLED = /^(gabled|gambrel|saltbox|double_saltbox|skillion)$/
const ROOF_HIPPED = /^(hipped|pyramidal|half-hipped|mansard|quadruple_saltbox|hipped-and-gabled)$/
const MAT_BRICK = /^(brick|stone|sandstone|limestone|masonry)$/
const MAT_WOOD = /^(wood|vinyl|plaster|stucco|clapboard|timber_framing)$/
const MAT_CONCRETE = /^(concrete|metal|glass|cement_block|steel|panel)$/

function buildingFlags(tags, area = 0) {
  const b = String(tags.building ?? 'yes').toLowerCase()
  if (b === 'parking' || SMALL.test(b) && area >= CAR_PARK_M2) return CAR_PARK_FLAGS
  const rs = String(tags['roof:shape'] ?? '').toLowerCase()
  const bm = String(tags['building:material'] ?? '').toLowerCase()
  const kind = HOUSE_TYPES.test(b) ? 1 : MULTI_TYPES.test(b) ? 2 : COMM_TYPES.test(b) ? 3 : IND_TYPES.test(b) ? 4 : UTIL_TYPES.test(b) ? 5 : CIVIC_TYPES.test(b) ? 6 : 0
  const roof = ROOF_FLAT.test(rs) ? 1 : ROOF_GABLED.test(rs) ? 2 : ROOF_HIPPED.test(rs) ? 3 : (kind === 3 || kind === 4) ? 1 : (kind === 1 || kind === 5) ? 2 : 0
  const mat = MAT_BRICK.test(bm) ? 1 : MAT_WOOD.test(bm) ? 2 : MAT_CONCRETE.test(bm) ? 3 : 0
  return roof | (kind << 2) | (mat << 5)
}

function height(tags, area) {
  const own = Number.parseFloat(tags.height) || Number.parseFloat(tags['building:levels']) * 3 + 2.5
  if (own > 0) return Math.max(2.5, Math.min(MOST_HIGH_M, own))
  const b = String(tags.building ?? 'yes').toLowerCase()
  if (/church|cathedral|chapel/.test(b)) return 14
  if (/apartments|office|hospital|dormitory|hotel/.test(b)) return 13.5
  if (HOUSE_TYPES.test(b)) return area < 75 ? 6 : area < 160 ? 7.5 : 8.5
  if (/industrial|warehouse|retail|supermarket|commercial/.test(b)) return area < 400 ? 7 : 8.5
  if (/school|university|public|civic/.test(b)) return 10.5
  return area < 45 ? 3.5 : area < 90 ? 6.5 : area < 260 ? 8 : area < 900 ? 9.5 : area < 10_000 ? 9 : 18
}

/** Smallest box around an outline, narrowed to the area of the outline. */
function box(ring) {
  const area = Math.abs(ring.reduce((sum, [x, y], i) => { const [u, v] = ring[(i + 1) % ring.length]; return sum + x * v - u * y }, 0)) / 2
  let best = null
  ring.forEach(([x, y], i) => {
    const [a, b] = ring[(i + 1) % ring.length], n = Math.hypot(a - x, b - y)
    if (n < 0.5) return
    const ux = (a - x) / n, uy = (b - y) / n, us = ring.map(p => p[0] * ux + p[1] * uy), vs = ring.map(p => p[1] * ux - p[0] * uy)
    const [u0, u1, v0, v1] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)], size = (u1 - u0) * (v1 - v0)
    if (!best || size < best.size) best = { size, ux, uy, um: (u0 + u1) / 2, vm: (v0 + v1) / 2, lu: u1 - u0, lv: v1 - v0 }
  })
  if (!best || area < 1) return null
  let { size, ux, uy, um, vm, lu, lv } = best
  if (lv > lu) [ux, uy, um, vm, lu, lv] = [-uy, ux, vm, -um, lv, lu]
  return { x: um * ux - vm * uy, y: um * uy + vm * ux, ux, uy, lu, lv: lv * Math.max(0.45, area / size), area }
}

/** The nearest point of the rail, in the direction of increasing s. */
function place(rail, x, y, north) {
  let off = Infinity, at = null
  for (let i = 1; i < rail.length; i++) {
    const [ax, ay, aj] = rail[i - 1], [bx, by, bj] = rail[i], ex = bx - ax, ey = by - ay, n2 = ex * ex + ey * ey
    const u = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / n2)), dx = x - ax - ex * u, dy = y - ay - ey * u, d = Math.hypot(dx, dy)
    if (d >= off) continue
    const n = Math.sqrt(n2) * (north ? 1 : -1)
    off = d
    at = { journey: aj + (bj - aj) * u, tx: ex / n, ty: ey / n, dx, dy, end: (i === 1 && u === 0) || (i === rail.length - 1 && u === 1) }
  }
  return { ...at, off }
}

/** Road classes of the station kits (kit.mjs ROAD_CODES). A ramp is a narrow road in one direction. */
const ROADS = { motorway: 0, trunk: 1, primary: 2, secondary: 3, tertiary: 4, unclassified: 5, residential: 6, living_street: 6, motorway_link: 5, trunk_link: 5, primary_link: 5, secondary_link: 5, tertiary_link: 5 }
const LANE_M = [3.5, 3.5, 3.5, 3.25, 3.0, 2.75]
/** Room for parked cars on both sides of the lanes. */
const KERB_LANES_M = 4.5
const PLAN_STREET_M = 2.5, SURVEY = { lat: 42.3502374973, lon: -71.0559364384, sin: Math.sin(20.321733 * Math.PI / 180), cos: Math.cos(20.321733 * Math.PI / 180), m: 6371008.8 * Math.PI / 180 }
const PLAIN_WIDTH_M = { 5: 5, 6: 5.5, 11: 3 }
const SOFT_SURFACE = new Set(['grass', 'ground', 'dirt', 'earth', 'mud', 'sand'])
const GRAVEL_SURFACE = new Set(['gravel', 'unpaved', 'compacted', 'fine_gravel', 'pebblestone'])
const TRACK_CLS = 11, MARKED_CLASS = 4, ONEWAY_BIT = 16, JUNCTION_BIT = 32, OWN_WIDTH_BIT = 64, BRIDGE_BIT = 128, WIDTH_UNIT_M = 0.25
const ROAD_REACH_M = 700, ROAD_STEP_M = 60, ROAD_FLAT_M = 0.8, ROAD_UNIT = { alongM: 0.5, sideM: 0.5 }
/** The streets of a station plan end here, so both overlap by some metres. */
const ROAD_STATION = { along: 322, side: 132 }
const SAME_STREET_M = 1.6, LAP_M = 4
/** A street that the bed covers by less than this moves off it. */
const BESIDE_BED_M = 7, BESIDE_LEVEL_M = 30
/** Streets lie over the rail here, between Back Bay and the west mouth of its cover: metres from Boston South. */
const OVER_COVER = [2_045, 2_849]
/** Houses stand over the bed from the mouth at Dartmouth Street to the one at Dalton Street. */
const HOUSES_OVER = [1_890, 2_838]
/** Buildings that stand in their real outlines (cityLots.mjs). */
const OUTLINED = new Set(JSON.parse(readFileSync(join(OUT, '../cityHouses.json'), 'utf8')).ways)
// Road-aware building clipping/shifting (ported from tools/station-refs/legtowns.py).
const STREET_STEP_M = 1, STREET_CELL_M = 16, STREET_CLEAR_M = 0.3
const TRIM_MOST = 0.35, TRIM_KEEP_M = 3, TRIMS = 12
const SHIFT_FROM_M = 150, SHIFT_MOST_M = 12
const STREET_CHECK_WITHIN_M = REACH_M

function loadHeldCrossings(leg) {
  const path = join(OUT, `${leg}Crossings.ts`)
  if (!existsSync(path)) return []
  const text = readFileSync(path, 'utf8')
  const firstM = Number(text.match(/firstM:\s*([-\d.]+)/)?.[1] ?? 0)
  const b64 = text.match(/data:\s*'([^']+)'/)?.[1]
  if (!b64) return []
  const b = Buffer.from(b64, 'base64'), streets = []
  let start = 0
  for (let i = 0; i < b.length;) {
    const head = b[i], halfM = b[i + 2] * 0.25, count = b[i + 3]
    start += b.readUInt16LE(i + 9)
    let along = start, side = b.readInt16LE(i + 11)
    i += 15
    const pts = [[firstM + along * 0.5, side * 0.5]]
    for (let k = 1; k < count; k++, i += 3) {
      along += b.readInt8(i)
      side += b.readInt8(i + 1)
      pts.push([firstM + along * 0.5, side * 0.5])
    }
    if ((head & 3) !== 3) {
      let minA = Infinity, maxA = -Infinity, minS = Infinity, maxS = -Infinity
      const run = [0]
      for (let k = 0; k < pts.length; k++) {
        const [a, s] = pts[k]
        if (a < minA) minA = a; if (a > maxA) maxA = a
        if (s < minS) minS = s; if (s > maxS) maxS = s
        if (k > 0) run.push(run[k - 1] + Math.hypot(a - pts[k - 1][0], s - pts[k - 1][1]))
      }
      streets.push({ pts, run, halfM, minA, maxA, minS, maxS, total: run.at(-1) })
    }
  }
  return streets
}

function coveredByCrossing(along, side, streets) {
  for (const st of streets) {
    if (along < st.minA - 2 || along > st.maxA + 2 || side < st.minS - 2 || side > st.maxS + 2) continue
    let bestD = Infinity, bestAt = 0
    for (let k = 1; k < st.pts.length; k++) {
      const [ax, ay] = st.pts[k - 1], [bx, by] = st.pts[k], dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy
      const t = len2 > 1e-9 ? Math.max(0, Math.min(1, ((along - ax) * dx + (side - ay) * dy) / len2)) : 0
      const d = Math.hypot(along - ax - dx * t, side - ay - dy * t)
      if (d < bestD) { bestD = d; bestAt = st.run[k - 1] + t * Math.sqrt(len2) }
    }
    if (bestD < SAME_STREET_M && bestAt > LAP_M && bestAt < st.total - LAP_M) return true
  }
  return false
}

const survey = ([lon, lat]) => { const e = (lon - SURVEY.lon) * SURVEY.m * Math.cos(SURVEY.lat * Math.PI / 180), n = (lat - SURVEY.lat) * SURVEY.m; return [n * SURVEY.sin - e * SURVEY.cos, n * SURVEY.cos + e * SURVEY.sin] }

/** The streets or the outlines of the buildings of a station plan on the west arm, in the frame of the survey. */
function planLines(site, of) {
  const { x, z } = portlandGeometry.position('west', site.d)
  return JSON.parse(readFileSync(join(ROOT, `src/world/boston/portland/stationPlans/${site.pack}.json`)))[of].map(({ p }) => ({ p: Array.from({ length: p.length / 2 }, (_, i) => {
    const u = p[2 * i], v = p[2 * i + 1]
    return [x + u * SURVEY.cos + v * SURVEY.sin, z - u * SURVEY.sin + v * SURVEY.cos]
  }) }))
}

function inside(ring, [x, y]) {
  return ring.reduce((odd, [ax, ay], i) => { const [bx, by] = ring[(i + 1) % ring.length]; return ay > y !== by > y && x < ax + (y - ay) / (by - ay) * (bx - ax) ? !odd : odd }, false)
}

/** Whether the plan of a station draws the street at a place. `plan` holds its streets in the frame of the survey. */
function drawnByPlan(plan, [x, z], [ux, uz]) {
  return plan.some(({ p }) => p.some(([bx, bz], i) => {
    if (!i) return false
    const [ax, az] = p[i - 1], dx = bx - ax, dz = bz - az, n = Math.hypot(dx, dz) || 1, t = ((x - ax) * dx + (z - az) * dz) / n
    return t > -1 && t < n + 1 && Math.abs((x - ax) * dz - (z - az) * dx) / n < PLAN_STREET_M && Math.abs(dx * ux + dz * uz) > 0.94 * n
  }))
}

function mappedRoadWidth(way, cls) {
  const w = Number.parseFloat(String(way.width ?? '').replace(',', '.'))
  const lanes = Math.trunc(Number.parseFloat(String(way.lanes ?? '')) || 0)
  // Many a mapped width in Boston is that of the plot between the houses, and changes from block to block.
  if (w >= 1.5 && w <= 25 && cls > 0) return Math.min(w, (lanes || 2) * LANE_M[Math.min(cls, 5)] + KERB_LANES_M)
  if (cls in PLAIN_WIDTH_M && !(lanes > 0 && cls < 9)) return PLAIN_WIDTH_M[cls]
  const ramp = way.highway.endsWith('_link')
  const count = lanes > 0 ? lanes : (ramp ? 1 : 2)
  if (cls === 0 && !ramp) return count * 3.5 + 1.0
  if (ramp) return count * 3.5 + 1.0
  return count * LANE_M[Math.min(cls, 5)] + 0.5
}

/** Drops points that lie on the line between their neighbours, and keeps a point every ROAD_STEP_M, also in line coordinates: they stretch on the inner side of a bend. */
function simplify(points) {
  const out = [points[0]]
  for (let i = 0; i < points.length - 1;) {
    let j = i + 1
    for (let k = i + 2; k < points.length; k++) {
      const [a, b] = [points[i], points[k]], n = Math.hypot(b.x - a.x, b.y - a.y)
      if (n > ROAD_STEP_M || Math.max(Math.abs(b.along - a.along), Math.abs(b.side - a.side)) > ROAD_STEP_M || points.slice(i + 1, k).some(p => Math.abs((p.x - a.x) * (b.y - a.y) - (p.y - a.y) * (b.x - a.x)) > ROAD_FLAT_M * n)) break
      j = k
    }
    out.push(points[j]); i = j
  }
  return out
}

// In Boston the separate carriageways and viaduct are in the same model as the
// yard. Soldiers Field Road and every ramp keep their own alignments.
const pike = new Set([8651186, 8640461, 1312526591, 8645007, 86479053, 1221455510,
  86479058, 327500936, 8814367, 8646132, 8650558, 34951024, 8650886, 931394069,
  1328696701, 26404831, 138749275, 263264144, 1452782157, 834057750, 834057749])
// These north-arm OSM ways also project onto the surveyed west-arm
// Pike tiles as the train changes ends. Keep one owner on both arms.
const allstonPike = new Set([8646132, 8650520, 8650558, 8650886, 8814367, 26404831,
  34951024, 86479058, 327500936, 931394069, 1328696701])
const memorialSpan = new Set([1469311105, 1469311106, 1469311107, 1469311108, 518381821])

/** One four-lane flyover above the rotary. The two OSM directions carry
 * the width of the entire bridge. Join the east end to the same midpoint
 * as the Memorial Drive railway crossing baked by crossings.py. */
function memorialFlyover(ways, local) {
  const east = ways.find(w => w.id === 26284986), west = ways.find(w => w.id === 8614906)
  const other = west.points.slice().reverse()
  const run = points => {
    const xy = points.map(local), dist = [0]
    for (let i = 1; i < xy.length; i++) dist.push(dist[i - 1] + Math.hypot(xy[i][0] - xy[i - 1][0], xy[i][1] - xy[i - 1][1]))
    return dist.map(d => d / dist.at(-1))
  }
  const a = run(east.points), b = run(other)
  east.points = east.points.map((p, i) => {
    const j = Math.max(1, b.findIndex(t => t >= a[i])), t = (a[i] - b[j - 1]) / (b[j] - b[j - 1])
    return p.map((v, k) => (v + other[j - 1][k] * (1 - t) + other[j][k] * t) / 2)
  })
  east.oneway = 'no'
  east.lanes = '4'
  ways.splice(ways.indexOf(west), 1)
}

function bakeRoads(leg, north, s) {
  const rows = []
  const held = loadHeldCrossings(leg)
  const llKey = ([lon, lat]) => `${lon.toFixed(6)},${lat.toFixed(6)}`
  for (const piece of pieces.filter(p => p.leg === leg)) {
    const { lat: lat0, lon: lon0 } = piece.points[0], kx = EARTH_M * Math.cos(lat0 * Math.PI / 180)
    const local = ([lon, lat]) => [(lon - lon0) * kx, (lat - lat0) * EARTH_M]
    const rail = piece.points.map(p => [...local([p.lon, p.lat]), p.journey])
    const own = [piece.points[0].journey + (piece.i ? 200 : 0), piece.points.at(-1).journey - 194]
    const sitesHere = sites.filter(site => (site.leg === 'north') === north && Boolean(site.coast) === coastOnly)
    // On the west arm the plan of a station gives way street by street. Elsewhere its whole box is its own.
    const plans = north ? [] : sitesHere.map(site => planLines(site, 'roads'))
    const pieceWays = JSON.parse(readFileSync(file(piece).replace('.json', '.roads.json')))
    if (leg === 'north' && piece.i === 0) memorialFlyover(pieceWays, local)
    const arms = new Map(), widest = new Map()
    for (const way of pieceWays) {
      if (leg === 'north' && (allstonPike.has(way.id) || memorialSpan.has(way.id))) continue
      let cls = ROADS[way.highway]
      if (cls === undefined || (way.tunnel && way.tunnel !== 'no')) continue
      const surf = way.surface
      if ((cls === 5 || cls === 6) && (SOFT_SURFACE.has(surf) || GRAVEL_SURFACE.has(surf))) cls = TRACK_CLS
      // Each one-lane slip beside the flyover repeats a 13.7 m tag.
      // Allow a 3.5 m lane plus two 0.5 m shoulders on its own axis.
      const slip = way._memorialSlip = leg === 'north' && (way.id === 8615109 || way.id === 1095710709)
      const w = slip ? 4.5 : mappedRoadWidth(way, cls)
      way._cls = cls; way._width = w
      way.points.forEach((pt, idx) => {
        const k = llKey(pt)
        arms.set(k, (arms.get(k) ?? 0) + (idx === 0 || idx === way.points.length - 1 ? 1 : 2))
        const prev = widest.get(k)
        if (!prev) widest.set(k, [{ id: way.id, half: w / 2 }])
        else prev.push({ id: way.id, half: w / 2 })
      })
    }
    for (const way of pieceWays) {
      const cls = way._cls
      if (cls === undefined) continue
      const widthM = way._width, half = widthM / 2
      const isTrack = cls === TRACK_CLS
      const oneway = isTrack ? SOFT_SURFACE.has(way.surface) : (way.oneway === 'yes' || way.oneway === '1' || way.highway.startsWith('motorway'))
      const bare = way.lane_markings === 'no'
      // The land beside the bed has no gap for a short bridge of the street next to it.
      const level = !north && cls > 0 && way.points.every(p => { const at = place(rail, ...local(p), north); return at.off < BESIDE_LEVEL_M && at.off > CLEAR_M.left }) && way.points.length > 1 && (() => {
        const [a, b] = [way.points[0], way.points.at(-1)].map(p => place(rail, ...local(p), north))
        return Math.abs(a.off - b.off) < 3 && Math.abs(a.journey - b.journey) < 40 && Math.sign(a.dx * a.ty - a.dy * a.tx) === Math.sign(b.dx * b.ty - b.dy * b.tx)
      })()
      const bridge = Boolean(way.bridge && way.bridge !== 'no') && !level
      const line = way.points.map(local), dense = [], nodeIdx = [0]
      line.forEach(([x, y], i) => {
        const [a, b] = line[i + 1] ?? [x, y], n = Math.max(1, Math.ceil(Math.hypot(a - x, b - y) / 5))
        for (let k = 0; k < (i < line.length - 1 ? n : 1); k++) dense.push([x + (a - x) * k / n, y + (b - y) * k / n])
        if (i < line.length - 1) nodeIdx.push(dense.length)
      })
      const runD = [0]
      for (let i = 1; i < dense.length; i++) runD.push(runD[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]))
      const plain = new Uint8Array(dense.length)
      if (bare) plain.fill(1)
      else if (cls <= MARKED_CLASS) {
        way.points.forEach((pt, idx) => {
          const k = llKey(pt)
          if ((arms.get(k) ?? 0) <= 2) return
          const others = (widest.get(k) ?? []).filter(o => o.id !== way.id).map(o => o.half)
          if (!others.length) return
          const span = Math.max(...others) + 2, atD = runD[nodeIdx[idx]]
          for (let j = 0; j < dense.length; j++) if (Math.abs(runD[j] - atD) <= span) plain[j] = 1
        })
      }
      const geo = dense.map(([x, y]) => survey([lon0 + x / kx, lat0 + y / EARTH_M]))
      const planned = (plan, i) => { const a = geo[Math.max(0, i - 1)], b = geo[Math.min(geo.length - 1, i + 1)], n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return drawnByPlan(plan, geo[i], [(b[0] - a[0]) / n, (b[1] - a[1]) / n]) }
      // A street that turns away before the bed keeps its corner.
      const clearOfBed = dense.every(([x, y]) => { const at = place(rail, x, y, north); return at.off > (at.dx * at.ty - at.dy * at.tx > 0 ? CLEAR_M.right : CLEAR_M.left) - 2 + half - BESIDE_BED_M })
      let run = [], runPlain = 0
      const close = () => { if (run.length > 1) rows.push({ cls, oneway, junction: Boolean(runPlain), bridge, widthM, points: simplify(run) }); run = [] }
      for (let di = 0; di < dense.length; di++) {
        const [x, y] = dense[di]
        if (Math.min(...[0, .25, .5, .75, 1].map(u => { const p = rail[Math.round(u * (rail.length - 1))]; return Math.hypot(p[0] - x, p[1] - y) })) > PIECE_M / 2 + ROAD_REACH_M) { close(); continue }
        const at = place(rail, x, y, north), side = at.dx * at.ty - at.dy * at.tx, along = s(at.journey)
        const outside = at.off > ROAD_REACH_M || at.end || at.journey < own[0] || at.journey > own[1]
        const over = !north && at.journey > OVER_COVER[0] && at.journey < OVER_COVER[1]
        // A street that runs along the bed moves off it. A street that crosses the bed ends there.
        const limit = side > 0 ? CLEAR_M.right - 2 + half : CLEAR_M.left - 2 + half, short = limit - Math.abs(side)
        const next = dense[di + 1] ?? dense[di - 1], runs = Math.abs((next[0] - x) * at.tx + (next[1] - y) * at.ty) > 0.94 * Math.hypot(next[0] - x, next[1] - y)
        const beside = !north && !over && cls > 0 && !bridge && (runs || clearOfBed) && short > 0 && short < BESIDE_BED_M ? Math.sign(side) * short : 0
        const bed = over || beside ? false : side > 0 ? side < CLEAR_M.right - 2 + half : -side < CLEAR_M.left - 2 + half
        const station = sitesHere.some((site, i) => Math.abs(along + site.d) < (site.groundFit ? ROAD_STATION.along : HALL_M) && Math.abs(side) < (site.groundFit ? ROAD_STATION.side : HALL_M) && (north || planned(plans[i], di)))
        const inModel = !north && pike.has(way.id) && at.journey < 8330 && Math.abs(side) < 199
        // Beyond the merge the crossing owns the full six-lane section.
        const done = (way._memorialSlip && side > -64) || (held.length > 0 && coveredByCrossing(along, side, held))
        if (outside || bed || station || inModel || done) { close(); continue }
        if (run.length > 0 && plain[di] !== runPlain) {
          const last = run.at(-1)
          close()
          run.push(last)
        }
        runPlain = plain[di]
        run.push({ x: x + at.dx / (at.off || 1) * Math.abs(beside), y: y + at.dy / (at.off || 1) * Math.abs(beside), along, side: side + beside })
      }
      close()
    }
  }
  return { rows, held }
}

function cellKey(a, b) {
  return (a + 200000) * 100000 + (b + 50000)
}

/** Points every STREET_STEP_M along the drawn streets of roads.ts and crossings.ts, bucketed by STREET_CELL_M. */
function buildStreetGrid(parts, held) {
  const grid = new Map()
  const addPoint = (along, side, half) => {
    const k = cellKey(Math.floor(along / STREET_CELL_M), Math.floor(side / STREET_CELL_M))
    let arr = grid.get(k)
    if (!arr) { arr = []; grid.set(k, arr) }
    arr.push(along, side, half)
  }
  const addPolyline = (pts, half) => {
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i]
      const len = Math.hypot(bx - ax, by - ay)
      const steps = Math.max(1, Math.round(len / STREET_STEP_M))
      const from = i === 1 ? 0 : 1
      for (let k = from; k <= steps; k++) {
        const t = k / steps
        addPoint(ax + (bx - ax) * t, ay + (by - ay) * t, half)
      }
    }
  }
  for (const { widthByte, list } of parts) {
    const half = widthByte / 8
    const pts = list.map(([a, s]) => [a * ROAD_UNIT.alongM, s * ROAD_UNIT.sideM])
    addPolyline(pts, half)
  }
  for (const st of held) addPolyline(st.pts, st.halfM)
  return grid
}

/** Moves the walls of a box off the asphalt; where trimming loses > TRIM_MOST, a far box shifts as a whole. */
function offStreets(streets, along, lat, turn, lu, lv) {
  const reach = Math.hypot(lu, lv) / 2 + 12
  const a0 = Math.floor((along - reach) / STREET_CELL_M), a1 = Math.floor((along + reach) / STREET_CELL_M)
  const b0 = Math.floor((lat - reach) / STREET_CELL_M), b1 = Math.floor((lat + reach) / STREET_CELL_M)
  const us = [], vs = [], halves = []
  const c = Math.cos(turn), s = Math.sin(turn)
  for (let a = a0; a <= a1; a++) {
    for (let b = b0; b <= b1; b++) {
      const arr = streets.get(cellKey(a, b))
      if (!arr) continue
      for (let i = 0; i < arr.length; i += 3) {
        const da = arr[i] - along, dl = arr[i + 1] - lat
        us.push(da * c + dl * s)
        vs.push(dl * c - da * s)
        halves.push(arr[i + 2] + STREET_CLEAR_M)
      }
    }
  }
  const same = [along, lat, lu, lv, false]
  const n = us.length
  if (!n) return same

  const shifted = () => {
    if (Math.abs(lat) <= SHIFT_FROM_M) return same
    let um = 0, vm = 0
    for (let iter = 0; iter < TRIMS; iter++) {
      let bestK = -1, bestDepth = -Infinity, bestDu = 0, bestDv = 0
      for (let i = 0; i < n; i++) {
        const du = Math.abs(us[i] - um) - lu / 2
        const dv = Math.abs(vs[i] - vm) - lv / 2
        const dist = du > 0 && dv > 0 ? Math.hypot(du, dv) : Math.max(du, dv)
        const depth = halves[i] - dist
        if (depth > bestDepth) { bestDepth = depth; bestK = i; bestDu = du; bestDv = dv }
      }
      if (bestDepth < 0.05) {
        return [along + um * c - vm * s, lat + um * s + vm * c, lu, lv, um !== 0 || vm !== 0]
      }
      if (bestDu > bestDv) {
        const sign = um - us[bestK] >= 0 ? 1 : -1
        um += sign * (halves[bestK] - bestDu)
      } else {
        const sign = vm - vs[bestK] >= 0 ? 1 : -1
        vm += sign * (halves[bestK] - bestDv)
      }
      if (Math.hypot(um, vm) > SHIFT_MOST_M) break
    }
    return same
  }

  let b0u = -lu / 2, b1u = lu / 2, b0v = -lv / 2, b1v = lv / 2
  let touched = false
  for (let iter = 0; iter < TRIMS; iter++) {
    let bestK = -1, bestDepth = -Infinity
    for (let i = 0; i < n; i++) {
      const du = Math.max(b0u - us[i], us[i] - b1u)
      const dv = Math.max(b0v - vs[i], vs[i] - b1v)
      const dist = du > 0 && dv > 0 ? Math.hypot(du, dv) : Math.max(du, dv)
      const depth = halves[i] - dist
      if (depth > bestDepth) { bestDepth = depth; bestK = i }
    }
    if (bestDepth < 0.05) {
      const wide = b1u - b0u, deep = b1v - b0v
      if (wide * deep > (1 - TRIM_MOST) * lu * lv && Math.min(wide, deep) > TRIM_KEEP_M) {
        const um = (b0u + b1u) / 2, vm = (b0v + b1v) / 2
        return [along + um * c - vm * s, lat + um * s + vm * c, wide, deep, touched]
      }
      return shifted()
    }
    const u = us[bestK], v = vs[bestK], half = halves[bestK]
    const spanU = b1u - b0u, spanV = b1v - b0v
    const m0 = (u + half - b0u) / spanU
    const m1 = (b1u - u + half) / spanU
    const m2 = (v + half - b0v) / spanV
    const m3 = (b1v - v + half) / spanV
    let side = 0, bestMove = m0
    if (m1 < bestMove) { side = 1; bestMove = m1 }
    if (m2 < bestMove) { side = 2; bestMove = m2 }
    if (m3 < bestMove) { side = 3; bestMove = m3 }
    if (bestMove > TRIM_MOST) return shifted()
    touched = true
    if (side === 0) b0u = u + half
    else if (side === 1) b1u = u - half
    else if (side === 2) b0v = v + half
    else b1v = v - half
    if (b1u - b0u <= TRIM_KEEP_M || b1v - b0v <= TRIM_KEEP_M) return shifted()
  }
  return shifted()
}

function writeRoads(leg, rows) {
  const q = rows.map(({ cls, oneway, junction, bridge, widthM, points }) => ({
    head: cls + (oneway ? ONEWAY_BIT : 0) + (junction ? JUNCTION_BIT : 0) + OWN_WIDTH_BIT + (bridge ? BRIDGE_BIT : 0),
    widthByte: Math.max(1, Math.min(255, Math.round(widthM / WIDTH_UNIT_M))),
    points: points.map(p => [Math.round(p.along / ROAD_UNIT.alongM), Math.round(p.side / ROAD_UNIT.sideM)])
  }))
  const direct = [], a0 = ([along, side]) => [along * ROAD_UNIT.alongM, side * ROAD_UNIT.sideM]
  const parts = q.flatMap(({ head, widthByte, points }) => {
    const out = [[points[0]]]
    points.slice(1).forEach((p, i) => {
      const [a, b] = [points[i], p], n = Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) / 127)
      // Two near points can lie far apart along the line, where it bends round them: a chord of its own joins them.
      if (n > 1) { direct.push([head, widthByte, ...[...a0(points[i]), ...a0(p)]]); out.push([p]); return }
      if (out.at(-1).length === 255) out.push([a])
      out.at(-1).push(p)
    })
    return out.filter(list => list.length > 1).map(list => ({ head, widthByte, list }))
  }).sort((a, b) => a.list[0][0] - b.list[0][0])
  const bytes = [], first = parts[0].list[0][0]
  let last = first
  for (const { head, widthByte, list } of parts) {
    const gap = list[0][0] - last
    if (gap > 65535) throw new Error(`${leg}: a gap of ${gap}`)
    last = list[0][0]
    bytes.push(head, widthByte, list.length, gap & 255, gap >> 8, list[0][1] & 255, (list[0][1] >> 8) & 255)
    for (let i = 1; i < list.length; i++) bytes.push((list[i][0] - list[i - 1][0]) & 255, (list[i][1] - list[i - 1][1]) & 255)
  }
  const text = `// Generated by tools/station-refs/portland/towns.mjs. Streets: © OpenStreetMap contributors, ODbL 1.0.\nexport const ROADS = {\n  firstM: ${(first * ROAD_UNIT.alongM).toFixed(1)}, alongM: ${ROAD_UNIT.alongM}, sideM: ${ROAD_UNIT.sideM},\n  data: '${Buffer.from(bytes).toString('base64')}'${direct.length ? `,\n  direct: ${JSON.stringify(direct)}` : ''}\n} as const\n`
  writeFileSync(join(OUT, `${leg}Roads.ts`), text)
  const length = list => list.reduce((l, [a, b], i) => i ? l + Math.hypot(a - list[i - 1][0], b - list[i - 1][1]) : 0, 0)
  const chords = direct.reduce((sum, [,, ...c]) => sum + length([c.slice(0, 2), c.slice(2)]), 0)
  const kept = parts.reduce((sum, { list }) => sum + length(list), 0) * ROAD_UNIT.alongM + chords, all = q.reduce((sum, { points }) => sum + length(points), 0) * ROAD_UNIT.alongM
  if (Math.abs(all - kept) > 1) throw new Error(`${leg}: the rows leave out ${(all - kept).toFixed(0)} m of the streets`)
  const km = rows.reduce((sum, { points }) => sum + points.reduce((l, p, i) => i ? l + Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y) : 0, 0), 0) / 1000
  const bridges = parts.filter(p => (p.head & BRIDGE_BIT) !== 0).length
  console.log(leg, parts.length, 'streets,', bridges, 'bridges,', km.toFixed(0), 'km,', (text.length / 1024).toFixed(0), 'KB,', (gzipSync(text).length / 1024).toFixed(0), 'KB gzip')
  return parts
}

mkdirSync(OUT, { recursive: true })
const only = process.argv.includes('--leg') ? process.argv[process.argv.indexOf('--leg') + 1] : null
for (const [leg, line] of Object.entries(legs)) {
  if (only && leg !== only) continue
  const north = leg !== 'west', seen = new Set(), rows = []
  let adjusted = 0
  // Metres along the game line from Boston South, in the direction of increasing s.
  const s = journey => north ? journey - 2 * portlandGeometry.stop : -journey
  const { rows: roadRows, held } = bakeRoads(leg, north, s)
  const roadParts = writeRoads(leg, roadRows)
  if (process.argv.includes('--roads')) continue
  const streetGrid = buildStreetGrid(roadParts, held)
  const planned = leg === 'west' ? sites.filter(site => site.leg !== 'north' && !site.coast).flatMap(site => planLines(site, 'buildings')) : []
  for (const piece of pieces.filter(p => p.leg === leg)) {
    if (!existsSync(file(piece))) throw new Error(`Run with --fetch first: ${file(piece)} is missing`)
    const { lat: lat0, lon: lon0 } = piece.points[0], kx = EARTH_M * Math.cos(lat0 * Math.PI / 180)
    const local = p => [(p.lon - lon0) * kx, (p.lat - lat0) * EARTH_M]
    const rail = piece.points.map(p => [...local(p), p.journey]), stations = sites.filter(site => (site.leg === 'north') === north && Boolean(site.coast) === coastOnly).map(site => [...local({ lat: site.trackLat, lon: site.trackLon }), site.d, site.groundFit])
    for (const { id, tags = {}, geometry } of JSON.parse(readFileSync(file(piece))).elements) {
      if (seen.has(id) || OUTLINED.has(id) || !geometry || geometry.length < 4 || SKIP.test(tags.building) || tags.location === 'underground') continue
      const ring = geometry.slice(0, -1).map(local), b = box(ring)
      if (!b || SMALL.test(tags.building) && b.area < CAR_PARK_M2) continue
      const at = place(rail, b.x, b.y, north)
      if (at.off > REACH_M || at.end || b.area < (at.off < NEAR_M ? NEAR_AREA_M2 : FAR_AREA_M2)) continue
      const drawn = stations.some(([x, y, d, fit]) => ring.some(p => Math.hypot(p[0] - x, p[1] - y) < (fit ? STATION_M : HALL_M)) &&
        (!fit || ring.every(p => { const q = place(rail, ...p, north); return q.off < STRIP_M && Math.abs(s(q.journey) + d) < STRIP_ALONG_M })))
      const covered = leg === 'west' && ring.every(p => { const { journey } = place(rail, ...p, north); return journey > HOUSES_OVER[0] && journey < HOUSES_OVER[1] })
      if (covered ? planned.some(({ p }) => geometry.some(({ lon, lat }) => inside(p, survey([lon, lat]))) || p.some(q => inside(geometry.map(({ lon, lat }) => survey([lon, lat])), q))) : drawn) continue
      seen.add(id)
      let lateral = at.dx * at.ty - at.dy * at.tx, along = s(at.journey)
      // Clockwise from the heading of the line, seen from above.
      let turn = (((Math.atan2(at.ty, at.tx) - Math.atan2(b.uy, b.ux)) % Math.PI) + Math.PI) % Math.PI
      let lu = b.lu, lv = b.lv
      let half = Math.abs(Math.sin(turn)) * lu / 2 + Math.abs(Math.cos(turn)) * lv / 2
      const onBed = () => !covered && Math.abs(lateral) - half < (lateral > 0 ? CLEAR_M.right : CLEAR_M.left)
      if (onBed()) continue
      if (Math.abs(lateral) < STREET_CHECK_WITHIN_M) {
        let changed = false
        ;[along, lateral, lu, lv, changed] = offStreets(streetGrid, along, lateral, turn, lu, lv)
        if (lv > lu) {
          turn = (turn + Math.PI / 2) % Math.PI
          ;[lu, lv] = [lv, lu]
        }
        if (changed) adjusted++
        half = Math.abs(Math.sin(turn)) * lu / 2 + Math.abs(Math.cos(turn)) * lv / 2
        if (onBed()) continue
      }
      rows.push([along, lateral, turn, lu, lv, height(tags, b.area), b.area, buildingFlags(tags, b.area)])
    }
  }
  const byKm = Map.groupBy(rows, row => Math.floor(row[0] / 1000)), kept = []
  for (const list of byKm.values()) kept.push(...list.sort((a, b) => b[6] / (60 + Math.abs(b[1])) ** 2 - a[6] / (60 + Math.abs(a[1])) ** 2).slice(0, MAX_PER_KM))
  kept.sort((a, b) => a[0] - b[0])
  console.log(leg, rows.length, 'houses,', kept.length, 'kept,', adjusted, 'clipped/shifted off streets;', 'most per km', Math.max(...[...byKm.values()].map(list => list.length)))
  if (process.argv.includes('--count')) { console.log([...byKm].sort((a, b) => a[0] - b[0]).map(([km, l]) => `${km}:${l.length}`).join(' ')); continue }
  const heightM = kept.some(row => row[5] > 255 * UNIT.heightM) ? UNIT.highM : UNIT.heightM
  const byte = (v, unit) => Math.max(1, Math.min(255, Math.round(v / unit)))
  const steps = [], path = join(OUT, `${leg}.ts`)
  // The grid of the last bake stays, so that a new house does not move the others by half a step.
  const grid = existsSync(path) ? Number(readFileSync(path, 'utf8').match(/firstM: ([-\d.]+)/)[1]) : 0, firstM = grid + Math.floor((kept[0][0] - grid) / UNIT.alongM) * UNIT.alongM
  let last = 0
  const out = []
  for (const row of kept) {
    let along = Math.round((row[0] - firstM) / UNIT.alongM)
    // A gap longer than one byte holds: an entry without a size.
    while (along - last > 255) { last += 255; steps.push(255); out.push(null) }
    steps.push(along - last); last = along; out.push(row)
  }
  const side = out.map(row => (row ? Math.round(row[1] / UNIT.sideM) : 0) & 0xffff)
  const data = Buffer.from([...steps, ...side.map(v => v & 255), ...side.map(v => v >> 8), ...out.map(row => row ? Math.min(255, Math.floor(row[2] / Math.PI * 256)) : 0),
    ...out.map(row => row ? byte(row[3], UNIT.sizeM) : 0), ...out.map(row => row ? byte(row[4], UNIT.sizeM) : 0), ...out.map(row => row ? byte(row[5], heightM) : 0)]).toString('base64')
  const flags = Buffer.from(out.map(row => row ? row[7] : 0)).toString('base64')
  const text = `// Generated by tools/station-refs/portland/towns.mjs. Buildings: © OpenStreetMap contributors, ODbL 1.0.\nexport const TOWNS = {\n  firstM: ${firstM.toFixed(2)}, alongM: ${UNIT.alongM}, sideM: ${UNIT.sideM}, sizeM: ${UNIT.sizeM}, heightM: ${heightM}, count: ${out.length},\n  flags: '${flags}',\n  data: '${data}'\n} as const\n`
  writeFileSync(path, text)
  console.log(leg, (text.length / 1024).toFixed(0), 'KB,', (gzipSync(text).length / 1024).toFixed(0), 'KB gzip')
}

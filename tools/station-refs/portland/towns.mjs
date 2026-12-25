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
    osmium('tags-filter', '-O', '-o', buildings.at(-1), pbf, 'w/building', 'w/highway')
  }
  const all = join(raw, 'buildings.osm.pbf'), config = join(raw, 'pieces.json')
  osmium('merge', '-O', '-o', all, ...buildings)
  writeFileSync(config, JSON.stringify({ directory: raw, extracts: pieces.map(piece => {
    const lats = piece.points.map(p => p.lat), lons = piece.points.map(p => p.lon), dy = (REACH_M + 50) / EARTH_M, dx = dy / Math.cos(lats[0] * Math.PI / 180)
    return { output: `${piece.leg}-${piece.i}.osm.pbf`, bbox: [Math.min(...lons) - dx, Math.min(...lats) - dy, Math.max(...lons) + dx, Math.max(...lats) + dy] }
  }) }))
  osmium('extract', '-O', '-s', 'complete_ways', '-c', config, all)
  for (const piece of pieces) {
    const lines = osmium('export', '-f', 'geojsonseq', '-x', 'print_record_separator=false', '-a', 'type,id', '--geometry-types=polygon,linestring', join(raw, `${piece.leg}-${piece.i}.osm.pbf`)).toString().split('\n').filter(Boolean)
    const ways = lines.map(line => JSON.parse(line)).filter(f => f.properties['@type'] === 'way')
    const roads = ways.filter(f => f.properties.highway && f.geometry.type === 'LineString').map(({ properties: { '@id': id, highway, tunnel, oneway, lanes, width, surface, lane_markings, tracktype }, geometry }) => ({ id, highway, tunnel, oneway, lanes, width, surface, lane_markings, tracktype, points: geometry.coordinates }))
    writeFileSync(file(piece).replace('.json', '.roads.json'), JSON.stringify(roads))
    const elements = ways.filter(f => f.properties.building && f.geometry.type !== 'LineString').map(({ properties: { '@id': id, '@type': _, ...tags }, geometry: { type, coordinates } }) =>
      ({ id, tags, geometry: (type === 'MultiPolygon' ? coordinates[0][0] : coordinates[0]).map(([lon, lat]) => ({ lat, lon })) }))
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
const UNIT = { alongM: 1.25, sideM: 0.25, sizeM: 0.5, heightM: 0.5 }
const SKIP = /^(no|roof|greenhouse|carport|bridge|ruins|construction|shed|garage|garages|hut)$/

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

function buildingFlags(tags) {
  const b = String(tags.building ?? 'yes').toLowerCase()
  const rs = String(tags['roof:shape'] ?? '').toLowerCase()
  const bm = String(tags['building:material'] ?? '').toLowerCase()
  const kind = HOUSE_TYPES.test(b) ? 1 : MULTI_TYPES.test(b) ? 2 : COMM_TYPES.test(b) ? 3 : IND_TYPES.test(b) ? 4 : UTIL_TYPES.test(b) ? 5 : CIVIC_TYPES.test(b) ? 6 : 0
  const roof = ROOF_FLAT.test(rs) ? 1 : ROOF_GABLED.test(rs) ? 2 : ROOF_HIPPED.test(rs) ? 3 : (kind === 3 || kind === 4) ? 1 : (kind === 1 || kind === 5) ? 2 : 0
  const mat = MAT_BRICK.test(bm) ? 1 : MAT_WOOD.test(bm) ? 2 : MAT_CONCRETE.test(bm) ? 3 : 0
  return roof | (kind << 2) | (mat << 5)
}

function height(tags, area) {
  const own = Number.parseFloat(tags.height) || Number.parseFloat(tags['building:levels']) * 3 + 2.5
  if (own > 0) return Math.max(2.5, Math.min(120, own))
  const b = String(tags.building ?? 'yes').toLowerCase()
  if (/church|cathedral|chapel/.test(b)) return 14
  if (/apartments|office|hospital|dormitory|hotel/.test(b)) return 13.5
  if (HOUSE_TYPES.test(b)) return area < 75 ? 6 : area < 160 ? 7.5 : 8.5
  if (/industrial|warehouse|retail|supermarket|commercial/.test(b)) return area < 400 ? 7 : 8.5
  if (/school|university|public|civic/.test(b)) return 10.5
  return area < 45 ? 3.5 : area < 90 ? 6.5 : area < 260 ? 8 : area < 900 ? 9.5 : 9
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
const PLAIN_WIDTH_M = { 5: 5, 6: 5.5, 11: 3 }
const SOFT_SURFACE = new Set(['grass', 'ground', 'dirt', 'earth', 'mud', 'sand'])
const GRAVEL_SURFACE = new Set(['gravel', 'unpaved', 'compacted', 'fine_gravel', 'pebblestone'])
const TRACK_CLS = 11, MARKED_CLASS = 4, ONEWAY_BIT = 16, JUNCTION_BIT = 32, OWN_WIDTH_BIT = 64, WIDTH_UNIT_M = 0.25
const ROAD_REACH_M = 700, ROAD_STEP_M = 60, ROAD_FLAT_M = 0.8, ROAD_UNIT = { alongM: 0.5, sideM: 0.5 }
/** The streets of a station plan end here, so both overlap by some metres. */
const ROAD_STATION = { along: 322, side: 132 }
const SAME_STREET_M = 1.6, LAP_M = 4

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
    const head = b[i], count = b[i + 3]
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
      streets.push({ pts, run, minA, maxA, minS, maxS, total: run.at(-1) })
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

function mappedRoadWidth(way, cls) {
  const w = Number.parseFloat(String(way.width ?? '').replace(',', '.'))
  if (w >= 1.5 && w <= 25 && cls > 0) return w
  const lanes = Math.trunc(Number.parseFloat(String(way.lanes ?? '')) || 0)
  if (cls in PLAIN_WIDTH_M && !(lanes > 0 && cls < 9)) return PLAIN_WIDTH_M[cls]
  const ramp = way.highway.endsWith('_link')
  const count = lanes > 0 ? lanes : (ramp ? 1 : 2)
  if (cls === 0 && !ramp) return count * 3.5 + 1.0
  if (ramp) return count * 3.5 + 1.0
  return count * LANE_M[Math.min(cls, 5)] + 0.5
}

/** Drops points that lie on the line between their neighbours, and keeps a point every ROAD_STEP_M. */
function simplify(points) {
  const out = [points[0]]
  for (let i = 0; i < points.length - 1;) {
    let j = i + 1
    for (let k = i + 2; k < points.length; k++) {
      const [a, b] = [points[i], points[k]], n = Math.hypot(b.x - a.x, b.y - a.y)
      if (n > ROAD_STEP_M || points.slice(i + 1, k).some(p => Math.abs((p.x - a.x) * (b.y - a.y) - (p.y - a.y) * (b.x - a.x)) > ROAD_FLAT_M * n)) break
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
    const pieceWays = JSON.parse(readFileSync(file(piece).replace('.json', '.roads.json')))
    const arms = new Map(), widest = new Map()
    for (const way of pieceWays) {
      let cls = ROADS[way.highway]
      if (cls === undefined || (way.tunnel && way.tunnel !== 'no')) continue
      const surf = way.surface
      if ((cls === 5 || cls === 6) && (SOFT_SURFACE.has(surf) || GRAVEL_SURFACE.has(surf))) cls = TRACK_CLS
      const w = mappedRoadWidth(way, cls)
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
      let run = [], runPlain = 0
      const close = () => { if (run.length > 1) rows.push({ cls, oneway, junction: Boolean(runPlain), widthM, points: simplify(run) }); run = [] }
      for (let di = 0; di < dense.length; di++) {
        const [x, y] = dense[di]
        if (Math.min(...[0, .25, .5, .75, 1].map(u => { const p = rail[Math.round(u * (rail.length - 1))]; return Math.hypot(p[0] - x, p[1] - y) })) > PIECE_M / 2 + ROAD_REACH_M) { close(); continue }
        const at = place(rail, x, y, north), side = at.dx * at.ty - at.dy * at.tx, along = s(at.journey)
        const outside = at.off > ROAD_REACH_M || at.end || at.journey < own[0] || at.journey > own[1]
        const bed = side > 0 ? side < CLEAR_M.right - 2 + half : -side < CLEAR_M.left - 2 + half
        const station = sitesHere.some(site => Math.abs(along + site.d) < (site.groundFit ? ROAD_STATION.along : HALL_M) && Math.abs(side) < (site.groundFit ? ROAD_STATION.side : HALL_M))
        const inModel = !north && pike.has(way.id) && at.journey < 8330 && Math.abs(side) < 199
        const done = held.length > 0 && coveredByCrossing(along, side, held)
        if (outside || bed || station || inModel || done) { close(); continue }
        if (run.length > 0 && plain[di] !== runPlain) {
          const last = run.at(-1)
          close()
          run.push(last)
        }
        runPlain = plain[di]
        run.push({ x, y, along, side })
      }
      close()
    }
  }
  return rows
}

function writeRoads(leg, rows) {
  const q = rows.map(({ cls, oneway, junction, widthM, points }) => ({
    head: cls + (oneway ? ONEWAY_BIT : 0) + (junction ? JUNCTION_BIT : 0) + OWN_WIDTH_BIT,
    widthByte: Math.max(1, Math.min(255, Math.round(widthM / WIDTH_UNIT_M))),
    points: points.map(p => [Math.round(p.along / ROAD_UNIT.alongM), Math.round(p.side / ROAD_UNIT.sideM)])
  }))
  const parts = q.flatMap(({ head, widthByte, points }) => {
    const out = [[points[0]]]
    points.slice(1).forEach((p, i) => {
      const [a, b] = [points[i], p], n = Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) / 127)
      // On the inner side of a bend, two near points can lie far apart along the line: a new row starts there.
      if (n > 1) { out.push([p]); return }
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
  const text = `// Generated by tools/station-refs/portland/towns.mjs. Streets: © OpenStreetMap contributors, ODbL 1.0.\nexport const ROADS = {\n  firstM: ${(first * ROAD_UNIT.alongM).toFixed(1)}, alongM: ${ROAD_UNIT.alongM}, sideM: ${ROAD_UNIT.sideM},\n  data: '${Buffer.from(bytes).toString('base64')}'\n} as const\n`
  writeFileSync(join(OUT, `${leg}Roads.ts`), text)
  const km = rows.reduce((sum, { points }) => sum + points.reduce((l, p, i) => i ? l + Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y) : 0, 0), 0) / 1000
  console.log(leg, parts.length, 'streets,', km.toFixed(0), 'km,', (text.length / 1024).toFixed(0), 'KB,', (gzipSync(text).length / 1024).toFixed(0), 'KB gzip')
}

mkdirSync(OUT, { recursive: true })
const only = process.argv.includes('--leg') ? process.argv[process.argv.indexOf('--leg') + 1] : null
for (const [leg, line] of Object.entries(legs)) {
  if (only && leg !== only) continue
  const north = leg !== 'west', seen = new Set(), rows = []
  // Metres along the game line from Boston South, in the direction of increasing s.
  const s = journey => north ? journey - 2 * portlandGeometry.stop : -journey
  writeRoads(leg, bakeRoads(leg, north, s))
  if (process.argv.includes('--roads')) continue
  for (const piece of pieces.filter(p => p.leg === leg)) {
    if (!existsSync(file(piece))) throw new Error(`Run with --fetch first: ${file(piece)} is missing`)
    const { lat: lat0, lon: lon0 } = piece.points[0], kx = EARTH_M * Math.cos(lat0 * Math.PI / 180)
    const local = p => [(p.lon - lon0) * kx, (p.lat - lat0) * EARTH_M]
    const rail = piece.points.map(p => [...local(p), p.journey]), stations = sites.filter(site => (site.leg === 'north') === north && Boolean(site.coast) === coastOnly).map(site => [...local({ lat: site.trackLat, lon: site.trackLon }), site.d, site.groundFit])
    for (const { id, tags = {}, geometry } of JSON.parse(readFileSync(file(piece))).elements) {
      if (seen.has(id) || !geometry || geometry.length < 4 || SKIP.test(tags.building) || tags.location === 'underground') continue
      const ring = geometry.slice(0, -1).map(local), b = box(ring)
      if (!b) continue
      const at = place(rail, b.x, b.y, north)
      if (at.off > REACH_M || at.end || b.area < (at.off < NEAR_M ? NEAR_AREA_M2 : FAR_AREA_M2)) continue
      const drawn = stations.some(([x, y, d, fit]) => ring.some(p => Math.hypot(p[0] - x, p[1] - y) < (fit ? STATION_M : HALL_M)) &&
        (!fit || ring.every(p => { const q = place(rail, ...p, north); return q.off < STRIP_M && Math.abs(s(q.journey) + d) < STRIP_ALONG_M })))
      if (drawn) continue
      seen.add(id)
      const lateral = at.dx * at.ty - at.dy * at.tx
      // Clockwise from the heading of the line, seen from above.
      const turn = (((Math.atan2(at.ty, at.tx) - Math.atan2(b.uy, b.ux)) % Math.PI) + Math.PI) % Math.PI
      const half = Math.abs(Math.sin(turn)) * b.lu / 2 + Math.abs(Math.cos(turn)) * b.lv / 2
      if (Math.abs(lateral) - half < (lateral > 0 ? CLEAR_M.right : CLEAR_M.left)) continue
      rows.push([s(at.journey), lateral, turn, b.lu, b.lv, height(tags, b.area), b.area, buildingFlags(tags)])
    }
  }
  const byKm = Map.groupBy(rows, row => Math.floor(row[0] / 1000)), kept = []
  for (const list of byKm.values()) kept.push(...list.sort((a, b) => b[6] / (60 + Math.abs(b[1])) ** 2 - a[6] / (60 + Math.abs(a[1])) ** 2).slice(0, MAX_PER_KM))
  kept.sort((a, b) => a[0] - b[0])
  console.log(leg, rows.length, 'houses,', kept.length, 'kept;', 'most per km', Math.max(...[...byKm.values()].map(list => list.length)))
  if (process.argv.includes('--count')) { console.log([...byKm].sort((a, b) => a[0] - b[0]).map(([km, l]) => `${km}:${l.length}`).join(' ')); continue }
  const byte = (v, unit) => Math.max(1, Math.min(255, Math.round(v / unit)))
  const steps = [], firstM = kept[0][0]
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
    ...out.map(row => row ? byte(row[3], UNIT.sizeM) : 0), ...out.map(row => row ? byte(row[4], UNIT.sizeM) : 0), ...out.map(row => row ? byte(row[5], UNIT.heightM) : 0)]).toString('base64')
  const flags = Buffer.from(out.map(row => row ? row[7] : 0)).toString('base64')
  const text = `// Generated by tools/station-refs/portland/towns.mjs. Buildings: © OpenStreetMap contributors, ODbL 1.0.\nexport const TOWNS = {\n  firstM: ${firstM.toFixed(2)}, alongM: ${UNIT.alongM}, sideM: ${UNIT.sideM}, sizeM: ${UNIT.sizeM}, heightM: ${UNIT.heightM}, count: ${out.length},\n  flags: '${flags}',\n  data: '${data}'\n} as const\n`
  writeFileSync(join(OUT, `${leg}.ts`), text)
  console.log(leg, (text.length / 1024).toFixed(0), 'KB,', (gzipSync(text).length / 1024).toFixed(0), 'KB gzip')
}

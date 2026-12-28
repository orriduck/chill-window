#!/usr/bin/env node
/**
 * Reusable OSM building gap-filler for open-leg `src/generated/lines/<LEG>/towns.ts`.
 *
 * When a stretch of an open leg is missing building footprints (e.g. Providence I-95
 * corridor km 175.0-180.0 where `providence.json` ends at ~2.06 km from the station
 * and `towns.ts` only has sparse buildings), this script projects real OSM building
 * polygons into `(past, lateralM, turn, lengthM, widthM, heightM, flags)`, skips any
 * footprint overlapping the tracks, drawn roads/crossings, existing houses, or the
 * destination station kit, and re-encodes `towns.ts` in the exact `legtowns.py` format.
 *
 * usage:
 *   node tools/station-refs/fillLegBuildings.mjs \
 *     --leg new-haven-providence \
 *     --from-station new-haven-union \
 *     --buildings /tmp/cw-hero-pvd-i95/pvd-i95-bld.geojsonl \
 *     --km-from 177.5 --km-to 180.0 \
 *     --kit providence \
 *     [--side-m 580] [--dry-run]
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { loadSourceModules } from '../../scripts/lib/ssr.mjs'
import { openWorld, latLonOf } from './lib/openLine.mjs'

const ROOT = resolve(import.meta.dirname, '../..')

function arg(name, fallback = null) {
  const i = process.argv.indexOf(`--${name}`)
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback
}

const legName = arg('leg')
const fromStation = arg('from-station')
const bldPath = arg('buildings')
const kmFrom = Number(arg('km-from'))
const kmTo = Number(arg('km-to'))
const sideLimit = Number(arg('side-m', '580'))
const kitName = arg('kit')
const centerlinePath = arg('centerline')
const dryRun = process.argv.includes('--dry-run')

if (!legName || !fromStation || !bldPath || !Number.isFinite(kmFrom) || !Number.isFinite(kmTo)) {
  console.error('usage: node fillLegBuildings.mjs --leg LEG --from-station ID --buildings GEOJSONL --km-from KM --km-to KM [--kit ID] [--side-m 580] [--dry-run]')
  process.exit(1)
}

const SKIP_BLDG = new Set(['no', 'roof', 'ruins', 'construction', 'bridge', 'carport', 'greenhouse', 'transformer_tower', 'kiosk', 'toilets', 'digester', 'silo'])
const HOUSE_TYPES = new Set(['house', 'detached', 'semidetached_house', 'terrace', 'bungalow', 'residential'])
const FLAT_FLAG = 4
const PITCH_FLAG = 8

function inferHeight(tags, area) {
  const hRaw = String(tags.height ?? '').replace(/[^0-9.]/g, '')
  const hNum = hRaw ? Number(hRaw) : 0
  if (hNum > 2 && hNum < 200) return Math.max(3.5, Math.min(80, hNum))
  const lvRaw = String(tags['building:levels'] ?? '').replace(/[^0-9.]/g, '')
  const lvNum = lvRaw ? Number(lvRaw) : 0
  if (lvNum > 0 && lvNum < 60) return Math.max(3.5, Math.min(80, lvNum * 3.1 + 2.2))
  const b = String(tags.building ?? 'yes').toLowerCase()
  if (b === 'church' || b === 'cathedral' || b === 'chapel') return 14
  if (b === 'apartments' || b === 'office' || b === 'hospital' || b === 'hotel' || b === 'dormitory') return area > 500 ? 15 : 12
  if (b === 'garage' || b === 'garages' || b === 'shed' || b === 'hut') return 3.5
  if (b === 'industrial' || b === 'warehouse' || b === 'retail' || b === 'supermarket' || b === 'commercial') return area < 400 ? 7.5 : 9.5
  if (b === 'school' || b === 'university' || b === 'public' || b === 'civic') return 11.5
  if (HOUSE_TYPES.has(b)) return area < 75 ? 6.5 : area < 160 ? 8.0 : 9.5
  return area < 45 ? 4.0 : area < 95 ? 7.0 : area < 260 ? 8.5 : area < 900 ? 10.0 : 9.5
}

function inferFlags(tags, area) {
  const b = String(tags.building ?? 'yes').toLowerCase()
  if (b === 'industrial' || b === 'warehouse' || b === 'retail' || b === 'supermarket' || b === 'commercial' || b === 'office' || b === 'hospital' || b === 'school') return FLAT_FLAG
  if (HOUSE_TYPES.has(b)) return PITCH_FLAG
  return area > 900 ? FLAT_FLAG : 0
}

function polyArea(pts) {
  let s = 0
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length
    s += pts[i][0] * pts[j][1] - pts[j][0] * pts[i][1]
  }
  return Math.abs(s) / 2
}

/** Simple oriented bounding box using longest edge direction. */
function obb(pts) {
  let bestLen = -1, bx = 1, by = 0
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length
    const dx = pts[j][0] - pts[i][0], dy = pts[j][1] - pts[i][1]
    const l = Math.hypot(dx, dy)
    if (l > bestLen) { bestLen = l; bx = dx / l; by = dy / l }
  }
  const nx = -by, ny = bx
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity
  for (const [x, y] of pts) {
    const u = x * bx + y * by, v = x * nx + y * ny
    if (u < u0) u0 = u
    if (u > u1) u1 = u
    if (v < v0) v0 = v
    if (v > v1) v1 = v
  }
  let lu = u1 - u0, lv = v1 - v0
  let ux = bx, uy = by
  if (lv > lu) { const t = lu; lu = lv; lv = t; ux = nx; uy = ny }
  const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2
  const cx = bx * cu + nx * cv, cy = by * cu + ny * cv
  return { cx, cy, ux, uy, lu, lv }
}

const w = await openWorld()
const leg = w.legs.find((l) => l.from === fromStation)
if (!leg) throw new Error(`Leg not found for from-station: ${fromStation}`)

const townsRel = `/src/generated/lines/${legName}/towns.ts`
const roadsRel = `/src/generated/lines/${legName}/roads.ts`
const crossRel = `/src/generated/lines/${legName}/crossings.ts`
const { server, modules } = await loadSourceModules([
  townsRel,
  roadsRel,
  crossRel,
  '/src/world/stations/legTowns.ts',
  '/src/world/stations/legRoads.ts',
  '/src/world/crossings.ts',
])
const [{ TOWNS }, { ROADS }, { CROSSINGS }, { decodeTowns }, { decodeRoads }, { decodeCrossings }] = modules
await server.close()

const existing = decodeTowns(TOWNS)
const townRoads = decodeRoads(ROADS)
const crossings = decodeCrossings(CROSSINGS)

// Sample leg centerline every 10 m across [kmFrom-0.2 .. kmTo+0.2]
const startM = Math.max(0, kmFrom * 1000 - 200)
const endM = Math.min(leg.toS - leg.fromS, kmTo * 1000 + 200)
const refLat = latLonOf(w, leg, leg.fromS + (startM + endM) / 2, 0).lat
const mPerLat = 111195
const mPerLon = 111195 * Math.cos(refLat * Math.PI / 180)
const toEN = (lat, lon) => [lon * mPerLon, lat * mPerLat]

const cl = []
if (centerlinePath) {
  const rawCl = JSON.parse(readFileSync(centerlinePath, 'utf8'))
  for (let i = 0; i < rawCl.length; i++) {
    const a = rawCl[Math.max(0, i - 1)], b = rawCl[Math.min(rawCl.length - 1, i + 1)]
    const [ex, ny] = toEN(rawCl[i].lat, rawCl[i].lon)
    const [ax, ay] = toEN(a.lat, a.lon), [bx, by] = toEN(b.lat, b.lon)
    cl.push({ m: rawCl[i].past, ex, ny, bearing: Math.atan2(bx - ax, by - ay) })
  }
  console.log(`[cl] loaded exact surveyed/OSM centerline: ${cl.length} pts [${cl[0].m.toFixed(0)}..${cl[cl.length - 1].m.toFixed(0)}]`)
} else {
  for (let m = startM; m <= endM; m += 10) {
    const ll = latLonOf(w, leg, leg.fromS + m, 0)
    const [ex, ny] = toEN(ll.lat, ll.lon)
    cl.push({ m, ex, ny, bearing: ll.bearing })
  }
}
function project(ex, ny) {
  let best = 0, bestD = Infinity
  for (let i = 0; i < cl.length; i++) {
    const d = Math.hypot(cl[i].ex - ex, cl[i].ny - ny)
    if (d < bestD) { bestD = d; best = i }
  }
  const c = cl[best]
  // Forward unit vector (east, north)
  const fx = Math.sin(c.bearing), fy = Math.cos(c.bearing)
  const rx = fy, ry = -fx
  const dx = ex - c.ex, dy = ny - c.ny
  return { past: c.m + dx * fx + dy * fy, lat: dx * rx + dy * ry, fx, fy, rx, ry }
}

// Build fast spatial index of roads & crossings in (past, lat) space (skip cls>=8 driveways/service/footways)
const segs = []
for (const r of townRoads.roads) {
  if (r.cls >= 8) continue
  if (r.to < kmFrom * 1000 - 150 || r.from > kmTo * 1000 + 150) continue
  for (let i = 1; i < r.points.length; i++) {
    const a = r.points[i - 1], b = r.points[i]
    const ax = Array.isArray(a) ? a[0] : a.past, ay = Array.isArray(a) ? a[1] : a.lat
    const bx = Array.isArray(b) ? b[0] : b.past, by = Array.isArray(b) ? b[1] : b.lat
    segs.push([ax, ay, bx, by, r.halfM ?? 3.5])
  }
}
for (const c of crossings) {
  if (c.to < kmFrom * 1000 - 150 || c.from > kmTo * 1000 + 150) continue
  for (let i = 1; i < c.points.length; i++) {
    const a = c.points[i - 1], b = c.points[i]
    segs.push([a.past, a.lat, b.past, b.lat, (c.halfM ?? 4.0) + 1.0])
  }
}
function hitsRoadPoint(past, lat, padExtra = 0) {
  for (let i = 0; i < segs.length; i++) {
    const [ax, ay, bx, by, hm] = segs[i]
    const pad = hm + padExtra
    if (past < Math.min(ax, bx) - pad || past > Math.max(ax, bx) + pad) continue
    if (lat < Math.min(ay, by) - pad || lat > Math.max(ay, by) + pad) continue
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy
    const t = l2 > 1e-6 ? Math.max(0, Math.min(1, ((past - ax) * dx + (lat - ay) * dy) / l2)) : 0
    if (Math.hypot(past - (ax + dx * t), lat - (ay + dy * t)) < pad) return true
  }
  return false
}
function hitsRoadBox(past, lat, turn, lu, lv) {
  // Check center + 4 inset core points so large schools/apartments aren't over-filtered by grazing narrow streets,
  // while still rejecting any building whose footprint core sits directly on a carriageway.
  const c = Math.cos(turn), s = Math.sin(turn)
  const hu = Math.max(0, lu * 0.25), hv = Math.max(0, lv * 0.25)
  const pts = [
    [0, 0],
    [hu, hv], [hu, -hv], [-hu, hv], [-hu, -hv],
  ]
  for (const [u, v] of pts) {
    const px = past + u * c - v * s
    const py = lat + u * s + v * c
    if (hitsRoadPoint(px, py, 0)) return true
  }
  return false
}

// Optional station kit exclusion box (so we never double-draw inside providence.json)
let kitBox = null
if (kitName) {
  const kitPath = resolve(ROOT, `public/stations/${kitName}.json`)
  const osmPath = resolve(ROOT, `docs/landscape/stations/osm/${kitName}.json`)
  const kit = JSON.parse(readFileSync(kitPath, 'utf8'))
  const osm = JSON.parse(readFileSync(osmPath, 'utf8'))
  const [klat, klon] = osm.frame.origin
  const b = (kit.travelBearingDeg * Math.PI) / 180
  let minA = Infinity, maxA = -Infinity, minL = Infinity, maxL = -Infinity
  for (const row of kit.b ?? []) {
    for (let i = 1; i + 1 < row.length; i += 2) {
      if (row[i] < minA) minA = row[i]
      if (row[i] > maxA) maxA = row[i]
      if (row[i + 1] < minL) minL = row[i + 1]
      if (row[i + 1] > maxL) maxL = row[i + 1]
    }
  }
  kitBox = { klat, klon, b, minA, maxA, minL, maxL }
  console.log(`[kit] ${kitName} building bounds: along=[${minA}..${maxA}] lat=[${minL}..${maxL}]`)
}
function inKit(lat, lon) {
  if (!kitBox) return false
  const dN = (lat - kitBox.klat) * mPerLat
  const dE = (lon - kitBox.klon) * mPerLon
  const a = dN * Math.cos(kitBox.b) + dE * Math.sin(kitBox.b)
  const l = -dN * Math.sin(kitBox.b) + dE * Math.cos(kitBox.b)
  return a >= kitBox.minA && a <= kitBox.maxA && l >= kitBox.minL && l <= kitBox.maxL
}

// Track existing houses in target window to avoid duplicates
const existingNear = existing.filter((h) => h.past >= kmFrom * 1000 - 50 && h.past <= kmTo * 1000 + 50 && h.lengthM > 0)
const added = []
let skippedRoad = 0, skippedKit = 0, skippedDup = 0, skippedSmall = 0

for (const rawLine of readFileSync(bldPath, 'utf8').split('\n')) {
  const line = rawLine.replace(/^\x1e/, '').trim()
  if (!line) continue
  const f = JSON.parse(line)
  const tags = f.properties ?? {}
  if (SKIP_BLDG.has(String(tags.building ?? 'yes').toLowerCase())) continue
  const g = f.geometry
  if (!g) continue
  const ring = g.type === 'MultiPolygon' ? g.coordinates[0][0] : g.type === 'Polygon' ? g.coordinates[0] : null
  if (!ring || ring.length < 4) continue
  const pts = ring.slice(0, -1).map(([lon, lat]) => toEN(lat, lon))
  const area = polyArea(pts)
  if (area < 32) { skippedSmall++; continue }
  const { cx, cy, ux, uy, lu, lv } = obb(pts)
  if (lu < 4 || lv < 3) { skippedSmall++; continue }
  const cLat = cy / mPerLat, cLon = cx / mPerLon
  if (inKit(cLat, cLon)) { skippedKit++; continue }
  const pr = project(cx, cy)
  if (pr.past < kmFrom * 1000 || pr.past > kmTo * 1000) continue
  if (Math.abs(pr.lat) > sideLimit) continue
  // Angle clockwise from track forward heading
  const dotF = ux * pr.fx + uy * pr.fy
  const dotR = ux * pr.rx + uy * pr.ry
  const turn = ((Math.atan2(dotR, dotF) % Math.PI) + Math.PI) % Math.PI
  const reachLat = Math.abs(Math.sin(turn)) * lu / 2 + Math.abs(Math.cos(turn)) * lv / 2
  const clearTrack = pr.lat > 0 ? 14 : 14
  if (Math.abs(pr.lat) - reachLat < clearTrack) { skippedRoad++; continue }
  if (hitsRoadBox(pr.past, pr.lat, turn, lu, lv)) { skippedRoad++; continue }
  if (existingNear.some((h) => Math.hypot(h.past - pr.past, h.lateralM - pr.lat) < 6)) { skippedDup++; continue }
  added.push({
    past: pr.past,
    lateralM: pr.lat,
    turn,
    lengthM: Math.min(lu, 255 * TOWNS.sizeM),
    widthM: Math.min(lv, 255 * TOWNS.sizeM),
    heightM: inferHeight(tags, area),
    flags: inferFlags(tags, area),
  })
}

console.log(`[fill] existing=${existing.length} added=${added.length} (skipped: road/track=${skippedRoad}, kit=${skippedKit}, dup=${skippedDup}, small=${skippedSmall})`)
if (dryRun || added.length === 0) process.exit(0)

// Merge & re-encode identically to legtowns.py
const merged = [
  ...existing.filter((h) => h.lengthM > 0 && h.widthM > 0 && h.heightM > 0),
  ...added,
].sort((a, b) => a.past - b.past)

const first = merged[0].past
const alongM = TOWNS.alongM, sideM = TOWNS.sideM, sizeM = TOWNS.sizeM, heightM = TOWNS.heightM
const rows = []
let prevAlong = 0
for (const h of merged) {
  const target = Math.max(prevAlong, Math.round((h.past - first) / alongM))
  let diff = target - prevAlong
  while (diff > 255) {
    rows.push({ step: 255, lat: 0, turn: 0, len: 0, wid: 0, hei: 0, flags: 0 })
    prevAlong += 255
    diff -= 255
  }
  rows.push({
    step: diff,
    lat: Math.max(-32767, Math.min(32767, Math.round(h.lateralM / sideM))),
    turn: Math.max(0, Math.min(255, Math.floor((h.turn / Math.PI) * 256))),
    len: Math.max(1, Math.min(255, Math.round(h.lengthM / sizeM))),
    wid: Math.max(1, Math.min(255, Math.round(h.widthM / sizeM))),
    hei: Math.max(1, Math.min(255, Math.round(h.heightM / heightM))),
    flags: h.flags ?? 0,
  })
  prevAlong = target
}
const n = rows.length
const buf = Buffer.alloc(n * 7)
const fl = Buffer.alloc(n)
for (let i = 0; i < n; i++) {
  const r = rows[i]
  buf[i] = r.step
  buf[n + i] = r.lat & 255
  buf[2 * n + i] = (r.lat >> 8) & 255
  buf[3 * n + i] = r.turn
  buf[4 * n + i] = r.len
  buf[5 * n + i] = r.wid
  buf[6 * n + i] = r.hei
  fl[i] = r.flags
}

const townsPath = resolve(ROOT, `src/generated/lines/${legName}/towns.ts`)
const header = readFileSync(townsPath, 'utf8').split('\n')[0]
const out = `${header}\nexport const TOWNS = {\n  firstM: ${first.toFixed(2)}, alongM: ${alongM}, sideM: ${sideM}, sizeM: ${sizeM}, heightM: ${heightM}, count: ${n},\n  flags: '${fl.toString('base64')}',\n  data: '${buf.toString('base64')}'\n} as const\n`
writeFileSync(townsPath, out)
console.log(`[done] wrote ${townsPath} (${merged.length} houses, ${n} rows, ${out.length} bytes)`)

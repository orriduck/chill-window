#!/usr/bin/env node
/**
 * Reusable OSM ground-polygon extractor for open-leg corridors (outside station kits).
 *
 * Projects real OSM polygons (`amenity=parking`, `landuse=commercial|retail|industrial`,
 * `leisure=park|pitch|playground|recreation_ground`, `landuse=grass|village_green`)
 * into track-relative `(past, lateralM)` space and writes a compact lazy-loaded
 * module `src/generated/lines/<LEG>/groundPolys.ts`.
 *
 * Format of each entry in `GROUND_POLYS`:
 *   [kindCode, past0, lat0, past1, lat1, ...]
 *   kindCode:
 *     0 = parking      (asphalt surface lot)
 *     1 = commercial   (paved commercial/retail plaza apron)
 *     2 = industrial   (weathered concrete/gravel industrial apron)
 *     3 = park         (green park / pitch / playground turf)
 *
 * usage:
 *   node tools/station-refs/extractGroundPolygons.mjs \
 *     --leg new-haven-providence \
 *     --from-station new-haven-union \
 *     --input /tmp/cw-hero-pvd-i95/pvd-i95-ground.geojsonl \
 *     --km-from 177.5 --km-to 180.0 \
 *     [--side-m 580] [--kit providence] [--dry-run]
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { openWorld, latLonOf } from './lib/openLine.mjs'

const ROOT = resolve(import.meta.dirname, '../..')

function arg(name, fallback = null) {
  const i = process.argv.indexOf(`--${name}`)
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback
}

const legName = arg('leg')
const fromStation = arg('from-station')
const inputPath = arg('input')
const kmFrom = Number(arg('km-from'))
const kmTo = Number(arg('km-to'))
const sideLimit = Number(arg('side-m', '580'))
const kitName = arg('kit')
const centerlinePath = arg('centerline')
const dryRun = process.argv.includes('--dry-run')

if (!legName || !fromStation || !inputPath || !Number.isFinite(kmFrom) || !Number.isFinite(kmTo)) {
  console.error('usage: node extractGroundPolygons.mjs --leg LEG --from-station ID --input GEOJSONL --km-from KM --km-to KM [--side-m 580] [--kit ID] [--dry-run]')
  process.exit(1)
}

function classifyGround(props) {
  if (props.amenity === 'parking') return 0
  if (props.landuse === 'commercial' || props.landuse === 'retail') return 1
  if (props.landuse === 'industrial' || props.landuse === 'construction') return 2
  if (
    props.leisure === 'park' ||
    props.leisure === 'pitch' ||
    props.leisure === 'playground' ||
    props.leisure === 'recreation_ground' ||
    props.landuse === 'grass' ||
    props.landuse === 'village_green'
  ) return 3
  return -1
}

function polyArea(pts) {
  let s = 0
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length
    s += pts[i][0] * pts[j][1] - pts[j][0] * pts[i][1]
  }
  return Math.abs(s) / 2
}

/** Drop consecutive points closer than `minStepM` (keeps polygons crisp & compact). */
function simplify(pts, minStepM = 1.5) {
  if (pts.length <= 4) return pts
  const out = [pts[0]]
  for (let i = 1; i < pts.length; i++) {
    const prev = out[out.length - 1]
    if (Math.hypot(pts[i][0] - prev[0], pts[i][1] - prev[1]) >= minStepM) out.push(pts[i])
  }
  if (out.length > 3) {
    const first = out[0], last = out[out.length - 1]
    if (Math.hypot(first[0] - last[0], first[1] - last[1]) < minStepM) out.pop()
  }
  return out
}

const w = await openWorld()
const leg = w.legs.find((l) => l.from === fromStation)
if (!leg) throw new Error(`Leg not found for from-station: ${fromStation}`)

const startM = Math.max(0, kmFrom * 1000 - 200)
const endM = Math.min(leg.toS - leg.fromS, kmTo * 1000 + 200)
const refLat = latLonOf(w, leg, leg.fromS + (startM + endM) / 2, 0).lat
const mPerLat = 111195
const mPerLon = 111195 * Math.cos((refLat * Math.PI) / 180)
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
  const fx = Math.sin(c.bearing), fy = Math.cos(c.bearing)
  const rx = fy, ry = -fx
  const dx = ex - c.ex, dy = ny - c.ny
  return [c.m + dx * fx + dy * fy, dx * rx + dy * ry]
}

// Optional station kit exclusion box so we never overlap station-kit ground polygons.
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
}
function inKit(lat, lon) {
  if (!kitBox) return false
  const dN = (lat - kitBox.klat) * mPerLat
  const dE = (lon - kitBox.klon) * mPerLon
  const a = dN * Math.cos(kitBox.b) + dE * Math.sin(kitBox.b)
  const l = -dN * Math.sin(kitBox.b) + dE * Math.cos(kitBox.b)
  return a >= kitBox.minA && a <= kitBox.maxA && l >= kitBox.minL && l <= kitBox.maxL
}

// Render priority: park (3) / commercial (1) / industrial (2) first, parking (0) on top.
const polys = []
const counts = [0, 0, 0, 0]
for (const rawLine of readFileSync(inputPath, 'utf8').split('\n')) {
  const line = rawLine.replace(/^\x1e/, '').trim()
  if (!line) continue
  const f = JSON.parse(line)
  const kind = classifyGround(f.properties ?? {})
  if (kind < 0) continue
  const g = f.geometry
  if (!g) continue
  const ring = g.type === 'MultiPolygon' ? g.coordinates[0][0] : g.type === 'Polygon' ? g.coordinates[0] : null
  if (!ring || ring.length < 4) continue
  const ptsEN = ring.slice(0, -1).map(([lon, lat]) => toEN(lat, lon))
  const area = polyArea(ptsEN)
  const minArea = kind === 0 ? 120 : 250
  if (area < minArea) continue

  const cLat = ptsEN.reduce((s, p) => s + p[1], 0) / ptsEN.length / mPerLat
  const cLon = ptsEN.reduce((s, p) => s + p[0], 0) / ptsEN.length / mPerLon
  if (inKit(cLat, cLon)) continue

  const proj = simplify(ptsEN.map(([ex, ny]) => project(ex, ny)), 1.5)
  if (proj.length < 3) continue
  const minP = Math.min(...proj.map((p) => p[0]))
  const maxP = Math.max(...proj.map((p) => p[0]))
  if (maxP < kmFrom * 1000 || minP > kmTo * 1000) continue
  const minAbsL = Math.min(...proj.map((p) => Math.abs(p[1])))
  const maxAbsL = Math.max(...proj.map((p) => Math.abs(p[1])))
  if (minAbsL > sideLimit) continue
  // Keep polygons outside the active railbed clearance (10 m) so asphalt never paints over ballast.
  if (maxAbsL < 12) continue
  const clamped = proj.map(([p, l]) => [
    Math.round(p * 2) / 2,
    Math.round(Math.max(-sideLimit, Math.min(sideLimit, l)) * 2) / 2,
  ])
  // Skip huge whole-neighborhood commercial/industrial zones (> 120k m²) that swallow roads/yards.
  if ((kind === 1 || kind === 2) && area > 120_000) continue
  counts[kind]++
  polys.push({ kind, area, minP, maxP, row: [kind, ...clamped.flat()] })
}

// Sort so larger backdrop landuse draws first and smaller parking lots / pitches layer cleanly on top.
polys.sort((a, b) => b.area - a.area)
console.log(`[ground] ${legName} km ${kmFrom}-${kmTo}: total=${polys.length} (parking=${counts[0]}, commercial=${counts[1]}, industrial=${counts[2]}, park=${counts[3]})`)
if (dryRun || polys.length === 0) process.exit(0)

const outPath = resolve(ROOT, `src/generated/lines/${legName}/groundPolys.ts`)
const header = `// Generated by tools/station-refs/extractGroundPolygons.mjs. Ground cover: © OpenStreetMap contributors, ODbL 1.0.`
const body = `${header}\n/** Open-leg OSM ground polygons: [kindCode (0=parking,1=commercial,2=industrial,3=park), past0, lat0, ...] in metres. */\nexport const GROUND_POLYS: readonly (readonly number[])[] = [\n${polys.map((p) => `  [${p.row.join(',')}]`).join(',\n')}\n]\n`
writeFileSync(outPath, body)
console.log(`[done] wrote ${outPath} (${body.length} bytes, ${polys.length} polygons)`)

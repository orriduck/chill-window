#!/usr/bin/env node
/**
 * The real houses beside the line between Boston and Portland, for LegTowns: src/world/boston/portland/towns/<leg>.ts.
 *
 *   node tools/station-refs/portland/towns.mjs --fetch   # cuts the state files of Geofabrik into .cache/portland-towns/ (needs osmium)
 *   node tools/station-refs/portland/towns.mjs           # bakes from that cache
 *
 * A house is a box in line coordinates: metres along the game line, metres right of it, and its turn.
 * The stations draw their own houses, so the towns start where a station ends.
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
const STATES = ['massachusetts', 'new-hampshire', 'maine']

const vite = await createServer({ root: ROOT, server: { middlewareMode: true, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } })
const { westMap, northMap } = await vite.ssrLoadModule('/src/world/boston/portland/route.ts')
await vite.close()
const legs = { west: westMap, north: northMap }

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
    osmium('tags-filter', '-O', '-o', buildings.at(-1), pbf, 'w/building')
  }
  const all = join(raw, 'buildings.osm.pbf'), config = join(raw, 'pieces.json')
  osmium('merge', '-O', '-o', all, ...buildings)
  writeFileSync(config, JSON.stringify({ directory: raw, extracts: pieces.map(piece => {
    const lats = piece.points.map(p => p.lat), lons = piece.points.map(p => p.lon), dy = (REACH_M + 50) / EARTH_M, dx = dy / Math.cos(lats[0] * Math.PI / 180)
    return { output: `${piece.leg}-${piece.i}.osm.pbf`, bbox: [Math.min(...lons) - dx, Math.min(...lats) - dy, Math.max(...lons) + dx, Math.max(...lats) + dy] }
  }) }))
  osmium('extract', '-O', '-s', 'complete_ways', '-c', config, all)
  for (const piece of pieces) {
    const lines = osmium('export', '-f', 'geojsonseq', '-x', 'print_record_separator=false', '-a', 'type,id', '--geometry-types=polygon', join(raw, `${piece.leg}-${piece.i}.osm.pbf`)).toString().split('\n').filter(Boolean)
    const elements = lines.map(line => JSON.parse(line)).filter(f => f.properties['@type'] === 'way').map(({ properties: { '@id': id, '@type': _, ...tags }, geometry: { type, coordinates } }) =>
      ({ id, tags, geometry: (type === 'MultiPolygon' ? coordinates[0][0] : coordinates[0]).map(([lon, lat]) => ({ lat, lon })) }))
    writeFileSync(file(piece), JSON.stringify({ elements }))
    console.log(piece.leg, piece.i, elements.length, 'buildings')
  }
}

const { portlandGeometry } = await (async () => {
  const v = await createServer({ root: ROOT, server: { middlewareMode: true, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } })
  try { return await v.ssrLoadModule('/src/world/boston/portland/geometry.ts') } finally { await v.close() }
})()
const sites = JSON.parse(readFileSync(join(ROOT, 'src/world/boston/portland/sites.json'))).filter(site => site.pack)
/** A station draws a house with a corner in this circle and all corners in this strip (stationPlan.ts). Worcester is a model of the hall alone. */
const STATION_M = 320, STRIP_M = 138, STRIP_ALONG_M = 329, HALL_M = 130
const NEAR_M = 300, NEAR_AREA_M2 = 45, FAR_AREA_M2 = 90
/** Free ground beside the two tracks, to the left and to the right of increasing s. */
const CLEAR_M = { left: 9, right: 13 }
/** At most this many houses per km. The nearest and the largest ones stay. */
const MAX_PER_KM = 420
const UNIT = { alongM: 1.25, sideM: 0.25, sizeM: 0.5, heightM: 0.5 }
const SKIP = /^(no|roof|greenhouse|carport|bridge|ruins|construction|shed|garage|garages|hut)$/

function height(tags, area) {
  const own = Number.parseFloat(tags.height) || Number.parseFloat(tags['building:levels']) * 3 + 2.5
  if (own > 0) return Math.min(120, own)
  if (/church|cathedral|chapel/.test(tags.building)) return 13
  if (/apartments|office|hospital|dormitory|hotel/.test(tags.building)) return 13
  return area < 70 ? 5 : area < 330 ? 8.5 : area < 900 ? 10 : 8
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

mkdirSync(OUT, { recursive: true })
const only = process.argv.includes('--leg') ? process.argv[process.argv.indexOf('--leg') + 1] : null
for (const [leg, line] of Object.entries(legs)) {
  if (only && leg !== only) continue
  const north = leg === 'north', seen = new Set(), rows = []
  // Metres along the game line from Boston South, in the direction of increasing s.
  const s = journey => north ? journey - 2 * portlandGeometry.stop : -journey
  for (const piece of pieces.filter(p => p.leg === leg)) {
    if (!existsSync(file(piece))) throw new Error(`Run with --fetch first: ${file(piece)} is missing`)
    const { lat: lat0, lon: lon0 } = piece.points[0], kx = EARTH_M * Math.cos(lat0 * Math.PI / 180)
    const local = p => [(p.lon - lon0) * kx, (p.lat - lat0) * EARTH_M]
    const rail = piece.points.map(p => [...local(p), p.journey]), stations = sites.filter(site => (site.leg === 'north') === north).map(site => [...local({ lat: site.trackLat, lon: site.trackLon }), site.d, site.groundFit])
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
      rows.push([s(at.journey), lateral, turn, b.lu, b.lv, height(tags, b.area), b.area])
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
  const text = `// Generated by tools/station-refs/portland/towns.mjs. Buildings: © OpenStreetMap contributors, ODbL 1.0.\nexport const TOWNS = {\n  firstM: ${firstM.toFixed(2)}, alongM: ${UNIT.alongM}, sideM: ${UNIT.sideM}, sizeM: ${UNIT.sizeM}, heightM: ${UNIT.heightM}, count: ${out.length},\n  data: '${data}'\n} as const\n`
  writeFileSync(join(OUT, `${leg}.ts`), text)
  console.log(leg, (text.length / 1024).toFixed(0), 'KB,', (gzipSync(text).length / 1024).toFixed(0), 'KB gzip')
}

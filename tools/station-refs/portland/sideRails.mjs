#!/usr/bin/env node
/**
 * The railways beside the lines out of Boston: main lines, yards, light rail and metro in the open -> src/world/boston/portland/sideRails.json.
 *
 * Centre lines from OSM, heights over the rail of the line from the open USGS point cloud. The tracks that the game draws already
 * (the line itself and the stations) are left out: `--drawn` is a folder of `npm run scene layers` with the game before this data.
 * Each row is [metres from Boston South, flags, then steps of x, z and height in decimetres]. Flag 1 is a yard track, 2 light rail or metro.
 *
 * usage: node tools/station-refs/portland/sideRails.mjs RAILS.geojsonl --drawn DIR
 *   RAILS: `osmium tags-filter massachusetts.osm.pbf w/railway=rail,light_rail,subway,tram`, in the box of cityGround.py, `osmium export -a type,id`
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pointCloud } from '../../scene/ground.mjs'
import { ROOT } from '../lib/paths.mjs'
import { HALF_M, LEAD_M, LEGS, fromSurvey, openSquares, toSurvey } from './drawn.mjs'
import { Bed, heightsAt, hypot, mean, median, sampled, thread } from './deckHeights.mjs'

const TILE_M = 3_000, REACH = 1.45
/** So far from the line they are seen, and this near it is the line itself. */
const SEEN_M = 400, OWN_M = 2.9
const DRAWN_M = 1.6, BESIDE_M = 40, SHORT_M = 25, KEEP_M = 8
/** A track on the land, and one on a bridge: how little each kind of height fits. */
const ON_LAND = { land: 0, low: 0.6, deck: 1 }, ON_DECK = { land: 0.25, low: 0.2, deck: 0 }

const [file, ...rest] = process.argv.slice(2), drawnDir = rest[rest.indexOf('--drawn') + 1]
if (!file || !rest.includes('--drawn')) { console.error('usage: node sideRails.mjs RAILS.geojsonl --drawn DIR'); process.exit(1) }
const ways = readFileSync(file, 'utf8').split('\n').filter(Boolean).map((t) => JSON.parse(t.replace(/^\x1e/, ''))).filter(({ geometry: g, properties: p }) => g.type === 'LineString' && !(p.tunnel && p.tunnel !== 'no') && !p.construction)
  .map(({ geometry, properties: p }) => ({ id: p['@id'], flags: (p.service ? 1 : 0) | (p.railway === 'rail' ? 0 : 2), bridge: Boolean(p.bridge && p.bridge !== 'no'), points: geometry.coordinates.map(toSurvey) }))

const landBeside = (read) => {
  const found = []
  for (let r = 4; r <= BESIDE_M && found.length < 5; r += 3) for (let k = 0; k < 16; k++) { const c = read(r * Math.cos((k * Math.PI) / 8), r * Math.sin((k * Math.PI) / 8)); if (c && Number.isFinite(c.land) && !Number.isFinite(c.deck)) found.push(c.land) }
  return found.length >= 5 ? [['land', median(found)]] : []
}

let rail
const out = { west: [], north: [] }, taken = new Set(), count = { km: 0, rows: 0 }
for (const leg of Object.keys(LEGS)) {
  const bed = new Bed(), line = [], places = []
  for (const { place, scene, d, drawn } of await openSquares(leg, drawnDir)) {
    rail ??= (await scene.world.load('/src/world/boston/portland/geometry.ts')).portlandGeometry
    const cloud = await pointCloud(place.toLatLon([0, 0]), HALF_M * REACH), p = rail.position(leg, d)
    bed.add(d - HALF_M, d + HALF_M, (e, l) => { const a = rail.position(leg, e), b = rail.position(leg, e + 1), n = Math.hypot(b.x - a.x, b.z - a.z) || 1; return cloud.read(fromSurvey([a.x + ((b.z - a.z) / n) * l, a.z - ((b.x - a.x) / n) * l])) })
    for (let e = d - HALF_M; e < d + HALF_M; e += 5) { const q = rail.position(leg, e); line.push([e, q.x, q.z]) }
    places.push({ at: [p.x, p.z], cloud, drawn: (q) => drawn(q, 'rail', DRAWN_M) })
  }
  const nearLine = (q) => { let best = null; for (const [e, x, z] of line) { const r = Math.hypot(q[0] - x, q[1] - z); if (!best || r < best.r) best = { r, d: e } } return best }
  for (const way of ways) {
    if (!way.points.some((q) => hypot(q, places.reduce((b, p) => (hypot(q, p.at) < hypot(q, b.at) ? p : b)).at) < HALF_M * REACH * 1.4)) continue
    const samples = sampled(way.points)
    for (const s of samples) {
      const place = places.reduce((b, p) => (hypot(s.at, p.at) < hypot(s.at, b.at) ? p : b)), own = nearLine(s.at)
      Object.assign(s, own, { out: own.r > SEEN_M || own.r < OWN_M || hypot(s.at, place.at) > HALF_M * REACH * 1.35 || place.drawn(s.at), cost: way.bridge ? ON_DECK : ON_LAND })
      if (s.out) continue
      const read = (a, l) => place.cloud.read(fromSurvey([s.at[0] + a, s.at[1] + l]))
      s.heights = heightsAt(read, 1)
      // Under a viaduct the cloud sees only the deck. The track lies on the land beside it.
      if (!way.bridge && !s.heights.some(([kind]) => kind === 'land')) s.heights = [...s.heights.filter(([kind]) => kind === 'low'), ...landBeside(read)]
    }
    if (samples.filter((s) => s.heights?.length).length < 2) continue
    const ys = thread(samples), soft = ys.map((_, i) => { const r = Math.min(3, i, ys.length - 1 - i); return mean(ys.slice(i - r, i + r + 1)) })
    let run = []
    const close = () => {
      if (run.length > 1 && run.at(-1).run - run[0].run > SHORT_M) {
        const n = Math.max(1, Math.round((run.at(-1).run - run[0].run) / KEEP_M)), pts = []
        for (let k = 0; k <= n; k++) pts.push(run[Math.round(((run.length - 1) * k) / n)])
        const q = pts.map((s) => [s.at[0], s.at[1], s.y].map((v) => Math.round(v * 10)))
        out[leg].push([Math.round(mean(pts.map((s) => s.d))), way.flags, ...q[0], ...q.slice(1).flatMap((v, i) => v.map((c, j) => c - q[i][j]))])
        count.km += (run.at(-1).run - run[0].run) / 1000
      }
      run = []
    }
    samples.forEach((s, i) => {
      const key = `${s.at[0].toFixed(0)},${s.at[1].toFixed(0)},${way.id}`, y = soft[i] - bed.height(s.d), tile = Math.floor((LEAD_M - s.d) / TILE_M)
      if (s.out || !Number.isFinite(y) || taken.has(key)) { close(); return }
      taken.add(key)
      const here = { ...s, y, tile }
      if (run.length && run.at(-1).tile !== tile) { run.push(here); close(); run = [here] } else run.push(here)
    })
    close()
  }
}
for (const rows of Object.values(out)) rows.sort((a, b) => a[0] - b[0])
const path = join(ROOT, 'src/world/boston/portland/sideRails.json')
writeFileSync(path, `${JSON.stringify(out)}\n`)
console.log(`${Object.entries(out).map(([k, v]) => `${k} ${v.length}`).join(', ')} tracks, ${count.km.toFixed(1)} km, ${(readFileSync(path).length / 1024).toFixed(0)} KB`)
process.exit(0)

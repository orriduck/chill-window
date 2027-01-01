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
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { pointCloud } from '../../scene/ground.mjs'
import { RAIL_SURFACE } from '../../scene/layers.mjs'
import { openPlace, openScene } from '../../scene/place.mjs'
import { ROOT } from '../lib/paths.mjs'
import { Bed, heightsAt, hypot, mean, sampled, thread } from './deckHeights.mjs'

const LEGS = { west: ['boston-south-allston', 0.3, 5.1], north: ['boston-south-portland-me', 6.1, 12.1] }, LEAD_M = 8_000, TILE_M = 3_000
const SQUARE_KM = 0.6, HALF_M = 300, REACH = 1.45
const LAT0 = 42.3502374973, LON0 = -71.0559364384, AZ = (20.321733 * Math.PI) / 180, M_PER_DEG = (6_371_008.8 * Math.PI) / 180
/** So far from the line they are seen, and this near it is the line itself. */
const SEEN_M = 400, OWN_M = 2.9
const DRAWN_M = 1.6, SHORT_M = 25, KEEP_M = 8
/** A track on the land, and one on a bridge: how little each kind of height fits. */
const ON_LAND = { land: 0, low: 0.6, deck: 1 }, ON_DECK = { land: 0.25, low: 0.2, deck: 0 }

const [file, ...rest] = process.argv.slice(2), drawnDir = rest[rest.indexOf('--drawn') + 1]
if (!file || !rest.includes('--drawn')) { console.error('usage: node sideRails.mjs RAILS.geojsonl --drawn DIR'); process.exit(1) }
const local = ([lon, lat]) => { const e = (lon - LON0) * M_PER_DEG * Math.cos((LAT0 * Math.PI) / 180), n = (lat - LAT0) * M_PER_DEG; return [n * Math.sin(AZ) - e * Math.cos(AZ), n * Math.cos(AZ) + e * Math.sin(AZ)] }
const back = ([x, z]) => { const e = -x * Math.cos(AZ) + z * Math.sin(AZ), n = x * Math.sin(AZ) + z * Math.cos(AZ); return { lon: LON0 + e / (M_PER_DEG * Math.cos((LAT0 * Math.PI) / 180)), lat: LAT0 + n / M_PER_DEG } }
const ways = readFileSync(file, 'utf8').split('\n').filter(Boolean).map((t) => JSON.parse(t.replace(/^\x1e/, ''))).filter(({ geometry: g, properties: p }) => g.type === 'LineString' && !(p.tunnel && p.tunnel !== 'no') && !p.construction)
  .map(({ geometry, properties: p }) => ({ id: p['@id'], flags: (p.service ? 1 : 0) | (p.railway === 'rail' ? 0 : 2), bridge: Boolean(p.bridge && p.bridge !== 'no'), points: geometry.coordinates.map(local) }))

const scenes = Object.fromEntries(await Promise.all(Object.entries(LEGS).map(async ([leg, [name]]) => [leg, await openScene(name)])))
const { portlandGeometry: rail } = await scenes.north.world.load('/src/world/boston/portland/geometry.ts')
const out = { west: [], north: [] }, taken = new Set(), count = { km: 0, rows: 0 }
for (const [leg, [, from, to]] of Object.entries(LEGS)) {
  const scene = scenes[leg], bed = new Bed(), squares = [], line = []
  for (let km = from; km <= to + 1e-9; km += SQUARE_KM) squares.push(Number(km.toFixed(3)))
  const places = []
  for (const km of squares) {
    const place = await openPlace(scene, km, 0, HALF_M), cloud = await pointCloud(place.toLatLon([0, 0]), HALF_M * REACH), d = LEAD_M - scene.leg.at(place.s).past
    const path = join(drawnDir, leg, `layers-${km.toFixed(3)}-surfaces.json.gz`), seen = existsSync(path) ? JSON.parse(gunzipSync(readFileSync(path))) : null, cells = new Set()
    if (seen) for (let i = 0; i < seen.hits.length; i += 3) { const q = seen.surfaces[seen.hits[i + 2]]; if (RAIL_SURFACE.test(`${q.mesh} ${q.material}`)) cells.add(seen.hits[i]) }
    const p = rail.position(leg, d), at = [p.x, p.z]
    bed.add(d - HALF_M, d + HALF_M, (e, l) => { const a = rail.position(leg, e), b = rail.position(leg, e + 1), n = Math.hypot(b.x - a.x, b.z - a.z) || 1; return cloud.read(back([a.x + ((b.z - a.z) / n) * l, a.z - ((b.x - a.x) / n) * l])) })
    for (let e = d - HALF_M; e < d + HALF_M; e += 5) { const q = rail.position(leg, e); line.push([e, q.x, q.z]) }
    places.push({ km, at, cloud, drawn: (q) => {
      if (!seen) return false
      const half = (seen.side * 1.5) / 2, [a, l] = place.plan.toPicture(place.toPlan(back(q)))
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const x = Math.floor((half - l + i * DRAWN_M) / 1.5), y = Math.floor((half - a + j * DRAWN_M) / 1.5); if (x >= 0 && y >= 0 && x < seen.side && y < seen.side && cells.has(y * seen.side + x)) return true }
      return false
    } })
  }
  const nearLine = (q) => { let best = null; for (const [e, x, z] of line) { const r = Math.hypot(q[0] - x, q[1] - z); if (!best || r < best.r) best = { r, d: e } } return best }
  for (const way of ways) {
    if (!way.points.some((q) => hypot(q, places.reduce((b, p) => (hypot(q, p.at) < hypot(q, b.at) ? p : b)).at) < HALF_M * REACH * 1.4)) continue
    const samples = sampled(way.points)
    for (const s of samples) {
      const place = places.reduce((b, p) => (hypot(s.at, p.at) < hypot(s.at, b.at) ? p : b)), own = nearLine(s.at)
      Object.assign(s, own, { out: own.r > SEEN_M || own.r < OWN_M || hypot(s.at, place.at) > HALF_M * REACH * 1.35 || place.drawn(s.at), cost: way.bridge ? ON_DECK : ON_LAND })
      if (!s.out) s.heights = heightsAt((a, l) => place.cloud.read(back([s.at[0] + a, s.at[1] + l])), 1)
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

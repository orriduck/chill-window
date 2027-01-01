#!/usr/bin/env node
/**
 * The railways beside the lines out of Boston: main lines, yards, light rail and metro in the open -> src/world/boston/portland/sideRails.json.
 *
 * Centre lines from OSM, heights over the rail of the line from the open USGS point cloud. The tracks that the game draws already
 * (the line itself and the stations) are left out: `--drawn` is a folder of `npm run scene layers` with the game before this data.
 * Each row is [metres from Boston South, flags, then steps of x, z and height in decimetres]. Flag 1 is a yard track, 2 light rail or metro, 4 a bridge over water, 8 on ground or on a bridge that a station or a model draws.
 *
 * Where the land of the game stands over such a track (the land model has no ground under a wide bridge), the track gets a cutting:
 * src/world/boston/portland/sideCuts.json, rows of [metres from Boston South, metres to the right, height over the rail in decimetres, ...].
 *
 * usage: node tools/station-refs/portland/sideRails.mjs RAILS.geojsonl --drawn DIR
 *   RAILS: `osmium tags-filter massachusetts.osm.pbf w/railway=rail,light_rail,subway,tram`, in the box of cityGround.py, `osmium export -a type,id`
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pointCloud } from '../../scene/ground.mjs'
import { ROOT } from '../lib/paths.mjs'
import { HALF_M, LEAD_M, LEGS, fromSurvey, openSquares, toSurvey } from './drawn.mjs'
import { Bed, heightsAt, hypot, mean, sampled, thread } from './deckHeights.mjs'

/** The ground that Boston South draws, how far it is off the survey at most, and the rail over it. */
const KIT_M = 2_150, KIT_OFF_M = 1.3, ON_KIT_M = 0.42
/** The models of the bridges over the Turnpike stand up to this much too high. A tram there runs on the model, not under it. */
const MODEL_KM = [2.9, 5.35], MODEL_OFF_M = 2.9, ON_MODEL_M = 0.25
const TILE_M = 3_000, REACH = 1.45
/** So far from the line they are seen, and this near it is the line itself. */
const SEEN_M = 400, OWN_M = 2.9
/** Under a viaduct the cloud sees only the deck. A track runs straight on below a short one; below a longer one it lies on the land beside it. */
const COVERED_M = 160
const RAIL_GRADE = 0.035, ROUNDS = 4
/** Land over a track by more than this is cut, with so many points before and after it. */
const HIGH_M = 0.3, CUT_MOST_M = 9, CUT_ENDS = 3, GROUND = new Set(['land', 'green', 'paved', 'road'])
const DRAWN_M = 1.6, BESIDE_M = 40, SHORT_M = 25, KEEP_M = 8, JOIN_M = 6
/** A track on the land, and one on a bridge: how little each kind of height fits. */
const ON_LAND = { land: 0, low: 0.6, deck: 1 }, ON_DECK = { land: 0.25, low: 0.2, deck: 0 }

const [file, ...rest] = process.argv.slice(2), drawnDir = rest[rest.indexOf('--drawn') + 1]
if (!file || !rest.includes('--drawn')) { console.error('usage: node sideRails.mjs RAILS.geojsonl --drawn DIR'); process.exit(1) }
const ways = readFileSync(file, 'utf8').split('\n').filter(Boolean).map((t) => JSON.parse(t.replace(/^\x1e/, ''))).filter(({ geometry: g, properties: p }) => g.type === 'LineString' && !(p.tunnel && p.tunnel !== 'no') && !p.construction)
  .map(({ geometry, properties: p }) => ({ id: p['@id'], flags: (p.service ? 1 : 0) | (p.railway === 'rail' ? 0 : 2), bridge: Boolean(p.bridge && p.bridge !== 'no'), points: geometry.coordinates.map(toSurvey) }))

const landBeside = (read) => {
  const found = []
  for (let r = 4; r <= BESIDE_M && found.length < 12; r += 3) for (let k = 0; k < 16; k++) { const c = read(r * Math.cos((k * Math.PI) / 8), r * Math.sin((k * Math.PI) / 8)); if (c && Number.isFinite(c.land) && !Number.isFinite(c.deck)) found.push(c.land) }
  return found.length >= 5 ? [['land', found.sort((a, b) => a - b)[found.length >> 2]]] : []
}

/** A track goes on for a few metres to the track that the game draws already, or the two stop short of each other. */
const joined = (samples, i, step, end) => {
  const more = []
  for (let k = i; samples[k]?.drawn && Math.abs(samples[k].run - end.run) < JOIN_M; k += step) more.push({ ...end, ...Object.fromEntries(['at', 'run', 'd', 'r', 'ahead'].map((f) => [f, samples[k][f]])) })
  return more
}

let rail
const out = { west: [], north: [] }, cuts = [], taken = new Set(), count = { km: 0, rows: 0 }
for (const leg of Object.keys(LEGS)) {
  const bed = new Bed(), line = [], places = []
  for (const { place, scene, d, drawn, stack } of await openSquares(leg, drawnDir)) {
    rail ??= (await scene.world.load('/src/world/boston/portland/geometry.ts')).portlandGeometry
    const cloud = await pointCloud(place.toLatLon([0, 0]), HALF_M * REACH), p = rail.position(leg, d)
    bed.add(d - HALF_M, d + HALF_M, (e, l) => { const a = rail.position(leg, e), b = rail.position(leg, e + 1), n = Math.hypot(b.x - a.x, b.z - a.z) || 1; return cloud.read(fromSurvey([a.x + ((b.z - a.z) / n) * l, a.z - ((b.x - a.x) / n) * l])) })
    for (let e = d - HALF_M; e < d + HALF_M; e += 5) { const q = rail.position(leg, e); line.push([e, q.x, q.z]) }
    places.push({ at: [p.x, p.z], cloud, stack, right: (q) => -place.toPlan(fromSurvey(q))[1] * place.way, drawn: (q) => drawn(q, 'rail', DRAWN_M) })
  }
  // The line goes on behind the last square, and a track there is still the line itself.
  for (const [e, f] of [[Math.min(...line.map((q) => q[0])), -5], [Math.max(...line.map((q) => q[0])), 5]]) for (let k = 1; k * 5 < HALF_M * 2; k++) { const q = rail.position(leg, e + k * f); if (Number.isFinite(q?.x)) line.push([e + k * f, q.x, q.z]) }
  const nearLine = (q) => { let best = null; for (const [e, x, z] of line) { const r = Math.hypot(q[0] - x, q[1] - z); if (!best || r < best.r) best = { r, d: e } } return best }
  const read = []
  for (const way of ways) {
    if (!way.points.some((q) => hypot(q, places.reduce((b, p) => (hypot(q, p.at) < hypot(q, b.at) ? p : b)).at) < HALF_M * REACH * 1.4)) continue
    const samples = sampled(way.points)
    for (const s of samples) {
      const place = places.reduce((b, p) => (hypot(s.at, p.at) < hypot(s.at, b.at) ? p : b)), own = nearLine(s.at)
      const far = own.r > SEEN_M || own.r < OWN_M || hypot(s.at, place.at) > HALF_M * REACH * 1.35, drawn = !far && place.drawn(s.at)
      Object.assign(s, own, { out: far || drawn, drawn, cost: way.bridge ? ON_DECK : ON_LAND })
      if (s.out) continue
      const around = (a, l) => place.cloud.read(fromSurvey([s.at[0] + a, s.at[1] + l]))
      s.heights = heightsAt(around, 1)
      if (!way.bridge && !s.heights.some(([kind]) => kind === 'land')) { s.heights = s.heights.filter(([kind]) => kind === 'low'); s.beside = () => landBeside(around) }
    }
    for (let i = 0, k; i < samples.length; i = k + 1) {
      for (k = i; k < samples.length && samples[k].beside; k++);
      const open = i === 0 || k === samples.length
      if (k > i && (open || samples[k].run - samples[i - 1].run > COVERED_M)) for (const s of samples.slice(i, k)) s.heights.push(...s.beside())
    }
    if (samples.filter((s) => s.heights?.length).length < 2) continue
    read.push({ way, samples })
  }
  // Two ways that meet have one height there: it tells the track from a road deck over it.
  const ends = read.flatMap((r) => [0, 1].map((end) => ({ r, end, at: end ? r.way.points.at(-1) : r.way.points[0] }))), heightOf = ({ r, end }) => (end ? r.ys.at(-1) : r.ys[0])
  for (const e of ends) (e.r.meets ??= [])[e.end] = ends.filter((o) => o.r !== e.r && hypot(o.at, e.at) < 0.5)
  for (let round = 0; round < ROUNDS; round++) {
    const next = read.map((r) => thread(r.samples, round ? r.meets.map((m) => { const v = m.map(heightOf).filter(Number.isFinite); return v.length ? mean(v) : null }) : undefined, RAIL_GRADE, true))
    read.forEach((r, i) => { r.ys = next[i] })
  }
  for (const { way, samples, ys } of read) {
    const soft = ys.map((_, i) => { const r = Math.min(3, i, ys.length - 1 - i); return mean(ys.slice(i - r, i + r + 1)) })
    let run = []
    const close = () => {
      if (run.length > 1 && run.at(-1).run - run[0].run > SHORT_M) {
        const n = Math.max(1, Math.round((run.at(-1).run - run[0].run) / KEEP_M)), pts = []
        for (let k = 0; k <= n; k++) pts.push(run[Math.round(((run.length - 1) * k) / n)])
        // A station draws ground of its own, up to a metre off the survey: a track there lies on what is drawn.
        const over = pts.map((s) => { const land = (s.place.stack(s.at) ?? []).filter(([y, kind]) => GROUND.has(kind) && y < s.y + KIT_OFF_M).map(([y]) => y); return leg === 'west' && s.d < KIT_M && land.length ? Math.max(0, Math.max(...land) + ON_KIT_M - s.y) : 0 })
        const wet = way.bridge && pts.some((s) => (s.place.stack(s.at) ?? []).some(([, kind]) => kind === 'water'))
        if (leg === 'north') {
          const high = pts.map((s) => { const land = (s.place.stack(s.at) ?? []).filter(([y, kind]) => GROUND.has(kind) && y < s.y + CUT_MOST_M).map(([y]) => y); return land.length > 0 && Math.min(...land) > s.y + HIGH_M })
          let cut = []
          pts.forEach((s, i) => { if (high.slice(Math.max(0, i - CUT_ENDS), i + CUT_ENDS + 1).some(Boolean)) cut.push(Math.round(s.d), Math.round(s.r * Math.sign(s.place.right(s.at)) * 10) / 10, Math.round(s.y * 10)); else if (cut.length) { cuts.push(cut); cut = [] } })
          if (cut.length > 3) cuts.push(cut)
        }
        const raised = over.map((_, i) => Math.max(...over.slice(Math.max(0, i - 3), i + 4))), q = pts.map((s, i) => [s.at[0], s.at[1], s.y + (Math.max(over[i], mean(raised.slice(Math.max(0, i - 3), i + 4))))].map((v) => Math.round(v * 10)))
        out[leg].push([Math.round(mean(pts.map((s) => s.d))), way.flags | (wet ? 4 : 0) | (run[0].model || (!wet && over.some((v) => v > 0)) ? 8 : 0), ...q[0], ...q.slice(1).flatMap((v, i) => v.map((c, j) => c - q[i][j]))])
        count.km += (run.at(-1).run - run[0].run) / 1000
      }
      run = []
    }
    const onto = samples.map((s, i) => {
      const y = soft[i] - bed.height(s.d)
      if (leg !== 'west' || s.out || !(y > 4) || s.d < MODEL_KM[0] * 1000 || s.d > MODEL_KM[1] * 1000) return 0
      const at = places.reduce((b, p) => (hypot(s.at, p.at) < hypot(s.at, b.at) ? p : b))
      const decks = (at.stack(s.at) ?? []).filter(([h, kind]) => (kind === 'road' || kind === 'paved') && h > y + 0.4 && h < y + MODEL_OFF_M).map(([h]) => h)
      return decks.length ? Math.max(...decks) + ON_MODEL_M - y : 0
    })
    const lift = samples.map((s) => samples.reduce((most, o, k) => (onto[k] ? Math.max(most, onto[k] - Math.abs(o.run - s.run) * RAIL_GRADE * 1.5) : most), 0))
    samples.forEach((s, i) => {
      const key = `${s.at[0].toFixed(0)},${s.at[1].toFixed(0)},${way.id}`, y = soft[i] - bed.height(s.d), tile = Math.floor((LEAD_M - s.d) / TILE_M)
      if (s.out || !Number.isFinite(y) || taken.has(key)) { if (run.length) run.push(...joined(samples, i, 1, run.at(-1))); close(); return }
      taken.add(key)
      const here = { ...s, y: y + lift[i], model: onto[i] > 0, tile, place: places.reduce((b, p) => (hypot(s.at, p.at) < hypot(s.at, b.at) ? p : b)) }
      if (!run.length) run.push(...joined(samples, i - 1, -1, here).reverse())
      if (run.length && (run.at(-1).tile !== tile || run.at(-1).model !== here.model)) { run.push(here); close(); run = [here] } else run.push(here)
    })
    close()
  }
}
for (const rows of Object.values(out)) rows.sort((a, b) => a[0] - b[0])
const path = join(ROOT, 'src/world/boston/portland/sideRails.json')
writeFileSync(path, `${JSON.stringify(out)}\n`)
writeFileSync(join(ROOT, 'src/world/boston/portland/sideCuts.json'), `${JSON.stringify(cuts.filter((c) => c.length > 3).sort((a, b) => a[0] - b[0]))}\n`)
console.log(`${cuts.length} cuttings`)
console.log(`${Object.entries(out).map(([k, v]) => `${k} ${v.length}`).join(', ')} tracks, ${count.km.toFixed(1)} km, ${(readFileSync(path).length / 1024).toFixed(0)} KB`)
process.exit(0)

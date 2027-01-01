#!/usr/bin/env node
/**
 * Heights of the road bridges beside the line out of Boston, from the open USGS point cloud.
 *
 * The map says that a road is a bridge, not how high it stands. This reads the deck along each bridge of the road data and writes
 * `src/world/boston/portland/towns/<leg>Decks.ts`: for each bridge its two ends (as in the road data) and its height over the rail,
 * in 0.1 m, at even steps. Roads that it does not know keep the rules of `legRoads.ts`. The bridges over the line itself keep their
 * points in `<leg>Crossings.ts`; their heights there are set to the measured ones.
 *
 * The road goes on from a bridge over a bank. Where that bank is higher than the land of the game (DIR, a folder of `npm run scene layers`),
 * the road gets its measured height too.
 *
 * usage: node tools/station-refs/portland/roadDecks.mjs west|north --from KM --to KM --drawn DIR [--dry-run]
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pointCloud } from '../../scene/ground.mjs'
import { waysOf } from '../../scene/layers.mjs'
import { openPlace, openScene } from '../../scene/place.mjs'
import { ROOT } from '../lib/paths.mjs'
import { openSquares, toSurvey } from './drawn.mjs'
import { Bed, coverDeck, heightsAt, hypot, mean, nearest, sampled, thread, threadDecks } from './deckHeights.mjs'

const LEGS = { west: 'boston-south-allston', north: 'boston-south-portland-me' }
const SQUARE_KM = 0.6, HALF_M = 300, REACH = 1.45
const KEEP_M = 10
/** Two bridges that meet differ by less than this, or one of them was read on the wrong deck. */
const JOINT_M = 1, ROUNDS = 4, SAME_JOINT_M = 4
const MAP_NEAR_M = 6, MAP_ASIDE_M = 12
/** The road of a bridge over the line lies at least this high over both tracks: the deck and the room of the train. */
const OVER_TRAIN_M = 6.75, TRACKS_M = [-2, 0, 3, 6], OVER_TRAIN_REACH_M = 45
/** Share of a bridge that the cloud must show as a deck. The ramps of a bridge over the line lie on banks. */
const MIN_SEEN = 0.5, MIN_SEEN_OVER = 0.1
/** The cloud takes some wide bridges for land. Such land stands this high over the lowest land within this way of its middle. */
const RAISED_M = 2, BESIDE_M = 40
/** An approach: how little each kind of height fits, its least rise over the land of the game, and the longest way from its bridge. */
const ON_BANK = { land: 0, deck: 0.2, low: 0.3 }, RISE_M = 1.2, APPROACH_M = 260, BRIDGE_END_M = 12, SHORT_M = 15

const [leg, ...rest] = process.argv.slice(2), option = (n) => Number(rest[rest.indexOf(n) + 1])
if (!LEGS[leg] || !['--from', '--to', '--drawn'].every((n) => rest.includes(n))) { console.error('usage: node roadDecks.mjs west|north --from KM --to KM --drawn DIR [--dry-run]'); process.exit(1) }

const scene = await openScene(LEGS[leg])
const { ROADS } = await scene.world.load(`/src/world/boston/portland/towns/${leg}Roads.ts`), { decodeRoads, deckKey } = await scene.world.load('/src/world/stations/legRoads.ts')
const towns = (name) => join(ROOT, `src/world/boston/portland/towns/${leg}${name}.ts`)
const all = decodeRoads(ROADS).roads.map((road) => ({ road, points: road.points, samples: sampled(road.points) })), bridges = all.filter((b) => b.road.bridge), streets = all.filter((b) => !b.road.bridge)
if (existsSync(towns('Crossings'))) {
  const { CROSSINGS } = await scene.world.load(`/src/world/boston/portland/towns/${leg}Crossings.ts`), { decodeCrossings } = await scene.world.load('/src/world/crossings.ts')
  decodeCrossings(CROSSINGS).forEach((crossing, index) => { if (crossing.kind === 'over') { const points = crossing.points.map((p) => [p.past, p.lat]); bridges.push({ crossing, index, points, samples: sampled(points) }) } })
}
const bed = new Bed(), squares = []
for (let km = option('--from'); km <= option('--to') + 1e-9; km += SQUARE_KM) squares.push(Number(km.toFixed(3)))

const views = []
for (const km of squares) {
  const place = await openPlace(scene, km, 0, HALF_M), cloud = await pointCloud(place.toLatLon([0, 0]), HALF_M * REACH)
  if (!cloud) continue
  const town = scene.leg.at(place.s), here = town.past - town.toGame(0), at = (past, right) => [(past - here) * place.way, -right * place.way]
  const read = (q) => cloud.read(place.toLatLon(q))
  bed.add(here - HALF_M, here + HALF_M, (past, l) => read(at(past, l)))
  views.push({ place, at, read })
}
for (const { place, at, read } of views) {
  const ways = waysOf(place).filter((w) => !w.rail && !w.tunnel).map((w) => ({ ...w, points: w.points.map((p) => place.plan.fromPicture(p)) }))
  for (const b of [...bridges, ...streets]) for (const s of b.samples) {
    const q = at(...s.at), far = Math.hypot(...q)
    if (Math.abs(q[0]) > HALF_M * 1.1 || Math.abs(q[1]) > HALF_M * REACH * 0.95 || far > (s.far ?? Infinity)) continue
    s.far = far
    s.heights = heightsAt((a, l) => read([q[0] + a, q[1] + l]))
    delete s.tier; delete s.covered
    if (b.road && !b.road.bridge) { s.cost = ON_BANK; const g = place.toLatLon(q); s.survey = toSurvey([g.lon, g.lat]); continue }
    const next = at(...s.ahead), turn = Math.atan2(next[1] - q[1], next[0] - q[0]), land = s.heights.find(([k]) => k === 'land')?.[1]
    const beside = [-1, -0.75, -0.5, -0.25, 0.25, 0.5, 0.75, 1].map((u) => read([q[0] - Math.sin(turn) * BESIDE_M * u, q[1] + Math.cos(turn) * BESIDE_M * u])?.land).filter(Number.isFinite)
    s.raised = land !== undefined && land - Math.min(...beside) > RAISED_M
    const near = ways.flatMap((w) => { const m = nearest(w.points, q); return m && m.d < MAP_ASIDE_M ? [{ w, ...m, along: Math.abs(Math.cos(m.turn - turn)), ahead: Math.cos(m.turn - turn) }] : [] })
    // Of two decks with one middle line, the one-way direction tells them apart.
    const own = near.filter((n) => n.d < MAP_NEAR_M && n.along > 0.9 && (!(b.road ?? b.crossing).oneway || !n.w.oneway || n.ahead > 0)).sort((a, c) => a.d - c.d)[0]
    // A second way of another level that crosses here tells which of the two decks is this one.
    s.under = own ? near.some((n) => n.d < MAP_NEAR_M && n.along < 0.8 && n.w.level > own.w.level && n.w.bridge) : false
    if (own && s.heights.length) coverDeck(s, own.w, near.filter((n) => n.along > 0.9).map((m) => ({ o: m.w, m })), read, bed.height(s.at[0]))
    if (s.covered) s.raised = true
  }
}
console.log(`${bridges.length} bridges in the data, the bed of the line is known at ${bed.size} places`)

const known = bridges.filter(({ samples, crossing }) => { const inCloud = samples.filter((s) => s.heights); return inCloud.length > 1 && inCloud.filter((s) => s.raised || s.heights.some(([k]) => k !== 'land')).length >= (crossing ? MIN_SEEN_OVER : MIN_SEEN) * inCloud.length })
const joints = known.flatMap((b) => [0, 1].map((end) => ({ b, end, at: end ? b.points.at(-1) : b.points[0], all: [] })))
for (const j of joints) { j.all = joints.filter((o) => hypot(o.at, j.at) < SAME_JOINT_M); j.b[j.end ? 'last' : 'first'] = j }
const heightOf = ({ b, end }) => (end ? b.ys.at(-1) : b.ys[0])
for (let round = 0; round < ROUNDS; round++) for (const b of known) {
  const want = [0, 1].map((end) => { const o = (end ? b.last : b.first).all.filter((j) => j.b !== b && j.b.ys); return o.length ? mean(o.map(heightOf)) : null })
  b.ys = threadDecks(b.samples, round ? want : undefined)
}
const drawn = await openSquares(leg, rest[rest.indexOf('--drawn') + 1]), GROUND = new Set(['land', 'green', 'paved', 'road'])
/** The ground of the game under a place at this height. Beside the end of a bridge the road is the bridge itself. */
const groundOf = (s, y, end) => { const h = s.survey ? drawn.flatMap((sq) => (sq.stack(s.survey) ?? []).filter(([h, k]) => GROUND.has(k) && !(k === 'road' && hypot(s.at, end) < BRIDGE_END_M) && h < y + RISE_M).map(([h]) => h)) : []; return h.length ? Math.max(...h) : null }
const ends = known.flatMap((b) => [[b.points[0], b.ys[0]], [b.points.at(-1), b.ys.at(-1)]].map(([at, y]) => ({ at, y, run: 0 }))), approaches = []
for (let i = 0; i < ends.length; i++) for (const b of streets) {
  if (b.ys || ends[i].run > APPROACH_M) continue
  const side = [b.points[0], b.points.at(-1)].findIndex((p) => hypot(p, ends[i].at) < SAME_JOINT_M)
  if (side < 0 || b.samples.filter((s) => s.heights?.length).length < 2) continue
  const ys = thread(b.samples, side ? [null, ends[i].y] : [ends[i].y, null]), rise = b.samples.map((s, k) => { const y = ys[k] - bed.height(s.at[0]), land = groundOf(s, y, ends[i].at); return land === null ? 0 : y - land })
  // A short piece between two ends with a height goes straight from one to the other.
  const long = b.samples.at(-1).run, far = ends.find((e, k) => k !== i && hypot(e.at, side ? b.points[0] : b.points.at(-1)) < SAME_JOINT_M)
    ?? known.flatMap((c) => (c.crossing ? c.samples.map((s, k) => ({ at: s.at, y: c.ys[k] })) : [])).find((e) => hypot(e.at, side ? b.points[0] : b.points.at(-1)) < MAP_NEAR_M)
  if (long < SHORT_M && far) { b.ys = b.samples.map((s) => { const u = side ? 1 - s.run / long : s.run / long; return ends[i].y + (far.y - ends[i].y) * u }); approaches.push(b); continue }
  if (ends[i].down) continue
  if (!ys.every(Number.isFinite) || Math.abs((side ? ys.at(-1) : ys[0]) - ends[i].y) > JOINT_M * 2 || (side ? rise.at(-1) : rise[0]) < RISE_M) continue
  b.ys = ys; approaches.push(b)
  // It goes on only where it has not come down yet. From there only a short piece follows.
  ends.push({ down: (side ? rise[0] : rise.at(-1)) < RISE_M, at: side ? b.points[0] : b.points.at(-1), y: side ? ys[0] : ys.at(-1), run: ends[i].run + b.samples.at(-1).run })
}
known.push(...approaches)
console.log(`${approaches.length} approaches go on from them over a bank, ${Math.round(approaches.reduce((n, b) => n + b.samples.at(-1).run, 0))} m`)
const rows = [], over = []
for (const b of known) {
  const soft = b.ys.map((_, i) => { const r = Math.min(2, i, b.ys.length - 1 - i); return mean(b.ys.slice(i - r, i + r + 1)) })
  const overRail = (run) => {
    const i = Math.min(b.samples.length - 2, Math.max(0, b.samples.findLastIndex((s) => s.run <= run))), [p, q] = [b.samples[i], b.samples[i + 1]], u = (run - p.run) / (q.run - p.run || 1)
    return Math.round((soft[i] + (soft[i + 1] - soft[i]) * u - bed.height(p.at[0] + (q.at[0] - p.at[0]) * u)) * 10)
  }
  const total = b.samples.at(-1).run, n = Math.max(1, Math.round(total / KEEP_M)), row = b.crossing ? b.crossing.points.map((p) => overRail(p.run)) : Array.from({ length: n + 1 }, (_, k) => overRail((total * k) / n))
  if (!row.every(Number.isFinite)) continue
  if (b.crossing) {
    const at = (lat) => { const pts = b.crossing.points; for (let i = 1; i < pts.length; i++) { const [p, q] = [pts[i - 1], pts[i]]; if ((p.lat - lat) * (q.lat - lat) <= 0 && p.lat !== q.lat) return row[i - 1] + ((row[i] - row[i - 1]) * (lat - p.lat)) / (q.lat - p.lat) } return Infinity }
    const lift = Math.max(0, Math.ceil(OVER_TRAIN_M * 10 - Math.min(...TRACKS_M.map(at))))
    const ends = [b.crossing.points[0].lat, b.crossing.points.at(-1).lat].map(Math.abs)
    // The ends stay on their streets.
    over.push({ ...b, row: row.map((v, i) => { const lat = b.crossing.points[i].lat, far = ends[Number(Math.sign(lat) === Math.sign(b.crossing.points.at(-1).lat))]; return v + Math.round(lift * Math.min(1, Math.max(0, (far - Math.abs(lat)) / Math.max(1, far - OVER_TRAIN_REACH_M)))) }) })
  }
  else rows.push([deckKey(b.points), row])
}
const met = joints.filter((j) => j.all.length > 1), jumps = met.filter((j) => { const v = j.all.map(heightOf); return Math.max(...v) - Math.min(...v) > JOINT_M })
console.log(`${known.length} bridges lie in the cloud, ${rows.length} written, ${over.length} of them over the line, ${jumps.length} of ${met.length} ends disagree by more than ${JOINT_M} m`)
for (const { crossing, row } of over) console.log(`  over, class ${crossing.cls}, ${crossing.from.toFixed(0)}..${crossing.to.toFixed(0)}: ${crossing.points.map((p) => p.h.toFixed(1)).join(' ')} -> ${row.map((v) => (v / 10).toFixed(1)).join(' ')}`)
if (!rest.includes('--dry-run') && over.length) {
  const text = readFileSync(towns('Crossings'), 'utf8'), data = text.match(/data: '([^']+)'/)[1], bytes = Buffer.from(data, 'base64')
  // The head of a crossing has its first height at byte 13; each point after it is three steps: along, side, height.
  for (let at = 0, index = 0; at < bytes.length; index++) {
    const count = bytes[at + 3], row = over.find((o) => o.index === index)?.row
    if (row) { bytes.writeInt16LE(row[0], at + 13); for (let k = 1; k < count; k++) bytes.writeInt8(Math.max(-127, Math.min(127, row[k] - row[k - 1])), at + 15 + (k - 1) * 3 + 2) }
    at += 15 + (count - 1) * 3
  }
  const banks = over.flatMap(({ crossing }) => [crossing.points[0], crossing.points.at(-1)].flatMap((p, end) => (approaches.some((b) => [b.points[0], b.points.at(-1)].some((q) => hypot(q, [p.past, p.lat]) < SAME_JOINT_M)) ? [[crossing.points[crossing.mid].past, end]] : [])))
  writeFileSync(towns('Crossings'), text.replace(data, bytes.toString('base64')).replace(/\n  banks: .*/, '').replace(/\n  data: /, `\n  banks: ${JSON.stringify(banks)},\n  data: `))
}
if (!rest.includes('--dry-run')) writeFileSync(towns('Decks'), `// Made by tools/station-refs/portland/roadDecks.mjs from the USGS 3DEP point cloud (public domain): the ends of a bridge, then its height over the rail in 0.1 m at even steps.
export const DECKS: Readonly<Record<string, readonly number[]>> = {
${[...new Map(rows)].map(([k, v]) => `  '${k}': [${v.join()}]`).join(',\n')}
}
`)
await scene.close()
process.exit(0)

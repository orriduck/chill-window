#!/usr/bin/env node
/**
 * Heights of the road bridges beside the line out of Boston, from the open USGS point cloud.
 *
 * The map says that a road is a bridge, not how high it stands. This reads the deck along each bridge of the road data and writes
 * `src/world/boston/portland/towns/<leg>Decks.ts`: for each bridge its two ends (as in the road data) and its height over the rail,
 * in 0.1 m, at even steps. Roads that it does not know keep the rules of `legRoads.ts`. The bridges over the line itself keep their
 * points in `<leg>Crossings.ts`; their heights there are set to the measured ones.
 *
 * usage: node tools/station-refs/portland/roadDecks.mjs west|north --from KM --to KM [--dry-run]
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pointCloud } from '../../scene/ground.mjs'
import { waysOf } from '../../scene/layers.mjs'
import { openPlace, openScene } from '../../scene/place.mjs'
import { ROOT } from '../lib/paths.mjs'

const LEGS = { west: 'boston-south-allston', north: 'boston-south-portland-me' }
const SQUARE_KM = 0.6, HALF_M = 300, REACH = 1.45
const STEP_M = 4, KEEP_M = 10
/** A cell of the cloud counts this far beside the middle of the road. */
const ACROSS_M = 2
const BED_STEP_M = 10, BED_NEAR_M = 60
/** Steepest step of a deck between two samples, and the cost of a height that the map does not expect. */
const GRADE = 0.09, OFF_GRADE = 1.5, NO_POINT = 0.5, AS_LAND = 0.25, WRONG_TIER = 1.5
/** Two bridges that meet differ by less than this, or one of them was read on the wrong deck. */
const JOINT_M = 1, ROUNDS = 4, SAME_JOINT_M = 4
const MAP_NEAR_M = 6
/** Share of a bridge that the cloud must show as a deck. The ramps of a bridge over the line lie on banks. */
const MIN_SEEN = 0.5, MIN_SEEN_OVER = 0.1

const [leg, ...rest] = process.argv.slice(2), option = (n) => Number(rest[rest.indexOf(n) + 1])
if (!LEGS[leg] || !rest.includes('--from') || !rest.includes('--to')) { console.error('usage: node roadDecks.mjs west|north --from KM --to KM [--dry-run]'); process.exit(1) }
const hypot = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
const median = (v) => [...v].sort((a, b) => a - b)[v.length >> 1]
const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length

const scene = await openScene(LEGS[leg])
const { ROADS } = await scene.world.load(`/src/world/boston/portland/towns/${leg}Roads.ts`), { decodeRoads, deckKey } = await scene.world.load('/src/world/stations/legRoads.ts')
const towns = (name) => join(ROOT, `src/world/boston/portland/towns/${leg}${name}.ts`)
const bridges = decodeRoads(ROADS).roads.filter((r) => r.bridge).map((road) => ({ road, points: road.points, samples: sampled(road.points) }))
if (existsSync(towns('Crossings'))) {
  const { CROSSINGS } = await scene.world.load(`/src/world/boston/portland/towns/${leg}Crossings.ts`), { decodeCrossings } = await scene.world.load('/src/world/crossings.ts')
  decodeCrossings(CROSSINGS).forEach((crossing, index) => { if (crossing.kind === 'over') { const points = crossing.points.map((p) => [p.past, p.lat]); bridges.push({ crossing, index, points, samples: sampled(points) }) } })
}
const bed = new Map(), squares = []
for (let km = option('--from'); km <= option('--to') + 1e-9; km += SQUARE_KM) squares.push(Number(km.toFixed(3)))

for (const km of squares) {
  const place = await openPlace(scene, km, 0, HALF_M), cloud = await pointCloud(place.toLatLon([0, 0]), HALF_M * REACH)
  if (!cloud) continue
  const town = scene.leg.at(place.s), here = town.past - town.toGame(0), at = (past, right) => [(past - here) * place.way, -right * place.way]
  const read = (q) => cloud.read(place.toLatLon(q))
  for (let past = Math.round((here - HALF_M) / BED_STEP_M) * BED_STEP_M; past <= here + HALF_M; past += BED_STEP_M) {
    const land = [-2, 0, 2].flatMap((d) => [-2, 0, 2].map((l) => read(at(past + d, l))?.land)).filter(Number.isFinite)
    if (land.length > 2) bed.set(past, median(land))
  }
  const ways = waysOf(place).filter((w) => !w.rail && !w.tunnel).map((w) => ({ ...w, points: w.points.map((p) => place.plan.fromPicture(p)) }))
  for (const b of bridges) for (const s of b.samples) {
    const q = at(...s.at), far = Math.hypot(...q)
    if (Math.abs(q[0]) > HALF_M * 1.1 || Math.abs(q[1]) > HALF_M * REACH * 0.95 || far > (s.far ?? Infinity)) continue
    const cells = []
    for (let a = -ACROSS_M; a <= ACROSS_M; a++) for (let l = -ACROSS_M; l <= ACROSS_M; l++) { const v = read([q[0] + a, q[1] + l]); if (v) cells.push(v) }
    const of = (key) => { const v = cells.map((c) => c[key]).filter(Number.isFinite); return v.length >= 5 ? median(v) : null }
    s.far = far
    s.heights = [['deck', of('deck')], ['low', of('low')], ['land', of('land')]].filter(([, y]) => y !== null)
    const next = at(...s.ahead), turn = Math.atan2(next[1] - q[1], next[0] - q[0]), near = ways.flatMap((w) => { const m = nearest(w.points, q); return m && m.d < MAP_NEAR_M ? [{ w, ...m, along: Math.abs(Math.cos(m.turn - turn)) }] : [] })
    const own = near.filter((n) => n.along > 0.9).sort((a, c) => a.d - c.d)[0]
    // A second way of another level that crosses here tells which of the two decks is this one.
    s.under = own ? near.some((n) => n.along < 0.8 && n.w.level > own.w.level && n.w.bridge) : false
  }
}
console.log(`${bridges.length} bridges in the data, the bed of the line is known at ${bed.size} places`)

const beds = [...bed].sort((a, b) => a[0] - b[0]), bedAt = (past) => {
  const near = beds.filter(([p]) => Math.abs(p - past) <= BED_NEAR_M)
  if (near.length > 4) return median(near.map(([, y]) => y))
  const a = beds.findLast(([p]) => p <= past), b = beds.find(([p]) => p > past)
  return a && b && b[0] - a[0] < 2_500 ? a[1] + ((b[1] - a[1]) * (past - a[0])) / (b[0] - a[0]) : NaN
}
const known = bridges.filter(({ samples, crossing }) => { const inCloud = samples.filter((s) => s.heights); return inCloud.length > 1 && inCloud.filter((s) => s.heights.some(([k]) => k !== 'land')).length >= (crossing ? MIN_SEEN_OVER : MIN_SEEN) * inCloud.length })
const joints = known.flatMap((b) => [0, 1].map((end) => ({ b, end, at: end ? b.points.at(-1) : b.points[0], all: [] })))
for (const j of joints) { j.all = joints.filter((o) => hypot(o.at, j.at) < SAME_JOINT_M); j.b[j.end ? 'last' : 'first'] = j }
const heightOf = ({ b, end }) => (end ? b.ys.at(-1) : b.ys[0])
for (let round = 0; round < ROUNDS; round++) for (const b of known) {
  const want = [0, 1].map((end) => { const o = (end ? b.last : b.first).all.filter((j) => j.b !== b && j.b.ys); return o.length ? mean(o.map(heightOf)) : null })
  b.ys = thread(b.samples, round ? want : [null, null])
}
const rows = [], over = []
for (const b of known) {
  const soft = b.ys.map((_, i) => { const r = Math.min(2, i, b.ys.length - 1 - i); return mean(b.ys.slice(i - r, i + r + 1)) })
  const overRail = (run) => {
    const i = Math.min(b.samples.length - 2, Math.max(0, b.samples.findLastIndex((s) => s.run <= run))), [p, q] = [b.samples[i], b.samples[i + 1]], u = (run - p.run) / (q.run - p.run || 1)
    return Math.round((soft[i] + (soft[i + 1] - soft[i]) * u - bedAt(p.at[0] + (q.at[0] - p.at[0]) * u)) * 10)
  }
  const total = b.samples.at(-1).run, n = Math.max(1, Math.round(total / KEEP_M)), row = b.crossing ? b.crossing.points.map((p) => overRail(p.run)) : Array.from({ length: n + 1 }, (_, k) => overRail((total * k) / n))
  if (!row.every(Number.isFinite)) continue
  if (b.crossing) over.push({ ...b, row })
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
  writeFileSync(towns('Crossings'), text.replace(data, bytes.toString('base64')))
}
if (!rest.includes('--dry-run')) writeFileSync(towns('Decks'), `// Made by tools/station-refs/portland/roadDecks.mjs from the USGS 3DEP point cloud (public domain): the ends of a bridge, then its height over the rail in 0.1 m at even steps.
export const DECKS: Readonly<Record<string, readonly number[]>> = {
${rows.map(([k, v]) => `  '${k}': [${v.join()}]`).join(',\n')}
}
`)
await scene.close()
process.exit(0)

/** Points of a road every few metres, each with the next one. */
function sampled(points) {
  const out = []
  let run = 0
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]], len = hypot(a, b), n = Math.max(1, Math.ceil(len / STEP_M))
    for (let k = i === 1 ? 0 : 1; k <= n; k++) { const u = k / n; out.push({ at: [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], ahead: [a[0] + (b[0] - a[0]) * (u + 0.1), a[1] + (b[1] - a[1]) * (u + 0.1)], run: run + len * u }) }
    run += len
  }
  return out
}
function nearest(points, q) {
  let best = null
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(q[0] - a[0] - dx * t, q[1] - a[1] - dy * t)
    if (!best || d < best.d) best = { d, turn: Math.atan2(dy, dx) }
  }
  return best
}
/** The smoothest way through the heights that the cloud has along a road. */
function thread(samples, [first, last]) {
  const all = samples.map((s, i) => {
    const list = (s.heights ?? []).map(([kind, y]) => ({ y, cost: kind === 'land' ? AS_LAND : s.under === (kind === 'low') || !s.heights.some(([k]) => k === 'low') ? 0 : WRONG_TIER }))
    for (const [want, here] of [[first, i === 0], [last, i === samples.length - 1]]) if (here && want !== null) for (const c of list) c.cost += Math.abs(c.y - want) * 2
    return [...list, { y: null, cost: NO_POINT }]
  })
  // `y` null keeps the height of the sample before.
  let states = all[0].map((c) => ({ y: c.y, cost: c.cost, path: [c.y] }))
  for (let i = 1; i < all.length; i++) {
    const step = Math.max(1, samples[i].run - samples[i - 1].run)
    states = all[i].map((c) => {
      let best = null
      for (const s of states) {
        const y = c.y ?? s.y, cost = s.cost + c.cost + (s.y === null || c.y === null ? 0 : Math.max(0, Math.abs(c.y - s.y) - GRADE * step - 0.15) * OFF_GRADE)
        if (!best || cost < best.cost) best = { y, cost, from: s, own: c.y }
      }
      return { y: best.y, cost: best.cost, path: [...best.from.path, best.own] }
    })
  }
  const path = states.sort((a, b) => a.cost - b.cost)[0].path, seen = path.map((y, i) => [i, y]).filter(([, y]) => y !== null)
  return path.map((y, i) => {
    if (y !== null) return y
    const a = seen.findLast(([k]) => k < i), b = seen.find(([k]) => k > i)
    return a && b ? a[1] + ((b[1] - a[1]) * (samples[i].run - samples[a[0]].run)) / (samples[b[0]].run - samples[a[0]].run || 1) : (a ?? b)?.[1] ?? NaN
  })
}

#!/usr/bin/env node
/**
 * Bridges beside the line out of Boston that the map has and the game does not draw -> src/world/boston/portland/sideDecks.json.
 *
 * The way comes from the map, its height and its width from the open USGS point cloud. What the game draws already at that height stays
 * out, so run `npm run scene layers` of both legs before this, without the file in the build. `sideDecks.ts` builds them.
 *
 * usage: node tools/station-refs/portland/sideDecks.mjs --drawn DIR
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pointCloud } from '../../scene/ground.mjs'
import { waysOf } from '../../scene/layers.mjs'
import { ROAD_CODES } from '../lib/kit.mjs'
import { ROOT } from '../lib/paths.mjs'
import { HALF_M, LEGS, fromSurvey, openSquares, toSurvey } from './drawn.mjs'
import { Bed, coverDeck, heightsAt, hypot, mean, median, nearest, sampled, threadDecks } from './deckHeights.mjs'

const REACH = 1.45, SEEN_M = HALF_M * REACH
/** A surface of the game this close to the real height is the bridge itself. */
const SAME_M = 1.7, LANDING_M = 3
/** The models of the bridges over the Turnpike stand up to this much too high: a second deck there would lie under the first. */
const MODEL_OFF_M = 2.9, MODEL_KM = [2.9, 5.45], MODEL_ASIDE_M = 70
/** The boardwalk in the Charles below the Grand Junction. The north squares have its height; the west squares see its end only. */
const NORTH_PATH = 'Dr. Paul Dudley White Path'
/** The pavement of such a bridge runs along its edge. */
const BESIDE_MODEL = [0, 2, 4, 6].flatMap((r) => Array.from({ length: r ? 8 : 1 }, (_, k) => [r * Math.cos((k * Math.PI) / 4), r * Math.sin((k * Math.PI) / 4)]))
/** A shorter rest of a footway that a model or the other leg draws is left out. */
const REST_M = 15
const SHORT_M = 10, CLOSE_GAP = 2, KEEP_M = 8, TWICE_M = 1.2
/** Share of a way where the cloud must show a deck. */
const MIN_SEEN = 0.3
const LOWER_M = 24, DECK_M = 2.5, FOOT_HALF_M = 1.5, EDGE_M = 0.8
/** Steepest end of a bridge. What is steeper joins something else. The road of a bridge over the line leaves room for the train. */
const END_GRADE = 0.14, OVER_TRAIN_M = 6.75, OVER_LEAST_M = 4, OVER_FALL = 0.06
const FLAG = { oneway: 1, bridge: 2, lower: 4, foot: 8 }, FOOT_CLASS = 9
const classOf = (w) => (w.foot ? FOOT_CLASS : /_link$/.test(w.cls) ? 5 : Math.max(0, ROAD_CODES.indexOf(w.cls)))

const argv = process.argv.slice(2), dir = argv[argv.indexOf('--drawn') + 1]
if (!argv.includes('--drawn') || !dir) { console.error('usage: node sideDecks.mjs --drawn DIR'); process.exit(1) }

let rail
const out = { west: [], north: [] }, taken = [], /** Places of each way that the west cut shows, so that the north arm does not draw them again. */ inWest = new Map(), odd = [], count = { road: 0, foot: 0 }
/** Is there a deck of an earlier row at this place and height? */
const isTaken = (q, y) => taken.some((t) => Math.abs(t.at[0] - q[0]) < 60 && Math.abs(t.at[1] - q[1]) < 60 && hypot(t.at, q) < t.half + 0.3 && Math.abs(t.y - y) < SAME_M)
for (const leg of Object.keys(LEGS)) {
  const bed = new Bed(), line = [], squares = [], ways = new Map()
  for (const sq of await openSquares(leg, dir)) {
    rail ??= (await sq.scene.world.load('/src/world/boston/portland/geometry.ts')).portlandGeometry
    const cloud = await pointCloud(sq.place.toLatLon([0, 0]), SEEN_M), p = rail.position(leg, sq.d)
    bed.add(sq.d - HALF_M, sq.d + HALF_M, (e, l) => { const a = rail.position(leg, e), b = rail.position(leg, e + 1), n = Math.hypot(b.x - a.x, b.z - a.z) || 1; return cloud.read(fromSurvey([a.x + ((b.z - a.z) / n) * l, a.z - ((b.x - a.x) / n) * l])) })
    for (let e = sq.d - HALF_M; e < sq.d + HALF_M; e += 5) { const q = rail.position(leg, e); line.push([e, q.x, q.z]) }
    squares.push({ ...sq, at: [p.x, p.z], cloud })
    for (const w of waysOf(sq.place)) if (!ways.has(w.id)) ways.set(w.id, { ...w, points: w.points.map((q) => { const g = sq.place.toLatLon(sq.place.plan.fromPicture(q)); return toSurvey([g.lon, g.lat]) }) })
  }
  const nearLine = (q) => line.reduce((b, [e, x, z]) => { const r = Math.hypot(q[0] - x, q[1] - z); return r < b.r ? { r, d: e } : b }, { r: Infinity })
  const squareOf = (q) => squares.reduce((b, s) => (hypot(q, s.at) < hypot(q, b.at) ? s : b))
  const inReach = (w) => w.points.some((q) => hypot(q, squareOf(q).at) < SEEN_M)
  const read = (q) => squareOf(q).cloud.read(fromSurvey(q))
  const all = [...ways.values()].filter(inReach), bridges = all.filter((w) => w.bridge && !w.rail && !w.tunnel).sort((a, b) => a.foot - b.foot || classOf(a) - classOf(b))
  const modelled = (s) => leg === 'west' && s.d > MODEL_KM[0] * 1000 && s.d < MODEL_KM[1] * 1000 && s.r < MODEL_ASIDE_M && s.y > DECK_M
  const row = (w, half, flags, pts) => {
    const q = pts.map((s) => [s.at[0], s.at[1], s.y].map((v) => Math.round(v * 10)))
    out[leg].push([Math.round(mean(pts.map((s) => s.d))), classOf(w), flags | (w.oneway ? FLAG.oneway : 0) | (w.foot ? FLAG.foot : 0), Math.round(half * 10), ...q[0], ...q.slice(1).flatMap((v, i) => v.map((c, j) => c - q[i][j]))])
  }
  for (const way of bridges) {
    if (leg === 'west' && way.name === NORTH_PATH) continue
    const samples = sampled(way.points)
    for (const s of samples) {
      const sq = squareOf(s.at)
      Object.assign(s, nearLine(s.at), { sq })
      s.out = Math.max(...sq.place.plan.toPicture(sq.place.toPlan(fromSurvey(s.at))).map(Math.abs)) > SEEN_M - 5
      if (s.out) continue
      s.heights = heightsAt((a, l) => read([s.at[0] + a, s.at[1] + l]), way.foot ? 1 : 2)
      const turn = Math.atan2(s.ahead[1] - s.at[1], s.ahead[0] - s.at[0])
      const beside = all.flatMap((o) => { if (o === way || !o.bridge || o.rail || o.foot !== way.foot) return []; const m = nearest(o.points, s.at); return m && m.d < Math.max(12, way.widthM * 1.5) && Math.abs(Math.cos(m.turn - turn)) > 0.96 ? [{ o, d: m.d, m }] : [] })
      if (s.heights.length) coverDeck(s, way, beside, read, bed.height(s.d))
      // Two carriageways share the deck between them.
      s.room = Math.min(...beside.filter(({ o, d }) => o.level === way.level && d > way.widthM / 2).map(({ o, d }) => (d * way.widthM) / (way.widthM + o.widthM)))
      s.under = all.some((o) => { if (o === way || o.level <= way.level || !o.bridge) return false; const m = nearest(o.points, s.at); return m && m.d < 6 && Math.abs(Math.cos(m.turn - turn)) < 0.8 })
    }
    const inCloud = samples.filter((s) => s.heights?.length)
    if (inCloud.length < 2 || inCloud.filter((s) => s.heights.some(([k]) => k !== 'land')).length < inCloud.length * MIN_SEEN) continue
    const ys = threadDecks(samples), soft = ys.map((_, i) => { const r = Math.min(2, i, ys.length - 1 - i); return mean(ys.slice(i - r, i + r + 1)) })
    const wide = []
    samples.forEach((s, i) => {
      s.abs = soft[i]; s.y = soft[i] - bed.height(s.d)
      if (s.out || !Number.isFinite(s.y)) { s.out = true; return }
      const n = hypot(s.ahead, s.at) || 1, side = [-(s.ahead[1] - s.at[1]) / n, (s.ahead[0] - s.at[0]) / n]
      if (!way.foot) for (const f of [-1, 1]) {
        let t = 0
        while (t < way.widthM * 0.75 + 1 && [1, 2].some((more) => { const c = read([s.at[0] + side[0] * f * (t + more), s.at[1] + side[1] * f * (t + more)]); return c && [c.deck, c.low, c.land].some((y) => Number.isFinite(y) && Math.abs(y - s.abs) < EDGE_M) })) t++
        wide.push(t)
      }
      const stack = s.sq.stack(s.at)
      s.known = stack !== null
      s.top = (stack ?? []).filter(([, k]) => k !== 'building' && k !== 'thing').sort((a, b) => Math.abs(a[0] - s.y) - Math.abs(b[0] - s.y))[0]?.[0]
      const round = way.foot && modelled(s) ? BESIDE_MODEL : [[0, 0], [1.2, 0], [-1.2, 1], [0, -1.2]]
      s.there = stack === null ? null : round.some(([x, z]) => (s.sq.stack([s.at[0] + x, s.at[1] + z]) ?? []).some(([y, kind]) => ['road', 'paved', 'rail'].includes(kind) && y - s.y > -SAME_M && y - s.y < (modelled(s) ? MODEL_OFF_M : SAME_M))) || isTaken(s.at, s.y) || (leg === 'north' && (inWest.get(way.id) ?? []).some((q) => hypot(q, s.at) < 3))
      if (leg === 'west') inWest.set(way.id, [...(inWest.get(way.id) ?? []), s.at])
      const land = s.heights.find(([k]) => k === 'land')
      s.other = !s.there && (stack ?? []).some(([y, kind]) => kind === 'road' && y - s.y > SAME_M && y > (s.top ?? 0) + 3 && !s.heights.some(([, h]) => Math.abs(h - (s.abs - s.y) - y) < SAME_M))
    })
    // Outside the picture a bridge goes on as at its edge.
    for (const list of [samples, [...samples].reverse()]) { let last = null; for (const s of list) { if (s.there === null) s.there = last; else if (s.there !== undefined) last = s.there } }
    const gone = samples.map((s) => !s.out && s.there === false)
    for (let i = 0; i < gone.length; i++) if (!gone[i] && !samples[i].out && gone.slice(Math.max(0, i - CLOSE_GAP), i).some(Boolean) && gone.slice(i + 1, i + 1 + CLOSE_GAP).some(Boolean)) gone[i] = true
    const half = way.foot ? Math.min(FOOT_HALF_M, way.widthM / 2) : Math.min(way.widthM * 0.7 + 0.5, Math.max(way.widthM * 0.4, wide.length ? median(wide) + 0.5 : 0), ...[samples.map((s) => s.room).filter(Number.isFinite)].flatMap((v) => (v.length > 1 ? [Math.max(way.widthM * 0.4, median(v))] : [])))
    for (let i = 0; i < gone.length;) {
      if (!gone[i]) { i++; continue }
      let e = i
      while (e < gone.length && gone[e]) e++
      const from = Math.max(0, i - (i && !samples[i - 1].out ? 1 : 0)), to = Math.min(gone.length - 1, e - (e < gone.length && !samples[e].out ? 0 : 1)), run = samples.slice(from, to + 1).map((s) => ({ ...s }))
      i = e
      const long = run.at(-1).run - run[0].run
      if (run.length < 2 || long < (way.foot && (run.some(modelled) || inWest.has(way.id)) ? REST_M : SHORT_M)) continue
      if (run.filter((s) => s.other).length > run.length / 2) { odd.push(`${leg} d ${run[0].d.toFixed(0)}: ${way.name ?? way.cls} at ${run[run.length >> 1].y.toFixed(1)} m, the game has another height`); continue }
      // Its ends lie on what the game has there, where that is near.
      for (const k of [0, run.length - 1]) { const s = run[k]; if (s.top !== undefined && Math.abs(s.top - s.y) < LANDING_M) { const off = s.top - s.y; run.forEach((r, j) => { const far = Math.abs(run[j].run - s.run); if (far < 20) r.y += off * (1 - far / 20) }) } }
      for (const s of run) if (s.y > OVER_LEAST_M) s.y = Math.max(s.y, OVER_TRAIN_M - Math.max(0, s.r - half - OVER_LEAST_M) * OVER_FALL)
      const steep = (a, b) => Math.abs(a.y - b.y) > Math.abs(a.run - b.run) * END_GRADE + 0.1
      if (!way.foot) { while (run.length > 1 && steep(run[0], run[1])) run.shift(); while (run.length > 1 && steep(run.at(-1), run.at(-2))) run.pop() }
      if (run.length < 2) continue
      const n = Math.max(1, Math.round((run.at(-1).run - run[0].run) / KEEP_M)), pts = Array.from({ length: n + 1 }, (_, k) => run[Math.round(((run.length - 1) * k) / n)])
      row(way, half, FLAG.bridge, pts)
      for (const s of run) taken.push({ at: s.at, half, y: s.y })
      count[way.foot ? 'foot' : 'road'] += long / 1000
      // No pier stands on a street below.
      for (const o of all) if (o !== way && !o.tunnel && o.level < way.level && !o.rail) {
        const low = sampled(o.points).filter((p) => run.some((s) => hypot(s.at, p.at) < LOWER_M))
        if (low.length < 2) continue
        for (const p of low) { const h = heightsAt((a, l) => read([p.at[0] + a, p.at[1] + l])); p.d = nearLine(p.at).d; p.y = (h.find(([k]) => k === 'land') ?? h[0])?.[1] - bed.height(p.d) }
        const flat = low.filter((p) => Number.isFinite(p.y) && p.y < run[run.length >> 1].y - DECK_M)
        if (flat.length > 1 && hypot(flat[0].at, flat.at(-1).at) > TWICE_M) row(o, o.foot ? 1 : o.widthM / 2, FLAG.lower, [flat[0], ...(flat.length > 4 ? [flat[flat.length >> 1]] : []), flat.at(-1)])
      }
    }
  }
  out[leg] = [...new Map(out[leg].map((r) => [r.join(), r])).values()].sort((a, b) => a[0] - b[0])
}
const path = join(ROOT, 'src/world/boston/portland/sideDecks.json')
writeFileSync(path, `${JSON.stringify(out)}\n`)
for (const t of odd) console.log(`  ${t}`)
console.log(`${Object.entries(out).map(([k, v]) => `${k} ${v.filter((r) => r[2] & FLAG.bridge).length} bridges and ${v.filter((r) => r[2] & FLAG.lower).length} streets below`).join(', ')}, ${count.road.toFixed(1)} km of road and ${count.foot.toFixed(1)} km of footway, ${(readFileSync(path).length / 1024).toFixed(0)} KB`)
process.exit(0)

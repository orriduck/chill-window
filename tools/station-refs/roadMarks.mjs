#!/usr/bin/env node
/**
 * What the map says about the paint of the streets beside an open leg: lanes, turns, crossings, stop and yield signs, signals.
 * The game plans the marks from it (src/world/stations/roadMarks.ts). A leg without this file gets the rule of its country.
 *
 *   node tools/station-refs/roadMarks.mjs <leg> [--from KM] [--to KM] [--reach M]
 *
 * <leg> as in `npm run scene`. It asks Overpass for the strip once (kept outside the repository), lays the map over the streets that the
 * game draws, and writes `marks.ts` beside the `roads.ts` of the leg. Run it again after each bake of the streets: the file names the
 * streets that it counts, and the game leaves it out when they changed. Then `node tools/station-refs/lib/lines.mjs`.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { nearestOn } from '../scene/fit.mjs'
import { FIT_QUERY, legName, M_PER_DEG, openPlace, openScene, spotAt } from '../scene/place.mjs'
import { cachePath, readCache, writeCache } from './lib/http.mjs'
import { overpass } from './lib/osm.mjs'
import { ROOT } from './lib/paths.mjs'

const [name] = process.argv.slice(2), option = (key, or) => { const i = process.argv.indexOf(`--${key}`); return i < 0 ? or : Number(process.argv[i + 1]) }
if (!name || name.startsWith('--')) throw new Error('usage: roadMarks.mjs <leg> [--from KM] [--to KM] [--reach M]')
const CHUNK_KM = 12, CELL_KM = 1, STRIP_M = 3_200, ON_STREET_M = 4.5, PARALLEL = 0.94, LANE_M = [2.35, 5.5], NODE_M = 6
const BOSTON = { 'boston-south-allston': 'west', 'boston-south-portland-me': 'north' }, KIND = { crossing: 0, stop: 1, give_way: 2, traffic_signals: 3 }
const reach = option('reach', 700), scene = await openScene(name), { world: { m }, leg } = scene
const ends = [leg.fromS, leg.toS].map((s) => leg.fromStop(s) / 1_000).sort((a, b) => a - b), from = Math.max(ends[0], option('from', ends[0])), to = Math.min(ends[1], option('to', ends[1]))

/** The streets and signs of a strip along the leg, from one question to the map. */
async function strip(a, b) {
  const line = []
  for (let km = a; km <= b + 0.25; km += 0.5) { const { lat, lon } = spotAt(scene, Math.min(Math.max(km, ends[0]), ends[1])).rough; line.push(lat.toFixed(4), lon.toFixed(4)) }
  const path = cachePath('road-marks', `${legName(leg)},${a},${b},${STRIP_M}`), kept = readCache(path)
  if (kept) return kept
  const at = `(around:${STRIP_M},${line.join()})`, { json } = await overpass(`[out:json][timeout:180];(${[...FIT_QUERY, 'node[highway~"^(crossing|stop|give_way|traffic_signals)$"]'].map((q) => `${q}${at};`).join('')});out body geom;`, scene.countries.length > 1 ? null : scene.countries[0])
  const map = { elements: json.elements.map(({ type, id, tags, nodes, geometry, lat, lon, bounds }) => ({ type, id, tags, nodes, geometry, lat, lon, bounds })) }
  writeCache(path, map)
  return map
}
const near = ({ elements }, { lat, lon }, r) => {
  const dy = r / M_PER_DEG, dx = dy / Math.cos((lat * Math.PI) / 180)
  return { elements: elements.filter((e) => (e.bounds ? e.bounds.minlat < lat + dy && e.bounds.maxlat > lat - dy && e.bounds.minlon < lon + dx && e.bounds.maxlon > lon - dx : Math.abs(e.lat - lat) < dy && Math.abs(e.lon - lon) < dx)) }
}

const whole = (v) => (/^\d+$/.test(v ?? '') ? Number(v) : 0), turnsOf = (v, n) => (v && v.split('|').length === n && /left|right|through/.test(v) ? v.replace(/none/g, '').replace(/slight_|sharp_/g, '') : '')
/** Lanes in the direction of the way on the map, against it and for both, with their turns. Null where the map does not say. */
function lanesOf(t) {
  const all = whole(t.lanes)
  if (t.oneway === 'yes' || t.oneway === '-1' || /^motorway/.test(t.highway) || t.junction === 'roundabout') return all ? [all, 0, 0, turnsOf(t['turn:lanes'], all), ''] : null
  const both = whole(t['lanes:both_ways']) ? 1 : 0, f0 = whole(t['lanes:forward']) || (t['turn:lanes:forward']?.split('|').length ?? 0), b0 = whole(t['lanes:backward']) || (t['turn:lanes:backward']?.split('|').length ?? 0)
  if (!all && !(f0 && b0)) return null
  const sum = all || f0 + b0 + both, f = f0 || (b0 ? sum - both - b0 : Math.floor((sum - both) / 2)), b = b0 || sum - both - f
  if (sum < 2 || f < 1 || b < 1) return null
  const shared = f + b + both === sum ? both : 0
  // Three lanes without more: in America the middle one is for turns from both sides.
  if (!f0 && !b0 && sum === 3 && !both) return scene.countries.every((c) => c === 'USA' || c === 'Canada') ? [1, 1, 1, '', ''] : null
  return [f, b, shared, turnsOf(t['turn:lanes:forward'], f), turnsOf(t['turn:lanes:backward'], b)]
}
const painted = ({ tags: t }) => t.highway !== 'crossing' || !(/unmarked|informal|^no$/.test(t.crossing ?? '') || t['crossing:markings'] === 'no')

const votes = new Map(), nodes = new Map()
let data = null, raw = null, chunk = null, map = null, poor = 0
for (let km = from + CELL_KM / 2; km < to + CELL_KM / 2; km += CELL_KM) {
  const at = Math.min(km, to), c = Math.floor((at - ends[0]) / CHUNK_KM)
  if (c !== chunk) map = await strip(ends[0] + c * CHUNK_KM, Math.min(ends[1], ends[0] + (chunk = c, c + 1) * CHUNK_KM))
  const place = await openPlace(scene, at, 0, reach, async (p, r) => near(map, p, r)), towns = scene.laid.towns
  if (!raw) { data = await towns.line.roads(); raw = new Map(m.roads.decodeRoads(data).roads.map((r) => [r.id, r])) }
  if (!place.fit.ok) { poor++; continue }
  const ways = place.osm.elements.filter((e) => e.type === 'way' && e.tags?.highway && e.geometry?.length > 1), lines = ways.map((w) => w.geometry.map(place.toPlan)), on = nearestOn(lines, ON_STREET_M * 2)
  const streets = place.plan.streets.filter((s) => s.id !== undefined && s.cls <= 9 && s.cls !== 8)
  for (const s of streets) {
    const count = new Map()
    for (let i = 1; i < s.points.length; i++) {
      const [a, b] = [s.points[i - 1], s.points[i]], n = Math.hypot(b[0] - a[0], b[1] - a[1]), steps = Math.max(1, Math.round(n / 8))
      if (n < 0.5) continue
      for (let k = 0; k < steps; k++) {
        const t = (k + 0.5) / steps, q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
        if (Math.abs(q[0]) > reach) continue
        let way = 0
        const hit = on(q, (_, u, v) => { const l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1, cos = ((b[0] - a[0]) * (v[0] - u[0]) + (b[1] - a[1]) * (v[1] - u[1])) / n / l; return Math.abs(cos) > PARALLEL })
        if (!hit || hit.d > ON_STREET_M) continue
        const line = lines[hit.line]
        for (let j = 1, best = Infinity; j < line.length; j++) {
          const [u, v] = [line[j - 1], line[j]], l2 = (v[0] - u[0]) ** 2 + (v[1] - u[1]) ** 2 || 1, w = Math.min(1, Math.max(0, ((q[0] - u[0]) * (v[0] - u[0]) + (q[1] - u[1]) * (v[1] - u[1])) / l2)), d = Math.hypot(u[0] + (v[0] - u[0]) * w - q[0], u[1] + (v[1] - u[1]) * w - q[1])
          if (d < best) { best = d; way = Math.sign((b[0] - a[0]) * (v[0] - u[0]) + (b[1] - a[1]) * (v[1] - u[1])) }
        }
        count.set(`${hit.line},${way}`, (count.get(`${hit.line},${way}`) ?? 0) + 1)
      }
    }
    const best = [...count].sort((a, b) => b[1] - a[1])[0]
    if (!best) continue
    const [line, way] = best[0].split(',').map(Number), lanes = lanesOf(ways[line].tags)
    if (best[1] <= (votes.get(s.id)?.n ?? 0)) continue
    const width = (2 * s.halfM) / (lanes ? lanes[0] + lanes[1] + lanes[2] : 1)
    votes.set(s.id, { n: best[1], lanes: !lanes || width < LANE_M[0] || width > LANE_M[1] * (s.oneway && lanes[0] === 1 ? 2 : 1) || s.oneway !== (lanes[1] === 0) ? null : way > 0 || s.oneway ? lanes : [lanes[1], lanes[0], lanes[2], lanes[4], lanes[3]] })
  }
  const drawn = nearestOn(streets.map((s) => s.points), NODE_M)
  for (const e of place.osm.elements) {
    if (e.type !== 'node' || !(e.tags?.highway in KIND) || !painted(e) || nodes.has(e.id)) continue
    const q = place.toPlan(e), hit = Math.abs(q[0]) < (CELL_KM * 1_000) / 2 + 20 && drawn(q)
    if (!hit) continue
    // The same place on the street as the data count it.
    const s = streets[hit.line], r = raw.get(s.id), game = scene.laid.towns.roads.roads.filter((o) => o.id === s.id), past = pastOf(place, hit.x), p = nearestPoint(r, game, past, -hit.y * place.way)
    if (p) nodes.set(e.id, [KIND[e.tags.highway], Number(p[0].toFixed(1)), Number(p[1].toFixed(1)), ...(e.tags['crossing:island'] === 'yes' || e.tags.crossing === 'island' ? [1] : [])])
  }
  process.stderr.write(`\rkm ${at.toFixed(1)}: ${votes.size} streets, ${nodes.size} signs and crossings `)
}

function pastOf(place, along) { return place.s + along * place.way - scene.laid.baseS }
/** Street of the data under a place of the game: `toGame` only moves it along the line. */
function nearestPoint(r, game, past, right) {
  if (!r) return null
  const own = game.flatMap((g) => g.points.map((p) => [p, r.points.find((q) => Math.abs(q[1] - p[1]) < 1e-6)])).filter(([, q]) => q).sort((a, b) => Math.hypot(a[0][0] - past, a[0][1] - right) - Math.hypot(b[0][0] - past, b[0][1] - right))[0]
  return own ? [past - own[0][0] + own[1][0], right] : null
}

const rows = [...votes].filter(([, v]) => v.lanes).sort((a, b) => a[0] - b[0]).map(([id, { lanes: [f, b, s, tf, tb] }]) => [id, f, b, s, ...(tf || tb ? [tf, ...(tb ? [tb] : [])] : [])])
const out = { roads: m.marks.roadsKey(data), lanes: rows, nodes: [...nodes.values()].sort((a, b) => a[1] - b[1]) }, line = scene.laid.towns.line, side = BOSTON[legName(leg)]
const file = side ? join(ROOT, `src/world/boston/portland/towns/${side}Marks.ts`) : join(ROOT, 'src/generated/lines', line.id, 'marks.ts'), type = side ? '../../../stations/roadMarks' : '../../../world/stations/roadMarks'
writeFileSync(file, `// Generated by tools/station-refs/roadMarks.mjs. © OpenStreetMap contributors, ODbL 1.0.\nimport type { RoadMarkData } from '${type}'\n\nexport const MARKS: RoadMarkData = ${JSON.stringify(out)}\n`)
console.log(`\n${file.slice(ROOT.length + 1)}: ${rows.length} of ${raw.size} streets with lanes, ${rows.filter((r) => r[4] || r[5]).length} with turns, ${[0, 1, 2, 3].map((k) => `${out.nodes.filter((n) => n[0] === k).length} ${Object.keys(KIND)[k]}`).join(', ')}, ${Math.round(readFileSync(file).length / 1024)} KB${poor ? `; ${poor} km without a good fit are left out` : ''}`)
await scene.close()
process.exit(0)

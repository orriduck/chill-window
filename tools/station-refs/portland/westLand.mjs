/** The open cut of the west arm, Back Bay to Allston: its land, its walls, the mouth of the cover and the ramps of its bridges.
 *
 *   node_modules/.bin/vite-node tools/station-refs/portland/westLand.mjs path/to/west.geojsonl
 *
 * `west.geojsonl` is the OSM export that boston-entry/west.mjs makes. westLand.py measures the land (westLand.json). This part
 * puts the concrete on it: `cut` in every plan of the corridor. Run it again after boston-entry/west.mjs or repairWestRoad.mjs.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { portlandGeometry as rail } from '../../../src/world/boston/portland/geometry'
import { westMap } from '../../../src/world/boston/portland/route'

const ROOT = 'src/world/boston/portland', PLANS = join(ROOT, 'stationPlans')
const temp = mkdtempSync(join(tmpdir(), 'west-land-')), axis = []
for (let d = Math.ceil(westMap[0].journey) + 1; d <= 7176; d += 5) {
  const i = westMap.findIndex(p => p.journey > d), a = westMap[i - 1], b = westMap[i], u = (d - a.journey) / (b.journey - a.journey)
  axis.push([d, a.lat + (b.lat - a.lat) * u, a.lon + (b.lon - a.lon) * u])
}
writeFileSync(join(temp, 'axis.json'), JSON.stringify(axis))
execFileSync('uv', ['run', '-q', 'tools/station-refs/portland/westLand.py', join(temp, 'axis.json'), process.argv[2]], { stdio: 'inherit' })
const { westLand } = await import('../../../src/world/boston/portland/westLand')
const { from, step, cut } = JSON.parse(readFileSync(join(ROOT, 'westLand.json')))

const AZIMUTH = 20.321733 * Math.PI / 180, COS = Math.cos(AZIMUTH), SIN = Math.sin(AZIMUTH)
// A tile can have its own origin (`at`), away from the rail.
const origins = new Map(JSON.parse(readFileSync(join(ROOT, 'westCorridor.json'))).map(t => [t.d, t.at]))
const plans = readdirSync(PLANS).filter(f => f.startsWith('r2-pike-')).map(f => {
  const plan = JSON.parse(readFileSync(join(PLANS, f))), d = Number(f.match(/\d+/g).at(-1)), at = origins.get(d), { x, z } = at ? { x: at[0], z: at[1] } : rail.position('west', d)
  return { file: join(PLANS, f), d, x, z, plan, rows: [] }
})
const colour = (plan, hex) => plan.colours.includes(hex) ? plan.colours.indexOf(hex) : plan.colours.push(hex) - 1
/** World point `lateral` metres beside the line. Positive is the side of the second track. */
function beside(d, lateral) {
  const p = rail.position('west', d), a = rail.position('west', d - 1), b = rail.position('west', d + 1), n = Math.hypot(b.x - a.x, b.z - a.z)
  return [p.x + (b.z - a.z) / n * lateral, p.z - (b.x - a.x) / n * lateral]
}
/** A bar from `p` to `q` in world metres, in the tile that is nearest to `d`. */
function bar(d, p, q, y, y2, w, h, hex, base) {
  const tile = plans.reduce((best, t) => Math.abs(t.d - d) < Math.abs(best.d - d) ? t : best)
  const local = ([x, z]) => [(x - tile.x) * COS - (z - tile.z) * SIN, (x - tile.x) * SIN + (z - tile.z) * COS]
  const [ax, az] = local(p), [bx, bz] = local(q), n = Math.hypot(bx - ax, bz - az)
  if (n < .01) return
  const ox = (az - bz) / n * w / 2, oz = (bx - ax) / n * w / 2
  const row = [ax, az, bx, bz, y, y2, w, h, ax + ox, az + oz, bx + ox, bz + oz, ...(base === undefined ? [] : [base])].map(v => Math.round(v * 1000))
  tile.rows.push([colour(tile.plan, hex), ...row])
}

/** A slab with any four corners: `a` and `b` at its start, `c` and `e` beyond them at its end. */
function slab(d, a, b, c, e, y, y2, h, hex) {
  const tile = plans.reduce((best, t) => Math.abs(t.d - d) < Math.abs(best.d - d) ? t : best)
  const local = ([x, z]) => [(x - tile.x) * COS - (z - tile.z) * SIN, (x - tile.x) * SIN + (z - tile.z) * COS]
  const [p, q, r, s] = [a, b, c, e].map(local), mid = (u, v) => u.map((w, k) => (w + v[k]) / 2), from = mid(p, q), to = mid(s, r)
  tile.rows.push([colour(tile.plan, hex), ...[...from, ...to, y, y2, Math.hypot(p[0] - q[0], p[1] - q[1]), h, ...p, ...s].map(v => Math.round(v * 1000))])
}
const WHITE = '#d8d6cd', YELLOW = '#c79a3a'

const WALL = ['#9b958a', '#938d81', '#a09a8e'], COPING = '#b3ada0', KICK = '#6f695f', FENCE = '#414342'
/** Metres of wall between two joints, and metres that the coping stands over the land. */
const BAY = 2, CURB_M = .85
let metres = 0
for (const side of [-1, 1]) {
  const edges = cut[side]
  for (let i = 1; i < edges.length; i++) {
    const a = edges[i - 1], b = edges[i], d = from + (i - 1) * step
    if (!a || !b) continue
    const at = (e, k, off) => beside(d + k * step, side * (e[0] + off)), mid = d + step / 2, y = [a[2] + CURB_M, b[2] + CURB_M]
    bar(mid, at(a, 0, -.2), at(b, 1, -.2), ...y, .5, 0, WALL[Math.floor(i / BAY) % WALL.length], Math.min(a[1], b[1]) - .6)
    bar(mid, at(a, 0, -.22), at(b, 1, -.22), y[0] + .09, y[1] + .09, .66, .18, COPING)
    bar(mid, at(a, 0, -.47), at(b, 1, -.47), a[1] + .25, b[1] + .25, .06, .7, KICK)
    if (i % BAY === 0) bar(mid, at(a, 0, -.45), at(a, 0, -.56), y[0], y[0], .55, 0, COPING, a[1] - .6)
    bar(mid, at(a, 0, -.2), at(b, 1, -.2), y[0] + 1.35, y[1] + 1.35, .06, .06, FENCE)
    bar(mid, at(a, 0, -.2), at(a, 0, -.27), y[0] + 1.38, y[0] + 1.38, .07, 0, FENCE, y[0])
    metres += step
  }
}

// The west mouth of the cover: a lintel over the railway and the Pike, piers between them, and the dark behind.
const MOUTH_D = 2846.4, CLEAR_M = 5.6, over = lateral => westLand(2840, lateral)
const PIERS = [[-54, -33.2], [-18.2, -16.9], [-6, -3.4], [7.7, 12.5]]
const [left, right] = [12.5, -54]
/** Here the beams of the Dalton Street deck are the lintel. */
const DECK_OVER_MOUTH = [-55, -10]
for (const [p, q] of PIERS) bar(MOUTH_D, beside(MOUTH_D, p), beside(MOUTH_D, q), CLEAR_M, CLEAR_M, 1.4, 0, WALL[0], -1)
for (let l = right; l < left; l += (left - right) / 8) {
  const l2 = l + (left - right) / 8, y = [Math.max(CLEAR_M + 1.2, over(l) + CURB_M), Math.max(CLEAR_M + 1.2, over(l2) + CURB_M)]
  if (l > DECK_OVER_MOUTH[0] && l2 < DECK_OVER_MOUTH[1]) continue
  bar(MOUTH_D, beside(MOUTH_D, l), beside(MOUTH_D, l2), ...y, 1.6, 0, WALL[1], CLEAR_M)
  bar(MOUTH_D, beside(MOUTH_D, l), beside(MOUTH_D, l2), y[0] + .1, y[1] + .1, 1.8, .2, COPING)
}

// The Pike runs on under the city between its two mouths: two carriageways, each with a floor, walls, a roof and lamps.
// Rows are [journey, inner edge, outer edge, road, clear height]. The map gives the line; beside Back Bay the platform hall
// pushes it out. The roof stays under the surveyed land.
const TUNNEL = [
  [[1871, -4.2, -19.2, 1.59, 5], [1905, -4.6, -19.2, 1.5, 5], [1940, -8.6, -21.4, 1.1, 4.8], [1974, -13.1, -24.4, .8, 4.5], [2060, -13.1, -24.4, .3, 4.5], [2175, -13.1, -24.4, -.2, 4.7], [2290, -12.6, -24, -.1, 4.8], [2400, -9.6, -21, -.1, 5], [2480, -6.6, -17.4, -.1, 5.2], [2620, -6.2, -17, -.9, 4.8], [2700, -6.2, -16.9, -1.5, 4.7], [2770, -6.2, -16.9, -.9, 4.8], [2845.7, -6, -16.9, -.07, 5.6]],
  [[1876, -19.8, -34.4, 1.58, 5], [1905, -19.8, -34.4, 1.5, 5], [1940, -22, -35, 1.1, 4.8], [1974, -25, -36.4, .8, 4.5], [2060, -25, -36.4, .3, 4.5], [2175, -25, -36.4, -.2, 4.7], [2290, -24.6, -36, -.1, 4.8], [2400, -21.6, -33, -.1, 5], [2480, -18.2, -32, -.1, 5.2], [2620, -18.2, -32.6, -.9, 4.8], [2700, -18.2, -33, -1.5, 4.7], [2770, -18.2, -33.2, -.9, 4.8], [2845.7, -18.2, -33.2, -.07, 5.6]]
]
const TUNNEL_STEP_M = 10, TILE = '#a9a698', TILE_BAND = '#8a877c', ROOF = '#4d4c49', LAMP = '#f1e6c8', ROAD = '#47494a'
for (const rows of TUNNEL) {
  const at = d => { const i = Math.max(1, rows.findIndex(r => r[0] >= d)), a = rows[i - 1], b = rows[i], t = (d - a[0]) / (b[0] - a[0]), s = t * t * (3 - 2 * t); return a.map((v, k) => v + (b[k] - v) * (k === 1 || k === 2 ? s : t)) }
  const [first, last] = [rows[0][0], rows.at(-1)[0]], n = Math.ceil((last - first) / TUNNEL_STEP_M), step = (last - first) / n
  for (let i = 0; i < n; i++) {
    const a = at(first + i * step), b = at(first + (i + 1) * step), d = first + (i + .5) * step
    const strip = (u, v, y, h, hex, from = 0, to = 1) => {
      const mix = (k, t) => a[k] + (b[k] - a[k]) * t, edge = (t, w) => beside(first + (i + t) * step, mix(1, t) + (mix(2, t) - mix(1, t)) * w)
      slab(d, edge(from, u), edge(from, v), edge(to, v), edge(to, u), y(from), y(to), h, hex)
    }
    const road = t => a[3] + (b[3] - a[3]) * t, roof = t => road(t) + a[4] + (b[4] - a[4]) * t
    strip(0, 1, t => road(t) - .1, .2, ROAD)
    strip(-.03, 1.03, t => roof(t) + .15, .3, ROOF)
    for (const [u, v] of [[-.03, 0], [1, 1.03]]) {
      const w = u < 0 ? .012 : -.012
      strip(u, v, t => (road(t) + roof(t)) / 2, a[4] + .3, TILE)
      strip(Math.min(u, u + w), Math.max(v, v + w), t => road(t) + 1.15, .3, TILE_BAND)
      strip(Math.min(u, u + w * 2), Math.max(v, v + w * 2), t => road(t) + .3, .6, TILE_BAND)
    }
    const lanes = Math.round((a[1] - a[2] - 1.6) / 3.6)
    for (let l = 1; l < lanes; l++) strip(.05 + .9 * l / lanes - .005, .05 + .9 * l / lanes + .005, t => road(t) + .012, .02, WHITE, .1, .4)
    for (const [u, hex] of [[.05, YELLOW], [.95, WHITE]]) strip(u - .005, u + .005, t => road(t) + .012, .02, hex)
    for (const u of [.25, .75]) strip(u - .02, u + .02, t => roof(t) - .05, .1, LAMP, .25, .65)
  }
}

// A bridge comes down to the real street, not to the level of the rail.
const ASPHALT = '#47494a', GRADE = .08, LONGEST_M = 113
const line = Array.from({ length: 4800 }, (_, i) => ({ d: 1900 + i, ...rail.position('west', 1900 + i) }))
function landAt(x, z) {
  const near = line.reduce((best, p) => Math.hypot(p.x - x, p.z - z) < Math.hypot(best.x - x, best.z - z) ? p : best)
  const [ox, oz] = beside(near.d, 1)
  return westLand(near.d, (x - near.x) * (ox - near.x) + (z - near.z) * (oz - near.z))
}
// The surveyed walls take the place of the mapped ones, which had one height for all.
const STONE = '#68635e'
for (const tile of plans) {
  const stone = tile.plan.colours.indexOf(STONE), cement = tile.plan.colours.indexOf('#a09e97')
  tile.plan.beams = tile.plan.beams.filter(b => !(b[0] === stone && b[7] === 450 && b[8] === 2800 || b[0] === cement && b[7] === 590 && b[8] === 180 && b[5] === 2550))
}
// Decks that the bridges of the map carry on from (CARRIED_DECKS in towns.ts): no ramp comes down there, and the parapet is open
// where a slip road joins. [journey, lateral] of the top of the ramp, and of both ends of each opening.
const CARRIED = [{ top: [3410, -57], open: [[[3418.5, -7], [3418.5, -31]], [[3401.7, -6], [3401.7, -43]]] }] // Bowker Overpass
const ramps = [], quads = JSON.parse(readFileSync(join(ROOT, 'pikeRampsData.json')))
for (const tile of plans) {
  const { beams } = tile.plan, asphalt = tile.plan.colours.indexOf(ASPHALT)
  const world = (x, z) => [tile.x + (x * COS + z * SIN) / 1000, tile.z + (-x * SIN + z * COS) / 1000]
  // A ramp that ends on the level landing of another street stays as it is: the landing carries it on.
  const landings = beams.filter(b => b[0] === asphalt && b[8] === 460 && b[5] === b[6])
  const onLanding = ([, x, z, u, v, , , w], px, pz) => {
    const n = Math.hypot(u - x, v - z), along = ((px - x) * (u - x) + (pz - z) * (v - z)) / n, across = ((px - x) * (v - z) - (pz - z) * (u - x)) / n
    return along > -200 && along < n + 200 && Math.abs(across) < w / 2 + 1000
  }
  for (let i = 0; i + 3 < beams.length; i++) {
    const slab = beams[i], fill = beams[i + 3]
    if (slab[0] !== asphalt || slab.length !== 13 || fill.length !== 14 || slab[5] < 5000 || slab[1] !== fill[1] || slab[2] !== fill[2]) continue
    const [, x, z, u, v, top] = slab, n = Math.hypot(u - x, v - z), dir = [(u - x) / n, (v - z) / n]
    const [ex, ez] = [slab[9] - x, slab[10] - z], m = value => Math.round(value) / 1000
    if (CARRIED.some(({ top: at }) => { const [wx, wz] = world(x, z), [cx, cz] = beside(...at); return Math.hypot(wx - cx, wz - cz) < 4 })) { beams.splice(i, 4); i--; continue }
    const keep = () => ramps.push({ d: tile.d, yFootMm: slab[6], quad: [x - ex, z - ez, x + ex, z + ez, slab[3] + ex, slab[4] + ez, slab[3] - ex, slab[4] - ez].map(m) })
    if (landings.some(l => onLanding(l, u, v))) { keep(); continue }
    let length = 8, end
    for (; length <= LONGEST_M; length++) {
      end = landAt(...world(x + dir[0] * length * 1000, z + dir[1] * length * 1000)) + .05
      if (Math.abs(top / 1000 - end) <= length * GRADE) break
    }
    const low = Math.round(end * 1000)
    for (const row of beams.slice(i, i + 4)) {
      const lift = row[5] - top, shift = [row[1] - x, row[2] - z], half = row.length > 9 ? [row[9] - row[1], row[10] - row[2]] : null
      row[3] = Math.round(x + shift[0] + dir[0] * length * 1000); row[4] = Math.round(z + shift[1] + dir[1] * length * 1000); row[6] = low + lift
      if (half) { row[11] = row[3] + half[0]; row[12] = row[4] + half[1] }
    }
    fill[13] = Math.min(-440, low - 1500)
    keep()
    console.log(tile.d, 'ramp', length, 'm down to', end.toFixed(1), quads.length)
  }
}

const frameOf = tile => (x, z) => [tile.x + (x * COS + z * SIN) / 1000, tile.z + (-x * SIN + z * COS) / 1000]
/** The parts of a bar where `inside(x, z, top)` is false, in world metres. */
function open(tile, row, inside) {
  const world = frameOf(tile), top = u => (row[5] + (row[6] - row[5]) * u + row[8] / 2) / 1000
  const hit = u => inside(...world(row[1] + (row[3] - row[1]) * u, row[2] + (row[4] - row[2]) * u), top(u))
  const steps = Math.max(8, Math.ceil(Math.hypot(row[3] - row[1], row[4] - row[2]) / 250)), kept = []
  let start = null
  for (let i = 0; i <= steps; i++) {
    const out = !hit(i / steps)
    if (out) start ??= i / steps
    if (start !== null && (!out || i === steps)) { if (out || (i - 1) / steps > start) kept.push([start, out ? 1 : (i - 1) / steps]); start = null }
  }
  if (kept.length === 1 && kept[0][0] === 0 && kept[0][1] === 1) return [row]
  return kept.map(([u, v]) => {
    const at = (k, j, t) => Math.round(row[k] + (row[j] - row[k]) * t), part = [...row]
    for (const k of [1, 2, 9, 10]) if (k < row.length) { part[k] = at(k, k + 2, u); part[k + 2] = at(k, k + 2, v) }
    part[5] = at(5, 6, u); part[6] = at(5, 6, v)
    return part
  })
}

// A street that the map carries onto a baked deck: a slab from the deck down to the street, and a gap in the parapet for it.
// `deck` lies inside the deck, `street` on the surface street, [journey, lateral]. `shift` moves the slab to its right.
// `plain`: no parapet. `base`: the fill below it goes down to here.
const JOINS = [
  { name: 'BU Bridge', deck: [5019.5, -31.5], street: [5032, -58], deckY: 7.98, width: 18.5, shift: 2.25, base: 4 },
  { name: 'Massachusetts Avenue, east deck', deck: [3022.5, 51], street: [3010.5, 65], deckY: 4.75, width: 12.4, shift: 0, plain: true },
  { name: 'Massachusetts Avenue, west deck', deck: [3008.7, 53], street: [3004.5, 66], deckY: 4.61, width: 12.4, shift: 0, plain: true },
  { name: 'Massachusetts Avenue ramp to the Pike', deck: [3322, -29], street: [3236, -38], deckY: -0.33, width: 4.2, shift: 0, plain: true }
]
const PARAPET = '#a09e97', RAIL_TOP = '#c4c0b6'
// Streets that cross the cut beside the west mouth on decks of their own: [journey, lateral, top of the road] from OSM and the
// surveyed land at both ends. `open`: sides without a parapet from one share of the length to another, where a street comes in.
const DECK_LAP_M = [6, 1.5]
const DECKS = [
  { name: 'Boylston Street', width: 20, points: [[2849, -43.5, 6.1], [2864, -40, 6.2], [2914, -24.5, 6.3], [2953, -10.5, 6.3], [2984, 1, 6.2], [3003, 9.5, 5.6], [3016, 15.5, 5.35]], open: { left: [[0, 24], [98, 116]], right: [] } },
  { name: 'Dalton Street', width: 11, points: [[2834.5, 11, 7.15], [2840, -8, 7.2], [2845.5, -27, 6.8], [2850, -39, 6.15]], open: { left: [], right: [] } },
  { name: 'Saint Cecilia Street', width: 8, points: [[2940.5, 14.2, 5.25], [2944, 4, 5.9], [2947.5, -6, 6.3]], open: { left: [], right: [] } }
]
for (const { open: gaps } of CARRIED) for (const [a, b] of gaps) {
  const p = beside(...a), q = beside(...b), n = Math.hypot(q[0] - p[0], q[1] - p[1]), at = (x, z) => [((x - p[0]) * (q[0] - p[0]) + (z - p[1]) * (q[1] - p[1])) / n, ((x - p[0]) * (q[1] - p[1]) - (z - p[1]) * (q[0] - p[0])) / n]
  for (const tile of plans) if (Math.abs(tile.d - a[0]) < 400) tile.plan.beams = tile.plan.beams.flatMap(row => row[7] === 1200 && row[8] === 880 ? open(tile, row, (x, z) => { const [along, across] = at(x, z); return along > 0 && along < n && Math.abs(across) < 1.5 }) : [row])
}
function deckOver(d, footY, width, at, from, to) {
  const home = plans.reduce((s, t) => Math.abs(t.d - d) < Math.abs(s.d - d) ? t : s)
  ramps.push({ d: home.d, yFootMm: Math.round(footY * 1000), deck: true, quad: [at(from, -width / 2), at(from, width / 2), at(to, width / 2), at(to, -width / 2)].flatMap(([x, z]) => { const dx = x - home.x, dz = z - home.z; return [dx * COS - dz * SIN, dx * SIN + dz * COS].map(v => Math.round(v * 1000) / 1000) }) })
}
for (const { name, width, points, open: gaps } of DECKS) {
  let along = 0
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]], p = beside(a[0], a[1]), q = beside(b[0], b[1]), n = Math.hypot(q[0] - p[0], q[1] - p[1]), dir = [(q[0] - p[0]) / n, (q[1] - p[1]) / n]
    const at = (u, across) => [p[0] + dir[0] * u - dir[1] * across, p[1] + dir[1] * u + dir[0] * across], top = u => a[2] + (b[2] - a[2]) * u / n
    // The mapped street under the deck goes away. It laps over each end of the deck.
    deckOver(a[0], b[2], width, at, i === 1 ? DECK_LAP_M[0] : 0, n - (i === points.length - 1 ? DECK_LAP_M[1] : 0))
    bar(a[0], at(-.3, 0), at(n + .3, 0), top(0) - .23, top(n) - .23, width, .46, ASPHALT)
    bar(a[0], at(0, 0), at(n, 0), top(0) - .75, top(n) - .75, width - 1.2, .6, WALL[1])
    for (const [side, key] of [[1, 'left'], [-1, 'right']]) {
      const free = u => !gaps[key].some(([g0, g1]) => along + u > g0 && along + u < g1)
      for (let u = 0; u < n; u += 2) {
        const v = Math.min(n, u + 2), edge = side * (width / 2 - .2)
        if (!free((u + v) / 2)) continue
        bar(a[0], at(u, edge), at(v, edge), top(u) + .1, top(v) + .1, .4, 1.5, PARAPET)
        bar(a[0], at(u, edge), at(v, edge), top(u) + .92, top(v) + .92, .52, .14, RAIL_TOP)
      }
    }
    along += n
  }
  console.log(name, 'on a deck of', along.toFixed(0), 'm')
}
for (const { name, deck, street, deckY, width, shift, base, plain } of JOINS) {
  const p = beside(...deck), q = beside(...street), n = Math.hypot(q[0] - p[0], q[1] - p[1]), dir = [(q[0] - p[0]) / n, (q[1] - p[1]) / n]
  const at = (along, across) => [p[0] + dir[0] * along - dir[1] * (across + shift), p[1] + dir[1] * along + dir[0] * (across + shift)]
  const foot = westLand(...street) + (base === 4 ? .12 : -.11), y = along => deckY + (foot - deckY) * along / n
  const onSlab = (x, z, top) => {
    const dx = x - p[0], dz = z - p[1], along = dx * dir[0] + dz * dir[1], across = dz * dir[0] - dx * dir[1] - shift
    return along > -1 && along < n && Math.abs(across) < width / 2 && top > y(Math.max(0, along)) + .1
  }
  for (const tile of plans) if (Math.abs(tile.d - deck[0]) < 400) {
    // The slabs of the deck and their fill stay whole.
    tile.plan.beams = tile.plan.beams.flatMap(row => row[8] === 460 || row.length === 14 ? [row] : open(tile, row, onSlab))
    tile.rows = tile.rows.flatMap(row => open(tile, row, onSlab))
  }
  bar(deck[0], at(0, 0), at(n, 0), deckY, foot, width, .46, ASPHALT)
  if (base !== 4) deckOver(deck[0], foot, width, at, 0, n - DECK_LAP_M[1])
  if (!plain) for (const side of [-1, 1]) {
    const edge = side * (width / 2 - .2)
    bar(deck[0], at(3, edge), at(n, edge), y(3) + .85, foot + .5, .4, 1.4, PARAPET)
    bar(deck[0], at(3, edge), at(n, edge), y(3) + .95, foot + .6, .52, .12, RAIL_TOP)
  }
  if (plain) bar(deck[0], at(0, 0), at(n, 0), deckY - .23, foot - .23, width, 0, WALL[1], -.5)
  else bar(deck[0], at(12, 0), at(n, 0), y(12) - .4, foot - .4, width - .6, 0, WALL[1], base)
  console.log(name, 'joined over', n.toFixed(1), 'm,', deckY, 'to', foot.toFixed(2))
}

// A junction where a deck lands among streets that the map draws as crossing lines: one road surface with kerbs, footways,
// islands and crossings (junction.py). Rows are [journey, lateral, metres to the left, metres to the right] along the traffic.
// The lines, lanes, one-way streets, footways and crossings come from the map; the lines bend to meet the foot of the deck.
const JUNCTIONS = [{
  name: 'Essex Street and Mountfort Street', d: 4990, radius: 5, slope: [0, 1], y: (d, l) => 7.27 + (l < 40.6 ? .018 : .014) * (l - 40.6),
  streets: [
    [[4997.4, 23.2, 3.5, 3.5], [4995.5, 26.9, 3.5, 3.5], [4992.6, 32.4, 3.5, 3.5], [4987, 35.6, 3.5, 3.5], [4980, 37.2, 3.5, 3.5], [4970, 37.8, 3.5, 3.5], [4958, 38.2, 3.5, 3.5], [4940, 38.6, 3.5, 3.5]],
    [[4940, 31.6, 3.5, 3.5], [4958, 31.2, 3.5, 3.5], [4972, 30.6, 3.5, 3.5], [4981, 29.6, 3.5, 3.5], [4986.4, 27.2, 3.5, 3.5], [4989.4, 23.6, 3.5, 3.5], [4991.3, 20, 3.5, 3.5]],
    [[4997.4, 23.2, 3.4, 3.5], [4995.5, 26.9, 3.2, 3.6], [4992.1, 33.8, 2.9, 4.8], [4988.5, 40.5, 2.8, 5.8], [4983.4, 50, 2.8, 5.8], [4977.5, 60.9, 2.8, 5.4], [4970, 74.6, 2.8, 5]],
    [[4967, 74.6, 2.4, 2.6], [4973.7, 62, 2.4, 2.8], [4976.6, 55, 2.4, 2.8], [4976.8, 49.5, 2.4, 2.8], [4974.5, 44.8, 2.4, 2.8], [4970, 41.4, 2.4, 2.8], [4964, 38.9, 2.4, 2.8], [4957, 38.2, 2.4, 2.8]]
  ],
  clip: [[4945, 21.5], [4986.4, 21.5], [4998.8, 28.4], [5006, 36], [4980, 76], [4967.6, 69.4], [4945, 60]],
  open: [[[4940, 20], [4945.1, 20], [4945.1, 60], [4940, 60]]],
  crossings: [[[4973.6, 27], [4974, 41.2]], [[4984.6, 38.4], [4993.6, 43.2]]],
  lines: [
    { hex: YELLOW, twin: true, points: [[4992.4, 25.2], [4990, 29.6], [4985.6, 32.2], [4979, 33.6]] },
    { hex: YELLOW, twin: true, points: [[4968.8, 34.3], [4958, 34.7], [4945, 35.1]] },
    { hex: WHITE, dash: true, points: [[4995.5, 26.9], [4992.6, 32.4], [4987, 35.6], [4983, 36.6]] },
    { hex: WHITE, dash: true, points: [[4968.8, 37.9], [4958, 38.2], [4945, 38.5]] },
    { hex: WHITE, points: [[4988.6, 46.2], [4985.5, 52], [4980, 62.2], [4974.4, 72.4]] },
    { hex: YELLOW, twin: true, points: [[4978.2, 53.8], [4975.8, 58.8], [4968.8, 71.8]] }
  ],
  stops: [[[4980.6, 34], [4980.9, 40.4]], [[4967.4, 28], [4967.6, 33.8]], [[4970.2, 38.8], [4968.6, 43.6]]],
  ends: [[[4945, 28.2], [4945, 42.1], [4942, 42.1], [4942, 28.2]], [[4976.1, 73.9], [4967.2, 69.2], [4965.3, 72.8], [4974.2, 77.5]]]
}]
{
  const layers = JSON.parse(execFileSync('uv', ['run', '-q', 'tools/scene/junction.py'], { input: JSON.stringify(JUNCTIONS), maxBuffer: 1 << 26 }))
  const LAYERS = { road: [ASPHALT, 0, .45], kerb: ['#b9b5aa', .15, .75], footway: ['#96918a', .13, .73] }
  for (const [n, { name, d, y, crossings, lines, stops, ends }] of JUNCTIONS.entries()) {
    const home = plans.reduce((u, t) => Math.abs(t.d - d) < Math.abs(u.d - d) ? t : u)
    const flat = (ring, hex, up, h, level = q => y(...q)) => {
      const q = ring.map(c => beside(...c)), turn = q.reduce((sum, [x, z], i) => { const [u, w] = q[(i + 1) % 4]; return sum + x * w - u * z }, 0), order = turn > 0 ? [0, 1, 2, 3] : [1, 0, 3, 2]
      slab(d, ...order.map(i => q[i]), level(ring[0]) + up - h / 2, level(ring[2]) + up - h / 2, h, hex)
    }
    for (const [key, [hex, up, h]] of Object.entries(LAYERS)) for (const ring of layers[n][key]) flat(ring, hex, up, h)
    const across = ([a, b], [e, f], t, w, half) => { const n = Math.hypot(e - a, f - b), u = [(e - a) / n, (f - b) / n]; return [a + u[0] * t - u[1] * w * half, b + u[1] * t + u[0] * w * half] }
    const stripe = (p, q, half, hex, off = 0) => { const n = Math.hypot(q[0] - p[0], q[1] - p[1]); if (n > .05) flat([across(p, q, 0, 1, off - half), across(p, q, 0, 1, off + half), across(p, q, n, 1, off + half), across(p, q, n, 1, off - half)], hex, .012, .02, ([a, b]) => y(a, b)) }
    // Zebra bars lie along the traffic.
    for (const [p, q] of crossings) {
      const n = Math.hypot(q[0] - p[0], q[1] - p[1]), at = t => [p[0] + (q[0] - p[0]) * t / n, p[1] + (q[1] - p[1]) * t / n]
      for (let t = .5; t < n - .5; t += .95) stripe(at(t), at(Math.min(n - .2, t + .45)), 1.4, WHITE)
    }
    for (const [p, q] of stops) stripe(p, q, .22, WHITE)
    for (const { hex, points, dash, twin } of lines) {
      const fine = points.slice(1).flatMap((q, i) => { const p = points[i], before = points[i - 1] ?? p, after = points[i + 2] ?? q; return Array.from({ length: 6 }, (_, k) => { const t = k / 6, u = c => .5 * (2 * p[c] + (q[c] - before[c]) * t + (2 * before[c] - 5 * p[c] + 4 * q[c] - after[c]) * t * t + (3 * p[c] - before[c] - 3 * q[c] + after[c]) * t ** 3); return [u(0), u(1)] }) }).concat([points.at(-1)])
      let run = 0
      for (let i = 1; i < fine.length; i++) {
        const [p, q] = [fine[i - 1], fine[i]], n = Math.hypot(q[0] - p[0], q[1] - p[1])
        for (const off of twin ? [-.16, .16] : [0]) if (!dash || run % 9 < 3) stripe(p, q, .06, hex, off)
        run += n
      }
    }
    for (const ring of ends) flat(ring, ASPHALT, 0, .46, q => ring.indexOf(q) < 2 ? y(...ring[0].map((v, k) => (v + ring[1][k]) / 2)) : westLand(...q) + .04)
    const outline = layers[n].outline, middle = [outline.reduce((s, q) => s + q[0], 0) / outline.length, outline.reduce((s, q) => s + q[1], 0) / outline.length]
    // The streets of the map end here.
    for (const quad of [[[4945, 24], [4986.3, 21.8], [4998.6, 28.7], [4945, 45]], [[4998.6, 28.7], [5004, 36], [4980.5, 75], [4974, 60]], [[4964, 38], [4998.6, 28.7], [4980.5, 75], [4967.6, 69.4]], [[4970, 10], [4990, 10], [4994, 24], [4970, 27]]]) {
      ramps.push({ d: home.d, yFootMm: Math.round(y(...middle) * 1000), deck: true, quad: quad.map(q => beside(...q)).flatMap(([x, z]) => { const dx = x - home.x, dz = z - home.z; return [dx * COS - dz * SIN, dx * SIN + dz * COS].map(v => Math.round(v * 1000) / 1000) }) })
    }
    console.log(name, 'junction of', layers[n].road.length, layers[n].kerb.length, layers[n].footway.length, 'slabs')
  }
}

// The surveyed wall ends under a deck or a ramp: no part of it comes up through the road. Then the paint of the road.
const LANE_M = 3.5
let painted = 0
const slabsOf = tile => [...tile.plan.beams, ...tile.rows].filter(b => b[0] === tile.plan.colours.indexOf(ASPHALT) && b[8] === 460)
const roadway = plans.flatMap(tile => slabsOf(tile).map(([, ax, az, bx, bz, y, y2, w]) => {
  const p = frameOf(tile)(ax, az), q = frameOf(tile)(bx, bz), n = Math.hypot(q[0] - p[0], q[1] - p[1])
  return { p, dir: [(q[0] - p[0]) / n, (q[1] - p[1]) / n], n, half: w / 2000, y: y / 1000 + .23, y2: y2 / 1000 + .23 }
}))
const throughRoad = (x, z, top) => roadway.some(({ p, dir, n, half, y, y2 }) => {
  const dx = x - p[0], dz = z - p[1], along = dx * dir[0] + dz * dir[1], across = dx * dir[1] - dz * dir[0]
  const road = y + (y2 - y) * along / n
  return along > 0 && along < n && Math.abs(across) < half - .7 && top > road - .1
})
for (const tile of plans) {
  const world = frameOf(tile), slabs = slabsOf(tile), concrete = [...WALL, COPING, FENCE, PARAPET, RAIL_TOP].map(hex => tile.plan.colours.indexOf(hex))
  tile.rows = tile.rows.flatMap(row => concrete.includes(row[0]) && row[8] !== 460 ? open(tile, row, throughRoad) : [row])
  for (const [, ax, az, bx, bz, y, y2, w, , ox, oz] of slabs) {
    const width = w / 1000, n = Math.hypot(bx - ax, bz - az) / 1000
    if (width < 11 || n < 4) continue
    const skew = ox === undefined ? [(az - bz) / n / 1000, (bx - ax) / n / 1000] : [(ox - ax) / (w / 2), (oz - az) / (w / 2)]
    const line = (across, u, v, wide, hex) => {
      const at = t => world(ax + (bx - ax) * t + skew[0] * across * 1000, az + (bz - az) * t + skew[1] * across * 1000), top = t => (y + (y2 - y) * t) / 1000 + .245
      bar(tile.d, at(u), at(v), top(u), top(v), wide, .01, hex); painted++
    }
    // Commonwealth Avenue has the trolley in the middle and a wide footway on each side.
    const [middle, verge] = width > 30 ? [4.5, 4] : [.16, 1.1], dashes = Math.max(1, Math.round(n / 12))
    for (const side of [-1, 1]) {
      line(side * middle, 0, 1, .11, YELLOW)
      line(side * (width / 2 - verge), 0, 1, .13, WHITE)
      for (let l = Math.max(LANE_M, middle + LANE_M); l < width / 2 - verge - 2.4; l += LANE_M) for (let i = 0; i < dashes; i++) line(side * l, (i + .5) / dashes - 1.5 / n, (i + .5) / dashes + 1.5 / n, .12, WHITE)
    }
  }
}
console.log('paint', painted)
// The walls of the houses at Lansdowne stand back from the parapets of the decks.
const HOUSE_GAP_M = 1.5, HOUSE_LOSS = .15
{
  const pack = join(PLANS, 'r2-lansdowne.json'), plan = JSON.parse(readFileSync(pack))
  const site = JSON.parse(readFileSync(join(ROOT, 'sites.json'))).find(s => s.pack === 'r2-lansdowne'), at = rail.position('west', site.d)
  const area = ring => Math.abs(ring.reduce((sum, [x, z], i) => { const [u, v] = ring[(i + 1) % ring.length]; return sum + x * v - u * z }, 0)) / 2
  for (const house of plan.buildings) {
    let ring = Array.from({ length: house.p.length / 2 }, (_, i) => { const [u, v] = house.p.slice(2 * i, 2 * i + 2); return [at.x + u * COS + v * SIN, at.z - u * SIN + v * COS] })
    const before = area(ring)
    let changed = false
    for (const { p, dir, n, half } of roadway) {
      const place = ([x, z]) => [(x - p[0]) * dir[0] + (z - p[1]) * dir[1], (x - p[0]) * dir[1] - (z - p[1]) * dir[0]]
      const side = Math.sign(ring.reduce((sum, q) => sum + place(q)[1], 0)), room = q => place(q)[1] * side - half - HOUSE_GAP_M
      const beside = ring.some((q, i) => { const r = ring[(i + 1) % ring.length]; return Array.from({ length: 21 }, (_, k) => q.map((c, j) => c + (r[j] - c) * k / 20)).some(s => { const [along] = place(s); return along > 0 && along < n && room(s) < -.08 }) })
      if (!beside) continue
      const cut = ring.flatMap((q, i) => { const r = ring[(i + 1) % ring.length], a = room(q), b = room(r); return [...a >= 0 ? [q] : [], ...a >= 0 !== b >= 0 ? [q.map((c, j) => c + (r[j] - c) * a / (a - b))] : []] })
      if (cut.length < 3 || area(cut) < before * (1 - HOUSE_LOSS)) { console.log('house stays at the deck', house.kind, Math.round(before), 'm2'); continue }
      ring = cut; changed = true
    }
    if (changed) house.p = ring.flatMap(([x, z]) => [(x - at.x) * COS - (z - at.z) * SIN, (x - at.x) * SIN + (z - at.z) * COS]).map(v => Math.round(v * 10) / 10)
  }
  writeFileSync(pack, JSON.stringify(plan) + '\n')
}
for (const tile of plans) {
  tile.plan.cut = tile.rows
  writeFileSync(tile.file, JSON.stringify(tile.plan) + '\n')
}
writeFileSync(join(ROOT, 'pikeRampsData.json'), JSON.stringify(ramps) + '\n')
console.log('walls', metres, 'm, rows', plans.map(t => t.rows.length).join(' '), 'ramps', ramps.length)

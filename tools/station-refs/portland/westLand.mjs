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
const plans = readdirSync(PLANS).filter(f => f.startsWith('r2-pike-')).map(f => {
  const plan = JSON.parse(readFileSync(join(PLANS, f))), d = Number(f.match(/\d+/g).at(-1)), { x, z } = rail.position('west', d)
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
const PIERS = [[-54, -48.5], [-28.5, -26.5], [-7.6, -3.6], [7.7, 12.5]]
const [left, right] = [12.5, -54]
for (const [p, q] of PIERS) bar(MOUTH_D, beside(MOUTH_D, p), beside(MOUTH_D, q), CLEAR_M, CLEAR_M, 1.4, 0, WALL[0], -1)
for (let l = right; l < left; l += (left - right) / 8) {
  const l2 = l + (left - right) / 8, y = [Math.max(CLEAR_M + 1.2, over(l) + CURB_M), Math.max(CLEAR_M + 1.2, over(l2) + CURB_M)]
  bar(MOUTH_D, beside(MOUTH_D, l), beside(MOUTH_D, l2), ...y, 1.6, 0, WALL[1], CLEAR_M)
  bar(MOUTH_D, beside(MOUTH_D, l), beside(MOUTH_D, l2), y[0] + .1, y[1] + .1, 1.8, .2, COPING)
}
bar(MOUTH_D, beside(MOUTH_D - .6, -48.5), beside(MOUTH_D - .6, -7.6), CLEAR_M, CLEAR_M, .1, 0, '#0d0e10', -1)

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
  tile.plan.cut = tile.rows
  writeFileSync(tile.file, JSON.stringify(tile.plan) + '\n')
}
writeFileSync(join(ROOT, 'pikeRampsData.json'), JSON.stringify(ramps) + '\n')
console.log('walls', metres, 'm, rows', plans.map(t => t.rows.length).join(' '), 'ramps', ramps.length)

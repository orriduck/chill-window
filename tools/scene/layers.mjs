/**
 * The two basics of a place, before any detail: which way is over which one where they cross, and what each piece of ground is.
 *
 * Real: the map says bridge, tunnel and layer; the point cloud has the deck and the land under it; the near-infrared photo says green.
 * Game: every surface that it draws, from above (`surfaces` in game.mjs). Where the sources do not agree, the place is "not sure".
 * Points are pictures of the place: metres ahead and left of its middle.
 */
import sharp from 'sharp'
import { GREEN, HARD } from './ground.mjs'
import { svg } from './picture.mjs'
import { greensOf, inside, rings, streetsOf } from './plan.mjs'

export const STEP_M = 1.5
/** A deck stands at least this high over the way under it. */
const DECK_M = 2.5
/** A way in the game lies this near to the real one. */
const ASIDE_M = 5
const WISH_NEAR = 8, NEAR_DECK_M = 10, NEAR_LAND_M = 20, SEEN_LEAST = 8
const TRACE_M = 45, TRACE_STEP_M = 1.5, CLIMB_M = 0.35, GAP_COST = 0.9, MANY = 60
/** The gap in the game may be off by this much, or by this share of it. */
const OFF_M = 1.5, OFF = 0.35
/** Less than this between two ways: one lies on the other or goes through it. */
const ON_IT_M = 3.2
/** So much of a way must have a surface before that counts as its own. */
const OWN = 0.7
const SAME_PLACE_M = 18
const BARE_MIN_M2 = 60
const RAIL_HALF_M = 2.2
/** The map's `width` is often the whole street from house to house: only the lanes are surely road. */
const LANE_M = 3.3, LANES = { motorway: 3, trunk: 2, primary: 2, secondary: 2, tertiary: 2, residential: 2, unclassified: 2 }
/** Half a railing and a walk: a deck is wider than its lanes. */
const EDGE_M = 2
const sureWidth = (r) => Math.min(r.widthM, (r.lanes ?? (r.ramp || r.oneway ? 1 : LANES[r.cls] ?? 1)) * LANE_M)
const RAILS = /^(rail|light_rail|tram|subway|narrow_gauge)$/

const hypot = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
const median = (v) => [...v].sort((a, b) => a - b)[v.length >> 1]

/** Streets, paths and rails of the map round the place, with their level. */
export function waysOf(place) {
  const { osm, toPlan, plan } = place, toPicture = (p) => plan.toPicture(p), level = (w) => (w.tunnel ? Math.min(w.layer, -1) : w.layer || (w.bridge ? 1 : 0))
  const inHouse = new Set(osm.elements.filter((e) => e.tags?.highway === 'corridor' || e.tags?.indoor === 'yes' || e.tags?.tunnel === 'building_passage').map((e) => e.id))
  const streets = streetsOf(place).rows.filter((r) => !inHouse.has(r.id)).map((r) => ({ id: r.id, name: r.name, cls: r.cls, rail: false, foot: r.foot, oneway: r.oneway, widthM: r.foot ? r.widthM : sureWidth(r), bridge: r.bridge, tunnel: r.tunnel, layer: r.layer, nodes: r.nodes, points: r.points.map(toPicture) }))
  const rails = osm.elements.filter((e) => e.type === 'way' && e.geometry && RAILS.test(e.tags?.railway ?? '')).map((e) => ({ id: e.id, name: e.tags.name ?? null, cls: e.tags.railway, rail: true, foot: false, widthM: 2 * RAIL_HALF_M, bridge: Boolean(e.tags.bridge && e.tags.bridge !== 'no'), tunnel: Boolean(e.tags.tunnel && e.tags.tunnel !== 'no') || e.tags.covered === 'yes', layer: Number(e.tags.layer) || 0, nodes: e.nodes ?? [], points: e.geometry.map(toPlan).map(toPicture) }))
  return [...streets, ...rails].map((w) => ({ ...w, level: level(w) }))
}

/** Places where two ways cross without a joint. */
function crossings(ways, half) {
  const out = [], box = ways.map(({ points: p }) => [0, 1].map((k) => [Math.min(...p.map((q) => q[k])), Math.max(...p.map((q) => q[k]))]))
  for (let i = 0; i < ways.length; i++) for (let j = i + 1; j < ways.length; j++) {
    const [a, b] = [ways[i], ways[j]]
    if ([0, 1].some((k) => box[i][k][0] > box[j][k][1] || box[i][k][1] < box[j][k][0]) || (a.rail && b.rail) || (a.foot && b.foot) || a.level === b.level) continue
    const shared = a.nodes.filter((n) => b.nodes.includes(n)).map((n) => a.points[a.nodes.indexOf(n)]), found = []
    for (let m = 1; m < a.points.length; m++) for (let n = 1; n < b.points.length; n++) {
      const at = meet(a.points[m - 1], a.points[m], b.points[n - 1], b.points[n])
      if (at && Math.max(Math.abs(at[0]), Math.abs(at[1])) < half && !shared.some((s) => hypot(s, at) < 4)) found.push(at)
    }
    for (const at of found) out.push({ at, upper: a.level > b.level ? a : b, lower: a.level > b.level ? b : a })
  }
  return out
}
function meet(a, b, c, d) {
  const rx = b[0] - a[0], ry = b[1] - a[1], sx = d[0] - c[0], sy = d[1] - c[1], n = rx * sy - ry * sx
  if (Math.abs(n) < 1e-9) return null
  const t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / n, u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / n
  return t < 0 || t > 1 || u < 0 || u > 1 ? null : [a[0] + rx * t, a[1] + ry * t]
}

/** The real order and the real gap of each crossing. `sure` is false, with a reason, where map and cloud do not agree. */
export function realLevels(place, half, cloud) {
  const ways = waysOf(place), all = crossings(ways, half), latLon = (p) => place.toLatLon(place.plan.fromPicture(p))
  // Over the rail, as in the game.
  const beds = cloud ? [-20, -10, 0, 10, 20].map((a) => cloud.read(latLon([a, 0]))?.land).filter(Number.isFinite) : [], railM = beds.length > 2 ? median(beds) : NaN
  return { ways, rows: all.map((c) => {
    const cells = []
    if (cloud) for (let a = -2; a <= 2; a++) for (let l = -2; l <= 2; l++) { const v = cloud.read(latLon([c.at[0] + a, c.at[1] + l])); if (v) cells.push(v) }
    const of = (key) => { const v = cells.map((q) => q[key]).filter(Number.isFinite); return v.length >= 3 ? median(v) : null }, here = of('land'), low = of('low'), deck = of('deck') ?? here, land = here !== null && deck - here >= DECK_M ? here : landBeside(c, cloud, latLon) ?? here
    // Every way that runs over or under this place, also one that only passes beside the crossing on a wide deck.
    const tiers = new Set([c.upper.level, c.lower.level, ...ways.filter((w) => !w.tunnel && w !== c.upper && w !== c.lower && off(c.at, w.points) < w.widthM / 2 + EDGE_M).map((w) => w.level)]), buried = c.lower.tunnel && !(low ?? null)
    const rank = [...tiers].sort((a, b) => b - a)
    if (buried) return { ...c, sure: true, buried: true, gapM: null }
    if (!cloud) return { ...c, sure: true, gapM: null, stacked: true, ends: [rank[0], rank.at(-1)], noCloud: true, why: 'no point cloud here' }
    const heights = low === null ? [deck, land] : [deck, low, land], at = (w) => (rank.length === heights.length ? heights[rank.indexOf(w.level)] : w === c.upper ? deck : low ?? land)
    // The cloud sees the top deck, one thing under it and the land. With more levels than that only the map tells the order.
    if (rank.length > heights.length && (c.lower.level > rank.at(-1) || c.upper.level < rank[0])) return { ...c, sure: c.upper.bridge, gapM: null, stacked: true, ends: [rank[0], rank.at(-1)], why: 'more levels than the point cloud shows' }
    // More decks than levels on the map: each pair of them can be this crossing.
    const pairs = heights.length > rank.length ? heights.flatMap((h, i) => heights.slice(i + 1).map((l) => h - l)).filter((v) => v >= DECK_M) : []
    let gapM = at(c.upper) === null || at(c.lower) === null ? null : at(c.upper) - at(c.lower)
    if (!(gapM >= DECK_M)) {
      const over = quantile(roundabout(c.upper, c.at, NEAR_DECK_M, cloud, latLon), 0.75), under = roundabout(c.lower, c.at, NEAR_LAND_M, cloud, latLon).filter((y) => y < over - DECK_M)
      // Under a wide deck the cloud does not see the lower way: then only the order is sure.
      if (land === null && under.length < SEEN_LEAST && c.upper.bridge) return { ...c, sure: true, gapM: null, stacked: true, ends: [rank[0], rank.at(-1)] }
      gapM = over - quantile(roundabout(c.lower, c.at, NEAR_LAND_M, cloud, latLon), 0.25)
    }
    const near = (y) => (Number.isFinite(y - railM) ? y - railM : null)
    if (gapM >= DECK_M) return { ...c, sure: true, gapM, pairs, overRail: at(c.upper) === null || at(c.lower) === null ? [null, null] : [near(at(c.upper)), near(at(c.lower))] }
    // A long cover hides the railway or the highway under it, and the map has no joint there.
    if (c.lower.rail || /^(motorway|trunk)/.test(c.lower.cls)) return { ...c, sure: true, gapM: null, why: 'covered: only the map tells the order' }
    return { ...c, sure: false, gapM: null, why: Number.isFinite(gapM) ? `the map has a bridge, the point cloud only ${gapM.toFixed(1)} m between them` : 'the map has a bridge, the point cloud no height' }
  }) }
}
const off = (p, points) => points.reduce((b, q, i) => { if (!i) return b; const a = points[i - 1], dx = q[0] - a[0], dy = q[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.min(b, Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t)) }, Infinity)
/** Heights of the land or the deck along a way on both sides of a place on it. */
const roundabout = (way, at, farM, cloud, latLon) => trail(way.points, at, farM).flatMap((p) => { const v = cloud.read(latLon(p)), y = v && (Number.isFinite(v.deck) ? v.deck : v.land); return Number.isFinite(y) ? [y] : [] })
const quantile = (v, q) => (v.length ? [...v].sort((a, b) => a - b)[Math.min(v.length - 1, Math.floor(v.length * q))] : NaN)
/** Under a wide deck the cloud sees no land, and it takes some decks for land: the land stands beside them, along the lower way. */
function landBeside({ at, lower }, cloud, latLon) {
  const near = trail(lower.points, at, 40).flatMap((p) => { const v = cloud?.read(latLon(p)); return v && Number.isFinite(v.land) && !Number.isFinite(v.deck) ? [[hypot(p, at), v.land]] : [] }).sort((a, b) => a[0] - b[0]).slice(0, 16)
  return near.length >= 3 ? quantile(near.map((n) => n[1]), 0.25) : null
}
/** Points along a line on both sides of a place on it. */
function trail(points, at, far, step = TRACE_STEP_M) {
  const fine = []
  for (let i = 1; i < points.length; i++) { const [a, b] = [points[i - 1], points[i]], n = Math.max(1, Math.ceil(hypot(a, b) / step)); for (let k = i === 1 ? 0 : 1; k <= n; k++) fine.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]) }
  let mid = 0
  fine.forEach((p, i) => { if (hypot(p, at) < hypot(fine[mid], at)) mid = i })
  const n = Math.round(far / step)
  return fine.slice(Math.max(0, mid - n), mid + n + 1)
}

/** The ways of the map joined past their ends, so that a short bridge has its street on both sides. */
function longer(ways) {
  const ends = new Map()
  for (const w of ways) for (const n of [w.nodes[0], w.nodes.at(-1)]) ends.set(n, [...ends.get(n) ?? [], w])
  return (w, farM = TRACE_M) => {
    let points = [...w.points]
    for (const last of [true, false]) {
      let here = w, node = last ? w.nodes.at(-1) : w.nodes[0], got = 0
      const seen = new Set([w])
      while (got < farM) {
        const end = last ? points.at(-1) : points[0], before = last ? points.at(-2) : points[1]
        if (!before) break
        const next = (ends.get(node) ?? []).filter((o) => !seen.has(o) && o.rail === here.rail).map((o) => { const flip = (o.nodes[0] === node) !== last, p = flip ? [...o.points].reverse() : o.points, q = last ? p[1] : p.at(-2); if (!q) return null; const u = [end[0] - before[0], end[1] - before[1]], v = [q[0] - end[0], q[1] - end[1]]; return { o, p, flip, turn: (u[0] * v[0] + u[1] * v[1]) / (Math.hypot(...u) * Math.hypot(...v) || 1) } }).filter((x) => x && x.turn > 0.6).sort((a, b) => b.turn - a.turn)[0]
        if (!next) break
        seen.add(next.o)
        points = last ? [...points, ...next.p.slice(1)] : [...next.p.slice(0, -1), ...points]
        for (let i = 1; i < next.p.length; i++) got += hypot(next.p[i], next.p[i - 1])
        node = last === next.flip ? next.o.nodes[0] : next.o.nodes.at(-1)
        here = next.o
      }
    }
    return points
  }
}

/** What each surface of the game is, by the names of its mesh and its material. The first rule that fits counts; `land` is for the picture to tell. */
const RAIL_SURFACE = /(Line|South|Yard|Station|Beside)\w*(Track|Sleeper|Ballast|Rail)|TrackBed|TrackRail/
const KINDS = [
  ['rail', RAIL_SURFACE],
  ['road', /BostonSouth\/(South_decks|Connector)/],
  ['water', /river|creek|stream|water|canal|lake|harbou?r|quay/i],
  ['land', /Terrain|Arm_\w+_land/],
  ['thing', /Cars_|Vehicles|Highway[A-Z]|Props|Crags|Tree|Hedge|Signals|Lamp|wires|Mast/],
  ['building', /Facade|UsUrban|Houses|Homes|Landmark|houses and yards|roof|brick|siding|glass|window|Annex/i]
]
/** Of 15: the lawns of the streets, and the olive land of an interchange. */
const GRASS_MORE = 1, OLIVE_MORE = 2
export function kindOf({ mesh, material, surf, rgb }) {
  const [r, g, b] = rgb.split(',').map(Number), turf = rgb && (g - Math.max(r, b) >= GRASS_MORE || (g >= r && r - b >= OLIVE_MORE))
  if (/^StationKitRoad/.test(material)) return surf >= ROAD_CODE ? 'road' : turf ? 'green' : 'paved'
  if (/StationHero.*_paint$/.test(mesh)) return Math.max(r, g, b) <= 1 ? 'road' : /^(4|5),(4|5),(3|4|5)$/.test(rgb) ? 'paved' : 'thing'
  return KINDS.find(([, re]) => re.test(`${mesh.replace('WorldStreamer/', '')} ${material}`))?.[0] ?? 'thing'
}
/** Alpha code of a zebra crossing; the classes of the streets follow it. */
const ROAD_CODE = 15
/** Green over the middle of red and blue, of 255: grass has more in the picture without trees, bare ground less. */
const GRASS = 6, BED_M = 3

/** The surfaces of the game by cell: `[height over the rail, kind]`, the top one first. `bare` is the picture without trees. */
export async function gameLayers({ side, surfaces, hits, railY }, bare) {
  const kinds = surfaces.map(kindOf), cells = Array.from({ length: side * side }, () => []), { data } = await sharp(bare).removeAlpha().resize(side, side, { kernel: 'cubic' }).raw().toBuffer({ resolveWithObject: true })
  const green = (i) => data[i * 3 + 1] - (data[i * 3] + data[i * 3 + 2]) / 2 > GRASS
  for (let i = 0; i < hits.length; i += 3) { const at = hits[i], kind = kinds[hits[i + 2]]; cells[at].push([hits[i + 1] / 100 - railY, kind === 'land' ? (green(at) ? 'green' : 'bare') : kind]) }
  for (const c of cells) {
    c.sort((a, b) => b[0] - a[0])
    // The land has a hole over a river, which its mesh does not show.
    const wet = c.find(([, kind]) => kind === 'water')
    if (wet) for (const q of c) if (q[1] === 'bare' && q[0] - wet[0] < BED_M) q[1] = 'water'
  }
  const half = (side * STEP_M) / 2
  return { side, half, cells, at: ([a, l]) => { const x = Math.floor((half - l) / STEP_M), y = Math.floor((half - a) / STEP_M); return x < 0 || y < 0 || x >= side || y >= side ? null : cells[y * side + x] } }
}

const TOP = 'top', BOTTOM = 'bottom'
/** Height of a way of the game along its real line: the smoothest thread through what is drawn there, in a stack the one nearest to its real height (`wish`). Null where nothing is. */
function heightsAlong(path, game, wanted, wish, mid, [low, high] = [-Infinity, Infinity]) {
  const rows = path.map((p, i) => {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], n = hypot(a, b) || 1, u = [-(b[1] - a[1]) / n, (b[0] - a[0]) / n], ys = []
    for (let t = -ASIDE_M; t <= ASIDE_M; t += STEP_M) for (const [y, kind] of game.at([p[0] + u[0] * t, p[1] + u[1] * t]) ?? []) if (wanted.has(kind) && (Math.abs(i - mid) >= WISH_NEAR || (y > low && y < high))) { const same = ys.find((o) => Math.abs(o.y - y) < 0.5); if (same) same.cost = Math.min(same.cost, Math.abs(t) * 0.08); else ys.push({ y, cost: Math.abs(t) * 0.08 }) }
    // Without a measured height the map's order tells which one of a stack it is.
    if (wish === TOP || wish === BOTTOM) { const order = [...ys].sort((p, q) => (wish === TOP ? q.y - p.y : p.y - q.y)); order.forEach((o, k) => { o.cost += Math.min(1, k * 0.5) }) }
    else if (wish !== null && Math.abs(i - path.length / 2) < WISH_NEAR) for (const o of ys) o.cost += Math.min(1, Math.abs(o.y - wish) * 0.1)
    return [...ys, { y: null, cost: GAP_COST + (wish === null || wish === BOTTOM ? 0 : 1) }]
  })
  const cost = [], from = []
  rows.forEach((row, i) => {
    cost[i] = []; from[i] = []
    row.forEach((c, k) => {
      let best = 0, at = -1
      if (i) { best = Infinity; rows[i - 1].forEach((o, n) => { const step = c.y === null || o.y === null ? 0.6 : Math.max(0, Math.abs(c.y - o.y) - CLIMB_M) * 3 + Math.abs(c.y - o.y) * 0.3, v = cost[i - 1][n] + step; if (v < best) { best = v; at = n } }) }
      cost[i][k] = best + c.cost; from[i][k] = at
    })
  })
  let k = cost.at(-1).indexOf(Math.min(...cost.at(-1)))
  const out = []
  for (let i = rows.length - 1; i >= 0; i--) { out[i] = rows[i][k].y; k = from[i][k] }
  return out
}

// A path under a bridge runs on the open ground, drawn or not: the ground check looks at its paving.
const ROADS = new Set(['road', 'paved']), BED = new Set(['rail']), WALKS = new Set(['road', 'paved', 'green', 'bare'])
/** What the game does at each real crossing: `right`, `wrong` with the fault, `hidden` (a tunnel that nobody sees), or `not sure`. */
export function compareLevels({ ways, rows }, game, km) {
  const long = longer(ways)
  return rows.map((c) => {
    const read = (side, bounds) => {
      const w = [c.upper, c.lower][side], path = trail(long(w), c.at, TRACE_M), mid = path.reduce((b, p, i) => (hypot(p, c.at) < hypot(path[b], c.at) ? i : b), 0)
      const ys = heightsAlong(path, game, w.rail ? BED : side && w.foot && !w.bridge ? WALKS : ROADS, c.overRail?.[side] ?? (c.stacked && w.level === c.ends[side] ? [TOP, BOTTOM][side] : null), mid, bounds), share = (v) => v.filter((y) => y !== null).length / (v.length || 1)
      return { drawn: share(ys), near: share(ys.slice(Math.max(0, mid - WISH_NEAR), mid + WISH_NEAR + 1)), y: nearY(ys, mid, 3) }
    }
    let up = read(0), down = read(1)
    // In a stack the smoothest thread of one way can follow the other one: each way may have a surface of its own over or under it.
    if (up.y !== null && down.y !== null && up.y - down.y < ON_IT_M) {
      const own = (w) => w.y !== null && w.drawn > OWN && w.near > OWN, under = read(1, [-Infinity, up.y - ON_IT_M]), over = own(under) ? null : read(0, [down.y + ON_IT_M, Infinity])
      if (own(under)) down = under; else if (own(over)) up = over
    }
    const where = { km: km + c.at[0] / 1_000, left: c.at[1], at: c.at, upper: label(c.upper), lower: label(c.lower), realM: c.gapM, gameM: up.y !== null && down.y !== null ? up.y - down.y : null }
    if (!c.sure) return { ...where, state: 'not sure', why: c.why }
    if (c.buried) return { ...where, state: 'hidden' }
    const missing = [[up, 'upper'], [down, 'lower']].filter(([w]) => w.y === null).map(([w, n]) => ({ n, all: w.drawn < 0.25 }))
    if (missing.length) return { ...where, state: 'wrong', fault: missing.some((w) => w.all) ? 'not drawn' : 'broken', why: missing.map(({ n, all }) => `the ${n} way ${all ? 'is not drawn' : 'stops at the crossing'}`).join(', ') }
    const gap = where.gameM, near = c.pairs?.length ? c.pairs.reduce((b, v) => (Math.abs(v - gap) < Math.abs(b - gap) ? v : b)) : c.gapM
    if (gap < -ON_IT_M) return { ...where, state: 'wrong', fault: 'order', why: `the lower way is ${(-gap).toFixed(1)} m over the upper one` }
    if (gap < ON_IT_M && (c.stacked || c.gapM >= ON_IT_M)) return { ...where, state: 'wrong', fault: 'flat', why: `they lie ${gap.toFixed(1)} m apart, in truth ${c.stacked ? 'one runs over the other' : `${c.gapM.toFixed(1)} m`}${c.noCloud ? ' (no point cloud here)' : ''}` }
    if (near !== null && Math.abs(gap - near) > Math.max(OFF_M, near * OFF)) return { ...where, state: 'wrong', fault: 'height', why: `${gap.toFixed(1)} m between them, in truth ${near.toFixed(1)} m` }
    return { ...where, state: 'right' }
  })
}
const nearY = (ys, mid, n) => { for (let d = 0; d <= n; d++) for (const i of [mid - d, mid + d]) if (ys[i] !== null && ys[i] !== undefined) return ys[i]; return null }
const label = (w) => `${w.name ?? w.cls}${w.name ? ` (${w.cls})` : ''}`

/** One row for the lanes of one street that cross another one at the same place. */
export function places(rows) {
  const out = []
  for (const r of rows) { const same = out.find((o) => o.state === r.state && o.fault === r.fault && o.upper === r.upper && o.lower === r.lower && hypot(o.at, r.at) < SAME_PLACE_M); if (same) same.count++; else out.push({ ...r, count: 1 }) }
  return out
}

const GREEN_KEYS = { landuse: /^(grass|meadow|village_green|orchard|vineyard|allotments|cemetery|forest|recreation_ground)$/, leisure: /^(park|garden|golf_course|dog_park)$/, natural: /^(grassland|wood|scrub|heath)$/ }
/** What the ground of each cell really is: road, rail, paved, green, water, building or null where the sources do not agree. */
export function realGround(place, half, cloud, green) {
  const { osm, toPlan, plan, toLatLon } = place, side = Math.round((2 * half) / STEP_M), at = (i) => [half - (Math.floor(i / side) + 0.5) * STEP_M, half - ((i % side) + 0.5) * STEP_M], map = new Array(side * side).fill(null), cell = (p) => [Math.floor((half - p[1]) / STEP_M), Math.floor((half - p[0]) / STEP_M)]
  const fill = (ring, kind) => { const c = ring.map(cell), [x0, x1, y0, y1] = [Math.min(...c.map((q) => q[0])), Math.max(...c.map((q) => q[0])), Math.min(...c.map((q) => q[1])), Math.max(...c.map((q) => q[1]))]; for (let y = Math.max(0, y0); y <= Math.min(side - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(side - 1, x1); x++) if (inside(at(y * side + x), ring)) map[y * side + x] = kind }
  const shape = (e) => rings(e, toPlan).map((r) => r.map((p) => plan.toPicture(p)))
  const tagged = (key, re) => osm.elements.filter((e) => re.test(e.tags?.[key] ?? '') && !e.tags.building && !e.tags.highway)
  for (const [key, re] of Object.entries(GREEN_KEYS)) for (const e of tagged(key, re)) for (const r of shape(e)) fill(r, 'green')
  for (const e of [...tagged('amenity', /^(parking|fuel|marketplace)$/), ...tagged('leisure', /^(pitch|playground|track)$/), ...osm.elements.filter((e) => e.tags?.['area:highway'] || (e.tags?.area === 'yes' && e.tags.highway))]) if (e.tags.parking !== 'underground' && e.tags.parking !== 'multi-storey') for (const r of shape(e)) fill(r, e.tags.leisure ? null : 'paved')
  for (const e of [...tagged('natural', /^water$/), ...tagged('waterway', /^(riverbank|dock)$/)]) if (e.tags.tunnel === undefined) for (const r of shape(e)) fill(r, 'water')
  const band = (w, halfM, kind) => { for (let i = 1; i < w.points.length; i++) { const [a, b] = [w.points[i - 1], w.points[i]], n = hypot(a, b) || 1, u = [(-(b[1] - a[1]) / n) * halfM, ((b[0] - a[0]) / n) * halfM], e = [((b[0] - a[0]) / n) * 1, ((b[1] - a[1]) / n) * 1]; fill([[a[0] + u[0] - e[0], a[1] + u[1] - e[1]], [b[0] + u[0] + e[0], b[1] + u[1] + e[1]], [b[0] - u[0] + e[0], b[1] - u[1] + e[1]], [a[0] - u[0] - e[0], a[1] - u[1] - e[1]]], kind) } }
  const ways = waysOf(place).filter((w) => w.level >= 0).sort((a, b) => a.level - b.level || Number(b.foot) - Number(a.foot))
  for (const e of osm.elements) if (e.tags?.building && e.tags.building !== 'no' && e.tags.building !== 'roof') for (const r of shape(e)) fill(r, 'building')
  for (const w of ways) if (w.rail) band(w, RAIL_HALF_M, 'rail'); else band(w, w.foot ? 1 : w.widthM / 2, w.foot ? 'paved' : 'road')
  const why = new Array(side * side).fill(null)
  for (let i = 0; i < map.length; i++) {
    const p = toLatLon(plan.fromPicture(at(i))), v = cloud?.read(p), g = green?.read(p) ?? null, said = map[i], leafy = g !== null && g > GREEN, hard = g !== null && g < HARD, tall = v && v.plant > 0.3
    const seen = !v ? null : v.water > 0.5 ? 'water' : Number.isFinite(v.deck) ? 'road' : v.house > 0.5 ? 'building' : null
    if (said === 'road' || said === 'rail') { if (seen === 'water' || seen === 'building') { map[i] = null; why[i] = `the map has a ${said}, the point cloud ${seen}` } continue }
    if (seen === 'building' || seen === 'water') { map[i] = seen; continue }
    if (said === 'building') { map[i] = seen ? null : cloud ? null : said; if (!map[i]) why[i] = 'the map has a building, the point cloud none'; continue }
    if (said === 'water') { if (leafy) { map[i] = null; why[i] = 'the map has water, the photo plants' } continue }
    if (seen === 'road') { map[i] = null; why[i] = 'a deck that the map does not have here'; continue }
    if (said === 'green') { if (hard) { map[i] = null; why[i] = 'the map has green land, the photo none' } continue }
    if (said === 'paved') { if (leafy && !tall) { map[i] = null; why[i] = 'the map has paving, the photo plants' } continue }
    map[i] = leafy && !tall ? 'green' : hard ? 'paved' : null
    if (!map[i]) why[i] = g === null ? 'no source' : leafy ? 'trees hide the ground' : 'the photo shows neither green nor hard ground'
  }
  return { side, half, map, why, at }
}

/** Wrong ground as pieces: `{ km, left, areaM2, real, game, at }`. Edges of one or two cells count for nothing. */
export function compareGround(real, game, km) {
  const { side, map, at } = real, drawn = new Array(side * side), bad = new Array(side * side).fill(null), count = { right: 0, wrong: 0, 'not sure': 0 }
  for (let i = 0; i < map.length; i++) {
    const top = game.cells[i].find(([, kind]) => kind !== 'thing')
    drawn[i] = top?.[1] ?? null
  }
  const near = (i, kind, r) => { const x = i % side, y = Math.floor(i / side); for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const u = x + a, w = y + b; if (u >= 0 && w >= 0 && u < side && w < side && drawn[w * side + u] === kind) return true } return false }
  for (let i = 0; i < map.length; i++) {
    if (!map[i]) { count['not sure']++; continue }
    if (fits(map[i], drawn[i]) || near(i, map[i], 2)) { count.right++; continue }
    bad[i] = `${map[i]}|${drawn[i] ?? 'nothing'}`
  }
  const pieces = [], seen = new Uint8Array(side * side)
  for (let i = 0; i < bad.length; i++) {
    if (!bad[i] || seen[i]) continue
    const list = [i]
    seen[i] = 1
    for (let n = 0; n < list.length; n++) { const x = list[n] % side, y = Math.floor(list[n] / side); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = x + a, w = y + b, j = w * side + u; if (u >= 0 && w >= 0 && u < side && w < side && !seen[j] && bad[j] === bad[i]) { seen[j] = 1; list.push(j) } } }
    const areaM2 = list.length * STEP_M ** 2
    if (areaM2 < BARE_MIN_M2) { count.right += list.length; for (const j of list) bad[j] = null; continue }
    count.wrong += list.length
    const mid = list.map(at).reduce((s, p) => [s[0] + p[0] / list.length, s[1] + p[1] / list.length], [0, 0]), [want, got] = bad[i].split('|')
    pieces.push({ km: km + mid[0] / 1_000, left: mid[1], at: mid, areaM2: Math.round(areaM2), real: want, game: got, fault: got === 'bare' || got === 'nothing' ? 'blank' : want === 'green' && (got === 'road' || got === 'paved') ? 'paving on green land' : got === 'green' && want !== 'building' ? `grass on ${want}` : `${got} instead of ${want}` })
  }
  pieces.sort((a, b) => b.areaM2 - a.areaM2)
  return { pieces, count, drawn, bad, side, half: real.half }
}
const fits = (real, drawn) => real === drawn || (real === 'paved' && (drawn === 'road' || drawn === 'bare')) || (real === 'road' && drawn === 'paved') || (real === 'rail' && drawn === 'bare')

const COLOURS = { road: [70, 72, 84], rail: [255, 90, 200], paved: [235, 200, 120], green: [60, 200, 70], water: [60, 130, 255], building: [230, 70, 60], bare: [150, 110, 60] }
const MARKS = { right: '#37ff6b', wrong: '#ff2020', 'not sure': '#ffd400' }
/** Ground kinds as a see-through picture of `size` pixels; cells without one stay open. */
export async function groundPicture(side, kinds, size, alpha = 120) {
  const buf = Buffer.alloc(side * side * 4)
  kinds.forEach((k, i) => { const c = COLOURS[k]; if (c) buf.set([...c, alpha], i * 4) })
  return sharp(buf, { raw: { width: side, height: side, channels: 4 } }).resize(size, size, { kernel: 'nearest' }).png().toBuffer()
}
/** A ring at each crossing by its state, and the outline of each wrong piece of ground. */
export function faultMarks({ half, side, bad }, crossings, size) {
  const k = size / 2 / half, cell = size / side, edges = []
  bad.forEach((b, i) => { if (!b) return; const x = i % side, y = Math.floor(i / side); for (const [dx, dy, x0, y0, x1, y1] of [[1, 0, 1, 0, 1, 1], [-1, 0, 0, 0, 0, 1], [0, 1, 0, 1, 1, 1], [0, -1, 0, 0, 1, 0]]) { const u = x + dx, w = y + dy; if (u < 0 || w < 0 || u >= side || w >= side || bad[w * side + u] !== b) edges.push(`M${((x + x0) * cell).toFixed(1)} ${((y + y0) * cell).toFixed(1)}L${((x + x1) * cell).toFixed(1)} ${((y + y1) * cell).toFixed(1)}`) } })
  const rings = crossings.filter((c) => MARKS[c.state]).map((c) => `<circle cx="${size / 2 - c.at[1] * k}" cy="${size / 2 - c.at[0] * k}" r="${c.state === 'wrong' ? 9 : 6}" fill="none" stroke="${MARKS[c.state]}" stroke-width="3"/>`)
  return svg(size, size, `<path d="${edges.join('')}" stroke="#ff2020" stroke-width="2" fill="none"/>${rings.join('')}`)
}

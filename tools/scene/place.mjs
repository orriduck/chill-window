/**
 * One place beside an open line: leg, kilometres from its first stop, metres left of the rails.
 * It knows the lines, streets and houses that the game draws there, and it lays the real map over them, so that every tool of
 * tools/scene speaks of the same point on the ground.
 *
 * The plan is [along, left] in metres: along the line from the kilometre of the place, in the direction of the leg, and beside
 * the rails. A picture has straight axes: [ahead, left] in metres from the place itself.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { cachePath, readCache, writeCache } from '../station-refs/lib/http.mjs'
import { bostonWestCut, latLonOf, layOut, openWorld, savedRideAt } from '../station-refs/lib/openLine.mjs'
import { overpass } from '../station-refs/lib/osm.mjs'
import { ROOT } from '../station-refs/lib/paths.mjs'
import { loadStationRoadGraph } from '../station-packs/bakeGlb.mjs'
import { fitMap, fitStiff, tracksThrough } from './fit.mjs'

export const M_PER_DEG = (6_371_008.8 * Math.PI) / 180
/** The line of a leg on the itinerary map is up to 1.5 km off along the line. */
const SEARCH_M = 1_700
/** The streets this far round the place find it on the map; where they are few, the next reach. */
const FIT_M = [500, 1_200, 3_000]
const FEW_STREETS = 6
const RAIL_STEP_M = 5
const KIT_REACH_M = 6_000
const PATH_CLASS = 8

export const legName = (leg) => `${leg.from}-${leg.to}`

/** Accepts `zurich-hb`, `zurich-sargans` (a file of tools/station-refs/lines) or `zurich-hb-sargans`. */
export function findLeg(world, name) {
  const file = join(ROOT, `tools/station-refs/lines/${name}.json`), line = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null
  const legs = [...world.legs, bostonWestCut(world)]
  const leg = legs.find((l) => l.from === (line?.from ?? name) && (!line?.to || l.to === line.to)) ?? legs.find((l) => legName(l) === name)
  if (!leg) throw new Error(`No open leg "${name}". Known: ${legs.map(legName).join(', ')}`)
  return leg
}

export async function openScene(name) {
  const world = await openWorld(), leg = findLeg(world, name)
  const countries = [...new Set([leg.from, leg.to].map((id) => world.m.net.GLOBAL_STATIONS.find((s) => s.id === id)?.country).filter(Boolean))]
  return { world, leg, countries, laid: null, close: () => world.close() }
}

/** The west cut of Boston is ridden against the route distance of the game. */
const wayOf = (leg) => (leg.back ? -1 : 1)

/** Route distance of the game at `km` of the leg. */
export const routeAt = ({ leg }, km) => leg.fromS + wayOf(leg) * (km * 1_000 - leg.fromStop(leg.fromS))

/** Position on the itinerary map, good to some hundred metres. */
function roughAt({ world, leg }, s, left) {
  const p = latLonOf(world, leg, s, -left * wayOf(leg))
  return leg.back ? { ...p, bearing: p.bearing + Math.PI } : p
}

/** What a browser needs to stand at a place. `standM` before it, the train hides nothing. */
export function spotAt(scene, km, left = 0, standM = 0) {
  const { leg, world } = scene, s = routeAt(scene, km)
  if (s < leg.fromS - 1 || s > leg.toS + 1) throw new Error(`km ${km} is not on ${legName(leg)}: ${[leg.fromS, leg.toS].map((v) => leg.fromStop(v) / 1_000).sort((a, b) => a - b).map((v) => v.toFixed(2)).join(' to ')}`)
  const trainS = Math.min(leg.toS, Math.max(leg.fromS, s - standM * wayOf(leg)))
  return { km, left, s, trainS, base: s - trainS, way: wayOf(leg), ride: savedRideAt(world, leg, trainS), rough: roughAt(scene, s, left) }
}

/** The place with its plan and the map laid over it. `reach` is half the width of the square, in metres. `map` answers in place of the map server. */
export async function openPlace(scene, km, left, reach, map = mapAround) {
  const spot = spotAt(scene, km, left), { leg, world } = scene, laid = (scene.laid ??= await layOut(world, leg)), plan = drawn(scene, laid, spot, reach)
  let round = [], far = 0
  for (far of FIT_M) { round = drawn(scene, laid, spot, Math.max(far, reach)).streets.filter((s) => s.cls < PATH_CLASS); if (round.length >= FEW_STREETS) break }
  const k = Math.cos((spot.rough.lat * Math.PI) / 180) * M_PER_DEG, east = (p) => [(p.lon - spot.rough.lon) * k, (p.lat - spot.rough.lat) * M_PER_DEG]
  const wide = await map(spot.rough, Math.max(reach, far) + Math.abs(left) + SEARCH_M, scene.countries, FIT_QUERY), ways = wide.elements.filter((w) => w.geometry).map((w) => ({ id: w.id, nodes: w.nodes, service: w.tags.service, rail: Boolean(w.tags.railway), points: w.geometry.map(east) }))
  const own = round.map((s) => s.points), real = ways.filter((w) => !w.rail).map((w) => w.points), tracks = tracksThrough(ways.filter((w) => w.rail), spot.rough)
  // At the station dot even the heading can be too far off to seed a track.
  const bent = tracks.length ? fitMap(own, real, tracks) : null
  const initial = bent && (fitStiff(own, real, bent, plan) ?? bent)
  // At Sept-Îles a neighbouring yard track also clears the minimum fit.
  // Compare it to the platform survey before accepting the first result.
  const yard = leg.to === 'sept-iles' && Math.abs(leg.toS - spot.s) <= 600
  const fit = initial?.ok && !yard ? initial : fitStationFrame(leg, spot, plan, east, own, real, initial) ?? initial
  if (!fit) throw new Error('The map has no track through this place')
  const toPlan = (p) => fit.toPlan(east(p)), toLatLon = (q) => { const [e, n] = fit.toEast(q); return { lat: spot.rough.lat + n / M_PER_DEG, lon: spot.rough.lon + e / k } }
  const osm = await map(toLatLon([0, left]), reach * 1.5, scene.countries, MAP_QUERY), { alongM, asideM, medianM, spreadM, share, streets, ok, bearing } = fit
  return {
    ...spot, leg, countries: scene.countries, reach, plan, osm, fit: { alongM, asideM, medianM, spreadM, share, streets, ok, stiff: fit !== bent }, bearing, toPlan, toLatLon,
    near: (pts, r = reach) => pts.some(([a, l]) => Math.abs(a) < r && Math.abs(l - left) < r)
  }
}

// At New Haven and Port-Cartier the itinerary turns at the station dot.
// This can seed the street fit from a train facing the opposite direction.
// Retry from the platform survey, still scoring against the same real streets.
function fitStationFrame(leg, spot, plan, east, own, real, initial) {
  const id = [leg.from, leg.to].find(name =>
    ['new-haven-union', 'port-cartier', 'sept-iles'].includes(name) &&
    Math.abs((name === leg.from ? leg.fromS : leg.toS) - spot.s) <= 600)
  if (!id) return null
  const stop = id === leg.from ? leg.fromS : leg.toS
  const { frame } = JSON.parse(readFileSync(join(ROOT, `docs/landscape/stations/osm/${id}.json`), 'utf8'))
  const [lat, lon] = frame.origin, [e, n] = east({ lat, lon }), b = frame.travelBearingDeg * Math.PI / 180
  const [oa, ol] = plan.toPicture([stop - spot.s, 0]), [ua, ul] = plan.toPicture([stop - spot.s, 1])
  const toEast = (q) => {
    const [a, l] = plan.toPicture(q)
    const along = (a - oa) * (ul - ol) - (l - ol) * (ua - oa)
    const left = (a - oa) * (ua - oa) + (l - ol) * (ul - ol)
    return [e + Math.sin(b) * along - Math.cos(b) * left, n + Math.cos(b) * along + Math.sin(b) * left]
  }
  const fit = fitStiff(own, real, { streets: own.length, spreadM: Infinity, ...initial, toEast }, plan)
  if (!fit?.ok || fit.share <= (initial?.share ?? 0)) return null
  const [x, y] = fit.toEast([0, 0]), [u, v] = fit.toEast([1, 0]), bearing = Math.atan2(u - x, v - y)
  return { ...fit, bearing, alongM: x * Math.sin(bearing) + y * Math.cos(bearing), asideM: y * Math.sin(bearing) - x * Math.cos(bearing) }
}

/** The plan of a place without the real map. */
export async function planAt(scene, km, reach) {
  const laid = (scene.laid ??= await layOut(scene.world, scene.leg)), spot = spotAt(scene, km)
  return { ...spot, past: spot.s - laid.baseS, plan: drawn(scene, laid, spot, reach) }
}

/** Rails, streets and houses of the game round a place, in its plan. */
function drawn({ world: { m }, leg }, { spline, surface, towns, baseS, goTo }, { s, left, way }, reach) {
  goTo(s)
  const pointAt = ([a, l]) => { const p = spline.sampleLocal(s + a * way); return [p.worldPos.x + p.flatLeft.x * l * way, p.worldPos.z + p.flatLeft.z * l * way] }
  const [ox, oz] = pointAt([0, left]), [fx0, fz0] = pointAt([1, 0]), [rx, rz] = pointAt([0, 0]), n = Math.hypot(fx0 - rx, fz0 - rz), fx = (fx0 - rx) / n, fz = (fz0 - rz) / n, [lx0, lz0] = pointAt([0, 1]), lx = lx0 - rx, lz = lz0 - rz
  const toPicture = (q) => { const [x, z] = pointAt(q); return [(x - ox) * fx + (z - oz) * fz, (x - ox) * lx + (z - oz) * lz] }
  const planOf = (x, z) => { const p = surface.projectWorldXZToSpline(x, z); return [(p.s - s) * way, -p.lateralM * way] }
  const fromPicture = ([a, l]) => planOf(ox + fx * a + lx * l, oz + fz * a + lz * l)
  const near = (pts) => pts.some(([a, l]) => Math.abs(a) < reach && Math.abs(l - left) < reach), past = s - baseS, at = (p, right) => [(p - past) * way, -right * way]
  const streets = [], houses = [], add = (row) => { if (near(row.points)) streets.push(row) }
  for (const r of towns.roads?.roads ?? []) if (r.to > past - reach && r.from < past + reach) add({ id: r.id, cls: r.cls, halfM: r.halfM, oneway: r.oneway, bridge: Boolean(r.bridge), kind: 'street', points: r.points.map(([p, right]) => at(p, right)) })
  for (const c of towns.crossings) add({ cls: c.cls, halfM: c.halfM, oneway: c.oneway, bridge: c.kind === 'over', kind: c.kind, points: c.points.map((p) => at(p.past, p.lat)) })
  for (const h of towns.houses) {
    if (Math.abs(h.past - past) > reach || !h.lengthM) continue
    const [a, l] = at(h.past, h.lateralM), cos = Math.cos(h.turn), sin = Math.sin(h.turn)
    const ring = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([x, y]) => [a + ((x * h.lengthM * cos + y * h.widthM * sin) / 2) * way, l + ((-x * h.lengthM * sin + y * h.widthM * cos) / 2) * way])
    if (near([[a, l]])) houses.push({ ring, heightM: h.heightM })
  }
  if (!leg.branch) for (const [id, stopS] of [[leg.from, leg.fromS], [leg.to, leg.toS]]) {
    const file = join(ROOT, `public/stations/${id}.json`)
    if (Math.abs(s - stopS) > KIT_REACH_M || !existsSync(file)) continue
    const pose = surface.getStopWorldPos()(stopS), kit = JSON.parse(readFileSync(file, 'utf8'))
    const pairs = (row, from, scale) => { const out = []; for (let i = from; i + 1 < row.length; i += 2) out.push(planOf(pose.x + (pose.fx * row[i] + pose.lx * row[i + 1]) * scale, pose.z + (pose.fz * row[i] + pose.lz * row[i + 1]) * scale)); return out }
    for (const row of [...(loadStationRoadGraph(id)?.edges ?? []), ...kit.roads]) {
      const d = m.geometry.decodeKitRoad(row)
      add({ cls: d.cls, halfM: d.halfWidthM, oneway: Boolean(d.oneway), bridge: Boolean(d.bridge), kind: 'kit', points: pairs(row, d.coordOffset, 0.1) })
    }
    for (const ring of [...[...kit.b, ...(kit.e ?? [])].map((row) => pairs(row, 1, 1)), ...kit.a.map((row) => pairs(row, 5, 0.1))]) if (ring.length > 2 && near(ring)) houses.push({ ring, heightM: null, kit: id })
  }
  const rail = []
  for (let a = -reach * 1.5; a <= reach * 1.5; a += RAIL_STEP_M) if (s + a * way >= leg.fromS && s + a * way <= leg.toS) rail.push([a, 0])
  return { rail, track2: leg.branch ? 0 : -(m.second.secondTrackAt(spline, s)?.m ?? 0) * way, streets, houses, trees: [], toPicture, fromPicture, ofWorld: planOf }
}

const FIT_QUERY = ['way[railway~"^(rail|light_rail|narrow_gauge)$"]', 'way[highway~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|busway)(_link)?$"]']
const MAP_QUERY = ['highway', 'railway', 'building', '"building:part"', 'landuse', 'leisure', 'amenity', 'parking', '"area:highway"', 'barrier', 'waterway', 'natural=water', 'natural=wood', 'natural=tree_row', 'natural=scrub', 'natural=grassland', 'man_made=bridge'].map((t) => `way[${t}]`).concat('relation[building]', 'relation[leisure~"^(park|garden|recreation_ground|pitch|golf_course)$"]', 'relation[natural~"^(water|wood|grassland)$"]', 'relation[landuse~"^(forest|grass|meadow|village_green|orchard|vineyard|allotments|cemetery)$"]', 'node[highway~"^(traffic_signals|crossing|stop)$"]', 'node[natural=tree]')
const MAP_CACHE_VER = 'v3'

/** A map in the cache with the same parts that covers the circle, or the path itself. The name of a file holds its centre, reach and parts. */
function widerMap(path, at, r) {
  const read = (name) => name.match(/^v\d+_(-?[\d.]+)_(-?[\d.]+)_(\d+)_(.*)-\w+\.json$/), own = read(basename(path)), dir = dirname(path)
  const same = (parts) => { const n = Math.min(parts.length, own[4].length); return parts.slice(0, n) === own[4].slice(0, n) }
  const hit = existsSync(dir) && readdirSync(dir).map((name) => ({ name, m: read(name) })).filter(({ m }) => m && same(m[4]) && Math.hypot((m[1] - at.lat) * M_PER_DEG, (m[2] - at.lon) * M_PER_DEG * Math.cos((at.lat * Math.PI) / 180)) + r <= Number(m[3])).sort((a, b) => a.m[3] - b.m[3])[0]
  return hit ? join(dir, hit.name) : path
}

/** Parts of OpenStreetMap round a point, kept in the cache outside the repository. A national server has no map past its border. */
async function mapAround({ lat, lon }, reach, countries, parts) {
  const r = Math.ceil(reach), at = `(around:${r},${lat.toFixed(5)},${lon.toFixed(5)})`, path = cachePath('scene-map', `${MAP_CACHE_VER},${lat.toFixed(5)},${lon.toFixed(5)},${r},${parts.join()}`), kept = readCache(path) ?? readCache(widerMap(path, { lat, lon }, r))
  if (kept) return kept
  const { json, endpoint } = await overpass(`[out:json][timeout:120];(${parts.map((p) => `${p}${at};`).join('')});out body geom;`, countries.length > 1 ? null : countries[0])
  if (!json.elements.length) throw new Error(`${endpoint} has no map of this place`)
  const map = { source: endpoint, dated: json.osm3s?.timestamp_osm_base?.match(/^\d{4}-\d\d-\d\d/)?.[0], licence: '© OpenStreetMap contributors, ODbL 1.0', elements: json.elements }
  writeCache(path, map)
  return map
}

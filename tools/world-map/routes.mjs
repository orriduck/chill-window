/**
 * The way of the rails between two stations, for the map. In order of choice: the line that the ride was built from
 * (tools/station-refs/rideWays.json), the traced OpenStreetMap track, the federal rail map of North America, the
 * shortest way over the rails of OpenStreetMap and then over the rails of Natural Earth, and a smooth curve where no
 * railway runs.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'

const KM_PER_DEG = 111.195, MAX_RAIL_KM = 900
/** A way over the rails counts when its length is about that of the leg. */
const LENGTH_RANGE = [0.72, 1.4]
const OSM_STATION_DEG = 0.15, OSM_JOIN_DEG = 0.02, JOIN_DEG = 0.06, STATION_DEG = 0.6, OFF_RAIL_COST = 4, AROUND_DEG = 3, JOINS = 12

const wrap = (lon) => ((((lon + 180) % 360) + 360) % 360) - 180
const far = (a, b) => Math.hypot(wrap(a[0] - b[0]) * Math.cos(((a[1] + b[1]) * Math.PI) / 360), a[1] - b[1])
export const lengthKm = (points) => points.reduce((sum, p, i) => (i ? sum + far(points[i - 1], p) * KM_PER_DEG : 0), 0)

/** Shortest way over `lines` from `a` to `b`. */
function wayOver(lines, a, b, joinDeg, stationDeg) {
  const nodes = [], edges = [], cells = new Map(), size = Math.max(joinDeg, 0.01), known = new Map()
  const cell = (p) => `${Math.floor(p[0] / size)},${Math.floor(p[1] / size)}`
  const node = (p) => {
    const key = `${p[0].toFixed(6)},${p[1].toFixed(6)}`
    if (known.has(key)) return known.get(key)
    const i = nodes.push(p) - 1, c = cell(p)
    known.set(key, i)
    edges.push([])
    cells.has(c) ? cells.get(c).push(i) : cells.set(c, [i])
    return i
  }
  const link = (i, k, cost) => { edges[i].push([k, cost]); edges[k].push([i, cost]) }
  const ends = []
  for (const line of lines) {
    const at = line.map(node)
    for (let i = 1; i < at.length; i++) link(at[i - 1], at[i], far(nodes[at[i - 1]], nodes[at[i]]))
    ends.push(at[0], at[at.length - 1])
  }
  // Only a loose end looks for other rails, and only for the nearest ones: a big yard has thousands.
  const loose = [...new Set(ends)].filter((i) => edges[i].length < 2)
  if (joinDeg) for (const i of loose) {
    const [x, y] = nodes[i].map((v) => Math.floor(v / size)), near = []
    for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) for (const k of cells.get(`${x + u},${y + v}`) ?? []) {
      const d = far(nodes[i], nodes[k])
      if (k !== i && d < joinDeg) near.push([k, d])
    }
    for (const [k, d] of near.sort((p, q) => p[1] - q[1]).slice(0, JOINS)) link(i, k, d * OFF_RAIL_COST)
  }
  const count = nodes.length, start = nodes.push(a) - 1, goal = nodes.push(b) - 1
  edges.push([], [])
  for (let i = 0; i < count; i++) for (const [s, p] of [[start, a], [goal, b]]) {
    const d = far(nodes[i], p)
    if (d < stationDeg) link(s, i, d * OFF_RAIL_COST)
  }
  const best = new Float64Array(nodes.length).fill(Infinity), back = new Int32Array(nodes.length).fill(-1), heap = [[0, start]]
  best[start] = 0
  while (heap.length) {
    const [c, i] = heap[0], last = heap.pop()
    if (heap.length) {
      let k = 0
      for (;;) {
        let m = 2 * k + 1
        if (m >= heap.length) break
        if (m + 1 < heap.length && heap[m + 1][0] < heap[m][0]) m++
        if (heap[m][0] >= last[0]) break
        heap[k] = heap[m]
        k = m
      }
      heap[k] = last
    }
    if (i === goal) break
    if (c > best[i]) continue
    for (const [n, d] of edges[i]) if (c + d < best[n]) {
      best[n] = c + d
      back[n] = i
      let k = heap.push([c + d, n]) - 1
      while (k && heap[(k - 1) >> 1][0] > c + d) { heap[k] = heap[(k - 1) >> 1]; k = (k - 1) >> 1 }
      heap[k] = [c + d, n]
    }
  }
  if (best[goal] === Infinity) return null
  const way = []
  for (let i = goal; i >= 0; i = back[i]) way.unshift(nodes[i])
  return way
}

/** A curve through the station that also leaves and meets it in the direction of its neighbours. */
function curve(before, a, b, after, steps = 24) {
  const near = (p, q) => [q[0] + wrap(p[0] - q[0]), p[1]]
  const p1 = a, p2 = near(b, a), p0 = near(before, a), p3 = near(after, p2)
  const gap = (p, q) => Math.sqrt(far(p, q)) || 1e-3
  const t1 = gap(p0, p1), t2 = t1 + gap(p1, p2), t3 = t2 + gap(p2, p3)
  const mix = (p, q, u, v, t) => p.map((c, k) => (c * (v - t) + q[k] * (t - u)) / (v - u))
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = t1 + ((t2 - t1) * i) / steps
    const u = mix(p0, p1, 0, t1, t), v = mix(p1, p2, t1, t2, t), w = mix(p2, p3, t2, t3, t)
    return mix(mix(u, v, 0, t2, t), mix(v, w, t1, t3, t), t1, t2, t)
  })
}

const spot = (st) => [st.lonDeg, st.latDeg]
const readTraces = (dir) => {
  const traces = JSON.parse(gunzipSync(readFileSync(join(dir, 'routes.geojson.gz')))).features
  return (from, to) => traces.find((f) => f.properties.from === from.id && f.properties.to === to.id)
}
const fits = (points, leg) => {
  const share = points ? lengthKm(points) / (leg.lengthM / 1000) : 0
  return share > LENGTH_RANGE[0] && share < LENGTH_RANGE[1]
}
/** The trace of a leg, if it did not take another line on the way. */
function traceOf(trace, stations, leg) {
  const from = stations[leg.fromStationIndex], to = stations[leg.toStationIndex], found = trace(from, to)
  return found?.properties.kind === 'mapped-rail-candidate' ? [spot(from), ...found.geometry.coordinates, spot(to)] : null
}

const readFederal = (dir) => {
  const lines = JSON.parse(gunzipSync(readFileSync(join(dir, 'north-america.geojson.gz')))).features
  return (stations, leg) => {
    const from = stations[leg.fromStationIndex], to = stations[leg.toStationIndex]
    const found = lines.find((f) => f.properties.from === from.id && f.properties.to === to.id)
    return found ? [spot(from), ...found.geometry.coordinates, spot(to)] : null
  }
}

/** The legs whose way must come from the rails around them. */
export function needsRails(dir, stations, legs) {
  const trace = readTraces(dir), federal = readFederal(dir)
  return legs.filter((leg) => leg.legKind !== 'wilderness-overland' && !fits(traceOf(trace, stations, leg), leg) && !fits(federal(stations, leg), leg) && lengthKm([spot(stations[leg.fromStationIndex]), spot(stations[leg.toStationIndex])]) < MAX_RAIL_KM)
}

/**
 * The Downeaster legs on the rails of the game. From Boston the train changes ends at Allston and goes by Reading. North of Portland it doubles
 * back south of the platform before it takes the main line.
 */
export function downeaster(from) {
  const data = name => JSON.parse(readFileSync(new URL(`../../src/world/boston/portland/${name}.json`, import.meta.url)))
  const coast = data('coast').points
  const locate = (line, id) => line.findIndex(p => p[0] === id)
  if (from === 'freeport') {
    return coast.slice(locate(coast, 2446574840), locate(coast, 2702928772) + 1)
      .map(([, lat, lon]) => [lon, lat])
  }
  const { north, west, fork: allston } = data('plan')
  if (from === 'boston-south') {
    return [...data('common').west.points, ...west.slice(1, locate(west, allston)), ...north.slice(0, locate(north, 2702922008) + 1)]
      .map(([, lat, lon]) => [lon, lat])
  }
  const fork = locate(north, coast[0][0])
  const ptc = north.slice(fork - 1, locate(north, 2702922008) + 1).reverse()
  const [,lat,lon] = north[fork], [,y,x] = north[fork - 2]
  const u = 55 / (111195 * Math.hypot(y - lat, (x - lon) * Math.cos(lat * Math.PI / 180)))
  const change = [0, lat + (y - lat) * u, lon + (x - lon) * u]
  return [...ptc, change, ptc.at(-1), ...coast.slice(0, locate(coast, 2446574840) + 1)]
    .map(([, lat, lon]) => [lon, lat])
}

const davis = JSON.parse(readFileSync(new URL('../station-refs/lines/qikiqtarjuaq-sisimiut.json', import.meta.url)))
const RIDDEN = JSON.parse(readFileSync(new URL('../station-refs/rideWays.json', import.meta.url)))

/** `measured`: the legs that the game has surveyed. */
export function legRoutes(dir, stations, legs, measured) {
  const trace = readTraces(dir), read = (name) => JSON.parse(readFileSync(join(dir, name), 'utf8'))
  const federal = readFederal(dir)
  const osm = JSON.parse(gunzipSync(readFileSync(join(dir, 'rails.json.gz'))))
  const rough = ['ne_10m_railroads.geojson', 'ne_10m_railroads_north_america.geojson'].flatMap((name) => read(name).features)
    .flatMap(({ geometry: g }) => (!g ? [] : g.type === 'LineString' ? [g.coordinates] : g.coordinates))
  return legs.map((leg, i) => {
    const n = stations.length, from = stations[leg.fromStationIndex], to = stations[leg.toStationIndex], a = spot(from), b = spot(to)
    if (['boston-south', 'portland-me', 'freeport'].includes(from.id)) return { source: 'ridden', points: downeaster(from.id) }
    if (from.id === davis.from && to.id === davis.to) return { source: 'proposed', points: davis.trace.via.map(([lat, lon]) => [lon, lat]) }
    const line = measured.find((l) => l.from === from.id && l.to === to.id), ridden = RIDDEN[line?.id]
    if (ridden) return { source: 'ridden', points: [a, ...ridden.map(([lat, lon]) => [lon, lat]), b] }
    const traced = traceOf(trace, stations, leg)
    if (traced && (line || fits(traced, leg))) return { source: 'traced', points: traced }
    const official = federal(stations, leg)
    if (fits(official, leg)) return { source: 'federal', points: official }
    if (leg.legKind !== 'wilderness-overland') for (const [source, rails, aroundDeg, joinDeg, stationDeg] of [['osm', osm, 0.6, OSM_JOIN_DEG, OSM_STATION_DEG], ['natural-earth', rough, AROUND_DEG, JOIN_DEG, STATION_DEG]]) {
      const reach = far(a, b) + 2 * aroundDeg
      const points = wayOver(rails.filter((line) => [line[0], line[line.length - 1]].some((p) => far(p, a) + far(p, b) < reach * 1.3)), a, b, joinDeg, stationDeg)
      if (fits(points, leg)) return { source, points }
    }
    return traced ? { source: 'traced', points: traced } : { source: 'curve', points: curve(spot(stations[(i + n - 1) % n]), a, b, spot(stations[(i + 2) % n])) }
  })
}

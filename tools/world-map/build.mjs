/**
 * Land, water, country borders and the way of the rails on the Itinerary map.
 * Land and borders are fine beside the route, where the map zooms in, and coarse elsewhere. Rivers and small lakes are
 * only beside the route.
 *
 *   node tools/world-map/build.mjs DIR
 *
 * Then run labels.mjs, which places the country names.
 *
 * DIR holds:
 * - ne_50m_land, ne_50m_admin_0_boundary_lines_land, ne_10m_railroads, ne_10m_railroads_north_america,
 *   ne_10m_lakes, ne_10m_lakes_europe, ne_10m_rivers_lake_centerlines and ne_10m_rivers_europe (.geojson) from
 *   https://github.com/nvkelso/natural-earth-vector/tree/master/geojson
 * - routes.geojson.gz and north-america.geojson.gz (from narn/): data/rail-network/ of branch data/global-rail-network (Git LFS)
 * - rails.json.gz for the legs that the branch does not hold: node tools/world-map/fetch-rails.mjs DIR RELEASE
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { loadSourceModules } from '../../scripts/lib/ssr.mjs'
import { legRoutes } from './routes.mjs'

const OUT = 'src/generated/worldShapes.ts', LINES_OUT = 'src/generated/legLines.ts'
const UNITS = 100
const NEAR_DEG = 2.5, FAR_DEG = 8
const FINE_DEG = 0.01, COARSE_DEG = 0.25
const LINE_DEG = 0.002, LINE_UNITS = 1000
const MIN_ISLAND_DEG = 0.6
/** Water is drawn up to this far from the route. Of the lakes, the largest are drawn everywhere. */
const WATER_DEG = 3, LAKE_DEG = 0.04, LARGE_LAKE_RANK = 1
/** The European file ranks its rivers on from the world file; the last ranks are brooks. */
const RIVER_RANK = 11

const { server, modules: [{ projectLonLat, unitsPerDegree, MAP_LAT_MIN }, { GLOBAL_STATIONS, GLOBAL_LEGS }, { MEASURED_LINES }] } =
  await loadSourceModules(['/src/ui/worldProjection.ts', '/src/world/GlobalRailNetwork.ts', '/src/generated/lines/index.ts'])
await server.close()

const route = GLOBAL_STATIONS.flatMap((a, i) => {
  const b = GLOBAL_STATIONS[(i + 1) % GLOBAL_STATIONS.length]
  const dLon = ((b.lonDeg - a.lonDeg + 540) % 360) - 180, dLat = b.latDeg - a.latDeg
  const n = Math.max(1, Math.ceil(Math.hypot(dLon, dLat)))
  return Array.from({ length: n }, (_, k) => [a.lonDeg + (dLon * k) / n, a.latDeg + (dLat * k) / n])
})
const routeDeg = ([lon, lat]) => {
  const k = Math.cos((lat * Math.PI) / 180)
  let best = Infinity
  for (const [x, y] of route) best = Math.min(best, Math.hypot((((lon - x + 540) % 360) - 180) * k, lat - y))
  return best
}
const WATER_FINE_DEG = 0.003
const waterTolerance = (p) => (routeDeg(p) < 1 ? WATER_FINE_DEG : tolerance(p))
const tolerance = (p) => FINE_DEG + (COARSE_DEG - FINE_DEG) * Math.min(1, Math.max(0, (routeDeg(p) - NEAR_DEG) / (FAR_DEG - NEAR_DEG)))

function simplify(points, tol) {
  const keep = new Set([0, points.length - 1]), work = [[0, points.length - 1]]
  while (work.length) {
    const [a, b] = work.pop(), [ax, ay] = points[a], dx = points[b][0] - ax, dy = points[b][1] - ay, l2 = dx * dx + dy * dy
    let worst = 1, at = -1
    for (let i = a + 1; i < b; i++) {
      const px = points[i][0] - ax, py = points[i][1] - ay, t = l2 ? Math.min(1, Math.max(0, (px * dx + py * dy) / l2)) : 0
      const off = Math.hypot(px - t * dx, py - t * dy) / tol[i]
      if (off > worst) [worst, at] = [off, i]
    }
    if (at > 0) { keep.add(at); work.push([a, at], [at, b]) }
  }
  return points.filter((_, i) => keep.has(i))
}

function path(points, closed, tolOf = tolerance) {
  let x0 = 0, y0 = 0, d = ''
  const tol = points.map((p) => tolOf(p) * unitsPerDegree(p[1]))
  simplify(points.map(([lon, lat]) => { const { x, y } = projectLonLat(lon, lat); return [x, y] }), tol).forEach((p, i) => {
    const x = Math.round(p[0] * UNITS), y = Math.round(p[1] * UNITS)
    if (i && x === x0 && y === y0) return
    const dx = x - (i ? x0 : 0), dy = y - (i ? y0 : 0)
    d += `${i === 0 ? 'M' : i === 1 ? 'l' : dx < 0 ? '' : ' '}${dx}${dy < 0 ? '' : ' '}${dy}`
    x0 = x
    y0 = y
  })
  return closed ? `${d}z` : d
}

const read = (name) => JSON.parse(readFileSync(join(process.argv[2], `${name}.geojson`), 'utf8')).features
const lines = ({ type, coordinates }) => (type === 'LineString' ? [coordinates] : coordinates)

const land = read('ne_50m_land')
  .flatMap(({ geometry: { type, coordinates } }) => (type === 'Polygon' ? [coordinates] : coordinates))
  .flat()
  .filter((ring) => {
    const lons = ring.map((p) => p[0]), lats = ring.map((p) => p[1])
    if (Math.max(...lats) <= MAP_LAT_MIN) return false
    const size = Math.max(Math.max(...lons) - Math.min(...lons), Math.max(...lats) - Math.min(...lats))
    return size > MIN_ISLAND_DEG || (size > 0.05 && routeDeg(ring[0]) < NEAR_DEG)
  })
  .map((ring) => path(ring, true))
const borders = read('ne_50m_admin_0_boundary_lines_land')
const settled = (f) => f.properties.FEATURECLA.startsWith('International')
const draw = (features) => features.flatMap((f) => lines(f.geometry)).filter((line) => line.some((p) => p[1] > MAP_LAT_MIN)).map((line) => path(line, false)).join('')

const lakes = ['ne_10m_lakes', 'ne_10m_lakes_europe'].flatMap(read)
  .filter((f) => f.geometry)
  .flatMap((f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).map((rings) => ({ rings, rank: f.properties.scalerank })))
  .filter(({ rings: [ring], rank }) => {
    const lons = ring.map((p) => p[0]), lats = ring.map((p) => p[1])
    if (Math.max(...lats) <= MAP_LAT_MIN) return false
    return rank <= LARGE_LAKE_RANK || (Math.max(Math.max(...lons) - Math.min(...lons), Math.max(...lats) - Math.min(...lats)) > LAKE_DEG && routeDeg(ring[0]) < WATER_DEG)
  })
  .map(({ rings }) => rings.map((ring) => path(ring, true, waterTolerance)).join(''))
const rivers = ['ne_10m_rivers_lake_centerlines', 'ne_10m_rivers_europe'].flatMap(read)
  .filter((f) => f.geometry && f.properties.featurecla === 'River' && f.properties.scalerank <= RIVER_RANK)
  .flatMap((f) => lines(f.geometry))
  .flatMap((line) => {
    const parts = [[]]
    for (const p of line) {
      if (routeDeg(p) < WATER_DEG) parts.at(-1).push(p)
      else if (parts.at(-1).length) parts.push([])
    }
    return parts.filter((part) => part.length > 1)
  })
  .map((line) => path(line, false, waterTolerance))

writeFileSync(OUT, `// Generated by tools/world-map/build.mjs. Do not edit. Made with Natural Earth 1:50m and 1:10m (public domain).
/** Path numbers per unit of the map. */
export const SHAPE_UNITS = ${UNITS}
export const LAND_PATH = '${land.join('')}'
export const LAKE_PATH = '${lakes.join('')}'
/** Beside the route only. */
export const RIVER_PATH = '${rivers.join('')}'
export const BORDER_PATH = '${draw(borders.filter(settled))}'
/** Disputed, indefinite and control lines. */
export const DISPUTED_BORDER_PATH = '${draw(borders.filter((f) => !settled(f)))}'
`)

const used = {}
const ways = legRoutes(process.argv[2], GLOBAL_STATIONS, GLOBAL_LEGS, new Set(MEASURED_LINES.map((l) => l.from))).map(({ points, source }, i) => {
  used[source] = [...(used[source] ?? []), GLOBAL_LEGS[i].fromStationId]
  let x = 0, y = 0
  return simplify(points, points.map(() => LINE_DEG)).flatMap(([lon, lat]) => {
    const d = [Math.round(lon * LINE_UNITS) - x, Math.round(lat * LINE_UNITS) - y]
    x += d[0]
    y += d[1]
    return d
  }).join(' ')
})
writeFileSync(LINES_OUT, `// Generated by tools/world-map/build.mjs. Do not edit. Rails: © OpenStreetMap contributors (ODbL 1.0), North American Rail Network of the US DOT and Natural Earth 1:10m (public domain).
/** The way of each leg by its index: longitude and latitude in 1/${LINE_UNITS} degree, then the steps to the next points. */
export const LEG_LINE_UNITS = ${LINE_UNITS}
export const LEG_LINES: readonly string[] = [
${ways.map((d) => `  '${d}'`).join(',\n')}
]
`)
for (const [source, from] of Object.entries(used)) console.log(`${source} ${from.length}: ${from.join(' ')}`)

/**
 * Names on the Itinerary map. For each leg: a free place inside each country in view, and the largest towns that have
 * room for a name. For the whole route: the large countries that it goes through. Run it after build.mjs.
 *
 *   node tools/world-map/labels.mjs DIR
 *
 * DIR holds ne_50m_admin_0_countries.geojson and ne_10m_populated_places.geojson (see build.mjs).
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { loadSourceModules } from '../../scripts/lib/ssr.mjs'

const OUT = 'src/generated/mapNames.ts'
const GRID = 48
/** A name is this many times wider than high, and needs this share of the view between it and the next thing. */
const WIDE = 2.5, CLEAR = 0.045
const LARGE_KM2 = 200_000
const TOWNS = 5
/** Sizes as a share of the view, for a panel of 530 px. */
const PX = 1 / 530, LETTER_W = 5.6 * PX, NAME_H = 13 * PX, STATION_LETTER_W = 6.4 * PX
const NAMES = { 'United States of America': 'USA', Turkey: 'Türkiye', 'Bosnia and Herz.': 'Bosnia and Herzegovina', 'Faeroe Is.': 'Faroe Islands' }

const { server, modules: [{ turned }, { legView, WORLD_LEG_WAYPOINTS, WORLD_STATION_POINTS, SHORT_STATION_LABELS, projectLonLat }, { GLOBAL_STATIONS, GLOBAL_LEGS }] } =
  await loadSourceModules(['/src/ui/worldProjection.ts', '/src/ui/worldMapData.ts', '/src/world/GlobalRailNetwork.ts'])
await server.close()

const bounds = (ring) => {
  const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1])
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
}
const countries = JSON.parse(readFileSync(join(process.argv[2], 'ne_50m_admin_0_countries.geojson'), 'utf8')).features.map(({ properties: p, geometry: g }) => ({
  name: NAMES[p.NAME] ?? p.NAME,
  at: [p.LABEL_X, p.LABEL_Y],
  parts: (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).map((rings) => ({ rings, box: bounds(rings[0]) }))
}))
const towns = JSON.parse(readFileSync(join(process.argv[2], 'ne_10m_populated_places.geojson'), 'utf8')).features
  .map(({ properties: p }) => ({ name: p.NAME, lon: p.LONGITUDE, lat: p.LATITUDE, people: p.POP_MAX }))
  .sort((a, b) => b.people - a.people)
const inRing = (ring, x, y) => {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}
const countryAt = (lon, lat) => countries.findIndex(({ parts }) => parts.some(({ rings, box: [x0, y0, x1, y1] }) =>
  lon >= x0 && lon <= x1 && lat >= y0 && lat <= y1 && rings.reduce((inside, ring) => inside !== inRing(ring, lon, lat), false)))
const unproject = ({ x, y }) => [(Math.atan2(x, y) * 180) / Math.PI, 90 - (2 * Math.atan(Math.hypot(x, y) / Math.hypot(projectLonLat(0, 0).x, projectLonLat(0, 0).y)) * 180) / Math.PI]
const round = (v) => Math.round(v * 1000) / 1000

const legs = GLOBAL_LEGS.map(({ index }) => {
  const view = legView(index), size = Math.max(view.w, view.h), centre = turned(view, view.turn)
  const place = ({ x, y }) => { const p = turned({ x, y }, view.turn); return [(p.x - centre.x) / size, (p.y - centre.y) / size] }
  const way = WORLD_LEG_WAYPOINTS[index].map(([lon, lat]) => place(projectLonLat(lon, lat)))
  const line = way.flatMap(([x, y], i) => {
    const [px, py] = way[i - 1] ?? [x, y], n = Math.ceil(Math.hypot(x - px, y - py) / 0.02) || 1
    return Array.from({ length: n }, (_, k) => [px + ((x - px) * (k + 1)) / n, py + ((y - py) * (k + 1)) / n])
  })
  const ends = [GLOBAL_LEGS[index].fromStationIndex, GLOBAL_LEGS[index].toStationIndex].map((i) => place(WORLD_STATION_POINTS[i])).map(([x, y]) => [x, y - 0.025])
  const cells = []
  for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) {
    const x = (i + 0.5) / GRID - 0.5, y = (j + 0.5) / GRID - 0.5
    if (Math.abs(x) > view.w / size / 2 || Math.abs(y) > view.h / size / 2) continue
    const [lon, lat] = unproject(turned({ x: centre.x + x * size, y: centre.y + y * size }, -view.turn))
    cells.push({ x, y, lon, lat, country: countryAt(lon, lat) })
  }
  const far = (c, [x, y], wide = WIDE) => Math.hypot((c.x - x) / wide, c.y - y)
  const names = []
  for (const country of new Set(cells.map((c) => c.country))) {
    if (country < 0) continue
    const own = cells.filter((c) => c.country === country), others = cells.filter((c) => c.country !== country).map((c) => [c.x, c.y])
    let best = null, room = CLEAR
    for (const c of own) {
      // The legend stands in the lower left corner.
      if (c.x < 0.05 && c.y > view.h / size / 2 - 0.11) continue
      const edge = Math.min((view.w / size / 2 - Math.abs(c.x)) / WIDE, view.h / size / 2 - Math.abs(c.y))
      let free = Math.min(edge, 0.12)
      for (const p of others) free = Math.min(free, far(c, p))
      for (const p of line) free = Math.min(free, far(c, p))
      for (const p of ends) free = Math.min(free, far(c, p, 2 * WIDE))
      if (free > room) [room, best] = [free, c]
    }
    if (best) names.push([countries[country].name, round(best.lon), round(best.lat)])
  }

  const boxes = names.map(([name, lon, lat]) => { const [x, y] = place(projectLonLat(lon, lat)); return [x, y, name.length * LETTER_W, NAME_H] })
  for (const i of [GLOBAL_LEGS[index].fromStationIndex, GLOBAL_LEGS[index].toStationIndex]) {
    const [x, y] = place(WORLD_STATION_POINTS[i]), { id, name } = GLOBAL_STATIONS[i]
    boxes.push([x, y - 17 * PX, (SHORT_STATION_LABELS[id] ?? name).length * STATION_LETTER_W, NAME_H], [x, y, 34 * PX, 34 * PX])
  }
  boxes.push([-view.w / size / 2 + 122 * PX, view.h / size / 2 - 24 * PX, 244 * PX, 48 * PX])
  const free = ([x, y, w, h]) => Math.abs(x) + w / 2 < view.w / size / 2 - 6 * PX && Math.abs(y) + h / 2 < view.h / size / 2 - 6 * PX &&
    boxes.every(([bx, by, bw, bh]) => Math.abs(x - bx) > (w + bw) / 2 || Math.abs(y - by) > (h + bh) / 2) &&
    line.every(([lx, ly]) => Math.abs(x - lx) > w / 2 + 6 * PX || Math.abs(y - ly) > h / 2 + 4 * PX)
  const shown = []
  for (const { name, lon, lat } of towns) {
    if (shown.length === TOWNS) break
    const [x, y] = place(projectLonLat(lon, lat))
    if (Math.abs(x) > 0.5 || Math.abs(y) > 0.5 || GLOBAL_STATIONS.some((st) => Math.hypot((st.lonDeg - lon) * Math.cos((lat * Math.PI) / 180), st.latDeg - lat) < 0.15)) continue
    const w = name.length * LETTER_W, dot = [x, y, 8 * PX, 8 * PX]
    const side = [1, -1].find((d) => free([x + d * (w / 2 + 7 * PX), y, w, NAME_H]))
    if (!side || !free(dot)) continue
    boxes.push(dot, [x + side * (w / 2 + 7 * PX), y, w, NAME_H])
    shown.push([name, round(lon), round(lat), side])
  }
  return { names, towns: shown }
})

const RAD = Math.PI / 180
const area = ({ parts }) => parts.reduce((sum, { rings: [ring] }) => sum + Math.abs(ring.reduce((a, [x, y], i) => {
  const [px, py] = ring[(i || ring.length) - 1]
  return a + (6371 ** 2 * (x - px) * RAD * (Math.sin(y * RAD) + Math.sin(py * RAD))) / 2
}, 0)), 0)
/** A station on the coast can stand just outside the simplified land. */
const COAST = [[0, 0], ...[0.2, 0.5, 1].flatMap((d) => [[d, 0], [-d, 0], [0, d], [0, -d]])]
const onRoute = new Set(GLOBAL_STATIONS.map((st) => COAST.map(([x, y]) => countryAt(st.lonDeg + x, st.latDeg + y)).find((i) => i >= 0)).filter((i) => i !== undefined))
const large = [...onRoute].map((i) => countries[i]).filter((c) => area(c) > LARGE_KM2)

const row = (names) => `[${names.map(([name, ...at]) => `['${name.replace(/'/g, "\\'")}', ${at.join(', ')}]`).join(', ')}]`
const table = (rows) => `[\n${rows.map((names) => `  ${row(names)}`).join(',\n')}\n]`
writeFileSync(OUT, `// Generated by tools/world-map/labels.mjs. Do not edit. Made with Natural Earth 1:50m and 1:10m (public domain).
type CountryName = readonly [name: string, lon: number, lat: number]
/** The name stands right (1) or left (-1) of the town. */
type TownName = readonly [name: string, lon: number, lat: number, side: number]
/** The large countries on the route. */
export const ROUTE_COUNTRIES: readonly CountryName[] = ${row(large.map((c) => [c.name, round(c.at[0]), round(c.at[1])]))}
/** The countries in the view of each leg, by its index. */
export const LEG_COUNTRIES: readonly (readonly CountryName[])[] = ${table(legs.map((l) => l.names))}
/** The towns in the view of each leg, by its index. */
export const LEG_TOWNS: readonly (readonly TownName[])[] = ${table(legs.map((l) => l.towns))}
`)
console.log(large.map((c) => c.name).join(', '), '| legs without a country:', legs.filter((l) => !l.names.length).length, '| without a town:', legs.filter((l) => !l.towns.length).length)

/**
 * Global rail geographic polylines, map views of one leg and of the whole route, and live train
 * beacon interpolation. Land and borders are in `generated/worldShapes.ts`.
 *
 * Strictly imported ONLY by the lazy-loaded `RouteAtlasModal.tsx` chunk so 0 KB is added
 * to the initial boot JS bundle.
 */
import { LEG_LINES, LEG_LINE_UNITS } from '../generated/legLines'
import { MEASURED_LINES } from '../generated/lines'
import { GLOBAL_LEGS, GLOBAL_STATIONS } from '../world/GlobalRailNetwork'
import { isStationOpen } from '../world/openStations'
import { projectLonLat, turned, type MapPoint2D } from './worldProjection'

export { projectLonLat }

export type GeoCoord = readonly [lon: number, lat: number]

export function formatSvgPolylinePath(coords: readonly GeoCoord[]): string {
  if (coords.length === 0) return ''
  let d = ''
  for (let i = 0; i < coords.length; i++) {
    const pt = projectLonLat(coords[i][0], coords[i][1])
    const x = Math.round(pt.x * 1000) / 1000
    const y = Math.round(pt.y * 1000) / 1000
    d += i === 0 ? `M${x},${y}` : `L${x},${y}`
  }
  return d
}

/** Way of the rails of each leg by `legIndex`, from station to station. Longitudes stay within ±180°. */
export const WORLD_LEG_WAYPOINTS: readonly (readonly GeoCoord[])[] = GLOBAL_LEGS.map((leg) => {
  // The Portland departure supplies its own map line; the measured NEC still arrives at South.
  if (leg.fromStationId === 'boston-south') return []
  const steps = LEG_LINES[leg.index].split(' ').map(Number), points: GeoCoord[] = []
  let lon = 0, lat = 0
  for (let i = 0; i < steps.length; i += 2) {
    lon += steps[i]
    lat += steps[i + 1]
    points.push([wrapLon180(lon / LEG_LINE_UNITS), lat / LEG_LINE_UNITS])
  }
  const from = GLOBAL_STATIONS[leg.fromStationIndex], to = GLOBAL_STATIONS[leg.toStationIndex]
  return [[from.lonDeg, from.latDeg], ...points.slice(1, -1), [to.lonDeg, to.latDeg]]
})

/** The stations with a name where the whole route is in view. */
export const MAJOR_HUB_IDS: ReadonlySet<string> = new Set([
  'zurich-hb', 'istanbul-marmaray', 'almaty-2', 'shanghai-hongqiao', 'beijing-south', 'sapporo-station', 'anadyr-boreal',
  'vancouver-pacific', 'seattle-king-street', 'san-francisco-bay', 'chicago-union', 'new-york-penn', 'boston-south',
  'edinburgh-waverley', 'paris-gare-de-lyon'
])

export const SHORT_STATION_LABELS: Readonly<Record<string, string>> = {
  'zurich-hb': 'Zürich',
  'wien-hbf': 'Wien',
  'budapest-keleti': 'Budapest',
  'istanbul-marmaray': 'İstanbul',
  'tbilisi-central': 'Tbilisi',
  'almaty-2': 'Almaty',
  'lanzhou-west': 'Lanzhou',
  'shanghai-hongqiao': 'Shanghai',
  'beijing-south': 'Beijing',
  'harbin-west': 'Harbin',
  'khabarovsk-1': 'Khabarovsk',
  'sapporo-station': 'Sapporo',
  'anadyr-boreal': 'Anadyr',
  'anchorage-depot': 'Anchorage',
  'vancouver-pacific': 'Vancouver',
  'seattle-king-street': 'Seattle',
  'san-francisco-bay': 'SFO',
  'truckee-sierra': 'Truckee',
  'chicago-union': 'Chicago',
  'new-york-penn': 'NYC',
  'boston-south': 'Boston',
  'edinburgh-waverley': 'Edinburgh',
  'paris-gare-de-lyon': 'Paris'
}

/** Pre-projected 2D SVG coordinates indexed by `station.index` (computed once per module load). */
export const WORLD_STATION_POINTS: readonly MapPoint2D[] = GLOBAL_STATIONS.map((st) =>
  projectLonLat(st.lonDeg, st.latDeg)
)

export interface InterpolatedTrainGeo {
  lon: number
  lat: number
  x: number
  y: number
}

function wrapLon180(lon: number): number {
  let out = ((((lon + 180) % 360) + 360) % 360) - 180
  if (out === -180 && lon > 0) out = 180
  return out
}

interface LegLine {
  /** Longitudes run on past ±180° along the shortest way. */
  points: [lon: number, lat: number][]
  /** Length up to each point, in degrees of latitude. */
  at: number[]
}

/** Longer steps get points between them, so that the drawn line and the train keep to the same way. */
const MAX_STEP_DEG = 1

function legLine(waypoints: readonly GeoCoord[]): LegLine {
  const points: LegLine['points'] = [[waypoints[0][0], waypoints[0][1]]], at = [0]
  for (const [rawLon, latB] of waypoints.slice(1)) {
    const [lonA, latA] = points[points.length - 1], from = at[at.length - 1]
    const dLon = ((((rawLon - lonA) % 360) + 540) % 360) - 180
    const length = Math.hypot(dLon * Math.cos(((latA + latB) * Math.PI) / 360), latB - latA), n = Math.max(1, Math.ceil(length / MAX_STEP_DEG))
    for (let k = 1; k <= n; k++) {
      points.push([lonA + (dLon * k) / n, latA + ((latB - latA) * k) / n])
      at.push(from + (length * k) / n)
    }
  }
  return { points, at }
}

function pointOnLeg({ points, at }: LegLine, target: number): GeoCoord {
  let i = 0
  while (i < points.length - 2 && target > at[i + 1]) i++
  const t = Math.max(0, Math.min(1, (target - at[i]) / Math.max(1e-6, at[i + 1] - at[i])))
  const [lonA, latA] = points[i], [lonB, latB] = points[i + 1]
  return [lonA + (lonB - lonA) * t, latA + (latB - latA) * t]
}

const M_PER_DEG = 111_195

/**
 * Where the measured land of a leg ends, from its first station: metres along the rails, and the share of the shorter or
 * longer leg of the game. The rest is generated scenery.
 */
export function realPart(legIndex: number): { metres: number; share: number } {
  const leg = GLOBAL_LEGS[legIndex]
  const line = MEASURED_LINES.find((l) => l.from === leg.fromStationId && l.to === leg.toStationId)
  // The branch has its own measured plan, outside the global scape format.
  if (line?.arrive || line?.id === 'portland-freeport' || line?.id === 'freeport-brunswick') return { metres: Infinity, share: 1 }
  if (!line?.scape) return { metres: 0, share: 0 }
  const { startM, stepM, offsets, cover } = line.scape
  const metres = startM + (atob(cover).length / (2 * offsets.length) - 1) * stepM
  return { metres, share: Math.min(1, metres / leg.lengthM) }
}

export interface LegWays {
  real: string
  generated: string
}

/** The drawn line of a leg, parted where its real map data end. */
export function legWays(legIndex: number): LegWays {
  const waypoints = WORLD_LEG_WAYPOINTS[legIndex]
  if (!waypoints.length) return { real: '', generated: '' }
  const line = legLine(waypoints), { points, at } = line, cut = Math.min(realPart(legIndex).metres / M_PER_DEG, at[at.length - 1])
  const middle = pointOnLeg(line, cut)
  const draw = (part: readonly GeoCoord[]) => (part.length < 2 ? '' : formatSvgPolylinePath(part))
  return {
    real: cut > 0 ? draw([...points.filter((_, i) => at[i] < cut), middle]) : '',
    generated: cut < at[at.length - 1] ? draw([middle, ...points.filter((_, i) => at[i] > cut)]) : ''
  }
}

/** The leg that the map shows for a station: the one to the next station, or the one that arrives where the route ends. */
export function legShownFor(stationIndex: number): number {
  const count = GLOBAL_LEGS.length, before = (stationIndex + count - 1) % count
  const runs = (leg: number) => WORLD_LEG_WAYPOINTS[leg].length > 0
  if (isStationOpen(stationIndex)) {
    if (isStationOpen(stationIndex + 1)) return stationIndex
    if (isStationOpen(before)) return before
  }
  return !runs(stationIndex) && runs(before) ? before : stationIndex
}

/** A part of the map: its centre on the map, how far the map turns, and its size after the turn. */
export interface MapView {
  x: number
  y: number
  w: number
  h: number
  turn: number
}

const LEG_MARGIN = 0.25
const ROUTE_MARGIN = 0.07

function viewOf(points: readonly MapPoint2D[], turn: number, margin: number): MapView {
  const at = points.map((p) => turned(p, turn)), xs = at.map((p) => p.x), ys = at.map((p) => p.y)
  const x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x, h = Math.max(...ys) - y
  const pad = Math.max(w, h) * margin
  return { ...turned({ x: x + w / 2, y: y + h / 2 }, -turn), w: w + 2 * pad, h: h + 2 * pad, turn }
}

/** The whole way of a leg with some land around it, north up. */
export function legView(legIndex: number): MapView {
  const { fromStationIndex, toStationIndex } = GLOBAL_LEGS[legIndex]
  const way = WORLD_LEG_WAYPOINTS[legIndex].map(([lon, lat]) => projectLonLat(lon, lat))
  const all = way.length ? way : [WORLD_STATION_POINTS[fromStationIndex], WORLD_STATION_POINTS[toStationIndex]]
  const middle = (axis: 'x' | 'y') => all.reduce((sum, p) => sum + p[axis], 0) / all.length
  return viewOf(all, (Math.atan2(middle('x'), middle('y')) * 180) / Math.PI, LEG_MARGIN)
}

/** The whole route, turned like the view of one leg. */
export function routeView(turn: number): MapView {
  return viewOf(WORLD_STATION_POINTS, turn, ROUTE_MARGIN)
}

/**
 * Antimeridian-safe live train position interpolation along a leg's real-world OSM polyline.
 * Uses shortest-arc unwrapped longitude & cos(lat)-weighted spherical arc-length parameterization.
 */
export function interpolateLegGeoPosition(
  legIndex: number,
  legProgress: number
): InterpolatedTrainGeo {
  const safeLeg =
    ((Math.floor(legIndex) % WORLD_LEG_WAYPOINTS.length) + WORLD_LEG_WAYPOINTS.length) %
    WORLD_LEG_WAYPOINTS.length
  const waypoints = WORLD_LEG_WAYPOINTS[safeLeg]
  if (!waypoints.length) {
    // At a terminal the numeric distance belongs to the next (closed) leg.
    const { lonDeg: lon, latDeg: lat } = GLOBAL_STATIONS[safeLeg]
    return { lon, lat, ...projectLonLat(lon, lat) }
  }
  const t = Math.max(0, Math.min(1, Number.isFinite(legProgress) ? legProgress : 0))

  const line = legLine(waypoints)
  const total = line.at[line.at.length - 1], { metres, share } = realPart(safeLeg), cut = Math.min(metres / M_PER_DEG, total)
  // The game leg is shorter or longer than the rails; measured land keeps its true place on both.
  const [lon, lat] = pointOnLeg(line, t <= share ? (share ? (t / share) * cut : 0) : cut + ((t - share) / (1 - share)) * (total - cut))
  const wrappedLon = wrapLon180(lon)
  const pt = projectLonLat(wrappedLon, lat)
  return {
    lon: wrappedLon,
    lat,
    x: pt.x,
    y: pt.y
  }
}

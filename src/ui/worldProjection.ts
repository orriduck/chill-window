/** Radius of the equator on the map, in map units. */
const EQUATOR_R = 400
/** The map ends here: the route stays far north of it. */
export const MAP_LAT_MIN = -12

export interface MapPoint2D {
  x: number
  y: number
}

const RAD = Math.PI / 180

/**
 * The world from above the North Pole (stereographic: small shapes keep their true form). The pole is the origin,
 * longitude 0° runs down and 90°E runs right.
 */
export function projectLonLat(lon: number, lat: number): MapPoint2D {
  const r = mapRadius(lat)
  return { x: r * Math.sin(lon * RAD), y: r * Math.cos(lon * RAD) }
}

/** Distance of a latitude from the pole. */
export function mapRadius(lat: number): number {
  return EQUATOR_R * Math.tan(((90 - Math.max(MAP_LAT_MIN, lat)) * RAD) / 2)
}

/** Map units for one degree of latitude. */
export function unitsPerDegree(lat: number): number {
  return ((EQUATOR_R * RAD) / 2) / Math.cos(((90 - Math.max(MAP_LAT_MIN, lat)) * RAD) / 2) ** 2
}

/** The point after the map turns by `turn` degrees, clockwise. A place with the longitude `turn` then has north up. */
export function turned({ x, y }: MapPoint2D, turn: number): MapPoint2D {
  const s = Math.sin(turn * RAD), c = Math.cos(turn * RAD)
  return { x: x * c - y * s, y: x * s + y * c }
}

/**
 * The part of a parallel (radius `r`) within `reach` of a point, as an SVG path; empty where the parallel stays out of reach.
 * A browser draws a circle whole even where nearly all of it is out of view, and close to a short leg that is
 * hundreds of thousands of pixels.
 */
export function parallelNear(r: number, { x, y }: MapPoint2D, reach: number): string {
  const d = Math.hypot(x, y)
  if (Math.abs(d - r) > reach) return ''
  if (reach >= d) return `M${r},0A${r},${r} 0 0 1 ${-r},0A${r},${r} 0 0 1 ${r},0`
  const middle = Math.atan2(x, y), half = Math.asin(reach / d)
  const at = (a: number) => `${r * Math.sin(a)},${r * Math.cos(a)}`
  return `M${at(middle - half)}A${r},${r} 0 0 0 ${at(middle + half)}`
}

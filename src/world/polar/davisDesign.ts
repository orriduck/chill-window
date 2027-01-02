import type { LegSegmentSpec } from '../GlobalRailNetwork'

// Fictional rail levels in metres relative to still water. The border ring replaces four 6 m rings.
export const RINGS_PER_SIDE = 1664
export const HALF_BORE = 12 + 6 * RINGS_PER_SIDE
export const ISLAND_SCALE = 2.5
export const ISLAND = 780 * ISLAND_SCALE
export const VAULT = (390 - 114) * ISLAND_SCALE
export const STATION_CENTRE = -94
export const WEST_DECK = STATION_CENTRE + 102 + 60
export const EAST_DECK = STATION_CENTRE - 108 - 24 * 12
export const MARINE_RAIL = 16.63
export const MOUTH_RAIL = MARINE_RAIL - 25.2
export const WEST_RAIL = 12
export const EAST_RAIL = 26

export function davisStructures(length: number, border: number) {
  const start = border - HALF_BORE - VAULT, end = border + HALF_BORE + VAULT
  // Yard approaches have their own decks. Keep the automatic bridge furniture outside the yards.
  const pad = 5200
  const segments: LegSegmentSpec[] = [
    { kind: 'rail', startM: 0, endM: pad, gorgeCarve: false },
    { kind: 'bridge', startM: pad, endM: start, gorgeCarve: false },
    { kind: 'subsea', startM: start, endM: end, gorgeCarve: false, subseaBoreKm: (end - start) / 1000, bathymetryDepthM: 640 },
    { kind: 'bridge', startM: end, endM: length - pad, gorgeCarve: false },
    { kind: 'rail', startM: length - pad, endM: length, gorgeCarve: false }
  ]
  return {
    segments, viaductRangeInLeg: [pad, start] as [number, number],
    tunnelStyle: 'subsea' as const, tunnelRangeInLeg: [start, end] as [number, number],
    snowShedRangeInLeg: null, levelCrossingLocalS: null
  }
}

export function ease(a: number, b: number, s: number) {
  const t = Math.max(0, Math.min(1, (s - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** The ramp in polar_crossing.py, stretched along the track only to keep its grade at 1.4%. */
export function davisRail(s: number, length: number, border: number): number {
  const d = Math.abs(s - border) - HALF_BORE
  if (d < 0) return MOUTH_RAIL - 72 * ease(0, HALF_BORE, -d)
  if (d < ISLAND) {
    const run = (ISLAND - d) / ISLAND_SCALE
    const fall = run < 60 ? run ** 2 / 120 : run > 720 ? 720 - (780 - run) ** 2 / 120 : run - 30
    return MARINE_RAIL - 0.035 * fall
  }
  const shore = s < border ? WEST_RAIL : EAST_RAIL
  const high = 26
  return shore + (high - shore) * ease(320, 2120, Math.min(s, length - s))
    - (high - MARINE_RAIL) * (1 - ease(ISLAND, ISLAND + 1500, d))
}

// Ease the compass changes into long arcs so the rigid 160 m spans follow the track.
// The two towns differ by 80 degrees of true heading. Leave both platform throats tangent.
function turn(s: number, a: number, b: number, degrees: number) {
  const t = (s - a) / (b - a)
  return t <= 0 || t >= 1 ? 0 : -degrees * Math.PI / 180 * 6 * t * (1 - t) / (b - a)
}

/** Positive curvature bends left. Both islands shift the line 24 m right, with the east kit turned around. */
export function davisBend(s: number, border: number): number {
  const d = Math.abs(s - border) - HALF_BORE
  if (d > ISLAND) {
    return turn(s, 6000, 34000, 90) + turn(s, 34000, 78000, 9)
      + turn(s, 310000, 410000, 5) + turn(s, 430000, 460000, -24)
  }
  if (d >= 0) {
    const k = Math.PI / ISLAND
    return -Math.sign(s - border) * 12 * k * k * Math.cos(k * d)
  }
  // A shallow bend under the shipping lane. The two ends meet the islands on parallel tangents.
  const k = Math.PI / HALF_BORE
  return 60 * k * k * Math.cos(k * (s - border))
}

// WGS84 control chain, geodesic metres rounded after accumulating each span.
// Point 37 of Canada's Enclosure 5 (2004) is the design crossing.
export const DAVIS_WAY = [
  [0, 67.56518, -64.0173261],
  [8000, 67.6369094, -64.0173261],
  [15736, 67.69, -63.9],
  [33667, 67.71, -63.48],
  [275986, 67.3586666667, -57.8725277778],
  [448290, 66.935, -54.05],
  [462147, 66.9327461, -53.7332338],
  [464647, 66.9366488, -53.6769466]
] as const
export const DAVIS_LENGTH = DAVIS_WAY[7][0]
export const DAVIS_BORDER = DAVIS_WAY[4][0]

export function davisLocation(m: number, length: number) {
  // Absorb the route grid rounding in the long straight east of the border.
  const d = m + (DAVIS_LENGTH - length) * ease(DAVIS_BORDER + 20000, 420000, m)
  let i = 1
  while (i < DAVIS_WAY.length - 1 && DAVIS_WAY[i][0] < d) i++
  const [a, lat, lon] = DAVIS_WAY[i - 1], [b, y, x] = DAVIS_WAY[i]
  const u = (d - a) / (b - a)
  return { lat: lat + (y - lat) * u, lon: lon + (x - lon) * u }
}

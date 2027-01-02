import type { LegSegmentSpec } from '../GlobalRailNetwork'
import { DEFAULT_OCEAN_BORE_DIVE_M, planOceanCrossingDive } from '../oceanCrossingPacing'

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
/** Runtime leg length on the 120 m alignment grid (464,692 m). */
export const DAVIS_RUNTIME_LENGTH = 464_692

// Fictional rail levels in metres relative to still water. The border ring replaces four 6 m rings.
export const ISLAND_SCALE = 2.5
export const ISLAND = 780 * ISLAND_SCALE
export const VAULT = (390 - 114) * ISLAND_SCALE
export const BORE_DIVE_M = DEFAULT_OCEAN_BORE_DIVE_M
export const STATION_CENTRE = -94
export const WEST_DECK = STATION_CENTRE + 102 + 60
export const EAST_DECK = STATION_CENTRE - 108 - 24 * 12
export const MARINE_RAIL = 16.63
export const MOUTH_RAIL = MARINE_RAIL - 25.2
export const WEST_RAIL = 12
export const EAST_RAIL = 26

// Early-dive cross-ocean pacing: brief ~10 km scenic coastal approach bridge + artificial island on
// both shores, with the maple-leaf <-> polar-sun border seam fixed at Treaty Point 37 (275,986 m).
export const DAVIS_DIVE_PLAN = planOceanCrossingDive({
  legLengthM: DAVIS_RUNTIME_LENGTH,
  borderLocalS: DAVIS_BORDER,
  islandLengthM: ISLAND,
  vaultLengthM: VAULT,
  ringPitchM: 6,
  borderSpanM: 24,
  approachBridgeM: 10_000,
  minPadM: 5200
})

export const WEST_RINGS = DAVIS_DIVE_PLAN.westRings
export const EAST_RINGS = DAVIS_DIVE_PLAN.eastRings
export const WEST_HALF_BORE = DAVIS_DIVE_PLAN.westHalfBoreM
export const EAST_HALF_BORE = DAVIS_DIVE_PLAN.eastHalfBoreM

/** Half-bore distance (m) from the border mosaic (`borderM`) to the west (`side < 0`) or east (`side > 0`) mouth. */
export function davisHalfBore(side: number): number {
  return side < 0 ? WEST_HALF_BORE : EAST_HALF_BORE
}

/** Number of 6 m lining rings on the west (`side < 0`, maple leaf) or east (`side > 0`, polar sun) side of the border seam. */
export function davisRings(side: number): number {
  return side < 0 ? WEST_RINGS : EAST_RINGS
}

export function davisStructures(length: number, border: number) {
  const start = border - WEST_HALF_BORE - VAULT
  const end = border + EAST_HALF_BORE + VAULT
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

/** The ramp in polar_crossing.py, stretched along the track only to keep its grade at <= 1.4%. */
export function davisRail(s: number, length: number, border: number): number {
  const side = s < border ? -1 : 1
  const halfBore = davisHalfBore(side)
  const d = Math.abs(s - border) - halfBore
  if (d < 0) return MOUTH_RAIL - 72 * ease(0, Math.min(BORE_DIVE_M, halfBore), -d)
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

// Ease the compass changes into long arcs so the rigid spans and rings follow the track.
// The two towns differ by 80 degrees of true heading. Leave both platform throats and both islands tangent.
function turn(s: number, a: number, b: number, degrees: number) {
  const t = (s - a) / (b - a)
  return t <= 0 || t >= 1 ? 0 : -degrees * Math.PI / 180 * 6 * t * (1 - t) / (b - a)
}

/** Positive curvature bends left. Both islands shift the line 24 m right, with the east kit turned around. */
export function davisBend(s: number, border: number): number {
  const side = s < border ? -1 : 1
  const halfBore = davisHalfBore(side)
  const d = Math.abs(s - border) - halfBore
  if (d > ISLAND) {
    return 0
  }
  if (d >= 0) {
    const k = Math.PI / ISLAND
    return -side * 12 * k * k * Math.cos(k * d)
  }
  // Long-radius heading transitions inside the subsea bore (R >= 18 km), clear of both islands and the border mosaic.
  return turn(s, 14_000, 58_000, 90)
    + turn(s, 58_000, 102_000, 9)
    + turn(s, 310_000, 390_000, 5)
    + turn(s, 410_000, 448_000, -24)
}

export function davisLocation(m: number, length: number) {
  // Absorb the route grid rounding in the long straight east of the border.
  const d = m + (DAVIS_LENGTH - length) * ease(DAVIS_BORDER + 20000, 420000, m)
  let i = 1
  while (i < DAVIS_WAY.length - 1 && DAVIS_WAY[i][0] < d) i++
  const [a, lat, lon] = DAVIS_WAY[i - 1], [b, y, x] = DAVIS_WAY[i]
  const u = (d - a) / (b - a)
  return { lat: lat + (y - lat) * u, lon: lon + (x - lon) * u }
}

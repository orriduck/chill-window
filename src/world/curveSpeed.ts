/**
 * How fast a tilting train may take a curve. The curve comes from the track itself, so no line needs a table of limits.
 * Values: R. Persson, "Tilting trains", KTH 2007 (REFERENCES.md, "Tilting train curve speeds").
 */
const RAIL_CENTRES_M = 1.5, GRAVITY = 9.81
const CANT_MM = 150, CANT_DEFICIENCY_MM = 300
/** Most change of cant and of cant deficiency together, in one second. */
const CHANGE_MM_S = 75 + 150
const perMm = GRAVITY / RAIL_CENTRES_M / 1000
export const CURVE_MPS2 = (CANT_MM + CANT_DEFICIENCY_MM) * perMm
export const CURVE_MPS3 = CHANGE_MM_S * perMm

/** Limits in m/s at points `stepM` apart on the line. `chordM` spans the arc that sets the radius. */
export function curveSpeeds(points: readonly { x: number; z: number }[], stepM: number, chordM = 20): Float64Array {
  const k = Math.round(chordM / stepM), n = points.length, bend = new Float64Array(n)
  for (let i = k; i < n - k; i++) {
    const a = points[i - k], b = points[i], c = points[i + k]
    const ax = b.x - a.x, az = b.z - a.z, bx = c.x - b.x, bz = c.z - b.z
    bend[i] = Math.atan2(ax * bz - az * bx, ax * bx + az * bz) / chordM
  }
  return bend.map((v, i) => {
    const change = i < 2 * k || i >= n - 2 * k ? 0 : Math.abs(bend[i + k] - bend[i - k]) / (2 * chordM)
    return Math.min(Math.sqrt(CURVE_MPS2 / Math.max(Math.abs(v), 1e-7)), Math.cbrt(CURVE_MPS3 / Math.max(change, 1e-9)))
  })
}

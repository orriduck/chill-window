import type { Node } from 'three/webgpu'
import { floor, fract } from 'three/tsl'

type Scalar = Node<'float'>

// Integral of a periodic open interval. Differences integrate every crossed
// cell, including negative coordinates and subpixel running-bond courses.
function intervalIntegral(x: Scalar, period: number, start: number, width: number): Scalar {
  const cycle = x.div(period)
  return floor(cycle).mul(width).add(fract(cycle).mul(period).sub(start).clamp(0, width))
}

function intervalCoverage(x: Scalar, footprint: Scalar, period: number, start: number, width: number): Scalar {
  const half = footprint.mul(0.5)
  // Keep the primitive near zero: subtracting integrals of city-scale
  // coordinates loses resolved mortar widths in float32.
  const centre = fract(x.div(period)).mul(period)
  return intervalIntegral(centre.add(half), period, start, width)
    .sub(intervalIntegral(centre.sub(half), period, start, width)).div(footprint).clamp(0, 1)
}

/** Pixel box coverage of 0.24 × 0.08 m running-bond brick faces.
 * Filter the alternating rows separately: floor(row) must never select one
 * horizontal phase for a pixel footprint that crosses both courses.
 * The same coverage drives colour and recess; the existing distance LOD stays.
 */
export function facadeBrickCoverage(u: Scalar, y: Scalar, du: Scalar, dy: Scalar): Scalar {
  const x = u.div(0.24), row = y.div(0.08)
  const wx = du.div(0.24).max(0.0001), wy = dy.div(0.08).max(0.0001)
  const even = intervalCoverage(row, wy, 2, 0.12, 0.88)
  const odd = intervalCoverage(row, wy, 2, 1.12, 0.88)
  const straight = intervalCoverage(x, wx, 1, 0.06, 0.94)
  const shifted = intervalCoverage(x.add(0.5), wx, 1, 0.06, 0.94)
  return even.mul(straight).add(odd.mul(shifted)).clamp(0, 1)
}

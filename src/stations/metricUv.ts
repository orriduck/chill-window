import { abs, dot, max, mix, modelScale, normalLocal, positionLocal, step, vec2 } from 'three/tsl'

/** Local position in metres: quantized station GLBs store positions in [-1, 1] under a 100-230x node scale. */
export const metricLocal = positionLocal.mul(modelScale)

/** Per-metre UV that runs along each wall whatever its heading; floors use x and z. */
export function metricWallUv(perMetreU: number, perMetreV: number) {
  const across = normalLocal.xz
  const tangent = vec2(across.y, across.x.negate()).div(max(across.length(), 1e-3))
  const wall = vec2(dot(metricLocal.xz, tangent), metricLocal.y)
  return mix(wall, metricLocal.xz, step(0.9, abs(normalLocal.y))).mul(vec2(perMetreU, perMetreV))
}

import { Vector3 } from 'three/webgpu'

export type PlanPoint = { s: number; p: Vector3 }

const KNOT_M = 20
const BAND = 4
/** Weight of an even change of curvature against one map point. Larger is straighter. */
const STIFFNESS = 1.5e9
const PASSES = 12
/** The first point is exact, and what is left of its error fades out over this length. */
const JOIN_M = 100

const basis = (t: number): number[] => {
  const u = 1 - t
  return [u * u * u, 3 * t * t * t - 6 * t * t + 4, 3 * u * u * u - 6 * u * u + 4, t * t * t].map(v => v / 6)
}

/**
 * The running line through hand-drawn map points. Rails are straights, arcs and even transitions between them,
 * so the curve changes its curvature as little as the points allow, and stays within `reach(s)` metres of each one.
 * `lead` holds points of the track before the first one, which the line continues without a kink.
 */
export function smoothPlan(points: PlanPoint[], lead: PlanPoint[], reach: (s: number) => number) {
  const first = Math.min(points[0].s, ...lead.map(({ s }) => s)), last = points.at(-1)!.s
  const n = Math.ceil((last - first) / KNOT_M) + 3
  const at = (s: number) => {
    const x = (s - first) / KNOT_M, i = Math.min(n - 4, Math.max(0, Math.floor(x)))
    return { i, b: basis(x - i) }
  }
  const rows = [...lead.map(point => ({ ...point, fixed: true })), ...points.map((point, i) => ({ ...point, fixed: i === 0 }))]
    .map(({ s, p, fixed }) => ({ ...at(s), x: p.x - points[0].p.x, z: p.z - points[0].p.z, fixed, limit: reach(s), weight: fixed ? 1e6 : 1 }))
  const X = new Float64Array(n), Z = new Float64Array(n)
  const stiff = STIFFNESS / KNOT_M ** 5, third = [-1, 3, -3, 1]

  for (let pass = 0; pass < PASSES; pass++) {
    const A = new Float64Array(n * BAND), bx = new Float64Array(n), bz = new Float64Array(n)
    for (let i = 0; i + 3 < n; i++) {
      for (let j = 0; j < 4; j++) for (let k = j; k < 4; k++) A[(i + j) * BAND + k - j] += stiff * third[j] * third[k]
    }
    for (const { i, b, x, z, weight } of rows) {
      for (let j = 0; j < 4; j++) {
        bx[i + j] += weight * b[j] * x
        bz[i + j] += weight * b[j] * z
        for (let k = j; k < 4; k++) A[(i + j) * BAND + k - j] += weight * b[j] * b[k]
      }
    }
    for (let i = 0; i < n; i++) {
      const d = A[i * BAND]
      for (let j = 1; j < BAND && i + j < n; j++) {
        const f = A[i * BAND + j] / d
        for (let k = j; k < BAND; k++) A[(i + j) * BAND + k - j] -= f * A[i * BAND + k]
        bx[i + j] -= f * bx[i]
        bz[i + j] -= f * bz[i]
      }
    }
    for (let i = n - 1; i >= 0; i--) {
      let x = bx[i], z = bz[i]
      for (let j = 1; j < BAND && i + j < n; j++) {
        x -= A[i * BAND + j] * X[i + j]
        z -= A[i * BAND + j] * Z[i + j]
      }
      X[i] = x / A[i * BAND]
      Z[i] = z / A[i * BAND]
    }
    let done = true
    for (const row of rows) {
      if (row.fixed) continue
      let x = -row.x, z = -row.z
      for (let j = 0; j < 4; j++) { x += row.b[j] * X[row.i + j]; z += row.b[j] * Z[row.i + j] }
      const off = Math.hypot(x, z) / row.limit
      if (off > 0.95) { row.weight *= Math.min(100, (off / 0.85) ** 2.5); done &&= off < 1 }
    }
    if (done) break
  }

  const { x, y, z } = points[0].p, start = points[0].s, gap = new Vector3()
  const line = (s: number): Vector3 => {
    const { i, b } = at(s), out = new Vector3(x, y, z)
    for (let j = 0; j < 4; j++) { out.x += b[j] * X[i + j]; out.z += b[j] * Z[i + j] }
    const t = Math.min(1, Math.max(0, (s - start) / JOIN_M))
    return out.addScaledVector(gap, (1 - t) ** 2 * (1 + 2 * t))
  }
  const drawn = line(start)
  gap.copy(points[0].p).sub(drawn)
  return line
}

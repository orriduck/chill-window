/** Texels of the map; it covers `YARD_MAP_N * YARD_MAP_CELL_M` metres around the kit, along the world axes. */
export const YARD_MAP_N = 2048
export const YARD_MAP_CELL_M = 5
/** Two tracks nearer than this have railway ground between them. */
const BETWEEN_M = 18
/** The cess outside the last track. */
const CESS_M = 5.5
/** The stored value runs from -VALUE_M to VALUE_M metres: positive inside the railway ground. */
export const YARD_VALUE_M = 16
const OPPOSITE = -0.3

/** Railway ground around tracks: how far each texel lies inside it, in metres. `tracks` are x, z polylines; NaN lifts the pen. */
export function* yardGroundMap(tracks: readonly Float64Array[]): Generator<void, Uint8Array<ArrayBuffer>, void> {
  const n = YARD_MAP_N, half = (n * YARD_MAP_CELL_M) / 2
  const near = new Float32Array(n * n).fill(Infinity), nx = new Float32Array(n * n), nz = new Float32Array(n * n), far = new Float32Array(n * n).fill(Infinity)
  for (const pass of [0, 1]) for (const [t, path] of tracks.entries()) {
    if (t % 40 === 0) yield
    for (let k = 0; k + 3 < path.length; k += 2) {
      const x0 = path[k] + half, z0 = path[k + 1] + half, dx = path[k + 2] - path[k], dz = path[k + 3] - path[k + 1], d2 = dx * dx + dz * dz
      if (!(d2 > 1e-6)) continue
      const at = (v: number) => Math.min(n - 1, Math.max(0, Math.floor(v / YARD_MAP_CELL_M)))
      const i1 = at(Math.max(x0, x0 + dx) + BETWEEN_M), j1 = at(Math.max(z0, z0 + dz) + BETWEEN_M)
      for (let j = at(Math.min(z0, z0 + dz) - BETWEEN_M); j <= j1; j++) for (let i = at(Math.min(x0, x0 + dx) - BETWEEN_M); i <= i1; i++) {
        const px = (i + 0.5) * YARD_MAP_CELL_M - x0, pz = (j + 0.5) * YARD_MAP_CELL_M - z0, s = Math.min(1, Math.max(0, (px * dx + pz * dz) / d2))
        const vx = dx * s - px, vz = dz * s - pz, d = Math.hypot(vx, vz), o = j * n + i
        if (pass === 0) {
          if (d < near[o]) { near[o] = d; nx[o] = vx; nz[o] = vz }
        } else if (d < far[o] && vx * nx[o] + vz * nz[o] < OPPOSITE * d * near[o]) far[o] = d
      }
    }
  }
  yield
  const map = new Uint8Array(n * n)
  for (let o = 0; o < map.length; o++) if (near[o] < Infinity) {
    const v = Math.max(CESS_M - near[o], BETWEEN_M - near[o] - far[o])
    map[o] = Math.round((Math.min(1, Math.max(-1, v / YARD_VALUE_M)) * 0.5 + 0.5) * 255)
  }
  return map
}

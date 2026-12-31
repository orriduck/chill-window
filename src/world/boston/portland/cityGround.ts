import map from './cityGround.json'

const { cell, x0, z0, cols, rows } = map
const paved = Uint8Array.from(atob(map.paved), c => c.charCodeAt(0))
const bit = (c: number, r: number): number => {
  if (c < 0 || r < 0 || c >= cols || r >= rows) return 0
  const i = r * cols + c
  return paved[i >> 3] >> (7 - (i & 7)) & 1
}
/** Whether the city map holds this place. */
export const cityMapped = (x: number, z: number): boolean => x >= x0 && z >= z0 && x < x0 + cols * cell && z < z0 + rows * cell

const spline = (u: number): readonly number[] => [(1 - u) ** 3 / 6, (3 * u ** 3 - 6 * u * u + 4) / 6, (-3 * u ** 3 + 3 * u * u + 3 * u + 1) / 6, u ** 3 / 6]

/** Whether the city around the two lines out of Boston is paved at a place of the survey. Parks, lawns, banks and water are not. */
export const cityPaved = (x: number, z: number): boolean => bit(Math.floor((x - x0) / cell), Math.floor((z - z0) / cell)) === 1

/** The same, 0 to 1, without the steps of the cells: 0.5 runs smoothly along the edge of a lawn. */
export function cityPavedShare(x: number, z: number): number {
  const u = (x - x0) / cell - 0.5, v = (z - z0) / cell - 0.5, c = Math.floor(u), r = Math.floor(v)
  const [across, down] = [spline(u - c), spline(v - r)]
  let share = 0
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) share += across[i] * down[j] * bit(c + i - 1, r + j - 1)
  return share
}

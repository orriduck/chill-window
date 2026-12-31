import map from './cityGround.json'

const { cell, x0, z0, cols, rows } = map
const paved = Uint8Array.from(atob(map.paved), c => c.charCodeAt(0))

/** Whether the city around the two lines out of Boston is paved at a place of the survey. Parks, lawns, banks and water are not. */
export function cityPaved(x: number, z: number): boolean {
  const c = Math.floor((x - x0) / cell), r = Math.floor((z - z0) / cell)
  if (c < 0 || r < 0 || c >= cols || r >= rows) return false
  const bit = r * cols + c
  return (paved[bit >> 3] & (128 >> (bit & 7))) !== 0
}

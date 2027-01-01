import { SURF_GLASS, SURF_PLAIN, SURF_ROOF, SURF_WALL, cap, capDown, pick, rgb, wallSurf, walls, type Acc } from './StationKitGeometry'
import { photo } from './townLooks'

/** [metres from the start of the leg, foot and top over the street in decimetres, colour, surface class, outline as steps in decimetres, building]. */
export type CityHouseRow = readonly [at: number, low: number, high: number, tone: number, surf: number, outline: readonly number[], building: number]
/** One part of a building: a straight block over its real outline, in world x and z. */
export interface CityHouse { past: number; low: number; high: number; tone: number; surf: number; xs: number[]; zs: number[]; building: number }

const FOOT_M = 1.6, ROOFS = photo(0x8c8a85, 0xa3a19b, 0x7d7b77, 0x969590), HOUSES_PER_CLOCK_CHECK = 8, OUTLINE_REACH_M = 250
/** The wall styles have windows of a storey, so a lower wall stays plain. */
const WINDOWS_FROM_M = 4

export function decodeCityHouses(rows: readonly CityHouseRow[], pastOf: (d: number) => number): CityHouse[] {
  return rows.map(([at, low, high, tone, surf, steps, building]) => {
    const xs: number[] = [], zs: number[] = []
    let x = 0, z = 0
    for (let i = 0; i < steps.length; i += 2) { xs.push((x += steps[i]) / 10); zs.push((z += steps[i + 1]) / 10) }
    return { past: pastOf(at), low: low / 10, high: high / 10, tone: photo(tone)[0], surf, xs, zs, building }
  })
}

/** Is there an outlined building on the ground under this place? */
export function underOutline(houses: readonly CityHouse[]): (past: number, x: number, z: number) => boolean {
  const cells = new Map<number, CityHouse[]>(), cell = (past: number) => Math.floor(past / OUTLINE_REACH_M)
  for (const h of houses) if (h.low === 0) cells.set(cell(h.past), [...cells.get(cell(h.past)) ?? [], h])
  const covers = ({ xs, zs }: CityHouse, x: number, z: number) => xs.reduce((odd, ax, i) => {
    const j = (i + 1) % xs.length
    return zs[i] > z !== zs[j] > z && x < ax + (xs[j] - ax) * (z - zs[i]) / (zs[j] - zs[i]) ? !odd : odd
  }, false)
  return (past, x, z) => [-1, 0, 1].some(k => cells.get(cell(past) + k)?.some(h => covers(h, x, z)))
}

/** Large city buildings in their real outlines, part by part. Parts of one building stand on one street level. */
export function* layCityHouses(acc: Acc, houses: readonly CityHouse[], ground: (x: number, z: number) => number, anchor: { x: number; y: number; z: number }): Generator<void, void, void> {
  const levels = new Map<number, number[]>()
  for (const { building, xs, zs } of houses) levels.set(building, [...levels.get(building) ?? [], ...xs.map((x, j) => ground(x, zs[j])).filter(Number.isFinite)])
  for (const ys of levels.values()) ys.sort((a, b) => a - b)
  for (const [i, { low, high, tone, surf, xs, zs, building }] of houses.entries()) {
    if (i % HOUSES_PER_CLOCK_CHECK === 0) yield
    const ys = levels.get(building)!
    if (!ys.length) continue
    const street = ys[ys.length >> 1] - anchor.y, x = xs.map((v) => v - anchor.x), z = zs.map((v) => v - anchor.z), seed = Math.round(xs[0] * 3 + zs[0] * 7)
    const foot = low > 0 ? street + low : ys[0] - anchor.y - FOOT_M, top = street + high
    walls(acc, x, z, foot, () => top, rgb(tone), surf === SURF_GLASS ? SURF_GLASS : surf === SURF_WALL && high - low > WINDOWS_FROM_M ? wallSurf(seed) : SURF_PLAIN, low > 0 ? foot : street)
    cap(acc, x, z, top, rgb(surf === SURF_PLAIN ? tone : pick(ROOFS, seed)), surf === SURF_PLAIN ? SURF_PLAIN : SURF_ROOF)
    if (low > 0) capDown(acc, x, z, foot, rgb(tone), SURF_PLAIN)
  }
}

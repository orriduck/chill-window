import type { StationKitData } from './StationKitGeometry'

/** Free ground between a wall and the trunk of a forest tree. */
export const TREE_HOUSE_CLEAR_M = 3
/** Street and park trees stand at their mapped place: only one inside a house or against its wall goes. */
export const MAPPED_TREE_HOUSE_CLEAR_M = 1

const CELL_M = 32
const cellKey = (i: number, j: number) => (i + 32_768) * 65_536 + (j + 32_768)

/** House outlines in one flat frame, in cells that also hold the ground within `reachM` of a wall. */
export class HouseFootprints {
  private readonly cells = new Map<number, number[][]>()
  constructor(private readonly reachM = TREE_HOUSE_CLEAR_M) {}

  /** `ring` is x0, y0, x1, y1, ... in metres. */
  add(ring: number[]): void {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
    for (let i = 0; i < ring.length; i += 2) {
      x0 = Math.min(x0, ring[i]); x1 = Math.max(x1, ring[i])
      y0 = Math.min(y0, ring[i + 1]); y1 = Math.max(y1, ring[i + 1])
    }
    const r = this.reachM
    for (let i = Math.floor((x0 - r) / CELL_M); i <= Math.floor((x1 + r) / CELL_M); i++) {
      for (let j = Math.floor((y0 - r) / CELL_M); j <= Math.floor((y1 + r) / CELL_M); j++) {
        const key = cellKey(i, j), list = this.cells.get(key)
        if (list) list.push(ring)
        else this.cells.set(key, [ring])
      }
    }
  }

  /** Whether a point stands in a house or less than `marginM` (up to `reachM`) from its wall. */
  near(x: number, y: number, marginM: number): boolean {
    const list = this.cells.get(cellKey(Math.floor(x / CELL_M), Math.floor(y / CELL_M)))
    return list !== undefined && list.some((ring) => nearRing(ring, x, y, marginM))
  }
}

function nearRing(ring: number[], x: number, y: number, marginM: number): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const ax = ring[j], ay = ring[j + 1], bx = ring[i], by = ring[i + 1], ex = bx - ax, ey = by - ay
    if (ay > y !== by > y && x < ax + (ex * (y - ay)) / ey) inside = !inside
    const t = Math.min(1, Math.max(0, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1)))
    if (Math.hypot(ax + ex * t - x, ay + ey * t - y) < marginM) return true
  }
  return inside
}

/** Half width of the sleepers of a kit track. */
const TRACK_HALF_M = 1.3

/** Outlines of the buildings that a kit draws one by one and of its tracks, in metres along and left of the stop. */
export function kitFootprints(kit: Pick<StationKitData, 'a' | 'b' | 'e' | 'station'> & Partial<Pick<StationKitData, 'rails'>>): HouseFootprints {
  const out = new HouseFootprints()
  const add = (row: number[], from: number, scale: number) => { if (row.length - from >= 6) out.add(row.slice(from).map((v) => v * scale)) }
  for (const row of kit.a ?? []) add(row, 5, 0.1)
  for (const rows of [kit.b, kit.e]) for (const row of rows ?? []) add(row, 1, 1)
  if (kit.station) add(kit.station.pts, 0, 0.1)
  for (const flat of kit.rails ?? []) {
    for (let k = 0; k + 3 < flat.length; k += 2) {
      const [a0, l0, a1, l1] = flat.slice(k, k + 4).map((v) => v / 10), len = Math.hypot(a1 - a0, l1 - l0)
      if (!len) continue
      const da = (-(l1 - l0) / len) * TRACK_HALF_M, dl = ((a1 - a0) / len) * TRACK_HALF_M
      out.add([a0 + da, l0 + dl, a1 + da, l1 + dl, a1 - da, l1 - dl, a0 - da, l0 - dl])
    }
  }
  return out
}

/** Houses beside a measured open line around a stretch of the route, in world x and z; null away from one. */
export type LegHouses = (fromS: number, toS: number) => HouseFootprints | null

let legHouses: LegHouses | null = null
let legGround: LegHouses | null = null
let legVersion = 0

/** `ground` holds everything that grass must not grow through. With it, the ground around a stop gets grass. */
export function setLegHouses(next: LegHouses | null, ground: LegHouses | null = null): void {
  if (next === legHouses && ground === legGround) return
  legHouses = next
  legGround = ground
  legVersion++
}

export const legHousesVersion = (): number => legVersion
export const legGroundNear = (fromS: number, toS: number): HouseFootprints | null => legGround?.(fromS, toS) ?? null
export const legHousesNear = (fromS: number, toS: number): HouseFootprints | null => legHouses?.(fromS, toS) ?? null

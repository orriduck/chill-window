import type { StationKitData } from './StationKitGeometry'

/** Free ground between a wall and the trunk of a forest tree. */
export const TREE_HOUSE_CLEAR_M = 3
/** Street and park trees stand at their mapped place: only one inside a house or against its wall goes. */
export const MAPPED_TREE_HOUSE_CLEAR_M = 1
/** The natural bank beside the drawn water of a line. */
export const BANK_REACH_M = 8

const CELL_M = 32
const TOWN_CELL_M = 60
const cellKey = (i: number, j: number) => (i + 32_768) * 65_536 + (j + 32_768)

/** House outlines in one flat frame, in cells that also hold the ground within `reachM` of a wall. */
export class HouseFootprints {
  private readonly cells = new Map<number, number[][]>()
  private readonly built = new Map<number, number>()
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

  /** Counts a house as part of a town. */
  addTown(ring: number[], areaM2: number): void {
    this.add(ring)
    const key = cellKey(Math.floor(ring[0] / TOWN_CELL_M), Math.floor(ring[1] / TOWN_CELL_M))
    this.built.set(key, (this.built.get(key) ?? 0) + areaM2 / TOWN_CELL_M ** 2)
  }

  /** Share of the ground around a point that lies under the houses of a town. */
  cover(x: number, y: number): number {
    const i = Math.floor(x / TOWN_CELL_M - 0.5), j = Math.floor(y / TOWN_CELL_M - 0.5)
    return [[0, 0], [1, 0], [0, 1], [1, 1]].reduce((sum, [a, b]) => sum + (this.built.get(cellKey(i + a, j + b)) ?? 0), 0) / 4
  }

  /** Whether a point stands in a house or less than `marginM` (up to `reachM`) from its wall. */
  near(x: number, y: number, marginM: number): boolean {
    const list = this.cells.get(cellKey(Math.floor(x / CELL_M), Math.floor(y / CELL_M)))
    return list !== undefined && list.some((ring) => nearRing(ring, x, y, marginM))
  }

  /** Metres from a point to the nearest edge: positive inside, negative outside, `-Infinity` beyond `reachM`. */
  depth(x: number, y: number): number {
    const list = this.cells.get(cellKey(Math.floor(x / CELL_M), Math.floor(y / CELL_M)))
    if (!list) return -Infinity
    const best = Math.max(...list.map((ring) => (nearRing(ring, x, y, 0) ? 1 : -1) * edgeDistance(ring, x, y)))
    return best < -this.reachM ? -Infinity : best
  }
}

function edgeDistance(ring: number[], x: number, y: number): number {
  let best = Infinity
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const ax = ring[j], ay = ring[j + 1], ex = ring[i] - ax, ey = ring[i + 1] - ay
    const t = Math.min(1, Math.max(0, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1)))
    best = Math.min(best, Math.hypot(ax + ex * t - x, ay + ey * t - y))
  }
  return best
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
export type Outlines = Pick<HouseFootprints, 'near'> & Partial<Pick<HouseFootprints, 'cover'>>
export type LegHouses = (fromS: number, toS: number) => Outlines | null

/** The houses beside the open line, those of its second leg, the beds at its switch, and those of the stops of a line that brings its own. */
type Layer = 'line' | 'fork' | 'switch' | 'stops'
type Outline = { houses: LegHouses | null; ground: LegHouses | null }
const empty = (): Outline => ({ houses: null, ground: null })
const layers: Record<Layer, Outline> = { line: empty(), fork: empty(), switch: empty(), stops: empty() }
let legVersion = 0

/** `ground` holds everything that grass must not grow through. With it, the ground around a stop gets grass. */
export function setLegHouses(next: LegHouses | null, ground: LegHouses | null = null, layer: Layer = 'line'): void {
  const own = layers[layer]
  if (next === own.houses && ground === own.ground) return
  own.houses = next
  own.ground = ground
  legVersion++
}

function near(part: 'houses' | 'ground', fromS: number, toS: number): Outlines | null {
  const all = Object.values(layers).flatMap((own) => own[part]?.(fromS, toS) ?? [])
  if (all.length < 2) return all[0] ?? null
  return { near: (x, y, m) => all.some((o) => o.near(x, y, m)), cover: (x, y) => Math.max(...all.map((o) => o.cover?.(x, y) ?? 0)) }
}

/** What a stop with its own ground keeps free of grass. */
export const stopGroundNear = (fromS: number, toS: number): Outlines | null => layers.stops.ground?.(fromS, toS) ?? null

export const legHousesVersion = (): number => legVersion
export const legGroundNear = (fromS: number, toS: number): Outlines | null => near('ground', fromS, toS)
export const legHousesNear = (fromS: number, toS: number): Outlines | null => near('houses', fromS, toS)

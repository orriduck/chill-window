import { EU_HOUSES, type EuHouseId, type EuHouseSlot, type EuPartId } from './euHouseMatch'
import type { EuHousePaint } from './euHouseKit'
import { photo } from './townLooks'

const CAR_PAINT = photo(0xc9ccce, 0xe6e6e2, 0x2f3338, 0x5d6468, 0x24364f, 0x7a1f1f, 0x8e9498)
const LARGEST_M2 = 340
/** Length of a piece of hedge or fence, and how far the edge of the plot lies from the walls. */
const STEP_M = 2.5
const PLOT_M = { front: 6, side: 4.5 }
const MAX_FALL_M = 0.7
/** The things of two plots keep this far apart. */
const CELL_M = 1.6

const hash = (n: number): number => {
  const x = Math.sin(n * 41.3 + 9.17) * 43758.5453
  return x - Math.floor(x)
}

export interface YardGround {
  /** Whether no house, street or bed lies nearer than `marginM`. */
  free(x: number, z: number, marginM: number): boolean
  height(x: number, z: number): number | null
}

/** The yard of a small house: a hedge or a fence round the plot, a parked car, a shed and firewood. Each thing stands on its own ground. */
export function yardOf(house: EuHouseSlot, alpine: boolean, ground: YardGround, taken: Set<string>): (EuHouseSlot & EuHousePaint)[] {
  const [w, d] = EU_HOUSES[house.id as EuHouseId] ?? [99, 99], hu = (w * house.sx) / 2, hv = (d * house.sz) / 2
  if (4 * hu * hv > LARGEST_M2 || house.id.startsWith('barn') || house.id.startsWith('hall') || house.id === 'garage' || house.id.startsWith('city') || house.id === 'flat-shop') return []
  const cos = Math.cos(house.turn), sin = Math.sin(house.turn), out: (EuHouseSlot & EuHousePaint)[] = [], mine: string[] = []
  const world = (u: number, v: number) => ({ x: house.x + u * cos + v * sin, z: house.z - u * sin + v * cos })
  const put = (id: EuPartId, u: number, v: number, turn: number, half: number, marginM: number, seed: number) => {
    const p = world(u, v), cell = `${Math.round(p.x / CELL_M)},${Math.round(p.z / CELL_M)}`
    if (taken.has(cell) || !ground.free(p.x, p.z, marginM)) return
    const a = world(u + Math.cos(turn) * half, v - Math.sin(turn) * half), b = world(u - Math.cos(turn) * half, v + Math.sin(turn) * half)
    const ya = ground.height(a.x, a.z), yb = ground.height(b.x, b.z)
    if (ya === null || yb === null || Math.abs(ya - yb) > MAX_FALL_M) return
    mine.push(cell)
    out.push({ ...p, id, y: Math.min(ya, yb), turn: house.turn + turn, sx: 1, sy: 1, sz: 1, seed, roofKind: 2, wall: CAR_PAINT[Math.floor(hash(seed + 0.7) * CAR_PAINT.length)], roof: house.id.startsWith('swiss') ? 0x3a1a12 : 0x1f1c1a })
  }
  const s = house.seed
  if (hash(s + 0.1) < 0.6) put('yard-car', hu * 0.5 - 1, hv + 3.4, 0, 2.6, 1.7, s)
  if (hash(s + 0.2) < 0.35) put('yard-shed', -hu + 1.2, -hv - 2.9, 0, 1.5, 1.7, s)
  if (alpine && hash(s + 0.3) < 0.5) put('yard-wood', hu - 2.1, -hv - 0.5, Math.PI, 1.5, 0.05, s)
  const kind = hash(s + 0.4), edge = kind < 0.42 ? 'yard-hedge' : kind < 0.72 ? 'yard-fence' : null
  if (edge) {
    const u0 = -hu - PLOT_M.side, u1 = hu + PLOT_M.front, v0 = -hv - PLOT_M.side - 0.5, v1 = hv + PLOT_M.side + 1.2
    const run = (from: number, to: number, piece: (at: number) => void) => {
      const n = Math.floor((to - from) / STEP_M)
      for (let k = 0; k < n; k++) piece(from + ((to - from) * (k + 0.5)) / n)
    }
    run(u0, u1, (u) => put(edge, u, v0, Math.PI, 1.2, 0.8, s))
    // The way to the door and to the car stays open.
    run(u0, u1, (u) => { if (Math.abs(u) > 1.6 && Math.abs(u - hu * 0.5 + 1) > 4) put(edge, u, v1, 0, 1.2, 0.8, s) })
    run(v0, v1, (v) => { put(edge, u0, v, -Math.PI / 2, 1.2, 0.8, s); put(edge, u1, v, Math.PI / 2, 1.2, 0.8, s) })
  }
  for (const cell of mine) taken.add(cell)
  return out
}

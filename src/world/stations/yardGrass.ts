import type { StationKitData } from './StationKitGeometry'

const LAND = 1
const RAIL_CELL_M = 16
/** Distance from a track centre: the foot of its ballast, and where grass stands at full height. */
const TRACK_CLEAR_M = 2.7
const TRACK_FULL_M = 4.4

export interface YardGrass {
  /** True when grass may stand in or next to the 4 m cell. */
  near(along: number, left: number): boolean
  /** Share of full grass, 0 on ballast that carries a track. `noise` in 0..1 gathers the weeds of the yard in patches. */
  at(along: number, left: number, noise: number): number
}

const ease = (e0: number, e1: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

/** Reads the grass cells that tools/station-packs/yardGrass.mjs wrote into the pack kit. `tracks` are the drawn ones, as [along, left] in metres. */
export function yardGrassOf(kit: Pick<StationKitData, 'grass'>, tracks: Iterable<readonly (readonly [number, number])[]>): YardGrass | undefined {
  const grass = kit.grass
  if (!grass) return undefined
  const rows = new Map<number, { j0: number; codes: Uint8Array }>()
  for (const [i, j0, ...runs] of grass.rows) {
    let n = 0
    for (let k = 1; k < runs.length; k += 2) n += runs[k]
    const codes = new Uint8Array(n)
    let at = 0
    for (let k = 0; k < runs.length; k += 2) codes.fill(runs[k], at, (at += runs[k + 1]))
    rows.set(i, { j0, codes })
  }
  const code = (i: number, j: number): number => {
    const row = rows.get(i)
    return row ? row.codes[j - row.j0] ?? 0 : 0
  }

  const key = (i: number, j: number) => (i + 4096) * 8192 + (j + 4096)
  const segments = new Map<number, number[]>()
  for (const track of tracks) {
    for (let k = 0; k + 1 < track.length; k++) {
      const [[a0, l0], [a1, l1]] = [track[k], track[k + 1]]
      const n = Math.max(1, Math.ceil(Math.hypot(a1 - a0, l1 - l0) / RAIL_CELL_M))
      for (let s = 0; s < n; s++) {
        const p = [a0 + ((a1 - a0) * s) / n, l0 + ((l1 - l0) * s) / n, a0 + ((a1 - a0) * (s + 1)) / n, l0 + ((l1 - l0) * (s + 1)) / n]
        const i1 = Math.floor((Math.max(p[0], p[2]) + TRACK_FULL_M) / RAIL_CELL_M), j1 = Math.floor((Math.max(p[1], p[3]) + TRACK_FULL_M) / RAIL_CELL_M)
        for (let i = Math.floor((Math.min(p[0], p[2]) - TRACK_FULL_M) / RAIL_CELL_M); i <= i1; i++)
          for (let j = Math.floor((Math.min(p[1], p[3]) - TRACK_FULL_M) / RAIL_CELL_M); j <= j1; j++) {
            const list = segments.get(key(i, j))
            if (list) list.push(...p)
            else segments.set(key(i, j), [...p])
          }
      }
    }
  }
  const trackDist = (a: number, l: number): number => {
    const list = segments.get(key(Math.floor(a / RAIL_CELL_M), Math.floor(l / RAIL_CELL_M)))
    if (!list) return Infinity
    let best = Infinity
    for (let k = 0; k < list.length; k += 4) {
      const da = list[k + 2] - list[k], dl = list[k + 3] - list[k + 1]
      const t = Math.max(0, Math.min(1, ((a - list[k]) * da + (l - list[k + 1]) * dl) / (da * da + dl * dl || 1)))
      const x = a - list[k] - da * t, y = l - list[k + 1] - dl * t
      best = Math.min(best, x * x + y * y)
    }
    return Math.sqrt(best)
  }

  return {
    near(a, l) {
      const i = Math.floor(a / grass.cellM), j = Math.floor(l / grass.cellM)
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) if (code(i + di, j + dj)) return true
      return false
    },
    at(a, l, noise) {
      const c = code(Math.floor(a / grass.cellM), Math.floor(l / grass.cellM))
      if (!c) return 0
      const clear = ease(TRACK_CLEAR_M, TRACK_FULL_M, trackDist(a, l))
      return c === LAND ? clear : clear * ease(0.42, 0.54, noise)
    }
  }
}

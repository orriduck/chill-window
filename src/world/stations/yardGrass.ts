import { TrackLines } from '../trackClearance'
import type { StationKitData } from './StationKitGeometry'

const LAND = 1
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

  const lines = new TrackLines(tracks, TRACK_FULL_M)

  return {
    near(a, l) {
      const i = Math.floor(a / grass.cellM), j = Math.floor(l / grass.cellM)
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) if (code(i + di, j + dj)) return true
      return false
    },
    at(a, l, noise) {
      const c = code(Math.floor(a / grass.cellM), Math.floor(l / grass.cellM))
      if (!c) return 0
      const clear = ease(TRACK_CLEAR_M, TRACK_FULL_M, lines.distance(a, l))
      return c === LAND ? clear : clear * ease(0.42, 0.54, noise)
    }
  }
}

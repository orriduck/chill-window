/**
 * Surveyed land of a road interchange beside the line: cuttings, banks and mounds (tools/station-refs/roadlevels.py).
 * The pack carries it as a baked mesh. The land of the open country is far coarser, so it goes down below that mesh here.
 */
export interface LevelsMeta {
  along0: number
  left0: number
  cellM: number
  rows: number
  columns: number
}

export interface LevelGround extends LevelsMeta {
  /** Decimetres over the rail of the stop, `NO_LEVEL` outside. */
  h: Int8Array
  under: Int8Array
}

const NO_LEVEL = 127
/** The land mesh has rows up to 32 m apart. */
const UNDER_REACH_M = 40
const UNDER_MIN_DM = 4
/** The bed of the line stays as it is: metres to each side, then the distance over which the land gives way. */
const BED_M = 7
const BED_FADE_M = 4

export function makeLevelGround(meta: LevelsMeta, h: Int8Array): LevelGround {
  const { rows, columns, cellM } = meta
  let low = Int8Array.from(h), allowed = Uint8Array.from(h, (v) => (v === NO_LEVEL ? 0 : 1))
  for (let pass = Math.round(UNDER_REACH_M / cellM); pass > 0; pass--) {
    const next = Int8Array.from(low), inner = new Uint8Array(allowed.length)
    for (let i = 1; i + 1 < rows; i++) for (let j = 1; j + 1 < columns; j++) {
      const at = i * columns + j
      if (!allowed[at]) continue
      let min = low[at], all = 1
      for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) {
        min = Math.min(min, low[at + u * columns + v])
        all &= allowed[at + u * columns + v]
      }
      next[at] = min
      inner[at] = all
    }
    low = next
    allowed = inner
  }
  return { ...meta, h, under: low.map((v) => (v === NO_LEVEL ? v : Math.max(-126, v - UNDER_MIN_DM))) }
}

function sample(g: LevelGround, grid: Int8Array, along: number, left: number): number | null {
  const u = (along - g.along0) / g.cellM, v = (left - g.left0) / g.cellM, i = Math.floor(u), j = Math.floor(v)
  if (i < 0 || j < 0 || i + 1 >= g.rows || j + 1 >= g.columns) return null
  const at = i * g.columns + j, a = grid[at], b = grid[at + 1], c = grid[at + g.columns], d = grid[at + g.columns + 1]
  if (a === NO_LEVEL || b === NO_LEVEL || c === NO_LEVEL || d === NO_LEVEL) return null
  const f = u - i, t = v - j
  return ((a * (1 - t) + b * t) * (1 - f) + (c * (1 - t) + d * t) * f) / 10
}

/** Height of the surveyed land over the rail of the stop, null outside the survey. */
export const levelAt = (g: LevelGround, along: number, left: number): number | null => sample(g, g.h, along, left)

/** Highest land that stays below the baked mesh. `y` is over the rail of the stop. */
export function underLevels(g: LevelGround, y: number, along: number, left: number, lateralM: number): number {
  const low = sample(g, g.under, along, left)
  if (low === null || low >= y) return y
  return y + (low - y) * Math.min(1, Math.max(0, (Math.abs(lateralM) - BED_M) / BED_FADE_M))
}

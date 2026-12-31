import survey from './westLand.json'
import { TERRAIN_LATERAL_OFFSETS } from '../../terrainColumns'

type Edge = readonly [off: number, foot: number, top: number] | 0
const { from, step, offsets, ground } = survey
const cut = survey.cut as unknown as Record<'-1' | '1', Edge[]>
export const WEST_LAND_M = from
const end = from + (ground.length - 1) * step
/** The survey takes over from the kit of Boston South in one row, which is open over the tracks, and gives way to the yard at Allston and to the far land. */
const START_FADE_M = 6, END_FADE_M = 150, SIDE_FADE_M = 90
const reach = offsets.at(-1)!
/** The last column in front of a wall and the first one behind it. */
const FOOT_M = 0.1, TOP_M = 0.4

/** Share of the survey in the land `d` metres from Boston South. */
export const westLandShare = (d: number, lateralM: number) =>
  Math.max(0, Math.min(1, (d - from) / START_FADE_M, (end - d) / END_FADE_M, (reach - Math.abs(lateralM)) / SIDE_FADE_M))

const edgeAt = (row: number, side: number): Edge => cut[side < 0 ? '-1' : '1'][row] ?? 0

/** The land in one row. A wall parts it: no slope runs from its foot to its top. */
function across(row: number, lateralM: number): number {
  const edge = edgeAt(row, lateralM), over = Math.abs(lateralM)
  let hi = 1
  while (hi < offsets.length - 1 && offsets[hi] < lateralM) hi++
  let lo = hi - 1
  if (edge && edge[0] > Math.min(Math.abs(offsets[lo]), Math.abs(offsets[hi])) && edge[0] < Math.max(Math.abs(offsets[lo]), Math.abs(offsets[hi]))) {
    const outer = lateralM < 0 ? lo : hi, inner = lateralM < 0 ? hi : lo
    lo = hi = over < edge[0] ? inner : outer
  }
  const u = lo === hi ? 0 : Math.min(1, Math.max(0, (lateralM - offsets[lo]) / (offsets[hi] - offsets[lo])))
  return (ground[row][lo] + (ground[row][hi] - ground[row][lo]) * u) / 10
}

/** Height of the real land over the rail beside it. */
export function westLand(d: number, lateralM: number): number {
  const at = Math.min(ground.length - 1.001, Math.max(0, (d - from) / step)), row = Math.floor(at), u = at - row
  const a = across(row, lateralM)
  return u < 1e-6 ? a : a + (across(row + 1, lateralM) - a) * u
}

/** Whether a box at `lateralM`, `halfM` wide to each side, stands on the roadway or the tracks of the cut. */
export function onCutFloor(d: number, lateralM: number, halfM: number): boolean {
  const edge = survey.clear[lateralM < 0 ? '-1' : '1'][Math.round((d - from) / step)] ?? 0
  return edge > 0 && Math.abs(lateralM) - halfM < edge
}

const rows = new Map<number, readonly number[]>()
/** The columns of the terrain mesh in the row at `d`. At a wall two of them stand on its foot and its top. */
export function westColumns(d: number): readonly number[] {
  const row = Math.round((d - from) / step)
  if (row < 0 || row >= ground.length || (!edgeAt(row, -1) && !edgeAt(row, 1))) return TERRAIN_LATERAL_OFFSETS
  let columns = rows.get(row)
  if (!columns) {
    const own = [...TERRAIN_LATERAL_OFFSETS]
    for (const side of [-1, 1]) {
      const edge = edgeAt(row, side)
      if (!edge) continue
      const outer = TERRAIN_LATERAL_OFFSETS.reduce((best, off, i) => side * off > edge[0] && (best < 0 || Math.abs(off) < Math.abs(own[best])) ? i : best, -1)
      own[outer] = side * (edge[0] + TOP_M)
      own[outer - side] = side * (edge[0] - FOOT_M)
    }
    rows.set(row, (columns = own))
  }
  return columns
}

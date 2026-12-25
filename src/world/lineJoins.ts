import { setLineSwitches, type LineSwitch } from './lineSwitches'

/** Places where another track shares the sleepers of a running line: no ballast stands between the two there. */
const CELL_M = 3
const sets = new Map<string, Set<number>>()

/** `second` is the parallel track, `left` the side of that track. */
const cell = (s: number, second: boolean, left: boolean): number => Math.floor(s / CELL_M) * 4 + (second ? 2 : 0) + (left ? 1 : 0)

export class LineJoins {
  readonly cells = new Set<number>()
  /** Where other tracks leave the line of the train. */
  readonly switches: LineSwitch[] = []
  add(s: number, second: boolean, left: boolean): void { this.cells.add(cell(s, second, left)) }
}

let all = new Set<number>()
let version = 0
/** Rises when a track joins or leaves a running line. */
export const lineJoinsVersion = (): number => version

export function setLineJoins(id: string, joins: LineJoins | null): void {
  setLineSwitches(id, joins?.switches ?? null)
  if (joins?.cells.size) sets.set(id, joins.cells)
  else if (!sets.delete(id)) return
  version++
  all = new Set([...sets.values()].flatMap((set) => [...set]))
}

export function lineJoined(s: number, second: boolean, left: boolean): boolean {
  return all.size > 0 && [-CELL_M, 0, CELL_M].some((d) => all.has(cell(s + d, second, left)))
}

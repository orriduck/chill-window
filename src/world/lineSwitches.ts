/** The switches that the wheels of the train run over, by route metre. The track tool finds them when it lays the tracks. */
export interface LineSwitch {
  /** Route metre of the frog: the gap in the rail that the wheels hit. */
  s: number
  /** Side of the other track. */
  side: 1 | -1
}

/** Two tools can lay the same switch. */
const SAME_M = 4
const sets = new Map<string, readonly LineSwitch[]>()
let all: LineSwitch[] = []

export function setLineSwitches(id: string, switches: readonly LineSwitch[] | null): void {
  if (switches?.length) sets.set(id, switches)
  else if (!sets.delete(id)) return
  all = [...sets.values()].flat().sort((a, b) => a.s - b.s).filter((p, i, list) => i === 0 || p.s - list[i - 1].s > SAME_M)
}

export const lineSwitches = (): readonly LineSwitch[] => all

/** The switch that a wheel meets on its way from `from` to `to`, in either direction. */
export function switchCrossed(from: number, to: number): LineSwitch | null {
  const lo = Math.min(from, to), hi = Math.max(from, to)
  for (const p of all) if (p.s > lo && p.s <= hi) return p
  return null
}

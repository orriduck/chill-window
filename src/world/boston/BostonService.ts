import { getStationIndexById, getStationStopS, GLOBAL_LOOP_LENGTH_M } from '../GlobalRailNetwork'

// Preserve station IDs and numeric offsets for every surviving save. Only
// untagged distances use these limits. The NEC uses a different coordinate
// system which overlaps the retired interval numerically.
export const PROVIDENCE = getStationIndexById('providence')
export const SOUTH = getStationIndexById('boston-south')
export const PORTLAND = getStationIndexById('portland-me')
export const SOUTH_S = getStationStopS(SOUTH)
export const PROVIDENCE_S = getStationStopS(PROVIDENCE)
export const PORTLAND_S = getStationStopS(PORTLAND)

export function retiredBostonDistance(s: number): boolean {
  const offset = s % GLOBAL_LOOP_LENGTH_M
  return offset > PROVIDENCE_S && offset < PORTLAND_S
}

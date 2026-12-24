import { getStationIndexById, getStationStopS, GLOBAL_LOOP_LENGTH_M } from '../GlobalRailNetwork'

// Providence to South is the measured main line. Only the separate
// Portland service uses the branch coordinates west of its buffer.
export const PROVIDENCE = getStationIndexById('providence')
export const SOUTH = getStationIndexById('boston-south')
export const PORTLAND = getStationIndexById('portland-me')
export const FREEPORT = getStationIndexById('freeport')
export const BRUNSWICK = getStationIndexById('brunswick')
export const BRUNSWICK_S = getStationStopS(BRUNSWICK)
export const MONCTON_S = getStationStopS(getStationIndexById('moncton'))
export const FREEPORT_S = getStationStopS(FREEPORT)
export const SOUTH_S = getStationStopS(SOUTH)
export const PROVIDENCE_S = getStationStopS(PROVIDENCE)
export const PORTLAND_S = getStationStopS(PORTLAND)

export function retiredBostonDistance(s: number): boolean {
  const offset = s % GLOBAL_LOOP_LENGTH_M
  return offset > SOUTH_S && offset < PORTLAND_S
}

import { GLOBAL_LOOP_LENGTH_M, GLOBAL_STATIONS, countryAtS, getStationStopS } from './GlobalRailNetwork'

/** The overhead line of the Northeast Corridor starts in the tunnels west of Penn Station and ends at Boston South. */
const NEC_FROM_M = 4_000
const NEC_PAST_M = 1_000

const stopOf = (id: string): number => getStationStopS(GLOBAL_STATIONS.findIndex((st) => st.id === id) + 1)
let corridor: readonly [number, number] | null = null

/**
 * Whether trains take their power from an overhead line at `s`. In the USA and Canada only the Northeast Corridor has
 * one on this route: the lines from Denver to Croton, in Maine and in Quebec run on diesel, and the Hudson line on a third rail.
 */
export function hasOverheadLine(s: number): boolean {
  const country = countryAtS(s)
  if (country !== 'USA' && country !== 'Canada') return true
  corridor ??= [stopOf('new-york-penn') - NEC_FROM_M, stopOf('boston-south') + NEC_PAST_M]
  const lapS = ((s % GLOBAL_LOOP_LENGTH_M) + GLOBAL_LOOP_LENGTH_M) % GLOBAL_LOOP_LENGTH_M
  return lapS >= corridor[0] && lapS <= corridor[1]
}

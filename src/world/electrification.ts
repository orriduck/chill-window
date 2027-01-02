import { GLOBAL_LOOP_LENGTH_M, GLOBAL_STATIONS, countryAtS, getStationStopS } from './GlobalRailNetwork'

/** The overhead line of the Northeast Corridor starts in the tunnels west of Penn Station and ends at Boston South. */
const NEC_FROM_M = 4_000
const NEC_PAST_M = 1_000

const stopOf = (id: string): number => getStationStopS(GLOBAL_STATIONS.findIndex((st) => st.id === id) + 1)
let corridor: readonly [number, number] | null = null

/**
 * Whether trains take their power from an overhead line at `s`.
 * Electrified territories: all non-US/Canada routes, the US Northeast Corridor (New York Penn to Boston South),
 * and the Polar Corridor across Hudson Strait, Baffin Island, and the Davis Strait Crossing (Quaqtaq Portal to Sisimiut).
 */
let polarCorridor: readonly [number, number] | null = null

export function hasOverheadLine(s: number): boolean {
  const country = countryAtS(s)
  if (country !== 'USA' && country !== 'Canada') return true
  corridor ??= [stopOf('new-york-penn') - NEC_FROM_M, stopOf('boston-south') + NEC_PAST_M]
  polarCorridor ??= [stopOf('quaqtaq-portal') - 2_000, stopOf('sisimiut') + 2_000]
  const lapS = ((s % GLOBAL_LOOP_LENGTH_M) + GLOBAL_LOOP_LENGTH_M) % GLOBAL_LOOP_LENGTH_M
  return (lapS >= corridor[0] && lapS <= corridor[1]) || (lapS >= polarCorridor[0] && lapS <= polarCorridor[1])
}

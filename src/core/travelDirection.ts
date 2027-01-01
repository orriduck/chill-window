import type { StationMotionSnapshot } from '../stations/StationMotion'
import { GLOBAL_STATIONS, GLOBAL_STATION_COUNT, STATION_ZONE_KMH, getLegAtDistance, legRunSeconds } from '../world/GlobalRailNetwork'
import { headingFrom, isStationOpen } from '../world/openStations'

export type TravelDirection = 1 | -1

/** Real adjacent open stops, in the same order as the route directory. */
export function stationDirections(stationIndex: number) {
  if (!Number.isInteger(stationIndex) || stationIndex < 0 || stationIndex >= GLOBAL_STATION_COUNT || !isStationOpen(stationIndex)) return []
  return ([-1, 1] as const).flatMap(heading => {
    const index = (stationIndex + heading + GLOBAL_STATION_COUNT) % GLOBAL_STATION_COUNT
    return isStationOpen(index) ? [{ heading, station: GLOBAL_STATIONS[index] }] : []
  })
}

/** Keep the existing forward default, turning inward at an open boundary. */
export function stationDepartureDirection(stationIndex: number, preferred: TravelDirection = 1): TravelDirection {
  return headingFrom(stationIndex, preferred)
}

/** The distance is measured toward the next stop by the motion model in either direction. */
export function stationEtaSeconds(snap: Pick<StationMotionSnapshot, 's' | 'phase' | 'speedMs' | 'distanceToNextStationM' | 'nextStation'>, cruiseKmh: number): number {
  if (snap.phase === 'dwelling') return 0
  // A reverse departure still stands exactly on the boundary of two legs.
  const { leg } = getLegAtDistance(Math.min(snap.s, snap.nextStation.stopS) + 0.01)
  const brakeFromM = 270
  const distM = snap.distanceToNextStationM
  return distM <= brakeFromM
    ? Math.round((2 * distM) / Math.max(1, snap.speedMs))
    : Math.round(legRunSeconds(leg.lengthM, leg.lengthM - distM, leg.lengthM - brakeFromM, cruiseKmh * 0.93) +
      (2 * brakeFromM) / (STATION_ZONE_KMH / 3.6))
}

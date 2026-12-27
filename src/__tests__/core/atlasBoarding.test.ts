import { describe, expect, it } from 'vitest'
import { StationMotion } from '../../stations/StationMotion'
import { pickAtlasStationAt } from '../../ui/RouteAtlasModal'
import { projectLonLat, WORLD_STATION_POINTS } from '../../ui/worldMapData'
import {
  GLOBAL_STATIONS,
  GLOBAL_STATION_COUNT,
  getNearestStationAtDistance,
  getStationStopS,
  sampleGlobalLocation
} from '../../world/GlobalRailNetwork'
import { isStationOpen } from '../../world/openStations'
import { regionsWantedAt } from '../../world/regions/RegionAssetStreamer'

describe('Atlas station preparation', () => {
  it('docks every pick with its platform door policy and correct departing service', () => {
    const departures: Record<string, string> = {
      'boston-south': 'providence', // Main-line motion alone ends at the buffer.
      'quebec-city': 'saint-georges-qc',
      'salzburg-hbf': 'innsbruck-hbf'
    }
    for (const st of GLOBAL_STATIONS) {
      const motion = new StationMotion(12_345, 85)
      motion.setHold(true)
      const board = motion.startFromStation(st.index)

      expect(board.stationId).toBe(st.id)
      expect(board.name).toBe(st.name)
      expect(motion.s).toBe(getStationStopS(st.index + 1))
      expect(motion.phase).toBe('dwelling')
      expect(motion.speedMs).toBe(0)
      expect(motion.hold).toBe(false)
      expect(motion.dwellRemainingSec).toBeGreaterThan(0)

      const snap = motion.getSnapshot()
      expect(snap.currentStation?.stationId).toBe(st.id)
      expect(motion.bostonDeparture).toBe(false)
      expect(snap.doorsOpen).toBe(true)

      const nearest = getNearestStationAtDistance(motion.s)
      expect(nearest.station.id).toBe(st.id)
      expect(nearest.distanceM).toBe(0)
      expect(regionsWantedAt(motion.s)).toContain(st.region)

      motion.departNow()
      expect(motion.getNextStation().stationId).toBe(
        departures[st.id] ?? GLOBAL_STATIONS[(st.index + 1) % GLOBAL_STATION_COUNT].id
      )
    }
  })

  it('places the train geographically at the picked station', () => {
    const picks = ['danube', 'jiangnan', 'us-northeast'].map((region) => {
      const st = GLOBAL_STATIONS.find((g) => g.region === region && g.index > 0)
      expect(st, region).toBeDefined()
      return st!
    })
    for (const st of picks) {
      const motion = new StationMotion(0, 85)
      motion.startFromStation(st.index)
      const loc = sampleGlobalLocation(motion.s)
      expect(Math.abs(loc.lat - st.latDeg)).toBeLessThan(1e-6)
    }
  })

  it('clamps out-of-range picks onto a real station', () => {
    const motion = new StationMotion(0, 85)
    expect(motion.startFromStation(-4).stationId).toBe(GLOBAL_STATIONS[0].id)
  })

  it('picks an open station on the map and leaves the closed ones alone', () => {
    for (const st of GLOBAL_STATIONS) {
      const pt = projectLonLat(st.lonDeg, st.latDeg)
      if (isStationOpen(st.index)) {
        expect(pickAtlasStationAt(pt.x, pt.y), st.id).toBe(st.index)
        // A half-unit diagonal step from Portland crosses the bisector with Freeport.
        const nearest = GLOBAL_STATIONS.filter(s => isStationOpen(s.index)).sort((a, b) => {
          const distance = (i: number) => Math.hypot(WORLD_STATION_POINTS[i].x - pt.x - .5, WORLD_STATION_POINTS[i].y - pt.y - .5)
          return distance(a.index) - distance(b.index)
        })[0]
        expect(pickAtlasStationAt(pt.x + 0.5, pt.y + 0.5), st.id).toBe(nearest.index)
      }
      else expect(pickAtlasStationAt(pt.x, pt.y, 1), st.id).toBeNull()
    }
  })
})

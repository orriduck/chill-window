import { describe, expect, it } from 'vitest'
import { StationMotion } from '../stations/StationMotion'
import { pickAtlasStationAt } from '../ui/RouteAtlasModal'
import { projectLonLat } from '../ui/worldMapData'
import {
  GLOBAL_STATIONS,
  GLOBAL_STATION_COUNT,
  getNearestStationAtDistance,
  getStationStopS,
  sampleGlobalLocation
} from '../world/GlobalRailNetwork'
import { regionsWantedAt } from '../world/regions/RegionAssetStreamer'

describe('Atlas station preparation', () => {
  it('docks every pick with its platform door policy and correct departing service', () => {
    for (const st of GLOBAL_STATIONS) {
      const motion = new StationMotion(12_345, 85)
      motion.setHold(true)
      const board = motion.startFromStation(st.index)

      expect(board.stationId).toBe(st.id)
      expect(board.name).toBe(st.name)
      expect(motion.s).toBe(getStationStopS(st.index + 1))
      expect(motion.phase).toBe('dwelling')
      expect(motion.speedMs).toBe(0)
      expect(motion.hold).toBe(st.id === 'providence')
      expect(motion.dwellRemainingSec).toBeGreaterThan(0)

      const snap = motion.getSnapshot()
      expect(snap.currentStation?.stationId).toBe(st.id)
      const terminal = st.id === 'boston-south'
      expect(motion.bostonDeparture).toBe(terminal)
      expect(snap.doorsOpen).toBe(!terminal)

      const nearest = getNearestStationAtDistance(motion.s)
      expect(nearest.station.id).toBe(st.id)
      expect(nearest.distanceM).toBe(0)
      expect(regionsWantedAt(motion.s)).toContain(st.region)

      motion.departNow()
      expect(motion.getNextStation().stationId).toBe(
        terminal ? 'back-bay' : st.id === 'providence' ? 'providence' : GLOBAL_STATIONS[(st.index + 1) % GLOBAL_STATION_COUNT].id
      )
    }
  })

  it('keeps all motion and event state intact on zero-delta frames before boarding', () => {
    for (const mode of ['entry', 'selected', 'saved']) {
      const motion = new StationMotion(0, 85)
      if (mode === 'entry') motion.startAtStationDwell(1)
      if (mode === 'selected') motion.startFromStation(1)
      if (mode === 'saved') motion.resumeAtDistance(12345)
      const before = motion.getSnapshot()
      for (let i = 0; i < 1800; i++) {
        if (Object.keys(motion.step(0)).length) throw new Error('Station event while waiting')
      }
      expect(motion.getSnapshot()).toEqual(before)
      motion.step(0.05)
      expect(motion.getSnapshot()).not.toEqual(before)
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

  it('picks the station drawn nearest a map click, even in the dense China corridor', () => {
    for (const st of GLOBAL_STATIONS) {
      const pt = projectLonLat(st.lonDeg, st.latDeg)
      const picked = pickAtlasStationAt(pt.x, pt.y)
      const hit = GLOBAL_STATIONS[picked!]
      const hitPt = projectLonLat(hit.lonDeg, hit.latDeg)
      expect(Math.hypot(hitPt.x - pt.x, hitPt.y - pt.y), st.id).toBe(0)
    }
    const suzhou = GLOBAL_STATIONS.find((g) => g.id === 'suzhou-north')!
    const pt = projectLonLat(suzhou.lonDeg, suzhou.latDeg)
    expect(pickAtlasStationAt(pt.x + 0.5, pt.y + 0.5)).toBe(suzhou.index)
    expect(pickAtlasStationAt(-500, -500)).toBeNull()
  })
})

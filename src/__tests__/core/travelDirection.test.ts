import { describe, expect, it } from 'vitest'
import { advanceMotionInBackground } from '../../core/backgroundAdvance'
import { stationDepartureDirection, stationDirections, stationEtaSeconds } from '../../core/travelDirection'
import { StationMotion } from '../../stations/StationMotion'
import { PortlandMotion } from '../../stations/PortlandMotion'
import { loadPersistedJourneyProgress, savePersistedJourneyProgress } from '../../store/trainStore'
import { GLOBAL_STATIONS, getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { OPEN_SECTIONS } from '../../world/openStations'

const index = (id: string) => getStationIndexById(id) - 1
function roundTrip(motion: StationMotion) {
  const disk = new Map<string, string>()
  savePersistedJourneyProgress({ routeDistanceM: motion.s, boston: motion.bostonProgress(),
    ...(motion.heading < 0 ? { goesBack: true as const } : {}), visitedStationIds: [], backgroundTrack: null },
  { setItem: (key, value) => { disk.set(key, value) } })
  const saved = loadPersistedJourneyProgress({ getItem: key => disk.get(key) ?? null })!
  const resumed = motion instanceof PortlandMotion
    ? new PortlandMotion(saved.routeDistanceM, 192, saved.boston, saved.goesBack)
    : new StationMotion(saved.routeDistanceM, 192)
  if (!resumed.bostonDeparture) resumed.resumeAtDistance(saved.routeDistanceM, 120, saved.goesBack ? -1 : 1)
  return resumed
}

describe('station departure direction', () => {
  it('offers the real adjacent open stops and only the inward direction at each boundary', () => {
    expect(stationDirections(index('sargans')).map(w => [w.heading, w.station.id]))
      .toEqual([[-1, 'zurich-hb'], [1, 'innsbruck-hbf']])
    expect(stationDirections(index('quebec-city')).map(w => [w.heading, w.station.id]))
      .toEqual([[-1, 'saint-georges-qc'], [1, 'la-malbaie']])
    for (const section of OPEN_SECTIONS) for (const id of [section[0], section.at(-1)!]) {
      const ways = stationDirections(index(id))
      expect(ways).toHaveLength(1)
      expect(stationDepartureDirection(index(id))).toBe(ways[0].heading)
      expect(stationDepartureDirection(index(id), -1)).toBe(ways[0].heading)
    }
    expect(stationDirections(index('linz-hbf'))).toEqual([])
    expect(stationDirections(-1)).toEqual([])
  })

  it.each([-1, 1] as const)('departs, saves at the platform and in motion, and advances in direction %s with a finite ETA', heading => {
    let motion = new StationMotion(0, 192)
    motion.startFromStation(index('sargans'), heading)
    motion = roundTrip(motion)
    expect(motion.heading).toBe(heading)
    motion.departNow()
    const destination = heading < 0 ? 'zurich-hb' : 'innsbruck-hbf'
    expect(motion.getNextStation().stationId).toBe(destination)
    const departureEta = stationEtaSeconds(motion.getSnapshot(), 192)
    motion.step(0.1)
    expect(Math.abs(stationEtaSeconds(motion.getSnapshot(), 192) - departureEta)).toBeLessThan(2)
    const s = motion.s
    const initial = motion.getSnapshot().distanceToNextStationM
    advanceMotionInBackground(motion, 90)
    expect((motion.s - s) * heading).toBeGreaterThan(0)
    expect(motion.getSnapshot().distanceToNextStationM).toBeLessThan(initial)
    const eta = stationEtaSeconds(motion.getSnapshot(), 192)
    expect(eta).toBeGreaterThan(0)
    expect(Number.isFinite(eta)).toBe(true)
    motion = roundTrip(motion)
    expect(motion.heading).toBe(heading)
    expect(motion.getNextStation().stationId).toBe(destination)
    const before = motion.s
    advanceMotionInBackground(motion, 30)
    expect((motion.s - before) * heading).toBeGreaterThan(0)
    expect(stationEtaSeconds(motion.getSnapshot(), 192)).toBeLessThan(eta)
    const calls: string[] = []
    for (let i = 0; i < 3600 && !calls.length; i++) advanceMotionInBackground(motion, 10, id => calls.push(id))
    expect(calls[0]).toBe(destination)
    expect(motion.phase).toBe('dwelling')
    expect(stationEtaSeconds(motion.getSnapshot(), 192)).toBe(0)
    if (heading < 0) {
      expect(motion.heading).toBe(1)
      motion.departNow()
      expect(motion.getNextStation().stationId).toBe('sargans')
    }
  })

  it.each(['boston-south', 'portland-me', 'freeport', 'brunswick', 'quebec-city'].flatMap(id =>
    ([-1, 1] as const).map(heading => [id, heading] as const)))('boards %s toward direction %s and keeps the same next stop after reload and background travel', (id, heading) => {
    const at = index(id)
    let motion = new PortlandMotion(getStationStopS(at + 1), 192)
    motion.startFromStation(at, heading)
    const goal = GLOBAL_STATIONS[at + heading].id
    expect(motion.getNextStation().stationId).toBe(id)
    expect(motion.stopAfterNext()).toBe(at + 1 + heading)
    motion = roundTrip(motion) as PortlandMotion
    expect(motion.stopAfterNext()).toBe(at + 1 + heading)
    motion.departNow()
    expect(motion.getNextStation().stationId).toBe(goal)
    advanceMotionInBackground(motion, 50)
    motion = roundTrip(motion) as PortlandMotion
    expect(motion.getNextStation().stationId).toBe(goal)
    const calls: string[] = []
    for (let i = 0; i < 5000 && !calls.length; i++) advanceMotionInBackground(motion, 10, id => calls.push(id))
    expect(calls[0]).toBe(goal)
    expect(motion.getSnapshot().distanceToNextStationM).toBe(0)
    expect(motion.phase).toBe('dwelling')
  })
})

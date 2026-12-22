import { describe, expect, it } from 'vitest'
import { advanceMotionInBackground } from '../core/backgroundAdvance'
import { StationMotion, INITIAL_BOOT_DWELL_SEC } from '../stations/StationMotion'
import { INITIAL_TRAIN_STATE, loadPersistedJourneyProgress, savePersistedJourneyProgress } from '../store/trainStore'
import { bostonEta, bostonGeo, bostonStops, BUFFER_S, SOUTH, SOUTH_S } from '../world/boston/BostonDeparture'
import { WorldSpline } from '../world/WorldSpline'

describe('Boston departure, independent of the global circuit', () => {
  it('starts stationary, clears buffer 8767217418 and traverses Tower 1 without a chainage jump', () => {
    expect(INITIAL_TRAIN_STATE).toMatchObject({ bootStationName: 'Boston South Station',
      currentCountry: 'USA', currentLegIndex: SOUTH - 1, distanceM: SOUTH_S, visitedStationIds: ['boston-south'] })
    const m = new StationMotion(SOUTH_S)
    m.startBoston()
    const spline = new WorldSpline(m.s)
    spline.bostonDeparture = true
    const buffer = spline.sampleLocal(BUFFER_S).worldPos
    expect(buffer.z).toBeCloseTo(115.96)
    expect(buffer.x).toBeCloseTo(.08)
    expect(buffer.distanceTo(spline.sampleLocal(m.s + 18.85).worldPos) - 9.84).toBeCloseTo(5.31)
    expect(m.getSnapshot()).toMatchObject({ speedMs: 0, phase: 'dwelling', doorsOpen: false,
      nextStation: { stationId: 'boston-south' }, dwellRemainingSec: INITIAL_BOOT_DWELL_SEC })
    m.departNow()
    expect(m.s).toBe(SOUTH_S)
    expect(Math.abs(bostonEta(m.s, m.getNextStation().stopS, 0, 192) - 301)).toBeLessThan(15)
    let maxStep = 0
    const stops: string[] = []
    for (let i = 1; i <= 600 * 45; ++i) {
      const before = m.s
      const event = m.step(1 / 45)
      if (event.arrivedAtStation) stops.push(event.arrivedAtStation.stationId)
      maxStep = Math.max(maxStep, Math.abs(m.s - before))
      if (i === 120 * 45) expect(SOUTH_S - m.s).toBeCloseTo(506, -1)
      if (i === 310 * 45) expect(m.getSnapshot()).toMatchObject({ phase: 'dwelling', doorsOpen: false })
    }
    expect(maxStep).toBeLessThan(.61)
    expect(stops).toEqual(['back-bay'])
    expect(m.getNextStation().stationId).toBe('route-128')
    expect(SOUTH_S - m.s).toBeCloseTo(7070, -1)
    expect(bostonGeo(spline.sampleLocal(m.s).worldPos).lat).toBeCloseTo(42.310, 2)
    let maxAngle = 0
    for (let d = 410; d < 940; ++d) {
      const a = spline.sampleLocal(SOUTH_S - d)
      const b = spline.sampleLocal(SOUTH_S - d - 1)
      maxAngle = Math.max(maxAngle, a.tangent.angleTo(b.tangent))
    }
    expect(maxAngle).toBeLessThan(Math.PI / 180)
  })

  it('restores only tagged local rides and leaves explicit station selection on the global timetable', () => {
    const m = new StationMotion(SOUTH_S)
    m.startBoston()
    const disk = new Map<string, string>()
    for (const dt of [0, 72, 254, 63]) {
      advanceMotionInBackground(m, dt)
      savePersistedJourneyProgress({routeDistanceM: m.s, boston: m.bostonProgress(), visitedStationIds: ['boston-south']},
        {setItem: (k, v) => disk.set(k, v)})
      const saved = loadPersistedJourneyProgress({ getItem: k => disk.get(k) ?? null })!
      const restored = new StationMotion(saved.routeDistanceM)
      restored.startBoston(saved.boston)
      expect(restored.bostonProgress()).toEqual(m.bostonProgress())
      expect(Math.abs(restored.s - m.s)).toBeLessThan(.051)
      expect(restored.getNextStation().stationId).toBe(m.getNextStation().stationId)
    }
    const legacy = new StationMotion()
    for (const offset of [-400, 0, 100, 350.8]) {
      legacy.resumeAtDistance(SOUTH_S + offset)
      expect(legacy.s).toBeCloseTo(SOUTH_S + offset)
      expect(legacy.bostonProgress()).toBeUndefined()
    }
    m.startFromStation(SOUTH - 1)
    m.departNow()
    expect(m.getNextStation().stationId).toBe('portland-me')
    expect(m.bostonProgress()).toBeUndefined()
  })

  it('stays at the end of the supported segment and never stamps Portland or splices to it', () => {
    const m = new StationMotion()
    m.startBoston()
    const ids: string[] = []
    const result = advanceMotionInBackground(m, 1800, id => ids.push(id))
    expect(result.stationsPassed).toBe(2)
    expect(ids).toEqual([])
    expect(m.s).toBeCloseTo(bostonStops[2].stopS)
    expect(m.atBostonEnd()).toBe(true)
    expect(m.departNow()).toEqual({})
    m.step(.1)
    expect(m.hold).toBe(true)
    expect(m.getSnapshot().doorsOpen).toBe(false)
  })
})

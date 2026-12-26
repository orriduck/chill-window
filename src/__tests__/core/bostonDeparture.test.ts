import { PROVIDENCE_S, PORTLAND, PORTLAND_S } from '../../world/boston/BostonService'
import { GLOBAL_LOOP_LENGTH_M, sceneryS } from '../../world/GlobalRailNetwork'
import { describe, expect, it } from 'vitest'
import { advanceMotionInBackground } from '../../core/backgroundAdvance'
import { DEFAULT_DWELL_SEC, StationMotion, INITIAL_BOOT_DWELL_SEC } from '../../stations/StationMotion'
import { loadPersistedJourneyProgress } from '../../store/trainStore'
import { bostonEta, bostonGeo, bostonStops, BUFFER_S, SOUTH, SOUTH_S } from '../../world/boston/BostonDeparture'
import { WorldSpline } from '../../world/WorldSpline'

describe('Boston departure, independent of the global circuit', () => {
  it('starts stationary, clears buffer 8767217418 and traverses Tower 1 without a chainage jump', () => {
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
    for (let i = 1; i <= (600 + DEFAULT_DWELL_SEC - 28) * 45; ++i) {
      const before = m.s
      const event = m.step(1 / 45)
      if (event.arrivedAtStation) stops.push(event.arrivedAtStation.stationId)
      maxStep = Math.max(maxStep, Math.abs(m.s - before))
      if (i === 120 * 45) expect(SOUTH_S - m.s).toBeCloseTo(499, -1)
      if (i === 310 * 45) expect(m.getSnapshot()).toMatchObject({ phase: 'dwelling', doorsOpen: false })
    }
    expect(maxStep).toBeLessThan(.61)
    expect(stops).toEqual(['back-bay'])
    expect(m.getNextStation().stationId).toBe('route-128')
    expect(SOUTH_S - m.s).toBeCloseTo(6797, -1)
    expect(bostonGeo(spline.sampleLocal(m.s).worldPos).lat).toBeCloseTo(42.310, 2)
    let maxAngle = 0
    for (let d = 410; d < 940; ++d) {
      const a = spline.sampleLocal(SOUTH_S - d)
      const b = spline.sampleLocal(SOUTH_S - d - 1)
      maxAngle = Math.max(maxAngle, a.tangent.angleTo(b.tangent))
    }
    expect(maxAngle).toBeLessThan(Math.PI / 180)
  })

  it('migrates only the open gap, before motion or the first scene, on any lap', () => {
    for (const lap of [0, GLOBAL_LOOP_LENGTH_M]) {
      const load = (s: number) => loadPersistedJourneyProgress({ getItem: () => JSON.stringify({
        routeDistanceM: sceneryS(lap + s), visitedStationIds: ['zurich-hb', 'providence']
      }) })!
      for (const s of [SOUTH_S + 100, SOUTH_S + 350.8, PORTLAND_S - .1]) {
        expect(load(s)).toMatchObject({ routeDistanceM: SOUTH_S, restoredAtBoston: true,
          visitedStationIds: ['zurich-hb', 'providence'] })
        const m = new StationMotion(lap + s)
        for (const reset of [() => {}, () => m.resumeAtDistance(lap + s), () => m.jumpToCruisingS(lap + s)]) {
          reset()
          expect(m.getSnapshot()).toMatchObject({ s: SOUTH_S, speedMs: 0, phase: 'dwelling', doorsOpen: false })
          expect(m.bostonProgress()?.route).toBe('south-nec-v1')
          m.departNow()
          m.step(.05)
          expect(m.s).toBeLessThan(SOUTH_S)
          expect(m.getNextStation().stationId).toBe('back-bay')
        }
      }
      for (const s of [PROVIDENCE_S - 500, PROVIDENCE_S, PROVIDENCE_S + 100, SOUTH_S - 400, SOUTH_S, PORTLAND_S, PORTLAND_S + 500]) {
        expect(load(s).restoredAtBoston).toBeUndefined()
        const m = new StationMotion(lap + s)
        m.resumeAtDistance(lap + s)
        expect(m.s).toBe(lap + s)
        expect(m.bostonDeparture).toBe(false)
        if (s === PORTLAND_S) {
          expect(m.departNow().departedFromStation?.stationId).toBe('portland-me')
          expect(m.getNextStation().stationId).toBe('freeport')
        }
      }
    }
  })

  it('keeps a main-line-only train out of the unused global spline beyond the Boston buffer', () => {
    for (const lap of [0, GLOBAL_LOOP_LENGTH_M]) for (const background of [false, true]) {
      const stop = SOUTH_S + lap
      const m = new StationMotion(stop - 12000)
      const arrivals: string[] = []
      let braking = false
      for (let i = 0; i < 12000 && !arrivals.length; i++) {
        const event = m.step(.1)
        if (m.phase === 'braking') braking = true
        if (event.arrivedAtStation) arrivals.push(event.arrivedAtStation.stationId)
        if (m.s > stop) throw Error('crossed South Station')
      }
      expect(braking).toBe(true)
      expect(arrivals).toEqual(['boston-south'])
      expect(m.getSnapshot()).toMatchObject({ s: stop, phase: 'dwelling', speedMs: 0, hold: false })
      expect(m.toggleHold()).toBe(true)
      expect(advanceMotionInBackground(m, 3600).movedM).toBe(0)
      expect(m.s).toBe(stop)
      m.setHold(false)
      if (background) advanceMotionInBackground(m, DEFAULT_DWELL_SEC + 10)
      else {
        expect(m.departNow().departedFromStation?.stationId).toBe('boston-south')
        m.step(.1)
      }
      expect(m.s).toBeLessThan(stop)
      expect(m.getNextStation().stationId).toBe('providence')
      for (const heading of [-1, 1] as const) {
        m.jumpToCruisingS(stop, heading)
        expect(m.s).toBe(stop)
        expect(m.departNow().departedFromStation?.stationId).toBe('boston-south')
        expect(m.getNextStation().stationId).toBe('providence')
      }
      expect(m.startFromStation(SOUTH - 1).stationId).toBe('boston-south')
      expect(m.hold).toBe(false)
      expect(m.bostonDeparture).toBe(false)
      expect(m.startFromStation(PORTLAND - 1).stationId).toBe('portland-me')
      expect(m.bostonDeparture).toBe(false)
    }
  })

  it('stays at the end of the supported segment and never stamps Portland or splices to it', () => {
    const m = new StationMotion()
    m.startBoston()
    const ids: string[] = []
    const result = advanceMotionInBackground(m, 2000, id => ids.push(id))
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

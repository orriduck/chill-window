import { PROVIDENCE, PROVIDENCE_S, PORTLAND, PORTLAND_S } from '../world/boston/BostonService'
import { GLOBAL_LOOP_LENGTH_M, GLOBAL_STATION_COUNT } from '../world/GlobalRailNetwork'
import { pidItinerary } from '../train/SbbPidDisplay'
import { describe, expect, it } from 'vitest'
import { advanceMotionInBackground } from '../core/backgroundAdvance'
import { StationMotion, INITIAL_BOOT_DWELL_SEC } from '../stations/StationMotion'
import { INITIAL_TRAIN_STATE, loadPersistedJourneyProgress, savePersistedJourneyProgress } from '../store/trainStore'
import { bostonEta, bostonGeo, bostonStops, BUFFER_S, SOUTH, SOUTH_S } from '../world/boston/BostonDeparture'
import { getStationDescriptor } from '../world/BiomeRegistry'
import { resolvePlatformPidSpec } from '../stations/StationDwellCraft'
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

  it('keeps tagged local progress distinct from legacy distances', () => {
    const m = new StationMotion(SOUTH_S)
    m.startBoston()
    const disk = new Map<string, string>()
    for (const dt of [0, 72, 254, 63]) {
      advanceMotionInBackground(m, dt)
      savePersistedJourneyProgress({routeDistanceM: m.s, boston: m.bostonProgress(), visitedStationIds: ['boston-south']},
        {setItem: (k, v) => disk.set(k, v)})
      const saved = loadPersistedJourneyProgress({ getItem: k => disk.get(k) ?? null })!
      if (SOUTH_S - m.s >= 850) {
        expect(saved).toMatchObject({ restoredAtBoston: true, routeDistanceM: SOUTH_S })
        expect(saved.boston).toBeUndefined()
        continue
      }
      const restored = new StationMotion(saved.routeDistanceM, undefined, saved.boston)
      expect(restored.bostonProgress()).toEqual(m.bostonProgress())
      expect(Math.abs(restored.s - m.s)).toBeLessThan(.051)
      expect(restored.getNextStation().stationId).toBe(m.getNextStation().stationId)
    }
  })

  it('migrates only the open gap, before motion or the first scene, on any lap', () => {
    for (const lap of [0, GLOBAL_LOOP_LENGTH_M]) {
      const load = (s: number) => loadPersistedJourneyProgress({ getItem: () => JSON.stringify({
        routeDistanceM: lap + s, visitedStationIds: ['zurich-hb', 'providence']
      }) })!
      for (const s of [PROVIDENCE_S + .1, SOUTH_S - 400, SOUTH_S, SOUTH_S + 100, SOUTH_S + 350.8, PORTLAND_S - .1]) {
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
      for (const s of [PROVIDENCE_S - 500, PROVIDENCE_S, PORTLAND_S, PORTLAND_S + 500]) {
        expect(load(s).restoredAtBoston).toBeUndefined()
        const m = new StationMotion(lap + s)
        m.resumeAtDistance(lap + s)
        expect(m.s).toBe(lap + s)
        expect(m.bostonDeparture).toBe(false)
        if (s === PORTLAND_S) {
          expect(m.departNow().departedFromStation?.stationId).toBe('portland-me')
          expect(m.getNextStation().stationId).toBe('bangor')
        }
      }
    }
  })

  it('brakes at Providence and cannot leave by timer, hold, manual departure or background time', () => {
    for (const lap of [0, GLOBAL_LOOP_LENGTH_M]) for (const background of [false, true]) {
      const stop = PROVIDENCE_S + lap
      const m = new StationMotion(stop - 12000)
      const arrivals: string[] = []
      if (background) {
        advanceMotionInBackground(m, 86400, id => arrivals.push(id))
      } else {
        let braking = false
        for (let i = 0; i < 12000; i++) {
          const e = m.step(.1)
          if (m.phase === 'braking') braking = true
          if (e.arrivedAtStation) arrivals.push(e.arrivedAtStation.stationId)
          if (m.s > stop || e.departedFromStation) throw Error('crossed Providence')
        }
        expect(braking).toBe(true)
      }
      expect(arrivals).toEqual(['providence'])
      expect(m.getSnapshot()).toMatchObject({ s: stop, phase: 'dwelling', speedMs: 0, hold: true })
      m.setHold(false)
      expect(m.toggleHold()).toBe(true)
      expect(m.departNow()).toEqual({})
      expect(advanceMotionInBackground(m, 3600).movedM).toBe(0)
      expect(m.s).toBe(stop)
      expect(m.startFromStation(SOUTH - 1).stationId).toBe('boston-south')
      expect(m.hold).toBe(false)
      expect(m.bostonDeparture).toBe(true)
      expect(m.startFromStation(PORTLAND - 1).stationId).toBe('portland-me')
      expect(m.bostonDeparture).toBe(false)
    }
  })

  it('stops global PID lookahead at Providence and shows Portland on the Boston service', () => {
    for (const lap of [0, GLOBAL_STATION_COUNT]) {
      for (let n = 0; n <= 4; n++) {
        const view = pidItinerary(PROVIDENCE - n + lap, false)
        expect(view.terminus.name).toBe('Providence')
        expect(view.atEnd).toBe(n === 0)
        expect(view.stops).toHaveLength(Math.max(0, n - 1))
      }
      expect(pidItinerary(PORTLAND + lap, false).headerStation.name).toBe('Portland (ME)')
    }
    expect(pidItinerary(SOUTH, true).stops.map(x => x.name)).toEqual(['Worcester · change ends'])
    expect(pidItinerary(SOUTH + 1, true).terminus.name).toBe('Portland Transportation Center')
    expect(pidItinerary(SOUTH + 2, true).atEnd).toBe(true)
    const destinations = (i: number) => resolvePlatformPidSpec(getStationDescriptor(i)).rows.map(r => r.destination)
    expect(destinations(PROVIDENCE - 1)).toEqual(['Providence'])
    expect(destinations(PROVIDENCE)).toEqual(['Choose a station'])
    expect(destinations(SOUTH)).toEqual(['Worcester · change ends', 'Portland Transportation Center'])
    expect(resolvePlatformPidSpec(getStationDescriptor(SOUTH)).platformLabel).toBe('Track 4')
  })

  it('does not reuse local station numbers on a global approach or a debug jump', () => {
    const m = new StationMotion(PROVIDENCE_S)
    expect(m.atServiceEnd()).toBe(true)
    m.jumpToStationApproach()
    expect(m.s).toBe(PROVIDENCE_S)
    m.jumpToStationApproach(SOUTH)
    expect(m.bostonDeparture).toBe(true)
    m.departNow()
    m.step(.1)
    const before = m.getSnapshot()
    m.jumpToStationApproach()
    m.jumpToStationDwell()
    expect(m.getSnapshot()).toEqual(before)
    m.jumpToStationApproach(PORTLAND)
    expect(m.getSnapshot()).toMatchObject({ s: PORTLAND_S, speedMs: 0, phase: 'dwelling' })
    m.jumpToCruisingS(PROVIDENCE_S + GLOBAL_LOOP_LENGTH_M)
    expect(m.atServiceEnd()).toBe(true)
    expect(m.s).toBe(PROVIDENCE_S + GLOBAL_LOOP_LENGTH_M)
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

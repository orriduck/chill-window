import { describe, expect, it } from 'vitest'
import {
  DEFAULT_CRUISE_KMH,
  INITIAL_BOOT_DWELL_SEC,
  StationMotion
} from '../stations/StationMotion'
import { getStationIndexById, getStationStopS } from '../world/GlobalRailNetwork'
import { INITIAL_TRAIN_STATE } from '../store/trainStore'
import { PLATFORM_CENTER_Z, PLATFORM_LENGTH_M } from '../stations/StationBuilder'
import { CONSIST_TOTAL_LENGTH_M } from '../train/TrainConsist'

describe('StationMotion live stop-start choreography', () => {
  it('starts a fresh journey at Boston South with a 16s initial dwell', () => {
    expect(INITIAL_TRAIN_STATE.stationPhase).toBe('dwelling')
    expect(INITIAL_TRAIN_STATE.speedKmh).toBe(0)
    expect(INITIAL_TRAIN_STATE.distanceM).toBe(getStationStopS(getStationIndexById('boston-south')))
    expect(INITIAL_TRAIN_STATE.dwellRemainingSec).toBe(INITIAL_BOOT_DWELL_SEC)
    expect(INITIAL_TRAIN_STATE.currentStationName).toBe('Boston South Station')
  })

  it('retains the Zürich HB platform and full 1:1 leg to Sargans for the existing global route', () => {
    expect(PLATFORM_LENGTH_M).toBeGreaterThanOrEqual(310)
    // Verify all 16 cars (z in [-273m .. +28.5m]) sit cleanly inside the 310m platform bounds!
    const platMinZ = PLATFORM_CENTER_Z - PLATFORM_LENGTH_M * 0.5
    const platMaxZ = PLATFORM_CENTER_Z + PLATFORM_LENGTH_M * 0.5
    expect(platMinZ).toBeLessThan(-273)
    expect(platMaxZ).toBeGreaterThan(28.5)
    expect(PLATFORM_LENGTH_M).toBeGreaterThan(CONSIST_TOTAL_LENGTH_M)

    const motion = new StationMotion(0, DEFAULT_CRUISE_KMH)
    const bootSt = motion.startAtStationDwell(1, INITIAL_BOOT_DWELL_SEC)
    expect(bootSt.name).toBe('Zürich HB')
    expect(bootSt.stopS).toBe(0)
    expect(motion.phase).toBe('dwelling')
    expect(motion.speedMs).toBe(0)
    expect(motion.dwellRemainingSec).toBe(16)

    // Depart Zürich HB and measure full real 1:1 Zürich -> Sargans leg (~91 km) at express cruise!
    const depEv = motion.departNow()
    expect(depEv.departedFromStation?.name).toBe('Zürich HB')
    let legTimeSec = 0
    let arrivedName: string | null = null
    const dt = 0.1
    for (let i = 0; i < 30000; i++) {
      const ev = motion.step(dt)
      legTimeSec += dt
      if (ev.arrivedAtStation) {
        arrivedName = ev.arrivedAtStation.name
        break
      }
    }
    expect(arrivedName).toBe('Sargans')
    const legMinutes = legTimeSec / 60
    expect(legMinutes).toBeGreaterThanOrEqual(24)
    expect(legMinutes).toBeLessThanOrEqual(42)
  })

  it('completes full cruising -> approaching -> braking -> dwelling -> departing -> cruising cycle with exact stop alignment', () => {
    const sargansStopS = getStationStopS(2)
    const motion = new StationMotion(sargansStopS - 3800, DEFAULT_CRUISE_KMH)
    motion.dwellDurationSec = 4.0 // accelerated dwell for unit test

    const seenPhases = new Set<string>([motion.phase])
    let arrivedStationName: string | null = null
    let departureChimeFired = false
    let departedStationName: string | null = null

    const dt = 1 / 30
    for (let step = 0; step < 30 * 240; step++) {
      const ev = motion.step(dt)
      seenPhases.add(motion.phase)

      if (ev.arrivedAtStation) {
        arrivedStationName = ev.arrivedAtStation.name
        // Exact stop alignment at station platform center with zero overshoot
        expect(motion.s).toBe(sargansStopS)
        expect(motion.speedMs).toBe(0)
      }
      if (ev.departureChimeFor) {
        departureChimeFired = true
      }
      if (ev.departedFromStation) {
        departedStationName = ev.departedFromStation.name
      }
      if (departedStationName && motion.phase === 'cruising') {
        break
      }
    }

    expect(seenPhases.has('cruising')).toBe(true)
    expect(seenPhases.has('approaching')).toBe(true)
    expect(seenPhases.has('braking')).toBe(true)
    expect(seenPhases.has('dwelling')).toBe(true)
    expect(seenPhases.has('departing')).toBe(true)
    expect(arrivedStationName).toBe('Sargans')
    expect(departureChimeFired).toBe(true)
    expect(departedStationName).toBe('Sargans')
    expect(motion.getNextStation().name).toBe('Innsbruck Hbf')
  })

  it('supports hold at platform and immediate departNow override', () => {
    const motion = new StationMotion(200, 85)
    const st = motion.jumpToStationDwell(1)
    expect(st.name).toBe('Zürich HB')
    expect(motion.phase).toBe('dwelling')
    expect(motion.s).toBe(0)
    expect(motion.speedMs).toBe(0)

    motion.setHold(true)
    const initialRemain = motion.dwellRemainingSec
    for (let i = 0; i < 120; i++) {
      motion.step(0.1)
    }
    expect(motion.phase).toBe('dwelling')
    expect(motion.dwellRemainingSec).toBe(initialRemain)

    const ev = motion.departNow()
    expect(ev.departedFromStation?.name).toBe('Zürich HB')
    expect(motion.phase).toBe('departing')
    motion.step(0.5)
    expect(motion.speedMs).toBeGreaterThan(0)
  })
})

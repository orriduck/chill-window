import { describe, expect, it } from 'vitest'
import {
  DEFAULT_CRUISE_KMH,
  INITIAL_BOOT_DWELL_SEC,
  StationMotion
} from '../stations/StationMotion'
import { STATION_SPACING_M } from '../world/BiomeRegistry'
import { INITIAL_TRAIN_STATE } from '../store/trainStore'
import { PLATFORM_CENTER_Z, PLATFORM_LENGTH_M } from '../stations/StationBuilder'
import { CONSIST_TOTAL_LENGTH_M } from '../train/TrainConsist'

describe('StationMotion live stop-start choreography', () => {
  it('boots calmly dwelling at Station 1 (Zurich Alpenbahnhof) with 0 km/h and 16s initial dwell, and covers 72 km leg in ~25 min', () => {
    expect(INITIAL_TRAIN_STATE.stationPhase).toBe('dwelling')
    expect(INITIAL_TRAIN_STATE.speedKmh).toBe(0)
    expect(INITIAL_TRAIN_STATE.dwellRemainingSec).toBe(INITIAL_BOOT_DWELL_SEC)
    expect(INITIAL_TRAIN_STATE.currentStationName).toBe('Zurich Alpenbahnhof')
    expect(PLATFORM_LENGTH_M).toBeGreaterThanOrEqual(310)
    // Verify all 16 cars (z in [-273m .. +28.5m]) sit cleanly inside the 310m platform bounds!
    const platMinZ = PLATFORM_CENTER_Z - PLATFORM_LENGTH_M * 0.5
    const platMaxZ = PLATFORM_CENTER_Z + PLATFORM_LENGTH_M * 0.5
    expect(platMinZ).toBeLessThan(-273)
    expect(platMaxZ).toBeGreaterThan(28.5)
    expect(PLATFORM_LENGTH_M).toBeGreaterThan(CONSIST_TOTAL_LENGTH_M)

    const motion = new StationMotion(STATION_SPACING_M, DEFAULT_CRUISE_KMH)
    const bootSt = motion.startAtStationDwell(1, INITIAL_BOOT_DWELL_SEC)
    expect(bootSt.name).toBe('Zurich Alpenbahnhof')
    expect(motion.phase).toBe('dwelling')
    expect(motion.speedMs).toBe(0)
    expect(motion.dwellRemainingSec).toBe(16)

    // Depart Zurich and measure full 72 km inter-station leg time at default high-speed express cruise!
    const depEv = motion.departNow()
    expect(depEv.departedFromStation?.name).toBe('Zurich Alpenbahnhof')
    let legTimeSec = 0
    let arrivedName: string | null = null
    const dt = 0.1
    for (let i = 0; i < 25000; i++) {
      const ev = motion.step(dt)
      legTimeSec += dt
      if (ev.arrivedAtStation) {
        arrivedName = ev.arrivedAtStation.name
        break
      }
    }
    expect(arrivedName).toBe('Bergen Fjordterminal')
    const legMinutes = legTimeSec / 60
    expect(legMinutes).toBeGreaterThanOrEqual(23.5)
    expect(legMinutes).toBeLessThanOrEqual(26.5)
  })

  it('completes full cruising -> approaching -> braking -> dwelling -> departing -> cruising cycle with exact stop alignment', () => {
    const motion = new StationMotion(STATION_SPACING_M - 3800, DEFAULT_CRUISE_KMH)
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
        expect(motion.s).toBe(STATION_SPACING_M)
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
    expect(arrivedStationName).toBe('Zurich Alpenbahnhof')
    expect(departureChimeFired).toBe(true)
    expect(departedStationName).toBe('Zurich Alpenbahnhof')
    expect(motion.getNextStation().name).toBe('Bergen Fjordterminal')
  })

  it('supports hold at platform and immediate departNow override', () => {
    const motion = new StationMotion(200, 85)
    const st = motion.jumpToStationDwell(1)
    expect(st.name).toBe('Zurich Alpenbahnhof')
    expect(motion.phase).toBe('dwelling')
    expect(motion.s).toBe(STATION_SPACING_M)
    expect(motion.speedMs).toBe(0)

    motion.setHold(true)
    const initialRemain = motion.dwellRemainingSec
    for (let i = 0; i < 120; i++) {
      motion.step(0.1)
    }
    expect(motion.phase).toBe('dwelling')
    expect(motion.dwellRemainingSec).toBe(initialRemain)

    const ev = motion.departNow()
    expect(ev.departedFromStation?.name).toBe('Zurich Alpenbahnhof')
    expect(motion.phase).toBe('departing')
    motion.step(0.5)
    expect(motion.speedMs).toBeGreaterThan(0)
  })
})

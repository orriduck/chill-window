import { describe, expect, it } from 'vitest'
import {
  DEFAULT_CRUISE_KMH,
  DEFAULT_DWELL_SEC,
  INITIAL_BOOT_DWELL_SEC,
  LEG_WAIT_LIMIT_SEC,
  StationMotion
} from '../../stations/StationMotion'
import { getStationStopS } from '../../world/GlobalRailNetwork'
import { INITIAL_TRAIN_STATE } from '../../store/trainStore'
import { PLATFORM_CENTER_Z, PLATFORM_LENGTH_M } from '../../stations/StationBuilder'
import { CONSIST_TOTAL_LENGTH_M } from '../../train/TrainConsist'
import { advanceMotionInBackground } from '../../core/backgroundAdvance'

describe('StationMotion live stop-start choreography', () => {
  it('starts a fresh journey at the first open station with a 120s (2-minute) initial and default dwell', () => {
    expect(DEFAULT_DWELL_SEC).toBe(120)
    expect(INITIAL_BOOT_DWELL_SEC).toBe(120)
    expect(LEG_WAIT_LIMIT_SEC).toBe(120)
    expect(INITIAL_TRAIN_STATE.stationPhase).toBe('dwelling')
    expect(INITIAL_TRAIN_STATE.speedKmh).toBe(0)
    expect(INITIAL_TRAIN_STATE.distanceM).toBe(0)
    expect(INITIAL_TRAIN_STATE.dwellRemainingSec).toBe(INITIAL_BOOT_DWELL_SEC)
    expect(INITIAL_TRAIN_STATE.currentStationName).toBe('Zürich HB')
  })

  it('retains the Zürich HB platform and full 1:1 leg to Sargans for the existing global route', () => {
    expect(PLATFORM_LENGTH_M).toBeGreaterThanOrEqual(310)
    // Every car sits cleanly inside the 310m platform bounds!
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
    expect(motion.dwellRemainingSec).toBe(INITIAL_BOOT_DWELL_SEC)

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
    motion.dwellDurationSec = 8.0 // accelerated dwell for unit test

    const seenPhases = new Set<string>([motion.phase])
    let arrivedStationName: string | null = null
    let called = false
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
      if (ev.departureCallFor) {
        called = true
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
    expect(called).toBe(true)
    expect(departedStationName).toBe('Sargans')
    expect(motion.getNextStation().name).toBe('Innsbruck Hbf')
  })

  it('calls the departure, closes the doors and leaves; a hold in between opens them again', () => {
    const motion = new StationMotion()
    motion.startAtStationDwell(1, 120)
    motion.step(2)
    expect(motion.callDeparture()).toBe(true)
    const run = () => {
      const at: Record<string, number> = {}
      for (let t = 0; t < 12; t += 0.1) {
        const e = motion.step(0.1)
        if (e.departureCallFor) at.call = t
        if (e.doorsClosingFor) at.closing = t
        if (!motion.getSnapshot().doorsOpen) at.closed ??= t
        if (e.departedFromStation) at.left = t
        if (at.closed !== undefined && !held) { held = true; break }
      }
      return at
    }
    let held = false
    expect(run().closed).toBeGreaterThan(3)
    motion.toggleHold()
    expect(motion.getSnapshot().doorsOpen).toBe(true)
    motion.toggleHold()
    const again = run()
    expect(again.closing).toBe(again.closed)
    expect(again.closed - again.call).toBeGreaterThan(3)
    expect(again.left).toBeGreaterThan(again.closed)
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

describe('background motion advancement', () => {
  it('advances StationMotion cleanly across short and multi-minute background gaps without overshooting', () => {
    const motion = new StationMotion(5000, 180)
    const startS = motion.s
    const visited: string[] = []

    // 30-second background gap while cruising
    const shortRes = advanceMotionInBackground(motion, 30, (id) => visited.push(id))
    expect(shortRes.movedM).toBeGreaterThan(800)
    expect(motion.s).toBeGreaterThan(startS)
    expect(Number.isFinite(motion.s)).toBe(true)

    // 35-minute background gap: crosses open track and stations cleanly in milliseconds
    const t0 = performance.now()
    const longRes = advanceMotionInBackground(motion, 35 * 60, (id) => visited.push(id))
    expect(performance.now() - t0).toBeLessThan(200)
    expect(longRes.movedM).toBeGreaterThan(20_000)
    expect(Number.isFinite(motion.s)).toBe(true)
    expect(Number.isFinite(motion.speedMs)).toBe(true)

    // Held at platform: stays peacefully docked without advancing
    const heldMotion = new StationMotion(0, 180)
    heldMotion.startAtStationDwell(1, 20)
    heldMotion.setHold(true)
    const heldS = heldMotion.s
    const heldRes = advanceMotionInBackground(heldMotion, 600)
    expect(heldRes.movedM).toBe(0)
    expect(heldMotion.s).toBe(heldS)
    expect(heldMotion.phase).toBe('dwelling')
  })
})

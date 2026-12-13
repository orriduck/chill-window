import { describe, expect, it } from 'vitest'
import { StationMotion } from '../stations/StationMotion'
import { STATION_SPACING_M } from '../world/BiomeRegistry'

describe('StationMotion live stop-start choreography', () => {
  it('completes full cruising -> approaching -> braking -> dwelling -> departing -> cruising cycle with exact stop alignment', () => {
    const motion = new StationMotion(STATION_SPACING_M - 650, 85)
    motion.dwellDurationSec = 4.0 // accelerated dwell for unit test

    const seenPhases = new Set<string>([motion.phase])
    let arrivedStationName: string | null = null
    let departureChimeFired = false
    let departedStationName: string | null = null

    const dt = 1 / 30
    for (let step = 0; step < 30 * 120; step++) {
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

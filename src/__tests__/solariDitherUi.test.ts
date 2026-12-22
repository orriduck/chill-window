import { describe, expect, it } from 'vitest'
import { advanceMotionInBackground } from '../core/backgroundAdvance'
import { StationMotion } from '../stations/StationMotion'
import { formatSolariEta } from '../ui/nordicFormat'

describe('journey ETA', () => {
  it('formats ETA and held-platform status', () => {

    expect(
      formatSolariEta({
        phase: 'cruising',
        hold: false,
        dwellRemainingSec: 0,
        nextStationName: 'Sargans',
        nextStationDistanceM: 12_000,
        nextStationEtaSec: 18 * 60,
        currentStationName: null
      })
    ).toEqual({ name: 'Sargans', eta: 'ETA 18m', atStation: false })

    expect(
      formatSolariEta({
        phase: 'cruising',
        hold: false,
        dwellRemainingSec: 0,
        nextStationName: 'Innsbruck Hbf',
        nextStationDistanceM: 90_000,
        nextStationEtaSec: 74 * 60,
        currentStationName: null
      })
    ).toEqual({ name: 'Innsbruck Hbf', eta: 'ETA 1h 14m', atStation: false })

    expect(
      formatSolariEta({
        phase: 'dwelling',
        hold: true,
        dwellRemainingSec: 12,
        nextStationName: 'Zürich HB',
        nextStationDistanceM: 0,
        nextStationEtaSec: 0,
        currentStationName: 'Zürich HB'
      })
    ).toEqual({ name: 'Zürich HB', eta: 'Held', atStation: true })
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

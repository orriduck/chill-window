import { describe, expect, it } from 'vitest'
import { cabinAirStage } from '../../audio/cabinAir'
import { StationMotion } from '../../stations/StationMotion'
import { PHASE_BREAKS, PHASE_BREAK_HALF_SPAN_M, inPhaseBreak, phaseBreakCentres } from '../../world/phaseBreaks'

describe('neutral sections of the Northeast Corridor', () => {
  it('rolls through each one without power at line speed, both ways, and pulls again after it', () => {
    const count = Object.values(PHASE_BREAKS).flat().length
    expect(phaseBreakCentres()).toHaveLength(count)
    for (const centre of phaseBreakCentres()) {
      for (const heading of [1, -1] as const) {
        const motion = new StationMotion()
        motion.jumpToCruisingS(centre - heading * (PHASE_BREAK_HALF_SPAN_M + 200), heading)
        const entrySpeed = motion.speedMs
        let dead = 0, powered = false
        for (let i = 0; i < 1200 && !powered; i++) {
          motion.step(0.1)
          if (inPhaseBreak(motion.s) && motion.inNeutralSection) {
            dead++
            expect(motion.tractionEffort).toBe(0)
            expect(motion.speedMs).toBeGreaterThan(entrySpeed * 0.6)
          } else if (dead) powered = motion.tractionEffort !== 0
        }
        expect(dead).toBeGreaterThan(30)
        expect(powered).toBe(true)
      }
    }
  })

  it('brings the fan back before the compressor', () => {
    expect(cabinAirStage(-Infinity)).toEqual({ fan: false, compressor: false })
    expect(cabinAirStage(2)).toEqual({ fan: true, compressor: false })
    expect(cabinAirStage(20)).toEqual({ fan: true, compressor: true })
  })
})

import { describe, expect, it } from 'vitest'
import {
  TRAIN_MODEL_LIST,
  TRAIN_MODEL_REGISTRY,
  getTrainDesignTopSpeedKmh
} from '../../rolling-stock/TrainModelRegistry'
import type { FleetModelId } from '../../rolling-stock/TrainModelSpec'
import { DEFAULT_CRUISE_KMH, StationMotion } from '../../stations/StationMotion'
import { GLOBAL_LEGS } from '../../world/GlobalRailNetwork'
import { sampleSubseaTunnelBounds } from '../../world/WorldSpline'
import { DAVIS_BORDER, DAVIS_DIVE_PLAN } from '../../world/polar/davisDesign'
import { planGenericOceanCrossing, planOceanCrossingDive } from '../../world/oceanCrossingPacing'

const davisLeg = GLOBAL_LEGS.find((l) => l.fromStationId === 'qikiqtarjuaq')!
const [davisPortalStart, davisPortalEnd] = davisLeg.tunnelRangeInLeg!
const beringLeg = GLOBAL_LEGS.find((l) => l.toStationId === 'wales-nome-portal')!
const saguenayLeg = GLOBAL_LEGS.find((l) => l.toStationId === 'tadoussac')!

const EXPECTED_TOP_SPEEDS: Record<FleetModelId, number> = {
  'sbb-giruno-rabe501': 250,
  'amtrak-avelia-liberty': 300,
  'sncf-tgv-m': 320,
  'cr220j-fuxing': 200,
  'crh2e-longitudinal': 250,
  'jr285-sunrise': 130,
  'tgv-lyria': 320,
  'amtrak-acela': 266
}

describe('subsea tunnel design top speed physics', () => {
  it('defines real manufacturer designTopSpeedKmh for every rolling-stock model', () => {
    for (const spec of TRAIN_MODEL_LIST) {
      expect(spec.designTopSpeedKmh).toBe(EXPECTED_TOP_SPEEDS[spec.id])
      expect(getTrainDesignTopSpeedKmh(spec.id)).toBe(EXPECTED_TOP_SPEEDS[spec.id])
    }
    expect(Object.keys(TRAIN_MODEL_REGISTRY).length).toBe(Object.keys(EXPECTED_TOP_SPEEDS).length)
  })

  it.each([
    ['sbb-giruno-rabe501', 250],
    ['amtrak-avelia-liberty', 300],
    ['sncf-tgv-m', 320],
    ['cr220j-fuxing', 200],
    ['jr285-sunrise', 130]
  ] as const)(
    'ramps %s to its %d km/h design top speed inside Davis Strait and cruises smoothly',
    (trainId, topKmh) => {
      const motion = new StationMotion(davisLeg.startS + davisPortalStart - 600, DEFAULT_CRUISE_KMH)
      motion.setTrainModelId(trainId)
      motion.jumpToCruisingS(davisLeg.startS + davisPortalStart - 600)

      const entryKmh = motion.getSnapshot().speedKmh
      expect(entryKmh).toBeLessThanOrEqual(195)

      let cruiseMinKmh = Infinity
      let cruiseMaxKmh = 0
      let worstAccel = 0
      let prevMs = motion.speedMs
      const dt = 0.1

      for (let step = 0; step < 9000; step++) {
        motion.step(dt)
        const snap = motion.getSnapshot()
        worstAccel = Math.max(worstAccel, Math.abs(motion.speedMs - prevMs) / dt)
        prevMs = motion.speedMs
        const localM = snap.s - davisLeg.startS
        if (localM >= davisPortalStart + 18_000 && localM <= davisPortalStart + 26_000) {
          cruiseMinKmh = Math.min(cruiseMinKmh, snap.speedKmh)
          cruiseMaxKmh = Math.max(cruiseMaxKmh, snap.speedKmh)
        }
        if (localM > davisPortalStart + 26_500) break
      }

      expect(worstAccel).toBeLessThan(1.35)
      expect(cruiseMaxKmh).toBeGreaterThanOrEqual(topKmh - 2)
      expect(cruiseMaxKmh).toBeLessThanOrEqual(topKmh + 2)
      expect(cruiseMinKmh).toBeGreaterThanOrEqual(topKmh - 18)
    }
  )

  it.each([
    ['sbb-giruno-rabe501', 250, 1],
    ['sncf-tgv-m', 320, 1],
    ['amtrak-avelia-liberty', 300, -1]
  ] as const)(
    'smoothly decelerates %s from %d km/h before exiting the subsea tunnel (heading %d)',
    (trainId, topKmh, heading) => {
      const exitPortal = heading > 0 ? davisPortalEnd : davisPortalStart
      const startLocalM = exitPortal - heading * 14_000
      const motion = new StationMotion(davisLeg.startS + startLocalM, DEFAULT_CRUISE_KMH)
      motion.setTrainModelId(trainId)
      motion.jumpToCruisingS(davisLeg.startS + startLocalM, heading)

      expect(motion.getSnapshot().speedKmh).toBeGreaterThanOrEqual(topKmh - 2)

      let speedAtExitPortalKmh = -1
      let worstDecel = 0
      let prevMs = motion.speedMs
      const dt = 0.05

      for (let step = 0; step < 8000; step++) {
        motion.step(dt)
        const snap = motion.getSnapshot()
        worstDecel = Math.max(worstDecel, (prevMs - motion.speedMs) / dt)
        prevMs = motion.speedMs
        const distToExit = heading * (exitPortal - (snap.s - davisLeg.startS))
        if (speedAtExitPortalKmh < 0 && distToExit <= 0) {
          speedAtExitPortalKmh = snap.speedKmh
          break
        }
      }

      expect(speedAtExitPortalKmh).toBeGreaterThan(100)
      expect(speedAtExitPortalKmh).toBeLessThanOrEqual(175)
      expect(worstDecel).toBeLessThan(1.35)
    }
  )

  it('steps down smoothly from 320 km/h into the 45 km/h Davis Strait border neutral coast and re-accelerates back to 320 km/h', () => {
    const borderS = davisLeg.startS + DAVIS_BORDER
    const motion = new StationMotion(borderS - 10_000, DEFAULT_CRUISE_KMH)
    motion.setTrainModelId('sncf-tgv-m')
    motion.jumpToCruisingS(borderS - 10_000, 1)

    expect(motion.getSnapshot().speedKmh).toBeGreaterThanOrEqual(318)

    let neutralTicks = 0
    let minNeutralKmh = Infinity
    let maxNeutralKmh = 0
    let maxNeutralEffort = 0
    let neutralAllPowerZero = true
    let recoveredPeakKmh = 0
    let worstStepDecel = 0
    let prevMs = motion.speedMs
    const dt = 0.05

    for (let step = 0; step < 16_000; step++) {
      motion.step(dt)
      const snap = motion.getSnapshot()
      worstStepDecel = Math.max(worstStepDecel, (prevMs - motion.speedMs) / dt)
      prevMs = motion.speedMs
      const relM = snap.s - borderS

      if (snap.inNeutralSection) {
        neutralTicks++
        minNeutralKmh = Math.min(minNeutralKmh, snap.speedKmh)
        maxNeutralKmh = Math.max(maxNeutralKmh, snap.speedKmh)
        maxNeutralEffort = Math.max(maxNeutralEffort, Math.abs(snap.tractionEffort))
        if (snap.borderPowerFactor !== 0) neutralAllPowerZero = false
      }
      if (relM > 1_000) {
        recoveredPeakKmh = Math.max(recoveredPeakKmh, snap.speedKmh)
      }
      if (relM >= 18_000) break
    }

    expect(neutralTicks).toBeGreaterThan(250)
    expect(minNeutralKmh).toBeGreaterThanOrEqual(40)
    expect(maxNeutralKmh).toBeLessThanOrEqual(50)
    expect(maxNeutralEffort).toBe(0)
    expect(neutralAllPowerZero).toBe(true)
    expect(worstStepDecel).toBeLessThan(1.45)
    expect(recoveredPeakKmh).toBeGreaterThanOrEqual(318)
  })

  it('keeps mountain tunnels moderated and still obeys the 60 km/h station zone inside Saguenay arrival bore', () => {
    const mountainLeg = GLOBAL_LEGS.find((l) => l.tunnelStyle === 'mountain' && l.tunnelRangeInLeg !== null)!
    const mtMidS = mountainLeg.startS + (mountainLeg.tunnelRangeInLeg![0] + mountainLeg.tunnelRangeInLeg![1]) * 0.5
    expect(sampleSubseaTunnelBounds(mtMidS).inSubsea).toBe(false)

    const mtMotion = new StationMotion(mtMidS, DEFAULT_CRUISE_KMH)
    mtMotion.setTrainModelId('sncf-tgv-m')
    mtMotion.jumpToCruisingS(mtMidS)
    expect(mtMotion.getSnapshot().effectiveTargetKmh).toBeLessThanOrEqual(160)

    // Saguenay Fjord subsea bore ends 164 m before Tadoussac — must stay capped at 60 km/h inside the 5 km station zone.
    const nearTadoussacS = saguenayLeg.endS - 3_800
    expect(sampleSubseaTunnelBounds(nearTadoussacS).inSubsea).toBe(true)
    const sagMotion = new StationMotion(nearTadoussacS, DEFAULT_CRUISE_KMH)
    sagMotion.setTrainModelId('sncf-tgv-m')
    sagMotion.jumpToCruisingS(nearTadoussacS)
    expect(sagMotion.getSnapshot().effectiveTargetKmh).toBeLessThanOrEqual(61)
  })

  it('dives early on Davis Strait and generic future ocean crossings while keeping borders intact', () => {
    expect(DAVIS_DIVE_PLAN.westPortalM).toBeLessThan(12_000)
    expect(DAVIS_DIVE_PLAN.boreLengthM).toBeGreaterThan(440_000)
    expect(DAVIS_DIVE_PLAN.borderLocalS).toBe(DAVIS_BORDER)

    const [b0, b1] = beringLeg.tunnelRangeInLeg!
    expect(b0).toBeLessThanOrEqual(12_000)
    expect(b1 - b0).toBeGreaterThan(beringLeg.lengthM * 0.7)
    expect(beringLeg.viaductRangeInLeg[1]).toBeLessThan(b0)

    const custom = planOceanCrossingDive({ legLengthM: 213_422, approachBridgeM: 10_000 })
    expect(custom.westTipM).toBeCloseTo(10_000, -1)
    expect(custom.boreLengthM).toBeGreaterThan(185_000)

    const generic = planGenericOceanCrossing(400_000, 5200)
    expect(generic.tunnelRangeInLeg[0]).toBe(12_000)
    expect(generic.tunnelRangeInLeg[1]).toBe(388_000)
    expect(generic.viaductRangeInLeg[1]).toBeLessThan(generic.tunnelRangeInLeg[0])
  })
})

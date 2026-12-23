import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three/webgpu'
import { advanceMotionInBackground } from '../core/backgroundAdvance'
import { PortlandMotion, TURN_SEC } from '../stations/PortlandMotion'
import { PORTLAND_ROUTE_ID, loadPersistedJourneyProgress, savePersistedJourneyProgress } from '../store/trainStore'
import { SOUTH, SOUTH_S } from '../world/boston/BostonService'
import { portlandGeometry as rail } from '../world/boston/portland/geometry'
import { PORTLAND_MAX_MS, portlandLimitMs } from '../world/boston/portland/speed'
import { WorldSpline } from '../world/WorldSpline'
import { TERMINUS_CAR_PITCH_M } from '../world/terminus'

function reload(motion: PortlandMotion) {
  const disk = new Map<string, string>()
  savePersistedJourneyProgress({ routeDistanceM: motion.s, boston: motion.bostonProgress(), visitedStationIds: ['boston-south'] }, {
    setItem: (key, value) => { disk.set(key, value) },
  })
  const saved = loadPersistedJourneyProgress({ getItem: key => disk.get(key) ?? null })!
  return new PortlandMotion(saved.routeDistanceM, 192, saved.boston)
}

describe('Boston–Portland in the normal ride', () => {
  it('departs track 4, turns at Worcester by itself, and ends at the mapped Portland site', () => {
    let motion = new PortlandMotion(SOUTH_S, 192)
    expect(motion.getNextStation().stationId).toBe('boston-south')
    expect(motion.getSnapshot().doorsOpen).toBe(false)
    motion.step(240)
    expect(motion.s).toBeLessThan(SOUTH_S)
    motion = reload(motion)
    expect(motion.bostonProgress().route).toBe(PORTLAND_ROUTE_ID)
    while (motion.stage !== 'secured') expect(motion.step(1).arrivedAtStation).toBeUndefined()
    const spline = new WorldSpline(motion.s)
    spline.bostonDeparture = true
    spline.portland = motion.portlandRoute
    const carriagePoses = () => Array.from({ length: 16 }, (_, index) => [6, -6].map(bogie =>
      spline.sampleWorldPosition(motion.s + (1 - index) * TERMINUS_CAR_PITCH_M + bogie)))
    const before = carriagePoses()
    const turnS = motion.s
    expect(turnS).toBe(SOUTH_S - rail.stop)
    motion = reload(motion)
    expect(motion.stage).toBe('secured')
    motion.step(TURN_SEC * 0.6)
    expect(motion.stage).toBe('changed')
    motion = reload(motion)
    expect(motion.stage).toBe('changed')
    expect(motion.s).toBe(turnS)
    spline.portland = motion.portlandRoute
    for (const [index, car] of carriagePoses().entries()) {
      expect(car[0].distanceTo(before[index][0])).toBeLessThan(1e-8)
      expect(car[1].distanceTo(before[index][1])).toBeLessThan(1e-8)
    }
    motion.step(TURN_SEC * 0.4 + 90)
    expect(motion.stage).toBe('north')
    expect(motion.s).toBeGreaterThan(turnS)
    expect(motion.speedMs).toBeGreaterThan(15)
    expect(motion.speedMs).toBeLessThanOrEqual(portlandLimitMs('north', motion.portlandRoute.distance) + 0.05)
    motion = reload(motion)
    const visited = advanceMotionInBackground(motion, 24 * 3600)
    expect(visited.stationsPassed).toBe(1)
    expect(motion.atServiceEnd()).toBe(true)
    expect(motion.getSnapshot().doorsOpen).toBe(false)
    expect(motion.portlandRoute.journeyDistance).toBeCloseTo(311_051.717 - 60, 2)
    const geo = motion.portlandRoute.geo(new Vector3())
    expect(Math.hypot(geo.lat - 43.6533124, (geo.lon + 70.2913568) * Math.cos(43.65 * Math.PI / 180)) * 111_195).toBeCloseTo(60, 0)
    const finalS = motion.s
    motion.departNow()
    expect(reload(motion).s).toBe(finalS)
    const roundoff = motion.bostonProgress()
    expect(roundoff.route).toBe(PORTLAND_ROUTE_ID)
    if (roundoff.route !== PORTLAND_ROUTE_ID) throw new Error('Missing Portland save')
    // Browser and Node may round the long surveyed path at different final bits.
    const crossRuntimeSave = { ...roundoff, d: roundoff.d + 0.000001 }
    const reloaded = new PortlandMotion(finalS, 192, crossRuntimeSave)
    expect(reloaded.atServiceEnd()).toBe(true)
    expect(reloaded.s).toBe(finalS)
  })

  it('shows one ride from Boston to Portland, at line speed, with one arrival', () => {
    const motion = new PortlandMotion(SOUTH_S, 192)
    motion.departNow()
    const total = motion.secondsToPortland()
    let seconds = 0, last = Infinity, worst = 0, arrived: string | undefined
    const fastest = { worcester: 0, north: 0 }, approaching: string[] = []
    while (!arrived && seconds < 5 * 3600) {
      const events = motion.step(1 / 45)
      arrived = events.arrivedAtStation?.stationId
      if (events.approachingStation) approaching.push(events.approachingStation.stationId)
      seconds += 1 / 45
      const leg = motion.portlandRoute.leg
      fastest[leg] = Math.max(fastest[leg], motion.speedMs)
      const snap = motion.getSnapshot()
      if (!arrived && (snap.nextStation.name !== 'Portland (ME)' || snap.phase === 'dwelling' || snap.distanceToNextStationM > last)) {
        throw new Error(`Another stop is on show at ${motion.portlandRoute.distance}`)
      }
      last = snap.distanceToNextStationM
      worst = Math.max(worst, Math.abs(total - seconds - motion.secondsToPortland()))
      if (motion.stage === 'launch') continue
      if (motion.accelerationMs2 < -0.5201) throw new Error(`Hard brake at ${motion.portlandRoute.distance}`)
      if (motion.speedMs > portlandLimitMs(leg, motion.portlandRoute.distance) + 0.05) {
        throw new Error(`Over the limit at ${motion.portlandRoute.distance}`)
      }
    }
    expect(arrived).toBe('portland-me')
    expect(approaching).toEqual(['portland-me'])
    expect(last).toBe(0)
    expect(worst).toBeLessThan(180)
    expect(fastest.worcester).toBeCloseTo(PORTLAND_MAX_MS, 3)
    expect(fastest.north).toBeCloseTo(PORTLAND_MAX_MS, 3)
    expect(seconds / 3600).toBeGreaterThan(1.8)
    expect(seconds / 3600).toBeLessThan(2.1)
    const kmh = (leg: 'worcester' | 'north', d: number) => portlandLimitMs(leg, d) * 3.6
    expect(kmh('north', -114_000)).toBeCloseTo(200, 3)
    // The freight line and the platforms without a stop.
    expect(kmh('north', 60_000)).toBeLessThanOrEqual(160.001)
    expect(kmh('north', -116_367)).toBeCloseTo(160, 3)
    // Curves of 210 m at the switch and at the wye of Ayer.
    expect(kmh('north', 71_300)).toBeLessThan(90)
    expect(kmh('north', 26_147)).toBeLessThan(90)
  }, 30_000)

  it('moves a ride saved past the new Portland stop back to it', () => {
    for (const [stage, d, speedMs] of [['end', rail.site, 0], ['north', rail.site + 20.5, 3]] as const) {
      const motion = new PortlandMotion(SOUTH_S - d, 192, { route: PORTLAND_ROUTE_ID, stage, d, direction: -1, next: SOUTH + 2,
        carry: 0, phase: stage === 'end' ? 'dwelling' : 'braking', speedMs, dwell: 0, hold: stage === 'end' })
      expect(motion.atServiceEnd()).toBe(true)
      expect(motion.portlandRoute.distance).toBe(rail.end)
      expect(motion.speedMs).toBe(0)
      expect(reload(motion).s).toBe(motion.s)
    }
  })

  it('keeps the place of a ride saved under the old 10 mph cap', () => {
    for (const [stage, d, direction, next] of [
      ['west', 40_000.25, 1, SOUTH + 1], ['north', -100_000.5, -1, SOUTH + 2],
    ] as const) {
      const motion = new PortlandMotion(SOUTH_S - d, 192, { route: PORTLAND_ROUTE_ID, stage, d, direction, next,
        carry: 0.25, phase: 'cruising', speedMs: 10 * 0.44704, dwell: 0, hold: false })
      expect(motion.portlandRoute.distance).toBe(d)
      expect(motion.stage).toBe(stage)
      const eta = motion.secondsToPortland()
      motion.step(120)
      expect(motion.speedMs).toBeGreaterThan(10 * 0.44704)
      expect(eta - motion.secondsToPortland()).toBeGreaterThan(110)
      expect(eta - motion.secondsToPortland()).toBeLessThan(130)
    }
  })

  it('loads a ride saved at Worcester when it still was a stop', () => {
    for (const [stage, direction] of [['secured', 1], ['changed', -1]] as const) {
      const motion = new PortlandMotion(SOUTH_S - rail.stop, 192, { route: PORTLAND_ROUTE_ID, stage, d: rail.stop, direction,
        next: SOUTH + 1, carry: 0, phase: 'dwelling', speedMs: 0, dwell: 0, hold: true })
      expect(motion.stage).toBe(stage)
      expect(motion.getNextStation().name).toBe('Portland (ME)')
      motion.step(TURN_SEC + 10)
      expect(motion.stage).toBe('north')
      expect(motion.s).toBeGreaterThan(SOUTH_S - rail.stop)
    }
  })

  it('restores a save on the shared approach and restarts a retired departure beyond the fork', () => {
    const old = { route: 'south-nec-v1' as const, next: SOUTH + 1, phase: 'cruising' as const,
      speedMs: 3, dwell: 0, hold: false }
    expect(new PortlandMotion(SOUTH_S - 500, 192, old).s).toBe(SOUTH_S - 500)
    expect(new PortlandMotion(SOUTH_S - 4_000, 192, old).s).toBe(SOUTH_S)
  })
})

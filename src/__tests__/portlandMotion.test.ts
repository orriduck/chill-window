import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { Vector3 } from 'three/webgpu'
import { advanceMotionInBackground } from '../core/backgroundAdvance'
import { PortlandMotion } from '../stations/PortlandMotion'
import { PORTLAND_ROUTE_ID, loadPersistedJourneyProgress, savePersistedJourneyProgress } from '../store/trainStore'
import { SOUTH, SOUTH_S } from '../world/boston/BostonService'
import { portlandStationSites } from '../world/boston/portland/route'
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
  it('ships one bounded station model per mapped asset', () => {
    const dir = new URL('../world/boston/portland/stationModels/', import.meta.url)
    const names = portlandStationSites.map(({ pack }) => `${pack}.hero.glb`).sort()
    expect(readdirSync(dir).sort()).toEqual(names)
    for (const name of names) {
      const bytes = readFileSync(new URL(name, dir))
      expect(bytes.length, name).toBeLessThanOrEqual(400 * 1024)
      expect(gzipSync(bytes).length, name).toBeLessThanOrEqual(160 * 1024)
      const gltf = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString())
      const draws = gltf.meshes.reduce((n: number, mesh: { primitives: unknown[] }) => n + mesh.primitives.length, 0)
      expect(draws, name).toBeLessThanOrEqual(12)
      expect(gltf.images ?? [], name).toHaveLength(0)
    }
  })

  it('departs track 4, requires a stationary cab change, and ends at the mapped Portland site', () => {
    let motion = new PortlandMotion(SOUTH_S, 192)
    expect(motion.getNextStation().stationId).toBe('boston-south')
    expect(motion.getSnapshot().doorsOpen).toBe(false)
    motion.step(240)
    expect(motion.s).toBeLessThan(SOUTH_S)
    motion = reload(motion)
    expect(motion.bostonProgress().route).toBe(PORTLAND_ROUTE_ID)
    advanceMotionInBackground(motion, 24 * 3600)
    expect(motion.getNextStation().stationId).toBe('worcester-turn')
    expect(motion.speedMs).toBe(0)
    expect(motion.stage).toBe('secured')
    expect(motion.toggleHold()).toBe(true)
    motion = reload(motion)
    const spline = new WorldSpline(motion.s)
    spline.bostonDeparture = true
    spline.portland = motion.portlandRoute
    const carriagePoses = () => Array.from({ length: 16 }, (_, index) => [6, -6].map(bogie =>
      spline.sampleWorldPosition(motion.s + (1 - index) * TERMINUS_CAR_PITCH_M + bogie)))
    const before = carriagePoses()
    const changeS = motion.s
    motion.departNow()
    expect(motion.s).toBe(changeS)
    expect(motion.stage).toBe('changed')
    for (const [index, car] of carriagePoses().entries()) {
      expect(car[0].distanceTo(before[index][0])).toBeLessThan(1e-8)
      expect(car[1].distanceTo(before[index][1])).toBeLessThan(1e-8)
    }
    motion = reload(motion)
    advanceMotionInBackground(motion, 180)
    expect(motion.s).toBe(changeS)
    motion.departNow()
    expect(motion.getNextStation().stationId).toBe('ptc')
    motion.step(90)
    expect(motion.s).toBeGreaterThan(changeS)
    expect(motion.speedMs).toBeCloseTo(portlandLimitMs('north', motion.portlandRoute.distance), 1)
    motion = reload(motion)
    advanceMotionInBackground(motion, 24 * 3600)
    expect(motion.atServiceEnd()).toBe(true)
    expect(motion.getSnapshot().doorsOpen).toBe(false)
    expect(motion.portlandRoute.journeyDistance).toBeCloseTo(311_051.717, 2)
    const geo = motion.portlandRoute.geo(new Vector3())
    expect(geo.lat).toBeCloseTo(43.6533124, 6)
    expect(geo.lon).toBeCloseTo(-70.2913568, 6)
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

  it('runs at line speed, slows for curves and junctions, and stops smoothly in under four hours', () => {
    const motion = new PortlandMotion(SOUTH_S, 192)
    let seconds = 0
    for (const leg of ['worcester', 'north'] as const) {
      let fastest = 0
      let arrived = false
      while (!arrived && seconds < 5 * 3600) {
        arrived = Boolean(motion.step(1 / 45).arrivedAtStation)
        seconds += 1 / 45
        fastest = Math.max(fastest, motion.speedMs)
        if (motion.stage === 'launch') continue
        if (motion.accelerationMs2 < -0.5201) throw new Error(`Hard brake at ${motion.portlandRoute.distance}`)
        if (motion.speedMs > portlandLimitMs(leg, motion.portlandRoute.distance) + 0.05) {
          throw new Error(`Over the limit at ${motion.portlandRoute.distance}`)
        }
      }
      expect(arrived).toBe(true)
      expect(fastest).toBeCloseTo(PORTLAND_MAX_MS, 3)
      motion.departNow()
      motion.departNow()
    }
    expect(motion.atServiceEnd()).toBe(true)
    expect(seconds / 3600).toBeGreaterThan(3)
    expect(seconds / 3600).toBeLessThan(4)
    const mph = (leg: 'worcester' | 'north', d: number) => portlandLimitMs(leg, d) / 0.44704
    expect(mph('north', -156_000)).toBeCloseTo(79, 3)
    expect(mph('north', 26_147)).toBeLessThanOrEqual(25)
    expect(mph('north', -13_500)).toBeLessThanOrEqual(30)
    expect(mph('worcester', 71_500)).toBeLessThanOrEqual(30)
  }, 30_000)

  it('keeps the place of a ride saved under the old 10 mph cap', () => {
    for (const [stage, d, direction, next] of [
      ['west', 40_000.25, 1, SOUTH + 1], ['north', -100_000.5, -1, SOUTH + 2],
    ] as const) {
      const motion = new PortlandMotion(SOUTH_S - d, 192, { route: PORTLAND_ROUTE_ID, stage, d, direction, next,
        carry: 0.25, phase: 'cruising', speedMs: 10 * 0.44704, dwell: 0, hold: false })
      expect(motion.portlandRoute.distance).toBe(d)
      expect(motion.stage).toBe(stage)
      const eta = motion.secondsToNextStation()
      motion.step(120)
      expect(motion.speedMs).toBeGreaterThan(10 * 0.44704)
      expect(eta - motion.secondsToNextStation()).toBeGreaterThan(110)
      expect(eta - motion.secondsToNextStation()).toBeLessThan(130)
    }
  })

  it('restores a save on the shared approach and restarts a retired departure beyond the fork', () => {
    const old = { route: 'south-nec-v1' as const, next: SOUTH + 1, phase: 'cruising' as const,
      speedMs: 3, dwell: 0, hold: false }
    expect(new PortlandMotion(SOUTH_S - 500, 192, old).s).toBe(SOUTH_S - 500)
    expect(new PortlandMotion(SOUTH_S - 4_000, 192, old).s).toBe(SOUTH_S)
  })
})

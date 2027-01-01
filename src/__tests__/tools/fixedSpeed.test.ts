import { Vector3 } from 'three/webgpu'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { advanceMotionInBackground } from '../../core/backgroundAdvance'
import { createDebugControls, type DebugControlsContext, type DebugState } from '../../debug/debugControls'
import { PortlandMotion } from '../../stations/PortlandMotion'
import { StationMotion } from '../../stations/StationMotion'
import { useTrainStore } from '../../store/trainStore'
import { CAR_COUNT, TrainConsist } from '../../train/TrainConsist'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { loadScapes } from '../../world/legScape'
import { OPEN_SECTIONS } from '../../world/openStations'
import { WorldSpline } from '../../world/WorldSpline'

beforeAll(loadScapes)

const FRAME_SEC = 1 / 45

function dockedAt(id: string, heading: 1 | -1 = 1) {
  const index = getStationIndexById(id), section = OPEN_SECTIONS.find((s) => s.includes(id))!
  const motion = section.includes('boston-south') ? new PortlandMotion(getStationStopS(index), 192) : new StationMotion(getStationStopS(index))
  motion.startFromStation(index - 1, heading)
  return motion
}

const toNext = (motion: StationMotion) => motion.getSnapshot().distanceToNextStationM
const nextId = (motion: StationMotion) => motion.getNextStation().stationId

describe('fixed speed', () => {
  it('leaves the platform at once at that speed, also on hold and before the next leg is loaded', () => {
    const motion = dockedAt('sargans')
    motion.setHold(true)
    motion.legReady = false
    motion.setFixedKmh(0)
    motion.step(30)
    expect(motion.getSnapshot()).toMatchObject({ phase: 'dwelling', speedMs: 0, doorsOpen: true })
    motion.setFixedKmh(300)
    const s = motion.s
    expect(motion.step(FRAME_SEC)).toEqual({})
    expect(motion.s - s).toBeCloseTo(300 / 3.6 * FRAME_SEC, 6)
    expect(motion.getSnapshot()).toMatchObject({ phase: 'cruising', doorsOpen: false, accelerationMs2: 0 })
    expect(motion.fixedEtaSec()).toBe(Math.ceil(toNext(motion) / (300 / 3.6)))
  })

  it.each(OPEN_SECTIONS.map((section) => [section[0], section] as const))('drives through every stop and turns at both ends without a jump: section of %s', (_, section) => {
    const motion = dockedAt(section[0]), spline = new WorldSpline(motion.s), frameM = 300 / 3.6 * FRAME_SEC
    const consist = new TrainConsist(null), still = { dt: 0, elapsed: 0, speedMs: 0, accelerationMs2: 0, daylightFactor: 1, weather: 'clear' as const, skyHorizon: {} as never,
      cameraMode: 'exterior' as const, cameraWorldPos: new Vector3(), activeCarriage: 'lounge' as const, cabinLampsOn: true, stoveLit: false, curtainsClosed: false }
    const place = () => {
      spline.heading = motion.heading
      consist.update(spline, motion.s, still)
      return Array.from({ length: CAR_COUNT }, (_, i) => consist.getCarWorldPose(i).position.clone())
    }
    const farthest = (a: Vector3[], b: Vector3[]) => Math.max(...a.map((p, i) => p.distanceTo(b[i])))
    motion.setFixedKmh(300)
    motion.step(FRAME_SEC)
    spline.follow(motion)
    const calls = [nextId(motion)], faults: string[] = []
    let last: Vector3[] | null = null
    while (calls.length < 2 * section.length) {
      const near: boolean = toNext(motion) < 60 || last !== null && motion.distanceToNearestStop() < 60
      const before = near ? last ?? place() : null
      const events = motion.step(near ? FRAME_SEC : Math.max(FRAME_SEC, (toNext(motion) - 50) / (300 / 3.6)))
      spline.follow(motion)
      if (Object.keys(events).length || motion.speedMs !== 300 / 3.6 || motion.phase !== 'cruising') faults.push(`${nextId(motion)} ${motion.phase}`)
      last = near ? place() : null
      if (before && last && farthest(before, last) > frameM + 0.05) faults.push(`${nextId(motion)} ${farthest(before, last).toFixed(2)} m`)
      if (nextId(motion) !== calls[calls.length - 1]) calls.push(nextId(motion))
    }
    expect(faults).toEqual([])
    expect(calls).toEqual([...section.slice(1), ...section.slice(0, -1).reverse(), section[1], section[2]])
  }, 60_000)

  it.each([['zurich-hb', 1], ['boston-south', 1], ['portland-me', 1], ['brunswick', -1], ['quebec-city', 1]] as const)('goes back to normal driving and stops at the first station it can reach, from %s', (from, heading) => {
    for (const [kmh, aheadM] of [[0, 2_500], [0, 30], [20, 5_000], [120, 800], [120, 30], [300, 9_000], [300, 2_500]]) {
      const motion = dockedAt(from, heading)
      motion.setFixedKmh(300)
      motion.step(FRAME_SEC)
      motion.step((toNext(motion) - aheadM) / (300 / 3.6))
      motion.setFixedKmh(kmh)
      motion.step(FRAME_SEC)
      const near = nextId(motion), reachable = (kmh / 3.6) ** 2 / (2 * 0.52) < toNext(motion) * 0.98
      const overruns = (kmh / 3.6) ** 2 / (2 * 0.52) > toNext(motion)
      motion.setFixedKmh(null)
      let arrived: string | undefined, hardest = 0
      for (let i = 0; !arrived && i < 400_000; i++) {
        const v = motion.speedMs
        arrived = motion.step(0.1).arrivedAtStation?.stationId
        if (!arrived && motion.phase !== 'dwelling') hardest = Math.max(hardest, Math.abs(motion.speedMs - v) / 0.1)
      }
      const label = `${kmh} km/h, ${aheadM} m before ${near}`
      if (reachable) expect(arrived, label).toBe(near)
      if (overruns) expect(arrived, label).not.toBe(near)
      expect(arrived, label).toBeDefined()
      expect(hardest, label).toBeLessThan(1.6)
    }
  }, 60_000)

  it('holds the speed in a hidden tab too', () => {
    const motion = dockedAt('sargans')
    motion.setFixedKmh(0)
    advanceMotionInBackground(motion, 600)
    expect(motion.s).toBe(getStationStopS(getStationIndexById('sargans')))
    motion.setFixedKmh(100)
    advanceMotionInBackground(motion, 60)
    const before = toNext(motion)
    advanceMotionInBackground(motion, 1800)
    expect(before - toNext(motion)).toBeCloseTo(50_000, 3)
  })
})

describe('fixed speed switch', () => {
  afterEach(() => { vi.unstubAllGlobals(); useTrainStore.setState({ debugMode: false, fixedSpeedKmh: null }) })

  const controls = () => createDebugControls({
    read: () => ({ speed: { current: 0, override: useTrainStore.getState().fixedSpeedKmh } }) as DebugState,
    seats: () => [],
    speed: useTrainStore.getState().setFixedSpeedKmh,
    reset: () => useTrainStore.getState().setFixedSpeedKmh(null)
  } as unknown as DebugControlsContext)

  it('takes a speed or null from the debug command, and reset clears it', () => {
    const { run } = controls()
    expect(run([{ op: 'speed', value: 250 }, { op: 'read' }, { op: 'speed', value: null }, { op: 'speed', value: 0 }, { op: 'reset' }])
      .map((state) => state.speed.override)).toEqual([250, 250, null, 0, null])
    for (const value of [-1, 301, NaN, '200', undefined]) expect(() => run({ op: 'speed', value } as never)).toThrow('speed')
  })

  it('goes off with developer mode and leaves the saved ride alone', () => {
    const setItem = vi.fn()
    vi.stubGlobal('localStorage', { getItem: () => null, setItem })
    useTrainStore.getState().setDebugMode(true)
    useTrainStore.getState().setFixedSpeedKmh(200)
    useTrainStore.getState().toggleDebugMode()
    expect(useTrainStore.getState().fixedSpeedKmh).toBeNull()
    useTrainStore.getState().setCameraMode('exterior')
    expect(setItem).not.toHaveBeenCalled()
  })
})

import { uniform } from 'three/tsl'
import { Vector3 } from 'three/webgpu'
import { beforeAll, expect, it } from 'vitest'
import { PortlandMotion } from '../../stations/PortlandMotion'
import { StationMotion } from '../../stations/StationMotion'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { loadScapes } from '../../world/legScape'
import { WorldSpline } from '../../world/WorldSpline'
import { SOUTH_S } from '../../world/boston/BostonService'
import { OPEN_SECTIONS } from '../../world/openStations'
import { StationSurroundingsSystem } from '../../world/stations/StationSurroundings'
import { CAR_COUNT, TrainConsist } from '../../train/TrainConsist'

beforeAll(loadScapes)

const FRAME_SEC = 1 / 45
const NEAR_M = 60
/** A turned car keeps its middle, so each car counts with a place in its middle and one towards its front. */
const FRONT = new Vector3(0, 0, 8)

/** Runs from the first stop to the end of the section and back, and checks each frame near a stop. */
function rideThrough(section: readonly string[]) {
  const start = getStationStopS(getStationIndexById(section[0]))
  const motion = section.includes('boston-south') ? new PortlandMotion(start, 192) : new StationMotion(start)
  motion.startFromStation(getStationIndexById(section[0]) - 1)
  const spline = new WorldSpline(motion.s), calls: string[] = [], jumps: string[] = []
  const consist = new TrainConsist(null), still = { dt: 0, elapsed: 0, speedMs: 0, accelerationMs2: 0, daylightFactor: 1, weather: 'clear' as const, skyHorizon: {} as never,
    cameraMode: 'exterior' as const, cameraWorldPos: new Vector3(), activeCarriage: 'lounge' as const, cabinLampsOn: true, stoveLit: false, curtainsClosed: false }
  const place = () => {
    spline.heading = motion.heading
    consist.update(spline, motion.s, still)
    return Array.from({ length: CAR_COUNT }, (_, i) => consist.getCarWorldPose(i)).flatMap(({ position, quaternion }) =>
      [position, position.clone().add(FRONT.clone().applyQuaternion(quaternion))])
  }
  const inner = new Set(section.slice(1, -1))
  let last: ReturnType<typeof place> | null = null, world = spline.getFrameVersion(), press = false
  for (let i = 0; calls.length < 2 * section.length - 2; i++) {
    if (i > 100_000 * section.length) throw Error('The train does not arrive')
    const { stationId } = motion.getCurrentStation() ?? motion.getNextStation(), snap = motion.getSnapshot()
    const near = motion.phase === 'dwelling' || snap.distanceToNextStationM < NEAR_M || (motion.phase === 'departing' && motion.getCurrentStation() !== null)
    if (!near) {
      motion.step(snap.distanceToNextStationM > NEAR_M + 200 ? 0.1 : FRAME_SEC)
      spline.follow(motion)
      last = null
      continue
    }
    if (!last) {
      last = place()
      world = spline.getFrameVersion()
    }
    // Fast-forward the stationary middle of a long dwell so 120s stops stay quick in CI.
    const midDwell = motion.phase === 'dwelling' && motion.speedMs === 0 && last !== null && motion.dwellRemainingSec > 2
      && !(press && motion.dwellRemainingSec < 20) && motion.dwellElapsedSec > 0.5
    if (midDwell) {
      const before = spline.getFrameVersion()
      motion.step(0.1)
      spline.follow(motion)
      if (inner.has(stationId) && spline.getFrameVersion() !== before) jumps.push(`${stationId} new world`)
      continue
    }
    // The rider starts every second departure with the button.
    if (motion.phase === 'dwelling' && press && motion.dwellRemainingSec < 20) {
      motion.departNow()
      press = false
    }
    const from = motion.speedMs, arrived = motion.step(FRAME_SEC).arrivedAtStation
    if (arrived) {
      calls.push(arrived.stationId)
      press = calls.length % 2 === 0
    }
    spline.follow(motion)
    const now = place(), most = Math.max(from, motion.speedMs) * FRAME_SEC + 0.05
    if (inner.has(stationId)) {
      const jump = Math.max(...now.map((p, k) => p.distanceTo(last![k])))
      if (jump > most) jumps.push(`${stationId} ${motion.phase} ${jump.toFixed(2)} m`)
      if (spline.getFrameVersion() !== world) jumps.push(`${stationId} new world`)
    }
    world = spline.getFrameVersion()
    last = now
  }
  return { calls, jumps }
}

// The long section now includes a further 4,212 km per round trip. Give
// each stop time for both approaches without skipping any simulation frames.
for (const section of OPEN_SECTIONS) {
  it(`goes on through each stop without a turn or a jump: ${section.join(' – ')}`, () => {
    const { calls, jumps } = rideThrough(section)
    expect(jumps).toEqual([])
    expect(calls).toEqual([...section.slice(1), ...section.slice(0, -1).reverse()])
  }, Math.max(300_000, section.length * 12_000))
}

it.each([['from Providence', false], ['from Portland', true]])('keeps South Station standing when the train %s goes on', async (_, onBranch) => {
  const branch = new PortlandMotion(SOUTH_S, 192), line = { s: SOUTH_S, bostonDeparture: false }
  const spline = new WorldSpline(SOUTH_S)
  const [before, after] = onBranch ? [branch, line] : [line, branch]
  spline.follow(before)
  let taken = 0
  const surface = { sampleTerrainHeight: () => 0, sampleGridTriangleHeight: () => ({ y: 0 }), evaluateWorldSurface: () => ({ nearestS: 0, lateralM: 0 }) }
  const station = new StationSurroundingsSystem(spline, surface, { uDaylight: uniform(1), uWetness: uniform(0), uSnowCover: uniform(0) }, null, () => {
    taken++
    return new Promise<string>(() => {})
  })
  station.update(SOUTH_S, FRAME_SEC)
  expect(spline.follow(after)).toBe(true)
  station.dropUnlessNear(SOUTH_S)
  station.update(SOUTH_S, FRAME_SEC)
  expect(taken).toBe(1)
  station.dispose()
})

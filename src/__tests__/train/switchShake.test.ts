import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { CameraRig } from '../../camera/CameraRig'
import { BODY_MOTION } from '../../train/bodyMotion'
import { TrainConsist, type ConsistVisualOptions } from '../../train/TrainConsist'
import { setLineSwitches } from '../../world/lineSwitches'
import { WorldSpline } from '../../world/WorldSpline'
import { fakeCanvas } from '../support/fakeCanvas'

const FROM = 14_000, SPEED = 30

/** The ride of 8 s; the switch lies under the rider's car after about 2 s. */
function ride(fps: number, withSwitch: boolean, lookRad = 0) {
  const spline = new WorldSpline(), consist = new TrainConsist(null), rig = new CameraRig(fakeCanvas(), 1.6)
  spline.recenterOriginImmediate(FROM)
  const riderS = (s: number) => consist.carArcS(s, consist.getCarriageIndex('lounge'))
  const opts = {
    dt: 1 / fps, elapsed: 0, speedMs: SPEED, accelerationMs2: 0, daylightFactor: 1, weather: 'clear', skyHorizon: new THREE.Color(), cameraMode: 'window',
    cameraWorldPos: new THREE.Vector3(), activeCarriage: 'lounge', cabinLampsOn: false, stoveLit: false, curtainsClosed: false, stationPhase: 'cruising'
  } as unknown as ConsistVisualOptions
  consist.update(spline, FROM, { ...opts, dt: 0 })
  if (withSwitch) setLineSwitches('test', [{ s: riderS(FROM) + 2 * SPEED, side: 1 }])
  rig.setMode('window', 'lounge', consist, spline, FROM, true)
  rig.setWindowFreelookAngles(lookRad, 0, true)
  const seat = new THREE.Vector3(), cabin = consist.getActiveCarriageRoot('lounge'), rows: { t: number; roll: number; hit: number; eye: THREE.Vector3; look: THREE.Quaternion }[] = []
  for (let i = 1; i <= 8 * fps; i++) {
    const s = FROM + (i / fps) * SPEED
    consist.update(spline, s, opts)
    rig.update(1 / fps, 0, consist, spline, s)
    cabin.updateMatrixWorld(true)
    rows.push({ t: i / fps, roll: consist.bodyRoll('lounge'), hit: consist.switchHit, eye: cabin.worldToLocal(seat.copy(rig.camera.position)).clone(), look: cabin.quaternion.clone().invert().multiply(rig.camera.quaternion) })
  }
  setLineSwitches('test', null)
  return rows
}

afterEach(() => setLineSwitches('test', null))

describe('the shake at a switch', () => {
  it('is small, starts when the wheels meet the switch and is gone after three seconds', () => {
    const plain = ride(45, false), shaken = ride(45, true), extra = shaken.map((r, i) => Math.abs(r.roll - plain[i].roll))
    const hits = shaken.filter((r) => r.hit > 0)
    expect(hits).toHaveLength(2)
    expect(Math.max(...extra.filter((_, i) => shaken[i].t < hits[0].t))).toBe(0)
    expect(Math.max(...extra)).toBeGreaterThan(0.001)
    expect(Math.max(...shaken.map((r) => Math.abs(r.roll)))).toBeLessThan(BODY_MOTION.maxRollRad)
    expect(Math.max(...extra.filter((_, i) => shaken[i].t > hits[1].t + 3))).toBeLessThan(0.0002)
  })

  it.each([0, Math.PI / 2, Math.PI])('moves the camera with the cabin, so the cabin stands still on the screen (turned by %f)', (lookRad) => {
    const [plain, shaken] = [ride(45, false, lookRad), ride(45, true, lookRad)]
    for (const [i, r] of shaken.entries()) {
      expect(r.eye.distanceTo(plain[i].eye)).toBeLessThan(1e-4)
      expect(r.look.angleTo(plain[i].look)).toBeLessThan(2e-4)
    }
  })

  it('is the same at 30 and at 60 frames a second', () => {
    const peak = (fps: number) => Math.max(...ride(fps, true).map((r) => Math.abs(r.roll)))
    expect(peak(30)).toBeCloseTo(peak(60), 3)
  })
})

import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { CameraRig, FAR_VIEW_BACK_M, FAR_VIEW_REAR_QUARTER_RAD } from '../../camera/CameraRig'
import { TrainConsist } from '../../train/TrainConsist'
import { WorldSpline } from '../../world/WorldSpline'

if (typeof (globalThis as Record<string, unknown>).DOMRect === 'undefined') {
  ;(globalThis as Record<string, unknown>).DOMRect = class DOMRect {
    constructor(public x = 0, public y = 0, public width = 0, public height = 0) {}
    get left() { return this.x }
    get top() { return this.y }
    get right() { return this.x + this.width }
    get bottom() { return this.y + this.height }
  }
}

function fakeCanvas(): HTMLCanvasElement {
  const doc = { addEventListener: () => {}, removeEventListener: () => {}, pointerLockElement: null }
  return {
    style: { cursor: '', touchAction: '' },
    clientWidth: 1440,
    clientHeight: 900,
    ownerDocument: doc,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1440, height: 900 }),
    getRootNode: () => doc,
    setAttribute: () => {},
    removeAttribute: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    setPointerCapture: () => {},
    releasePointerCapture: () => {}
  } as unknown as HTMLCanvasElement
}

describe('far oblique exterior camera', () => {
  it('orbits around the train on yaw only, keeping distance and height', () => {
    const rig = new CameraRig(fakeCanvas(), 1440 / 900)
    const spline = new WorldSpline()
    const consist = new TrainConsist(null)
    const s = 14000
    spline.recenterOriginImmediate(s)
    rig.setMode('exterior', 'lounge', consist, spline, s, true)
    const offsetAt = (yawRad: number) => {
      rig.setFarOrbitYaw(yawRad - FAR_VIEW_REAR_QUARTER_RAD, true)
      rig.update(1 / 45, 0, 50, consist, spline, s)
      const smp = spline.sampleLocal((consist.carArcS(s, 0) + consist.carArcS(s, consist.carArcOffsets.length - 1)) / 2)
      const off = rig.camera.position.clone().sub(smp.pos)
      const flat = new THREE.Vector3(smp.tangent.x, 0, smp.tangent.z).normalize()
      return { along: off.dot(flat), up: off.y, horiz: Math.hypot(off.x, off.z) }
    }
    const behind = offsetAt(0)
    const side = offsetAt(Math.PI / 2)
    expect(behind.along).toBeLessThan(-FAR_VIEW_BACK_M * 0.95)
    expect(Math.abs(side.along)).toBeLessThan(FAR_VIEW_BACK_M * 0.05)
    expect(side.horiz).toBeCloseTo(behind.horiz, 0)
    expect(side.up).toBeCloseTo(behind.up, 0)
  })
})

import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { resolveShortcutAction } from '../ui/keyboardShortcuts'
import { createDebugCamera, debugCameraRequested, resolveDebugPoint, type DebugCameraContext } from '../debug/debugCamera'

function fakeContext(applied: unknown[]): DebugCameraContext {
  const origin = new THREE.Vector3(1000, 0, -2000)
  const eye = new THREE.Vector3()
  const target = new THREE.Vector3()
  return {
    trainS: () => 500,
    originOffset: () => origin,
    sampleLocal: (s) => ({
      pos: new THREE.Vector3(0, 12, s),
      tangent: new THREE.Vector3(0, 0, 1),
      flatLeft: new THREE.Vector3(1, 0, 0)
    }),
    terrainY: () => 30,
    apply: (e, t, fov, follow) => {
      eye.copy(e)
      target.copy(t)
      applied.push({ fov, follow })
    },
    toWindow: () => applied.push('window'),
    read: () => ({ eye, target, fov: 50, mode: 'exterior' })
  }
}

describe('debug free camera', () => {
  it('only installs behind ?debugCamera=1, next to the player view keys', () => {
    expect(resolveShortcutAction({ key: '1' })).toBe('view-window')
    expect(resolveShortcutAction({ key: '2' })).toBe('view-exterior')
    expect(debugCameraRequested('?debugCamera=1')).toBe(true)
    expect(debugCameraRequested('?debug=1')).toBe(false)
  })

  it('resolves train-frame points along the track and world points through the origin offset', () => {
    const ctx = fakeContext([])
    const v = new THREE.Vector3()
    expect(resolveDebugPoint(ctx, { along: -40, left: 5, up: 3 }, v).toArray()).toEqual([5, 15, 460])
    expect(resolveDebugPoint(ctx, { along: 0, up: 1.7, aboveGround: true }, v).y).toBeCloseTo(31.7)
    expect(resolveDebugPoint(ctx, [1010, 5, -1990], v).toArray()).toEqual([10, 5, 10])
  })

  it('follows the train for train-frame poses and pins world poses', () => {
    const applied: unknown[] = []
    const cam = createDebugCamera(fakeContext(applied))
    const pose = cam.set({ position: { along: -10, up: 4 }, lookAt: { along: 50 } })
    expect(pose.position).toEqual([1000, 16, -1510])
    cam.set({ position: [0, 100, 0], lookAt: [0, 0, 100], fov: 30 })
    cam.preset('window')
    expect(applied).toEqual([{ fov: 50, follow: true }, { fov: 30, follow: false }, 'window'])
  })
})

import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { setTrackClearance, trackGrassShare } from '../../world/trackClearance'
import { SleeperPoses, TRACK_FOOT_HALF_M, createSleeperField, trackMaterials, trackNodes, type TrackPathPoint } from '../../world/trackGeometry'
import { TrackNetwork } from '../../world/trackNetwork'

const lay = (paths: TrackPathPoint[][]): SleeperPoses => {
  const poses = new SleeperPoses()
  for (const _ of new TrackNetwork(paths.map((p) => ({ nodes: trackNodes(p) }))).lay({ sink: () => null, sleepers: () => poses })) void _
  return poses
}

describe('one shape for every track', () => {
  it('packs every sleeper within reach of the camera and none behind it', () => {
    const poses = lay(Array.from({ length: 20 }, (_, x) => [[x * 5, 0, -600], [x * 5, 0, 600]]))
    const field = createSleeperField('T', poses, trackMaterials('concrete').sleeper)
    const cam = new THREE.PerspectiveCamera(60, 1.6, 0.1, 5000), lod = field.children[0] as THREE.LOD
    cam.position.set(50, 8, 0)
    cam.lookAt(50, 0, 80)
    cam.updateMatrixWorld(true)
    field.updateMatrixWorld(true)
    lod.update(cam)
    const eye = cam.position, view = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse))
    let want = 0
    for (let k = 0; k < poses.count; k++) {
      const v = new THREE.Vector3(...poses.data.slice(k * 8, k * 8 + 3) as [number, number, number])
      if (v.distanceTo(eye) < 90 && view.containsPoint(v)) want++
    }
    const drawn = new Set<string>(), m = new THREE.Matrix4()
    for (let k = 0; k < field.count; k++) { field.getMatrixAt(k, m); drawn.add(`${m.elements[12].toFixed(1)},${m.elements[14].toFixed(1)}`) }
    expect(want).toBeGreaterThan(500)
    expect(drawn.size).toBe(field.count)
    expect(field.count).toBeGreaterThanOrEqual(want)
    expect(field.count).toBeLessThan(poses.count / 3)
    for (let k = 0; k < poses.count; k++) {
      const [x, y, z] = poses.data.slice(k * 8, k * 8 + 3), v = new THREE.Vector3(x, y, z)
      if (v.distanceTo(eye) < 90 && view.containsPoint(v)) expect(drawn.has(`${x.toFixed(1)},${z.toFixed(1)}`)).toBe(true)
    }
  })
})

describe('grass beside tracks', () => {
  it('stays off the ballast of a registered track, out to its foot', () => {
    const origin = { x: 1_000_000, z: -2_000_000 }
    setTrackClearance('t', origin, [[[0, 0], [100, 0]]])
    for (const d of [0, 0.7, 1.5, TRACK_FOOT_HALF_M]) expect(trackGrassShare(origin.x + 50, origin.z + d)).toBe(0)
    expect(trackGrassShare(origin.x + 50, origin.z + 5)).toBe(1)
    setTrackClearance('t', null)
    expect(trackGrassShare(origin.x + 50, origin.z)).toBe(1)
  })
})

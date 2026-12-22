import { expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { ForestLodSystem } from '../world/ForestLodSystem'
import { setTerrainSessionSeed } from '../world/TerrainPatchField'
import { UnifiedWorldSurface } from '../world/UnifiedWorldSurface'
import { WorldSpline } from '../world/WorldSpline'

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

function roots(mesh: THREE.InstancedMesh): Set<string> {
  const values = new Set<string>()
  const m = new THREE.Matrix4()
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, m)
    values.add(m.elements.join(','))
  }
  expect(values.size).toBe(mesh.count)
  return values
}

it('keeps one planted willow trunk through both crowns and an origin shift', () => {
  setTerrainSessionSeed(20261213)
  const spline = new WorldSpline()
  const anchor = 12_550_000
  spline.rebaseToS(anchor)
  spline.recenterOriginImmediate(anchor)
  const surface = new UnifiedWorldSurface(spline)
  surface.ensureCacheAround(anchor)
  const forest = new ForestLodSystem(spline, null, surface)
  try {
    const mesh = (tier: string) => forest.group.getObjectByName('Forest' + tier + '_weeping-willow') as THREE.InstancedMesh
    const mid = mesh('MidCanopy'), far = mesh('FarImp'), trunk = mesh('MidTrunk')
    const cam = new THREE.PerspectiveCamera(54, 1.6, 0.14, 9000)
    const sky = new THREE.Color()
    // Wuhu, reversed lounge, slice 209161 / bucket 2 / source 15.
    const root = v(-59.70542973, 1.65748478, -221.83792687)
    const eye = v(3.82675154, 15.01069319, -114.88717455)
    const dir = eye.clone().sub(root).normalize()
    const s = 12_550_073
    const focus = spline.sampleLocal(s).pos
    expect(focus.distanceTo(root)).toBeGreaterThan(405)
    cam.position.copy(eye)
    cam.lookAt(root)
    forest.rebuildAround(s, focus, cam)
    const position = new THREE.Vector3()
    const m = new THREE.Matrix4()
    function target(mesh: THREE.InstancedMesh) {
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, m)
        position.setFromMatrixPosition(m).add(spline.originOffset)
        if (position.distanceTo(root) < 0.001) return m.elements.slice(0, 12)
      }
    }
    const planted = target(mid)
    expect(planted).toBeDefined()
    expect(trunk.geometry.index!.count / 3).toBe(8)
    // Include all three residence states, not just a frame near the blend.
    for (const [d, hasMid, hasFar] of [
      [125, true, false], [328, true, false], [333, true, true],
      [365, true, true], [398, true, true], [402, false, true], [430, false, true]
    ] as const) {
      if (d === 365) forest.applyOriginShift(spline.recenterOriginImmediate(s + 110))
      cam.position.copy(root).addScaledVector(dir, d).sub(spline.originOffset)
      forest.update(s, 1, 0, spline.sampleLocal(s).pos, sky, undefined, undefined, 1, cam)
      expect(target(mid)).toEqual(hasMid ? planted : undefined)
      expect(target(far)).toEqual(hasFar ? planted : undefined)
      expect(target(trunk)).toEqual(planted)
      expect(roots(trunk)).toEqual(new Set([...roots(mid), ...roots(far)]))
      expect(trunk.instanceMatrix.updateRanges).toEqual([{ start: 0, count: trunk.count * 16 }])
    }
    // Changing only the lens must admit new edge trees before they are seen.
    const narrow = trunk.count
    cam.fov = 90
    cam.updateProjectionMatrix()
    forest.update(s, 2, 0, spline.sampleLocal(s).pos, sky, undefined, undefined, 1, cam)
    expect(trunk.count).toBeGreaterThan(narrow)
    expect(target(trunk)).toEqual(planted)
    for (const geometry of [mid.geometry, far.geometry, trunk.geometry]) {
      const a = geometry.attributes.position
      for (let i = 0; i < a.count; i++) {
        expect(position.fromBufferAttribute(a, i).distanceTo(v(0, 4.7, 0))).toBeLessThan(5.8)
      }
    }
  } finally {
    forest.dispose()
  }
}, 15_000)

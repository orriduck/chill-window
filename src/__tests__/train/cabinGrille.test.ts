import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { buildWindowSurrounds } from '../../train/WindowSurround'
import { TrainMaterialPalette } from '../../train/TrainMaterials'

describe('window sill ventilation', () => {
  it('has open channels below raised fins on either side of the cabin', () => {
    const palette = new TrainMaterialPalette()
    for (const side of [-1, 1]) {
      const x = side * 1.39
      const pane = new THREE.Box3(new THREE.Vector3(x - .002, .8, -1), new THREE.Vector3(x + .002, 1.7, 1))
      const group = buildWindowSurrounds([pane], palette, 0)
      group.updateMatrixWorld(true)
      const inner = 1.39 - .092 - .016
      const pitch = .052 / 11
      const ray = new THREE.Raycaster(new THREE.Vector3(side * (inner - pitch * .5), 1, 0), new THREE.Vector3(0, -1, 0))
      const crown = ray.intersectObject(group, true)[0]
      expect(crown).toBeDefined()
      ray.ray.origin.x = side * (inner - pitch)
      const recess = ray.intersectObject(group, true)[0]
      expect(recess.point.y).toBeGreaterThan(pane.min.y)
      expect(crown.point.y - recess.point.y).toBeGreaterThan(.003)
      group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose() })
    }
    for (const material of Object.values(palette)) if (material instanceof THREE.Material) material.dispose()
  })
})

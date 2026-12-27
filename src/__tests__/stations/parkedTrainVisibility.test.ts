import * as THREE from 'three/webgpu'
import { expect, it } from 'vitest'
import { resolveRegionalParkedTrainSpec } from '../../rolling-stock/TrainModelRegistry'
import { buildParkedCars, disposeParkedCars } from '../../stations/ParkedTrainBuilder'

it('skips a gap between parked cars but keeps the batch when either end enters the view after a shift', () => {
  const geometry = new THREE.BoxGeometry(3, 4, 18)
  const material = new THREE.MeshStandardNodeMaterial()
  const group = buildParkedCars(
    [-100, 100].map((x) => ({ part: 'coach', matrix: new THREE.Matrix4().makeTranslation(x, 0, -30) })),
    resolveRegionalParkedTrainSpec('Switzerland', 'Europe'),
    { lead: [], coach: [{ name: 'shell', geometry, material, castShadow: false, receiveShadow: true }], rear: [] }
  )
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 200)
  const view = new THREE.Frustum().setFromProjectionMatrix(camera.projectionMatrix)
  const shell = group.children[0]
  const visible = (x: number) => {
    group.position.x = x
    group.updateMatrixWorld(true)
    return shell.intersectsFrustum(view)
  }
  try {
    expect(visible(0)).toBe(false)
    expect(visible(-100)).toBe(true)
    expect(visible(100)).toBe(true)
    expect(visible(0)).toBe(false)
  } finally {
    disposeParkedCars(group)
    geometry.dispose()
    material.dispose()
  }
})

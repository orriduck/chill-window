import type { Camera, Object3D } from 'three/webgpu'

/** Hide train geometry from the passenger camera while retaining its lights and shadow casters. */
export function withoutCabin<T>(train: Object3D, scene: Object3D, camera: Camera, render: () => T): T {
  const layer = 30
  const masks: Array<[Object3D, number]> = [[camera, camera.layers.mask]]
  camera.layers.disable(layer)
  train.traverse((object) => {
    if ('isMesh' in object || 'isLine' in object || 'isPoints' in object || 'isSprite' in object) {
      masks.push([object, object.layers.mask])
      object.layers.set(layer)
    }
  })
  scene.traverse((object) => {
    const light = object as Object3D & { shadow?: { camera: Camera } }
    if (light.shadow) {
      const shadowCamera = light.shadow.camera
      masks.push([shadowCamera, shadowCamera.layers.mask])
      shadowCamera.layers.enable(layer)
    }
  })
  try { return render() } finally {
    for (const [object, mask] of masks) object.layers.mask = mask
  }
}

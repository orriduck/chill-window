import * as THREE from 'three/webgpu'

export function linkAbortSignal(
  parentSignal: AbortSignal | undefined,
  childController: AbortController
): void {
  if (!parentSignal) return
  if (parentSignal.aborted) {
    childController.abort()
    return
  }
  parentSignal.addEventListener('abort', () => childController.abort(), { once: true })
}

export function disposeObject3D(root: THREE.Object3D): void {
  const disposedGeoms = new Set<THREE.BufferGeometry>()
  const disposedMats = new Set<THREE.Material>()

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points) {
      if (obj.geometry && !disposedGeoms.has(obj.geometry)) {
        disposedGeoms.add(obj.geometry)
        obj.geometry.dispose()
      }
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
      for (const m of mats) {
        if (m && !disposedMats.has(m)) {
          disposedMats.add(m)
          m.dispose()
        }
      }
    }
  })
}

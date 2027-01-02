import type * as THREE from 'three/webgpu'

export interface InstanceSink {
  setMatrixAt(i: number, m: THREE.Matrix4): unknown
  setColorAt(i: number, c: THREE.Color): unknown
}

/**
 * Instances written out of view and shown in one go. The renderer may upload the array of an instanced mesh in any frame,
 * so work that takes several frames may not write there.
 */
export class InstanceStage implements InstanceSink {
  readonly max: number
  private readonly matrices: Float32Array
  private readonly colors: Float32Array | null

  constructor(private readonly mesh: THREE.InstancedMesh) {
    this.max = mesh.instanceMatrix.count
    this.matrices = new Float32Array(this.max * 16)
    this.colors = mesh.instanceColor ? new Float32Array(this.max * 3) : null
  }

  setMatrixAt(i: number, m: THREE.Matrix4): void {
    m.toArray(this.matrices, i * 16)
  }

  setColorAt(i: number, c: THREE.Color): void {
    c.toArray(this.colors!, i * 3)
  }

  show(count: number): void {
    const { mesh } = this
    mesh.count = count
    mesh.visible = count > 0
    if (count === 0) return
    ;(mesh.instanceMatrix.array as Float32Array).set(this.matrices.subarray(0, count * 16))
    mesh.instanceMatrix.needsUpdate = true
    if (!this.colors) return
    ;(mesh.instanceColor!.array as Float32Array).set(this.colors.subarray(0, count * 3))
    mesh.instanceColor!.needsUpdate = true
  }
}

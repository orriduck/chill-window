import * as THREE from 'three/webgpu'
import { abs, color, float, smoothstep, uniform, uv } from 'three/tsl'
import { disposeObject3D } from '../core/disposeUtils'

export interface ContactAoFootprint {
  x: number
  y: number
  z: number
  rotY: number
  width: number
  depth: number
}

const MAX_CONTACT_AO = 512

/**
 * Overland-Grade Single-Draw-Call Instanced Contact AO System (`ContactAOSystem`):
 * Places rounded-box SDF contact shadow decals beneath every station house, platform,
 * village chalet, boathouse, lighthouse, observatory, bench, luggage cart, and sculpted traveler.
 */
export class ContactAOSystem {
  public readonly group = new THREE.Group()
  private readonly geom: THREE.PlaneGeometry
  private readonly mat: THREE.MeshBasicNodeMaterial
  private readonly mesh: THREE.InstancedMesh
  private readonly uOpacity = uniform(0.46)

  constructor() {
    this.group.name = 'ContactAOSystem'

    this.geom = new THREE.PlaneGeometry(1, 1)
    this.geom.rotateX(-Math.PI / 2)

    this.mat = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4
    })

    // Rounded-box SDF in UV space [-1, 1] hugging rectangular foundations & travelers cleanly
    const p = uv().sub(0.5).mul(2.0)
    const boxHalf = float(0.62)
    const qx = abs(p.x).sub(boxHalf).max(float(0.0))
    const qy = abs(p.y).sub(boxHalf).max(float(0.0))
    const edgeDist = qx.mul(qx).add(qy.mul(qy)).sqrt()
    const softPenumbra = float(1.0).sub(smoothstep(float(0.0), float(0.38), edgeDist))
    const innerCore = float(1.0).sub(smoothstep(float(0.0), float(0.18), edgeDist)).mul(0.34)
    const mask = softPenumbra.mul(0.76).add(innerCore).clamp(0.0, 1.0)

    this.mat.colorNode = color('#0c131d')
    this.mat.opacityNode = mask.mul(this.uOpacity)

    this.mesh = new THREE.InstancedMesh(this.geom, this.mat, MAX_CONTACT_AO)
    this.mesh.name = 'ContactAoDecals'
    this.mesh.count = 0
    this.mesh.frustumCulled = false
    this.mesh.castShadow = false
    this.mesh.receiveShadow = false
    this.group.add(this.mesh)
  }

  public getInstanceCount(): number {
    return this.mesh.count
  }

  public setDaylight(daylightFactor: number): void {
    // Softly stronger during daylight, subtle under moon/lantern light
    this.uOpacity.value = THREE.MathUtils.lerp(0.28, 0.48, THREE.MathUtils.clamp(daylightFactor, 0, 1))
  }

  /**
   * Collect all tagged `userData.contactAoFootprint` nodes across stations & world landmarks
   * into one single-draw-call `InstancedMesh`!
   */
  public rebuildFromRoots(roots: readonly THREE.Object3D[]): void {
    const dummy = new THREE.Object3D()
    const worldPos = new THREE.Vector3()
    const worldQuat = new THREE.Quaternion()
    const euler = new THREE.Euler(0, 0, 0, 'YXZ')
    let count = 0

    for (const root of roots) {
      root.updateMatrixWorld(true)
      root.traverse((obj) => {
        if (count >= MAX_CONTACT_AO) return
        const ao = obj.userData?.contactAoFootprint as
          | { width: number; depth: number; yOffset?: number }
          | undefined
        if (!ao || !(ao.width > 0.2) || !(ao.depth > 0.2)) return
        obj.getWorldPosition(worldPos)
        obj.getWorldQuaternion(worldQuat)
        euler.setFromQuaternion(worldQuat, 'YXZ')

        dummy.position.set(worldPos.x, worldPos.y + (ao.yOffset ?? 0.04), worldPos.z)
        dummy.rotation.set(0, euler.y, 0)
        dummy.scale.set(ao.width, 1, ao.depth)
        dummy.updateMatrix()
        this.mesh.setMatrixAt(count++, dummy.matrix)
      })
    }

    this.mesh.count = count
    this.mesh.visible = count > 0
    if (count > 0) this.mesh.instanceMatrix.needsUpdate = true
  }

  public applyOriginShift(delta: THREE.Vector3): void {
    this.group.position.sub(delta)
  }

  public dispose(): void {
    this.geom.dispose()
    this.mat.dispose()
    disposeObject3D(this.group)
  }
}

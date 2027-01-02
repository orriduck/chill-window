import * as THREE from 'three/webgpu'
import { CSM_FROM_ABOVE_LAYER } from './RailCSMShadowNode'

const material = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide })
material.name = 'CastFromAbove'

/** Lets a mesh throw a shadow in a high view only. The caster is a child, so it comes and goes with the mesh. */
export function castFromAbove(mesh: THREE.Mesh): void {
  const caster = new THREE.Mesh(mesh.geometry, material)
  caster.name = `${mesh.name}_FromAbove`
  caster.layers.set(CSM_FROM_ABOVE_LAYER)
  caster.castShadow = true
  caster.matrixAutoUpdate = false
  mesh.add(caster)
}

import * as THREE from 'three/webgpu'
import { uniform } from 'three/tsl'
import { CSM_FROM_ABOVE_LAYER } from './RailCSMShadowNode'

const shown = uniform(1).onObjectUpdate(({ object }) => object?.userData.kitReveal ?? 1)
const material = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide })
material.name = 'CastFromAbove'
material.maskShadowNode = shown.greaterThan(0.5)

/** On while a high camera looks. */
export const highView = { on: false }

/** Lets a mesh throw a shadow in a high view only. The caster is a child, so it comes and goes with the mesh. */
export function castFromAbove(mesh: THREE.Mesh): void {
  const caster = new THREE.Mesh(mesh.geometry, material)
  caster.name = 'CastFromAbove'
  caster.userData = mesh.userData
  caster.layers.set(CSM_FROM_ABOVE_LAYER)
  caster.castShadow = true
  caster.matrixAutoUpdate = false
  mesh.add(caster)
}

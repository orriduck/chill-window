import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/** Local frame of every prop: +z along the street, +x toward the street centre, y up from the kerb. */
function part(geo: THREE.BufferGeometry, x: number, y: number, z: number): THREE.BufferGeometry {
  geo.translate(x, y, z)
  return geo
}

export function createStreetPropGeometries(): { lamp: THREE.BufferGeometry; car: THREE.BufferGeometry; bollard: THREE.BufferGeometry } {
  const lamp = mergeGeometries([
    part(new THREE.BoxGeometry(0.14, 6.6, 0.14), 0, 3.3, 0),
    part(new THREE.BoxGeometry(1.5, 0.08, 0.08), 0.72, 6.55, 0),
    part(new THREE.BoxGeometry(0.55, 0.14, 0.28), 1.35, 6.48, 0)
  ])!
  const car = mergeGeometries([
    part(new THREE.BoxGeometry(1.76, 0.62, 4.25), 0, 0.58, 0),
    part(new THREE.BoxGeometry(1.56, 0.55, 2.2), 0, 1.16, -0.25)
  ])!
  const bollard = part(new THREE.BoxGeometry(0.18, 0.95, 0.18), 0, 0.47, 0)
  for (const g of [lamp, car, bollard]) {
    g.deleteAttribute('uv')
    g.computeBoundingSphere()
  }
  return { lamp, car, bollard }
}

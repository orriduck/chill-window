import * as THREE from 'three/webgpu'
import { positionWorld, uniform } from 'three/tsl'

/** Multiple of every ground scan tile (1.8, 2, 3 m), so tiled textures stay continuous when the anchor wraps. */
export const WORLD_ANCHOR_PERIOD_M = 7200

const uWorldAnchor = uniform(new THREE.Vector2())

function wrap(v: number): number {
  return ((v % WORLD_ANCHOR_PERIOD_M) + WORLD_ANCHOR_PERIOD_M) % WORLD_ANCHOR_PERIOD_M
}

/** Shader XZ anchored to the world, not the floating origin: patterns stay put when the origin shifts. */
export function worldXZ(): any {
  return positionWorld.xz.add(uWorldAnchor)
}

export function anchoredXZ(xz: any): any {
  return xz.add(uWorldAnchor)
}

export function setWorldAnchor(originX: number, originZ: number): void {
  uWorldAnchor.value.set(wrap(originX), wrap(originZ))
}

export function worldAnchorValue(): THREE.Vector2 {
  return uWorldAnchor.value
}

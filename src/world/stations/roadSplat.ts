import * as THREE from 'three/webgpu'
import { stationPacks } from './stationKits'

/** Track-local bounding box and pixel dimensions of a baked Road Stage B2 corridor SDF (`roads.png`). */
export interface RoadSplatMeta {
  w: number
  h: number
  minA: number
  maxA: number
  minL: number
  maxL: number
}

export interface RoadSplatAsset {
  bytes: ArrayBuffer
  meta: RoadSplatMeta
}

/** Precomputed scene-space UV projection parameters for sampling a station's corridor road splat in terrain TSL. */
export interface RoadSplatUvTransform {
  originX: number
  originZ: number
  axisUx: number
  axisUz: number
  axisVx: number
  axisVz: number
  biasU: number
  biasV: number
}

export interface ActiveRoadSplat extends RoadSplatUvTransform {
  id: string
  texture: THREE.Texture
  meta: RoadSplatMeta
  reveal: number
}

/**
 * Computes scene-space XZ -> splat UV transform for a station kit anchored at `anchor` under floating `originOffset`.
 * Because `positionWorld.xz` and `origin = anchor.xz - originOffset.xz` shift identically on spline origin rebasing,
 * `positionWorld.xz - origin` is strictly invariant across arbitrary origin shifts.
 */
export function computeRoadSplatUvTransform(
  meta: RoadSplatMeta,
  anchor: { x: number; z: number },
  originOffset: { x: number; z: number },
  basis: { fx: number; fz: number; lx: number; lz: number }
): RoadSplatUvTransform {
  const spanA = Math.max(1e-3, meta.maxA - meta.minA)
  const spanL = Math.max(1e-3, meta.maxL - meta.minL)
  return {
    originX: anchor.x - originOffset.x,
    originZ: anchor.z - originOffset.z,
    axisUx: basis.fx / spanA,
    axisUz: basis.fz / spanA,
    axisVx: basis.lx / spanL,
    axisVz: basis.lz / spanL,
    biasU: -meta.minA / spanA,
    biasV: -meta.minL / spanL
  }
}

/** Evaluates `(u, v)` at a scene-space point `(px, pz)` using the exact dot products run in the terrain TSL shader. */
export function evaluateRoadSplatUv(transform: RoadSplatUvTransform, px: number, pz: number): [number, number] {
  const rx = px - transform.originX
  const rz = pz - transform.originZ
  return [
    rx * transform.axisUx + rz * transform.axisUz + transform.biasU,
    rx * transform.axisVx + rz * transform.axisVz + transform.biasV
  ]
}

/** Fetches the baked corridor road-splat PNG + bbox metadata for a station from its Pack v2 bundle, or null. */
export function stationKitRoadSplat(id: string): Promise<RoadSplatAsset | null> {
  return stationPacks().then((p) => p.kitRoadSplat(id))
}

/**
 * Decodes a 4-bit grayscale SDF PNG (`roads.png`) into a linear, non-flipped mipmapped `THREE.Texture`.
 * Returns `null` cleanly in headless Node/unit-test environments without `createImageBitmap`.
 */
export async function decodeRoadSplatTexture(bytes: ArrayBuffer): Promise<THREE.Texture | null> {
  if (typeof createImageBitmap !== 'function' || typeof Blob === 'undefined' || bytes.byteLength === 0) {
    return null
  }
  const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }))
  const tex = new THREE.Texture(bitmap)
  tex.name = 'StationRoadSplatSDF'
  tex.colorSpace = THREE.NoColorSpace
  tex.flipY = false
  tex.wrapS = THREE.ClampToEdgeWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.generateMipmaps = true
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}

/** Disposes a decoded road-splat GPU texture and closes any backing `ImageBitmap` so GPU/host memory returns to 0 delta. */
export function disposeRoadSplatTexture(tex: THREE.Texture): void {
  const img = tex.image as { close?: () => void } | undefined
  tex.dispose()
  if (img && typeof img.close === 'function') {
    img.close()
  }
}

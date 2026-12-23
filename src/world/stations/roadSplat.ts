import * as THREE from 'three/webgpu'
import { stationPacks } from './stationKits'

/** Inside this distance the kit's own street meshes replace the splat. */
const ROAD_SPLAT_INNER_M = 1985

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

/** SDF patch around one grass field; `x0`/`y0` is the pixel of its first sample. */
export interface RoadSplatPatch {
  transform: RoadSplatUvTransform
  meta: RoadSplatMeta
  x0: number
  y0: number
  w: number
  h: number
  rgba: Uint8ClampedArray
}

let drawn: ActiveRoadSplat | null = null
let drawnVersion = 0

/** Records which road splat the terrain draws, with its transform in world coordinates (`originOffset` zero). */
export function setDrawnRoadSplat(active: ActiveRoadSplat | null, originOffset?: { x: number; z: number }): void {
  if (active?.texture === drawn?.texture) return
  drawn = active && { ...active, originX: active.originX + (originOffset?.x ?? 0), originZ: active.originZ + (originOffset?.z ?? 0) }
  drawnVersion++
}

export function drawnRoadSplatVersion(): number {
  return drawnVersion
}

/** Reads the drawn splat over a square of world ground, or null where it does not reach. */
export function readRoadSplatPatch(centerX: number, centerZ: number, sizeM: number): RoadSplatPatch | null {
  if (!drawn || typeof document === 'undefined') return null
  const { meta } = drawn
  const [u, v] = evaluateRoadSplatUv(drawn, centerX, centerZ)
  const rx = ((sizeM * Math.SQRT1_2) / (meta.maxA - meta.minA)) * meta.w + 2
  const ry = ((sizeM * Math.SQRT1_2) / (meta.maxL - meta.minL)) * meta.h + 2
  const x0 = Math.max(0, Math.floor(u * meta.w - rx))
  const y0 = Math.max(0, Math.floor(v * meta.h - ry))
  const w = Math.min(meta.w, Math.ceil(u * meta.w + rx)) - x0
  const h = Math.min(meta.h, Math.ceil(v * meta.h + ry)) - y0
  if (w < 2 || h < 2) return null
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.drawImage(drawn.texture.image as CanvasImageSource, x0, y0, w, h, 0, 0, w, h)
  return { transform: drawn, meta, x0, y0, w, h, rgba: ctx.getImageData(0, 0, w, h).data }
}

/** Share of grass (0 on the road, 1 off it) at world (wx, wz), matching the terrain shader's road edge and inner fade. */
export function roadSplatGrassShare(patch: RoadSplatPatch, wx: number, wz: number): number {
  const { transform, meta, w, h, rgba } = patch
  if (Math.hypot(wx - transform.originX, wz - transform.originZ) < ROAD_SPLAT_INNER_M) return 1
  const [u, v] = evaluateRoadSplatUv(transform, wx, wz)
  const x = u * meta.w - 0.5 - patch.x0
  const y = v * meta.h - 0.5 - patch.y0
  if (x < 0 || y < 0 || x > w - 1 || y > h - 1) return 1
  const x0 = Math.min(w - 2, Math.floor(x))
  const y0 = Math.min(h - 2, Math.floor(y))
  const at = (px: number, py: number) => rgba[(py * w + px) * 4]
  const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * (x - x0)
  const low = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * (x - x0)
  const sdf = (top + (low - top) * (y - y0)) / 255
  return 1 - Math.min(1, Math.max(0, (sdf - 0.38) / 0.08))
}

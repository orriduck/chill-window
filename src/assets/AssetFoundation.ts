import * as THREE from 'three/webgpu'

export const DEFAULT_ANISOTROPY_CAP = 16

export type AssetCategory = 'train' | 'interior' | 'prop' | 'station' | 'world' | 'tree'

export interface AssetManifestEntry {
  url: string
  wave: 1 | 2 | 'train' | 'region'
  category: AssetCategory
  region?: string
  optional?: boolean
}

export interface TexturePoolStats {
  uniqueUrls: number
  resolvedCount: number
  cacheHits: number
  cacheMisses: number
  targetAnisotropy: number
  mipmapsEnforced: boolean
}

export interface GpuResourceSnapshot {
  geometries: number
  textures: number
  timestampMs: number
}

export interface GpuResourceDelta {
  geoDelta: number
  texDelta: number
  isLeakFree: boolean
}

export interface AssetLayerStats {
  loadedCount: number
  totalCount: number
  failedKeys: string[]
  texturePool: TexturePoolStats
}

export interface AssetLayerContract<TKey extends string = string> {
  hasModel: (key: TKey) => boolean
  getTemplate: (key: TKey) => THREE.Group
  cloneModel: (key: TKey, options?: { cloneMaterials?: boolean }) => THREE.Group
  getTargetAnisotropy: () => number
  setRendererMaxAnisotropy: (maxAnisotropy: number) => number
  getTexturePoolStats: () => TexturePoolStats
  getAssetLayerStats: () => AssetLayerStats
  dispose: () => void
}

export interface TextureSamplingOptions {
  isColor: boolean
  anisotropy: number
  wrapRepeat?: boolean
  repeatX?: number
  repeatY?: number
}

/**
 * Clamp renderer-reported max anisotropy cleanly into `[1, cap]` (default cap = 8).
 */
export function resolveTargetAnisotropy(
  rendererMaxAnisotropy: number,
  cap = DEFAULT_ANISOTROPY_CAP
): number {
  const safeCap = Number.isFinite(cap) ? Math.max(1, Math.floor(cap)) : DEFAULT_ANISOTROPY_CAP
  if (!Number.isFinite(rendererMaxAnisotropy) || rendererMaxAnisotropy < 1) {
    return 1
  }
  return Math.max(1, Math.min(safeCap, Math.floor(rendererMaxAnisotropy)))
}

/**
 * Safely query max anisotropy from a WebGPU or WebGL renderer at boot.
 */
export function queryRendererMaxAnisotropy(
  renderer: { getMaxAnisotropy?: () => number; backend?: unknown } | null | undefined,
  cap = DEFAULT_ANISOTROPY_CAP
): number {
  if (!renderer) return 1
  try {
    if (typeof renderer.getMaxAnisotropy === 'function') {
      return resolveTargetAnisotropy(renderer.getMaxAnisotropy(), cap)
    }
    const backendCaps = (renderer.backend as { capabilities?: { getMaxAnisotropy?: () => number } } | undefined)
      ?.capabilities
    if (typeof backendCaps?.getMaxAnisotropy === 'function') {
      return resolveTargetAnisotropy(backendCaps.getMaxAnisotropy(), cap)
    }
  } catch {
    // Fall back safely in headless/test mocks
  }
  return 1
}

/**
 * Enforce global anisotropic filtering + trilinear mipmap discipline on every cached KTX2 PBR map
 * and every loaded GLB texture (`albedo`, `normal`, `roughness`, `metalness`, `ao`, `emissive`),
 * fixing grazing-angle blur along the 300 m train body, viaduct masonry, platforms, and rails.
 */
export function applyTextureSamplingDiscipline(
  tex: THREE.Texture | null | undefined,
  options: TextureSamplingOptions
): THREE.Texture | null {
  if (!tex) return null
  tex.colorSpace = options.isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace
  if (!(tex as THREE.CompressedTexture).isCompressedTexture) {
    tex.generateMipmaps = true
  }
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.anisotropy = resolveTargetAnisotropy(options.anisotropy)
  if (options.wrapRepeat) {
    tex.wrapS = THREE.RepeatWrapping
    tex.wrapT = THREE.RepeatWrapping
    if (typeof options.repeatX === 'number' || typeof options.repeatY === 'number') {
      const rx = options.repeatX ?? tex.repeat.x
      const ry = options.repeatY ?? rx
      tex.repeat.set(rx, ry)
    }
  }
  tex.needsUpdate = true
  return tex
}

/**
 * Capture a deterministic GPU memory snapshot from `renderer.info.memory`.
 */
export function captureGpuResourceSnapshot(
  renderer: { info?: { memory?: { geometries?: number; textures?: number } } } | null | undefined,
  timestampMs = typeof performance !== 'undefined' ? performance.now() : Date.now()
): GpuResourceSnapshot {
  const mem = renderer?.info?.memory
  return {
    geometries: mem?.geometries ?? 0,
    textures: mem?.textures ?? 0,
    timestampMs
  }
}

/**
 * Compute deterministic geometry/texture delta (`geoDelta === 0 && texDelta === 0` invariant).
 */
export function computeGpuResourceDelta(
  start: GpuResourceSnapshot,
  end: GpuResourceSnapshot,
  tolerance = 0
): GpuResourceDelta {
  const geoDelta = end.geometries - start.geometries
  const texDelta = end.textures - start.textures
  const tol = Math.max(0, tolerance)
  return {
    geoDelta,
    texDelta,
    isLeakFree: Math.abs(geoDelta) <= tol && Math.abs(texDelta) <= tol
  }
}

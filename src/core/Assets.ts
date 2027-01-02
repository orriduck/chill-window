import * as THREE from 'three/webgpu'
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { disposeObject3D } from './disposeUtils'
import { withAssetVersion } from './assetVersion'
import { configureKtx2Loader, loadKtx2Texture } from './ktx2Loader'
import {
  DEFAULT_ANISOTROPY_CAP,
  applyTextureSamplingDiscipline,
  resolveTargetAnisotropy,
  type AssetLayerContract,
  type AssetLayerStats,
  type AssetManifestEntry,
  type TexturePoolStats
} from '../assets/AssetFoundation'

export type { AssetManifestEntry, AssetLayerContract, AssetLayerStats, TexturePoolStats }

export interface SharedTextureCacheStats {
  uniqueUrls: number
  cacheHits: number
  cacheMisses: number
}

export function normalizeSharedTextureUrl(rawUrl: string): string {
  if (!rawUrl || rawUrl.startsWith('blob:') || rawUrl.startsWith('data:')) {
    return rawUrl
  }
  try {
    const base =
      typeof window !== 'undefined' && window.location?.origin && window.location.origin !== 'null'
        ? window.location.origin
        : 'http://chill-window.local'
    const resolved = new URL(rawUrl, base)
    return `${resolved.pathname}${resolved.search}`
  } catch {
    return rawUrl
  }
}

export type TextureLoadFn = (url: string) => Promise<THREE.Texture>

function createDefaultTextureLoadFn(): TextureLoadFn {
  const canUseBitmap = typeof createImageBitmap === 'function'
  const bitmapLoader = canUseBitmap ? new THREE.ImageBitmapLoader() : null
  if (bitmapLoader) {
    bitmapLoader.setOptions({ premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
  }
  const fallbackLoader = new THREE.TextureLoader()

  return (url: string) => {
    if (/\.ktx2(\?|$)/i.test(url)) {
      return loadKtx2Texture(url)
    }
    return new Promise<THREE.Texture>((resolve, reject) => {
      if (bitmapLoader) {
        bitmapLoader.load(
          url,
          (imageBitmap) => {
            const tex = new THREE.Texture(imageBitmap)
            tex.flipY = false
            tex.needsUpdate = true
            resolve(tex)
          },
          undefined,
          (err) => {
            fallbackLoader.load(
              url,
              (tex) => {
                tex.flipY = false
                resolve(tex)
              },
              undefined,
              () => reject(err)
            )
          }
        )
      } else {
        fallbackLoader.load(
          url,
          (tex) => {
            tex.flipY = false
            resolve(tex)
          },
          undefined,
          reject
        )
      }
    })
  }
}

let activeSharedTextureCache: SharedTextureCache | null = null

export function getActiveSharedTextureCache(): SharedTextureCache | null {
  return activeSharedTextureCache
}

/**
 * Cross-GLB shared texture cache plugged into `THREE.LoadingManager`.
 */
export class SharedTextureCache {
  private entries = new Map<string, Promise<THREE.Texture>>()
  private resolvedTextures = new Map<string, THREE.Texture>()
  private cacheHits = 0
  private cacheMisses = 0
  private targetAnisotropy: number
  private readonly loadFn: TextureLoadFn

  constructor(loadFn?: TextureLoadFn, maxAnisotropy = DEFAULT_ANISOTROPY_CAP) {
    this.loadFn = loadFn ?? createDefaultTextureLoadFn()
    this.targetAnisotropy = resolveTargetAnisotropy(maxAnisotropy)
  }

  getTargetAnisotropy(): number {
    return this.targetAnisotropy
  }

  setMaxAnisotropy(maxAnisotropy: number): number {
    this.targetAnisotropy = resolveTargetAnisotropy(maxAnisotropy)
    for (const tex of this.resolvedTextures.values()) {
      if (!(tex as THREE.CompressedTexture).isCompressedTexture) {
        tex.generateMipmaps = true
      }
      tex.minFilter = THREE.LinearMipmapLinearFilter
      tex.magFilter = THREE.LinearFilter
      tex.anisotropy = this.targetAnisotropy
      tex.needsUpdate = true
    }
    return this.targetAnisotropy
  }

  private cacheKey(rawUrl: string): string {
    const normalized = normalizeSharedTextureUrl(rawUrl)
    return normalized.startsWith('/textures/') || normalized.startsWith('/models/')
      ? withAssetVersion(normalized)
      : normalized
  }

  getOrLoad(rawUrl: string): Promise<THREE.Texture> {
    const key = this.cacheKey(rawUrl)
    const existing = this.entries.get(key)
    if (existing) {
      this.cacheHits++
      return existing
    }
    this.cacheMisses++
    const promise = this.loadFn(key)
      .then((tex) => {
        tex.userData.sharedUri = key
        if (!(tex as THREE.CompressedTexture).isCompressedTexture) {
          tex.generateMipmaps = true
        }
        tex.minFilter = THREE.LinearMipmapLinearFilter
        tex.magFilter = THREE.LinearFilter
        tex.anisotropy = this.targetAnisotropy
        tex.needsUpdate = true
        this.resolvedTextures.set(key, tex)
        return tex
      })
      .catch((err) => {
        this.entries.delete(key)
        throw err
      })
    this.entries.set(key, promise)
    return promise
  }

  /** The texture for a URL once its load has finished, or null. */
  peek(rawUrl: string): THREE.Texture | null {
    return this.resolvedTextures.get(this.cacheKey(rawUrl)) ?? null
  }

  release(rawUrl: string): void {
    const key = this.cacheKey(rawUrl)
    this.entries.delete(key)
    const tex = this.resolvedTextures.get(key)
    if (!tex) return
    this.resolvedTextures.delete(key)
    tex.dispose()
  }

  getStats(): SharedTextureCacheStats {
    return {
      uniqueUrls: this.entries.size,
      cacheHits: this.cacheHits,
      cacheMisses: this.cacheMisses
    }
  }

  getTexturePoolStats(): TexturePoolStats {
    return {
      uniqueUrls: this.entries.size,
      resolvedCount: this.resolvedTextures.size,
      cacheHits: this.cacheHits,
      cacheMisses: this.cacheMisses,
      targetAnisotropy: this.targetAnisotropy,
      mipmapsEnforced: true
    }
  }

  dispose(): void {
    for (const tex of this.resolvedTextures.values()) {
      try {
        tex.dispose()
      } catch {
        // ignore already-disposed textures
      }
    }
    this.resolvedTextures.clear()
    this.entries.clear()
  }

  createManagerHandler(): THREE.Loader {
    const cache = this
    return {
      load(
        url: string,
        onLoad?: (tex: THREE.Texture) => void,
        _onProgress?: (event: ProgressEvent) => void,
        onError?: (err: unknown) => void
      ) {
        cache
          .getOrLoad(url)
          .then((tex) => onLoad?.(tex))
          .catch((err) => onError?.(err))
      }
    } as unknown as THREE.Loader
  }
}

/**
 * Unpack quantized (KHR_mesh_quantization Int16/Uint16/Int8/Uint8) or interleaved vertex
 * attributes into clean Float32 BufferAttributes.
 */
export function ensureFloat32Attributes(geom: THREE.BufferGeometry): boolean {
  let modified = false
  for (const attrName of Object.keys(geom.attributes)) {
    const attr = geom.attributes[attrName]
    const isInterleaved = (attr as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute
    const isFloat32 = attr.array instanceof Float32Array
    if (!isInterleaved && isFloat32 && !attr.normalized) continue

    const count = attr.count
    const itemSize = attr.itemSize
    const out = new Float32Array(count * itemSize)
    for (let i = 0; i < count; i++) {
      const base = i * itemSize
      if (itemSize >= 1) out[base] = attr.getX(i)
      if (itemSize >= 2) out[base + 1] = attr.getY(i)
      if (itemSize >= 3) out[base + 2] = attr.getZ(i)
      if (itemSize >= 4) out[base + 3] = attr.getW(i)
    }
    geom.setAttribute(attrName, new THREE.BufferAttribute(out, itemSize, false))
    modified = true
  }
  return modified
}

function geometryHasQuantizedAttributes(geom: THREE.BufferGeometry): boolean {
  for (const attrName of Object.keys(geom.attributes)) {
    const attr = geom.attributes[attrName]
    const isInterleaved = (attr as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute
    const isFloat32 = attr.array instanceof Float32Array
    if (isInterleaved || !isFloat32 || attr.normalized) return true
  }
  return false
}

/**
 * Preserve named structural, cutaway, animated, interactive, and themeable nodes during dequantization.
 */
export const PRESERVE_TRANSFORM_NODE_RE =
  /^(roof|wall_left|wall_right|window_left|window_right|floor_chassis|bogies|end_bulkheads|gangway_bellows|chassis|pantograph|turntable|gate_boom|clock_node|interior_sockets|socket_.*|wheel_.*|bogie_.*|comp_door_.*|interactive_.*|theme_.*|prop_.*)$/i

/**
 * Dequantize KHR_mesh_quantization leaf meshes into real-world meter-scale Float32 geometries
 * while preserving named cutaway, animated, and interactive node transforms.
 */
export function dequantizeLoadedScene(root: THREE.Object3D): void {
  const quantizedMeshes: THREE.Mesh[] = []
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.geometry) return
    if (geometryHasQuantizedAttributes(obj.geometry)) {
      quantizedMeshes.push(obj)
    }
  })

  for (const obj of quantizedMeshes) {
    const geom = obj.geometry.clone()
    ensureFloat32Attributes(geom)

    const hasScale =
      Math.abs(obj.scale.x - 1) > 1e-4 ||
      Math.abs(obj.scale.y - 1) > 1e-4 ||
      Math.abs(obj.scale.z - 1) > 1e-4
    const hasPos =
      Math.abs(obj.position.x) > 1e-4 ||
      Math.abs(obj.position.y) > 1e-4 ||
      Math.abs(obj.position.z) > 1e-4
    const hasRot =
      Math.abs(obj.quaternion.x) > 1e-4 ||
      Math.abs(obj.quaternion.y) > 1e-4 ||
      Math.abs(obj.quaternion.z) > 1e-4

    if (
      (hasScale || hasPos || hasRot) &&
      obj.children.length === 0 &&
      !PRESERVE_TRANSFORM_NODE_RE.test(obj.name || '')
    ) {
      obj.updateMatrix()
      geom.applyMatrix4(obj.matrix)
      obj.position.set(0, 0, 0)
      obj.quaternion.identity()
      obj.scale.set(1, 1, 1)
      obj.updateMatrix()
    }
    geom.computeBoundingBox()
    geom.computeBoundingSphere()
    obj.geometry = geom
  }

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.geometry) return
    if (!obj.geometry.boundingBox) {
      obj.geometry.computeBoundingBox()
    }
    if (!obj.geometry.boundingSphere || !Number.isFinite(obj.geometry.boundingSphere.radius)) {
      obj.geometry.computeBoundingSphere()
    }
  })
}

export type ModelKey =
  | 'compartment-wall'
  | 'avelia-coach'
  | 'avelia-power'
  | 'inoui-coach'
  | 'inoui-power'
  | 'cr220j-coach'
  | 'cr220j-power'
  | 'cabin-modules'
  | 'sleeper-six'
  | 'seat-quiet'
  | 'seat-family'
  | 'seat-second'
  | 'seat-avelia-standard'
  | 'cafe-avelia'
  | 'seat-avelia'
  | 'seat-inoui-standard'
  | 'cafe-inoui'
  | 'seat-inoui'
  | 'seat-cr220j-standard'
  | 'cafe-cr220j'
  | 'cr200j-wy'
  | 'cr200j-we'
  | 'seat-cr220j'
  | 'crh2e-power'
  | 'crh2e-coach'
  | 'crh2e-bay'
  | 'jr285-power'
  | 'jr285-coach'
  | 'jr285-bay'
  | 'lyria-power'
  | 'lyria-coach'
  | 'seat-lyria'
  | 'seat-lyria-standard'
  | 'cafe-lyria'
  | 'acela-power'
  | 'acela-coach'
  | 'seat-acela'
  | 'seat-acela-standard'
  | 'cafe-acela'
  | 'giruno-power'
  | 'coach-lounge'
  | 'coach-sleeper'
  | 'coach-deluxe'
  | 'coach-cafe'
  | 'armchair'
  | 'lounge-table'
  | 'bistro-bench'
  | 'sleeper-berth'
  | 'sleeper-minicabin'
  | 'sleeper-deluxe'
  | 'table-lamp'
  | 'tea-service'
  | 'cafe-counter'
  | 'cafe-stool'
  | 'curtain-panel'
  | 'prop-gramophone'
  | 'prop-sketchbook'
  | 'prop-lantern'
  | 'prop-fern'
  | 'prop-spyglass'
  | 'prop-blanket'
  | 'station-house'
  | 'station-canopy-bay'
  | 'station-european-stone'
  | 'canopy-european-arch'
  | 'station-metro-terminal'
  | 'canopy-metro-modern'
  | 'station-eastasian-modern'
  | 'canopy-eastasian'
  | 'station-arctic-modern'
  | 'canopy-arctic-modern'
  | 'station-bench'
  | 'luggage-cart'
  | 'passenger-a'
  | 'passenger-b'
  | 'passenger-c'
  | 'chalet-a'
  | 'chalet-b'
  | 'hokkaido-house-flat'
  | 'hokkaido-house-gable'
  | 'city-block-a'
  | 'city-block-b'
  | 'city-block-c'
  | 'boathouse'
  | 'lighthouse'
  | 'observatory'
  | 'tunnel-portal'
  | 'level-crossing'
  | 'greenland-station-kit'
  | 'reykjavik-station-hero'
  | 'hofn-station-halt'
  | 'thurso-station-hero'
  | 'torshavn-station-hero'
  | 'northeast-kit'
  | 'polar-perimeter'
  | 'polar-checkpoint'
  | 'polar-island'
  | 'polar-viaduct'
  | 'polar-lining'
  | 'polar-lining-b'
  | 'polar-border'
  | 'boulder-crag-a'
  | 'boulder-crag-b'
  | 'nordic-car'
  | 'marsh-reeds'
  | 'cable-stayed-pylon'
  | 'tree-nordic-spruce'
  | 'tree-scots-pine'
  | 'tree-autumn-maple'
  | 'tree-silver-birch'
  | 'tree-tundra-pine'
  | 'tree-riparian-willow'

export const ASSET_MANIFEST: Record<ModelKey, AssetManifestEntry> = {
  'compartment-wall': { url: withAssetVersion('/models/train/compartment-wall.glb'), wave: 1, category: 'train' },
  'avelia-coach': { url: withAssetVersion('/models/train/avelia-coach.glb'), wave: 'train', category: 'train' },
  'avelia-power': { url: withAssetVersion('/models/train/avelia-power.glb'), wave: 'train', category: 'train' },
  'inoui-coach': { url: withAssetVersion('/models/train/inoui-coach.glb'), wave: 'train', category: 'train' },
  'inoui-power': { url: withAssetVersion('/models/train/inoui-power.glb'), wave: 'train', category: 'train' },
  'cr220j-coach': { url: withAssetVersion('/models/train/cr220j-coach.glb'), wave: 'train', category: 'train' },
  'cr220j-power': { url: withAssetVersion('/models/train/cr220j-power.glb'), wave: 'train', category: 'train' },
  'crh2e-power': { url: withAssetVersion('/models/train/crh2e-power.glb'), wave: 'train', category: 'train' },
  'crh2e-coach': { url: withAssetVersion('/models/train/crh2e-coach.glb'), wave: 'train', category: 'train' },
  'crh2e-bay': { url: withAssetVersion('/models/interior/crh2e-bay.glb'), wave: 'train', category: 'interior' },
  'jr285-power': { url: withAssetVersion('/models/train/jr285-power.glb'), wave: 'train', category: 'train' },
  'jr285-coach': { url: withAssetVersion('/models/train/jr285-coach.glb'), wave: 'train', category: 'train' },
  'jr285-bay': { url: withAssetVersion('/models/interior/jr285-bay.glb'), wave: 'train', category: 'interior' },
  'lyria-power': { url: withAssetVersion('/models/train/lyria-power.glb'), wave: 'train', category: 'train' },
  'lyria-coach': { url: withAssetVersion('/models/train/lyria-coach.glb'), wave: 'train', category: 'train' },
  'seat-lyria': { url: withAssetVersion('/models/interior/seat-lyria.glb'), wave: 'train', category: 'interior' },
  'seat-lyria-standard': { url: withAssetVersion('/models/interior/seat-lyria-standard.glb'), wave: 'train', category: 'interior' },
  'cafe-lyria': { url: withAssetVersion('/models/interior/cafe-lyria.glb'), wave: 'train', category: 'interior' },
  'acela-power': { url: withAssetVersion('/models/train/acela-power.glb'), wave: 'train', category: 'train' },
  'acela-coach': { url: withAssetVersion('/models/train/acela-coach.glb'), wave: 'train', category: 'train' },
  'seat-acela': { url: withAssetVersion('/models/interior/seat-acela.glb'), wave: 'train', category: 'interior' },
  'seat-acela-standard': { url: withAssetVersion('/models/interior/seat-acela-standard.glb'), wave: 'train', category: 'interior' },
  'cafe-acela': { url: withAssetVersion('/models/interior/cafe-acela.glb'), wave: 'train', category: 'interior' },
  'cabin-modules': { url: withAssetVersion('/models/interior/cabin-modules.glb'), wave: 1, category: 'interior' },
  'sleeper-six': { url: withAssetVersion('/models/interior/sleeper-six.glb'), wave: 1, category: 'interior' },
  'seat-quiet': { url: withAssetVersion('/models/interior/seat-quiet.glb'), wave: 1, category: 'interior' },
  'seat-family': { url: withAssetVersion('/models/interior/seat-family.glb'), wave: 1, category: 'interior' },
  'seat-second': { url: withAssetVersion('/models/interior/seat-second.glb'), wave: 1, category: 'interior' },
  'seat-avelia-standard': { url: withAssetVersion('/models/interior/seat-avelia-standard.glb'), wave: 'train', category: 'interior' },
  'cafe-avelia': { url: withAssetVersion('/models/interior/cafe-avelia.glb'), wave: 'train', category: 'interior' },
  'seat-avelia': { url: withAssetVersion('/models/interior/seat-avelia.glb'), wave: 'train', category: 'interior' },
  'seat-inoui-standard': { url: withAssetVersion('/models/interior/seat-inoui-standard.glb'), wave: 'train', category: 'interior' },
  'cafe-inoui': { url: withAssetVersion('/models/interior/cafe-inoui.glb'), wave: 'train', category: 'interior' },
  'seat-inoui': { url: withAssetVersion('/models/interior/seat-inoui.glb'), wave: 'train', category: 'interior' },
  'seat-cr220j-standard': { url: withAssetVersion('/models/interior/seat-cr220j-standard.glb'), wave: 'train', category: 'interior' },
  'cafe-cr220j': { url: withAssetVersion('/models/interior/cafe-cr220j.glb'), wave: 'train', category: 'interior' },
  'cr200j-wy': { url: withAssetVersion('/models/interior/cr200j-wy.glb'), wave: 'train', category: 'interior' },
  'cr200j-we': { url: withAssetVersion('/models/interior/cr200j-we.glb'), wave: 'train', category: 'interior' },
  'seat-cr220j': { url: withAssetVersion('/models/interior/seat-cr220j.glb'), wave: 'train', category: 'interior' },
  // Wave 1: Authentic Double-Ended SBB Giruno & Nightjet Train Shells
  'giruno-power': { url: withAssetVersion('/models/train/giruno-power.glb'), wave: 1, category: 'train' },
  'coach-lounge': { url: withAssetVersion('/models/train/coach-lounge.glb'), wave: 1, category: 'train' },
  'coach-sleeper': { url: withAssetVersion('/models/train/coach-sleeper.glb'), wave: 1, category: 'train' },
  'coach-deluxe': { url: withAssetVersion('/models/train/coach-deluxe.glb'), wave: 1, category: 'train' },
  'coach-cafe': { url: withAssetVersion('/models/train/coach-cafe.glb'), wave: 1, category: 'train' },

  // Wave 1: Authentic SBB Giruno & Nightjet Cabin Furniture, Sleeper Berth & Fittings
  armchair: { url: withAssetVersion('/models/interior/armchair.glb'), wave: 1, category: 'interior' },
  'lounge-table': { url: withAssetVersion('/models/interior/lounge-table.glb'), wave: 1, category: 'interior' },
  'bistro-bench': { url: withAssetVersion('/models/interior/bistro-bench.glb'), wave: 1, category: 'interior' },
  'sleeper-berth': { url: withAssetVersion('/models/interior/sleeper-berth.glb'), wave: 1, category: 'interior' },
  'sleeper-minicabin': { url: withAssetVersion('/models/interior/sleeper-minicabin.glb'), wave: 1, category: 'interior' },
  'sleeper-deluxe': { url: withAssetVersion('/models/interior/sleeper-deluxe.glb'), wave: 1, category: 'interior' },
  'table-lamp': { url: withAssetVersion('/models/interior/table-lamp.glb'), wave: 1, category: 'interior' },
  'tea-service': { url: withAssetVersion('/models/interior/tea-service.glb'), wave: 1, category: 'interior' },
  'cafe-counter': { url: withAssetVersion('/models/interior/cafe-counter.glb'), wave: 1, category: 'interior' },
  'cafe-stool': { url: withAssetVersion('/models/interior/cafe-stool.glb'), wave: 1, category: 'interior' },
  'curtain-panel': { url: withAssetVersion('/models/interior/curtain-panel.glb'), wave: 1, category: 'interior' },

  // Wave 1: 6 Curated Modern Cozy Props
  'prop-gramophone': { url: withAssetVersion('/models/interior/prop-gramophone.glb'), wave: 1, category: 'prop' },
  'prop-sketchbook': { url: withAssetVersion('/models/interior/prop-sketchbook.glb'), wave: 1, category: 'prop' },
  'prop-lantern': { url: withAssetVersion('/models/interior/prop-lantern.glb'), wave: 1, category: 'prop' },
  'prop-fern': { url: withAssetVersion('/models/interior/prop-fern.glb'), wave: 1, category: 'prop' },
  'prop-spyglass': { url: withAssetVersion('/models/interior/prop-spyglass.glb'), wave: 1, category: 'prop' },
  'prop-blanket': { url: withAssetVersion('/models/interior/prop-blanket.glb'), wave: 1, category: 'prop' },

  // Wave 2: 5 Distinct Contemporary Regional Station Styles, Platform Props & Travelers
  'station-house': { url: withAssetVersion('/models/stations/station-house.glb'), wave: 2, category: 'station' },
  'station-canopy-bay': { url: withAssetVersion('/models/stations/station-canopy-bay.glb'), wave: 2, category: 'station' },
  'station-european-stone': { url: withAssetVersion('/models/stations/station-european-stone.glb'), wave: 2, category: 'station' },
  'canopy-european-arch': { url: withAssetVersion('/models/stations/canopy-european-arch.glb'), wave: 2, category: 'station' },
  'station-metro-terminal': { url: withAssetVersion('/models/stations/station-metro-terminal.glb'), wave: 2, category: 'station' },
  'canopy-metro-modern': { url: withAssetVersion('/models/stations/canopy-metro-modern.glb'), wave: 2, category: 'station' },
  'station-eastasian-modern': { url: withAssetVersion('/models/stations/station-eastasian-modern.glb'), wave: 2, category: 'station' },
  'canopy-eastasian': { url: withAssetVersion('/models/stations/canopy-eastasian.glb'), wave: 2, category: 'station' },
  'station-arctic-modern': { url: withAssetVersion('/models/stations/station-arctic-modern.glb'), wave: 2, category: 'station' },
  'canopy-arctic-modern': { url: withAssetVersion('/models/stations/canopy-arctic-modern.glb'), wave: 2, category: 'station' },
  'station-bench': { url: withAssetVersion('/models/stations/station-bench.glb'), wave: 2, category: 'station' },
  'luggage-cart': { url: withAssetVersion('/models/stations/luggage-cart.glb'), wave: 2, category: 'station' },
  'passenger-a': { url: withAssetVersion('/models/stations/passenger-a.glb'), wave: 2, category: 'station' },
  'passenger-b': { url: withAssetVersion('/models/stations/passenger-b.glb'), wave: 2, category: 'station' },
  'passenger-c': { url: withAssetVersion('/models/stations/passenger-c.glb'), wave: 2, category: 'station' },

  // Wave 2: Urban Approaches, Villages, Landmarks, Marsh Botanicals & Cable-Stayed Bridge Pylon
  'chalet-a': { url: withAssetVersion('/models/world/chalet-a.glb'), wave: 2, category: 'world' },
  'chalet-b': { url: withAssetVersion('/models/world/chalet-b.glb'), wave: 2, category: 'world' },
  'hokkaido-house-flat': { url: withAssetVersion('/models/world/hokkaido-house-flat.glb'), wave: 'region', region: 'hokkaido', category: 'world' },
  'hokkaido-house-gable': { url: withAssetVersion('/models/world/hokkaido-house-gable.glb'), wave: 'region', region: 'hokkaido', category: 'world' },
  'city-block-a': { url: withAssetVersion('/models/world/city-block-a.glb'), wave: 2, category: 'world' },
  'city-block-b': { url: withAssetVersion('/models/world/city-block-b.glb'), wave: 2, category: 'world' },
  'city-block-c': { url: withAssetVersion('/models/world/city-block-c.glb'), wave: 2, category: 'world' },
  boathouse: { url: withAssetVersion('/models/world/boathouse.glb'), wave: 2, category: 'world' },
  lighthouse: { url: withAssetVersion('/models/world/lighthouse.glb'), wave: 2, category: 'world' },
  observatory: { url: withAssetVersion('/models/world/observatory.glb'), wave: 2, category: 'world' },
  'tunnel-portal': { url: withAssetVersion('/models/world/tunnel-portal.glb'), wave: 2, category: 'world' },
  'greenland-station-kit': { url: withAssetVersion('/models/world/greenland_station_kit.glb'), wave: 'region', region: 'greenland', category: 'world' },
  'reykjavik-station-hero': { url: withAssetVersion('/models/world/reykjavik_station_hero.glb'), wave: 'region', region: 'north-atlantic', category: 'world' },
  'hofn-station-halt': { url: withAssetVersion('/models/world/hofn_station_halt.glb'), wave: 'region', region: 'north-atlantic', category: 'world' },
  'thurso-station-hero': { url: withAssetVersion('/models/world/thurso_station_hero.glb'), wave: 'region', region: 'britain', category: 'world' },
  'torshavn-station-hero': { url: withAssetVersion('/models/world/torshavn_station_hero.glb'), wave: 'region', region: 'north-atlantic', category: 'world' },
  'northeast-kit': { url: withAssetVersion('/models/world/northeast.glb'), wave: 'region', region: 'us-northeast', category: 'world' },
  // Issue 611 previews have no region binding, so no ride requests these models.
  'polar-perimeter': { url: withAssetVersion('/models/world/polar-perimeter.glb'), wave: 'region', category: 'world' },
  'polar-checkpoint': { url: withAssetVersion('/models/world/polar-checkpoint.glb'), wave: 'region', category: 'world' },
  'polar-island': { url: withAssetVersion('/models/world/polar-island.glb'), wave: 'region', category: 'world' },
  'polar-viaduct': { url: withAssetVersion('/models/world/polar-viaduct.glb'), wave: 'region', category: 'world' },
  'polar-lining': { url: withAssetVersion('/models/world/polar-lining.glb'), wave: 'region', category: 'world' },
  'polar-lining-b': { url: withAssetVersion('/models/world/polar-lining-b.glb'), wave: 'region', category: 'world' },
  'polar-border': { url: withAssetVersion('/models/world/polar-border.glb'), wave: 'region', category: 'world' },
  'level-crossing': { url: withAssetVersion('/models/world/level-crossing.glb'), wave: 2, category: 'world' },
  'boulder-crag-a': { url: withAssetVersion('/models/world/boulder-crag-a.glb'), wave: 2, category: 'world' },
  'boulder-crag-b': { url: withAssetVersion('/models/world/boulder-crag-b.glb'), wave: 2, category: 'world' },
  'nordic-car': { url: withAssetVersion('/models/world/nordic-car.glb'), wave: 2, category: 'world' },
  'marsh-reeds': { url: withAssetVersion('/models/world/marsh-reeds.glb'), wave: 2, category: 'world' },
  'cable-stayed-pylon': { url: withAssetVersion('/models/world/cable-stayed-pylon.glb'), wave: 2, category: 'world' },

  // Wave 2: 6 Offline-Baked Multi-Species 2-Mesh Tree GLBs (including Riparian Willow)
  'tree-nordic-spruce': { url: withAssetVersion('/models/trees/nordic-spruce.glb'), wave: 2, category: 'tree' },
  'tree-scots-pine': { url: withAssetVersion('/models/trees/scots-pine.glb'), wave: 2, category: 'tree' },
  'tree-autumn-maple': { url: withAssetVersion('/models/trees/autumn-maple.glb'), wave: 2, category: 'tree' },
  'tree-silver-birch': { url: withAssetVersion('/models/trees/silver-birch.glb'), wave: 2, category: 'tree' },
  'tree-tundra-pine': { url: withAssetVersion('/models/trees/tundra-pine.glb'), wave: 2, category: 'tree' },
  'tree-riparian-willow': { url: withAssetVersion('/models/trees/riparian-willow.glb'), wave: 2, category: 'tree' }
}

export const ALL_MODEL_KEYS = Object.keys(ASSET_MANIFEST) as ModelKey[]
export const WAVE1_MODEL_KEYS = ALL_MODEL_KEYS.filter((k) => ASSET_MANIFEST[k].wave === 1)
/** Loaded at the start. `'train'` entries load on demand per train type; `'region'` entries load when nearing their region. */
export const BOOT_MODEL_KEYS = ALL_MODEL_KEYS.filter((k) => ASSET_MANIFEST[k].wave === 1 || ASSET_MANIFEST[k].wave === 2)

export function regionModelKeys(regionId: string): ModelKey[] {
  return ALL_MODEL_KEYS.filter((k) => ASSET_MANIFEST[k].wave === 'region' && ASSET_MANIFEST[k].region === regionId)
}

export type CustomModelLoadFn = (key: ModelKey, entry: AssetManifestEntry) => Promise<THREE.Group | null>

export interface AssetRegistryStats {
  loadedCount: number
  totalCount: number
  failedKeys: ModelKey[]
  textureCache: SharedTextureCacheStats
}

export class AssetRegistry implements AssetLayerContract<ModelKey> {
  private readonly templates = new Map<ModelKey, THREE.Group>()
  private readonly regionTemplates = new Map<string, THREE.Group>()
  private readonly upgradedMaterialCache = new Map<string, THREE.MeshStandardNodeMaterial>()
  private readonly inFlight = new Map<ModelKey, Promise<boolean>>()
  private readonly failedKeys = new Set<ModelKey>()
  private readonly loadingManager = new THREE.LoadingManager()
  private readonly sharedTextureCache: SharedTextureCache
  private readonly customModelLoadFn?: CustomModelLoadFn
  private loaderPromise: Promise<GLTFLoader> | null = null
  private disposed = false

  constructor(
    sharedTextureCache?: SharedTextureCache,
    options?: {
      customModelLoadFn?: CustomModelLoadFn
      maxAnisotropy?: number
      renderer?: THREE.WebGPURenderer
      ktx2WorkerLimit?: number
    }
  ) {
    if (options?.renderer) {
      configureKtx2Loader(options.renderer, options.ktx2WorkerLimit)
    }
    this.sharedTextureCache =
      sharedTextureCache ?? new SharedTextureCache(undefined, options?.maxAnisotropy ?? DEFAULT_ANISOTROPY_CAP)
    activeSharedTextureCache = this.sharedTextureCache
    if (typeof options?.maxAnisotropy === 'number') {
      this.sharedTextureCache.setMaxAnisotropy(options.maxAnisotropy)
    }
    this.customModelLoadFn = options?.customModelLoadFn
    this.loadingManager.addHandler(
      /\.(ktx2|webp|png|jpe?g|avif)(\?.*)?$/i,
      this.sharedTextureCache.createManagerHandler()
    )
  }

  getTargetAnisotropy(): number {
    return this.sharedTextureCache.getTargetAnisotropy()
  }

  setRendererMaxAnisotropy(maxAnisotropy: number): number {
    const resolved = this.sharedTextureCache.setMaxAnisotropy(maxAnisotropy)
    for (const mat of this.upgradedMaterialCache.values()) {
      const m = mat as THREE.MeshStandardNodeMaterial
      applyTextureSamplingDiscipline(m.map, { isColor: true, anisotropy: resolved })
      applyTextureSamplingDiscipline(m.normalMap, { isColor: false, anisotropy: resolved })
      applyTextureSamplingDiscipline(m.roughnessMap, { isColor: false, anisotropy: resolved })
      applyTextureSamplingDiscipline(m.metalnessMap, { isColor: false, anisotropy: resolved })
      applyTextureSamplingDiscipline(m.aoMap, { isColor: false, anisotropy: resolved })
      applyTextureSamplingDiscipline(m.emissiveMap, { isColor: true, anisotropy: resolved })
    }
    return resolved
  }

  private gltfLoader(): Promise<GLTFLoader> {
    this.loaderPromise ??= Promise.all([
      import('three/addons/loaders/GLTFLoader.js'),
      import('three/addons/libs/meshopt_decoder.module.js')
    ]).then(async ([{ GLTFLoader }, { MeshoptDecoder }]) => {
      await MeshoptDecoder.ready
      const loader = new GLTFLoader(this.loadingManager)
      loader.setMeshoptDecoder(MeshoptDecoder)
      loader.setKTX2Loader(this.sharedTextureCache.createManagerHandler() as unknown as Parameters<GLTFLoader['setKTX2Loader']>[0])
      return loader
    })
    return this.loaderPromise
  }

  private upgradeMaterialsToNode(root: THREE.Object3D, category?: AssetManifestEntry['category']): void {
    const baseAniso = this.sharedTextureCache.getTargetAnisotropy()
    const targetAniso = category === 'tree' ? Math.min(4, baseAniso) : baseAniso
    const configureTexture = (
      tex: THREE.Texture | null | undefined,
      isColor: boolean
    ): THREE.Texture | null => {
      return applyTextureSamplingDiscipline(tex, { isColor, anisotropy: targetAniso })
    }

    const upgradedCache = this.upgradedMaterialCache

    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return
      obj.castShadow = true
      obj.receiveShadow = true

      const src = Array.isArray(obj.material) ? obj.material[0] : obj.material
      if (src && !(src instanceof THREE.NodeMaterial)) {
        const std = src as THREE.MeshStandardMaterial
        const hasVertexColors = Boolean(obj.geometry.getAttribute('color'))
        const cacheKey = [
          std.name || '',
          hasVertexColors ? 'vc' : 'novc',
          std.color ? std.color.getHexString() : 'ffffff',
          (std.roughness ?? 0.55).toFixed(3),
          (std.metalness ?? 0.0).toFixed(3),
          std.emissive ? std.emissive.getHexString() : '000000',
          (std.emissiveIntensity ?? 1.0).toFixed(2),
          std.transparent ? 'tr' : 'op',
          (std.opacity ?? 1.0).toFixed(2),
          std.side,
          std.map?.uuid || '',
          std.normalMap?.uuid || ''
        ].join('|')
        const cached = upgradedCache.get(cacheKey)
        if (cached) {
          obj.material = cached
          return
        }

        const nodeMat = new THREE.MeshStandardNodeMaterial({
          color: std.color ? std.color.clone() : new THREE.Color(0xffffff),
          roughness: std.roughness ?? 0.55,
          metalness: std.metalness ?? 0.0,
          vertexColors: hasVertexColors,
          map: configureTexture(std.map, true),
          normalMap: configureTexture(std.normalMap, false),
          normalScale: std.normalScale ? std.normalScale.clone() : new THREE.Vector2(1, 1),
          roughnessMap: configureTexture(std.roughnessMap, false),
          metalnessMap: configureTexture(std.metalnessMap, false),
          aoMap: configureTexture(std.aoMap, false),
          aoMapIntensity: std.aoMapIntensity ?? 1.0,
          emissive: std.emissive ? std.emissive.clone() : new THREE.Color(0x000000),
          emissiveMap: configureTexture(std.emissiveMap, true),
          emissiveIntensity: std.emissiveIntensity ?? 1.0,
          transparent: std.transparent,
          opacity: std.opacity,
          alphaTest: std.alphaTest,
          side: std.side
        })
        nodeMat.name = std.name || obj.name
        if (std.transparent) {
          nodeMat.userData.alwaysTransparent = true
          nodeMat.depthWrite = false
        }
        upgradedCache.set(cacheKey, nodeMat)
        obj.material = nodeMat
      }
    })
  }

  private postProcessLoadedModel(root: THREE.Group, category?: AssetManifestEntry['category']): void {
    dequantizeLoadedScene(root)
    this.upgradeMaterialsToNode(root, category)
    // A train swap must leave the registry's reusable Blender meshes alive. The merge
    // helpers dispose only the temporary unshared geometry they replace.
    if (category === 'train' || category === 'interior' || category === 'prop') {
      root.traverse(node => {
        if (!(node instanceof THREE.Mesh)) return
        node.userData.sharedAssetGeom = true
        for (const material of [node.material].flat()) material.userData.sharedAssetMaterial = true
      })
    }
  }

  async loadModel(key: ModelKey): Promise<boolean> {
    if (this.disposed) return false
    if (this.templates.has(key)) return true
    const running = this.inFlight.get(key)
    if (running) return running

    const entry = ASSET_MANIFEST[key]
    const task = (async (): Promise<boolean> => {
      try {
        if (this.customModelLoadFn) {
          const customRoot = await this.customModelLoadFn(key, entry)
          if (customRoot) {
            this.postProcessLoadedModel(customRoot, entry.category)
            this.templates.set(key, customRoot)
            return true
          }
          this.failedKeys.add(key)
          return false
        }

        const gltf = await (await this.gltfLoader()).loadAsync(entry.url)
        const root = gltf.scene
        this.postProcessLoadedModel(root, entry.category)
        this.templates.set(key, root)
        this.failedKeys.delete(key)
        return true
      } catch (err) {
        this.failedKeys.add(key)
        console.error(`[Assets] Failed to load model '${key}' (${entry.url}):`, err)
        if (!entry.optional) {
          return false
        }
        return false
      } finally {
        this.inFlight.delete(key)
      }
    })()

    this.inFlight.set(key, task)
    return task
  }

  async loadAll(onProgress?: (loaded: number, total: number) => void): Promise<ModelKey[]> {
    const total = BOOT_MODEL_KEYS.length
    let loaded = 0
    await Promise.all(
      BOOT_MODEL_KEYS.map(async (key) => {
        await this.loadModel(key)
        loaded++
        onProgress?.(loaded, total)
      })
    )
    return BOOT_MODEL_KEYS.filter((k) => this.templates.has(k))
  }

  hasModels(keys: readonly ModelKey[]): boolean {
    return keys.every((key) => this.templates.has(key))
  }

  /** True when every model is there. */
  async loadModels(keys: readonly ModelKey[]): Promise<boolean> {
    return (await Promise.all(keys.map((key) => this.loadModel(key)))).every(Boolean)
  }

  async loadWave1(onProgress?: (loaded: number, total: number) => void): Promise<ModelKey[]> {
    const total = WAVE1_MODEL_KEYS.length
    let loaded = 0
    await Promise.all(
      WAVE1_MODEL_KEYS.map(async (key) => {
        await this.loadModel(key)
        loaded++
        onProgress?.(loaded, total)
      })
    )
    return WAVE1_MODEL_KEYS.filter((k) => this.templates.has(k))
  }

  /** Lazy per-region asset (GLB, KTX2, or WebP) outside the boot manifest. */
  async loadRegionAsset(url: string): Promise<void> {
    if (this.disposed) return
    if (/\.(ktx2|webp)(\?|$)/i.test(url)) {
      await this.sharedTextureCache.getOrLoad(url)
      return
    }
    if (this.regionTemplates.has(url)) return
    const gltf = await (await this.gltfLoader()).loadAsync(url)
    if (this.disposed) {
      disposeObject3D(gltf.scene)
      return
    }
    this.postProcessLoadedModel(gltf.scene, 'world')
    this.regionTemplates.set(url, gltf.scene)
  }

  releaseRegionAsset(url: string): void {
    if (/\.(ktx2|webp)(\?|$)/i.test(url)) {
      this.sharedTextureCache.release(url)
      return
    }
    const root = this.regionTemplates.get(url)
    if (!root) return
    this.regionTemplates.delete(url)
    disposeObject3D(root)
  }

  getRegionTexture(url: string): THREE.Texture | null {
    return this.sharedTextureCache.peek(url)
  }

  getRegionTemplate(url: string): THREE.Group | null {
    return this.regionTemplates.get(url) ?? null
  }

  hasModel(key: ModelKey): boolean {
    return this.templates.has(key)
  }

  getTemplate(key: ModelKey): THREE.Group {
    const found = this.templates.get(key)
    if (!found) {
      throw new Error(`Model '${key}' is not loaded in AssetRegistry`)
    }
    return found
  }

  cloneModel(key: ModelKey, options?: { cloneMaterials?: boolean }): THREE.Group {
    const src = this.getTemplate(key)
    const cloned = src.clone(true)
    if (options?.cloneMaterials) {
      const matMap = new Map<THREE.Material, THREE.Material>()
      const copyMat = (m: THREE.Material): THREE.Material => {
        const hit = matMap.get(m)
        if (hit) return hit
        const c = m.clone()
        c.name = m.name
        c.userData = { ...m.userData }
        matMap.set(m, c)
        return c
      }
      cloned.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.material) {
          if (Array.isArray(obj.material)) {
            obj.material = obj.material.map(copyMat)
          } else {
            obj.material = copyMat(obj.material)
          }
        }
      })
    }
    return cloned
  }

  getTextureCache(): SharedTextureCache {
    return this.sharedTextureCache
  }

  getTexturePoolStats(): TexturePoolStats {
    return this.sharedTextureCache.getTexturePoolStats()
  }

  getStats(): AssetRegistryStats {
    return {
      loadedCount: this.templates.size,
      totalCount: ALL_MODEL_KEYS.length,
      failedKeys: Array.from(this.failedKeys),
      textureCache: this.sharedTextureCache.getStats()
    }
  }

  getAssetLayerStats(): AssetLayerStats {
    return {
      loadedCount: this.templates.size,
      totalCount: ALL_MODEL_KEYS.length,
      failedKeys: Array.from(this.failedKeys),
      texturePool: this.sharedTextureCache.getTexturePoolStats()
    }
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    for (const root of this.templates.values()) {
      disposeObject3D(root)
    }
    this.templates.clear()
    for (const root of this.regionTemplates.values()) disposeObject3D(root)
    this.regionTemplates.clear()
    this.inFlight.clear()
    this.failedKeys.clear()
    for (const mat of this.upgradedMaterialCache.values()) {
      mat.dispose()
    }
    this.upgradedMaterialCache.clear()
    this.sharedTextureCache.dispose()
  }
}

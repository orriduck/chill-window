import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { disposeObject3D } from './disposeUtils'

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

  return (url: string) =>
    new Promise<THREE.Texture>((resolve, reject) => {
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

/**
 * Cross-GLB shared texture cache plugged into `THREE.LoadingManager`.
 */
export class SharedTextureCache {
  private entries = new Map<string, Promise<THREE.Texture>>()
  private resolvedTextures = new Map<string, THREE.Texture>()
  private cacheHits = 0
  private cacheMisses = 0
  private readonly loadFn: TextureLoadFn

  constructor(loadFn?: TextureLoadFn) {
    this.loadFn = loadFn ?? createDefaultTextureLoadFn()
  }

  getOrLoad(rawUrl: string): Promise<THREE.Texture> {
    const key = normalizeSharedTextureUrl(rawUrl)
    const existing = this.entries.get(key)
    if (existing) {
      this.cacheHits++
      return existing
    }
    this.cacheMisses++
    const promise = this.loadFn(key)
      .then((tex) => {
        tex.userData.sharedUri = key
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

  getStats(): SharedTextureCacheStats {
    return {
      uniqueUrls: this.entries.size,
      cacheHits: this.cacheHits,
      cacheMisses: this.cacheMisses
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
function ensureFloat32Attributes(geom: THREE.BufferGeometry): boolean {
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
  /^(roof|wall_left|wall_right|window_left|window_right|floor_chassis|bogies|end_bulkheads|gangway_bellows|chassis|pantograph|turntable|wheel_.*|bogie_.*|interactive_.*|theme_.*|prop_.*)$/i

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
  | 'locomotive'
  | 'coach-lounge'
  | 'coach-cafe'
  | 'coach-tail'
  | 'armchair'
  | 'lounge-table'
  | 'parlor-stove'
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

export interface AssetManifestEntry {
  url: string
  wave: 1 | 2
  category: 'train' | 'interior' | 'prop'
  optional?: boolean
}

export const ASSET_MANIFEST: Record<ModelKey, AssetManifestEntry> = {
  // Wave 1: Hero Sculpted 4-Car Train
  locomotive: { url: '/models/train/locomotive.glb', wave: 1, category: 'train' },
  'coach-lounge': { url: '/models/train/coach-lounge.glb', wave: 1, category: 'train' },
  'coach-cafe': { url: '/models/train/coach-cafe.glb', wave: 1, category: 'train' },
  'coach-tail': { url: '/models/train/coach-tail.glb', wave: 1, category: 'train' },

  // Wave 1: Sculpted Cabin Furniture & Fittings
  armchair: { url: '/models/interior/armchair.glb', wave: 1, category: 'interior' },
  'lounge-table': { url: '/models/interior/lounge-table.glb', wave: 1, category: 'interior' },
  'parlor-stove': { url: '/models/interior/parlor-stove.glb', wave: 1, category: 'interior' },
  'table-lamp': { url: '/models/interior/table-lamp.glb', wave: 1, category: 'interior' },
  'tea-service': { url: '/models/interior/tea-service.glb', wave: 1, category: 'interior' },
  'cafe-counter': { url: '/models/interior/cafe-counter.glb', wave: 1, category: 'interior' },
  'cafe-stool': { url: '/models/interior/cafe-stool.glb', wave: 1, category: 'interior' },
  'curtain-panel': { url: '/models/interior/curtain-panel.glb', wave: 1, category: 'interior' },

  // Wave 1: 6 Curated Sculpted Cozy Props
  'prop-gramophone': { url: '/models/interior/prop-gramophone.glb', wave: 1, category: 'prop' },
  'prop-sketchbook': { url: '/models/interior/prop-sketchbook.glb', wave: 1, category: 'prop' },
  'prop-lantern': { url: '/models/interior/prop-lantern.glb', wave: 1, category: 'prop' },
  'prop-fern': { url: '/models/interior/prop-fern.glb', wave: 1, category: 'prop' },
  'prop-spyglass': { url: '/models/interior/prop-spyglass.glb', wave: 1, category: 'prop' },
  'prop-blanket': { url: '/models/interior/prop-blanket.glb', wave: 1, category: 'prop' }
}

export const WAVE1_MODEL_KEYS = Object.keys(ASSET_MANIFEST) as ModelKey[]

export type CustomModelLoadFn = (key: ModelKey, entry: AssetManifestEntry) => Promise<THREE.Group | null>

export interface AssetRegistryStats {
  loadedCount: number
  totalCount: number
  failedKeys: ModelKey[]
  textureCache: SharedTextureCacheStats
}

export class AssetRegistry {
  private readonly templates = new Map<ModelKey, THREE.Group>()
  private readonly inFlight = new Map<ModelKey, Promise<boolean>>()
  private readonly failedKeys = new Set<ModelKey>()
  private readonly loadingManager = new THREE.LoadingManager()
  private readonly sharedTextureCache: SharedTextureCache
  private readonly customModelLoadFn?: CustomModelLoadFn
  private readonly loader: GLTFLoader
  private meshoptReady = false
  private disposed = false

  constructor(
    sharedTextureCache?: SharedTextureCache,
    options?: { customModelLoadFn?: CustomModelLoadFn }
  ) {
    this.sharedTextureCache = sharedTextureCache ?? new SharedTextureCache()
    this.customModelLoadFn = options?.customModelLoadFn
    this.loadingManager.addHandler(
      /\.(webp|png|jpe?g|avif)(\?.*)?$/i,
      this.sharedTextureCache.createManagerHandler()
    )
    this.loader = new GLTFLoader(this.loadingManager)
    this.loader.setMeshoptDecoder(MeshoptDecoder)
  }

  private async ensureMeshoptReady(): Promise<void> {
    if (this.meshoptReady || this.customModelLoadFn) return
    await MeshoptDecoder.ready
    this.loader.setMeshoptDecoder(MeshoptDecoder)
    this.meshoptReady = true
  }

  private upgradeMaterialsToNode(root: THREE.Object3D): void {
    const configureTexture = (
      tex: THREE.Texture | null | undefined,
      isColor: boolean
    ): THREE.Texture | null => {
      if (!tex) return null
      tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace
      tex.anisotropy = 4
      return tex
    }

    const upgradedCache = new Map<string, THREE.MeshStandardNodeMaterial>()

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
          std.side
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

  private postProcessLoadedModel(root: THREE.Group): void {
    dequantizeLoadedScene(root)
    this.upgradeMaterialsToNode(root)
  }

  async loadModel(key: ModelKey): Promise<boolean> {
    if (this.disposed) return false
    if (this.templates.has(key)) return true
    const running = this.inFlight.get(key)
    if (running) return running

    const entry = ASSET_MANIFEST[key]
    const task = (async (): Promise<boolean> => {
      await this.ensureMeshoptReady()
      try {
        if (this.customModelLoadFn) {
          const customRoot = await this.customModelLoadFn(key, entry)
          if (customRoot) {
            this.postProcessLoadedModel(customRoot)
            this.templates.set(key, customRoot)
            return true
          }
          this.failedKeys.add(key)
          return false
        }

        const gltf = await this.loader.loadAsync(entry.url)
        const root = gltf.scene
        this.postProcessLoadedModel(root)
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

  async loadWave1(onProgress?: (loaded: number, total: number) => void): Promise<ModelKey[]> {
    await this.ensureMeshoptReady()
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

  getStats(): AssetRegistryStats {
    return {
      loadedCount: this.templates.size,
      totalCount: WAVE1_MODEL_KEYS.length,
      failedKeys: Array.from(this.failedKeys),
      textureCache: this.sharedTextureCache.getStats()
    }
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    for (const root of this.templates.values()) {
      disposeObject3D(root)
    }
    this.templates.clear()
    this.inFlight.clear()
    this.failedKeys.clear()
    this.sharedTextureCache.dispose()
  }
}

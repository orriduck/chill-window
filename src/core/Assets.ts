import * as THREE from 'three/webgpu'
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { disposeObject3D } from './disposeUtils'
import { withAssetVersion } from './assetVersion'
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
      tex.generateMipmaps = true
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
        tex.generateMipmaps = true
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

export type StaticTrimMaterialClass =
  | 'matte-dielectric'
  | 'gloss-dielectric'
  | 'semi-metallic'
  | 'metallic'

export function classifyStaticTrimMaterial(
  roughness: number,
  metalness: number
): StaticTrimMaterialClass {
  const r = THREE.MathUtils.clamp(Number.isFinite(roughness) ? roughness : 0.65, 0, 1)
  const m = THREE.MathUtils.clamp(Number.isFinite(metalness) ? metalness : 0.05, 0, 1)
  if (m >= 0.5) return 'metallic'
  if (m >= 0.2) return 'semi-metallic'
  return r < 0.55 ? 'gloss-dielectric' : 'matte-dielectric'
}

/**
 * Merge static sub-meshes sharing an identical material + attribute layout into one
 * BufferGeometry per material, slashing WebGPU draw calls on station & village assemblies
 * while preserving animated/emissive/glass/skipped nodes cleanly.
 */
export function mergeStaticMeshesByMaterial(
  root: THREE.Object3D,
  skipNode?: (obj: THREE.Object3D) => boolean
): void {
  const job = beginStaticMerge(root, skipNode)
  while (!stepStaticMerge(job, Number.POSITIVE_INFINITY));
}

interface StaticMergeBucket {
  material: THREE.Material
  name: string
  meshes: THREE.Mesh[]
  relMatrices: THREE.Matrix4[]
}

export interface StaticMergeJob {
  root: THREE.Object3D
  buckets: StaticMergeBucket[]
  next: number
}

/** Collects the merge buckets of `root`; `stepStaticMerge` then merges them a few at a time. */
export function beginStaticMerge(root: THREE.Object3D, skipNode?: (obj: THREE.Object3D) => boolean): StaticMergeJob {
  root.updateMatrixWorld(true)
  const rootInv = root.matrixWorld.clone().invert()

  const isSkipped = (obj: THREE.Object3D): boolean => {
    let cur: THREE.Object3D | null = obj
    while (cur && cur !== root) {
      if (!cur.visible) return true
      if (skipNode && skipNode(cur)) return true
      cur = cur.parent
    }
    return false
  }

  const buckets = new Map<string, StaticMergeBucket>()
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return
    if (obj instanceof THREE.InstancedMesh) return
    if (!obj.geometry || !obj.geometry.getAttribute('position')) return
    if (Array.isArray(obj.material) || !obj.material) return
    if (isSkipped(obj)) return

    const mat = obj.material
    const attrSig = Object.keys(obj.geometry.attributes)
      .sort()
      .map((k) => `${k}:${obj.geometry.attributes[k].itemSize}`)
      .join(',')
    const idxTag = obj.geometry.index ? 'idx' : 'non'
    const key = `${mat.uuid}|${attrSig}|${idxTag}`

    let bucket = buckets.get(key)
    if (!bucket) {
      bucket = { material: mat, name: mat.name || obj.name || 'MergedStatic', meshes: [], relMatrices: [] }
      buckets.set(key, bucket)
    }
    bucket.meshes.push(obj)
    bucket.relMatrices.push(new THREE.Matrix4().multiplyMatrices(rootInv, obj.matrixWorld))
  })
  return { root, buckets: [...buckets.values()].filter((b) => b.meshes.length > 1), next: 0 }
}

/** Merges buckets until `budgetMs` is spent (at least one); returns true when the job is done. */
export function stepStaticMerge(job: StaticMergeJob, budgetMs: number): boolean {
  const t0 = performance.now()
  while (job.next < job.buckets.length) {
    mergeStaticBucket(job.root, job.buckets[job.next++])
    if (performance.now() - t0 >= budgetMs) break
  }
  return job.next >= job.buckets.length
}

function mergeStaticBucket(root: THREE.Object3D, bucket: StaticMergeBucket): void {
  const geoms = bucket.meshes.map((m, i) => {
    const baked = m.geometry.clone()
    ensureFloat32Attributes(baked)
    baked.applyMatrix4(bucket.relMatrices[i])
    return baked
  })
  const merged = mergeGeometries(geoms, false)
  for (const g of geoms) g.dispose()
  if (!merged) return
  merged.computeBoundingBox()
  merged.computeBoundingSphere()

  const mergedMesh = new THREE.Mesh(merged, bucket.material)
  mergedMesh.name = `Merged_${bucket.name}`
  mergedMesh.castShadow = bucket.meshes.some((m) => m.castShadow)
  mergedMesh.receiveShadow = bucket.meshes.some((m) => m.receiveShadow)
  root.add(mergedMesh)

  const disposedOrigGeoms = new Set<THREE.BufferGeometry>()
  for (const orig of bucket.meshes) {
    orig.parent?.remove(orig)
    if (orig.geometry && !orig.userData?.sharedAssetGeom && !disposedOrigGeoms.has(orig.geometry)) {
      disposedOrigGeoms.add(orig.geometry)
      orig.geometry.dispose()
    }
  }
}

const TRIM_CLASS_PARAMS: Record<StaticTrimMaterialClass, { roughness: number; metalness: number }> = {
  'matte-dielectric': { roughness: 0.84, metalness: 0.04 },
  'gloss-dielectric': { roughness: 0.36, metalness: 0.08 },
  'semi-metallic': { roughness: 0.34, metalness: 0.44 },
  metallic: { roughness: 0.28, metalness: 0.86 }
}

const sharedConsolidatedTrimMaterials = new Map<StaticTrimMaterialClass, THREE.MeshStandardNodeMaterial>()

/**
 * Shared singleton vertex-colored PBR trim materials for static consolidated world & station meshes.
 * Reusing these 4 immutable materials across all chunks & stations prevents per-chunk material leaks
 * AND eliminates mid-cruise WebGPU render-pipeline shader compilation stalls!
 */
export function getSharedConsolidatedTrimMaterial(cls: StaticTrimMaterialClass): THREE.MeshStandardNodeMaterial {
  let mat = sharedConsolidatedTrimMaterials.get(cls)
  if (!mat) {
    const p = TRIM_CLASS_PARAMS[cls]
    mat = new THREE.MeshStandardNodeMaterial({
      color: '#ffffff',
      vertexColors: true,
      roughness: p.roughness,
      metalness: p.metalness,
      transparent: false,
      depthWrite: true
    })
    mat.userData.sharedAssetMaterial = true
    mat.name = `Consolidated_${cls}`
    sharedConsolidatedTrimMaterials.set(cls, mat)
  }
  return mat
}

export function getAllSharedConsolidatedTrimMaterials(): THREE.MeshStandardNodeMaterial[] {
  return (Object.keys(TRIM_CLASS_PARAMS) as StaticTrimMaterialClass[]).map((cls) =>
    getSharedConsolidatedTrimMaterial(cls)
  )
}

/**
 * Overland-grade PBR trim consolidation (`consolidateUntexturedStaticMeshes`):
 * Bakes per-material sRGB color into vertex colors for untextured, non-emissive, non-transparent
 * static meshes and merges them into at most 4 PBR-class draw calls (`matte-dielectric`,
 * `gloss-dielectric`, `semi-metallic`, `metallic`), preserving textured/emissive/glass/themeable
 * materials and animated/cutaway nodes untouched!
 */
export function consolidateUntexturedStaticMeshes(
  root: THREE.Object3D,
  options?: {
    skipNode?: (obj: THREE.Object3D) => boolean
    preserveMaterials?: ReadonlySet<THREE.Material>
    cutawayOpacityUniform?: THREE.UniformNode<'float', number>
  }
): void {
  root.updateMatrixWorld(true)
  const rootInv = root.matrixWorld.clone().invert()
  const tmpMat = new THREE.Matrix4()

  const isSkipped = (obj: THREE.Object3D): boolean => {
    let cur: THREE.Object3D | null = obj
    while (cur && cur !== root) {
      if (!cur.visible) return true
      if (options?.skipNode && options.skipNode(cur)) return true
      cur = cur.parent
    }
    return false
  }

  const classParams = TRIM_CLASS_PARAMS

  type TrimBucket = {
    cls: StaticTrimMaterialClass
    castShadow: boolean
    meshes: THREE.Mesh[]
    geoms: THREE.BufferGeometry[]
  }
  const buckets = new Map<string, TrimBucket>()

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || obj instanceof THREE.InstancedMesh) return
    if (!obj.geometry || !obj.geometry.getAttribute('position')) return
    if (Array.isArray(obj.material) || !obj.material) return
    if (isSkipped(obj)) return
    if (options?.preserveMaterials?.has(obj.material)) return

    const m = obj.material as THREE.MeshStandardNodeMaterial
    if (m.transparent || (m.opacity ?? 1) < 0.99) return
    if (m.map || m.normalMap || m.roughnessMap || m.metalnessMap || m.emissiveMap) return
    if (m.colorNode || m.positionNode || m.emissiveNode) return
    if (m.opacityNode && !options?.cutawayOpacityUniform) return
    if (m.emissive && (m.emissive.r + m.emissive.g + m.emissive.b) > 0.02 && (m.emissiveIntensity ?? 1) > 0.02) {
      return
    }
    if (m.side === THREE.DoubleSide) return

    const cls = classifyStaticTrimMaterial(m.roughness ?? 0.65, m.metalness ?? 0.05)
    const key = `${cls}|${obj.castShadow ? 'sh' : 'nosh'}`
    let bucket = buckets.get(key)
    if (!bucket) {
      bucket = { cls, castShadow: obj.castShadow, meshes: [], geoms: [] }
      buckets.set(key, bucket)
    }

    const baked = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone()
    // Keep only position + normal + color so every geometry in the PBR class merges cleanly
    for (const k of Object.keys(baked.attributes)) {
      if (k !== 'position' && k !== 'normal' && k !== 'color') {
        baked.deleteAttribute(k)
      }
    }
    if (!baked.getAttribute('normal')) baked.computeVertexNormals()

    const posAttr = baked.getAttribute('position')
    const col = m.color ?? new THREE.Color(0xffffff)
    const existingCol = baked.getAttribute('color')
    const colors = new Float32Array(posAttr.count * 3)
    if (existingCol) {
      for (let i = 0; i < posAttr.count; i++) {
        colors[i * 3] = existingCol.getX(i) * col.r
        colors[i * 3 + 1] = existingCol.getY(i) * col.g
        colors[i * 3 + 2] = existingCol.getZ(i) * col.b
      }
    } else {
      for (let i = 0; i < posAttr.count; i++) {
        colors[i * 3] = col.r
        colors[i * 3 + 1] = col.g
        colors[i * 3 + 2] = col.b
      }
    }
    baked.setAttribute('color', new THREE.BufferAttribute(colors, 3))

    tmpMat.multiplyMatrices(rootInv, obj.matrixWorld)
    baked.applyMatrix4(tmpMat)
    bucket.meshes.push(obj)
    bucket.geoms.push(baked)
  })

  for (const bucket of buckets.values()) {
    if (bucket.meshes.length <= 1) {
      for (const g of bucket.geoms) g.dispose()
      continue
    }
    const merged = mergeGeometries(bucket.geoms, false)
    for (const g of bucket.geoms) g.dispose()
    if (!merged) continue
    merged.computeBoundingBox()
    merged.computeBoundingSphere()

    let mat: THREE.MeshStandardNodeMaterial
    if (options?.cutawayOpacityUniform) {
      const p = classParams[bucket.cls]
      mat = new THREE.MeshStandardNodeMaterial({
        color: '#ffffff',
        vertexColors: true,
        roughness: p.roughness,
        metalness: p.metalness,
        transparent: false,
        depthWrite: true
      })
      mat.opacityNode = options.cutawayOpacityUniform
      mat.name = `Consolidated_${bucket.cls}`
      mat.userData.chunkOwned = true
    } else {
      mat = getSharedConsolidatedTrimMaterial(bucket.cls)
    }
    const mergedMesh = new THREE.Mesh(merged, mat)
    mergedMesh.name = `Consolidated_${bucket.cls}_${bucket.castShadow ? 'Shadow' : 'Trim'}`
    mergedMesh.castShadow = bucket.castShadow
    mergedMesh.receiveShadow = bucket.meshes.some((m) => m.receiveShadow)
    mergedMesh.userData.baseCastShadow = bucket.castShadow
    root.add(mergedMesh)

    const disposedOrigGeoms = new Set<THREE.BufferGeometry>()
    for (const orig of bucket.meshes) {
      orig.parent?.remove(orig)
      if (orig.geometry && !orig.userData?.sharedAssetGeom && !disposedOrigGeoms.has(orig.geometry)) {
        disposedOrigGeoms.add(orig.geometry)
        orig.geometry.dispose()
      }
    }
  }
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
  | 'locomotive'
  | 'coach-lounge'
  | 'coach-lounge-lod'
  | 'coach-sleeper'
  | 'coach-deluxe'
  | 'coach-cafe'
  | 'passing-cr220j-power'
  | 'passing-cr220j-coach'
  | 'passing-avelia-liberty-power'
  | 'passing-avelia-liberty-coach'
  | 'passing-tgv-m-power'
  | 'passing-tgv-m-coach'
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
  'avelia-coach': { url: withAssetVersion('/models/train/avelia-coach.glb'), wave: 1, category: 'train' },
  'avelia-power': { url: withAssetVersion('/models/train/avelia-power.glb'), wave: 1, category: 'train' },
  'inoui-coach': { url: withAssetVersion('/models/train/inoui-coach.glb'), wave: 1, category: 'train' },
  'inoui-power': { url: withAssetVersion('/models/train/inoui-power.glb'), wave: 1, category: 'train' },
  'cr220j-coach': { url: withAssetVersion('/models/train/cr220j-coach.glb'), wave: 1, category: 'train' },
  'cr220j-power': { url: withAssetVersion('/models/train/cr220j-power.glb'), wave: 1, category: 'train' },
  'cabin-modules': { url: withAssetVersion('/models/interior/cabin-modules.glb'), wave: 1, category: 'interior' },
  'sleeper-six': { url: withAssetVersion('/models/interior/sleeper-six.glb'), wave: 1, category: 'interior' },
  'seat-quiet': { url: withAssetVersion('/models/interior/seat-quiet.glb'), wave: 1, category: 'interior' },
  'seat-family': { url: withAssetVersion('/models/interior/seat-family.glb'), wave: 1, category: 'interior' },
  'seat-second': { url: withAssetVersion('/models/interior/seat-second.glb'), wave: 1, category: 'interior' },
  'seat-avelia-standard': { url: withAssetVersion('/models/interior/seat-avelia-standard.glb'), wave: 1, category: 'interior' },
  'cafe-avelia': { url: withAssetVersion('/models/interior/cafe-avelia.glb'), wave: 1, category: 'interior' },
  'seat-avelia': { url: withAssetVersion('/models/interior/seat-avelia.glb'), wave: 1, category: 'interior' },
  'seat-inoui-standard': { url: withAssetVersion('/models/interior/seat-inoui-standard.glb'), wave: 1, category: 'interior' },
  'cafe-inoui': { url: withAssetVersion('/models/interior/cafe-inoui.glb'), wave: 1, category: 'interior' },
  'seat-inoui': { url: withAssetVersion('/models/interior/seat-inoui.glb'), wave: 1, category: 'interior' },
  'seat-cr220j-standard': { url: withAssetVersion('/models/interior/seat-cr220j-standard.glb'), wave: 1, category: 'interior' },
  'cafe-cr220j': { url: withAssetVersion('/models/interior/cafe-cr220j.glb'), wave: 1, category: 'interior' },
  'cr200j-wy': { url: withAssetVersion('/models/interior/cr200j-wy.glb'), wave: 1, category: 'interior' },
  'cr200j-we': { url: withAssetVersion('/models/interior/cr200j-we.glb'), wave: 1, category: 'interior' },
  'seat-cr220j': { url: withAssetVersion('/models/interior/seat-cr220j.glb'), wave: 1, category: 'interior' },
  // Wave 1: Authentic Double-Ended SBB Giruno & Nightjet Train Shells
  locomotive: { url: withAssetVersion('/models/train/locomotive.glb'), wave: 1, category: 'train' },
  'coach-lounge': { url: withAssetVersion('/models/train/coach-lounge.glb'), wave: 1, category: 'train' },
  'coach-lounge-lod': { url: withAssetVersion('/models/train/coach-lounge-lod.glb'), wave: 1, category: 'train' },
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
  // Wave 2: Regional passing-train shapes (CR220J, Avelia Liberty, TGV M)
  'passing-cr220j-power': { url: withAssetVersion('/models/train/passing-cr220j-power.glb'), wave: 2, category: 'train' },
  'passing-cr220j-coach': { url: withAssetVersion('/models/train/passing-cr220j-coach.glb'), wave: 2, category: 'train' },
  'passing-avelia-liberty-power': { url: withAssetVersion('/models/train/passing-avelia-liberty-power.glb'), wave: 2, category: 'train' },
  'passing-avelia-liberty-coach': { url: withAssetVersion('/models/train/passing-avelia-liberty-coach.glb'), wave: 2, category: 'train' },
  'passing-tgv-m-power': { url: withAssetVersion('/models/train/passing-tgv-m-power.glb'), wave: 2, category: 'train' },
  'passing-tgv-m-coach': { url: withAssetVersion('/models/train/passing-tgv-m-coach.glb'), wave: 2, category: 'train' },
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
  'hokkaido-house-flat': { url: withAssetVersion('/models/world/hokkaido-house-flat.glb'), wave: 2, category: 'world' },
  'hokkaido-house-gable': { url: withAssetVersion('/models/world/hokkaido-house-gable.glb'), wave: 2, category: 'world' },
  'city-block-a': { url: withAssetVersion('/models/world/city-block-a.glb'), wave: 2, category: 'world' },
  'city-block-b': { url: withAssetVersion('/models/world/city-block-b.glb'), wave: 2, category: 'world' },
  'city-block-c': { url: withAssetVersion('/models/world/city-block-c.glb'), wave: 2, category: 'world' },
  boathouse: { url: withAssetVersion('/models/world/boathouse.glb'), wave: 2, category: 'world' },
  lighthouse: { url: withAssetVersion('/models/world/lighthouse.glb'), wave: 2, category: 'world' },
  observatory: { url: withAssetVersion('/models/world/observatory.glb'), wave: 2, category: 'world' },
  'tunnel-portal': { url: withAssetVersion('/models/world/tunnel-portal.glb'), wave: 2, category: 'world' },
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
export const WAVE2_MODEL_KEYS = ALL_MODEL_KEYS.filter((k) => ASSET_MANIFEST[k].wave === 2)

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
    options?: { customModelLoadFn?: CustomModelLoadFn; maxAnisotropy?: number }
  ) {
    this.sharedTextureCache =
      sharedTextureCache ?? new SharedTextureCache(undefined, options?.maxAnisotropy ?? DEFAULT_ANISOTROPY_CAP)
    if (typeof options?.maxAnisotropy === 'number') {
      this.sharedTextureCache.setMaxAnisotropy(options.maxAnisotropy)
    }
    this.customModelLoadFn = options?.customModelLoadFn
    this.loadingManager.addHandler(
      /\.(webp|png|jpe?g|avif)(\?.*)?$/i,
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
    const total = ALL_MODEL_KEYS.length
    let loaded = 0
    await Promise.all(
      ALL_MODEL_KEYS.map(async (key) => {
        await this.loadModel(key)
        loaded++
        onProgress?.(loaded, total)
      })
    )
    return ALL_MODEL_KEYS.filter((k) => this.templates.has(k))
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

  /** Lazy per-region asset (GLB or WebP) outside the boot manifest. */
  async loadRegionAsset(url: string): Promise<void> {
    if (this.disposed) return
    if (/\.webp(\?|$)/i.test(url)) {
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
    if (/\.webp(\?|$)/i.test(url)) {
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

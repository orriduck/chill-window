import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { ensureFloat32Attributes } from './Assets'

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
  skipNode?: (obj: THREE.Object3D) => boolean,
  onMerge?: (merged: THREE.Mesh, sources: readonly THREE.Mesh[]) => void
): void {
  const job = beginStaticMerge(root, skipNode)
  for (const bucket of job.buckets) {
    const mesh = mergeStaticBucket(root, bucket)
    if (mesh) onMerge?.(mesh, bucket.meshes)
  }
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

function mergeStaticBucket(root: THREE.Object3D, bucket: StaticMergeBucket): THREE.Mesh | undefined {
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
  mergedMesh.userData.baseCastShadow = mergedMesh.castShadow
  root.add(mergedMesh)

  const disposedOrigGeoms = new Set<THREE.BufferGeometry>()
  for (const orig of bucket.meshes) {
    orig.parent?.remove(orig)
    if (orig.geometry && !orig.userData?.sharedAssetGeom && !disposedOrigGeoms.has(orig.geometry)) {
      disposedOrigGeoms.add(orig.geometry)
      orig.geometry.dispose()
    }
  }
  return mergedMesh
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

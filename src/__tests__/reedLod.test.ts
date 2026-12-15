import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { consolidateUntexturedStaticMeshes, mergeStaticMeshesByMaterial } from '../core/Assets'
import { buildReedFarGeometry } from '../world/ReedLod'
import { loadMarshReedAssets } from './support/vegetationRig'

/** The light reed clump keeps the shape of the full one: same parts, bounds and vertex layout. */

async function fullReedGeometry(): Promise<THREE.BufferGeometry> {
  const root = (await loadMarshReedAssets()).cloneModel('marsh-reeds', { cloneMaterials: false })
  consolidateUntexturedStaticMeshes(root)
  mergeStaticMeshesByMaterial(root)
  let g: THREE.BufferGeometry | null = null
  root.traverse((o) => {
    if (!g && o instanceof THREE.Mesh) g = o.geometry
  })
  return g!
}

describe('reed far clump', () => {
  it('keeps the bounds and attribute set of the full clump at a sixth of its triangles', async () => {
    const full = await fullReedGeometry()
    const far = buildReedFarGeometry(full)
    const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.getAttribute('position').count) / 3
    expect(tris(full)).toBe(768)
    expect(tris(far)).toBe(4 * 28)
    full.computeBoundingBox()
    far.computeBoundingBox()
    expect(far.boundingBox!.min.distanceTo(full.boundingBox!.min)).toBeLessThan(0.02)
    expect(far.boundingBox!.max.distanceTo(full.boundingBox!.max)).toBeLessThan(0.02)
    expect(Object.keys(far.attributes).sort()).toEqual(Object.keys(full.attributes).sort())
    for (const name of Object.keys(full.attributes)) expect(far.getAttribute(name).itemSize).toBe(full.getAttribute(name).itemSize)
  })
})

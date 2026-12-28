import { readFileSync } from 'node:fs'
import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'meshoptimizer'
import { describe, expect, it } from 'vitest'
import { buildReedFarGeometry, extractMergedReedGeometry } from '../../world/ReedLod'

async function loadMarshReedsScene(): Promise<THREE.Object3D> {
  const buf = readFileSync('public/models/world/marsh-reeds.glb')
  const loader = new GLTFLoader()
  loader.setMeshoptDecoder(MeshoptDecoder)
  const gltf = await loader.parseAsync(
    buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer,
    ''
  )
  return gltf.scene
}

function summarizeVertexColors(geom: THREE.BufferGeometry): { greenCount: number; brownCount: number } {
  const col = geom.getAttribute('color')
  let greenCount = 0
  let brownCount = 0
  for (let i = 0; i < col.count; i++) {
    const r = col.getX(i)
    const g = col.getY(i)
    if (g > r * 1.15) greenCount++
    else if (r > g * 1.5) brownCount++
  }
  return { greenCount, brownCount }
}

describe('ReedLod (OWN-NA-REEDS-001)', () => {
  it('merges both arched green blades/stems and brown cattail heads with node transforms applied', async () => {
    const scene = await loadMarshReedsScene()
    const merged = extractMergedReedGeometry(scene)
    expect(merged).not.toBeNull()
    if (!merged) return

    const bb = merged.boundingBox!
    // Must be grounded at y <= 0 (stems/blades start near -0.06 m) and rise to cattail height (~1.4-1.6 m),
    // NOT raw normalized cattail-head-only vertices spanning [-0.9, +0.9]
    expect(bb.min.y).toBeLessThanOrEqual(0.0)
    expect(bb.min.y).toBeGreaterThan(-0.2)
    expect(bb.max.y).toBeGreaterThan(1.3)
    expect(bb.max.y).toBeLessThan(1.8)

    // Full clump has both cattail heads (768 tris) and green blades/stems (176 tris) = 944 tris
    const pos = merged.getAttribute('position')
    const triCount = merged.index ? merged.index.count / 3 : pos.count / 3
    expect(triCount).toBe(944)

    // Vertex colors must distinguish green blades/stems from brown cattail heads
    const { greenCount, brownCount } = summarizeVertexColors(merged)
    expect(greenCount).toBeGreaterThan(100)
    expect(brownCount).toBeGreaterThan(100)

    merged.dispose()
  })

  it('buildReedFarGeometry keeps slender blades/stems grounded and simplifies only dense cattail heads', async () => {
    const scene = await loadMarshReedsScene()
    const full = extractMergedReedGeometry(scene)!
    const far = buildReedFarGeometry(full)

    const fullBB = full.boundingBox!
    const farBB = far.boundingBox!
    expect(farBB.min.y).toBeLessThanOrEqual(0.0)
    expect(farBB.min.y).toBeGreaterThan(-0.2)
    expect(farBB.max.y).toBeCloseTo(fullBB.max.y, 1)

    const fullTris = full.index ? full.index.count / 3 : full.getAttribute('position').count / 3
    const farTris = far.index ? far.index.count / 3 : far.getAttribute('position').count / 3
    expect(farTris).toBeLessThan(fullTris)
    expect(farTris).toBeGreaterThan(176)

    // Must preserve BOTH green blades/stems AND brown cattail heads (not flattened into one average color)
    const { greenCount, brownCount } = summarizeVertexColors(far)
    expect(greenCount).toBeGreaterThan(100)
    expect(brownCount).toBeGreaterThan(20)

    // Same attribute set as full geometry so both meshes share one render pipeline
    expect(Object.keys(far.attributes).sort()).toEqual(Object.keys(full.attributes).sort())

    full.dispose()
    far.dispose()
  })
})

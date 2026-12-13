import { existsSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import {
  ASSET_MANIFEST,
  AssetRegistry,
  PRESERVE_TRANSFORM_NODE_RE,
  SharedTextureCache,
  WAVE1_MODEL_KEYS,
  dequantizeLoadedScene,
  normalizeSharedTextureUrl
} from '../core/Assets'

describe('Wave 1 Blender Asset Foundry & Runtime GLB Loader', () => {
  it('declares all 18 Wave 1 sculpted train, furniture & cozy prop GLBs on disk within 4 MB', () => {
    expect(WAVE1_MODEL_KEYS).toHaveLength(18)
    let totalBytes = 0
    for (const key of WAVE1_MODEL_KEYS) {
      const entry = ASSET_MANIFEST[key]
      const absPath = resolve(process.cwd(), 'public', entry.url.replace(/^\/+/, ''))
      expect(existsSync(absPath), `Missing GLB on disk for ${key}: ${absPath}`).toBe(true)
      const size = statSync(absPath).size
      expect(size).toBeGreaterThan(2048)
      totalBytes += size
    }
    expect(totalBytes).toBeLessThanOrEqual(4 * 1024 * 1024)
  })

  it('dequantizes KHR_mesh_quantization Int16 attributes into real-world Float32 while preserving cutaway/wheel transforms', () => {
    const root = new THREE.Group()

    const staticGeom = new THREE.BufferGeometry()
    staticGeom.setAttribute(
      'position',
      new THREE.BufferAttribute(new Int16Array([0, 0, 0, 32767, 0, 0, 0, 32767, 0]), 3, true)
    )
    const staticMesh = new THREE.Mesh(staticGeom, new THREE.MeshStandardMaterial())
    staticMesh.name = 'static_trim'
    staticMesh.scale.set(2, 3, 1)
    staticMesh.position.set(1, 0, 0)
    root.add(staticMesh)

    const wheelGeom = new THREE.BufferGeometry()
    wheelGeom.setAttribute(
      'position',
      new THREE.BufferAttribute(new Int16Array([0, 0, 0, 32767, 0, 0, 0, 32767, 0]), 3, true)
    )
    const wheelMesh = new THREE.Mesh(wheelGeom, new THREE.MeshStandardMaterial())
    wheelMesh.name = 'wheel_axle_0'
    wheelMesh.position.set(0, 0.44, 6.2)
    root.add(wheelMesh)

    dequantizeLoadedScene(root)

    expect(staticMesh.geometry.getAttribute('position').array).toBeInstanceOf(Float32Array)
    expect(staticMesh.scale.x).toBeCloseTo(1, 4)
    expect(staticMesh.position.x).toBeCloseTo(0, 4)
    expect(staticMesh.geometry.boundingBox!.max.x).toBeCloseTo(3, 2)

    // Preserved animated node retains its exact pivot translation!
    expect(wheelMesh.geometry.getAttribute('position').array).toBeInstanceOf(Float32Array)
    expect(wheelMesh.position.y).toBeCloseTo(0.44, 4)
    expect(wheelMesh.position.z).toBeCloseTo(6.2, 4)

    for (const preserved of ['roof', 'wall_left', 'wall_right', 'window_left', 'window_right', 'wheel_axle_2', 'turntable']) {
      expect(PRESERVE_TRANSFORM_NODE_RE.test(preserved)).toBe(true)
    }
  })

  it('loads and clones models through AssetRegistry and normalizes shared texture URLs', async () => {
    expect(normalizeSharedTextureUrl('/models/../textures/wood.webp')).toBe('/textures/wood.webp')

    const registry = new AssetRegistry(new SharedTextureCache(), {
      customModelLoadFn: async (key) => {
        const g = new THREE.Group()
        g.name = `Mock_${key}`
        const m = new THREE.Mesh(
          new THREE.BoxGeometry(1, 1, 1),
          new THREE.MeshStandardMaterial({ name: 'theme_wood', color: '#5a3721' })
        )
        g.add(m)
        return g
      }
    })

    const loaded = await registry.loadWave1()
    expect(loaded).toHaveLength(18)
    expect(registry.hasModel('locomotive')).toBe(true)
    expect(registry.hasModel('armchair')).toBe(true)
    expect(registry.getStats().loadedCount).toBe(18)

    const clone = registry.cloneModel('armchair', { cloneMaterials: true })
    expect(clone.name).toBe('Mock_armchair')
    registry.dispose()
  })
})

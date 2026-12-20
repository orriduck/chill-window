import { existsSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import {
  ALL_MODEL_KEYS,
  ASSET_MANIFEST,
  AssetRegistry,
  PRESERVE_TRANSFORM_NODE_RE,
  SharedTextureCache,
  WAVE1_MODEL_KEYS,
  WAVE2_MODEL_KEYS,
  dequantizeLoadedScene,
  mergeStaticMeshesByMaterial,
  normalizeSharedTextureUrl
} from '../core/Assets'
import { stripAssetQuery, withAssetVersion } from '../core/assetVersion'
import { WorldSpline } from '../world/WorldSpline'
import { ForestLodSystem } from '../world/ForestLodSystem'
import { GroundCoverRing } from '../world/GroundCoverRing'
import { ContactAOSystem } from '../atmosphere/ContactAO'
import { ValleyMistSystem } from '../atmosphere/ValleyMist'
import {
  PBR_FAMILY_IDS,
  clonePbrSetWithRepeat,
  clonePbrTextureWithRepeat
} from '../core/pbrLibrary'

describe('Wave 1 + Wave 2 Blender Asset Foundry & Overland Landscape Systems', () => {
  it('declares all 65 sculpted Blender GLBs (23 Wave 1 + 42 Wave 2) on disk within 10 MB', () => {
    expect(WAVE1_MODEL_KEYS).toHaveLength(23)
    expect(WAVE2_MODEL_KEYS).toHaveLength(42)
    expect(ALL_MODEL_KEYS).toHaveLength(65)
    expect(ASSET_MANIFEST['coach-lounge-lod']).toEqual({
      url: withAssetVersion('/models/train/coach-lounge-lod.glb'),
      wave: 1,
      category: 'train'
    })
    expect(ASSET_MANIFEST['coach-sleeper']).toEqual({
      url: withAssetVersion('/models/train/coach-sleeper.glb'),
      wave: 1,
      category: 'train'
    })
    expect(ASSET_MANIFEST['coach-deluxe']).toEqual({
      url: withAssetVersion('/models/train/coach-deluxe.glb'),
      wave: 1,
      category: 'train'
    })
    expect(ASSET_MANIFEST['sleeper-deluxe']).toEqual({
      url: withAssetVersion('/models/interior/sleeper-deluxe.glb'),
      wave: 1,
      category: 'interior'
    })

    let wave1Bytes = 0
    let totalBytes = 0
    for (const key of ALL_MODEL_KEYS) {
      const entry = ASSET_MANIFEST[key]
      expect(entry.url, `${key} must carry per-file SHA-256 ?h=<8-hex>`).toMatch(/\.glb\?h=[0-9a-f]{8}$/)
      const absPath = resolve(process.cwd(), 'public', stripAssetQuery(entry.url).replace(/^\/+/, ''))
      expect(existsSync(absPath), `Missing GLB on disk for ${key}: ${absPath}`).toBe(true)
      const size = statSync(absPath).size
      expect(size).toBeGreaterThan(2048)
      totalBytes += size
      if (entry.wave === 1) wave1Bytes += size
    }
    expect(wave1Bytes).toBeLessThanOrEqual(5 * 1024 * 1024)
    expect(totalBytes).toBeLessThanOrEqual(10 * 1024 * 1024)
  })

  it('dequantizes KHR_mesh_quantization Int16 attributes into real-world Float32 while preserving cutaway/wheel/gate transforms', () => {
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

    expect(wheelMesh.geometry.getAttribute('position').array).toBeInstanceOf(Float32Array)
    expect(wheelMesh.position.y).toBeCloseTo(0.44, 4)
    expect(wheelMesh.position.z).toBeCloseTo(6.2, 4)

    for (const preserved of [
      'roof',
      'wall_left',
      'wall_right',
      'window_left',
      'window_right',
      'wheel_axle_2',
      'turntable',
      'gate_boom',
      'clock_node'
    ]) {
      expect(PRESERVE_TRANSFORM_NODE_RE.test(preserved)).toBe(true)
    }
  })

  it('loads all 65 models through AssetRegistry and merges static meshes by material cleanly', async () => {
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

    const loaded = await registry.loadAll()
    expect(loaded).toHaveLength(65)
    expect(registry.hasModel('locomotive')).toBe(true)
    expect(registry.hasModel('coach-lounge-lod')).toBe(true)
    expect(registry.hasModel('coach-sleeper')).toBe(true)
    expect(registry.hasModel('coach-deluxe')).toBe(true)
    expect(registry.hasModel('bistro-bench')).toBe(true)
    expect(registry.hasModel('sleeper-berth')).toBe(true)
    expect(registry.hasModel('sleeper-minicabin')).toBe(true)
    expect(registry.hasModel('sleeper-deluxe')).toBe(true)
    expect(registry.hasModel('station-house')).toBe(true)
    expect(registry.hasModel('station-european-stone')).toBe(true)
    expect(registry.hasModel('station-metro-terminal')).toBe(true)
    expect(registry.hasModel('station-eastasian-modern')).toBe(true)
    expect(registry.hasModel('station-arctic-modern')).toBe(true)
    expect(registry.hasModel('city-block-a')).toBe(true)
    expect(registry.hasModel('marsh-reeds')).toBe(true)
    expect(registry.hasModel('cable-stayed-pylon')).toBe(true)
    expect(registry.hasModel('passenger-a')).toBe(true)
    expect(registry.hasModel('nordic-car')).toBe(true)
    expect(registry.hasModel('tree-nordic-spruce')).toBe(true)
    expect(registry.hasModel('tree-riparian-willow')).toBe(true)
    expect(registry.getStats().loadedCount).toBe(65)

    // Verify mergeStaticMeshesByMaterial collapses duplicate-material meshes into 1 draw call
    const staticRoot = new THREE.Group()
    const sharedMat = new THREE.MeshStandardMaterial({ name: 'stone' })
    for (let i = 0; i < 6; i++) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), sharedMat)
      mesh.position.set(i * 2, 0, 0)
      staticRoot.add(mesh)
    }
    mergeStaticMeshesByMaterial(staticRoot)
    let meshCount = 0
    staticRoot.traverse((o) => {
      if (o instanceof THREE.Mesh) meshCount++
    })
    expect(meshCount).toBe(1)

    registry.dispose()
  })

  it('populates 3-tier ForestLodSystem, GroundCoverRing, ValleyMistSystem & ContactAOSystem cleanly', () => {
    const spline = new WorldSpline()
    spline.recenterOriginImmediate(240)
    const probeS = 12000
    const smp = spline.sampleLocal(probeS)

    const forest = new ForestLodSystem(spline, null)
    forest.rebuildAround(probeS, smp.pos)
    const fStats = forest.getStats()
    expect(fStats.near + fStats.mid + fStats.far).toBeGreaterThan(250)
    expect(fStats.near).toBeGreaterThan(0)
    expect(fStats.mid).toBeGreaterThan(0)
    expect(fStats.far).toBeGreaterThan(0)
    expect(fStats.shadowCasting).toBeLessThanOrEqual(fStats.near)

    const groundCover = new GroundCoverRing(spline)
    groundCover.rebuildAround(probeS, smp.pos)
    expect(groundCover.getInstanceCount()).toBeGreaterThan(150)

    const mist = new ValleyMistSystem(spline)
    mist.rebuildAround(probeS)
    expect(mist.group.children.length).toBe(1)

    const ao = new ContactAOSystem()
    const dummyRoot = new THREE.Group()
    for (let i = 0; i < 4; i++) {
      const g = new THREE.Group()
      g.position.set(i * 10, 0, 0)
      g.userData.contactAoFootprint = { width: 8, depth: 10, yOffset: 0.05 }
      dummyRoot.add(g)
    }
    ao.rebuildFromRoots([dummyRoot])
    expect(ao.getInstanceCount()).toBe(4)

    forest.dispose()
    groundCover.dispose()
    mist.dispose()
    ao.dispose()
  })

  it('ships all 13 shared WebP PBR material families (39 maps, incl. 6 non-wood SBB/Nordic train PBR sets) within budget and guards null-image clones', () => {
    expect(PBR_FAMILY_IDS).toHaveLength(13)
    for (const nonWoodId of [
      'brushed-aluminum',
      'mineral-composite',
      'kvadrat-wool',
      'sbb-dotted-fabric',
      'perforated-ceiling',
      'exterior-composite'
    ] as const) {
      expect(PBR_FAMILY_IDS).toContain(nonWoodId)
    }

    let pbrBytes = 0
    for (const family of PBR_FAMILY_IDS) {
      for (const suffix of ['albedo', 'normal', 'roughness'] as const) {
        const absPath = resolve(process.cwd(), 'public', 'textures', 'pbr', `${family}_${suffix}.webp`)
        expect(existsSync(absPath), `Missing WebP PBR map on disk: ${absPath}`).toBe(true)
        const size = statSync(absPath).size
        expect(size).toBeGreaterThan(2048)
        pbrBytes += size
      }
    }
    expect(pbrBytes).toBeLessThanOrEqual(3 * 1024 * 1024)

    // WebGPU safety guard: never clone a Texture whose image has not decoded yet
    const unloadedTex = new THREE.Texture()
    expect(unloadedTex.image).toBeFalsy()
    expect(clonePbrTextureWithRepeat(unloadedTex, true, 2, 2)).toBeNull()

    const emptyClone = clonePbrSetWithRepeat(null, 2, 2)
    expect(emptyClone.albedo).toBeNull()
    expect(emptyClone.normal).toBeNull()
    expect(emptyClone.roughness).toBeNull()
    unloadedTex.dispose()
  })
})

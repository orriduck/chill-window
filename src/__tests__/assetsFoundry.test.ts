import { existsSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { dequantizeLoadedScene } from '../core/Assets'
import { PBR_FAMILY_IDS, clonePbrSetWithRepeat, clonePbrTextureWithRepeat } from '../core/pbrLibrary'

describe('Wave 1 + Wave 2 Blender Asset Foundry & Overland Landscape Systems', () => {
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

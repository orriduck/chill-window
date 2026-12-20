import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { createForest, DetailLevel, withMaterialFeatures, type Forest } from '@casmo/tree.js'
import realistic from '@casmo/tree.js/styles/realistic'
import { maple, pine, spruce } from '@casmo/tree.js/species'
import {
  configureDetailLevelShadows,
  stripFruitAndFlowers,
  TREEJS_LOD_CONFIG
} from '../world/treejs/TreeJsForestLayer'

describe('TreeJsForestLayer LOD and shadow optimization', () => {
  it('strips fruit and flower meshes from spruce, pine, and maple definitions', () => {
    for (const species of [spruce, pine, maple]) {
      const raw = realistic.apply(species, undefined, { targetHeight: [11, 13] })
      const cleaned = withMaterialFeatures(stripFruitAndFlowers(raw), { crownNormals: 0.75 })
      const forest = createForest(cleaned, [], { variants: 1, seed: 11 })
      try {
        const v = forest.variants[0]
        expect(v.fruit).toBeNull()
        expect(v.flowers).toBeNull()
        expect(v.meshes).toHaveLength(2)
      } finally {
        forest.dispose()
      }
    }
  })

  it('keeps Full shadows enabled while disabling shadow casting on Light and Impostor levels', () => {
    const fullWood = new THREE.Mesh()
    const fullLeaves = new THREE.Mesh()
    const lightWood = new THREE.Mesh()
    const lightLeaves = new THREE.Mesh()
    const impostor = new THREE.Mesh()
    for (const m of [fullWood, fullLeaves, lightWood, lightLeaves, impostor]) {
      m.castShadow = true
      m.receiveShadow = true
    }

    const fakeForest = {
      lodActive: true,
      variants: [
        {
          levels: {
            levels: [
              { level: DetailLevel.Full, meshes: [fullWood, fullLeaves] },
              { level: DetailLevel.Light, meshes: [lightWood, lightLeaves] },
              { level: DetailLevel.Impostor, meshes: [impostor] }
            ]
          }
        }
      ]
    } as unknown as Forest

    expect(configureDetailLevelShadows(fakeForest)).toBe(true)
    expect(fullWood.castShadow).toBe(true)
    expect(fullWood.receiveShadow).toBe(true)
    expect(fullLeaves.castShadow).toBe(true)
    expect(fullLeaves.receiveShadow).toBe(true)
    expect(lightWood.castShadow).toBe(false)
    expect(lightWood.receiveShadow).toBe(true)
    expect(lightLeaves.castShadow).toBe(false)
    expect(lightLeaves.receiveShadow).toBe(true)
    expect(impostor.castShadow).toBe(false)
    expect(impostor.receiveShadow).toBe(false)
  })

  it('keeps tightened LOD cutoffs that preserve near-window clarity', () => {
    expect(TREEJS_LOD_CONFIG.lightM).toBeGreaterThanOrEqual(40)
    expect(TREEJS_LOD_CONFIG.lightM).toBeLessThanOrEqual(55)
    expect(TREEJS_LOD_CONFIG.impostorM).toBeGreaterThanOrEqual(120)
    expect(TREEJS_LOD_CONFIG.impostorM).toBeLessThanOrEqual(165)
    expect(TREEJS_LOD_CONFIG.maxDistanceM).toBeGreaterThanOrEqual(900)
  })
})

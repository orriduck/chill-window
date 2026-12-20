import { existsSync, readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { ASSET_MANIFEST, type AssetRegistry, type ModelKey } from '../core/Assets'
import { getGlobalStationById, getStationStopS } from '../world/GlobalRailNetwork'
import { WorldSpline } from '../world/WorldSpline'
import { buildBiomeLandmark, buildSettlementApproachCluster, createStructureMaterials } from '../world/WorldStructures'

interface GlbJson {
  meshes?: { primitives?: { indices?: number; attributes?: { POSITION?: number } }[] }[]
  accessors?: { count: number; min?: number[] }[]
  images?: unknown[]
  materials?: { name?: string }[]
}

function readGlbHeaderJson(absPath: string): GlbJson {
  const buf = readFileSync(absPath)
  const chunkLen = buf.readUInt32LE(12)
  return JSON.parse(buf.subarray(20, 20 + chunkLen).toString('utf8')) as GlbJson
}

function glbStats(relPath: string) {
  const abs = resolve(process.cwd(), relPath)
  expect(existsSync(abs), relPath).toBe(true)
  const bytes = statSync(abs).size
  const gltf = readGlbHeaderJson(abs)
  let tris = 0
  let minY = Infinity
  for (const m of gltf.meshes ?? []) {
    for (const p of m.primitives ?? []) {
      const idx = p.indices ?? p.attributes?.POSITION
      const acc = idx !== undefined ? gltf.accessors?.[idx] : undefined
      if (acc) tris += Math.floor(acc.count / 3)
      const posIdx = p.attributes?.POSITION
      const pos = posIdx !== undefined ? gltf.accessors?.[posIdx] : undefined
      if (pos?.min && typeof pos.min[1] === 'number') {
        minY = Math.min(minY, pos.min[1])
      }
    }
  }
  const materials = (gltf.materials ?? []).map((m) => m.name ?? '')
  return { bytes, tris, minY, embeddedImages: (gltf.images ?? []).length, materials }
}

function makeStubAssets(available: ModelKey[]) {
  const set = new Set(available)
  const requested: ModelKey[] = []
  const stub = {
    hasModel: (k: ModelKey) => set.has(k),
    cloneModel: (k: ModelKey) => {
      requested.push(k)
      const g = new THREE.Group()
      g.name = `Stub_${k}`
      const wall = new THREE.Mesh(
        new THREE.BoxGeometry(7.6, 5.2, 9.2),
        new THREE.MeshStandardNodeMaterial({ name: 'wall_primary' })
      )
      wall.material.name = 'wall_primary'
      const roof = new THREE.Mesh(
        new THREE.BoxGeometry(8.2, 0.2, 9.6),
        new THREE.MeshStandardNodeMaterial({ name: k === 'hokkaido-house-gable' ? 'roof_steel' : 'steel_painted' })
      )
      roof.material.name = k === 'hokkaido-house-gable' ? 'roof_steel' : 'steel_painted'
      const snow = new THREE.Mesh(
        new THREE.BoxGeometry(7.2, 0.2, 8.8),
        new THREE.MeshStandardNodeMaterial({ name: 'roof_snow' })
      )
      snow.material.name = 'roof_snow'
      g.add(wall, roof, snow)
      return g
    }
  } as unknown as AssetRegistry
  return { stub, requested }
}

describe('Hokkaido regional houses', () => {
  it('ships lean sculpted flat-roof and steel-gable GLBs with deep plinths and zero embedded textures', () => {
    expect(ASSET_MANIFEST['hokkaido-house-flat'].url).toContain('/models/world/hokkaido-house-flat.glb')
    expect(ASSET_MANIFEST['hokkaido-house-gable'].url).toContain('/models/world/hokkaido-house-gable.glb')

    const flat = glbStats('public/models/world/hokkaido-house-flat.glb')
    const gable = glbStats('public/models/world/hokkaido-house-gable.glb')

    for (const s of [flat, gable]) {
      expect(s.bytes).toBeLessThan(100 * 1024)
      expect(s.tris).toBeGreaterThan(500)
      expect(s.tris).toBeLessThan(4000)
      expect(s.embeddedImages).toBe(0)
      expect(s.minY).toBeLessThanOrEqual(-2.5)
      expect(s.materials).toContain('wall_primary')
      expect(s.materials).toContain('concrete_arch')
      expect(s.materials).toContain('roof_snow')
    }
    expect(gable.materials).toContain('roof_steel')
  })

  it('replaces Swiss chalets in Hokkaido settlements and outskirts while keeping Alps chalets intact', () => {
    const mats = createStructureMaterials(
      null,
      new THREE.MeshStandardNodeMaterial({ color: '#7e8690' }),
      new THREE.MeshStandardNodeMaterial({ color: '#ffe3a4' })
    )
    const spline = new WorldSpline()
    const asahikawa = getGlobalStationById('asahikawa')
    const innsbruck = getGlobalStationById('innsbruck-hbf')
    const hkSmp = spline.sampleCorridor(getStationStopS(asahikawa.index) + 1200)
    const alpsSmp = spline.sampleCorridor(getStationStopS(innsbruck.index) + 1200)

    const hkAssets = makeStubAssets(['chalet-a', 'chalet-b', 'hokkaido-house-flat', 'hokkaido-house-gable'])
    const hkLandmark = buildBiomeLandmark('farmhouse', hkSmp, 38, mats, hkAssets.stub)
    expect(hkLandmark.group.name).toBe('HokkaidoFarmhouse')
    expect(hkAssets.requested).toEqual(['hokkaido-house-gable', 'hokkaido-house-flat'])

    hkAssets.requested.length = 0
    buildSettlementApproachCluster('town', 'jp-concourse', hkSmp, 42, mats, hkAssets.stub, 0, 'regional')
    expect(hkAssets.requested).toEqual(['hokkaido-house-flat', 'hokkaido-house-gable', 'hokkaido-house-flat'])
    expect(hkAssets.requested).not.toContain('chalet-a')
    expect(hkAssets.requested).not.toContain('chalet-b')

    const alpsAssets = makeStubAssets(['chalet-a', 'chalet-b', 'hokkaido-house-flat', 'hokkaido-house-gable'])
    const alpsLandmark = buildBiomeLandmark('farmhouse', alpsSmp, 38, mats, alpsAssets.stub)
    expect(alpsLandmark.group.name).toBe('AutumnFarmhouse')
    expect(alpsAssets.requested).toEqual(['chalet-b'])

    alpsAssets.requested.length = 0
    buildSettlementApproachCluster('town', 'alpine-halt', alpsSmp, 42, mats, alpsAssets.stub, 0, 'regional')
    expect(alpsAssets.requested).toEqual(['chalet-a', 'chalet-b', 'chalet-a'])
    expect(alpsAssets.requested).not.toContain('hokkaido-house-flat')
    expect(alpsAssets.requested).not.toContain('hokkaido-house-gable')
  })
})

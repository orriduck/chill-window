import { existsSync, readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ASSET_MANIFEST } from '../core/Assets'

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
})

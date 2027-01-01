import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { Box3, Mesh, MeshStandardMaterial, Triangle, Vector3 } from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { describe, expect, it } from 'vitest'
import { ASSET_MANIFEST, BOOT_MODEL_KEYS, dequantizeLoadedScene } from '../../core/Assets'

const file = '/models/world/greenland_station_kit.glb'
const bytes = readFileSync('public' + file)
const json = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString())
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const { scene } = await loader.parseAsync(Uint8Array.from(bytes).buffer, '')
dequantizeLoadedScene(scene)
scene.updateMatrixWorld(true)

const station = scene.getObjectByName('PolarStation')!
const span = scene.getObjectByName('PolarSpan')!
const bounds = (name: string) => new Box3().setFromObject(scene.getObjectByName(name)!, true)
const finish = (name: string) => (scene.getObjectByName(name) as Mesh).material as MeshStandardMaterial

describe('Greenland elevated station kit', () => {
  it('ships a versioned, self-contained Meshopt kit outside the boot set', () => {
    const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 8)
    expect(ASSET_MANIFEST['greenland-station-kit'].url).toContain(file + '?h=' + hash)
    expect(BOOT_MODEL_KEYS).not.toContain('greenland-station-kit')
    expect(json.extensionsRequired).toContain('EXT_meshopt_compression')
    expect(json.images ?? []).toEqual([])
    expect(json.textures ?? []).toEqual([])
    expect(json.buffers.every((b: { uri?: string }) => !b.uri)).toBe(true)
    expect(json.materials.every((m: { pbrMetallicRoughness: unknown }) => m.pbrMetallicRoughness)).toBe(true)
    expect(finish('SnowRoofAndCladding').name).toBe('CoastalEnamel')
    expect(finish('WindbreakAndConcourse').transparent).toBe(true)
    expect(finish('LinearLights').emissive.r).toBeGreaterThan(finish('LinearLights').emissive.b)
  })

  it('separates the two reusable assemblies and joins a 24 m span at either end', () => {
    expect(station.children.map(o => o.name).sort()).toEqual([
      'CanopyRibs', 'LinearLights', 'Platforms', 'SnowRoofAndCladding', 'SoffitAndSeats',
      'StairAndLift', 'StationPiles', 'WaitingShelters', 'WindbreakAndConcourse'
    ])
    expect(span.children.map(o => o.name).sort()).toEqual(['BoxGirder', 'IceParapets', 'TwinPiles'])
    const girder = bounds('BoxGirder'), platforms = bounds('Platforms')
    expect(girder.max.y).toBeCloseTo(-0.55, 3)
    expect(girder.max.z - girder.min.z).toBeCloseTo(24, 3)
    expect(platforms.max.z).toBeCloseTo(120 + girder.min.z, 3)
    expect(platforms.min.z).toBeCloseTo(-120 + girder.max.z, 3)
    expect(bounds('WaitingShelters').min.y).toBeCloseTo(0.96, 2)
    for (const part of ['TwinPiles', 'StationPiles']) expect(bounds(part).min.y).toBeLessThan(-10)
  })

  it.each([0, -4.2])('keeps the full swept envelope clear at track x = %s m', x => {
    // Test faces, including faces spanning both rails with every vertex outside the gauge.
    const gauge = new Box3(new Vector3(x - 1.62, 0.05, -109), new Vector3(x + 1.62, 5.8, 109))
    const tri = new Triangle()
    scene.traverse(o => {
      if (!(o instanceof Mesh)) return
      const pos = o.geometry.getAttribute('position'), index = o.geometry.index
      const at = (i: number) => index ? index.getX(i) : i
      for (let i = 0; i < (index?.count ?? pos.count); i += 3) {
        tri.a.fromBufferAttribute(pos, at(i)).applyMatrix4(o.matrixWorld)
        tri.b.fromBufferAttribute(pos, at(i + 1)).applyMatrix4(o.matrixWorld)
        tri.c.fromBufferAttribute(pos, at(i + 2)).applyMatrix4(o.matrixWorld)
        if (gauge.intersectsTriangle(tri)) throw new Error(`${o.name} crosses track ${x} at triangle ${i / 3}`)
      }
    })
  })
})

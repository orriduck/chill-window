import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { Box3, Mesh, Triangle, Vector3, type Object3D } from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { ASSET_MANIFEST, BOOT_MODEL_KEYS } from '../../core/Assets'
import { ASSET_HASHES } from '../../generated/assetHashes'

const parts = {
  'polar-checkpoint': 'Plinth CustomsBooth WeatherCanopy BilingualSign GateDrive GateHinge DropArm TwinFlags ApproachLights',
  'polar-viaduct': 'BoxGirder MarinePiers IceCollars FanStays WindParapets',
  'polar-island': 'ArmoredSkirt IceDeflector DescendingRamp PortalVault ServiceApron Beacon Helipad',
  'polar-lining': 'SegmentalLining RecessedLED SeaMosaic',
  'polar-lining-b': 'SegmentalLining RecessedLED SeaMosaic',
  'polar-border': 'SegmentalLining RecessedLED AuroraTransition NeutralSeam'
}
type Key = keyof typeof parts
const keys = Object.keys(parts) as Key[]
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
async function load(key: Key) {
  const path = '/models/world/' + key + '.glb'
  const bytes = readFileSync('public' + path)
  const json = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString())
  const { scene } = await loader.parseAsync(Uint8Array.from(bytes).buffer, '')
  return { path, bytes, json, scene }
}
const kit = Object.fromEntries(await Promise.all(keys.map(async key => [key, await load(key)]))) as
  Record<Key, Awaited<ReturnType<typeof load>>>

function bounds(obj: Object3D) {
  return new Box3().setFromObject(obj, true)
}

// Test decoded triangles, including faces that span the whole opening without a vertex inside it.
function clear(root: Object3D, envelopes: Box3[]) {
  root.updateMatrixWorld(true)
  root.traverse(obj => {
    if (!(obj instanceof Mesh)) return
    const { index, attributes } = obj.geometry
    const tri = new Triangle()
    const corners = [tri.a, tri.b, tri.c]
    const extent = new Box3()
    for (let i = 0; i < index.count; i += 3) {
      corners.forEach((v, k) => v.fromBufferAttribute(attributes.position, index.getX(i + k)).applyMatrix4(obj.matrixWorld))
      if (!(tri.getArea() > 1e-10)) throw new Error('Collapsed triangle in ' + obj.name)
      extent.setFromPoints(corners)
      for (const box of envelopes) {
        if (box.intersectsBox(extent) && box.intersectsTriangle(tri)) {
          throw new Error(obj.name + ' obstructs ' + JSON.stringify(box))
        }
      }
    }
  })
}

describe('Polar crossing modules', () => {
  it.each(keys)('%s ships independent versioned Meshopt parts with self-contained PBR finishes', key => {
    const { json, path, bytes, scene } = kit[key]
    expect(BOOT_MODEL_KEYS).not.toContain(key)
    expect(ASSET_MANIFEST[key].region).toBeUndefined()
    expect(ASSET_HASHES[path]).toBe(createHash('sha256').update(bytes).digest('hex').slice(0, 8))
    expect(ASSET_MANIFEST[key].url).toContain(path + '?h=' + ASSET_HASHES[path])
    expect(json.extensionsRequired).toContain('EXT_meshopt_compression')
    expect(json.images ?? []).toEqual([])
    expect(json.textures ?? []).toEqual([])
    for (const mat of json.materials) expect(mat.pbrMetallicRoughness).toBeDefined()
    expect(json.materials.some((m: { emissiveFactor?: number[] }) => m.emissiveFactor?.some(v => v > 0))).toBe(true)
    for (const name of parts[key].split(' ')) {
      expect(bounds(scene.getObjectByName(name)!).isEmpty(), name).toBe(false)
    }
  })

  it('opens the arm clear of the 4 m lane and fits under an 8 m interchange with 0.9 m to spare', () => {
    const scene = kit['polar-checkpoint'].scene.clone()
    const hinge = scene.getObjectByName('GateHinge')!
    expect(bounds(hinge).max.x).toBeGreaterThan(4)
    expect(bounds(scene).max.y).toBeLessThan(7.1)
    hinge.rotation.z = Math.PI / 2
    expect(bounds(hinge).max.x).toBeLessThan(0)
    expect(bounds(scene).max.y).toBeLessThan(7.1)
    clear(scene, [new Box3(new Vector3(0, 0, -6), new Vector3(4, 4.4, 6))])
  })

  it('connects the marine span to the ramp and keeps the curved portal open below sea level', () => {
    const bridge = kit['polar-viaduct'].scene
    const deck = bounds(bridge.getObjectByName('BoxGirder')!)
    expect(deck.max.z - deck.min.z).toBeCloseTo(160, 1)
    expect(deck.min.y).toBeGreaterThan(13)
    expect(deck.max.y).toBeCloseTo(16.05, 1)
    clear(bridge, [new Box3(new Vector3(-4, 16.1, -80), new Vector3(4, 22, 80))])
    const island = kit['polar-island'].scene
    const ramp = bounds(island.getObjectByName('DescendingRamp')!)
    expect(ramp.min.z).toBeCloseTo(-130, 1)
    expect(ramp.max.z).toBeCloseTo(130, 0)
    expect(ramp.min.y).toBeLessThan(-4)
    const passage = Array.from({ length: 130 }, (_, i) => {
      const s = i * 2 - 129
      const x = s < 38 ? -12 * Math.cos(Math.PI * (s + 130) / 168) : 12 + 14 * Math.sin(Math.PI * (s - 38) / 92) ** 2
      const y = 16.05 - (s + 130) * .058 - Math.max(0, s - 38) * .05
      return new Box3(new Vector3(x - 3, y + .14, -s - 1), new Vector3(x + 3, y + 5.8, -s + 1))
    })
    clear(island, passage)
  })

  it.each(['polar-lining', 'polar-lining-b', 'polar-border'] as const)('%s leaves the same 6 × 6 m bore', key => {
    const scene = kit[key].scene
    const half = key === 'polar-border' ? 12 : 3
    expect(bounds(scene).min.z).toBeCloseTo(-half, 2)
    expect(bounds(scene).max.z).toBeCloseTo(half, 2)
    clear(scene, [new Box3(new Vector3(-3, .02, -half), new Vector3(3, 6, half))])
  })

  it('moves from blue to pearl to amber across a centred luminous seam', () => {
    const border = kit['polar-border'].scene
    border.updateMatrixWorld(true)
    const mosaic = border.getObjectByName('AuroraTransition') as Mesh
    const { color, position } = mosaic.geometry.attributes
    const tint = (z: number) => {
      const mean = new Vector3()
      let count = 0
      for (let i = 0; i < position.count; i++) {
        const p = new Vector3().fromBufferAttribute(position, i).applyMatrix4(mosaic.matrixWorld)
        if (Math.abs(p.z - z) > .25) continue
        mean.add(new Vector3().fromBufferAttribute(color, i))
        count++
      }
      return mean.divideScalar(count)
    }
    const a = tint(10), mid = tint(0), b = tint(-10)
    expect(a.z).toBeGreaterThan(a.x)
    expect(b.x).toBeGreaterThan(b.z)
    expect(mid.length()).toBeGreaterThan(Math.max(a.length(), b.length()))
    expect(bounds(border.getObjectByName('NeutralSeam')!).getCenter(new Vector3()).z).toBeCloseTo(0, 2)
  })
})

import { expectEmbeddedFinish } from '../support/embeddedWebp'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { Box3, Mesh, Raycaster, Triangle, Vector3, type Object3D } from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { ASSET_MANIFEST, BOOT_MODEL_KEYS } from '../../core/Assets'
import { ASSET_HASHES } from '../../generated/assetHashes'
import { DOUBLE_TRACK_CENTER_LAT_M } from '../../world/GlobalRailNetwork'

const parts = {
  'polar-checkpoint': 'BorderPlatforms InspectionHalls PlatformCanopies PassportControl LaneReaders ReturnReaders WaitingRoom ReturnLounge PlatformEdges ReturnEdges SeatingAndLights BorderNames CustomsGantry CanadaFlag GreenlandFlag PlatformReturns',
  'polar-perimeter': 'OutboundMesh',
  'polar-viaduct': 'BoxGirder MarinePiers IceCollars FanStays WindParapets',
  'polar-island': 'ArmoredSkirt IceDeflector DescendingRamp PortalVault QuayPaving RampRails PatrolPath ServiceApron Beacon Helipad',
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
function intersections(root: Object3D, envelopes: Box3[]) {
  const hits = new Set<string>()
  root.updateWorldMatrix(true, true)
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
          hits.add(obj.name)
        }
      }
    }
  })
  return Array.from(hits)
}

function clear(root: Object3D, envelopes: Box3[]) {
  expect(intersections(root, envelopes)).toEqual([])
}

function tracks(x: number, rail: number, z: number, halfLength: number) {
  return [-1, 1].map(sign => {
    const centre = x + sign * DOUBLE_TRACK_CENTER_LAT_M
    return new Box3(
      new Vector3(centre - 1.62, rail + 0.12, z - halfLength),
      new Vector3(centre + 1.62, rail + 5.6, z + halfLength)
    )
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
    expect(json.extensionsRequired).toContain('EXT_texture_webp')
    for (const image of json.images) {
      expect(image.mimeType).toBe('image/webp')
      expect(image.bufferView).toBeDefined()
      expect(image.uri).toBeUndefined()
    }
    const surface = {
      'polar-checkpoint': 'PassportControl', 'polar-perimeter': 'OutboundMesh',
      'polar-viaduct': 'MarinePiers', 'polar-island': 'QuayPaving', 'polar-border': 'AuroraTransition',
      'polar-lining': 'SeaMosaic', 'polar-lining-b': 'SeaMosaic'
    }[key]
    expectEmbeddedFinish(scene, surface)
    for (const mat of json.materials) expect(mat.pbrMetallicRoughness).toBeDefined()
    expect(json.materials.some((m: { emissiveFactor?: number[] }) => m.emissiveFactor?.some(v => v > 0))).toBe(true)
    for (const name of parts[key].split(' ')) {
      expect(bounds(scene.getObjectByName(name)!).isEmpty(), name).toBe(false)
    }
  })

  it('fits both trains at the 204 m customs platforms beneath an 8 m interchange', () => {
    const scene = kit['polar-checkpoint'].scene
    const platforms = bounds(scene.getObjectByName('BorderPlatforms')!)
    expect(platforms.min.z).toBeCloseTo(-102, 2)
    expect(platforms.max.z).toBeCloseTo(102, 2)
    expect(8 - bounds(scene).max.y).toBeGreaterThan(0.17)
    expect(bounds(scene.getObjectByName('CustomsGantry')!).min.y).toBeGreaterThan(6.2)
    const glass = kit['polar-checkpoint'].json.materials.find((m: { name: string }) => m.name === 'Curtain')
    expect(glass.alphaMode).toBe('BLEND')
    clear(scene, tracks(0, 0, 0, 102))
  })

  it('shows the Canadian red side fields and the Greenland counterchanged disc towards the hoist', () => {
    const scene = kit['polar-checkpoint'].scene
    scene.updateMatrixWorld(true)
    function red(name: string, x: number, y: number) {
      const ray = new Raycaster(new Vector3(x, y, 69), new Vector3(0, 0, -1))
      const hit = ray.intersectObject(scene.getObjectByName(name)!)[0]
      const color = (hit.object as Mesh).geometry.attributes.color
      return color.getX(hit.face!.a) > 0.65 && color.getY(hit.face!.a) < 0.1
    }
    expect([-9.5, -8.88, -8.2, -7.54, -6.8].map(x => red('CanadaFlag', x, 6.8)))
      .toEqual([true, false, true, false, true])
    expect([6.63, 6.05].map(y => [6.82, 7.58, 8.31].map(x => red('GreenlandFlag', x, y))))
      .toEqual([[false, true, false], [true, false, true]])
  })

  it('encloses both sides from the platform returns to the bridge without gaps between wire panels', () => {
    const fence = kit['polar-perimeter'].scene
    clear(fence, tracks(0, 0, -6, 6))
    for (const side of [-1, 1]) {
      const x = 5.4 * side
      const join = (part: Object3D, z: number, h: number) => {
        const box = new Box3(new Vector3(x - .1, h, z - .1), new Vector3(x + .1, h + .12, z + .1))
        expect(intersections(part, [box])).not.toHaveLength(0)
      }
      join(kit['polar-checkpoint'].scene.getObjectByName('PlatformReturns')!, -102, 2.07)
      join(kit['polar-viaduct'].scene.getObjectByName('WindParapets')!, 80, 16.63 + 2.07)
      for (let j = 0; j <= 12; j++) join(fence, -j, 1.32)
    }
  })

  it('keeps both tracks clear from the bridge to the submerged portal outlet', () => {
    const bridge = kit['polar-viaduct'].scene
    const deck = bounds(bridge.getObjectByName('BoxGirder')!)
    expect(deck.max.z - deck.min.z).toBeCloseTo(160, 1)
    expect(deck.min.y).toBeGreaterThan(13)
    expect(deck.max.y).toBeCloseTo(16.05, 1)
    clear(bridge, tracks(0, 16.63, 0, 80))
    const island = kit['polar-island'].scene
    const ramp = bounds(island.getObjectByName('DescendingRamp')!)
    expect(ramp.min.z).toBeCloseTo(-390, 1)
    expect(ramp.max.z).toBeCloseTo(390, 0)
    const outlet = bounds(island.getObjectByName('PortalVault')!).min.y
    expect(outlet).toBeCloseTo(-9.15, 2)
    expect(outlet + bounds(kit['polar-lining'].scene).max.y).toBeLessThan(-1)
    const passage = Array.from({ length: 195 }, (_, i) => {
      const run = i * 4 + 2
      const x = -12 * Math.cos(Math.PI * run / 780)
      const fall = run < 60 ? run ** 2 / 120 : run > 720 ? 720 - (780 - run) ** 2 / 120 : run - 30
      return tracks(x, 16.63 - 25.2 * fall / 720, 390 - run, 2)
    })
    clear(island, passage.flat())
  })

  it.each(['polar-lining', 'polar-lining-b', 'polar-border'] as const)('%s fits both tracks on the same rail datum', key => {
    const scene = kit[key].scene
    const half = key === 'polar-border' ? 12 : 3
    expect(bounds(scene).min.z).toBeCloseTo(-half, 2)
    expect(bounds(scene).max.z).toBeCloseTo(half, 2)
    clear(scene, tracks(0, .58, 0, half))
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

import '../support/embeddedWebp'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { Box3, Mesh, type MeshStandardMaterial, Triangle, Vector3, type Object3D } from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { describe, expect, it } from 'vitest'
import { ASSET_MANIFEST, BOOT_MODEL_KEYS, dequantizeLoadedScene, type ModelKey } from '../../core/Assets'
import { ASSET_HASHES } from '../../generated/assetHashes'
import { PLATFORM_TOP_Y } from '../../stations/StationBuilder'

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)

interface StationHeroFixture {
  readonly manifestKey: ModelKey
  readonly url: string
  readonly maxTris: number
  readonly maxDrawCalls: number
  readonly maxGzipBytes: number
  readonly plinthMesh: string
  readonly platformMesh: string
  readonly furnitureMesh: string
  readonly signMesh: string
  readonly minPlatformLengthM: number
  readonly trackEnvelopes: readonly Box3[]
  readonly extraSockets: readonly string[]
}

const FIXTURES: readonly StationHeroFixture[] = [
  {
    manifestKey: 'reykjavik-station-hero',
    url: '/models/world/reykjavik_station_hero.glb',
    maxTris: 16_000,
    maxDrawCalls: 12,
    maxGzipBytes: 320 * 1024,
    plinthMesh: 'ReykjavikBasaltHeadhouse',
    platformMesh: 'ReykjavikPlatformDeck',
    furnitureMesh: 'ReykjavikPlatformFurniture',
    signMesh: 'ReykjavikSignsAndBoards',
    minPlatformLengthM: 195,
    trackEnvelopes: [
      // Track 1 (x = 0) and odd-station Track 2 (x = -4.20)
      new Box3(new Vector3(-1.62, 0.05, -110), new Vector3(1.62, 5.8, 110)),
      new Box3(new Vector3(-5.82, 0.05, -110), new Vector3(-2.58, 5.8, 110)),
    ],
    extraSockets: ['socket_forecourt_entry', 'socket_ramp_landing'],
  },
  {
    manifestKey: 'hofn-station-halt',
    url: '/models/world/hofn_station_halt.glb',
    maxTris: 8_000,
    maxDrawCalls: 12,
    maxGzipBytes: 320 * 1024,
    plinthMesh: 'HofnBasaltPlinth',
    platformMesh: 'HofnPlatformDeck',
    furnitureMesh: 'HofnPlatformFurniture',
    signMesh: 'HofnSignsAndBoards',
    minPlatformLengthM: 115,
    trackEnvelopes: [
      // Track 1 (x = 0) and even-station Track 2 (x = -8.76)
      new Box3(new Vector3(-1.62, 0.05, -65), new Vector3(1.62, 5.8, 65)),
      new Box3(new Vector3(-10.38, 0.05, -65), new Vector3(-7.14, 5.8, 65)),
    ],
    extraSockets: ['socket_ramp_landing'],
  },
]

function expectEnvelopeClear(root: Object3D, box: Box3) {
  const tri = new Triangle()
  const triBox = new Box3()
  root.traverse((obj) => {
    if (!(obj instanceof Mesh)) return
    const pos = obj.geometry.getAttribute('position')
    const idx = obj.geometry.index
    const at = (i: number) => (idx ? idx.getX(i) : i)
    const count = idx ? idx.count : pos.count
    for (let i = 0; i < count; i += 3) {
      tri.a.fromBufferAttribute(pos, at(i)).applyMatrix4(obj.matrixWorld)
      tri.b.fromBufferAttribute(pos, at(i + 1)).applyMatrix4(obj.matrixWorld)
      tri.c.fromBufferAttribute(pos, at(i + 2)).applyMatrix4(obj.matrixWorld)
      triBox.setFromPoints([tri.a, tri.b, tri.c])
      if (box.intersectsBox(triBox) && box.intersectsTriangle(tri)) {
        throw new Error(`${obj.name} intrudes swept track envelope at triangle ${i / 3}`)
      }
    }
  })
}

async function loadFixture(f: StationHeroFixture) {
  const bytes = readFileSync('public' + f.url)
  expect(bytes.readUInt32LE(0)).toBe(0x46546c67) // 'glTF'
  expect(bytes.readUInt32LE(4)).toBe(2)
  const jsonLen = bytes.readUInt32LE(12)
  const gltf = JSON.parse(bytes.subarray(20, 20 + jsonLen).toString('utf8'))
  const { scene } = await loader.parseAsync(Uint8Array.from(bytes).buffer, '')
  dequantizeLoadedScene(scene)
  scene.updateMatrixWorld(true)
  return { bytes, gltf, scene }
}

describe('Iceland bespoke Blender 5.3 station heroes (Reykjavík + Höfn)', () => {
  for (const fixture of FIXTURES) {
    describe(fixture.manifestKey, () => {
      it('ships a valid, versioned Meshopt + Quantized + WebP PBR GLB within poly, draw-call, and byte budgets', async () => {
        const { bytes, gltf, scene } = await loadFixture(fixture)
        const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 8)
        expect(ASSET_HASHES[fixture.url]).toBe(hash)
        expect(ASSET_MANIFEST[fixture.manifestKey].url).toContain(`${fixture.url}?h=${hash}`)
        expect(ASSET_MANIFEST[fixture.manifestKey].wave).toBe('region')
        expect(ASSET_MANIFEST[fixture.manifestKey].region).toBe('north-atlantic')
        expect(BOOT_MODEL_KEYS).not.toContain(fixture.manifestKey)

        expect(gltf.extensionsRequired).toContain('EXT_meshopt_compression')
        expect(gltf.extensionsRequired).toContain('EXT_texture_webp')
        expect(gltf.extensionsUsed).toContain('KHR_mesh_quantization')

        // Embedded WebP PBR maps (albedo / MR / normal) + signage atlas — zero external URIs
        expect(gltf.images.length).toBeGreaterThanOrEqual(10)
        for (const img of gltf.images) {
          expect(img.mimeType).toBe('image/webp')
          expect(img.uri).toBeUndefined()
        }

        const gzBytes = gzipSync(bytes, { level: 6 }).length
        expect(gzBytes).toBeLessThanOrEqual(fixture.maxGzipBytes)

        let tris = 0
        let drawCalls = 0
        for (const node of gltf.nodes ?? []) {
          if (node.mesh === undefined) continue
          for (const p of gltf.meshes[node.mesh].primitives) {
            drawCalls++
            const count = p.indices !== undefined ? gltf.accessors[p.indices].count : gltf.accessors[p.attributes.POSITION].count
            tris += Math.floor(count / 3)
          }
        }
        expect(tris).toBeGreaterThan(1_000)
        expect(tris).toBeLessThanOrEqual(fixture.maxTris)
        expect(drawCalls).toBeLessThanOrEqual(fixture.maxDrawCalls)

        // Verify PBR normal + roughness maps on primary basalt architectural mesh
        const plinthMesh = scene.getObjectByName(fixture.plinthMesh) as Mesh
        const plinthMat = plinthMesh.material as MeshStandardMaterial
        expect(plinthMat.map).toBeTruthy()
        expect(plinthMat.roughnessMap).toBeTruthy()
        expect(plinthMat.normalMap).toBeTruthy()

        // Verify crisp 1024x512 signage atlas on sign mesh
        const signMesh = scene.getObjectByName(fixture.signMesh) as Mesh
        const signMat = signMesh.material as MeshStandardMaterial
        expect(signMat.map?.image).toMatchObject({ width: 1024, height: 512 })
      })

      it('exposes required Chill Window sockets within the 2-PointLight canopy pool cap', async () => {
        const { scene } = await loadFixture(fixture)
        const sockets = new Set<string>()
        let canopyLights = 0
        scene.traverse((obj) => {
          if (/^socket_/i.test(obj.name)) {
            sockets.add(obj.name)
            if (/^socket_canopy_light_/i.test(obj.name)) canopyLights++
          }
        })
        for (const req of [
          'socket_sign_0',
          'socket_clock_0',
          'socket_canopy_light_0',
          'socket_traveler_0',
          'socket_traveler_1',
          'socket_traveler_2',
          'socket_traveler_3',
          ...fixture.extraSockets,
        ]) {
          expect(sockets.has(req), `${fixture.manifestKey} missing ${req}`).toBe(true)
        }
        expect(canopyLights).toBeLessThanOrEqual(2)
      })

      it('grounds basalt plinth <= -2.0 m, seats platform furniture flush at 0.96 m, and keeps Track 1 & 2 clear', async () => {
        const { scene } = await loadFixture(fixture)
        const plinthBox = new Box3().setFromObject(scene.getObjectByName(fixture.plinthMesh)!, true)
        const platformBox = new Box3().setFromObject(scene.getObjectByName(fixture.platformMesh)!, true)
        const furnitureBox = new Box3().setFromObject(scene.getObjectByName(fixture.furnitureMesh)!, true)

        expect(plinthBox.min.y).toBeLessThanOrEqual(-2.0)
        expect(platformBox.max.z - platformBox.min.z).toBeGreaterThanOrEqual(fixture.minPlatformLengthM)
        expect(furnitureBox.min.y).toBeGreaterThanOrEqual(PLATFORM_TOP_Y - 0.02)
        expect(furnitureBox.min.y).toBeLessThanOrEqual(PLATFORM_TOP_Y + 0.005)

        for (const env of fixture.trackEnvelopes) {
          expectEnvelopeClear(scene, env)
        }
      })
    })
  }
})

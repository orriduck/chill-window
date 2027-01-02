import '../support/embeddedWebp'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { Box3, Mesh, type MeshStandardMaterial, Triangle, Vector3, type Object3D } from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { describe, expect, it } from 'vitest'
import { ASSET_MANIFEST, BOOT_MODEL_KEYS, dequantizeLoadedScene } from '../../core/Assets'
import { ASSET_HASHES } from '../../generated/assetHashes'

const GLB_URL = '/models/world/torshavn_station_hero.glb'
const GLB_BYTES = readFileSync('public' + GLB_URL)
const GZIP_BYTES = gzipSync(GLB_BYTES, { level: 6 }).length
const GLTF_JSON = JSON.parse(GLB_BYTES.subarray(20, 20 + GLB_BYTES.readUInt32LE(12)).toString('utf8'))
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const { scene } = await loader.parseAsync(Uint8Array.from(GLB_BYTES).buffer, '')
dequantizeLoadedScene(scene)
scene.updateMatrixWorld(true)

const bounds = (name: string) => new Box3().setFromObject(scene.getObjectByName(name)!, true)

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
        throw new Error(`${obj.name} intrudes track envelope at triangle ${i / 3}`)
      }
    }
  })
}

describe('Tórshavn Faroese turf-roof timber station hero', () => {
  it('ships a versioned, compact Meshopt + WebP PBR GLB within poly, draw, and gzip budgets', () => {
    // Valid glTF 2.0 binary header
    expect(GLB_BYTES.subarray(0, 4).toString('ascii')).toBe('glTF')
    expect(GLB_BYTES.readUInt32LE(4)).toBe(2)
    expect(GLB_BYTES.readUInt32LE(8)).toBe(GLB_BYTES.length)

    // Versioned hash & lazy north-atlantic regional manifest entry (strictly outside boot)
    const hash = createHash('sha256').update(GLB_BYTES).digest('hex').slice(0, 8)
    expect(ASSET_HASHES[GLB_URL]).toBe(hash)
    expect(ASSET_MANIFEST['torshavn-station-hero'].url).toContain(`${GLB_URL}?h=${hash}`)
    expect(ASSET_MANIFEST['torshavn-station-hero'].wave).toBe('region')
    expect(ASSET_MANIFEST['torshavn-station-hero'].region).toBe('north-atlantic')
    expect(BOOT_MODEL_KEYS).not.toContain('torshavn-station-hero')

    // Compression, quantization & embedded WebP PBR textures (albedo / roughness / normal + signage atlas)
    expect(GLTF_JSON.extensionsRequired).toContain('EXT_meshopt_compression')
    expect(GLTF_JSON.extensionsRequired).toContain('EXT_texture_webp')
    expect(GLTF_JSON.extensionsUsed).toContain('KHR_mesh_quantization')
    expect(GLTF_JSON.images.length).toBeGreaterThanOrEqual(13)
    for (const img of GLTF_JSON.images) {
      expect(img.mimeType).toBe('image/webp')
      expect(img.uri).toBeUndefined()
    }

    // Budget gates: <= 14,000 tris, <= 10 draw calls, <= 280 KB gzip
    let tris = 0
    let draws = 0
    for (const node of GLTF_JSON.nodes ?? []) {
      if (node.mesh === undefined) continue
      for (const p of GLTF_JSON.meshes[node.mesh].primitives) {
        draws++
        const count =
          p.indices !== undefined
            ? GLTF_JSON.accessors[p.indices].count
            : GLTF_JSON.accessors[p.attributes.POSITION].count
        tris += Math.floor(count / 3)
      }
    }
    expect(tris).toBeGreaterThan(4000)
    expect(tris).toBeLessThanOrEqual(14_000)
    expect(draws).toBeLessThanOrEqual(10)
    expect(GZIP_BYTES).toBeLessThanOrEqual(280 * 1024)

    // Verify embedded PBR texture maps on core Faroese surfaces + 1024x512 signage atlas
    for (const name of ['TorshavnTarredTimber', 'TorshavnTurfRoof', 'TorshavnBasaltPlinth', 'TorshavnPlatform']) {
      const mesh = scene.getObjectByName(name) as Mesh
      const mat = mesh.material as MeshStandardMaterial
      expect(mat.map, `${name} albedo`).toBeTruthy()
      expect(mat.roughnessMap, `${name} roughness`).toBeTruthy()
      expect(mat.normalMap, `${name} normal`).toBeTruthy()
    }
    const signMesh = scene.getObjectByName('TorshavnSignage') as Mesh
    const signMat = signMesh.material as MeshStandardMaterial
    expect(signMat.map?.image).toMatchObject({ width: 1024, height: 512 })
  })

  it('exposes required Chill Window sockets within the 2-light canopy pool cap', () => {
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
      'socket_sign_1',
      'socket_sign_2',
      'socket_clock_0',
      'socket_canopy_light_0',
      'socket_canopy_light_1',
      'socket_traveler_0',
      'socket_traveler_1',
      'socket_traveler_2',
      'socket_traveler_3',
      'socket_exclude_main_0',
      'socket_exclude_main_1',
      'socket_exclude_main_2',
      'socket_exclude_main_3'
    ]) {
      expect(sockets.has(req), req).toBe(true)
    }
    expect(canopyLights).toBeLessThanOrEqual(2)
  })

  it('enforces -2.0 m basalt plinth skirt, 0.96 m platform/furniture alignment, and clears Track 1 & Track 2', () => {
    const plinth = bounds('TorshavnBasaltPlinth')
    const platform = bounds('TorshavnPlatform')
    const turf = bounds('TorshavnTurfRoof')
    const furniture = bounds('TorshavnPlatformFurniture')

    // -2.0 m basalt foundation skirt so zero floating on sloped Faroese coastal terrain
    expect(plinth.min.y).toBeLessThanOrEqual(-1.99)
    // Full 176 m Platform 1 (+X left side) flush at PLATFORM_TOP_Y = 0.96 m (+0.10 m accessible ramp curb upstand)
    expect(platform.max.z - platform.min.z).toBeGreaterThanOrEqual(175.0)
    expect(platform.min.x).toBeGreaterThanOrEqual(1.70)
    expect(platform.max.y).toBeGreaterThanOrEqual(0.96)
    expect(platform.max.y).toBeLessThanOrEqual(1.07)
    // Verify boarding edge coping (X <= 2.15 m) stays strictly flush at PLATFORM_TOP_Y = 0.96 m
    const platMesh = scene.getObjectByName('TorshavnPlatform') as Mesh
    const posAttr = platMesh.geometry.getAttribute('position')
    let edgeMaxY = -Infinity
    const v = new Vector3()
    for (let i = 0; i < posAttr.count; i++) {
      v.fromBufferAttribute(posAttr, i).applyMatrix4(platMesh.matrixWorld)
      if (v.x <= 2.15) edgeMaxY = Math.max(edgeMaxY, v.y)
    }
    expect(edgeMaxY).toBeGreaterThanOrEqual(0.959)
    expect(edgeMaxY).toBeLessThanOrEqual(0.966)
    // Sculpted living turf roof crests cleanly above hall walls
    expect(turf.max.y).toBeGreaterThan(8.2)
    // Platform & waiting-hall furniture flush at PLATFORM_TOP_Y = 0.96 m within [-20 mm, +5 mm]
    expect(furniture.min.y).toBeGreaterThanOrEqual(0.96 - 0.02)
    expect(furniture.min.y).toBeLessThanOrEqual(0.96 + 0.005)

    // Both through-tracks strictly clear across entire station span (Track 1 X=0, Track 2 X=-4.20)
    expectEnvelopeClear(scene, new Box3(new Vector3(-1.62, 0.05, -100.0), new Vector3(1.62, 5.8, 100.0)))
    expectEnvelopeClear(scene, new Box3(new Vector3(-5.82, 0.05, -100.0), new Vector3(-2.58, 5.8, 100.0)))
  })
})

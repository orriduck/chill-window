import '../support/embeddedWebp'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { Box3, Mesh, type MeshStandardMaterial, Triangle, Vector3, type Object3D } from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { describe, expect, it } from 'vitest'
import { ASSET_MANIFEST, BOOT_MODEL_KEYS, dequantizeLoadedScene } from '../../core/Assets'
import { ASSET_HASHES } from '../../generated/assetHashes'
import {
  LERWICK_BORDER_ATLAS_SPEC,
  LERWICK_BORDER_MOSAIC_VARIANT_SPEC,
  LERWICK_FLAG_SPECS,
  LERWICK_READONLY_SOURCE_GLBS
} from '../../world/uk/lerwickBorderSpec'

const GLB_URL = '/models/world/thurso_station_hero.glb'
const GLB_BYTES = readFileSync('public' + GLB_URL)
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

describe('Thurso ground-level Scottish stone station hero', () => {
  it('ships a versioned, compact Meshopt + WebP GLB strictly outside the boot set', () => {
    const hash = createHash('sha256').update(GLB_BYTES).digest('hex').slice(0, 8)
    expect(ASSET_HASHES[GLB_URL]).toBe(hash)
    expect(ASSET_MANIFEST['thurso-station-hero'].url).toContain(`${GLB_URL}?h=${hash}`)
    expect(ASSET_MANIFEST['thurso-station-hero'].wave).toBe('region')
    expect(ASSET_MANIFEST['thurso-station-hero'].region).toBe('britain')
    expect(BOOT_MODEL_KEYS).not.toContain('thurso-station-hero')
    expect(GLTF_JSON.extensionsRequired).toContain('EXT_meshopt_compression')
    expect(GLTF_JSON.extensionsRequired).toContain('EXT_texture_webp')
    expect(GLTF_JSON.extensionsUsed).toContain('KHR_mesh_quantization')
    expect(GLTF_JSON.images).toHaveLength(1)
    expect(GLTF_JSON.images[0].mimeType).toBe('image/webp')
    expect(GLTF_JSON.images[0].uri).toBeUndefined()
    expect(GLB_BYTES.length).toBeLessThanOrEqual(168 * 1024)
    const signMesh = scene.getObjectByName('ThursoSignsAndClock') as Mesh
    const signMat = signMesh.material as MeshStandardMaterial
    expect(signMesh.geometry.getAttribute('uv').count).toBe(signMesh.geometry.getAttribute('position').count)
    expect(signMat.map?.image).toMatchObject({ width: 1024, height: 512 })
  })

  it('exposes required Chill Window sockets within the 2-light pool cap', () => {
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
      'socket_traveler_3'
    ]) {
      expect(sockets.has(req), req).toBe(true)
    }
    expect(canopyLights).toBeLessThanOrEqual(2)
  })

  it('matches ground-level 0.915 m Platform 1, plinth plunge, and keeps both track envelopes clear', () => {
    const headhouse = bounds('ThursoHeadhouse')
    const platform = bounds('ThursoPlatform')
    const furniture = bounds('ThursoPlatformFurniture')
    expect(headhouse.min.y).toBeLessThanOrEqual(-1.0)
    expect(platform.max.z - platform.min.z).toBeGreaterThan(210)
    expect(furniture.min.y).toBeGreaterThanOrEqual(0.915 - 0.02)
    expect(furniture.min.y).toBeLessThanOrEqual(0.915 + 0.005)
    // Track 1 (x=0) and run-round siding (x=+3.4) swept envelopes south of buffer stop (z >= 21.4 m)
    expectEnvelopeClear(scene, new Box3(new Vector3(-1.62, 0.05, 21.4), new Vector3(1.62, 5.8, 192.0)))
    expectEnvelopeClear(scene, new Box3(new Vector3(1.78, 0.05, 21.4), new Vector3(5.02, 5.8, 192.0)))

    // Waiting-room annex near gable wall (Z ~ 47.0 m) must be closed, grounded below -1.0 m, with outward +Z normals
    const head = scene.getObjectByName('ThursoHeadhouse') as Mesh
    const pos = head.geometry.getAttribute('position')
    const idx = head.geometry.index
    const tri = new Triangle()
    const nrm = new Vector3()
    let outwardPlinth = 0
    let outwardWall = 0
    let outwardGable = 0
    let inwardNearGable = 0
    const count = idx ? idx.count : pos.count
    for (let i = 0; i < count; i += 3) {
      tri.a.fromBufferAttribute(pos, idx ? idx.getX(i) : i).applyMatrix4(head.matrixWorld)
      tri.b.fromBufferAttribute(pos, idx ? idx.getX(i + 1) : i + 1).applyMatrix4(head.matrixWorld)
      tri.c.fromBufferAttribute(pos, idx ? idx.getX(i + 2) : i + 2).applyMatrix4(head.matrixWorld)
      const cz = (tri.a.z + tri.b.z + tri.c.z) / 3
      const cx = (tri.a.x + tri.b.x + tri.c.x) / 3
      const cy = (tri.a.y + tri.b.y + tri.c.y) / 3
      if (cz > 46.92 && cz < 47.25 && cx > -10.8 && cx < -7.35 && Math.abs(tri.a.z - tri.b.z) < 0.05 && Math.abs(tri.a.z - tri.c.z) < 0.05) {
        tri.getNormal(nrm)
        if (nrm.z > 0.9) {
          if (cy < 1.2) outwardPlinth++
          else if (cy < 4.5) outwardWall++
          else outwardGable++
        } else if (nrm.z < -0.9) {
          inwardNearGable++
        }
      }
    }
    expect(outwardPlinth).toBeGreaterThanOrEqual(2)
    expect(outwardWall).toBeGreaterThanOrEqual(2)
    expect(outwardGable).toBeGreaterThanOrEqual(1)
    expect(inwardNearGable).toBe(0)
  })
})

describe('Lerwick FO ↔ UK border signage & mosaic variant spec', () => {
  it('keeps shared Davis Strait GLBs from PR #953/#967 byte-for-byte untouched', () => {
    for (const entry of Object.values(LERWICK_READONLY_SOURCE_GLBS)) {
      expect(entry.mutatesOnDisk).toBe(false)
      const rel = entry.path.split('?')[0]
      const bytes = readFileSync('public' + rel)
      const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 8)
      expect(hash).toBe(entry.sha256Prefix)
      expect(ASSET_HASHES[rel]).toBe(entry.sha256Prefix)
    }
  })

  it('covers all four localized checkpoint parts with trilingual en/fo/da copy and valid heraldry', () => {
    expect(LERWICK_FLAG_SPECS['faroe-merkid'].aspectRatio).toEqual([11, 8])
    expect(LERWICK_FLAG_SPECS['uk-union-flag'].aspectRatio).toEqual([2, 1])
    expect(LERWICK_FLAG_SPECS['scottish-saltire'].aspectRatio).toEqual([5, 3])
    expect(LERWICK_BORDER_ATLAS_SPEC.uiPopup).toBe(false)
    expect(LERWICK_BORDER_ATLAS_SPEC.flipY).toBe(false)
    const replaced = LERWICK_BORDER_ATLAS_SPEC.cells.map((c) => c.replacesPart).sort()
    expect(replaced).toEqual(['BorderNames', 'CanadaFlag', 'CustomsGantry', 'GreenlandFlag'])
    for (const cell of LERWICK_BORDER_ATLAS_SPEC.cells) {
      expect(cell.nightEmissiveMax).toBeLessThanOrEqual(0.56)
      const combined = `${cell.primaryText} ${cell.secondaryText}`.toLowerCase()
      for (const banned of LERWICK_BORDER_ATLAS_SPEC.forbiddenLegacyTerms) {
        expect(combined, `${cell.id} contains ${banned}`).not.toContain(banned)
      }
      const [u0, v0, u1, v1] = cell.uvRect
      expect(u0).toBeGreaterThanOrEqual(0)
      expect(v0).toBeGreaterThanOrEqual(0)
      expect(u1).toBeLessThanOrEqual(1)
      expect(v1).toBeLessThanOrEqual(1)
      expect(u1).toBeGreaterThan(u0)
      expect(v1).toBeGreaterThan(v0)
    }
    const mosaic = LERWICK_BORDER_MOSAIC_VARIANT_SPEC
    expect(mosaic.mutatesBaseTemplate).toBe(false)
    expect(mosaic.ringLengthM).toBe(24)
    expect(mosaic.liningJoinOffsetM).toBe(15)
    expect(mosaic.bands.find((b) => b.zM === 0)?.glazeName).toBe('neutral-seam-brushed-steel')
  })
})

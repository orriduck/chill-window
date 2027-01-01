import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { Box3, Group, InstancedMesh, Matrix4, Vector3 } from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { ASSET_MANIFEST, BOOT_MODEL_KEYS, dequantizeLoadedScene } from '../../core/Assets'
import { ASSET_HASHES } from '../../generated/assetHashes'
import { getStationIndexById, getStationPlatformSide } from '../../world/GlobalRailNetwork'
import { CROSSINGS } from '../../world/boston/portland/towns/coastCrossings'
import { decodeCrossings, PATH_CLS } from '../../world/crossings'
import { newAcc } from '../../world/stations/StationKitGeometry'
import { buildCrossing } from '../../world/stations/legCrossings'
import { heroSites, northeast, NortheastKit, platformSites, readNortheast } from '../../world/stations/northeastKit'
import { portlandStationSites } from '../../world/boston/portland/route'
import { stationRail } from '../../world/boston/portland/StationScenes'
import { buildStation } from '../../world/boston/portland/stationPlan'

const path = '/models/world/northeast.glb'
const bytes = readFileSync('public' + path)
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const { scene: model } = await loader.parseAsync(Uint8Array.from(bytes).buffer, '')
dequantizeLoadedScene(model)
const parts = readNortheast(model)

describe('Northeast roadside kit', () => {
  it('ships versioned Meshopt geometry with self-contained PBR finishes', () => {
    expect(createHash('sha256').update(bytes).digest('hex').slice(0, 8)).toBe(ASSET_HASHES[path])
    expect(ASSET_MANIFEST['northeast-kit'].url).toContain(path + '?h=' + ASSET_HASHES[path])
    expect(BOOT_MODEL_KEYS).not.toContain('northeast-kit')
    const json = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString())
    expect(json.extensionsRequired).toContain('EXT_meshopt_compression')
    expect(json.images ?? []).toEqual([])
    expect(json.materials.every((m: { pbrMetallicRoughness: unknown }) => m.pbrMetallicRoughness)).toBe(true)
    expect(parts.get('Glazing')!.material.transparent).toBe(true)
  })

  it('batches roadside equipment and preserves both swept envelopes through skew Maine crossings', () => {
    const list = decodeCrossings(CROSSINGS).filter(c => c.kind === 'level')
    const kit = new NortheastKit(parts), root = new Group()
    const at = {
      world: (past: number, lat: number) => ({ x: lat, z: -past }),
      railY: () => 0, track2: () => 4.2, ground: () => -.23, dryM: -Infinity,
      anchor: { x: 0, y: 0, z: -212986 }, steelBridges: true, electrified: false, northeast: kit
    }
    for (const c of list) {
      const acc = newAcc()
      buildCrossing(acc, c, [c], at)
      for (let i = 0; i < acc.pos.length; i += 3) {
        const x = acc.pos[i], y = acc.pos[i + 1]
        if (Math.min(Math.abs(x), Math.abs(x - 4.2)) < 1.7 && y > .05) throw new Error('Paving above rail at ' + x)
      }
    }
    kit.mount(root)
    const mast = root.getObjectByName('Northeast_Crossbuck') as InstancedMesh
    expect(mast.count).toBeGreaterThan(20)
    expect(new Set(root.children.map(m => m.name)).size).toBe(root.children.length)
    for (const mesh of root.children as InstancedMesh[]) {
      const matrix = new Matrix4()
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix)
        mesh.geometry.computeBoundingBox()
        const box = mesh.geometry.boundingBox!.clone().applyMatrix4(matrix)
        expect(box.max.x < -1.7 || box.min.x > 5.9, mesh.name + ' at ' + box.min.x).toBe(true)
      }
    }
  })

  it('leaves four open flangeways through timber and asphalt, with no hardware on the footpath', () => {
    const c = decodeCrossings(CROSSINGS).find(c => c.kind === 'level' && Math.abs(c.points[c.mid].past - 212986) < 2)!
    for (const cls of [6, PATH_CLS]) {
      const acc = newAcc(), kit = new NortheastKit(parts), group = new Group()
      buildCrossing(acc, { ...c, cls }, [c], {
        world: (past, lat) => ({ x: lat, z: -past }), railY: () => 0, track2: () => 4.2,
        ground: () => -.2, dryM: -Infinity, anchor: { x: 0, y: 0, z: -212986 }, northeast: kit
      })
      kit.mount(group)
      expect(Boolean(group.getObjectByName('Northeast_Gate'))).toBe(cls !== PATH_CLS)
      const rails = [-.72, .72, 3.48, 4.92]
      for (let i = 0; i < acc.idx.length; i += 3) {
        const xyz = acc.idx.slice(i, i + 3).map(v => new Vector3().fromArray(acc.pos, v * 3))
        const b = new Box3().setFromPoints(xyz)
        if (b.max.y < -.02) continue
        for (const rail of rails) if (b.min.x < rail+.07 && b.max.x > rail-.07) throw new Error('Closed flangeway at ' + rail)
      }
    }
  })

  it('omits the two-track plaque on single track and paves the space beyond the running rails', () => {
    const c = decodeCrossings(CROSSINGS).find(c => c.kind === 'level' && Math.abs(c.points[c.mid].past - 212986) < 2)!
    const acc = newAcc(), kit = new NortheastKit(parts), root = new Group()
    buildCrossing(acc, c, [c], {
      world: (past, lat) => ({ x: lat, z: -past }), railY: () => 0, track2: () => 0,
      ground: () => -.2, dryM: -Infinity, anchor: { x: 0, y: 0, z: -212986 }, northeast: kit
    })
    kit.mount(root)
    expect(root.getObjectByName('Northeast_Crossbuck')).toBeDefined()
    expect(root.getObjectByName('Northeast_Tracks')).toBeUndefined()
    expect(acc.pos.some((x, i) => i % 3 === 0 && x > .8 && Math.abs(acc.pos[i+1] + .012) < .002)).toBe(true)
  })

  it('confines the regional kit to US Northeast and Maine stations', () => {
    expect(['portland-me', 'brunswick', 'freeport', 'providence', 'waterville-me'].every(northeast)).toBe(true)
    expect(['quebec-city', 'saint-georges-qc', 'omaha', 'zurich-hb'].some(northeast)).toBe(false)
  })

  it('leaves narrow decks empty and preserves a walking lane beside the tactile strip', () => {
    for (const s of [1, -1]) {
      const sites = (width: number) => platformSites(-55, 55, 1.72*s, (1.72+width)*s, .96, (z, x) => [x, z], () => true)
      expect(sites(2.6)).toEqual([])
      for (const site of sites(3.2)) expect(Math.abs(site.x) - .31 - 1.72 - .72).toBeGreaterThan(1.5)
    }
  })

  it.each(['r2-portland-transportation-center', 'r2-freeport', 'r2-brunswick'])('puts information on the actual %s platform', pack => {
    const { rows, first } = stationRail(portlandStationSites.find(s => s.pack === pack)!)
    const plan = JSON.parse(readFileSync('src/world/boston/portland/stationPlans/' + pack + '.json', 'utf8'))
    const root = buildStation(pack, plan, rows, first)
    expect(root.userData.platformSites).toContainEqual(expect.objectContaining({ kind: expect.stringMatching(/^(info|case)$/) }))
  })

  it.each(['providence', 'waterville-me'])('seats the case on the authored %s platform', async id => {
    const data = readFileSync('public/stations/' + id + '.hero.glb')
    const { scene } = await loader.parseAsync(Uint8Array.from(data).buffer, '')
    const sites = heroSites(scene, getStationPlatformSide(getStationIndexById(id)))
    expect(sites).toContainEqual(expect.objectContaining({ kind: 'info', y: .96 }))
  })
})

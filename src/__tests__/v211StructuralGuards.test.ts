import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { ASSET_HASHES, getAssetHash, withAssetVersion } from '../core/assetVersion'
import { AssetRegistry, PRESERVE_TRANSFORM_NODE_RE } from '../core/Assets'
import { TrainMaterialPalette } from '../train/TrainMaterials'
import {
  CARRIAGE_FLOOR_Y,
  buildDeluxeSuiteCar,
  buildDiningBistroCar,
  buildPanoramaLoungeCar,
  buildSleeperBerthCar
} from '../train/CarriageBuilder'
import {
  CORRIDOR_CURTAIN_SOCKET_NAME,
  PROP_SOCKET_NAME_MAP,
  TEA_SERVICE_SOCKET_NAME,
  extractCoachShellSockets,
  resolveGlbSocketInInteriorSpace
} from '../train/cabinProps'
// @ts-expect-error -- ESM Node CI script without TypeScript declaration file
import { evaluateInteriors } from '../../scripts/ci/check-interiors.mjs'

const ROOT = resolve(process.cwd())

function walkFiles(dir: string, ext: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walkFiles(full, ext))
    else if (entry.isFile() && entry.name.toLowerCase().endsWith(ext)) out.push(full)
  }
  return out.sort()
}

describe('v2.1.1 Structural Anti-Regression Guards', () => {
  it('hashes every on-disk GLB, WebP & KTX2 asset with live SHA-256 (8 hex chars) and forbids raw unhashed URLs in src/', () => {
    const publicDir = join(ROOT, 'public')
    const diskAssets = [
      ...walkFiles(join(publicDir, 'models'), '.glb'),
      ...walkFiles(join(publicDir, 'textures'), '.webp'),
      ...walkFiles(join(publicDir, 'textures'), '.ktx2'),
      ...walkFiles(join(publicDir, 'stations'), '.json')
    ]
    expect(diskAssets.length).toBeGreaterThanOrEqual(115)
    expect(Object.keys(ASSET_HASHES)).toHaveLength(diskAssets.length)

    for (const fullPath of diskAssets) {
      const relUrl = '/' + relative(publicDir, fullPath).split('\\').join('/')
      const liveSha = createHash('sha256').update(readFileSync(fullPath)).digest('hex').slice(0, 8)
      expect(ASSET_HASHES[relUrl], `stale/missing hash for ${relUrl}`).toBe(liveSha)
      expect(getAssetHash(relUrl)).toBe(liveSha)
      expect(withAssetVersion(relUrl)).toBe(`${relUrl}?h=${liveSha}`)
    }

    // Zero raw static /models/*.glb or /textures/*.webp literals bypassing withAssetVersion() in src/
    const srcFiles = walkFiles(join(ROOT, 'src'), '.ts').concat(walkFiles(join(ROOT, 'src'), '.tsx'))
    const staticAssetUrlRe = /(['"`])(\/(?:models|textures)\/[^'"`\s]+?\.(?:glb|webp))\1/g
    const unhashedHits: string[] = []
    for (const file of srcFiles) {
      const rel = relative(ROOT, file)
      if (rel.includes('__tests__') || rel === 'src/generated/assetHashes.ts' || rel === 'src/core/assetVersion.ts') {
        continue
      }
      const text = readFileSync(file, 'utf8')
      let m: RegExpExecArray | null
      staticAssetUrlRe.lastIndex = 0
      while ((m = staticAssetUrlRe.exec(text)) !== null) {
        const prefix = text.slice(Math.max(0, m.index - 40), m.index)
        if (!/withAssetVersion\s*\(\s*$/.test(prefix)) {
          unhashedHits.push(`${rel}: ${m[2]}`)
        }
      }
    }
    expect(unhashedHits).toEqual([])
  })

  it('passes the static GLB interior socket, ground-contact (-20mm..+5mm), duplicate-ID & forbidden sub-mesh CI gate', () => {
    const report = evaluateInteriors(ROOT)
    expect(report.violations).toEqual([])
    expect(report.ok).toBe(true)
    expect(report.metrics.totalCoachSockets).toBeGreaterThanOrEqual(30)
    expect(report.metrics.totalModuleSockets).toBeGreaterThanOrEqual(26)
    expect(report.metrics.checkedMounts).toBe(28)
  })

  it('preserves socket_* transforms in dequantizeLoadedScene and resolves props/tea/curtains from GLB socket Empties first', async () => {
    expect(PRESERVE_TRANSFORM_NODE_RE.test('interior_sockets')).toBe(true)
    expect(PRESERVE_TRANSFORM_NODE_RE.test('socket_tea_service')).toBe(true)
    expect(PRESERVE_TRANSFORM_NODE_RE.test('socket_corridor_curtain')).toBe(true)

    // Build a synthetic coach shell GLB with shifted named socket_* Empties to prove runtime uses GLB sockets FIRST
    const makeMockCoach = (offsetX: number) => {
      const root = new THREE.Group()
      const sockets = new THREE.Group()
      sockets.name = 'interior_sockets'
      sockets.position.set(0, CARRIAGE_FLOOR_Y, 0)
      const addSock = (name: string, x: number, y: number, z: number, rotY = 0, scale = 1) => {
        const e = new THREE.Object3D()
        e.name = name
        e.position.set(x, y, z)
        e.rotation.y = rotY
        e.scale.setScalar(scale)
        sockets.add(e)
      }
      addSock(TEA_SERVICE_SOCKET_NAME, 0.91 + offsetX, 0.745, -0.11, 0.12, 0.88)
      addSock(PROP_SOCKET_NAME_MAP.sketchbook, 0.93 + offsetX, 0.745, 0.17, -0.35, 0.71)
      addSock(PROP_SOCKET_NAME_MAP.gramophone, -0.82, 0.745, 2.15, 0.5, 0.9)
      addSock(PROP_SOCKET_NAME_MAP.lantern, 1.11, 0.745, -0.01, 0.2, 0.65)
      addSock(PROP_SOCKET_NAME_MAP.fern, 1.12, 0.745, 2.35, 0.4, 0.52)
      addSock(PROP_SOCKET_NAME_MAP.spyglass, 1.02, 0.745, 2.09, 0.9, 0.95)
      addSock(PROP_SOCKET_NAME_MAP.blanket, 1.01, 0.505, 0.81, 0.05, 0.92)
      addSock(CORRIDOR_CURTAIN_SOCKET_NAME, 0.485, 1.97, 1.01, 0, 1)
      root.add(sockets)
      return root
    }

    const mockShell = makeMockCoach(0.02)
    const extracted = extractCoachShellSockets(mockShell)
    expect(extracted.get(PROP_SOCKET_NAME_MAP.sketchbook)?.pos[0]).toBeCloseTo(0.95, 4)
    expect(extracted.get(TEA_SERVICE_SOCKET_NAME)?.scale).toBeCloseTo(0.88, 4)

    // Test modular socket extraction independent of ancestor matrixWorld
    const parentFixture = new THREE.Group()
    parentFixture.position.set(-0.42, 0, -2.2)
    const modSock = new THREE.Object3D()
    modSock.name = 'socket_fern'
    modSock.position.set(-0.42, 0.681, 0)
    modSock.rotation.y = 0.45
    modSock.scale.setScalar(0.6)
    parentFixture.add(modSock)
    const resolvedMod = resolveGlbSocketInInteriorSpace(parentFixture, 'socket_fern', 0)
    expect(resolvedMod?.pos[0]).toBeCloseTo(-0.84, 4)
    expect(resolvedMod?.pos[1]).toBeCloseTo(0.681, 4)
    expect(resolvedMod?.pos[2]).toBeCloseTo(-2.2, 4)
    expect(resolvedMod?.scale).toBeCloseTo(0.6, 4)

    // Verify full CarriageBuilder wiring consumes GLB sockets on all 4 carriages with zero duplicate journals/tea services
    const registry = new AssetRegistry(undefined, {
      customModelLoadFn: async (key) => {
        if (key === 'coach-lounge') return makeMockCoach(0.02)
        if (key === 'coach-sleeper') return makeMockCoach(-1.75)
        if (key === 'coach-deluxe') return makeMockCoach(0.04)
        if (key === 'coach-cafe') return makeMockCoach(0.06)
        return null
      }
    })
    await Promise.all([
      registry.loadModel('coach-lounge'),
      registry.loadModel('coach-sleeper'),
      registry.loadModel('coach-deluxe'),
      registry.loadModel('coach-cafe')
    ])

    const palette = new TrainMaterialPalette()
    const cars = [
      buildPanoramaLoungeCar(palette, registry),
      buildSleeperBerthCar(palette, registry),
      buildDeluxeSuiteCar(palette, registry),
      buildDiningBistroCar(palette, registry)
    ]

    for (const car of cars) {
      const journalProp = car.mountedProps.find((p) => p.id === 'sketchbook')
      expect(journalProp).toBeDefined()
      expect(journalProp!.group.userData.socketSource).toBe('glb-socket')
      expect(journalProp!.group.position.y).toBeCloseTo(0.745, 4)

      // Strictly ONE journal prop and ONE tea service per carriage
      const journalCount = car.mountedProps.filter((p) => p.id === 'sketchbook').length
      expect(journalCount).toBe(1)

      let teaCount = 0
      car.interiorGroup?.traverse((o) => {
        if (o.name === 'InteractiveTeaService') teaCount++
      })
      expect(teaCount).toBe(1)
    }

    // Verify lounge picked up the shifted socket X = 0.93 + 0.02 = 0.95
    const loungeJournal = cars[0].mountedProps.find((p) => p.id === 'sketchbook')!
    expect(loungeJournal.group.position.x).toBeCloseTo(0.95, 4)

    registry.dispose()
  })
})

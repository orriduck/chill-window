import { readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { uniform } from 'three/tsl'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { AssetRegistry, type ModelKey } from '../core/Assets'
import { computeLodState } from '../engine/RenderFoundation'
import {
  CARRIAGE_LENGTH_M,
  CARRIAGE_PITCH_M,
  extractInstancedCoachExteriorPools,
  type InstancedCoachExteriorPart
} from '../train/CarriageBuilder'
import { TrainMaterialPalette } from '../train/TrainMaterials'
import { CAR_COUNT, TrainConsist, WINDOW_ADJACENT_LOD0_MAX_M } from '../train/TrainConsist'
import { WorldSpline } from '../world/WorldSpline'
import { buildRegionShotPlan } from '../world/regions/RegionShots'
import { createAuditRig, settleAuditRig } from '../world/regions/RegionWorldAudit'
import { WATER_TOWN_NEAR_LOD_M, WaterTownSystem } from '../world/regions/jiangnan/WaterTownKit'

function readGlbJsonHeader(filepath: string): { extensionsUsed?: string[]; textures?: unknown[] } {
  const buf = readFileSync(filepath)
  if (buf.length < 20 || buf.readUInt32LE(0) !== 0x46546c67 || buf.readUInt32LE(4) !== 2) {
    throw new Error(`${filepath}: invalid GLB header`)
  }
  const jsonLen = buf.readUInt32LE(12)
  return JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'))
}

async function loadDiskGlb(relPath: string): Promise<THREE.Group> {
  await MeshoptDecoder.ready
  const loader = new GLTFLoader()
  loader.setMeshoptDecoder(MeshoptDecoder)
  const buf = readFileSync(resolve(process.cwd(), relPath))
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
  const gltf = await loader.parseAsync(ab, '')
  return gltf.scene
}

function countPartTriangles(parts: readonly InstancedCoachExteriorPart[]): number {
  let total = 0
  for (const p of parts) {
    const idx = p.geometry.getIndex()
    const pos = p.geometry.getAttribute('position')
    total += idx ? idx.count / 3 : pos ? pos.count / 3 : 0
  }
  return Math.round(total)
}

async function createCoachLodRegistry(): Promise<AssetRegistry> {
  const fileByKey: Partial<Record<ModelKey, string>> = {
    'coach-lounge': 'public/models/train/coach-lounge.glb',
    'coach-lounge-lod': 'public/models/train/coach-lounge-lod.glb'
  }
  const registry = new AssetRegistry(undefined, {
    customModelLoadFn: async (key) => {
      const fp = fileByKey[key]
      if (!fp) return null
      return loadDiskGlb(fp)
    }
  })
  await registry.loadModel('coach-lounge')
  await registry.loadModel('coach-lounge-lod')
  return registry
}

describe('Exterior Consist LOD (`coach-lounge-lod.glb` & `TrainConsist`)', () => {
  it('matches coach-lounge.glb bounds within 5 mm, uses Meshopt+quantization with 0 embedded textures, and cuts >= 70% triangles', async () => {
    const lodPath = resolve(process.cwd(), 'public/models/train/coach-lounge-lod.glb')

    const lodJson = readGlbJsonHeader(lodPath)
    expect(lodJson.extensionsUsed ?? []).toContain('EXT_meshopt_compression')
    expect(lodJson.extensionsUsed ?? []).toContain('KHR_mesh_quantization')
    expect(lodJson.textures?.length ?? 0).toBe(0)
    expect(statSync(lodPath).size).toBeLessThanOrEqual(250 * 1024)

    const registry = await createCoachLodRegistry()
    const fullScene = registry.cloneModel('coach-lounge', { cloneMaterials: false })
    const lodScene = registry.cloneModel('coach-lounge-lod', { cloneMaterials: false })
    fullScene.updateMatrixWorld(true)
    lodScene.updateMatrixWorld(true)
    const bFull = new THREE.Box3().setFromObject(fullScene)
    const bLod = new THREE.Box3().setFromObject(lodScene)
    for (const axis of ['x', 'y', 'z'] as const) {
      expect(Math.abs(bLod.min[axis] - bFull.min[axis]), `min.${axis} parity`).toBeLessThanOrEqual(0.005)
      expect(Math.abs(bLod.max[axis] - bFull.max[axis]), `max.${axis} parity`).toBeLessThanOrEqual(0.005)
    }
    expect(bLod.max.z - bLod.min.z).toBeGreaterThan(CARRIAGE_LENGTH_M)

    const palette = new TrainMaterialPalette()
    const pools = extractInstancedCoachExteriorPools(palette, registry)

    expect(pools.common.length).toBeGreaterThanOrEqual(1)
    expect(pools.lod0.length).toBeGreaterThan(0)
    expect(pools.lodFar.length).toBeGreaterThan(0)

    const lod0Tris = countPartTriangles(pools.lod0)
    const lodFarTris = countPartTriangles(pools.lodFar)
    const reduction = 1 - lodFarTris / lod0Tris
    expect(lod0Tris).toBeGreaterThan(40_000)
    expect(lodFarTris).toBeGreaterThanOrEqual(5_000)
    expect(lodFarTris).toBeLessThanOrEqual(10_500)
    expect(reduction, `expected >= 70% triangle reduction, got ${(reduction * 100).toFixed(1)}%`).toBeGreaterThanOrEqual(0.7)

    // Every LOD-far material is shared with LOD0 / palette (0 extra WebGPU shader compilations on switch!)
    const lod0Mats = new Set(pools.lod0.map((p) => p.material))
    const paletteMats = new Set<THREE.Material>([
      palette.bodySlate,
      palette.bodySlateDark,
      palette.bodyIvory,
      palette.swissRed,
      palette.doorReadyLed,
      palette.brass,
      palette.darkSteel,
      palette.wheelSteel,
      palette.rubberGangway
    ])
    for (const p of pools.lodFar) {
      const shared = lod0Mats.has(p.material) || paletteMats.has(p.material)
      expect(shared, `LOD-far part ${p.name} must reuse LOD0/palette material`).toBe(true)
    }

    const disposed = new Set<THREE.Material>()
    for (const part of [...pools.common, ...pools.lod0, ...pools.lodFar]) {
      part.geometry.dispose()
      if (part.ownedMaterial && !disposed.has(part.material)) {
        disposed.add(part.material)
        part.material.dispose()
      }
    }
    registry.dispose()
  })

  it('keeps close-up coaches in LOD0, switches distant coaches to LOD-far with identical placement matrices, and warms all pools', async () => {
    const registry = await createCoachLodRegistry()
    const spline = new WorldSpline()
    const trainS = 1400
    spline.recenterOriginImmediate(trainS)
    const consist = new TrainConsist(registry)
    const sky = new THREE.Color('#c2dcf0')

    // 1. Standard far exterior view (~480 m): all 14 coaches use LOD-far, exact single-source-of-truth transforms
    const car7Pos = spline.sampleLocal(consist.carArcS(trainS, 7)).pos
    const farCamPos = car7Pos.clone().add(new THREE.Vector3(240, 240, 340))
    consist.update(spline, trainS, {
      dt: 1 / 45,
      elapsed: 1.0,
      speedMs: 28,
      accelerationMs2: 0,
      daylightFactor: 0.9,
      weather: 'clear',
      skyHorizon: sky,
      cameraMode: 'exterior',
      cameraWorldPos: farCamPos,
      lodState: computeLodState(480, 42, 'exterior'),
      activeCarriage: 'lounge',
      cabinLampsOn: false,
      stoveLit: false,
      curtainsClosed: false
    })

    const farMetrics = consist.getConsistMetrics()
    expect(farMetrics.instancedCoachCount).toBe(14)
    expect(farMetrics.lod0CoachCount).toBe(0)
    expect(farMetrics.lodFarCoachCount).toBe(14)

    const coachPool = consist.group.getObjectByName('InstancedPassengerCoaches')!
    const lod0Meshes = (coachPool.children as THREE.InstancedMesh[]).filter((m) => m.name.startsWith('InstancedCoach_Part_'))
    const lodFarMeshes = (coachPool.children as THREE.InstancedMesh[]).filter((m) => m.name.startsWith('InstancedCoachLod_Part_'))
    const commonMeshes = (coachPool.children as THREE.InstancedMesh[]).filter(
      (m) => m.name === 'InstancedCoach_WarmInteriorLiner' || m.name === 'InstancedCoach_LiveryLettering'
    )
    expect(lod0Meshes.every((m) => !m.visible && m.count === 0)).toBe(true)
    expect(lodFarMeshes.every((m) => m.visible && m.count === 14)).toBe(true)
    expect(commonMeshes.every((m) => m.visible && m.count === 14)).toBe(true)

    // Verify exact transform & spacing parity between LOD-far instances and canonical car world poses
    const instMat = new THREE.Matrix4()
    const instPos = new THREE.Vector3()
    const prevPos = new THREE.Vector3()
    for (let idx = 0; idx < 14; idx++) {
      const carIndex = idx + 1
      const canonical = consist.getCarWorldPose(carIndex)
      lodFarMeshes[0].getMatrixAt(idx, instMat)
      for (let e = 0; e < 16; e++) {
        expect(instMat.elements[e]).toBe(Math.fround(canonical.matrix.elements[e]))
      }
      instPos.setFromMatrixPosition(instMat)
      if (idx > 0) {
        const pitch = instPos.distanceTo(prevPos)
        expect(pitch).toBeGreaterThan(CARRIAGE_PITCH_M - 0.6)
        expect(pitch).toBeLessThan(CARRIAGE_PITCH_M + 0.2)
      }
      prevPos.copy(instPos)
    }

    // 2. Close-up exterior view (18 m beside Car 02): near coaches stay LOD0, distant coaches use LOD-far
    const car1Pos = consist.getCarWorldPose(1).position
    const closeCamPos = car1Pos.clone().add(new THREE.Vector3(18, 3.2, 0))
    consist.update(spline, trainS, {
      dt: 1 / 45,
      elapsed: 1.5,
      speedMs: 28,
      accelerationMs2: 0,
      daylightFactor: 0.9,
      weather: 'clear',
      skyHorizon: sky,
      cameraMode: 'exterior',
      cameraWorldPos: closeCamPos,
      lodState: computeLodState(18, 44, 'exterior'),
      activeCarriage: 'lounge',
      cabinLampsOn: false,
      stoveLit: false,
      curtainsClosed: false
    })
    const closeMetrics = consist.getConsistMetrics()
    expect(closeMetrics.lod0CoachCount).toBeGreaterThanOrEqual(2)
    expect(closeMetrics.lodFarCoachCount).toBeGreaterThanOrEqual(8)
    expect(closeMetrics.lod0CoachCount + closeMetrics.lodFarCoachCount).toBe(14)
    expect(lod0Meshes.every((m) => m.visible && m.count === closeMetrics.lod0CoachCount)).toBe(true)
    expect(lodFarMeshes.every((m) => m.visible && m.count === closeMetrics.lodFarCoachCount)).toBe(true)

    // 3. Window mode: active Car 02 hero interior mounted; immediate neighbor < 30 m stays LOD0, farther coaches use LOD-far
    const winPose = consist.getActiveCarriageWorldPose('lounge', 0)
    consist.update(spline, trainS, {
      dt: 1 / 45,
      elapsed: 2.0,
      speedMs: 28,
      accelerationMs2: 0,
      daylightFactor: 0.9,
      weather: 'clear',
      skyHorizon: sky,
      cameraMode: 'window',
      cameraWorldPos: winPose.eye,
      activeCarriage: 'lounge',
      cabinLampsOn: true,
      stoveLit: true,
      curtainsClosed: false
    })
    const winMetrics = consist.getConsistMetrics()
    expect(WINDOW_ADJACENT_LOD0_MAX_M).toBeGreaterThanOrEqual(20)
    expect(consist.getCarriageById('lounge').root.visible).toBe(true)
    expect(winMetrics.lod0CoachCount).toBeGreaterThanOrEqual(1)
    expect(winMetrics.lodFarCoachCount).toBeGreaterThanOrEqual(3)

    // 4. Boot warmup reveals every pool so WebGPU compiles all pipelines once (0 sync compiles on switch!)
    consist.setWarmupVisibility('opaque-all')
    for (const m of [...commonMeshes, ...lod0Meshes, ...lodFarMeshes]) {
      expect(m.visible, `${m.name} must be visible during boot warmup`).toBe(true)
      expect(m.count, `${m.name} must have count >= 1 during boot warmup`).toBeGreaterThanOrEqual(1)
    }

    expect(CAR_COUNT).toBe(16)
    consist.dispose()
    registry.dispose()
  })
})

describe('Jiangnan WaterTownKit NEAR_LOD_M tightening', () => {
  it('tightens NEAR_LOD_M to 180 m, keeps near foreground houses detailed, and hides empty near meshes', () => {
    expect(WATER_TOWN_NEAR_LOD_M).toBe(180)
    const rig = createAuditRig()
    const plan = buildRegionShotPlan('jiangnan')
    const windowLeftS = plan.find((s) => s.id === 'window-left')!.routeS
    const hubApproachS = plan.find((s) => s.id === 'hub-approach')!.routeS

    settleAuditRig(rig, windowLeftS)
    const sys = new WaterTownSystem(rig.surface, rig.spline, uniform(1))
    sys.update(windowLeftS, true)
    const nearMeshes = sys.group.children.filter((c) => c.name.endsWith('_near')) as THREE.InstancedMesh[]
    const farMeshes = sys.group.children.filter((c) => c.name.endsWith('_far')) as THREE.InstancedMesh[]
    const nearCountLeft = nearMeshes.reduce((sum, m) => sum + m.count, 0)
    const farCountLeft = farMeshes.reduce((sum, m) => sum + m.count, 0)
    expect(nearCountLeft).toBeGreaterThan(20)
    expect(farCountLeft).toBeGreaterThan(nearCountLeft)

    // Move within this same water town, keeping the floating origin fixed. All
    // foreground houses must survive the 180 m handoff at their original poses.
    const poses = (mesh: THREE.InstancedMesh) => {
      const matrix = new THREE.Matrix4()
      return Array.from({ length: mesh.count }, (_, i) => {
        mesh.getMatrixAt(i, matrix)
        return matrix.elements.join(',')
      })
    }
    const foreground = nearMeshes.map(poses)
    // Three 140 m streaming steps reach a gap between canals on this leg.
    for (const offset of [140, 280, 420]) sys.update(windowLeftS - offset)
    expect(sys.getStats().nearestHouseM).toBeGreaterThan(WATER_TOWN_NEAR_LOD_M)
    for (const [variant, mesh] of farMeshes.entries()) {
      expect(mesh.visible).toBe(mesh.count > 0)
      const far = new Set(poses(mesh))
      expect(foreground[variant].filter(pose => !far.has(pose))).toEqual([])
    }
    for (const m of nearMeshes) {
      expect(m.count).toBe(0)
      expect(m.visible).toBe(false)
    }
    expect(farMeshes.reduce((sum, m) => sum + m.count, 0)).toBeGreaterThan(100)

    // Hongqiao now stands above the water-town height range. No procedural
    // houses from the previous town should remain over the mapped district.
    settleAuditRig(rig, hubApproachS)
    sys.update(hubApproachS, true)
    for (const m of [...nearMeshes, ...farMeshes]) {
      expect(m.count).toBe(0)
      expect(m.visible).toBe(false)
    }

    sys.dispose()
    rig.dispose()
  }, 30_000)
})

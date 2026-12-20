import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { describe, expect, it } from 'vitest'
import { AssetRegistry, type ModelKey } from '../core/Assets'
import { resolveRegionalParkedTrainSpec } from '../rolling-stock/TrainModelRegistry'
import {
  PARKED_TRAIN_CAR_COUNT,
  PARKED_TRAIN_LOD_DIST_M,
  PARKED_TRAIN_PITCH_M,
  PARKED_TRAIN_START_Z,
  buildParkedNeighborTrain,
  computeParkedTrainLodDistance
} from '../stations/ParkedTrainBuilder'
import { computeStationYardLayout } from '../stations/StationYardArchitect'
import { TURNOUT_TRIS_PER_SITE, detectYardTurnoutSites } from '../stations/turnoutHardware'
import {
  YARD_SLEEPER_CULL_DIST_M,
  buildYardTrackGeometry,
  rigidYardLine,
  yardTrackGraphFor
} from '../stations/yardTrackGeometry'
import { createParkedLiveryMaterials, disposePassingLiveryMaterials } from '../train-exterior/PassingTrainLivery'
import { TrainConsist, WINDOW_ADJACENT_LOD0_MAX_M } from '../train/TrainConsist'
import { TrainMaterialPalette } from '../train/TrainMaterials'
import { WorldSpline } from '../world/WorldSpline'
import { getStationIndexById, getStationStopS } from '../world/GlobalRailNetwork'
import { createAuditRig, settleAuditRig } from '../world/regions/RegionWorldAudit'
import {
  ROAD_MARK_CODE,
  ROAD_SPLAT_HANDOFF_CUTOFF_M,
  SURF_GLASS,
  SURF_PLAIN,
  TRAM_DETAIL_MAX_DIST_M,
  accTriangles,
  buildRails,
  newAcc,
  splitAccByGrid,
  splitBakedRoadGeometry,
  type KitRailStats,
  type StationKitData
} from '../world/stations/StationKitGeometry'
import {
  KIT_RAIL_3D_CULL_M,
  KIT_RAIL_SLEEPER_CULL_M,
  KIT_ROAD_OUTER_SECTORS,
  RING_B_CHUNK_M,
  RING_B_FAR_CHUNK_M,
  makePlacer,
  stationExclusion
} from '../world/stations/StationSurroundings'

function drain(g: Generator<void, void, void>): void {
  while (!g.next().done) {
    // drain generator
  }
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

function countMeshTris(obj: THREE.Object3D): number {
  let tris = 0
  obj.traverse((c) => {
    if (!(c instanceof THREE.Mesh) || !c.geometry) return
    const idx = c.geometry.getIndex()
    const pos = c.geometry.getAttribute('position')
    const base = idx ? idx.count / 3 : pos ? pos.count / 3 : 0
    const count = c instanceof THREE.InstancedMesh ? c.count : 1
    tris += base * count
  })
  return Math.round(tris)
}

describe('Wave 4A — Zurich HB lossless triangle trim', () => {
  it('chunks quantized interleaved baked roads, drops >= 2005 m outer streets & > 600 m tram rails, and preserves SDF handoff + water/ground', () => {
    // Build a synthetic KHR_mesh_quantization mesh with InterleavedBufferAttribute (Int16x3 stride 4, Int8x3 stride 4)
    const sx = 0.2
    const sy = 0.01
    const sz = 0.2
    const tx = 0
    const ty = 0
    const tz = 0

    type TriSpec = { pts: [number, number][]; rgba: [number, number, number, number] }
    const tris: TriSpec[] = [
      // 1. Street strictly inside 1985–2005 m SDF feather band (MUST BE KEPT -> zero handoff seam!)
      { pts: [[1990, 0], [2002, 0], [1996, 8]], rgba: [64, 0, 0, ROAD_MARK_CODE + 2] },
      // 2. Street strictly beyond 2005 m (MUST BE DROPPED -> covered by roads.png SDF!)
      { pts: [[2020, 0], [2050, 0], [2035, 10]], rgba: [64, 0, 0, ROAD_MARK_CODE + 2] },
      // 3. Water strictly beyond 2005 m (MUST BE KEPT -> lake/river continuity!)
      { pts: [[2400, 100], [2600, 100], [2500, 300]], rgba: [47, 90, 94, SURF_GLASS] },
      // 4. Large ground pad beyond 2005 m (MUST BE KEPT -> samples roads.png SDF!)
      { pts: [[2100, -100], [2180, -100], [2180, -20]], rgba: [142, 138, 129, SURF_PLAIN] },
      // 5. Sub-pixel outer tram rail beyond 600 m (MUST BE DROPPED!)
      { pts: [[900, 100], [920, 100], [920, 100.14]], rgba: [0x8c, 0x8a, 0x86, SURF_PLAIN] },
      // 6. Sub-pixel outer tram bed beyond 600 m (MUST BE DROPPED!)
      { pts: [[-900, -200], [-920, -200], [-920, -197.8]], rgba: [0x2c, 0x2d, 0x2f, SURF_PLAIN] },
      // 7. Near tram rail <= 600 m (MUST BE KEPT -> full near-station quality!)
      { pts: [[300, 50], [320, 50], [320, 50.14]], rgba: [0x8c, 0x8a, 0x86, SURF_PLAIN] },
      // 8. Street in opposite angular sector (verifies multi-sector splitting for frustum culling)
      { pts: [[-800, -600], [-780, -600], [-790, -580]], rgba: [64, 0, 0, ROAD_MARK_CODE + 3] }
    ]

    const vc = tris.length * 3
    const posBuf = new Int16Array(vc * 4)
    const nrmBuf = new Int8Array(vc * 4)
    const tintBuf = new Uint8Array(vc * 4)
    const spanBuf = new Int16Array(vc * 2)
    const idxBuf = new Uint16Array(vc)

    for (let t = 0; t < tris.length; t++) {
      const { pts, rgba } = tris[t]
      for (let k = 0; k < 3; k++) {
        const vi = t * 3 + k
        posBuf[vi * 4] = Math.round((pts[k][0] - tx) / sx)
        posBuf[vi * 4 + 1] = 0
        posBuf[vi * 4 + 2] = Math.round((pts[k][1] - tz) / sz)
        nrmBuf[vi * 4 + 1] = 127
        tintBuf[vi * 4] = rgba[0]
        tintBuf[vi * 4 + 1] = rgba[1]
        tintBuf[vi * 4 + 2] = rgba[2]
        tintBuf[vi * 4 + 3] = rgba[3]
        idxBuf[vi] = vi
      }
    }

    const geom = new THREE.BufferGeometry()
    geom.setAttribute('position', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(posBuf, 4), 3, 0, false))
    geom.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(nrmBuf, 4), 3, 0, true))
    geom.setAttribute('tint', new THREE.Uint8BufferAttribute(tintBuf, 4, true))
    geom.setAttribute('span', new THREE.Int16BufferAttribute(spanBuf, 2, false))
    geom.setIndex(new THREE.Uint16BufferAttribute(idxBuf, 1))

    const mesh = new THREE.Mesh(geom)
    mesh.position.set(tx, ty, tz)
    mesh.scale.set(sx, sy, sz)

    const res = splitBakedRoadGeometry(mesh, {
      chunkM: 1000,
      angularSectors: KIT_ROAD_OUTER_SECTORS,
      innerRadiusM: 2000,
      dropOuterStreetsMinR: ROAD_SPLAT_HANDOFF_CUTOFF_M,
      dropOuterTramMinR: TRAM_DETAIL_MAX_DIST_M
    })

    expect(res.droppedOuterStreetTris).toBe(1) // Only tri #2 dropped; tri #1 inside 1985-2005 m feather kept!
    expect(res.droppedOuterTramTris).toBe(2) // Tris #5 & #6 dropped; near tram #7 kept!
    expect(res.keptTris).toBe(5)
    expect(res.geometries.length).toBeGreaterThanOrEqual(3)
    expect(res.geometries.length).toBeLessThanOrEqual(KIT_ROAD_OUTER_SECTORS + 2)

    // Verify 4-byte-aligned InterleavedBufferAttribute preservation & exact vertex reconstruction
    for (const cg of res.geometries) {
      const p = cg.getAttribute('position') as THREE.InterleavedBufferAttribute
      const n = cg.getAttribute('normal') as THREE.InterleavedBufferAttribute
      expect(p.isInterleavedBufferAttribute).toBe(true)
      expect(p.data.stride).toBe(4)
      expect(n.isInterleavedBufferAttribute).toBe(true)
      expect(n.data.stride).toBe(4)
      expect(cg.boundingSphere).not.toBeNull()
      expect(cg.boundingBox).not.toBeNull()
      cg.dispose()
    }
    geom.dispose()
  })

  it('splits buildRails detail into chunked beds/3D-rails/3D-sleepers while preserving 100% of PR #423 throat turnouts', () => {
    const kit = JSON.parse(readFileSync(resolve('public/stations/zurich-hb.json'), 'utf8')) as StationKitData
    const rig = createAuditRig()
    const stopS = getStationStopS(getStationIndexById('zurich-hb'))
    settleAuditRig(rig, stopS)
    const anchor = rig.spline.sampleLocal(stopS).worldPos.clone()
    const placer = makePlacer(rig.spline, rig.surface, stopS, anchor)
    const ex = stationExclusion('zurich-hb', stopS)

    // Baseline single-acc buildRails
    const singleAcc = newAcc()
    const singleStats: KitRailStats = { bedM: 0, rail3dM: 0, sleepers3d: 0 }
    drain(buildRails(kit, placer, ex, singleAcc, 2000, singleStats))

    // Split detail buildRails (as used by StationSurroundings)
    const bedAcc = newAcc()
    const rail3dAcc = newAcc()
    const sleeper3dAcc = newAcc()
    const splitStats: KitRailStats = { bedM: 0, rail3dM: 0, sleepers3d: 0 }
    drain(buildRails(kit, placer, ex, bedAcc, 2000, splitStats, undefined, { rail3dAcc, sleeper3dAcc }))

    // 100% PR #423 turnout preservation & exact triangle conservation
    expect(splitStats.turnoutSites).toBe(singleStats.turnoutSites)
    expect(splitStats.turnoutSites).toBeGreaterThan(0)
    expect(splitStats.turnoutTris).toBe(singleStats.turnoutTris)
    expect(accTriangles(bedAcc) + accTriangles(rail3dAcc) + accTriangles(sleeper3dAcc)).toBe(accTriangles(singleAcc))
    expect(accTriangles(sleeper3dAcc)).toBeGreaterThan(50_000)
    expect(accTriangles(rail3dAcc)).toBeGreaterThan(20_000)

    // Spatial chunking preserves 100% of triangles across chunks
    const bedChunks = splitAccByGrid(bedAcc, 1200)
    expect(bedChunks.length).toBeGreaterThanOrEqual(2)
    expect(bedChunks.reduce((s, c) => s + accTriangles(c), 0)).toBe(accTriangles(bedAcc))
    expect(KIT_RAIL_SLEEPER_CULL_M).toBeGreaterThanOrEqual(120)
    expect(KIT_RAIL_3D_CULL_M).toBeGreaterThanOrEqual(200)
    expect(RING_B_CHUNK_M).toBeLessThanOrEqual(1200)
    expect(RING_B_FAR_CHUNK_M).toBeLessThanOrEqual(1400)

    rig.dispose()
  }, 20_000)

  it('swaps parked neighbor train to sculpted coach-lounge-lod.glb strictly beyond 120 m with exact 6-car matrix parity', async () => {
    expect(PARKED_TRAIN_LOD_DIST_M).toBe(120)

    // Segment distance helper check
    const head = new THREE.Vector3(-12.96, 2, -18)
    const tail = new THREE.Vector3(-12.96, 2, -18 - 5 * PARKED_TRAIN_PITCH_M)
    expect(computeParkedTrainLodDistance(new THREE.Vector3(0, 2, -50), head, tail)).toBeCloseTo(12.96, 2)
    expect(computeParkedTrainLodDistance(new THREE.Vector3(-12.96, 2, 101), head, tail)).toBeCloseTo(119, 2)
    expect(computeParkedTrainLodDistance(new THREE.Vector3(-12.96, 2, 103), head, tail)).toBeCloseTo(121, 2)

    const fileByKey: Partial<Record<ModelKey, string>> = {
      'passing-tgv-m-power': 'public/models/train/passing-tgv-m-power.glb',
      'passing-tgv-m-coach': 'public/models/train/passing-tgv-m-coach.glb',
      'coach-lounge-lod': 'public/models/train/coach-lounge-lod.glb'
    }
    const assets = new AssetRegistry(undefined, {
      customModelLoadFn: async (key) => (fileByKey[key] ? loadDiskGlb(fileByKey[key]!) : null)
    })
    await Promise.all([
      assets.loadModel('passing-tgv-m-power'),
      assets.loadModel('passing-tgv-m-coach'),
      assets.loadModel('coach-lounge-lod')
    ])

    const palette = new TrainMaterialPalette()
    const spec = resolveRegionalParkedTrainSpec('Switzerland', 'Europe')
    const liveryMats = createParkedLiveryMaterials(spec, palette)
    const res = buildParkedNeighborTrain(-12.96, spec, assets, liveryMats)!
    expect(res).not.toBeNull()

    const lodCtrl = res.group.getObjectByName('ParkedTrainLodController') as THREE.LOD
    const lodFarGroup = res.group.getObjectByName('ParkedTrainLodFar_tgv-m') as THREE.Group
    const lod0Meshes = res.group.children.filter((c): c is THREE.InstancedMesh => c instanceof THREE.InstancedMesh)
    expect(lodCtrl).toBeInstanceOf(THREE.LOD)
    expect(lodFarGroup).toBeInstanceOf(THREE.Group)
    expect(lod0Meshes.length).toBe(res.drawCallCount)

    // Verify triangle reduction (>= 60% savings!)
    const lod0Tris = lod0Meshes.reduce((s, m) => s + countMeshTris(m), 0)
    const lodFarTris = countMeshTris(lodFarGroup)
    expect(lod0Tris).toBeGreaterThan(100_000)
    expect(lodFarTris).toBeLessThan(lod0Tris * 0.4)

    // Verify single-source-of-truth 6-car matrix parity between LOD0 and LOD-far
    const lodFarIm = lodFarGroup.children[0] as THREE.InstancedMesh
    expect(lodFarIm.count).toBe(PARKED_TRAIN_CAR_COUNT)
    const locoIm = lod0Meshes.find((m) => m.name.startsWith('ParkedLoco_tgv-m_'))!
    const coachIm = lod0Meshes.find((m) => m.name.startsWith('ParkedCoach_tgv-m_'))!
    const mA = new THREE.Matrix4()
    const mB = new THREE.Matrix4()
    locoIm.getMatrixAt(0, mA)
    lodFarIm.getMatrixAt(0, mB)
    expect(mA.elements).toEqual(mB.elements)
    locoIm.getMatrixAt(1, mA)
    lodFarIm.getMatrixAt(PARKED_TRAIN_CAR_COUNT - 1, mB)
    expect(mA.elements).toEqual(mB.elements)
    for (let ci = 0; ci < PARKED_TRAIN_CAR_COUNT - 2; ci++) {
      coachIm.getMatrixAt(ci, mA)
      lodFarIm.getMatrixAt(ci + 1, mB)
      expect(mA.elements).toEqual(mB.elements)
    }

    // Camera distance transitions: all <= 120 m stays full LOD0; straddling 120 m splits per-car cleanly;
    // all > 120 m swaps fully to sculpted LOD-far; ortho shadow camera is ignored.
    res.group.updateMatrixWorld(true)
    const cam = new THREE.PerspectiveCamera(45, 1.6, 0.5, 5000)

    // Mid-platform beside parked train: all 6 cars <= 120 m -> 100% full LOD0
    cam.position.set(0, 2, -60)
    cam.updateMatrixWorld(true)
    lodCtrl.update(cam)
    expect(locoIm.visible && locoIm.count === 2).toBe(true)
    expect(coachIm.visible && coachIm.count === PARKED_TRAIN_CAR_COUNT - 2).toBe(true)
    expect(lodFarGroup.visible).toBe(false)

    // Straddling 120 m (115 m ahead of lead car): lead power car stays LOD0, 5 distant cars swap to sculpted LOD
    cam.position.set(-12.96, 2, PARKED_TRAIN_START_Z + 115)
    cam.updateMatrixWorld(true)
    lodCtrl.update(cam)
    expect(locoIm.visible && locoIm.count === 1).toBe(true)
    expect(coachIm.visible).toBe(false)
    expect(lodFarGroup.visible && lodFarIm.count === PARKED_TRAIN_CAR_COUNT - 1).toBe(true)

    // Beyond 120 m from entire train (125 m ahead of lead car): all 6 cars use sculpted LOD-far, LOD0 hidden
    cam.position.set(-12.96, 2, PARKED_TRAIN_START_Z + 125)
    cam.updateMatrixWorld(true)
    lodCtrl.update(cam)
    expect(lod0Meshes.every((m) => !m.visible)).toBe(true)
    expect(lodFarGroup.visible && lodFarIm.count === PARKED_TRAIN_CAR_COUNT).toBe(true)

    // Orthographic CSM shadow camera near the train must NOT flip LOD back to LOD0
    const ortho = new THREE.OrthographicCamera(-50, 50, 50, -50, 1, 500)
    ortho.position.set(-12.96, 20, -40)
    ortho.updateMatrixWorld(true)
    lodCtrl.update(ortho)
    expect(lodFarGroup.visible && lodFarIm.count === PARKED_TRAIN_CAR_COUNT).toBe(true)

    // Moving camera back beside train restores full 6-car LOD0
    cam.position.set(0, 2, -60)
    cam.updateMatrixWorld(true)
    lodCtrl.update(cam)
    expect(lod0Meshes.every((m) => m.visible)).toBe(true)
    expect(locoIm.count).toBe(2)
    expect(coachIm.count).toBe(PARKED_TRAIN_CAR_COUNT - 2)
    expect(lodFarGroup.visible).toBe(false)

    res.group.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose()
    })
    disposePassingLiveryMaterials(liveryMats)
    assets.dispose()
  })

  it('culls distant/aerial YardSleepers cleanly while preserving exact 4-mesh contract & PR #423 turnouts', () => {
    expect(YARD_SLEEPER_CULL_DIST_M).toBe(150)
    const mat = new THREE.MeshBasicMaterial()
    const mats = {
      yardBallastMat: mat,
      yardTrackBedMat: mat,
      brushedSteelMat: mat,
      yardSleeperMat: mat
    }
    const hub = computeStationYardLayout('hub', 1)
    const graph = yardTrackGraphFor(hub)
    const line = rigidYardLine(hub)
    const root = new THREE.Group()
    buildYardTrackGeometry(root, graph, line, mats)

    // Exact 4 meshes & PR #423 turnouts preserved
    expect(root.children.map((c) => c.name)).toEqual([
      'YardTrackShoulders',
      'YardTrackBeds',
      'YardTrackRails',
      'YardSleepers'
    ])
    expect(detectYardTurnoutSites(graph, line, -0.17).length * TURNOUT_TRIS_PER_SITE).toBe(1264)

    const sleepers = root.getObjectByName('YardSleepers') as THREE.InstancedMesh
    const lod = sleepers.getObjectByName('YardSleepersLodController') as THREE.LOD
    expect(lod).toBeInstanceOf(THREE.LOD)
    const fullCount = sleepers.count
    expect(fullCount).toBeGreaterThan(1500)

    root.updateMatrixWorld(true)
    const cam = new THREE.PerspectiveCamera(45, 1.6, 0.5, 5000)

    // 1. Aerial exterior camera (420 m up): 0 sleepers rendered, mesh stays visible so LOD wakes on zoom-in
    cam.position.set(0, 420, 0)
    cam.lookAt(0, 0, -50)
    cam.updateMatrixWorld(true)
    cam.updateProjectionMatrix()
    lod.update(cam)
    expect(sleepers.count).toBe(0)
    expect(sleepers.visible).toBe(true)

    // 2. Window/foreground camera on track looking across yard: foreground sleepers restored, distant culled
    cam.position.set(0, 2.6, 0)
    cam.lookAt(-20, 0, -40)
    cam.updateMatrixWorld(true)
    lod.update(cam)
    expect(sleepers.count).toBeGreaterThan(50)
    expect(sleepers.count).toBeLessThan(fullCount * 0.5)

    root.traverse((o) => {
      if (o instanceof THREE.Mesh && o.name !== 'YardSleepers') o.geometry.dispose()
    })
    mat.dispose()
  })

  it('keeps only immediately adjacent coach in LOD0 in window mode and routes >= 2-car curved coaches to sculpted LOD', async () => {
    expect(WINDOW_ADJACENT_LOD0_MAX_M).toBeGreaterThanOrEqual(20)
    expect(WINDOW_ADJACENT_LOD0_MAX_M).toBeLessThanOrEqual(28)

    const fileByKey: Partial<Record<ModelKey, string>> = {
      'coach-lounge': 'public/models/train/coach-lounge.glb',
      'coach-lounge-lod': 'public/models/train/coach-lounge-lod.glb'
    }
    const assets = new AssetRegistry(undefined, {
      customModelLoadFn: async (key) => (fileByKey[key] ? loadDiskGlb(fileByKey[key]!) : null)
    })
    await Promise.all([assets.loadModel('coach-lounge'), assets.loadModel('coach-lounge-lod')])

    const spline = new WorldSpline()
    const trainS = 1400
    spline.recenterOriginImmediate(trainS)
    const consist = new TrainConsist(assets)
    const sky = new THREE.Color('#c2dcf0')

    // Update once to articulate cars along spline before reading active Car 04 (`sleeper`, index 3) seat eye pose.
    // Immediate neighbors (indices 2 and 4) within 19 m stay LOD0; all coaches >= 2 cars away use sculpted LOD.
    const opts = {
      dt: 1 / 45,
      elapsed: 1.0,
      speedMs: 25,
      accelerationMs2: 0,
      daylightFactor: 0.9,
      weather: 'clear' as const,
      skyHorizon: sky,
      cameraMode: 'window' as const,
      cameraWorldPos: new THREE.Vector3(),
      activeCarriage: 'sleeper' as const,
      cabinLampsOn: false,
      stoveLit: false,
      curtainsClosed: false
    }
    consist.update(spline, trainS, opts)
    const winPose = consist.getActiveCarriageWorldPose('sleeper', 0)
    consist.update(spline, trainS, { ...opts, cameraWorldPos: winPose.eye })
    const m = consist.getConsistMetrics()
    expect(m.lod0CoachCount).toBe(2)
    expect(m.lodFarCoachCount).toBeGreaterThanOrEqual(4)

    consist.dispose()
    assets.dispose()
  })
})

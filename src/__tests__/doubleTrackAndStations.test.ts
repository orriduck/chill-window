import * as THREE from 'three/webgpu'
import { readFileSync } from 'node:fs'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { describe, expect, it } from 'vitest'
import type { AssetRegistry } from '../core/Assets'
import {
  DOUBLE_TRACK_CENTER_LAT_M,
  DOUBLE_TRACK_SPACING_M,
  GLOBAL_STATIONS,
  ISLAND_PLATFORM_TRACK2_LAT_M,
  getGlobalStationById,
  getStationPlatformSide,
  getStationStopS,
  sampleGlobalLocation
} from '../world/GlobalRailNetwork'
import {
  STATION_TIER_SCENERY_RADII,
  sampleSettlementDensity
} from '../world/TerrainPatchField'
import {
  WorldSpline,
  evaluateTrack2LateralOffset
} from '../world/WorldSpline'
import {
  computeStationYardLayout
} from '../stations/StationYardArchitect'
import { StationManager } from '../stations/StationBuilder'
import {
  PASSING_TRAIN_CAR_COUNT,
  PASSING_TRAIN_SPEED_KMH,
  PassingTrainSystem
} from '../train/PassingTrainSystem'
import { TrainMaterialPalette } from '../train/TrainMaterials'
import { BOGIE_OFFSET_Z, CARRIAGE_LENGTH_M, CARRIAGE_PITCH_M } from '../train/CarriageBuilder'

describe('True European Double-Track & Passing Oncoming Trains', () => {
  it('maintains 4.20m mainline double-track spacing and C2-smoothly fans around even-station island platforms', () => {
    expect(DOUBLE_TRACK_SPACING_M).toBeCloseTo(4.2, 4)
    expect(DOUBLE_TRACK_CENTER_LAT_M).toBeCloseTo(2.1, 4)

    const st2S = getStationStopS(2)
    // Open mainline away from stations -> exact 4.20 m
    expect(evaluateTrack2LateralOffset(18000)).toBeCloseTo(4.2, 4)
    expect(evaluateTrack2LateralOffset(st2S + 24000)).toBeCloseTo(4.2, 4)

    // Odd station (Station 1 Zürich HB at s = 0, platformSide = +1): Track 2 stays dead-straight at 4.20 m
    expect(getStationPlatformSide(1)).toBe(1)
    expect(evaluateTrack2LateralOffset(0)).toBeCloseTo(4.2, 4)
    expect(evaluateTrack2LateralOffset(-150)).toBeCloseTo(4.2, 4)

    // Even station (Station 2 Sargans, platformSide = -1): Track 2 widens to 8.76 m across full 310m island platform!
    expect(getStationPlatformSide(2)).toBe(-1)
    expect(evaluateTrack2LateralOffset(st2S)).toBeCloseTo(ISLAND_PLATFORM_TRACK2_LAT_M, 4)
    expect(evaluateTrack2LateralOffset(st2S - 260)).toBeCloseTo(ISLAND_PLATFORM_TRACK2_LAT_M, 4)
    expect(evaluateTrack2LateralOffset(st2S + 40)).toBeCloseTo(ISLAND_PLATFORM_TRACK2_LAT_M, 4)

    // C1 continuity across turnout transition (1:20 turnout -> max step <= 0.16m per 4m!)
    let prev = evaluateTrack2LateralOffset(st2S - 540)
    for (let dz = -536; dz <= 300; dz += 4) {
      const cur = evaluateTrack2LateralOffset(st2S + dz)
      expect(Math.abs(cur - prev)).toBeLessThan(0.16)
      prev = cur
    }
    expect(evaluateTrack2LateralOffset(st2S - 540)).toBeCloseTo(4.2, 4)
    expect(evaluateTrack2LateralOffset(st2S + 300)).toBeCloseTo(4.2, 4)
  })

  it('spawns oncoming 9-car SBB Giruno on Track 2 with <= 12 draw calls and fires Doppler passing whoosh on passage', () => {
    const spline = new WorldSpline()
    const palette = new TrainMaterialPalette()
    const passing = new PassingTrainSystem(palette, null)

    expect(PASSING_TRAIN_CAR_COUNT).toBe(9)
    expect(PASSING_TRAIN_SPEED_KMH).toBeGreaterThanOrEqual(160)
    expect(passing.getDrawCallCount()).toBeLessThanOrEqual(12)
    expect(passing.getSnapshot().active).toBe(false)
    expect(passing.getSnapshot().drawCallCount).toBe(0)

    const trainStartS = 18000
    const playerSpeedMs = 190 / 3.6
    // Spawn ahead on Track 2 and step smoothly until it passes the player
    passing.spawnNow(spline, trainStartS, 140)
    expect(passing.getSnapshot().active).toBe(true)
    expect(passing.getSnapshot().drawCallCount).toBeLessThanOrEqual(12)

    let trainS = trainStartS
    let whooshCount = 0
    let maxIntensity = 0
    for (let step = 0; step < 300; step++) {
      const dt = 0.05
      trainS += playerSpeedMs * dt
      const res = passing.update(spline, trainS, dt, playerSpeedMs, 'cruising')
      if (res.triggeredWhoosh) {
        whooshCount += 1
        maxIntensity = Math.max(maxIntensity, res.whooshIntensity)
      }
      if (!res.active) break
    }

    expect(whooshCount).toBe(1)
    expect(maxIntensity).toBeGreaterThan(0.85)
    expect(passing.getSnapshot().encountersCompleted).toBe(1)
    expect(passing.getSnapshot().whooshesTriggered).toBe(1)
    expect(passing.getSnapshot().active).toBe(false)

    passing.dispose()
  })

  it('draws only the passing cars inside the camera view, each with the full model at every screen size', () => {
    const spline = new WorldSpline()
    const passing = new PassingTrainSystem(new TrainMaterialPalette(), null)
    const partNames = passing.group.children.map((c) => c.name).sort()
    const fullParts = (prefix: string) =>
      (passing.group.children as THREE.InstancedMesh[]).filter((c) => c.name.startsWith(prefix))
    const drawn = () => {
      const counts = (prefix: string) => {
        const meshes = fullParts(prefix)
        const shown = meshes.filter((c) => c.visible).map((c) => c.count)
        expect(new Set(shown).size, `${prefix} parts draw the same cars`).toBeLessThanOrEqual(1)
        return shown.length === meshes.length ? shown[0] ?? 0 : 0
      }
      return counts('PassingLoco_') + counts('PassingCoach_')
    }
    passing.spawnNow(spline, 18000, 140)
    expect(drawn()).toBe(PASSING_TRAIN_CAR_COUNT)

    const camera = new THREE.PerspectiveCamera(50, 1.6, 0.1, 5000)
    const behind = spline.sampleLocal(17900)
    camera.position.copy(behind.pos).addScaledVector(behind.up, 4)
    camera.lookAt(behind.pos.clone().addScaledVector(behind.tangent, -400))
    passing.cullToCamera(camera)
    expect(drawn()).toBe(0)

    const viewportPx = 900
    const frustum = new THREE.Frustum()
    const sphere = new THREE.Sphere(new THREE.Vector3(), CARRIAGE_LENGTH_M * 0.5 + 6)
    const track2 = (s: number) => {
      const smp = spline.sampleLocal(s)
      return smp.pos.clone().addScaledVector(smp.flatRight, evaluateTrack2LateralOffset(s))
    }
    const lead = spline.sampleLocal(18140)
    for (const distanceM of [30, 100, 200, 400, 800, 1600]) {
      camera.position.copy(lead.pos).addScaledVector(lead.up, 3).addScaledVector(lead.right, -distanceM)
      camera.lookAt(lead.pos)
      camera.updateMatrixWorld()
      passing.cullToCamera(camera)
      frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
      let inView = 0
      for (let i = 0; i < PASSING_TRAIN_CAR_COUNT; i++) {
        const carS = 18140 + i * CARRIAGE_PITCH_M
        sphere.center.addVectors(track2(carS - BOGIE_OFFSET_Z), track2(carS + BOGIE_OFFSET_Z)).multiplyScalar(0.5)
        if (frustum.intersectsSphere(sphere)) inView++
      }
      const carHeightPx = (4 / (2 * distanceM * Math.tan((camera.fov * Math.PI) / 360))) * viewportPx
      expect(drawn(), `${distanceM} m (car ${carHeightPx.toFixed(1)} px tall): every car in view uses the full model`).toBe(inView)
      expect(inView).toBeGreaterThan(0)
      expect(passing.group.children.map((c) => c.name).sort()).toEqual(partNames)
    }
    expect(partNames.every((n) => n.startsWith('PassingLoco_') || n.startsWith('PassingCoach_'))).toBe(true)
    passing.dispose()
  })
})

describe('3-Tier Real-Photo Multi-Track Stations & Station-Scale-Adaptive Scenery', () => {
  it('assigns explicit halt / regional / hub tiers across all 23 stations with authentic multi-track yard layouts', () => {
    const byId = new Map(GLOBAL_STATIONS.map((s) => [s.id, s]))

    // Tier 3 Hubs
    for (const id of [
      'zurich-hb',
      'wien-hbf',
      'budapest-keleti',
      'istanbul-marmaray',
      'almaty-2',
      'lanzhou-west',
      'shanghai-hongqiao',
      'beijing-south',
      'harbin-west',
      'sapporo-station',
      'vancouver-pacific',
      'seattle-king-street',
      'san-francisco-bay',
      'chicago-union',
      'new-york-penn',
      'boston-south',
      'edinburgh-waverley',
      'paris-gare-de-lyon'
    ]) {
      expect(byId.get(id)?.stationTier).toBe('hub')
    }
    // Tier 2 Regionals (intermediate & regional depots)
    for (const id of ['innsbruck-hbf', 'suzhou-north', 'anchorage-depot']) {
      expect(byId.get(id)?.stationTier).toBe('regional')
    }
    // Tier 1 Rural Halts
    for (const id of ['anadyr-boreal', 'truckee-sierra']) {
      expect(byId.get(id)?.stationTier).toBe('halt')
    }

    // Verify exact track/platform/shed/parked-train invariants across all 3 tiers & both sides
    const haltOdd = computeStationYardLayout('halt', 1)
    expect(haltOdd.totalTrackCount).toBe(2)
    expect(haltOdd.extraTrackLocalXs).toHaveLength(0)
    expect(haltOdd.totalPlatformCount).toBe(1)
    expect(haltOdd.hasGrandTrainShed).toBe(false)
    expect(haltOdd.parkedTrainTrackLocalX).toBeNull()

    const regionalEven = computeStationYardLayout('regional', -1)
    expect(regionalEven.totalTrackCount).toBe(4)
    expect(regionalEven.totalPlatformCount).toBe(2)
    expect(regionalEven.hasGrandTrainShed).toBe(false)
    expect(regionalEven.parkedTrainTrackLocalX).toBeNull()
    expect(regionalEven.houseLocalX).toBeLessThan(-24) // Cleanly behind Platform 2 (zero Track 2 clipping!)

    const hubOdd = computeStationYardLayout('hub', 1)
    expect(hubOdd.totalTrackCount).toBe(6)
    expect(hubOdd.totalPlatformCount).toBe(3)
    expect(hubOdd.hasGrandTrainShed).toBe(true)
    expect(hubOdd.parkedTrainTrackLocalX).not.toBeNull()

    const hubEven = computeStationYardLayout('hub', -1)
    expect(hubEven.totalTrackCount).toBe(6)
    expect(hubEven.totalPlatformCount).toBe(3)
    expect(hubEven.hasGrandTrainShed).toBe(true)
    expect(hubEven.parkedTrainTrackLocalX).not.toBeNull()
    expect(hubEven.houseLocalX).toBeLessThan(-34)
  })

  it('scales surrounding settlement radii cleanly by stationTier (hub 4.5 km > regional 2.2 km > halt 0.6 km)', () => {
    expect(STATION_TIER_SCENERY_RADII.hub.outskirtsM).toBe(4500)
    expect(STATION_TIER_SCENERY_RADII.regional.outskirtsM).toBe(2200)
    expect(STATION_TIER_SCENERY_RADII.halt.outskirtsM).toBe(600)

    // Zürich HB (hub, stop 1 at s = 0): still in urban outskirts at 3.2 km, dense approach at 1.0 km
    const zurichS = getGlobalStationById('zurich-hb').stationDistanceM
    expect(sampleSettlementDensity(zurichS + 1000).zone).toBe('approach')
    expect(sampleSettlementDensity(zurichS + 3200).zone).toBe('outskirts')
    expect(sampleSettlementDensity(zurichS + 5000).zone).toBe('wilderness')

    // Innsbruck Hbf (regional): town outskirts at 1.6 km, wilderness at 3.0 km
    const innsbruckS = getGlobalStationById('innsbruck-hbf').stationDistanceM
    expect(sampleGlobalLocation(innsbruckS).stationTier).toBe('regional')
    expect(sampleSettlementDensity(innsbruckS - 800).zone).toBe('approach')
    expect(sampleSettlementDensity(innsbruckS - 1600).zone).toBe('outskirts')
    expect(sampleSettlementDensity(innsbruckS - 3000).zone).toBe('wilderness')

    // Truckee Sierra Halt (halt): wilderness already at 800 m (ZERO city sprawl!)
    const truckeeS = getGlobalStationById('truckee-sierra').stationDistanceM
    expect(sampleGlobalLocation(truckeeS).stationTier).toBe('halt')
    expect(sampleSettlementDensity(truckeeS - 800).zone).toBe('wilderness')
    expect(sampleSettlementDensity(truckeeS - 800).density).toBe(0)
  })

  it('builds and cleanly disposes all 8 regional station styles (Zürich, Shanghai, Sapporo, Boston, Edinburgh, Paris, Tbilisi, Anadyr) with zero errors', () => {
    const spline = new WorldSpline()
    const sm = new StationManager(spline, null)
    for (const id of [
      'zurich-hb',
      'tbilisi-central',
      'shanghai-hongqiao',
      'sapporo-station',
      'anadyr-boreal',
      'boston-south',
      'edinburgh-waverley',
      'paris-gare-de-lyon'
    ]) {
      const st = getGlobalStationById(id)
      const stopS = st.stationDistanceM
      spline.rebaseToS(stopS)
      sm.rebuildAround(stopS)
      sm.update(stopS, 2.0, 0.85, 'dwelling', st.stationNumber, 0.1, 0.4, 10.5)
      expect(sm.group.children.length).toBeGreaterThan(0)
    }
    sm.dispose()
  })

  it('mounts regional GLB parked rolling stock on Track 3 at Tier-3 hubs and disposes cleanly on station unload', async () => {
    const loader = new GLTFLoader()
    loader.setMeshoptDecoder(MeshoptDecoder)
    const scenes = new Map<string, THREE.Group>()
    for (const shape of ['tgv-m', 'cr220j', 'avelia-liberty']) {
      for (const part of ['power', 'coach']) {
        const buf = readFileSync(`public/models/train/passing-${shape}-${part}.glb`)
        const gltf = await loader.parseAsync(
          buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer,
          ''
        )
        scenes.set(`passing-${shape}-${part}`, gltf.scene as unknown as THREE.Group)
      }
    }
    const assets = {
      hasModel: (key: string) => scenes.has(key),
      cloneModel: (key: string) => scenes.get(key)!.clone(true)
    } as unknown as AssetRegistry

    const spline = new WorldSpline()
    const palette = new TrainMaterialPalette()
    const sm = new StationManager(spline, assets, palette)

    const hubCases: Array<[string, string]> = [
      ['zurich-hb', 'ParkedNeighborTrain_tgv-m'],
      ['shanghai-hongqiao', 'ParkedNeighborTrain_cr220j'],
      ['boston-south', 'ParkedNeighborTrain_avelia-liberty']
    ]
    for (const [stationId, expectedGroupName] of hubCases) {
      const st = getGlobalStationById(stationId)
      spline.rebaseToS(st.stationDistanceM)
      sm.rebuildAround(st.stationDistanceM)
      const parked = sm.group.getObjectByName(expectedGroupName)
      expect(parked, `Expected ${expectedGroupName} at ${stationId}`).toBeTruthy()
      const meshes = parked!.children.filter((c) => c instanceof THREE.InstancedMesh)
      expect(meshes.length).toBeGreaterThan(0)
      expect(meshes.length).toBeLessThanOrEqual(8)
    }

    // Halt station has no parked train
    const halt = getGlobalStationById('truckee-sierra')
    spline.rebaseToS(halt.stationDistanceM)
    sm.rebuildAround(halt.stationDistanceM)
    expect(sm.group.getObjectByName('ParkedNeighborTrain_avelia-liberty')).toBeUndefined()

    sm.dispose()
  })
})

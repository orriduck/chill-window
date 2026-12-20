import { STATION_KIT_CITY_RADIUS_M, nearestStationKit } from '../world/stations/stationKits'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { WorldSpline } from '../world/WorldSpline'
import {
  RING1_GRID_STEP_M,
  RING1_HALF_EXTENT_M,
  RING2_GRID_STEP_M,
  RING2_HALF_EXTENT_M,
  UnifiedWorldSurface
} from '../world/UnifiedWorldSurface'
import { ConcentricTerrainSystem, RING1_INNER_RECESS_M } from '../world/ConcentricTerrainSystem'
import { ForestLodSystem } from '../world/ForestLodSystem'
import { getGlobalStationById } from '../world/GlobalRailNetwork'
import { setTerrainSessionSeed } from '../world/TerrainPatchField'
import {
  CAR_COUNT,
  CONSIST_MANIFEST,
  CONSIST_TOTAL_LENGTH_M,
  SELECTABLE_CAR_INDICES,
  TrainConsist
} from '../train/TrainConsist'
import { CARRIAGE_PITCH_M } from '../train/CarriageBuilder'
import {
  loadPersistedCarriageId,
  resolveCarriageId,
  type CarriageId
} from '../store/trainStore'

describe('Wave A Pillar 1: UnifiedWorldSurface, 3-Ring Concentric Terrain & Zero-Floating-Tree Invariant', () => {
  it('evaluates continuous heights across Ring 0, Ring 1 and Ring 2 with snapped vertex stability', () => {
    setTerrainSessionSeed(20261213)
    const spline = new WorldSpline()
    const focusS = 3120 // Swiss Alps corridor past the Zürich HB terminus junction
    spline.recenterOriginImmediate(focusS)

    const surface = new UnifiedWorldSurface(spline)
    const dummyMat = new THREE.MeshStandardNodeMaterial()
    const rings = new ConcentricTerrainSystem(spline, surface, dummyMat)

    const smp = spline.sampleLocal(focusS)
    rings.rebuildAround(focusS, smp.worldPos, focusS - 720, focusS + 1440)
    const stats0 = rings.getStats()

    expect(stats0.drawCalls).toBe(2)
    expect(RING1_INNER_RECESS_M).toBeGreaterThanOrEqual(18.0)
    expect(stats0.ring1CoverageRadiusM).toBe(RING1_HALF_EXTENT_M)
    expect(stats0.ring2CoverageRadiusM).toBe(RING2_HALF_EXTENT_M)
    expect(stats0.ring1CoverageRadiusM).toBeGreaterThanOrEqual(1600)
    expect(stats0.ring2CoverageRadiusM).toBeGreaterThanOrEqual(5200)
    expect(Math.abs(stats0.ring1CenterWX % RING1_GRID_STEP_M)).toBe(0)
    expect(Math.abs(stats0.ring1CenterWZ % RING1_GRID_STEP_M)).toBe(0)
    expect(Math.abs(stats0.ring2CenterWX % RING2_GRID_STEP_M)).toBe(0)
    expect(Math.abs(stats0.ring2CenterWZ % RING2_GRID_STEP_M)).toBe(0)

    // Moving less than half a Ring 1 grid step must NOT trigger any ring rebuild (zero vertex swimming!)
    const inCells = (p: number, c1: number, c2: number) =>
      [3, -3, 1, -1, 0].find((d) => Math.abs(p + d - c1) < RING1_GRID_STEP_M / 2 && Math.abs(p + d - c2) < RING2_GRID_STEP_M / 2) ?? 0
    const nudgedPos = smp.worldPos
      .clone()
      .add(new THREE.Vector3(inCells(smp.worldPos.x, stats0.ring1CenterWX, stats0.ring2CenterWX), 0, inCells(smp.worldPos.z, stats0.ring1CenterWZ, stats0.ring2CenterWZ)))
    rings.update(focusS, nudgedPos, focusS - 720, focusS + 1440)
    const stats1 = rings.getStats()
    expect(stats1.ring1Rebuilds).toBe(stats0.ring1Rebuilds)
    expect(stats1.ring2Rebuilds).toBe(stats0.ring2Rebuilds)

    // Sample points across all 3 rings: Ring 0 (lat 80m), Ring 1 (lat 650m), Ring 2 (lat 2200m)
    const pRing0 = surface.sampleRenderedTerrainHeight(
      smp.worldPos.x + smp.flatRight.x * 80,
      smp.worldPos.z + smp.flatRight.z * 80
    )
    const pRing1 = surface.sampleRenderedTerrainHeight(
      smp.worldPos.x + smp.flatRight.x * 650,
      smp.worldPos.z + smp.flatRight.z * 650
    )
    const pRing2 = surface.sampleRenderedTerrainHeight(
      smp.worldPos.x + smp.flatRight.x * 2200,
      smp.worldPos.z + smp.flatRight.z * 2200
    )

    expect(pRing0.inBounds).toBe(true)
    expect(pRing0.ring).toBe(0)
    expect(pRing1.inBounds).toBe(true)
    expect(pRing1.ring).toBe(1)
    expect(pRing2.inBounds).toBe(true)
    expect(pRing2.ring).toBe(2)

    // Exact triangle interpolation at a Ring 1 vertex must match evaluateWorldSurface bit-for-bit!
    const vx = stats0.ring1CenterWX + 10 * RING1_GRID_STEP_M
    const vz = stats0.ring1CenterWZ - 8 * RING1_GRID_STEP_M
    const exactVert = surface.evaluateWorldSurface(vx, vz).height
    const sampledTri = surface.sampleGridTriangleHeight(vx, vz, RING1_GRID_STEP_M).y
    expect(sampledTri).toBeCloseTo(exactVert, 5)

    rings.dispose()
    dummyMat.dispose()
  })

  it('keeps Ring 2 heights accurate across the Ring 1 / Ring 2 seam after an 11.7 km cruise into s = 881,720 (gyor -> budapest-keleti)', () => {
    setTerrainSessionSeed(20261213)
    const spline = new WorldSpline()
    const sStart = 870_000
    const sEnd = 881_720
    spline.rebaseToS(sStart)
    spline.recenterOriginImmediate(sStart)

    const surface = new UnifiedWorldSurface(spline)
    const dummyMat = new THREE.MeshStandardNodeMaterial()
    const rings = new ConcentricTerrainSystem(spline, surface, dummyMat)

    const startSmp = spline.sampleLocal(sStart)
    rings.rebuildAround(sStart, startSmp.worldPos, sStart - 720, sStart + 1440)

    // Incremental cruise (force = false) matching live 45 fps streaming into s = 881,720
    // Step size 10 m gives multiple idle frames between Ring 1 (32 m) and Ring 2 (52 m) shifts
    // so the rolling Ring 2 cache refresh runs across the cruise.
    const stepM = 10
    for (let s = sStart + stepM; s <= sEnd; s += stepM) {
      const delta = spline.recenterOriginIfNeeded(s, 240)
      if (delta) rings.applyOriginShift(delta)
      const smp = spline.sampleLocal(s)
      rings.update(s, smp.worldPos, s - 720, s + 1440, false)
    }

    // Settle with idle frames at sEnd (exact same position, simulating ~2 s at 45 fps)
    const endSmp = spline.sampleLocal(sEnd)
    for (let i = 0; i < 90; i++) {
      rings.update(sEnd, endSmp.worldPos, sEnd - 720, sEnd + 1440, false)
    }

    const stats = rings.getStats()
    const r2Mesh = rings.group.getObjectByName('TerrainRing2_FarHorizon') as THREE.Mesh
    const posAttr = r2Mesh.geometry.getAttribute('position') as THREE.BufferAttribute
    const cells = Math.round((RING2_HALF_EXTENT_M * 2) / RING2_GRID_STEP_M)
    const vertsPerSide = cells + 1
    const halfCells = cells * 0.5
    const seamLo = RING1_HALF_EXTENT_M - 160.0 // 1440 m (inner cutout edge)
    const seamHi = RING1_HALF_EXTENT_M // 1600 m (outer edge of Ring 1)

    surface.ensureCacheAround(sEnd)

    let maxSeamDriftM = 0
    let maxOuterDriftM = 0
    let seamCount = 0
    for (let iz = 0; iz < vertsPerSide; iz++) {
      const wz = stats.ring2CenterWZ + (iz - halfCells) * RING2_GRID_STEP_M
      for (let ix = 0; ix < vertsPerSide; ix++) {
        const wx = stats.ring2CenterWX + (ix - halfCells) * RING2_GRID_STEP_M
        const maxD1 = Math.max(Math.abs(wx - stats.ring1CenterWX), Math.abs(wz - stats.ring1CenterWZ))
        if (maxD1 < seamLo) continue

        const vIdx = iz * vertsPerSide + ix
        const storedY = posAttr.getY(vIdx)
        let expectedY = surface.evaluateWorldSurface(wx, wz).height
        if (maxD1 < RING1_HALF_EXTENT_M) {
          const t = Math.max(0, Math.min(1, (maxD1 - (RING1_HALF_EXTENT_M - 220.0)) / (220.0 - 64.0)))
          const innerMask = 1.0 - t * t * (3 - 2 * t)
          expectedY -= innerMask * 8.5
        }
        const drift = Math.abs(storedY - expectedY)
        if (maxD1 <= seamHi) {
          seamCount++
          if (drift > maxSeamDriftM) maxSeamDriftM = drift
        }
        if (drift > maxOuterDriftM) maxOuterDriftM = drift
      }
    }

    expect(seamCount).toBeGreaterThan(100)
    expect(maxSeamDriftM, `maxSeamDriftM=${maxSeamDriftM.toFixed(2)} maxOuterDriftM=${maxOuterDriftM.toFixed(2)}`).toBeLessThan(1.0)
    expect(maxOuterDriftM, `maxOuterDriftM=${maxOuterDriftM.toFixed(2)}`).toBeLessThan(1.0)

    rings.dispose()
    dummyMat.dispose()
  }, 60_000)

  describe('enforces floatingTreeCount === 0 and outOfTerrainBoundsTrees === 0 across Alps, Bering Strait, Marsh & origin shifts', () => {
    let spline: WorldSpline
    let rings: ConcentricTerrainSystem
    let forest: ForestLodSystem
    let dummyMat: THREE.MeshStandardNodeMaterial
    beforeAll(() => {
      setTerrainSessionSeed(20261213)
      spline = new WorldSpline()
      const surface = new UnifiedWorldSurface(spline)
      dummyMat = new THREE.MeshStandardNodeMaterial()
      rings = new ConcentricTerrainSystem(spline, surface, dummyMat)
      forest = new ForestLodSystem(spline, null, surface)
    })
    afterAll(() => {
      setTerrainSessionSeed(20261213)
      forest.dispose()
      rings.dispose()
      dummyMat.dispose()
    })

    const suzhouS = getGlobalStationById('suzhou-north').stationDistanceM
    const bostonS = getGlobalStationById('boston-south').stationDistanceM
    const anadyrS = getGlobalStationById('anadyr-boreal').stationDistanceM
    const whitehorseS = getGlobalStationById('whitehorse-depot').stationDistanceM
    const budapestS = getGlobalStationById('budapest-keleti').stationDistanceM

    it('places the far-route spots past 12,000 km and 32,000 km', () => {
      expect(suzhouS).toBeGreaterThan(12_000_000)
      expect(bostonS).toBeGreaterThan(32_000_000)
    })

    it.each([
      { name: 'Zürich HB station dwell', s: 0 },
      { name: 'Swiss Alps stone viaduct', s: 11450 },
      { name: 'mid-route China HSR (> 12,000 km)', s: suzhouS },
      { name: 'Kolyma/Chukotka tundra wilderness', s: anadyrS - 14000 },
      { name: 'Yukon–BC Coastal Rockies wilderness', s: whitehorseS + 14000 },
      { name: 'Danube floodplains & Pannonian marshes', s: budapestS + 17800 },
      { name: 'far-route North America (> 32,000 km, float32 precision)', s: bostonS },
      { name: 'far-route straight station approach (> 32,000 km)', s: bostonS - 1200 }
    ])('keeps every tree on the ground at the $name', ({ s }) => {
      spline.rebaseToS(s)
      spline.recenterOriginImmediate(s)
      const smp = spline.sampleLocal(s)
      rings.rebuildAround(s, smp.worldPos, s - 720, s + 1440)
      forest.rebuildAround(s, smp.pos)

      const audit = forest.auditGroundContact()
      // Inside a kit station's city (src/world/stations) the real buildings replace the forest.
      const forested = !nearestStationKit(s, STATION_KIT_CITY_RADIUS_M + 500)
      if (forested) expect(audit.checkedTrees).toBeGreaterThan(200)
      expect(audit.floatingTreeCount).toBe(0)
      expect(audit.outOfTerrainBoundsTrees).toBe(0)
      expect(audit.maxTreeGapM).toBe(0)
      if (forested) expect(audit.byTier.near + audit.byTier.mid + audit.byTier.far).toBeGreaterThan(200)
    }, 60_000)

    it('keeps every tree on the ground across a floating-origin shift past 32,000 km', () => {
      const farFocusS = bostonS + 850
      const delta = spline.recenterOriginIfNeeded(farFocusS, 100)
      if (delta) {
        rings.applyOriginShift(delta)
        forest.applyOriginShift(delta)
      }
      const afterSmp = spline.sampleLocal(farFocusS)
      rings.update(farFocusS, afterSmp.worldPos, farFocusS - 720, farFocusS + 1440)
      forest.rebuildAround(farFocusS, afterSmp.pos)
      const shiftAudit = forest.auditGroundContact()
      expect(shiftAudit.floatingTreeCount).toBe(0)
      expect(shiftAudit.outOfTerrainBoundsTrees).toBe(0)
    }, 60_000)

    // Continuous streaming across 3.3 km with floating-origin shifts across multiple seeds (exact 65s soak reproduction!)
    it.each([20261213, 1734213949, 987654321, 42, 13371337])('keeps every tree on the ground streaming 3.3 km with origin shifts, seed %i', (seed) => {
      setTerrainSessionSeed(seed)
      const sStart = 4200
      spline.rebaseToS(sStart)
      spline.recenterOriginImmediate(sStart)
      const smpStart = spline.sampleLocal(sStart)
      const c0 = Math.floor(sStart / 60)
      rings.rebuildAround(sStart, smpStart.worldPos, (c0 - 12) * 60, (c0 + 24) * 60)
      forest.rebuildAround(sStart, smpStart.pos)
      const sky = new THREE.Color('#88aacc')
      for (let s = sStart; s <= 7520; s += 12) {
        const originDelta = spline.recenterOriginIfNeeded(s, 240)
        if (originDelta) {
          rings.applyOriginShift(originDelta)
          forest.applyOriginShift(originDelta)
        }
        const smp = spline.sampleLocal(s)
        const c = Math.floor(s / 60)
        rings.update(s, smp.worldPos, (c - 12) * 60, (c + 24) * 60)
        forest.update(s, s * 0.02, 0, smp.pos, sky)
      }
      const streamAudit = forest.auditGroundContact()
      expect(streamAudit.floatingTreeCount, `seed=${seed} maxGap=${streamAudit.maxTreeGapM}`).toBe(0)
      expect(streamAudit.outOfTerrainBoundsTrees, `seed=${seed}`).toBe(0)
    }, 60_000)
  })
})

describe('Wave A Pillar 2: 16-Car Articulated GPU-Instanced Modern Nordic Global Express', () => {
  it('articulates all 16 cars independently along a curved 3D spline with ~300m consist length', () => {
    const spline = new WorldSpline()
    const trainS = 1120 // Curved alpine corridor
    spline.recenterOriginImmediate(trainS)

    const consist = new TrainConsist(null)
    expect(CAR_COUNT).toBe(16)
    expect(CONSIST_MANIFEST).toHaveLength(16)
    expect(consist.getCarCount()).toBe(16)
    expect(CONSIST_TOTAL_LENGTH_M).toBeGreaterThan(295)

    const camPos = new THREE.Vector3(35, 25, 40)
    consist.update(spline, trainS, {
      dt: 1 / 60,
      elapsed: 1.5,
      speedMs: 24,
      accelerationMs2: 0,
      daylightFactor: 0.85,
      weather: 'clear',
      skyHorizon: new THREE.Color('#c2dcf0'),
      cameraMode: 'exterior',
      cameraWorldPos: camPos,
      activeCarriage: 'lounge',
      cabinLampsOn: true,
      stoveLit: true,
      curtainsClosed: false
    })

    const metrics = consist.getConsistMetrics()
    expect(metrics.carCount).toBe(16)
    // In exterior mode, ALL 14 intermediate passenger coaches (Cars 1..14) are batched into GPU InstancedMeshes!
    expect(metrics.instancedCoachCount).toBe(14)
    expect(metrics.instancedPoolDrawCalls).toBeGreaterThan(0)
    expect(metrics.instancedPoolDrawCalls).toBeLessThanOrEqual(12)

    // Verify car-to-car chord distance stays tightly aligned to CARRIAGE_PITCH_M across all 16 cars
    let maxHeadingDelta = 0
    const fwd0 = new THREE.Vector3(0, 0, 1).applyQuaternion(consist.getCarWorldPose(0).quaternion)
    for (let i = 0; i < CAR_COUNT - 1; i++) {
      const a = consist.getCarWorldPose(i)
      const b = consist.getCarWorldPose(i + 1)
      const dist = a.position.distanceTo(b.position)
      expect(dist).toBeGreaterThan(CARRIAGE_PITCH_M - 0.6)
      expect(dist).toBeLessThan(CARRIAGE_PITCH_M + 0.2)

      const fwdB = new THREE.Vector3(0, 0, 1).applyQuaternion(b.quaternion)
      maxHeadingDelta = Math.max(maxHeadingDelta, fwd0.angleTo(fwdB))
    }
    // Over 300m of curved alpine track, the consist visibly curves along the spline!
    expect(maxHeadingDelta).toBeGreaterThan(0.05)

    consist.dispose()
  })

  it('switches cleanly across all 4 authentic hero interiors (lounge, sleeper, deluxe, bistro), mounts mirrored rear Giruno power car & migrates legacy tail storage', () => {
    const spline = new WorldSpline()
    const trainS = 600
    spline.recenterOriginImmediate(trainS)
    const consist = new TrainConsist(null)

    // Car 16 (index 15) is now the mirrored rear SBB Giruno driving power car (non-selectable)
    expect(CONSIST_MANIFEST[15].kind).toBe('rear-loco')
    expect(CONSIST_MANIFEST[15].selectableId).toBeNull()
    expect(CONSIST_MANIFEST[4].kind).toBe('deluxe')
    expect(CONSIST_MANIFEST[4].selectableId).toBe('deluxe')
    expect(consist.carriages[5].role).toBe('rear-loco')

    // Legacy `'tail'` storage / runtime ID migrates cleanly to `'lounge'`
    expect(resolveCarriageId('tail')).toBe('lounge')
    expect(consist.resolveCarriageId('tail')).toBe('lounge')
    const mem = new Map<string, string>([['chill-window:active-carriage:v1', 'tail']])
    const fakeStore = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => {
        mem.set(k, v)
      }
    }
    expect(loadPersistedCarriageId(fakeStore)).toBe('lounge')
    expect(mem.get('chill-window:active-carriage:v1')).toBe('lounge')

    const selectableIds: CarriageId[] = ['lounge', 'sleeper', 'deluxe', 'bistro']
    for (const id of selectableIds) {
      consist.update(spline, trainS, {
        dt: 0,
        elapsed: 0.5,
        speedMs: 20,
        accelerationMs2: 0,
        daylightFactor: 0.7,
        weather: 'snow',
        skyHorizon: new THREE.Color('#c2dcf0'),
        cameraMode: 'window',
        cameraWorldPos: new THREE.Vector3(0, 3, 0),
        activeCarriage: id,
        cabinLampsOn: true,
        stoveLit: true,
        curtainsClosed: false
      })

      const metrics = consist.getConsistMetrics()
      expect(metrics.activeCarIndex).toBe(SELECTABLE_CAR_INDICES[id])
      // 13 instanced coaches whenever an intermediate hero car (1/3/6) is mounted
      expect(metrics.instancedCoachCount).toBe(13)

      const activeHero = consist.getCarriageById(id)
      expect(activeHero.root.visible).toBe(true)
      expect(activeHero.interiorGroup?.visible).toBe(true)

      for (const otherId of selectableIds) {
        if (otherId === id) continue
        const otherHero = consist.getCarriageById(otherId)
        expect(otherHero.interiorGroup?.visible).toBe(false)
        expect(otherHero.root.visible).toBe(false)
      }

      const diag = consist.getCutawayDiagnostics(id)
      expect(diag.minLightFloorClearanceM).toBeGreaterThan(0)
      expect(diag.allExteriorOpaque).toBe(true)

      // Verify distinct authored per-carriage in-seat / in-berth / in-compartment viewpoints!
      const seats = consist.getCarriageSeats(id)
      expect(seats.length).toBeGreaterThanOrEqual(2)
      const pose0 = consist.getActiveCarriageWorldPose(id, 0)
      const pose1 = consist.getActiveCarriageWorldPose(id, 1)
      expect(pose0.eye.distanceTo(pose1.eye)).toBeGreaterThan(0.5)
    }
    // Car 04 Nightjet Sleeper & Mini Cabins has 4 authentic viewpoints
    const sleeperSeats = consist.getCarriageSeats('sleeper')
    expect(sleeperSeats).toHaveLength(4)
    expect(sleeperSeats.map((s) => s.label)).toEqual([
      'Compartment Lower Berth',
      'Compartment Upper Berth',
      'Mini Cabin Pod',
      'Sleeper Corridor'
    ])
    // Car 05 Deluxe Suite has 3 authentic calibrated viewpoints
    const deluxeSeats = consist.getCarriageSeats('deluxe')
    expect(deluxeSeats).toHaveLength(3)
    expect(deluxeSeats.map((s) => s.label)).toEqual([
      'Suite Window Bed',
      'Suite Lounge Armchair',
      'Suite Corridor & Alcove'
    ])
    const deluxePose0 = consist.getActiveCarriageWorldPose('deluxe', 0)
    const deluxePose1 = consist.getActiveCarriageWorldPose('deluxe', 1)
    const deluxePose2 = consist.getActiveCarriageWorldPose('deluxe', 2)
    expect(deluxePose0.eye.distanceTo(deluxePose1.eye)).toBeGreaterThan(1.0)
    expect(deluxePose1.eye.distanceTo(deluxePose2.eye)).toBeGreaterThan(1.5)
    // Car 07 SBB Giruno Restaurant has 2 authentic viewpoints
    const bistroSeats = consist.getCarriageSeats('bistro')
    expect(bistroSeats.map((s) => s.label)).toEqual(['Window Dining Booth', 'Espresso Bar'])

    consist.dispose()
  })
})

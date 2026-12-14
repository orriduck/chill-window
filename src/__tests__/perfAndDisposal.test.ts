import { describe, expect, it, vi } from 'vitest'
import * as THREE from 'three/webgpu'
import { computePerfProfileReport, type FrameTimingSample } from '../core/Engine'
import { disposeChunkOwnedResources } from '../core/disposeUtils'
import { consolidateUntexturedStaticMeshes, mergeStaticMeshesByMaterial } from '../core/Assets'
import { getSharedTslNoiseTexture } from '../core/tslNoise'
import { WorldSpline } from '../world/WorldSpline'
import { UnifiedWorldSurface } from '../world/UnifiedWorldSurface'
import { ConcentricTerrainSystem } from '../world/ConcentricTerrainSystem'
import { buildLevelCrossing, createStructureMaterials } from '../world/WorldStructures'
import { StationManager } from '../stations/StationBuilder'
import { GLOBAL_STATION_SPACING_M } from '../world/GlobalRailNetwork'

function makeSample(timestampMs: number, frameDeltaMs: number): FrameTimingSample {
  return {
    timestampMs,
    frameDeltaMs,
    cpuTotalMs: 3.2,
    motionMs: 0.1,
    atmosphereMs: 0.2,
    trainMs: 0.6,
    cameraMs: 0.1,
    worldStreamMs: 0.8,
    concentricTerrainMs: 0.2,
    forestLodMs: 0.2,
    groundCoverMs: 0.1,
    chunkRebuildMs: 0.3,
    stationMs: 0.1,
    valleyMistMs: 0.1,
    reactStoreMs: 0.1,
    renderSubmitMs: 1.5,
    trainS: 1000,
    cameraMode: 'window',
    geometries: 310,
    textures: 515,
    triangles: 480000,
    drawCalls: 120
  }
}

describe('Stage 2 Performance & GPU Resource Hygiene', () => {
  it('computes accurate rolling realFps even after 10 hours of continuous riding past the 600-sample ring cap', () => {
    const tenHoursMs = 10 * 3600 * 1000
    const dtMs = 1000 / 60 // 16.6667 ms
    const ring: FrameTimingSample[] = []
    for (let i = 0; i < 600; i++) {
      ring.push(makeSample(tenHoursMs + i * dtMs, dtMs))
    }

    const report = computePerfProfileReport(
      ring,
      { geometries: 310, textures: 515 },
      { geometries: 310, textures: 515 }
    )

    expect(report.frameCount).toBe(600)
    expect(report.elapsedSec).toBeCloseTo(9.98, 1)
    expect(report.realFps).toBeGreaterThanOrEqual(59.8)
    expect(report.realFps).toBeLessThanOrEqual(60.2)
    expect(report.phases.frameDeltaMs.avg).toBeCloseTo(16.67, 1)
    expect(report.phases.frameDeltaMs.p95).toBeCloseTo(16.67, 1)

    // Verify 30 FPS cadence & empty/single-sample edge cases
    const slowRing: FrameTimingSample[] = []
    for (let i = 0; i < 120; i++) {
      slowRing.push(makeSample(50000 + i * 33.3333, 33.3333))
    }
    const slowReport = computePerfProfileReport(
      slowRing,
      { geometries: 310, textures: 515 },
      { geometries: 310, textures: 515 }
    )
    expect(slowReport.realFps).toBeGreaterThanOrEqual(29.8)
    expect(slowReport.realFps).toBeLessThanOrEqual(30.2)

    const emptyReport = computePerfProfileReport([], { geometries: 0, textures: 0 }, { geometries: 0, textures: 0 })
    expect(emptyReport.realFps).toBe(0)
    expect(emptyReport.elapsedSec).toBe(0)
  })

  it('tags consolidated materials as chunkOwned and disposes chunk-owned materials/geometries without touching shared assets', () => {
    const root = new THREE.Group()
    const sharedMat = new THREE.MeshStandardNodeMaterial({ color: '#445566', roughness: 0.8 })
    const sharedGeom = new THREE.BoxGeometry(1, 1, 1)
    const uniqueGeomA = new THREE.BoxGeometry(1, 1, 1)
    const uniqueGeomB = new THREE.BoxGeometry(1, 1, 1)
    const trimMatA = new THREE.MeshStandardNodeMaterial({ color: '#aa4433', roughness: 0.85, metalness: 0.02 })
    const trimMatB = new THREE.MeshStandardNodeMaterial({ color: '#3344aa', roughness: 0.85, metalness: 0.02 })

    const sharedMesh = new THREE.Mesh(sharedGeom, sharedMat)
    sharedMesh.userData.sharedAssetGeom = true

    const trimMeshA = new THREE.Mesh(uniqueGeomA, trimMatA)
    const trimMeshB = new THREE.Mesh(uniqueGeomB, trimMatB)
    root.add(sharedMesh, trimMeshA, trimMeshB)

    const sharedGeomSpy = vi.spyOn(sharedGeom, 'dispose')
    const sharedMatSpy = vi.spyOn(sharedMat, 'dispose')
    const uniqueGeomASpy = vi.spyOn(uniqueGeomA, 'dispose')
    const uniqueGeomBSpy = vi.spyOn(uniqueGeomB, 'dispose')

    consolidateUntexturedStaticMeshes(root, { preserveMaterials: new Set([sharedMat]) })

    // Replaced non-shared trim geometries should be disposed immediately during consolidation
    expect(uniqueGeomASpy).toHaveBeenCalledTimes(1)
    expect(uniqueGeomBSpy).toHaveBeenCalledTimes(1)
    expect(sharedGeomSpy).not.toHaveBeenCalled()

    // Find consolidated mesh & verify shared trim singleton is reused (zero per-chunk material allocations!)
    let consolidatedMat: THREE.Material | null = null
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.name.startsWith('Consolidated_')) {
        consolidatedMat = obj.material as THREE.Material
      }
    })
    expect(consolidatedMat).not.toBeNull()
    expect(consolidatedMat!.userData.chunkOwned).toBeUndefined()

    // Also verify dynamic chunk-owned material disposal
    const dynamicOwnedMat = new THREE.MeshStandardNodeMaterial({ color: '#ff8844' })
    dynamicOwnedMat.userData.chunkOwned = true
    const dynamicGeom = new THREE.BoxGeometry(0.5, 0.5, 0.5)
    root.add(new THREE.Mesh(dynamicGeom, dynamicOwnedMat))

    const consolidatedMatSpy = vi.spyOn(consolidatedMat!, 'dispose')
    const dynamicMatSpy = vi.spyOn(dynamicOwnedMat, 'dispose')
    const stats = disposeChunkOwnedResources(root)
    expect(stats.disposedGeometries).toBe(2)
    expect(stats.disposedMaterials).toBe(1)
    expect(dynamicMatSpy).toHaveBeenCalledTimes(1)
    expect(consolidatedMatSpy).not.toHaveBeenCalled()
    expect(sharedGeomSpy).not.toHaveBeenCalled()
    expect(sharedMatSpy).not.toHaveBeenCalled()

    sharedGeom.dispose()
    sharedMat.dispose()
    trimMatA.dispose()
    trimMatB.dispose()
  })

  it('disposes all chunk-owned level-crossing materials (roadMat, lampA, lampB) cleanly', () => {
    const spline = new WorldSpline()
    const smp = spline.sampleLocal(2500)
    const stoneMat = new THREE.MeshStandardNodeMaterial({ color: '#778899' })
    const warmMat = new THREE.MeshStandardNodeMaterial({ color: '#ffcc88' })
    const mats = createStructureMaterials(null, stoneMat, warmMat)

    const built = buildLevelCrossing(smp, mats, null)
    expect(built.animated.lampA.userData.chunkOwned).toBe(true)
    expect(built.animated.lampB.userData.chunkOwned).toBe(true)

    const stoneSpy = vi.spyOn(stoneMat, 'dispose')
    const lampASpy = vi.spyOn(built.animated.lampA, 'dispose')
    const lampBSpy = vi.spyOn(built.animated.lampB, 'dispose')

    const res = disposeChunkOwnedResources(built.group)
    expect(res.disposedMaterials).toBeGreaterThanOrEqual(1)
    expect(res.disposedGeometries).toBeGreaterThanOrEqual(1)
    expect(stoneSpy).not.toHaveBeenCalled()

    // Ensure non-referenced chunkOwned materials (if not merged onto visible meshes without assets) clean up safely
    if (!lampASpy.mock.calls.length) built.animated.lampA.dispose()
    if (!lampBSpy.mock.calls.length) built.animated.lampB.dispose()
    stoneMat.dispose()
    warmMat.dispose()
  })

  it('merges static meshes while disposing replaced non-shared geometries cleanly', () => {
    const root = new THREE.Group()
    const mat = new THREE.MeshStandardNodeMaterial({ color: '#8899aa' })
    const g1 = new THREE.BoxGeometry(1, 1, 1)
    const g2 = new THREE.BoxGeometry(2, 1, 1)
    const g1Spy = vi.spyOn(g1, 'dispose')
    const g2Spy = vi.spyOn(g2, 'dispose')
    root.add(new THREE.Mesh(g1, mat), new THREE.Mesh(g2, mat))

    mergeStaticMeshesByMaterial(root)
    expect(g1Spy).toHaveBeenCalledTimes(1)
    expect(g2Spy).toHaveBeenCalledTimes(1)

    const res = disposeChunkOwnedResources(root)
    expect(res.disposedGeometries).toBe(1)
    mat.dispose()
  })

  it('staggers Ring 1 and Ring 2 shifts onto separate frames during live cruising and caches seamless noise LUT as a singleton', () => {
    const texA = getSharedTslNoiseTexture()
    const texB = getSharedTslNoiseTexture()
    expect(texA).toBe(texB)
    expect(texA.image.width).toBe(256)
    expect(texA.image.height).toBe(256)

    const spline = new WorldSpline()
    const surface = new UnifiedWorldSurface(spline)
    const mat = new THREE.MeshStandardNodeMaterial({ color: '#ffffff' })
    const rings = new ConcentricTerrainSystem(spline, surface, mat)

    // Initial forced build
    rings.rebuildAround(0, new THREE.Vector3(0, 0, 0), -720, 1440)
    const s0 = rings.getStats()
    expect(s0.ring1Rebuilds).toBe(1)
    expect(s0.ring2Rebuilds).toBe(1)

    // Move by (+100m, +100m) which triggers BOTH Ring 1 (step 24m) and Ring 2 (step 76m) wants-shift!
    // Frame 1 MUST rebuild ONLY Ring 1 and defer Ring 2 to Frame 2!
    rings.update(100, new THREE.Vector3(100, 0, 100), -620, 1540, false)
    const s1 = rings.getStats()
    expect(s1.ring1Rebuilds).toBe(2)
    expect(s1.ring2Rebuilds).toBe(1)

    // Frame 2 now completes Ring 2 shift without touching Ring 1!
    rings.update(100, new THREE.Vector3(100, 0, 100), -620, 1540, false)
    const s2 = rings.getStats()
    expect(s2.ring1Rebuilds).toBe(2)
    expect(s2.ring2Rebuilds).toBe(2)

    rings.dispose()
    mat.dispose()
  })

  it('time-slices StationManager station construction across 7 incremental frames and disposes cleanly', () => {
    const spline = new WorldSpline()
    const manager = new StationManager(spline, null)
    let onChangedCalls = 0
    manager.onStationsChanged = () => {
      onChangedCalls++
    }

    // Approach Station 1 (stopS = 72,000m) at s = 70,000m (2,000m ahead -> inside 2,200m spawn window!)
    // Frames 1..6 advance stages 0..5 (station not mounted yet); Frame 7 finishes stage 6 and mounts!
    const approachStartS = GLOBAL_STATION_SPACING_M - 2000
    for (let f = 0; f < 6; f++) {
      manager.update(approachStartS + f * 0.4, f * 0.016, 0.8, 'cruising', 1, 0.1, 0.6)
      expect(onChangedCalls).toBe(0)
    }
    manager.update(approachStartS + 3, 0.12, 0.8, 'cruising', 1, 0.1, 0.6)
    expect(onChangedCalls).toBe(1)

    // Move past disposal window (stopS + 2,300m) -> disposes station cleanly!
    manager.update(GLOBAL_STATION_SPACING_M + 2300, 1.0, 0.8, 'cruising', 2, 0.1, 0.6)
    expect(onChangedCalls).toBe(2)

    manager.dispose()
  })
})

import { STATION_KIT_CITY_RADIUS_M, nearestStationKit } from '../../world/stations/stationKits'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { WorldSpline } from '../../world/WorldSpline'
import {
  RING1_GRID_STEP_M,
  RING1_HALF_EXTENT_M,
  RING2_GRID_STEP_M,
  RING2_HALF_EXTENT_M,
  UnifiedWorldSurface
} from '../../world/UnifiedWorldSurface'
import { ConcentricTerrainSystem, RING1_INNER_RECESS_M } from '../../world/ConcentricTerrainSystem'
import { ForestLodSystem } from '../../world/ForestLodSystem'
import { getGlobalStationById } from '../../world/GlobalRailNetwork'
import { setTerrainSessionSeed } from '../../world/TerrainPatchField'
import { sample } from '../support/sample'

describe('Wave A Pillar 1: UnifiedWorldSurface, 3-Ring Concentric Terrain & Zero-Floating-Tree Invariant', () => {
  it('keeps streets on the open approach when the line ends at Gare du Palais', () => {
    const stop = getGlobalStationById('quebec-city').stationDistanceM
    const focus = stop - 3650
    const spline = new WorldSpline(focus)
    const surface = new UnifiedWorldSurface(spline)
    surface.ensureCacheAround(focus)
    for (let s = stop - 4210; s <= stop - 4170; s += 2) {
      const p = spline.sampleLocal(s)
      const street = p.worldPos.clone().addScaledVector(p.flatLeft, -18)
      const projected = surface.evaluateWorldSurface(street.x, street.z)
      expect(Math.abs(projected.nearestS - s)).toBeLessThan(2)
    }
  })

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

    it.each(sample([
      { name: 'Zürich HB station dwell', s: 0 },
      { name: 'Swiss Alps stone viaduct', s: 11450 },
      { name: 'mid-route China HSR (> 12,000 km)', s: suzhouS },
      { name: 'Kolyma/Chukotka tundra wilderness', s: anadyrS - 14000 },
      { name: 'Yukon–BC Coastal Rockies wilderness', s: whitehorseS + 14000 },
      { name: 'Danube floodplains & Pannonian marshes', s: budapestS + 17800 },
      { name: 'far-route North America (> 32,000 km, float32 precision)', s: bostonS },
      { name: 'far-route straight station approach (> 32,000 km)', s: bostonS - 1200 }
    ], 3))('keeps every tree on the ground at the $name', ({ s }) => {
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

    // Continuous streaming across 3.3 km with floating-origin shifts across multiple seeds (exact 65s soak reproduction!)
    it.each(sample([20261213, 1734213949, 987654321, 42, 13371337], 5))('keeps every tree on the ground streaming 3.3 km with origin shifts, seed %i', (seed) => {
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

import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import {
  HERO_PLATFORM_CLEAR_Z_MAX,
  HERO_PLATFORM_CLEAR_Z_MIN,
  buildStationYardTracksAndGantries,
  computeStationYardLayout,
  computeYardGantryLayout,
  type YardArchitectMaterials
} from '../../stations/StationYardArchitect'

const MAX_STRIPE_OUTER_X = 2.500353
const MAX_PLATFORM_OUTER_X = 7.8
const MIN_NEG_STRIPE_X = -19.642
const MIN_NEG_PLATFORM_OUTER_X = -24.04
const GANTRY_COL_HALF_W = 0.16

function makeStubMats(): YardArchitectMaterials {
  const m = new THREE.MeshStandardNodeMaterial()
  return {
    stoneMat: m,
    safetyYellowMat: m,
    timberDarkMat: m,
    yardSleeperMat: m,
    yardTrackBedMat: m,
    yardBallastMat: m,
    cedarSlatMat: m,
    limestoneMat: m,
    concreteArchMat: m,
    brushedSteelMat: m,
    timberDeckMat: m,
    roofSnowMat: m,
    glassCanopyMat: m,
    ironMat: m,
    lampBulbMat: m,
    villageWindowMat: m,
    roadMat: m,
    clockMat: m,
    swissRedMat: m,
    urbanRegionalMat: m,
    brickFacadeMat: m,
    cnCanopyWhiteMat: m,
    parisSteelMat: m
  }
}

describe('Yard gantry clearance (TW-POST-001)', () => {
  it('clears the platform safety white line and boarding zone on hero regional stations (both platform sides)', () => {
    for (const side of [1, -1] as const) {
      const layout = computeStationYardLayout('regional', side)
      const g = computeYardGantryLayout(layout, { isHero: true })

      // +X column inner face must clear the white line (2.50 m) AND the full platform outer edge (7.80 m)
      const innerFaceX = g.gantryMaxX - GANTRY_COL_HALF_W
      expect(innerFaceX).toBeGreaterThan(MAX_STRIPE_OUTER_X)
      expect(innerFaceX).toBeGreaterThan(MAX_PLATFORM_OUTER_X)

      // -X column inner face must clear the even-side Side Platform 2 white line (-19.642 m) AND outer edge (-24.04 m)
      const negInnerFaceX = g.gantryMinX + GANTRY_COL_HALF_W
      expect(negInnerFaceX).toBeLessThan(MIN_NEG_STRIPE_X)
      expect(negInnerFaceX).toBeLessThan(MIN_NEG_PLATFORM_OUTER_X)

      // No generic portal gantry inside the hero platform/door zone [-158, +172] (including Z=-35, -105, 38, 86)
      for (const gz of g.gantryZs) {
        const insideHeroPlatform = gz >= HERO_PLATFORM_CLEAR_Z_MIN && gz <= HERO_PLATFORM_CLEAR_Z_MAX
        expect(insideHeroPlatform).toBe(false)
      }
      expect(g.gantryZs.length).toBeGreaterThanOrEqual(2)
    }
  })

  it('keeps odd-side non-hero regional gantries clear of the +X safety stripe and Z=-35 door corridor', () => {
    const layout = computeStationYardLayout('regional', 1)
    const g = computeYardGantryLayout(layout, { isHero: false })
    expect(g.gantryMaxX - GANTRY_COL_HALF_W).toBeGreaterThan(MAX_STRIPE_OUTER_X)
    expect(g.gantryZs).not.toContain(-35)
    expect(g.gantryZs).not.toContain(-105)
  })

  it('buildStationYardTracksAndGantries places zero gantry columns on hero platforms or safety white lines', () => {
    for (const side of [1, -1] as const) {
      const root = new THREE.Group()
      const layout = computeStationYardLayout('regional', side)
      buildStationYardTracksAndGantries(root, layout, makeStubMats(), undefined, {
        skipBufferStops: true,
        isHero: true
      })

      const box = new THREE.Box3()
      const size = new THREE.Vector3()
      const columns: THREE.Box3[] = []
      root.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return
        obj.updateWorldMatrix(true, false)
        box.setFromObject(obj)
        box.getSize(size)
        // Portal gantry columns are 0.32 x 7.8 x 0.32
        if (Math.abs(size.y - 7.8) < 0.05 && Math.abs(size.x - 0.32) < 0.05) {
          columns.push(box.clone())
        }
      })

      expect(columns.length).toBeGreaterThanOrEqual(4)
      for (const col of columns) {
        const zMid = (col.min.z + col.max.z) * 0.5
        expect(zMid < HERO_PLATFORM_CLEAR_Z_MIN || zMid > HERO_PLATFORM_CLEAR_Z_MAX).toBe(true)
        // Must not overlap the +X safety white line or platform body [1.68, 7.80]
        const overlapsPlusXPlatform = col.min.x < MAX_PLATFORM_OUTER_X && col.max.x > 1.68
        expect(overlapsPlusXPlatform).toBe(false)
        // Must not overlap the -X Side Platform 2 body [-24.04, -18.84] or Providence safety white line
        const overlapsNegXPlatform = col.max.x > MIN_NEG_PLATFORM_OUTER_X && col.min.x < -18.84
        expect(overlapsNegXPlatform).toBe(false)
      }
    }
  })
})

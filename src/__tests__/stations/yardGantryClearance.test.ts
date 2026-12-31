import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import {
  HERO_PLATFORM_CLEAR_Z_MAX,
  HERO_PLATFORM_CLEAR_Z_MIN,
  MAX_SIDING_WIRE_PORTAL_SPAN_M,
  PLATFORM_SIDE_GANTRY_CLEAR_X,
  buildStationYardTracksAndGantries,
  computeStationYardLayout,
  computeSupportedSidingWireSpans,
  computeYardGantryLayout,
  type YardArchitectMaterials
} from '../../stations/StationYardArchitect'

const MAX_STRIPE_OUTER_X = 2.500353
const MAX_PLATFORM_OUTER_X = 7.8
const SARGANS_CURB_OUTER_X = 8.398583
const INNSBRUCK_STRIPE_MIN_X = 8.797443
const INNSBRUCK_STRIPE_MAX_X = 9.057717
const INNSBRUCK_PLATFORM_OUTER_X = 9.601967
const PROVIDENCE_NEG_STRIPE_OUTER_X = -23.499375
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
    yardRailMat: m,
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

      // +X column inner face must clear the white line (2.50 m), standard platform edge (7.80 m),
      // Sargans concrete curb comp 22 outer edge (8.398583 m), Innsbruck white line comp 58
      // ([8.797443, 9.057717]), and Innsbruck platform/curb outer edge (9.601967 m).
      const innerFaceX = g.gantryMaxX - GANTRY_COL_HALF_W
      expect(innerFaceX).toBeGreaterThan(MAX_STRIPE_OUTER_X)
      expect(innerFaceX).toBeGreaterThan(MAX_PLATFORM_OUTER_X)
      expect(innerFaceX).toBeGreaterThanOrEqual(SARGANS_CURB_OUTER_X + 0.1414)
      expect(innerFaceX).toBeGreaterThan(INNSBRUCK_STRIPE_MAX_X)
      expect(innerFaceX).toBeGreaterThan(INNSBRUCK_PLATFORM_OUTER_X)
      expect(PLATFORM_SIDE_GANTRY_CLEAR_X - GANTRY_COL_HALF_W).toBeGreaterThan(INNSBRUCK_PLATFORM_OUTER_X)

      // -X column inner face must clear the even-side Side Platform 2 white line (-19.642 m) AND outer edge (-24.04 m)
      const negInnerFaceX = g.gantryMinX + GANTRY_COL_HALF_W
      expect(negInnerFaceX).toBeLessThan(MIN_NEG_STRIPE_X)
      expect(negInnerFaceX).toBeLessThan(MIN_NEG_PLATFORM_OUTER_X)
      expect(negInnerFaceX).toBeLessThan(PROVIDENCE_NEG_STRIPE_OUTER_X)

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
        // Must not overlap the +X safety white line, platform body [1.68, 7.80], Sargans curb [8.04, 8.398583],
        // Innsbruck white line comp 58 [8.797443, 9.057717], or Innsbruck platform/curb outer edge [1.68, 9.601967]
        const overlapsPlusXPlatform = col.min.x < INNSBRUCK_PLATFORM_OUTER_X && col.max.x > 1.68
        expect(overlapsPlusXPlatform).toBe(false)
        const overlapsInnsbruckWhiteLine = col.min.x < INNSBRUCK_STRIPE_MAX_X && col.max.x > INNSBRUCK_STRIPE_MIN_X
        expect(overlapsInnsbruckWhiteLine).toBe(false)
        // Must not overlap the -X Side Platform 2 body [-24.04, -18.84] or Providence safety white line
        const overlapsNegXPlatform = col.max.x > MIN_NEG_PLATFORM_OUTER_X && col.min.x < -18.84
        expect(overlapsNegXPlatform).toBe(false)
      }
    }
  })

  it('trims siding contact wires to portal-supported spans with no unsupported gap across open platforms', () => {
    for (const side of [1, -1] as const) {
      const root = new THREE.Group()
      const layout = computeStationYardLayout('regional', side)
      const gantry = computeYardGantryLayout(layout, { isHero: true })
      buildStationYardTracksAndGantries(root, layout, makeStubMats(), undefined, {
        skipBufferStops: true,
        isHero: true
      })

      const box = new THREE.Box3()
      const size = new THREE.Vector3()
      const wires: THREE.Box3[] = []
      root.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return
        obj.updateWorldMatrix(true, false)
        box.setFromObject(obj)
        box.getSize(size)
        // Siding contact wires are 0.035 x 0.035 x span centered at y = 5.65
        if (Math.abs(size.x - 0.035) < 0.005 && Math.abs(size.y - 0.035) < 0.005) {
          wires.push(box.clone())
        }
      })

      expect(wires.length).toBeGreaterThanOrEqual(1)
      for (const wire of wires) {
        const z0 = wire.min.z
        const z1 = wire.max.z
        // Both ends must terminate on a portal gantry
        expect(gantry.gantryZs.some((gz) => Math.abs(gz - z0) < 0.05)).toBe(true)
        expect(gantry.gantryZs.some((gz) => Math.abs(gz - z1) < 0.05)).toBe(true)
        // Wire must not run unsupported across the open platform zone [-175, +61]
        const crossesUnsupportedZone = z0 < 61 && z1 > -175
        expect(crossesUnsupportedZone).toBe(false)
        // Every consecutive gantry bay spanned by the wire must be <= MAX_SIDING_WIRE_PORTAL_SPAN_M
        const covered = gantry.gantryZs.filter((gz) => gz >= z0 - 0.05 && gz <= z1 + 0.05).sort((a, b) => a - b)
        expect(covered.length).toBeGreaterThanOrEqual(2)
        for (let i = 0; i + 1 < covered.length; i++) {
          expect(covered[i + 1] - covered[i]).toBeLessThanOrEqual(MAX_SIDING_WIRE_PORTAL_SPAN_M)
        }
      }
    }

    // Unit check on computeSupportedSidingWireSpans for hub & regional edge cases
    expect(computeSupportedSidingWireSpans(-261, 81, [-240, -175, 178, 232])).toEqual([
      { z0: -240, z1: -175 }
    ])
    expect(computeSupportedSidingWireSpans(-213, 33, [-240, -175, 178, 232])).toEqual([])
    expect(computeSupportedSidingWireSpans(-380.6, 161, [-320, -255, -190, 48, 108, 162])).toEqual([
      { z0: -320, z1: -190 },
      { z0: 48, z1: 108 }
    ])
  })
})

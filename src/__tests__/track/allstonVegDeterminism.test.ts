import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { SOUTH_S } from '../../world/boston/BostonService'
import { PortlandRoute } from '../../world/boston/portland/route'
import { ForestLodSystem } from '../../world/ForestLodSystem'
import { GroundCoverRing } from '../../world/GroundCoverRing'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { WorldSpline } from '../../world/WorldSpline'
import {
  LAND_COVER_CLASSES,
  setStationKitBuiltUpFor,
  setStationKitTreesFor
} from '../../world/stations/stationKits'

const TRAIN_S = 35686715.205716
const BRANCH_D = SOUTH_S - TRAIN_S
const ORIGIN_A: readonly [number, number] = [4637.780535372225, -1434.9174611524097]
const ORIGIN_B: readonly [number, number] = [4736.715066258784, -1415.3460554208946]
const EYE_WORLD: readonly [number, number, number] = [4674.546483645561, 11.986234243915284, -1429.1067291429308]
const LOOK_WORLD: readonly [number, number, number] = [0.17670958390475847, -0.272561241403111, -0.9457716916047986]

function makeAllstonCamera(spline: WorldSpline): THREE.PerspectiveCamera {
  const cam = new THREE.PerspectiveCamera(54, 1440 / 900, 0.1, 10000)
  cam.position.set(EYE_WORLD[0] - spline.originOffset.x, EYE_WORLD[1], EYE_WORLD[2] - spline.originOffset.z)
  cam.lookAt(cam.position.x + LOOK_WORLD[0], cam.position.y + LOOK_WORLD[1], cam.position.z + LOOK_WORLD[2])
  cam.updateMatrixWorld()
  return cam
}

function measureAllston(ox: number, oz: number, shiftFromStart = false) {
  const route = new PortlandRoute()
  route.leg = 'north'
  route.distance = BRANCH_D
  const spline = new WorldSpline(TRAIN_S)
  spline.bostonDeparture = true
  spline.portland = route
  if (shiftFromStart) {
    spline.recenterOriginImmediate(TRAIN_S - 100)
  } else {
    spline.originOffset.set(ox, 0, oz)
    spline.originShiftCount = 1
  }
  const surface = new UnifiedWorldSurface(spline)
  surface.ensureCacheAround(TRAIN_S)
  const forest = new ForestLodSystem(spline, null, surface)
  const gc = new GroundCoverRing(spline, null, surface)
  const focus = spline.sampleLocal(TRAIN_S).pos
  const cam = makeAllstonCamera(spline)

  forest.rebuildAround(TRAIN_S, focus, cam)
  gc.rebuildAround(TRAIN_S, focus, cam)

  if (shiftFromStart) {
    const delta = new THREE.Vector3(ox - spline.originOffset.x, 0, oz - spline.originOffset.z)
    spline.shiftOriginBy(delta)
    forest.applyOriginShift(delta)
    gc.applyOriginShift(delta)
    cam.position.sub(delta)
    cam.updateMatrixWorld()
    const focusAfter = spline.sampleLocal(TRAIN_S).pos
    forest.update(TRAIN_S, 1, 0.09, focusAfter, new THREE.Color(), undefined, undefined, 1, cam)
    gc.update(TRAIN_S, 1, 0.09, focusAfter, cam)
  }

  const result = {
    forestStats: forest.getStats(),
    checkedTrees: forest.auditGroundContact().checkedTrees,
    groundCover: gc.getInstanceCount()
  }
  forest.dispose()
  gc.dispose()
  return result
}

describe('Allston north vegetation determinism', () => {
  afterEach(() => {
    setStationKitBuiltUpFor('boston-south', null)
    setStationKitTreesFor('boston-south', null)
  })

  it('produces identical tree and ground-cover counts across origin offsets and shifts', () => {
    const a = measureAllston(ORIGIN_A[0], ORIGIN_A[1], false)
    const b = measureAllston(ORIGIN_B[0], ORIGIN_B[1], false)
    const shifted = measureAllston(ORIGIN_B[0], ORIGIN_B[1], true)

    expect(a.forestStats).toEqual(b.forestStats)
    expect(a.checkedTrees).toBe(b.checkedTrees)
    expect(a.groundCover).toBe(b.groundCover)
    expect(shifted).toEqual(b)
  }, 60_000)

  it('ignores boston-south kit built-up masks and mapped trees on north-leg slices and GroundCoverRing', () => {
    const sampleNorthAndGround = () => {
      const route = new PortlandRoute()
      route.leg = 'north'
      route.distance = BRANCH_D
      const spline = new WorldSpline(TRAIN_S)
      spline.bostonDeparture = true
      spline.portland = route
      spline.originOffset.set(ORIGIN_B[0], 0, ORIGIN_B[1])
      const surface = new UnifiedWorldSurface(spline)
      surface.ensureCacheAround(TRAIN_S)
      const forest = new ForestLodSystem(spline, null, surface)
      const gc = new GroundCoverRing(spline, null, surface)
      const focus = spline.sampleLocal(TRAIN_S).pos
      const cam = makeAllstonCamera(spline)
      forest.rebuildAround(TRAIN_S, focus, cam)
      gc.rebuildAround(TRAIN_S, focus, cam)
      const sliceCache = (forest as unknown as { sliceCache: Map<number, { totalTrees: number }> }).sliceCache
      const northSlices = [...sliceCache.entries()]
        .filter(([key]) => key > 1e6)
        .sort(([a], [b]) => a - b)
        .map(([key, slice]) => [key, slice.totalTrees])
      const groundCover = gc.getInstanceCount()
      forest.dispose()
      gc.dispose()
      return { northSlices, groundCover }
    }

    const baseline = sampleNorthAndGround()
    expect(baseline.northSlices.length).toBeGreaterThan(0)

    // Register a synthetic built-up city + bare landCover + mapped kit trees centered on Allston north
    const bareCode = LAND_COVER_CLASSES.indexOf('p')
    const cover = new Map<number, number>()
    const corridor = new Map<number, number>()
    for (let i = -2; i <= 2; i++) {
      for (let j = -2; j <= 2; j++) {
        const key = (i + 2048) * 4096 + (j + 2048)
        cover.set(key, 0.8)
        corridor.set(key, 0.8)
      }
    }
    setStationKitBuiltUpFor('boston-south', {
      originX: EYE_WORLD[0],
      originZ: EYE_WORLD[2],
      fx: 1,
      fz: 0,
      lx: 0,
      lz: 1,
      tileM: 250,
      cover,
      corridor,
      green: [],
      landCover: { cellM: 100, n: 40, codes: new Uint8Array(40 * 40).fill(bareCode) }
    })
    setStationKitTreesFor(
      'boston-south',
      Float64Array.from([
        EYE_WORLD[0] + 15,
        EYE_WORLD[2] - 18,
        TRAIN_S,
        1.0,
        EYE_WORLD[0] + 22,
        EYE_WORLD[2] - 25,
        TRAIN_S,
        1.1
      ])
    )

    const withBostonKit = sampleNorthAndGround()
    expect(withBostonKit).toEqual(baseline)
  }, 60_000)

  it('invalidates cached ground-cover steps when switching route leg at Allston', () => {
    const route = new PortlandRoute()
    route.leg = 'west'
    route.distance = BRANCH_D
    const spline = new WorldSpline(TRAIN_S)
    spline.bostonDeparture = true
    spline.portland = route
    spline.originOffset.set(ORIGIN_B[0], 0, ORIGIN_B[1])
    const surface = new UnifiedWorldSurface(spline)
    surface.ensureCacheAround(TRAIN_S)
    const gc = new GroundCoverRing(spline, null, surface)
    const cam = makeAllstonCamera(spline)
    const focus = spline.sampleLocal(TRAIN_S).pos

    gc.rebuildAround(TRAIN_S, focus, cam)
    const stepCache = (gc as unknown as { stepCache: Map<number, unknown> }).stepCache
    const oldRef = stepCache.values().next().value
    expect(oldRef).toBeDefined()

    route.leg = 'north'
    surface.ensureCacheAround(TRAIN_S)
    for (let frame = 0; frame < 600 && (frame === 0 || gc.pending); frame++) gc.update(TRAIN_S, 1, 0.09, spline.sampleLocal(TRAIN_S).pos, cam)
    expect(gc.pending).toBe(false)
    const newRef = stepCache.values().next().value
    expect(newRef).toBeDefined()
    expect(newRef).not.toBe(oldRef)
    gc.dispose()
  }, 60_000)
})

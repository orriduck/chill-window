import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { SOUTH_S } from '../../world/boston/BostonService'
import { PortlandRoute } from '../../world/boston/portland/route'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { TERRAIN_LATERAL_OFFSETS, WorldSpline } from '../../world/WorldSpline'
import { CHUNK_LENGTH_M, WorldStreamer } from '../../world/WorldStreamer'

const ALLSTON_S = 35686715.205716
const MOUNTAIN_JUNCTION_S = 35873766.493022

function setupBranch(s: number, leg: 'west' | 'north') {
  const route = new PortlandRoute()
  route.leg = leg
  route.distance = SOUTH_S - s
  const spline = new WorldSpline(s)
  spline.bostonDeparture = true
  spline.portland = route
  spline.recenterOriginImmediate(s)
  const surface = new UnifiedWorldSurface(spline)
  surface.ensureCacheAround(s)
  return { route, spline, surface }
}

describe('branch fork arm lifecycle and shared foreign masking', () => {
  it.each([
    ['Allston', ALLSTON_S],
    ['Mountain Junction', MOUNTAIN_JUNCTION_S]
  ])('keeps complementary west/north ownership across branch swap at %s', (_label, s) => {
    const west = setupBranch(s, 'west')
    const north = setupBranch(s, 'north')
    expect(west.route.forkS).toBeCloseTo(north.route.forkS, 6)
    expect(s).toBeGreaterThan(west.route.forkS)

    const westSmp = west.spline.sampleLocal(s)
    const northSmp = north.spline.sampleLocal(s)
    for (const lat of TERRAIN_LATERAL_OFFSETS) {
      const wEval = west.surface.evaluateCorridorPoint(westSmp, lat)
      const nEval = north.surface.evaluateCorridorPoint(northSmp, lat)
      expect(wEval.leg).toBe(lat >= 0 ? 'west' : 'north')
      expect(nEval.leg).toBe(lat <= 0 ? 'north' : 'west')
    }
  })

  it('drops stale Allston fork arms when moving to Mountain Junction and guards foreign masking when arms are missing', () => {
    const { route, spline } = setupBranch(ALLSTON_S, 'west')
    const streamer = new WorldStreamer(spline, null)
    const internals = streamer as unknown as {
      arms: { leg: 'west' | 'north'; land: THREE.Mesh; rows: { s: number; x: number; z: number }[] }[]
      armForkS: number | null
      pooledTerrainMesh: THREE.Mesh
      prepareArms: (centerChunk: number, atOnce: boolean) => boolean
      placeArmLand: (centerChunk: number, trainPos: THREE.Vector3) => void
      dropArms: () => void
    }

    try {
      const allstonChunk = Math.floor(ALLSTON_S / CHUNK_LENGTH_M)
      expect(internals.prepareArms(allstonChunk, true)).toBe(true)
      expect(internals.arms.length).toBe(2)
      expect(internals.armForkS).toBeCloseTo(route.forkS, 6)
      const allstonForkS = internals.armForkS!

      // Move directly to Mountain Junction (both locations are within ARM_BUILD_M of their own forkS).
      route.leg = 'north'
      route.distance = SOUTH_S - MOUNTAIN_JUNCTION_S
      spline.rebaseToS(MOUNTAIN_JUNCTION_S)
      spline.recenterOriginImmediate(MOUNTAIN_JUNCTION_S)
      expect(route.forkS).not.toBeCloseTo(allstonForkS, 1)

      const mtnChunk = Math.floor(MOUNTAIN_JUNCTION_S / CHUNK_LENGTH_M)
      expect(internals.prepareArms(mtnChunk, true)).toBe(true)
      expect(internals.arms.length).toBe(2)
      expect(internals.armForkS).toBeCloseTo(route.forkS, 6)

      const mtnPos = spline.sampleLocal(MOUNTAIN_JUNCTION_S).worldPos
      internals.placeArmLand(mtnChunk, mtnPos)
      const activeArm = internals.arms.find((a) => a.leg === 'north')!
      const otherArm = internals.arms.find((a) => a.leg === 'west')!
      expect(activeArm.land.visible).toBe(false)
      expect(otherArm.land.visible).toBe(true)

      // When arms are dropped, rebuilding the active ribbon must not punch foreign holes.
      internals.dropArms()
      expect(internals.armForkS).toBeNull()
      expect(internals.arms.length).toBe(0)
      const rebuildPooled = (streamer as unknown as {
        rebuildPooledTerrainOnly: (centerChunk: number) => void
      }).rebuildPooledTerrainOnly.bind(streamer)
      rebuildPooled(mtnChunk)
      const pooledForeign = internals.pooledTerrainMesh.userData.foreign as Uint8Array
      expect(pooledForeign).toBeDefined()
      expect(pooledForeign.includes(1)).toBe(false)
    } finally {
      streamer.dispose()
    }
  })

  it('resyncs reused Allston fork arm positions after recenterOriginImmediate without applyOriginShift', () => {
    const RETURN_S = 35686792.616597585
    const { route, spline } = setupBranch(SOUTH_S, 'west')
    const streamer = new WorldStreamer(spline, null)
    const internals = streamer as unknown as {
      arms: { leg: 'west' | 'north'; origin: THREE.Vector3; land: THREE.Mesh }[]
      prepareArms: (centerChunk: number, atOnce: boolean) => boolean
      placeArmLand: (centerChunk: number, trainPos: THREE.Vector3) => void
    }

    try {
      const southChunk = Math.floor(SOUTH_S / CHUNK_LENGTH_M)
      expect(internals.prepareArms(southChunk, true)).toBe(true)
      expect(internals.arms.length).toBe(2)

      // Move to the Allston north arm return point (5.892 km) via recenterOriginImmediate only.
      route.leg = 'north'
      route.distance = SOUTH_S - RETURN_S
      spline.recenterOriginImmediate(RETURN_S)
      const returnChunk = Math.floor(RETURN_S / CHUNK_LENGTH_M)
      // Cached arms are reused (same forkS & terrain versions).
      expect(internals.prepareArms(returnChunk, true)).toBe(false)
      internals.placeArmLand(returnChunk, spline.sampleLocal(RETURN_S).worldPos)

      const westArm = internals.arms.find((a) => a.leg === 'west')!
      expect(westArm.land.visible).toBe(true)
      const expected = westArm.origin.clone().sub(spline.originOffset)
      expect(westArm.land.position.x).toBeCloseTo(expected.x, 6)
      expect(westArm.land.position.y).toBeCloseTo(expected.y, 6)
      expect(westArm.land.position.z).toBeCloseTo(expected.z, 6)
    } finally {
      streamer.dispose()
    }
  })
})

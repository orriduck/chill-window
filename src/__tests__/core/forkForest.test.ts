import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { SOUTH_S } from '../../world/boston/BostonService'
import { portlandGeometry as rail } from '../../world/boston/portland/geometry'
import { FORK_REACH_M, PortlandRoute } from '../../world/boston/portland/route'
import { ForestLodSystem } from '../../world/ForestLodSystem'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { WorldSpline } from '../../world/WorldSpline'

function rideFrom(d: number) {
  const route = new PortlandRoute(), spline = new WorldSpline(SOUTH_S - d)
  route.leg = 'north'
  route.distance = d
  spline.bostonDeparture = true
  spline.portland = route
  spline.recenterOriginImmediate(SOUTH_S - d)
  const surface = new UnifiedWorldSurface(spline)
  surface.ensureCacheAround(SOUTH_S - d)
  const forest = new ForestLodSystem(spline, null, surface), at = () => spline.sampleLocal(SOUTH_S - route.distance).pos
  forest.rebuildAround(SOUTH_S - d, at())
  const trees = () => { const { near, mid, far } = forest.getStats(); return near + mid + far }
  return {
    trees, dispose: () => forest.dispose(),
    goTo(next: number) {
      route.distance = next
      forest.update(SOUTH_S - next, 1, 0, at(), new THREE.Color(), undefined, undefined, 1, undefined, 0)
      return trees()
    }
  }
}

describe('the woods at the switches of the Portland line', () => {
  it('stay when the train comes within reach of the Portland switch', () => {
    const changeD = rail.junction + 2 * FORK_REACH_M, ride = rideFrom(changeD + 50), before = ride.trees()
    expect(before).toBeGreaterThan(1_000)
    expect(ride.goTo(changeD - 50)).toBeGreaterThan(before * 0.8)
    ride.dispose()
  }, 60_000)

  it('grow beside the shared line while both arms of the switch are in the world', () => {
    const edge = rail.junction + FORK_REACH_M, far = rideFrom(edge + 30), near = rideFrom(edge - 30)
    expect(near.trees()).toBeGreaterThan(far.trees() * 0.8)
    far.dispose()
    near.dispose()
  }, 60_000)

  it('beside the other arm thin out bit by bit behind the switch at Allston', () => {
    const ride = rideFrom(rail.toe - 1_170)
    let before = ride.trees(), least = 1
    for (let past = 1_200; past < 1_800; past += 60) {
      const now = ride.goTo(rail.toe - past)
      least = Math.min(least, now / before)
      before = now
    }
    expect(least).toBeGreaterThan(0.8)
    ride.dispose()
  }, 60_000)
})
